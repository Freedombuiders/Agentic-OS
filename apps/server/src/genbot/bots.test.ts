import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import type { ServerContext } from '../context.js';
import { linkGenbotBot, listGenbotBots, GenbotLinkError, parseLooseJson } from './bots.js';
import { genbotBotsRoutes } from './routes.js';
import { listBots } from '../bots/store.js';

const cipher = createCipher('test-secret');
const UI = 'http://127.0.0.1:8799';
let ctx: ServerContext;
beforeEach(() => {
  ctx = { db: openDb(':memory:'), dataDir: '', log: () => {} };
});

interface Fake { enabled: boolean; upgrade?: boolean; rawBots?: string }
function fake(f: Fake) {
  const calls: string[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    const m = `${init?.method ?? 'GET'} ${url.replace(UI, '')}`;
    calls.push(m);
    const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s });
    if (m === 'GET /api/bots') return new Response(f.rawBots ?? JSON.stringify({ bots: [{ id: 'g1', name: 'Zalo CSKH', description: 'd', soul: 'x', messages: [1] }] }));
    if (m === 'GET /api/bots/g1/bot-api') return f.upgrade ? j({ upgrade: true }, 403) : j({ enabled: f.enabled, url: 'http://127.0.0.1:8800/hooks/api/bots/g1/messages' });
    if (m === 'POST /api/bots/g1/bot-api') return f.upgrade ? j({ upgrade: true }, 403) : j({ key: 'key-enabled-1111' });
    if (m === 'POST /api/bots/g1/bot-api/new-key') return j({ key: 'key-new-2222' });
    return j({}, 404);
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const rows = () => listBots(ctx.db) as unknown as { bot_id: string; name: string; role: string; base_url: string; key_cipher: string; key_last4: string }[];

describe('linkGenbotBot', () => {
  it('Bot API tắt: bật và lưu khoá mã hoá', async () => {
    const f = fake({ enabled: false });
    const r = await linkGenbotBot(ctx, 'g1', {}, { fetch: f.fn, cipher, ui: UI });
    expect(r.created).toBe(true);
    const [row] = rows();
    expect(row).toMatchObject({ bot_id: 'g1', name: 'Zalo CSKH', role: 'cskh', base_url: 'http://127.0.0.1:8800', key_last4: '1111' });
    expect(row!.key_cipher).not.toContain('key-enabled');
    expect(cipher.decrypt(row!.key_cipher)).toBe('key-enabled-1111');
    expect(f.calls).not.toContain('POST /api/bots/g1/bot-api/new-key');
  });
  it('đã bật + chưa có khoá: KEY_EXISTS, không tạo khoá', async () => {
    const f = fake({ enabled: true });
    await expect(linkGenbotBot(ctx, 'g1', {}, { fetch: f.fn, cipher, ui: UI })).rejects.toMatchObject({ code: 'KEY_EXISTS' });
    expect(rows()).toHaveLength(0);
    expect(f.calls.some((c) => c.startsWith('POST'))).toBe(false);
  });
  it('replaceKey: tạo khoá mới', async () => {
    const f = fake({ enabled: true });
    await linkGenbotBot(ctx, 'g1', { replaceKey: true }, { fetch: f.fn, cipher, ui: UI });
    expect(cipher.decrypt(rows()[0]!.key_cipher)).toBe('key-new-2222');
  });
  it('gọi lại khi đã có khoá: không làm gì', async () => {
    const f = fake({ enabled: false });
    const a = await linkGenbotBot(ctx, 'g1', {}, { fetch: f.fn, cipher, ui: UI });
    const n = f.calls.length;
    const b = await linkGenbotBot(ctx, 'g1', { replaceKey: true }, { fetch: f.fn, cipher, ui: UI });
    expect(b.id).toBe(a.id);
    expect(f.calls.length).toBe(n);
  });
  it('403 upgrade: UPGRADE', async () => {
    await expect(linkGenbotBot(ctx, 'g1', {}, { fetch: fake({ enabled: false, upgrade: true }).fn, cipher, ui: UI })).rejects.toMatchObject({ code: 'UPGRADE' });
  });
  it('GenBot không chạy', async () => {
    await expect(linkGenbotBot(ctx, 'g1', {}, { cipher, ui: null })).rejects.toMatchObject({ code: 'GENBOT_DOWN' });
    const down = (async () => { throw new Error('ECONNREFUSED'); }) as unknown as typeof fetch;
    await expect(listGenbotBots(ctx, { fetch: down, ui: UI })).rejects.toBeInstanceOf(GenbotLinkError);
  });
  it('bot không có trong GenBot: NOT_FOUND', async () => {
    await expect(linkGenbotBot(ctx, 'zzz', {}, { fetch: fake({ enabled: false }).fn, cipher, ui: UI })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('listGenbotBots', () => {
  it('chỉ lấy trường cần, kèm trạng thái liên kết, chịu ký tự điều khiển', async () => {
    const raw = '{"bots":[{"id":"g1","name":"Zalo CSKH","description":"dòng 1\ndòng\t2","soul":"bí mật","messages":[{"a":1}],"color":"#fff"}]}';
    const f = fake({ enabled: true, rawBots: raw });
    const list = await listGenbotBots(ctx, { fetch: f.fn, ui: UI });
    expect(list).toEqual([{ id: 'g1', name: 'Zalo CSKH', description: 'dòng 1dòng2', avatarUrl: null, color: '#fff', section: null, linked: false, linkedId: null, botApi: 'on' }]);
    expect(JSON.stringify(list)).not.toContain('bí mật');
    await linkGenbotBot(ctx, 'g1', { replaceKey: true }, { fetch: f.fn, cipher, ui: UI });
    const after = await listGenbotBots(ctx, { fetch: f.fn, ui: UI });
    expect(after[0]).toMatchObject({ linked: true, linkedId: rows().length ? expect.any(String) : null });
  });
  it('parseLooseJson', () => {
    expect(parseLooseJson('{"a":"x\ny"}')).toEqual({ a: 'xy' });
  });
});

describe('routes', () => {
  it('không bao giờ trả khoá; KEY_EXISTS = 409', async () => {
    const app = genbotBotsRoutes(ctx, { fetch: fake({ enabled: true }).fn, cipher, ui: UI });
    const r1 = await app.request('/bots/g1/link', { method: 'POST', body: '{}' });
    expect(r1.status).toBe(409);
    expect((await r1.json()).code).toBe('KEY_EXISTS');
    const r2 = await app.request('/bots/g1/link', { method: 'POST', body: JSON.stringify({ replaceKey: true }) });
    const t = await r2.text();
    expect(r2.status).toBe(200);
    expect(t).not.toContain('key-new');
    expect(await (await app.request('/bots')).text()).not.toContain('key-new');
  });
});
