// The note -> app sync of giai_doan, end to end with care's real stores and a temp brain folder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BrainFolder } from '../../../src/core/types.js';
import type { ModuleManager } from '../../../src/modules/contracts.js';
import { createModuleManager } from '../../../src/modules/manager.js';
import { createTestHarness, type TestHarness } from '../../../src/modules/test-deps.js';
import { parseFrontmatter, splitFrontmatter } from '../../../src/shared/frontmatter.js';
import { readBlock } from '../../../src/shared/note-blocks.js';
import type { CareCustomersApi } from '../../care/server/customers-service.js';
import { loadCareKey } from '../../care/server/module-runtime.js';
import { createCareStores, type CareStores } from '../../care/server/persistence/index.js';
import { createExporter } from './exporter.js';
import { BLOCK_LOG, BLOCK_NEED, BLOCK_ORDERS } from './note.js';
import { createOrders } from './orders.js';
import { createFieldSync } from './sync.js';

const MODULES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

let h: TestHarness;
let mgr: ModuleManager;
let care: CareCustomersApi;
let stores: CareStores;
let dirs: Record<string, string>;
let attention: Map<string, { title: string; detail?: string }>;
let crmWrites: number;

beforeEach(async () => {
  h = createTestHarness({ modulesDir: MODULES_DIR });
  dirs = { 'cty-a': path.join(h.root, 'brain', 'cty-a'), 'cty-b': path.join(h.root, 'brain', 'cty-b') };
  for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
  (h.deps.brain as { folders: () => BrainFolder[] }).folders = () => Object.entries(dirs).map(([id, p]) => ({ id, name: id, path: p }));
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
  attention = new Map();
  crmWrites = 0;
  h.deps.bus.on('custom', (e) => {
    if (e.name === 'brain:changed' && (e.payload as { by?: string }).by === 'module:crm') crmWrites++;
  });
});
afterEach(async () => {
  await mgr.stop();
  h.cleanup();
});

function exporter(folder = 'cty-a') {
  const orders = createOrders(h.deps.db);
  return createExporter({
    db: h.deps.db,
    notes: h.deps.notes.forModule('crm'),
    care: () => care,
    folderId: () => folder,
    attention: { raise: (i) => void attention.set(i.key, i), resolve: (k) => void attention.delete(k) },
    log: { warn() {}, info() {} },
    sync: createFieldSync(h.deps.db),
    extras: (id) => ({ orders: orders.forCustomer(id), rank: null }),
  });
}

const file = (rel: string, f = 'cty-a') => path.join(dirs[f]!, ...rel.split('/'));
const read = (rel: string, f = 'cty-a') => fs.readFileSync(file(rel, f), 'utf8');
const stageIn = (rel: string, f = 'cty-a') => parseFrontmatter(read(rel, f)).data.giai_doan;
const edit = (rel: string, from: string, to: string, f = 'cty-a') => {
  const t = read(rel, f);
  expect(t).toContain(from);
  fs.writeFileSync(file(rel, f), t.replace(from, to));
};
/** what belongs to the person: the body with the machine blocks cut out */
const humanPart = (text: string) => {
  let body = splitFrontmatter(text).body;
  for (const b of [BLOCK_NEED, BLOCK_LOG, BLOCK_ORDERS]) body = body.replace(readBlock(text, b) ?? '', '');
  return body;
};
const conflicts = () => h.deps.db.prepare('SELECT * FROM crm_sync_conflicts ORDER BY id').all() as Array<Record<string, unknown>>;

async function lanWithNote(f = 'cty-a') {
  const c = stores.customers.createCustomer({ displayName: 'Chị Lan', stage: 'deposit' });
  const ex = exporter(f);
  await ex.run();
  const rel = 'khach-hang/chi-lan.md';
  // the owner writes in the body, between and after the machine blocks
  let t = read(rel, f);
  t = t.replace('# Chị Lan\n', '# Chị Lan\n\nKhách quen, hay hỏi sỉ.  \n');
  t += '\n## Riêng tôi\n\n- [ ] tặng quà Tết\n';
  fs.writeFileSync(file(rel, f), t);
  return { c, ex, rel };
}

describe('giai_doan: note -> app', () => {
  it('the owner changes giai_doan in the note: care\'s stage follows, the note keeps the owner\'s text byte for byte', async () => {
    const { c, ex, rel } = await lanWithNote();
    const before = humanPart(read(rel));
    edit(rel, 'giai_doan: dat-coc', 'giai_doan: da-chot');
    const r = await ex.notesChanged('cty-a', [rel]);
    expect(r?.imported).toEqual([c.id]);
    expect(care.get(c.id)!.stage).toBe('won');
    expect(stageIn(rel)).toBe('da-chot');
    expect(humanPart(read(rel))).toBe(before);
    expect(readBlock(read(rel), BLOCK_LOG)).toContain('Đổi giai đoạn: Đặt cọc → Đã chốt');
    expect(conflicts()).toEqual([]);
    expect([...attention.keys()]).toEqual([]);
  });

  it('no ping-pong: one edit, one import; later passes write nothing', async () => {
    const { c, ex, rel } = await lanWithNote();
    edit(rel, 'giai_doan: dat-coc', 'giai_doan: mat');
    const writes = crmWrites;
    await ex.notesChanged('cty-a', [rel]);
    const rev = care.get(c.id)!.revision;
    expect(crmWrites - writes).toBe(1); // the note's log block gets the stage change, once
    const text = read(rel);
    for (let i = 0; i < 3; i++) {
      const again = await ex.run();
      expect(again.imported).toEqual([]);
      expect(again.written).toBe(0);
    }
    expect(read(rel)).toBe(text);
    expect(crmWrites - writes).toBe(1);
    expect(care.get(c.id)!.revision).toBe(rev);
  });

  it('only the app changed: the note gets the app\'s value (no conflict)', async () => {
    const { c, ex, rel } = await lanWithNote();
    stores.customers.updateCustomer(c.id, { stage: 'won' }, care.get(c.id)!.revision);
    await ex.run();
    expect(stageIn(rel)).toBe('da-chot');
    expect(conflicts()).toEqual([]);
  });

  it('only giai_doan flows back: other machine keys edited in the note are overwritten, the app keeps its data', async () => {
    const { c, ex, rel } = await lanWithNote();
    edit(rel, 'ten: Chị Lan', 'ten: Chị Lan Anh');
    edit(rel, 'giai_doan: dat-coc', 'giai_doan: da-bao-gia');
    await ex.notesChanged('cty-a', [rel]);
    expect(care.get(c.id)).toMatchObject({ displayName: 'Chị Lan', stage: 'quoted' });
    expect(parseFrontmatter(read(rel)).data).toMatchObject({ ten: 'Chị Lan', giai_doan: 'da-bao-gia' });
  });

  it('both sides changed: the app keeps its value, the note keeps the owner\'s, one conflict and one attention item; nothing silent', async () => {
    const { c, ex, rel } = await lanWithNote();
    edit(rel, 'giai_doan: dat-coc', 'giai_doan: mat');
    stores.customers.updateCustomer(c.id, { stage: 'won' }, care.get(c.id)!.revision);
    const r = await ex.notesChanged('cty-a', [rel]);
    expect(r?.conflicts).toEqual([c.id]);
    expect(care.get(c.id)!.stage).toBe('won');
    expect(stageIn(rel)).toBe('mat');
    expect(conflicts()).toEqual([expect.objectContaining({ folder_id: 'cty-a', rel_path: rel, customer_id: c.id, field: 'giai_doan', note_value: 'mat', db_value: 'da-chot', base_value: 'dat-coc', resolved_at: null })]);
    expect(attention.get(`stage-conflict:${c.id}`)?.detail).toMatch(/App: Đã chốt\. Ghi chú khach-hang\/chi-lan\.md: Mất/);
    // later passes and other changes of the customer keep the conflict as it is, and still update the rest of the note
    stores.customers.updateCustomer(c.id, { phone: '0901' }, care.get(c.id)!.revision);
    await ex.run();
    expect(parseFrontmatter(read(rel)).data).toMatchObject({ giai_doan: 'mat', sdt: '0901' });
    expect(conflicts()).toHaveLength(1);
    expect(care.get(c.id)!.stage).toBe('won');
  });

  it('the owner keeps the app\'s value: the note is rewritten, the conflict closes', async () => {
    const { c, ex, rel } = await lanWithNote();
    edit(rel, 'giai_doan: dat-coc', 'giai_doan: mat');
    stores.customers.updateCustomer(c.id, { stage: 'won' }, care.get(c.id)!.revision);
    await ex.run();
    const [k] = conflicts();
    const done = await ex.resolveConflict(Number(k!.id), 'app');
    expect(done).toMatchObject({ resolution: 'app' });
    expect(stageIn(rel)).toBe('da-chot');
    expect(care.get(c.id)!.stage).toBe('won');
    expect(attention.has(`stage-conflict:${c.id}`)).toBe(false);
    await expect(ex.resolveConflict(Number(k!.id), 'note')).rejects.toMatchObject({ code: 'conflict' });
    // and the sync goes on from the new base: a later note edit is imported again
    edit(rel, 'giai_doan: da-chot', 'giai_doan: dat-coc');
    await ex.notesChanged('cty-a', [rel]);
    expect(care.get(c.id)!.stage).toBe('deposit');
  });

  it('the owner takes the note\'s value: care\'s stage changes, the conflict closes', async () => {
    const { c, ex, rel } = await lanWithNote();
    edit(rel, 'giai_doan: dat-coc', 'giai_doan: mat');
    stores.customers.updateCustomer(c.id, { stage: 'won' }, care.get(c.id)!.revision);
    await ex.run();
    const [k] = conflicts();
    await ex.resolveConflict(Number(k!.id), 'note');
    expect(care.get(c.id)!.stage).toBe('lost');
    expect(stageIn(rel)).toBe('mat');
    expect(conflicts()[0]).toMatchObject({ resolution: 'note' });
  });

  it('a conflict closes by itself when the two sides agree again', async () => {
    const { c, ex, rel } = await lanWithNote();
    edit(rel, 'giai_doan: dat-coc', 'giai_doan: mat');
    stores.customers.updateCustomer(c.id, { stage: 'won' }, care.get(c.id)!.revision);
    await ex.run();
    edit(rel, 'giai_doan: mat', 'giai_doan: da-chot');
    await ex.notesChanged('cty-a', [rel]);
    expect(conflicts()[0]).toMatchObject({ resolution: 'auto' });
    expect(attention.size).toBe(0);
  });

  it('an invalid giai_doan does not reach the app: attention item, the app\'s value written back', async () => {
    const { c, ex, rel } = await lanWithNote();
    const rev = care.get(c.id)!.revision;
    edit(rel, 'giai_doan: dat-coc', 'giai_doan: abc');
    await ex.notesChanged('cty-a', [rel]);
    expect(care.get(c.id)).toMatchObject({ stage: 'deposit', revision: rev });
    expect(stageIn(rel)).toBe('dat-coc');
    expect(attention.get(`stage-invalid:${c.id}`)?.detail).toMatch(/giai_doan: abc/);
    // the key removed by hand: written back, nothing imported
    edit(rel, 'giai_doan: dat-coc\n', '');
    await ex.notesChanged('cty-a', [rel]);
    expect(care.get(c.id)!.stage).toBe('deposit');
    expect(stageIn(rel)).toBe('dat-coc');
  });

  it('the base is per (folder, path): two companies with the same khach-hang/<name>.md do not mix', async () => {
    const a = await lanWithNote('cty-a');
    const exB = exporter('cty-b');
    await exB.run();
    const idB = String(parseFrontmatter(read(a.rel, 'cty-b')).data.id);
    const base = (f: string) => (h.deps.db.prepare("SELECT value FROM crm_field_base WHERE folder_id = ? AND rel_path = ?").get(f, a.rel) as { value: string }).value;
    expect([base('cty-a'), base('cty-b')]).toEqual(['dat-coc', 'dat-coc']);
    // an edit in cty-b's note moves cty-b's base only
    edit(a.rel, 'giai_doan: dat-coc', 'giai_doan: mat', 'cty-b');
    expect(a.ex.notesChanged('cty-b', [a.rel])).toBeUndefined(); // not the folder of this exporter
    await exB.notesChanged('cty-b', [a.rel]);
    expect(care.get(idB)!.stage).toBe('lost');
    expect([base('cty-a'), base('cty-b')]).toEqual(['dat-coc', 'mat']);
  });

  it('a note moved by the owner keeps its base: the next edit there is still recognised', async () => {
    const { c, ex, rel } = await lanWithNote();
    fs.mkdirSync(file('khach-hang/si'), { recursive: true });
    fs.renameSync(file(rel), file('khach-hang/si/chi-lan.md'));
    stores.customers.updateCustomer(c.id, { phone: '0902' }, care.get(c.id)!.revision);
    await ex.run(); // found by id at the new path
    edit('khach-hang/si/chi-lan.md', 'giai_doan: dat-coc', 'giai_doan: da-chot');
    await ex.notesChanged('cty-a', ['khach-hang/si/chi-lan.md']);
    expect(care.get(c.id)!.stage).toBe('won');
  });

  it('a deleted note is not recreated by the change event (only at the customer\'s next change, as before)', async () => {
    const { ex, rel } = await lanWithNote();
    fs.rmSync(file(rel));
    expect(ex.notesChanged('cty-a', [rel])).toBeUndefined();
    expect(fs.existsSync(file(rel))).toBe(false);
  });

  it('the portrait note and files outside khach-hang/ are ignored', async () => {
    const { ex } = await lanWithNote();
    fs.writeFileSync(file('khach-hang/_chan-dung-khach-tot.md'), '---\nloai: chan-dung-khach\nid: x\n---\n');
    fs.writeFileSync(file('ghi-chu.md'), '---\nid: x\n---\n');
    expect(ex.notesChanged('cty-a', ['khach-hang/_chan-dung-khach-tot.md', 'ghi-chu.md'])).toBeUndefined();
  });
});
