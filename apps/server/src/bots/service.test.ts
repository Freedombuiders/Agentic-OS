import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import type { ServerContext } from '../context.js';
import { runBotById, runBotForRole } from './service.js';

const cipher = createCipher('test-secret');
let ctx: ServerContext;
const ok = (reply: string) => (async () => new Response(JSON.stringify({ reply }), { status: 200 })) as unknown as typeof fetch;
const status = (s: number) => (async () => new Response('{}', { status: s })) as unknown as typeof fetch;
let n = 0;
function add(name: string, role: string, o: { key?: string | null; paused?: number; max?: number } = {}) {
  const key = o.key === undefined ? 'secret-key-abcd' : o.key;
  ctx.db.prepare('INSERT INTO bots (id,name,role,bot_id,base_url,key_cipher,key_last4,max_runs_day,paused) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(`id${++n}`, name, role, `b${n}`, 'http://127.0.0.1:8800', key ? cipher.encrypt(key) : null, key ? key.slice(-4) : null, o.max ?? 50, o.paused ?? 0);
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
  it('trần ngày và ghi bot_runs', async () => {
    add('A', 'tro-ly', { max: 2 });
    expect((await runBotForRole(ctx, 'tro-ly', input, { fetch: ok('1'), cipher })).ok).toBe(true);
    expect((await runBotForRole(ctx, 'tro-ly', input, { fetch: ok('2'), cipher })).ok).toBe(true);
    expect(await runBotForRole(ctx, 'tro-ly', input, { fetch: ok('3'), cipher })).toMatchObject({ code: 'DAILY_CAP' });
    expect((ctx.db.prepare('SELECT COUNT(*) n FROM bot_runs').get() as { n: number }).n).toBe(2);
    // sang ngày khác thì đếm lại
    const tomorrow = new Date(Date.now() + 36 * 3600_000);
    expect((await runBotForRole(ctx, 'tro-ly', input, { fetch: ok('4'), cipher, now: () => tomorrow })).ok).toBe(true);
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
    ctx.db.prepare('UPDATE bots SET key_cipher = ?').run('v1:bad');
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
