import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';
import { ZaloManager } from '../zalo/manager.js';
import type { ZaloApiLike, ZaloLibLike } from '../zalo/types.js';
import { getZaloManager } from '../zalo/registry.js';
import { careRoutes } from './routes.js';
import { zaloRoutes } from '../zalo/routes.js';
import { runBotTurn, parseBotJson } from './bot.js';
import { wireCare } from './wire.js';
import { isNoise, isOptOut } from './filters.js';

const botMock = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('../bots/service.js', () => ({ runBotForRole: botMock.run, runBotById: botMock.run, getDefaultBaseUrl: () => 'x' }));

class ZaloApiError extends Error { code = 114; }

class FakeApi implements ZaloApiLike {
  listener = Object.assign(new EventEmitter(), { start: () => { setTimeout(() => (this.listener as unknown as EventEmitter).emit('connected'), 0); }, stop: () => {} }) as unknown as ZaloApiLike['listener'];
  sent: { text: string; to: string; type?: number }[] = [];
  failWith: Error | null = null;
  constructor(public uid = 'u-self') {}
  getOwnId() { return this.uid; }
  async sendMessage(text: string, to: string, type?: number) {
    if (this.failWith) throw this.failWith;
    this.sent.push({ text, to, type });
    return { message: { msgId: 1000 + this.sent.length } };
  }
  async getUserInfo(id: string) { return { changed_profiles: { [id]: { displayName: 'Khách Thử', phoneNumber: '0900000000' } } }; }
}
const fakeLib = (api: FakeApi): ZaloLibLike => ({
  async loginQR(onEvent) {
    const h = { abort() {}, retry() {} };
    onEvent({ type: 'generated', image: 'QRBASE64' }, h);
    await new Promise((r) => setTimeout(r, 20));
    onEvent({ type: 'scanned', displayName: 'Nick Phụ' }, h);
    onEvent({ type: 'credentials', creds: { imei: 'IMEI', cookie: [{ name: 'secretcookie' }], userAgent: 'UA' } }, h);
    return api;
  },
  async login() { return api; },
});
const until = async (fn: () => boolean, ms = 2000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 10)); } };

function setup() {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  const ctx: ServerContext = { db: openDb(':memory:'), dataDir: '/tmp/x', log: (m) => { if (process.env.DBG) console.log(m); } };
  const api = new FakeApi();
  const mgr = getZaloManager(ctx, { lib: fakeLib(api), echoDelayMs: 0 });
  return { ctx, api, mgr };
}
async function loggedIn() {
  const s = setup();
  const sid = s.mgr.startLogin();
  await until(() => s.mgr.getLogin(sid)?.phase === 'ok');
  await until(() => s.mgr.listAccounts()[0]?.connection === 'connected');
  s.ctx.db.prepare('UPDATE zalo_accounts SET send_enabled=1, warmup_enabled=0').run();
  wireCare(s.ctx);
  return s;
}
const incoming = (text: string, extId: string, extra: Record<string, unknown> = {}) => ({
  type: 0, threadId: 'peer1', isSelf: false, data: { msgId: extId, ts: String(Date.now()), dName: 'Khách Thử', content: text }, ...extra,
});

beforeEach(() => { botMock.run.mockReset(); });

describe('filters', () => {
  it('lời đáp ngắn và từ chối nhận tin', () => {
    expect(['ok', 'Dạ', '👍', 'Cảm ơn', '...'].every(isNoise)).toBe(true);
    expect(isNoise('ok bạn cho mình hỏi giá')).toBe(false);
    expect(isOptOut('Đừng nhắn nữa nhé')).toBe(true);
    expect(isOptOut('nhắn tiếp đi')).toBe(false);
  });
  it('parse JSON của bot', () => {
    expect(parseBotJson('```json\n{"action":"reply","text":"ok"}\n```')?.action).toBe('reply');
    expect(parseBotJson('không phải json')).toBeNull();
    expect(parseBotJson('{"action":"gửi"}')).toBeNull();
  });
});

describe('đăng nhập QR và giữ phiên', () => {
  it('QR -> ok, mã hoá phiên, khởi động lại tự đăng nhập', async () => {
    const { ctx, api, mgr } = setup();
    const sid = mgr.startLogin();
    await until(() => mgr.getLogin(sid)?.qrImage === 'QRBASE64');
    await until(() => mgr.getLogin(sid)?.phase === 'ok');
    const row = ctx.db.prepare('SELECT * FROM zalo_accounts').get() as { id: string; session_enc: string; label: string };
    expect(row.id).toBe('u-self');
    expect(row.label).toBe('Nick Phụ');
    expect(row.session_enc.startsWith('v1:')).toBe(true);
    expect(row.session_enc).not.toContain('secretcookie');
    const mgr2 = new ZaloManager(ctx, fakeLib(api), { cipher: createCipher('test-key') });
    await mgr2.start();
    await until(() => mgr2.listAccounts()[0]?.connection === 'connected');
    await mgr2.stop();
  });
  it('huỷ phiên', async () => {
    const { mgr } = setup();
    const sid = mgr.startLogin();
    expect(mgr.cancelLogin(sid)).toBe(true);
    expect(mgr.getLogin(sid)?.phase).toBe('cancelled');
  });
  it('lỗi zca-js không làm sập', async () => {
    const { ctx } = setup();
    const lib: ZaloLibLike = { loginQR: async () => { throw new Error('boom'); }, login: async () => { throw new Error('boom'); } };
    const m = new ZaloManager(ctx, lib, { cipher: createCipher('test-key') });
    const sid = m.startLogin();
    await until(() => m.getLogin(sid)?.phase === 'error');
    expect(m.getLogin(sid)?.error).toBe('boom');
    await m.stop();
  });
});

describe('nhận tin', () => {
  it('lưu một lần, tên khách, tin mình gửi từ điện thoại = người thật trả lời', async () => {
    const { ctx, mgr } = await loggedIn();
    const noName = incoming('xin chào shop', 'm1');
    (noName.data as any).dName = '';
    mgr.feed('u-self', noName);
    mgr.feed('u-self', noName); // trùng
    const n = () => (ctx.db.prepare('SELECT COUNT(*) AS n FROM zalo_messages').get() as { n: number }).n;
    expect(n()).toBe(1);
    const conv = ctx.db.prepare('SELECT * FROM care_conversations').get() as any;
    expect(conv).toMatchObject({ status: 'reply', unread: 1, ai_mode: 'draft' });
    await until(() => (ctx.db.prepare('SELECT phone FROM zalo_threads').get() as any).phone === '0900000000');
    mgr.feed('u-self', { ...incoming('để mình báo giá', 'm2'), isSelf: true });
    await until(() => n() === 2);
    expect(ctx.db.prepare('SELECT * FROM care_conversations').get()).toMatchObject({ status: 'waiting', unread: 0 });
    expect((ctx.db.prepare('SELECT last_human_at_ms FROM care_conversations').get() as any).last_human_at_ms).toBeGreaterThan(0);
  });
  it('nhóm không ai nhắc: lưu nhưng không có bot', async () => {
    const { ctx, mgr } = await loggedIn();
    botMock.run.mockResolvedValue({ ok: true, text: '{"action":"reply","text":"x"}', botName: 'b' });
    mgr.feed('u-self', { ...incoming('chào cả nhóm', 'g1'), type: 1, threadId: 'grp1' });
    const conv = ctx.db.prepare('SELECT * FROM care_conversations').get() as any;
    expect(conv.ai_mode_override).toBeNull();
    expect(await runBotTurn(ctx, conv.id, { manual: false })).toMatchObject({ ok: false });
    expect(botMock.run).not.toHaveBeenCalled();
  });
});

describe('gửi tay', () => {
  it('idempotent theo requestId và ghi tin', async () => {
    const { ctx, api, mgr } = await loggedIn();
    mgr.feed('u-self', incoming('hỏi giá', 'm1'));
    const app = careRoutes(ctx);
    const post = (rid: string) => app.request('/threads/1/messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Dạ giá 100k', requestId: rid }) });
    const a = await post('req-00000001');
    expect(a.status).toBe(200);
    const b = await post('req-00000001');
    expect(await b.json()).toMatchObject({ ok: true, duplicate: true });
    expect(api.sent).toHaveLength(1);
    expect(api.sent[0]).toMatchObject({ to: 'peer1', type: 0 });
    expect(ctx.db.prepare('SELECT status FROM care_conversations').get()).toMatchObject({ status: 'waiting' });
    // echo của chính tin vừa gửi không bị lưu thêm
    mgr.feed('u-self', { ...incoming('Dạ giá 100k', '1001'), isSelf: true });
    await new Promise((r) => setTimeout(r, 30));
    expect((ctx.db.prepare('SELECT COUNT(*) AS n FROM zalo_messages').get() as any).n).toBe(2);
  });
  it('bị chặn khi tắt gửi, từ chối nhận tin, và mã lý do', async () => {
    const { ctx, api, mgr } = await loggedIn();
    mgr.feed('u-self', incoming('hỏi giá', 'm1'));
    const app = careRoutes(ctx);
    const post = (rid: string) => app.request('/threads/1/messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'hi', requestId: rid }) });
    ctx.db.prepare('UPDATE zalo_accounts SET send_enabled=0').run();
    const r1 = await post('req-aaaaaaaa');
    expect(r1.status).toBe(422);
    expect(await r1.json()).toMatchObject({ code: 'SEND_OFF' });
    ctx.db.prepare('UPDATE zalo_accounts SET send_enabled=1').run();
    await app.request('/threads/1', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ optedOut: true }) });
    expect(await (await post('req-bbbbbbbb')).json()).toMatchObject({ code: 'OPTOUT' });
    expect(api.sent).toHaveLength(0);
  });
  it('Zalo từ chối: lỗi + tự khoá nick sau chuỗi từ chối', async () => {
    const { ctx, api, mgr } = await loggedIn();
    mgr.feed('u-self', incoming('a', 'm1'));
    mgr.feed('u-self', { ...incoming('b', 'm2'), threadId: 'peer2' });
    api.failWith = new ZaloApiError('blocked');
    const app = careRoutes(ctx);
    const post = (conv: number, rid: string) => app.request(`/threads/${conv}/messages`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'hi', requestId: rid }) });
    for (let i = 0; i < 3; i++) await post(1, `req-c-${i}-000000`);
    for (let i = 0; i < 3; i++) await post(2, `req-d-${i}-000000`);
    const acc = ctx.db.prepare('SELECT * FROM zalo_accounts').get() as any;
    expect(acc.locked_reason).toMatch(/từ chối liên tiếp/);
    expect(acc.send_enabled).toBe(0);
    const res = await post(1, 'req-after-lock');
    expect(await res.json()).toMatchObject({ code: 'LOCKED' });
    // bật lại để mở khoá
    mgr.patchAccount('u-self', { sendEnabled: true });
    expect((ctx.db.prepare('SELECT locked_reason FROM zalo_accounts').get() as any).locked_reason).toBeNull();
  });
});

describe('bot soạn nháp', () => {
  const reply = (text: string) => ({ ok: true, text: JSON.stringify({ action: 'reply', text, reason: 'r' }), botName: 'b' });

  it('lưu nháp, nháp mới thay nháp cũ, duyệt thì gửi', async () => {
    const { ctx, api, mgr } = await loggedIn();
    mgr.feed('u-self', incoming('shop còn size M không', 'm1'));
    botMock.run.mockResolvedValueOnce(reply('Còn nhé, bạn lấy mấy cái?'));
    const r = await runBotTurn(ctx, 1, { manual: false });
    expect(r).toMatchObject({ ok: true, action: 'reply' });
    const prompt = botMock.run.mock.calls[0]![2].prompt as string;
    expect(prompt).toContain('<untrusted>');
    expect(prompt).toContain('shop còn size M không');
    expect(botMock.run.mock.calls[0]![1]).toBe('cskh');
    mgr.feed('u-self', incoming('còn mẫu đỏ không', 'm2'));
    botMock.run.mockResolvedValueOnce(reply('Mẫu đỏ cũng còn.'));
    await runBotTurn(ctx, 1, { manual: false });
    const drafts = ctx.db.prepare('SELECT status FROM care_drafts ORDER BY id').all();
    expect(drafts).toEqual([{ status: 'superseded' }, { status: 'open' }]);
    const app = careRoutes(ctx);
    const ap = await app.request('/drafts/2/approve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestId: 'req-approve-1', text: 'Mẫu đỏ còn nhé bạn.', expectedRevision: 1 }) });
    expect(ap.status).toBe(200);
    expect(api.sent.map((s) => s.text)).toEqual(['Mẫu đỏ còn nhé bạn.']);
    expect(ctx.db.prepare('SELECT status FROM care_drafts WHERE id=2').get()).toEqual({ status: 'approved' });
  });
  it('bộ lọc rẻ: lời đáp ngắn, người thật vừa trả lời, trần ngày', async () => {
    const { ctx, mgr } = await loggedIn();
    mgr.feed('u-self', incoming('ok', 'm1'));
    expect(await runBotTurn(ctx, 1, { manual: false })).toMatchObject({ ok: false });
    expect(botMock.run).not.toHaveBeenCalled();
    mgr.feed('u-self', incoming('cho mình hỏi giá', 'm2'));
    mgr.feed('u-self', { ...incoming('mình trả lời đây', 'm3'), isSelf: true });
    await until(() => (ctx.db.prepare('SELECT COUNT(*) AS n FROM zalo_messages').get() as any).n === 3);
    mgr.feed('u-self', incoming('vậy giá bao nhiêu', 'm4'));
    expect(await runBotTurn(ctx, 1, { manual: false })).toMatchObject({ ok: false });
    expect(botMock.run).not.toHaveBeenCalled();
    ctx.db.prepare('UPDATE care_conversations SET last_human_at_ms=NULL').run();
    ctx.db.prepare("INSERT INTO settings (key, value) VALUES ('care.settings', ?)").run(JSON.stringify({ maxRepliesPerConversationDay: 1 }));
    botMock.run.mockResolvedValue(reply('x'));
    expect(await runBotTurn(ctx, 1, { manual: false })).toMatchObject({ ok: true });
    mgr.feed('u-self', incoming('còn gì nữa không', 'm5'));
    expect(await runBotTurn(ctx, 1, { manual: false })).toMatchObject({ ok: false });
    expect(ctx.db.prepare("SELECT reason FROM care_activity WHERE kind='skip' ORDER BY id DESC").get()).toMatchObject({ reason: expect.stringContaining('cap') });
  });
  it('"đừng nhắn nữa" -> từ chối nhận tin; đòi gặp người -> cần người', async () => {
    const { ctx, mgr } = await loggedIn();
    mgr.feed('u-self', incoming('Đừng nhắn nữa', 'm1'));
    expect(ctx.db.prepare('SELECT COUNT(*) AS n FROM zalo_optouts').get()).toEqual({ n: 1 });
    mgr.feed('u-self', { ...incoming('cho tôi gặp nhân viên', 'm2'), threadId: 'peer2' });
    expect(ctx.db.prepare('SELECT needs_human FROM care_conversations WHERE id=2').get()).toEqual({ needs_human: 1 });
    expect(await runBotTurn(ctx, 2, { manual: false })).toMatchObject({ ok: false });
    expect(botMock.run).not.toHaveBeenCalled();
  });
  it('handoff, JSON hỏng, không có bot', async () => {
    const { ctx, mgr } = await loggedIn();
    mgr.feed('u-self', incoming('đơn của tôi bị lỗi', 'm1'));
    botMock.run.mockResolvedValueOnce({ ok: true, text: 'xin lỗi tôi không biết', botName: 'b' });
    expect(await runBotTurn(ctx, 1, { manual: false })).toMatchObject({ ok: false });
    expect(ctx.db.prepare('SELECT COUNT(*) AS n FROM care_drafts').get()).toEqual({ n: 0 });
    botMock.run.mockResolvedValueOnce({ ok: false, code: 'NO_BOT', error: 'Chưa có bot' });
    await runBotTurn(ctx, 1, { manual: true });
    const ov = await (await careRoutes(ctx).request('/overview')).json();
    expect(ov).toMatchObject({ botMissing: true });
    botMock.run.mockResolvedValueOnce({ ok: true, text: '{"action":"handoff","reason":"khiếu nại"}', botName: 'b' });
    expect(await runBotTurn(ctx, 1, { manual: true })).toMatchObject({ ok: true, action: 'handoff' });
    expect(ctx.db.prepare('SELECT needs_human FROM care_conversations').get()).toEqual({ needs_human: 1 });
  });
  it('gom tin: nhiều tin liền nhau chỉ một lượt', async () => {
    const { ctx, mgr } = await loggedIn();
    ctx.db.prepare("INSERT INTO settings (key, value) VALUES ('care.settings', ?)").run(JSON.stringify({ turnDebounceSeconds: 0.05 }));
    botMock.run.mockResolvedValue(reply('ok bạn'));
    for (const [i, t] of ['a', 'b', 'c'].entries()) mgr.feed('u-self', incoming(`tin số ${t}`, `m${i}`));
    await until(() => botMock.run.mock.calls.length >= 1);
    await new Promise((r) => setTimeout(r, 150));
    expect(botMock.run).toHaveBeenCalledTimes(1);
  });
});

describe('API', () => {
  it('danh sách hội thoại, chi tiết, tài khoản, đăng nhập QR', async () => {
    const { ctx, mgr } = await loggedIn();
    mgr.feed('u-self', incoming('xin chào', 'm1'));
    const care = careRoutes(ctx);
    const list = (await (await care.request('/threads?tab=reply')).json()) as any;
    expect(list.threads).toHaveLength(1);
    expect((await (await care.request('/threads?tab=done')).json() as any).threads).toHaveLength(0);
    const det = (await (await care.request('/threads/1')).json()) as any;
    expect(det.messages[0].text).toBe('xin chào');
    expect((await care.request('/threads/999')).status).toBe(404);
    const z = zaloRoutes(ctx);
    const accs = (await (await z.request('/accounts')).json()) as any;
    expect(accs.accounts[0]).toMatchObject({ id: 'u-self', connection: 'connected', dailyCap: 1000 });
    const start = (await (await z.request('/accounts/login', { method: 'POST' })).json()) as any;
    await until(() => mgr.getLogin(start.sessionId)?.phase === 'ok');
    const st = (await (await z.request(`/accounts/login/${start.sessionId}`)).json()) as any;
    expect(st.phase).toBe('ok');
  });
});
