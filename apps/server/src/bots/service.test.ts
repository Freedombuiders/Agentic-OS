import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import type { ServerContext } from '../context.js';
import { runBotById, runBotForRole } from './service.js';
import { addBotRow, patchAllBots } from './testkit.js';
import { waitBotRuns } from '../bots/store.js';
import { corePgOf } from '../pg/core.js';

const cipher = createCipher('test-secret');
let ctx: ServerContext;
const ok = (reply: string) => (async () => new Response(JSON.stringify({ reply }), { status: 200 })) as unknown as typeof fetch;
const status = (s: number) => (async () => new Response('{}', { status: s })) as unknown as typeof fetch;
let n = 0;
function add(name: string, role: string, o: { key?: string | null; paused?: number; max?: number } = {}) {
  const key = o.key === undefined ? 'secret-key-abcd' : o.key;
  addBotRow(ctx.db, { id: `id${++n}`, name: name, role: role, bot_id: `b${n}`, base_url: 'http://127.0.0.1:8800', key_cipher: key ? cipher.encrypt(key) : null, key_last4: key ? key.slice(-4) : null, max_runs_day: o.max ?? 50, paused: o.paused ?? 0 });
  return `id${n}`;
}
beforeEach(() => {
  resetGate();
  ctx = { db: openDb(':memory:'), dataDir: '', log: () => {} };
});
const input = { system: 'sys', prompt: 'hi' };

describe('runBotForRole', () => {
  it('NO_BOT khi chưa có bot đúng vai trò', async () => {
    add('A', 'noi-dung');
    const r = await runBotForRole(ctx, 'cskh', input, { fetch: ok('x'), cipher });
    expect(r).toMatchObject({ ok: false, code: 'NO_BOT' });
  });
  it('bỏ qua bot paused và bot không khoá, chọn bot đầu tiên hợp lệ', async () => {
    add('P', 'cskh', { paused: 1 });
    add('K', 'cskh', { key: null });
    add('Good', 'cskh');
    add('Other', 'cskh');
    const r = await runBotForRole(ctx, 'cskh', input, { fetch: ok('xin chào'), cipher });
    expect(r).toMatchObject({ ok: true, text: 'xin chào', botName: 'Good' });
  });
  it('NO_KEY khi chỉ có bot không khoá', async () => {
    add('K', 'cskh', { key: null });
    expect(await runBotForRole(ctx, 'cskh', input, { fetch: ok('x'), cipher })).toMatchObject({ code: 'NO_KEY' });
  });
  it('không giới hạn lượt/ngày và ghi bot_runs', async () => {
    add('A', 'tro-ly', { max: 2 });
    for (const t of ['1', '2', '3']) expect((await runBotForRole(ctx, 'tro-ly', input, { fetch: ok(t), cipher })).ok).toBe(true);
    await waitBotRuns();
    expect(await (await corePgOf(ctx.db)).selectFrom('bot_runs').selectAll().execute()).toHaveLength(3);
  });
  it('map lỗi GenBot và 429', async () => {
    add('A', 'cskh');
    expect(await runBotForRole(ctx, 'cskh', input, { fetch: status(401), cipher })).toMatchObject({ code: 'GENBOT_ERROR' });
    expect(await runBotForRole(ctx, 'cskh', input, { fetch: status(429), cipher })).toMatchObject({ code: 'RATE_LIMIT' });
    const bad = (async () => {
      throw new Error('down');
    }) as unknown as typeof fetch;
    expect(await runBotForRole(ctx, 'cskh', input, { fetch: bad, cipher })).toMatchObject({ code: 'GENBOT_ERROR' });
  });
  it('không lộ khoá trong lỗi và không ném khi khoá hỏng', async () => {
    add('A', 'cskh');
    patchAllBots(ctx.db, { key_cipher: 'v1:bad' });
    const r = await runBotForRole(ctx, 'cskh', input, { fetch: ok('x'), cipher });
    expect(r).toMatchObject({ ok: false, code: 'GENBOT_ERROR' });
  });
});

describe('runBotById', () => {
  it('chạy đúng bot được chọn, kể cả khi không phải bot đầu tiên', async () => {
    add('First', 'cskh');
    const second = add('Second', 'noi-dung');
    const r = await runBotById(ctx, second, input, { fetch: ok('chào'), cipher });
    expect(r).toMatchObject({ ok: true, text: 'chào', botName: 'Second' });
  });
  it('NOT_FOUND / PAUSED / NO_KEY, không tự đổi bot', async () => {
    add('Good', 'cskh');
    const p = add('P', 'cskh', { paused: 1 });
    const k = add('K', 'cskh', { key: null });
    expect(await runBotById(ctx, 'nope', input, { fetch: ok('x'), cipher })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(await runBotById(ctx, p, input, { fetch: ok('x'), cipher })).toMatchObject({ ok: false, code: 'PAUSED' });
    expect(await runBotById(ctx, k, input, { fetch: ok('x'), cipher })).toMatchObject({ ok: false, code: 'NO_KEY' });
  });
});
