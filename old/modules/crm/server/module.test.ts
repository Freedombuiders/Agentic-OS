// crm as the app runs it: routes, orders -> note, ranking, portrait, and the file watcher -> app path for giai_doan.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isOwnerRoute } from '../../../src/api/owner.js';
import type { BrainFolder } from '../../../src/core/types.js';
import type { ModuleManager } from '../../../src/modules/contracts.js';
import { createModuleManager } from '../../../src/modules/manager.js';
import { createTestHarness, type TestHarness } from '../../../src/modules/test-deps.js';
import { createBrainWatch, type BrainWatch } from '../../../src/shared/brain-watch.js';
import { parseFrontmatter, splitFrontmatter } from '../../../src/shared/frontmatter.js';
import { readBlock } from '../../../src/shared/note-blocks.js';
import type { CareCustomersApi } from '../../care/server/customers-service.js';
import { loadCareKey } from '../../care/server/module-runtime.js';
import { createCareStores, type CareStores } from '../../care/server/persistence/index.js';
import crmModule from './index.js';
import { BLOCK_LOG, BLOCK_NEED, BLOCK_ORDERS } from './note.js';
import { PORTRAIT_PATH } from './portrait.js';

const MODULES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1, 3);

let h: TestHarness;
let mgr: ModuleManager;
let care: CareCustomersApi;
let stores: CareStores;
let dir: string;
let app: Hono;
let watch: BrainWatch | undefined;
let events: Array<{ name: string; payload: unknown }>;

beforeEach(async () => {
  h = createTestHarness({ modulesDir: MODULES_DIR });
  dir = path.join(h.root, 'brain', 'cty-a');
  fs.mkdirSync(dir, { recursive: true });
  (h.deps.brain as { folders: () => BrainFolder[] }).folders = () => [{ id: 'cty-a', name: 'cty-a', path: dir }];
  mgr = createModuleManager(h.deps, { fromDist: false });
  (h.deps as { modules: ModuleManager }).modules = mgr;
  await mgr.add('care');
  await mgr.add('crm');
  care = mgr.provides<{ customers: CareCustomersApi }>('care')!.customers;
  const key = loadCareKey({
    dataDir: path.join(h.deps.config.dataDir, 'modules', 'care'),
    crypto: { encrypt: (p) => h.deps.cipher.encrypt(p), decrypt: (v) => h.deps.cipher.decrypt(v) },
  });
  stores = createCareStores(h.deps.db, key);
  app = new Hono();
  mgr.mount(app);
  events = [];
  h.deps.bus.on('custom', (e) => void events.push({ name: e.name, payload: e.payload }));
});
afterEach(async () => {
  await watch?.stop();
  watch = undefined;
  await mgr.stop();
  h.cleanup();
});

const call = async (method: string, url: string, body?: unknown) => {
  const res = await app.request(`/api/m/crm${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as any };
};
const file = (rel: string) => path.join(dir, ...rel.split('/'));
const read = (rel: string) => fs.readFileSync(file(rel), 'utf8');
const fm = (rel: string) => parseFrontmatter(read(rel)).data;
const humanPart = (text: string) => {
  let body = splitFrontmatter(text).body;
  for (const b of [BLOCK_NEED, BLOCK_LOG, BLOCK_ORDERS]) body = body.replace(readBlock(text, b) ?? '', '');
  return body;
};
/** the owner's text is kept byte for byte; the only thing added is the order block, appended at the end */
const ownerTextKept = (before: string, after: string) => {
  expect(after.startsWith(before)).toBe(true);
  expect(after.slice(before.length).replace(/<!-- aios:(begin|end) don-hang -->/g, '').trim()).toBe('');
};

/** customers with their notes written, folder set */
async function setup(names: string[]) {
  const ids = names.map((n) => stores.customers.createCustomer({ displayName: n, stage: 'consulting' }).id);
  mgr.updateSettings('crm', { folderId: 'cty-a' });
  await vi.waitFor(() => expect(fs.readdirSync(path.join(dir, 'khach-hang')).filter((f) => f.endsWith('.md'))).toHaveLength(names.length), { timeout: 8000, interval: 50 });
  await vi.waitFor(async () => expect((await call('GET', '/status')).body.state).toBe('san-sang'), { timeout: 8000, interval: 50 });
  return ids;
}

describe('orders, owner only', () => {
  it('crm has no agent action, and every write route is an owner route', () => {
    expect(crmModule.actions).toBeUndefined();
    for (const [m, p] of [
      ['POST', '/api/m/crm/orders'], ['PUT', '/api/m/crm/orders/x'], ['DELETE', '/api/m/crm/orders/x'],
      ['PUT', '/api/m/crm/customers/x/ease'], ['PUT', '/api/m/crm/weights'], ['POST', '/api/m/crm/portrait'],
      ['POST', '/api/m/crm/conflicts/1/resolve'],
    ] as const) expect(isOwnerRoute(m, p)).toBe(true);
    expect(isOwnerRoute('GET', '/api/m/crm/top')).toBe(false);
  });

  it('no order yet: the best-customers data is empty, with no number to show', async () => {
    await setup(['Chị Lan']);
    const top = (await call('GET', '/top')).body;
    expect(top).toMatchObject({ orderCount: 0, rows: [], traits: [], lookalikes: [], sizeA: 0, hypothesis: null, portraitPath: null });
  });

  it('an order lands in the note (da_mua, order block), the owner\'s text stays; the rank follows the ease rating', async () => {
    const [lan] = await setup(['Chị Lan']);
    const rel = 'khach-hang/chi-lan.md';
    fs.writeFileSync(file(rel), read(rel) + '\nGhi chú của tôi: hay nhắn tối.\n');
    const before = humanPart(read(rel));

    const bad = await call('POST', '/orders', { customerId: lan, amount: -5, orderedAtMs: T0 });
    expect(bad.status).toBe(400);
    expect((await call('POST', '/orders', { customerId: 'nobody', amount: 5, orderedAtMs: T0 })).status).toBe(404);
    expect((await call('POST', '/orders', { customerId: lan, amount: 5, orderedAtMs: T0, dueAtMs: T0 - DAY })).status).toBe(400);

    const o = await call('POST', '/orders', { customerId: lan, amount: 14_352_000, orderedAtMs: T0, dueAtMs: T0 + 7 * DAY, paidAtMs: T0 + 3 * DAY, note: 'Lấy 60 hộp' });
    expect(o.status).toBe(201);
    expect(fm(rel)).toMatchObject({ da_mua: 14_352_000 });
    expect(fm(rel)).not.toHaveProperty('hang'); // no ease rating yet: no rank
    expect(readBlock(read(rel), BLOCK_ORDERS)).toContain('- 01/11/2026 · 14.352.000đ · đã trả 04/11/2026 · Lấy 60 hộp');
    ownerTextKept(before, humanPart(read(rel)));

    let detail = (await call('GET', `/customers/${lan}`)).body;
    expect(detail.donHang).toHaveLength(1);
    expect(detail.diem).toMatchObject({ rank: null, total: null, missing: ['ease'] });

    expect((await call('PUT', `/customers/${lan}/ease`, { ease: 11 })).status).toBe(400);
    expect((await call('PUT', `/customers/${lan}/ease`, { ease: 8 })).status).toBe(200);
    expect(fm(rel)).toMatchObject({ hang: 'A', da_mua: 14_352_000 });
    detail = (await call('GET', `/customers/${lan}`)).body;
    expect(detail).toMatchObject({ hang: 'A', diem: { rank: 'A', ease: 8, revenue: 10, onTime: 10 } });

    // edit with a stale revision: refused; with the right one: the note follows
    expect((await call('PUT', `/orders/${o.body.id}`, { expectedRevision: 9, amount: 1 })).status).toBe(409);
    expect((await call('PUT', `/orders/${o.body.id}`, { expectedRevision: 1, amount: 2_000_000 })).status).toBe(200);
    expect(fm(rel)).toMatchObject({ da_mua: 2_000_000 });

    // delete: da_mua and hang leave the note, the order block stays and says so
    expect((await call('DELETE', `/orders/${o.body.id}?expectedRevision=2`)).status).toBe(200);
    expect(fm(rel)).not.toHaveProperty('da_mua');
    expect(fm(rel)).not.toHaveProperty('hang');
    expect(readBlock(read(rel), BLOCK_ORDERS)).toContain('Chưa có đơn nào.');
    ownerTextKept(before, humanPart(read(rel)));
  });

  it('adding an order re-ranks everybody: another customer\'s hang changes in its note', async () => {
    const [lan, mai] = await setup(['Chị Lan', 'Chị Mai']);
    for (const id of [lan, mai]) await call('PUT', `/customers/${id}/ease`, { ease: 8 });
    await call('POST', '/orders', { customerId: lan, amount: 5_000_000, orderedAtMs: T0 });
    expect(fm('khach-hang/chi-lan.md').hang).toBe('A');
    await call('POST', '/orders', { customerId: mai, amount: 9_000_000, orderedAtMs: T0 });
    expect(fm('khach-hang/chi-mai.md').hang).toBe('A');
    expect(fm('khach-hang/chi-lan.md').hang).toBe('C'); // 2 ranked: A = 1, B = 30% of 2 rounds to nothing
    const top = (await call('GET', '/top')).body;
    expect(top.rows.map((r: { ten: string; rank: string }) => [r.ten, r.rank])).toEqual([['Chị Mai', 'A'], ['Chị Lan', 'C']]);
    expect(top.hypothesis).toMatch(/Giả thuyết: nhóm A mới có 1 khách/);
  });

  it('weights that do not add up to 100 are refused; good ones are kept and change the ranking', async () => {
    const [lan, mai] = await setup(['Chị Lan', 'Chị Mai']);
    await call('PUT', `/customers/${lan}/ease`, { ease: 10 });
    await call('PUT', `/customers/${mai}/ease`, { ease: 0 });
    await call('POST', '/orders', { customerId: lan, amount: 1_000_000, orderedAtMs: T0 });
    await call('POST', '/orders', { customerId: mai, amount: 9_000_000, orderedAtMs: T0 });
    expect((await call('GET', '/top')).body.rows[0].ten).toBe('Chị Mai');
    const bad = await call('PUT', '/weights', { revenue: 40, onTime: 20, referral: 15, ease: 15 });
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toMatch(/bằng 100/);
    expect((await call('GET', '/top')).body.weights).toEqual({ revenue: 40, onTime: 20, referral: 25, ease: 15 });
    expect((await call('PUT', '/weights', { revenue: 10, onTime: 10, referral: 10, ease: 70 })).status).toBe(200);
    const top = (await call('GET', '/top')).body;
    expect(top.weights.ease).toBe(70);
    expect(top.rows[0].ten).toBe('Chị Lan');
    expect(fm('khach-hang/chi-lan.md').hang).toBe('A');
  });

  it('referrals come from gioi_thieu_boi in the notes; the portrait note is written with code counts and the hypothesis line', async () => {
    const ids = await setup(['Chị Lan', 'Chị Mai', 'Anh Nam', 'Cô Hoa']);
    const [lan, mai, nam, hoa] = ids as [string, string, string, string];
    // Nam and Hoa were referred by Lan
    for (const rel of ['khach-hang/anh-nam.md', 'khach-hang/co-hoa.md']) {
      fs.writeFileSync(file(rel), read(rel).replace('loai: khach-hang\n', 'loai: khach-hang\ngioi_thieu_boi: "[[chi-lan]]"\n'));
    }
    for (const id of ids) await call('PUT', `/customers/${id}/ease`, { ease: 5 });
    for (const id of [lan, mai, nam]) await call('POST', '/orders', { customerId: id, amount: 1_000_000, orderedAtMs: T0 });
    const top = (await call('GET', '/top')).body;
    expect(top.rows.find((r: { id: string }) => r.id === lan)).toMatchObject({ referral: 8, rank: 'A' });
    expect(top.referralsKnown).toBe(true);
    const r = await call('POST', '/portrait', {});
    expect(r.body).toMatchObject({ path: PORTRAIT_PATH, botError: null });
    const text = read(PORTRAIT_PATH);
    expect(parseFrontmatter(text).data).toMatchObject({ loai: 'chan-dung-khach', nhom_a: 1, gia_thuyet: true });
    expect(text).toContain('Giả thuyết: nhóm A mới có 1 khách');
    expect(text).toContain('Nhóm A mới có 1 khách, chưa so được điểm chung.');
    void hoa;
  });

  it('the bot pass: ids it invents are dropped and the shares are counted by code', async () => {
    const ids = await setup(['A Một', 'A Hai', 'B Ba', 'B Bốn', 'B Năm', 'B Sáu', 'B Bảy', 'B Tám', 'B Chín', 'B Mười']);
    for (const [i, id] of ids.entries()) {
      await call('PUT', `/customers/${id}/ease`, { ease: 5 });
      await call('POST', '/orders', { customerId: id, amount: (10 - i) * 1_000_000, orderedAtMs: T0 });
    }
    const top = (await call('GET', '/top')).body;
    expect(top.sizeA).toBe(2);
    const [a1, a2] = top.rows.slice(0, 2).map((r: { id: string }) => r.id);
    const b1 = top.rows[2].id;
    h.fakes.state.autoFinish = () => ({ output: JSON.stringify({ traits: [{ text: 'Có cửa hàng riêng (100%)', inA: [a1, a2, 'ma'], inRest: [b1, a1, 'ma'] }, { text: 'Bịa', inA: ['ma'], inRest: [] }] }) });
    const r = await call('POST', '/portrait', { agentId: 'main' });
    expect(r.body).toMatchObject({ botError: null, botTraits: 1 });
    const after = (await call('GET', '/top')).body;
    expect(after.traits.filter((t: { source: string }) => t.source === 'bot')).toEqual([{ text: 'Có cửa hàng riêng (100%)', a: 2, b: 1, source: 'bot' }]);
    expect(read(PORTRAIT_PATH)).toContain('- Có cửa hàng riêng (100%): nhóm A 2/2, còn lại 1/8');
    const lean = h.fakes.tasks.at(-1)!;
    expect(lean.prompt).toMatch(/Không ghi tỷ lệ/);
  });
});

describe('giai_doan from Obsidian to the app', () => {
  it('a note edited on disk reaches care\'s stage within 2 seconds, through the real file watcher', async () => {
    const [lan] = await setup(['Chị Lan']);
    watch = createBrainWatch({ brain: h.deps.brain, bus: h.deps.bus, log: h.deps.log, isOwnWrite: (f, r, hash) => h.deps.notes.isOwnWrite(f, r, hash), usePolling: true });
    await watch.start();
    const rel = 'khach-hang/chi-lan.md';
    const started = Date.now();
    fs.writeFileSync(file(rel), read(rel).replace('giai_doan: dang-tu-van', 'giai_doan: da-chot'));
    await vi.waitFor(() => expect(care.get(lan!)!.stage).toBe('won'), { timeout: 2000, interval: 25 });
    expect(Date.now() - started).toBeLessThan(2000);
    // the screens are told, so the Giai đoạn board reloads
    await vi.waitFor(() => expect(events.some((e) => e.name === 'crm:customers.changed')).toBe(true), { timeout: 1000, interval: 25 });
    const list = (await call('GET', '/customers')).body;
    expect(list.items[0]).toMatchObject({ giaiDoan: 'won', xungDot: false });
  }, 10_000);

  it('a conflict shows in the list and the profile, and the owner settles it through the route', async () => {
    const [lan] = await setup(['Chị Lan']);
    const rel = 'khach-hang/chi-lan.md';
    // both sides change before the exporter sees either
    fs.writeFileSync(file(rel), read(rel).replace('giai_doan: dang-tu-van', 'giai_doan: mat'));
    stores.customers.updateCustomer(lan!, { stage: 'won' }, care.get(lan!)!.revision);
    h.deps.bus.emit({ type: 'custom', name: 'brain:changed', payload: { folderId: 'cty-a', paths: [rel] } });
    await vi.waitFor(async () => expect((await call('GET', '/conflicts')).body.items).toHaveLength(1), { timeout: 3000, interval: 25 });
    const [k] = (await call('GET', '/conflicts')).body.items;
    expect(k).toMatchObject({ customerId: lan, ten: 'Chị Lan', noteValue: 'mat', appValue: 'da-chot', baseValue: 'dang-tu-van', notePath: rel });
    expect((await call('GET', '/customers')).body.items[0]).toMatchObject({ giaiDoan: 'won', xungDot: true });
    expect((await call('GET', `/customers/${lan}`)).body.xungDotGiaiDoan).toHaveLength(1);
    expect([...h.fakes.attention.values()].some((a) => a.title.includes('khác nhau giữa app và ghi chú'))).toBe(true);
    expect(care.get(lan!)!.stage).toBe('won');
    expect(fm(rel).giai_doan).toBe('mat');

    expect((await call('POST', `/conflicts/${k.id}/resolve`, { keep: 'maybe' })).status).toBe(400);
    expect((await call('POST', '/conflicts/999/resolve', { keep: 'app' })).status).toBe(404);
    expect((await call('POST', `/conflicts/${k.id}/resolve`, { keep: 'note' })).status).toBe(200);
    expect(care.get(lan!)!.stage).toBe('lost');
    expect(fm(rel).giai_doan).toBe('mat');
    expect((await call('GET', '/conflicts')).body.items).toEqual([]);
    expect((await call('POST', `/conflicts/${k.id}/resolve`, { keep: 'app' })).status).toBe(409);
  });
});
