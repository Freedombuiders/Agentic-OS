import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { normalize } from '../zalo/manager.js';
import type { NormalizedMessage } from '../zalo/types.js';
import { createCipher } from '../crypto.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const m = vi.hoisted(() => ({ role: vi.fn(), byId: vi.fn() }));
vi.mock('../bots/service.js', async (orig) => {
  const actual = await orig<typeof import('../bots/service.js')>();
  return { ...actual, runBotForRole: m.role, runBotById: m.byId };
});
const real = await vi.importActual<typeof import('../bots/service.js')>('../bots/service.js');

const { runBotTurn, buildPrompt } = await import('./bot.js');
const { ingestMessage } = await import('./ingest.js');
const { resolveEffective, setAssignment, getAssignment } = await import('./assignment.js');
const { careRoutes } = await import('./routes.js');

const REPLY = { ok: true, text: '{"action":"reply","text":"dạ ok"}', botName: 'B' };
let ctx: ServerContext;
let seq = 0;

function bot(id: string, o: { paused?: number; role?: string } = {}) {
  const c = createCipher('k');
  addBotRow(ctx.db, { id: id, name: `Bot ${id}`, role: o.role ?? 'cskh', bot_id: `g-${id}`, base_url: 'http://127.0.0.1:8800', key_cipher: c.encrypt('secret-key-abcd'), key_last4: 'abcd', max_runs_day: 50, paused: o.paused ?? 0 });
}
function msg(o: Partial<NormalizedMessage> & { kind?: 'dm' | 'group' } = {}): NormalizedMessage {
  seq++;
  return { accountId: 'me', peerId: o.kind === 'group' ? 'grp' : 'dm1', kind: 'dm', isSelf: false, extId: `e${seq}`, text: 'cho mình hỏi giá', msgKind: 'text', sentAtMs: Date.now() + seq, senderName: 'An', ...o };
}
const convOf = async (peer: string) => (await ctx.db.prepare('SELECT c.* , t.account_id, t.kind FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE t.peer_id=?').get(peer)) as any;
const acts = async (id: number) => ((await ctx.db.prepare('SELECT kind, reason FROM care_activity WHERE conversation_id=? ORDER BY id').all(id)) as any[]);

beforeEach(async () => {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  m.role.mockReset(); m.byId.mockReset(); seq = 0;
  ctx = { db: openDb(':memory:'), dataDir: '/tmp/a' + Math.random(), log: () => {} };
  await ctx.db.prepare("INSERT INTO zalo_accounts (id,label) VALUES ('me','Nick')").run();
});

describe('thứ tự ưu tiên', () => {
  it('hội thoại > nick-dm/nick-group > mặc định', async () => {
    bot('d'); bot('n1'); bot('n2'); bot('c');
    await ingestMessage(ctx, msg()); await ingestMessage(ctx, msg({ kind: 'group', peerId: 'grp' }));
    const dm = await convOf('dm1'); const gr = await convOf('grp');
    expect(await resolveEffective(ctx, dm, 'me', 'dm')).toMatchObject({ botSource: 'default', botName: 'Bot d', mode: 'on', modeSource: 'nick-dm' });
    expect(await resolveEffective(ctx, gr, 'me', 'group')).toMatchObject({ mode: 'on', modeSource: 'nick-group' });
    await setAssignment(ctx, 'me', { dm: { botId: 'n1', mode: 'off' }, group: { botId: 'n2', mode: 'on', dailyCap: 5 } });
    expect(await resolveEffective(ctx, dm, 'me', 'dm')).toMatchObject({ botId: 'n1', botSource: 'nick-dm', mode: 'off' });
    expect(await resolveEffective(ctx, gr, 'me', 'group')).toMatchObject({ botId: 'n2', botSource: 'nick-group', mode: 'on' });
    expect(await resolveEffective(ctx, { bot_id: 'c', ai_mode_override: 'draft' }, 'me', 'dm')).toMatchObject({ botId: 'c', botSource: 'conversation', mode: 'on', modeSource: 'conversation' });
    // Ghi đè chỉ bot, chế độ vẫn theo nick
    expect(await resolveEffective(ctx, { bot_id: 'c', ai_mode_override: null }, 'me', 'dm')).toMatchObject({ botSource: 'conversation', mode: 'off', modeSource: 'nick-dm' });
  });
  it('hội thoại mới không chép cứng chế độ: đổi mặc định nick áp ngay', async () => {
    bot('d');
    await ingestMessage(ctx, msg());
    expect((await convOf('dm1')).ai_mode_override).toBeNull();
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: null, mode: 'off' } });
    m.role.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, (await convOf('dm1')).id, { manual: false })).toMatchObject({ ok: false });
    expect(m.role).not.toHaveBeenCalled();
    expect((await acts((await convOf('dm1')).id)).some((a) => a.kind === 'skip' && a.reason.startsWith('bot-off'))).toBe(true);
  });
  it('dùng bot ghép (runBotById) và ghi nhật ký nguồn', async () => {
    bot('n1');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'n1', mode: 'on' } });
    await ingestMessage(ctx, msg());
    m.byId.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, (await convOf('dm1')).id, { manual: false })).toMatchObject({ ok: true, action: 'reply' });
    expect(m.byId.mock.calls[0]![1]).toBe('n1');
    expect(m.role).not.toHaveBeenCalled();
    expect((await acts((await convOf('dm1')).id)).find((a) => a.kind === 'bot-used')!.reason).toContain('nick (chat cá nhân)');
  });
});

describe('nhóm', () => {
  const groupDraft = () => setAssignment(ctx, 'me', { dm: { botId: null, mode: 'on' }, group: { botId: 'd', mode: 'on', dailyCap: 2 } });
  it('nhóm chưa giao bot -> không soạn, không rơi về bot mặc định', async () => {
    bot('d');
    await setAssignment(ctx, 'me', { dm: { botId: null, mode: 'on' }, group: { botId: null, mode: 'on', dailyCap: 5 } });
    await ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true }));
    expect(await resolveEffective(ctx, await convOf('grp'), 'me', 'group')).toMatchObject({ botId: null, botName: null });
    expect(await runBotTurn(ctx, (await convOf('grp')).id, { manual: false })).toMatchObject({ ok: false });
    expect(await runBotTurn(ctx, (await convOf('grp')).id, { manual: true })).toMatchObject({ ok: false, reason: expect.stringContaining('chưa giao') });
    expect(m.role).not.toHaveBeenCalled();
    expect(m.byId).not.toHaveBeenCalled();
    expect((await acts((await convOf('grp')).id)).some((x) => x.reason.includes('group-no-bot'))).toBe(true);
  });
  it('giao từng nhóm cho bot khác nhau qua POST /threads/assign', async () => {
    bot('b1'); bot('b2');
    await setAssignment(ctx, 'me', { dm: { botId: null, mode: 'on' }, group: { botId: null, mode: 'on', dailyCap: 5 } });
    await ingestMessage(ctx, msg({ kind: 'group', peerId: 'g1', mentionsMe: true }));
    await ingestMessage(ctx, msg({ kind: 'group', peerId: 'g2', mentionsMe: true }));
    await ingestMessage(ctx, msg({ kind: 'group', peerId: 'g3', mentionsMe: true }));
    const app = careRoutes(ctx);
    const post = (body: unknown) => app.request('/threads/assign', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
    expect((await post({ ids: [(await convOf('g1')).id, (await convOf('g2')).id], botId: 'b1' })).status).toBe(200);
    expect((await post({ ids: [(await convOf('g3')).id], botId: 'b2' })).status).toBe(200);
    expect((await post({ ids: [(await convOf('g3')).id], botId: 'khong-co' })).status).toBe(400);
    expect(await resolveEffective(ctx, await convOf('g1'), 'me', 'group')).toMatchObject({ botId: 'b1', botSource: 'conversation' });
    expect(await resolveEffective(ctx, await convOf('g2'), 'me', 'group')).toMatchObject({ botId: 'b1' });
    expect(await resolveEffective(ctx, await convOf('g3'), 'me', 'group')).toMatchObject({ botId: 'b2' });
    const list = await (await app.request('/threads?tab=all&kind=group')).json() as { threads: { kind: string }[] };
    expect(list.threads).toHaveLength(3);
    expect(list.threads.every((t) => t.kind === 'group')).toBe(true);
    expect((await post({ ids: [(await convOf('g1')).id], botId: null })).status).toBe(200);
    expect(await resolveEffective(ctx, await convOf('g1'), 'me', 'group')).toMatchObject({ botId: null });
  });
  it('không nhắc -> bỏ qua; ingest không hẹn bot', async () => {
    bot('d'); await groupDraft();
    const hook = vi.fn();
    await ingestMessage(ctx, msg({ kind: 'group' }), { onCustomerMessage: hook });
    expect(hook).not.toHaveBeenCalled();
    m.byId.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, (await convOf('grp')).id, { manual: false })).toMatchObject({ ok: false });
    expect(m.byId).not.toHaveBeenCalled();
    expect((await acts((await convOf('grp')).id))[0]!.reason).toContain('group-no-mention');
  });
  it('có @nhắc -> soạn nháp bằng prompt nhóm', async () => {
    bot('d'); await groupDraft();
    const hook = vi.fn();
    await ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true, text: '@Nick giá bao nhiêu' }), { onCustomerMessage: hook });
    expect(hook).toHaveBeenCalled();
    m.byId.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, (await convOf('grp')).id, { manual: false })).toMatchObject({ ok: true, action: 'reply' });
    const arg = m.byId.mock.calls[0]![2];
    expect(arg.system).toContain('NHÓM Zalo');
    expect(arg.prompt).toContain('An [nhắc bạn]: @Nick giá bao nhiêu');
  });
  it('quote tin của mình -> soạn', async () => {
    bot('d'); await groupDraft();
    await ingestMessage(ctx, msg({ kind: 'group', quoteOfMine: true }));
    m.byId.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, (await convOf('grp')).id, { manual: false })).toMatchObject({ ok: true });
  });
  it('trần câu/ngày của nhóm', async () => {
    bot('d'); await groupDraft();
    m.byId.mockResolvedValue(REPLY);
    for (let i = 0; i < 3; i++) {
      await ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true }));
      const r = await runBotTurn(ctx, (await convOf('grp')).id, { manual: false });
      expect(r.ok).toBe(i < 2);
    }
    expect(m.byId).toHaveBeenCalledTimes(2);
    expect((await acts((await convOf('grp')).id)).at(-1)!.reason).toContain('cap');
  });
  it('người thật vừa trả lời trong nhóm -> nhường', async () => {
    bot('d'); await groupDraft();
    await ingestMessage(ctx, msg({ kind: 'group', isSelf: true, text: 'để mình xem' }));
    await ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true }));
    expect(await runBotTurn(ctx, (await convOf('grp')).id, { manual: false })).toMatchObject({ ok: false });
    expect((await acts((await convOf('grp')).id)).some((a) => a.reason.includes('human-recent'))).toBe(true);
  });
  it('normalize lấy mentions/quote của zca-js', () => {
    const base = { type: 1, threadId: 'g', isSelf: false, data: { msgId: '1', ts: '1', content: 'x', dName: 'A' } };
    expect(normalize('me', { ...base, data: { ...base.data, mentions: [{ uid: 'me', pos: 0, len: 3, type: 0 }] } })).toMatchObject({ mentionsMe: true, quoteOfMine: false });
    expect(normalize('me', { ...base, data: { ...base.data, mentions: [{ uid: 'other', pos: 0, len: 3, type: 0 }] } })!.mentionsMe).toBe(false);
    expect(normalize('me', { ...base, data: { ...base.data, quote: { ownerId: 'me' } } })!.quoteOfMine).toBe(true);
    expect(normalize('me', { ...base, data: { ...base.data, quote: { ownerId: 'x' } } })!.quoteOfMine).toBe(false);
  });
  it('buildPrompt nhóm', () => {
    expect(buildPrompt([{ id: 1, sender: 'customer', text: 'hi', kind: 'text', sent_at: '', sender_name: 'Bình', quote_of_mine: 1 }], 'group')).toContain('Bình [nhắc bạn]: hi');
  });
});

describe('bot ghép bị paused / xoá', () => {
  it('paused -> lỗi, không đổi sang bot khác', async () => {
    bot('p', { paused: 1 }); bot('d');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'p', mode: 'on' } });
    await ingestMessage(ctx, msg());
    m.byId.mockImplementation(real.runBotById);
    const r = await runBotTurn(ctx, (await convOf('dm1')).id, { manual: false });
    expect(r).toMatchObject({ ok: false });
    expect(m.role).not.toHaveBeenCalled();
    expect((await acts((await convOf('dm1')).id)).some((a) => a.kind === 'bot-error' && a.reason.startsWith('PAUSED'))).toBe(true);
    expect(await ctx.db.prepare('SELECT COUNT(*) n FROM care_drafts').get()).toEqual({ n: 0 });
  });
  it('bị xoá -> về bot mặc định, có nhật ký', async () => {
    bot('d');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'gone', mode: 'on' } });
    await ingestMessage(ctx, msg());
    m.role.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, (await convOf('dm1')).id, { manual: false })).toMatchObject({ ok: true });
    expect(m.byId).not.toHaveBeenCalled();
    expect(m.role).toHaveBeenCalled();
    expect((await acts((await convOf('dm1')).id)).some((a) => a.kind === 'bot-fallback')).toBe(true);
  });
});

describe('API', () => {
  it('assignment + PATCH hội thoại trả về giá trị hiệu lực', async () => {
    bot('n1');
    await ingestMessage(ctx, msg());
    const app = careRoutes(ctx);
    const put = await app.request('/accounts/me/assignment', { method: 'PUT', body: JSON.stringify({ dm: { botId: 'n1', mode: 'off' }, group: { botId: null, mode: 'off', dailyCap: 7 } }) });
    expect(put.status).toBe(200);
    expect((await (await app.request('/accounts/me/assignment')).json() as any).group.dailyCap).toBe(7);
    expect((await app.request('/accounts/me/assignment', { method: 'PUT', body: JSON.stringify({ dm: { botId: 'nope', mode: 'on' }, group: { botId: null, mode: 'off', dailyCap: 7 } }) })).status).toBe(400);
    const id = (await convOf('dm1')).id;
    const r = await (await app.request(`/threads/${id}`, { method: 'PATCH', body: JSON.stringify({ aiMode: 'on' }) })).json() as any;
    expect(r.thread).toMatchObject({ aiMode: 'on', aiModeOverride: 'on', botId: null, effective: { botId: 'n1', botName: 'Bot n1', botSource: 'nick-dm', modeSource: 'conversation' } });
    const r2 = await (await app.request(`/threads/${id}`, { method: 'PATCH', body: JSON.stringify({ aiMode: null, botId: null }) })).json() as any;
    expect(r2.thread).toMatchObject({ aiMode: 'off', aiModeOverride: null });
  });
});

describe('giả lập', () => {
  it('chạy bot như thật nhưng không tạo hội thoại/nháp; bộ lọc chặn trước khi gọi bot', async () => {
    bot('b1');
    const app = careRoutes(ctx);
    const sim = async (body: unknown) => (await app.request('/simulate', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })).json() as Promise<any>;
    m.byId.mockResolvedValue(REPLY);
    const r = await sim({ botId: 'b1', kind: 'dm', messages: [{ sender: 'customer', text: 'cho mình hỏi giá' }] });
    expect(r).toMatchObject({ stage: 'bot', action: 'reply', text: 'dạ ok' });
    expect(m.byId.mock.calls[0]![2].prompt).toContain('Khách: cho mình hỏi giá');
    // nhóm không @nhắc: bộ lọc chặn, không gọi bot
    const g = await sim({ botId: 'b1', kind: 'group', messages: [{ sender: 'customer', text: 'ai biết không', name: 'An' }] });
    expect(g).toMatchObject({ stage: 'filter', action: 'skip' });
    expect(await sim({ botId: 'b1', kind: 'dm', messages: [{ sender: 'customer', text: 'ok' }] })).toMatchObject({ stage: 'filter', action: 'skip' });
    expect(m.byId).toHaveBeenCalledTimes(1);
    expect(((await ctx.db.prepare('SELECT COUNT(*) AS n FROM care_conversations').get()) as any).n).toBe(0);
    expect(((await ctx.db.prepare('SELECT COUNT(*) AS n FROM care_drafts').get()) as any).n).toBe(0);
    expect(((await ctx.db.prepare('SELECT COUNT(*) AS n FROM care_activity').get()) as any).n).toBe(0);
  });
});


describe('bot bật: tự trả lời lên Zalo', () => {
  const okImgs = () => vi.fn(async () => ({ status: 200 as const, body: { ok: true as const, messageId: 1, duplicate: false } }));
  const okSend = () => vi.fn(async () => ({ status: 200 as const, body: { ok: true as const, messageId: 99, duplicate: false } }));
  it('gửi thẳng, hiện đang soạn, không để lại nháp', async () => {
    bot('n1');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'n1', mode: 'on' } });
    await ingestMessage(ctx, msg());
    m.byId.mockResolvedValue(REPLY);
    const deliver = { typing: vi.fn(async () => true), send: okSend(), sendImages: okImgs() };
    const id = (await convOf('dm1')).id;
    expect(await runBotTurn(ctx, id, { manual: false, deliver })).toMatchObject({ ok: true, action: 'sent', messageId: 99 });
    expect(deliver.typing).toHaveBeenCalled();
    expect(deliver.send).toHaveBeenCalledTimes(1);
    expect((deliver.send.mock.calls[0] as unknown[])[1]).toBe('dạ ok');
    expect(await ctx.db.prepare("SELECT COUNT(*) n FROM care_drafts WHERE conversation_id=?").get(id)).toEqual({ n: 0 });
    expect((await acts(id)).some((a) => a.kind === 'reply-sent')).toBe(true);
  });
  it('gửi bị chặn -> lưu nháp và ghi lý do', async () => {
    bot('n1');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'n1', mode: 'on' } });
    await ingestMessage(ctx, msg());
    m.byId.mockResolvedValue(REPLY);
    const deliver = { typing: vi.fn(async () => false), send: vi.fn(async () => ({ status: 422 as const, body: { ok: false as const, code: 'SEND_OFF', error: 'tắt gửi' } })), sendImages: okImgs() };
    const id = (await convOf('dm1')).id;
    expect(await runBotTurn(ctx, id, { manual: false, deliver })).toMatchObject({ ok: true, action: 'reply' });
    expect(await ctx.db.prepare("SELECT COUNT(*) n FROM care_drafts WHERE conversation_id=? AND status='open'").get(id)).toEqual({ n: 1 });
    expect((await acts(id)).find((a) => a.kind === 'send-error')!.reason).toContain('SEND_OFF');
  });
  it('nhóm: trả lời trích đúng tin vừa @nhắc nick', async () => {
    bot('d');
    await setAssignment(ctx, 'me', { dm: { botId: null, mode: 'on' }, group: { botId: 'd', mode: 'on', dailyCap: 5 } });
    await ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true, text: '@nick alo' }));
    await ingestMessage(ctx, msg({ kind: 'group', text: 'chuyện khác' }));
    m.byId.mockResolvedValue(REPLY);
    const deliver = { typing: vi.fn(async () => true), send: okSend(), sendImages: okImgs() };
    const id = (await convOf('grp')).id;
    expect(await runBotTurn(ctx, id, { manual: false, deliver })).toMatchObject({ ok: true, action: 'sent' });
    const mentioned = (await ctx.db.prepare("SELECT id FROM zalo_messages WHERE text='@nick alo'").get()) as { id: number };
    expect((deliver.send.mock.calls[0] as unknown[])[4]).toEqual({ replyToId: mentioned.id });
  });
  it('"Nhờ bot soạn" (manual) vẫn chỉ lưu nháp, không gửi', async () => {
    bot('n1');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'n1', mode: 'on' } });
    await ingestMessage(ctx, msg());
    m.byId.mockResolvedValue(REPLY);
    const deliver = { typing: vi.fn(async () => true), send: okSend(), sendImages: okImgs() };
    expect(await runBotTurn(ctx, (await convOf('dm1')).id, { manual: true, deliver })).toMatchObject({ ok: true, action: 'reply' });
    expect(deliver.send).not.toHaveBeenCalled();
    expect(deliver.typing).not.toHaveBeenCalled();
  });
});

describe('chế độ soạn nháp chờ duyệt', () => {
  it('lưu/đọc DB: draft <-> suggest, không lẫn với bật', async () => {
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: null, mode: 'draft' } });
    expect(await ctx.db.prepare("SELECT dm_mode FROM care_account_assignments WHERE account_id='me'").get()).toEqual({ dm_mode: 'suggest' });
    expect((await getAssignment(ctx, 'me')).dm.mode).toBe('draft');
    expect(await resolveEffective(ctx, { bot_id: null, ai_mode_override: 'suggest' }, 'me', 'dm')).toMatchObject({ mode: 'draft', modeSource: 'conversation' });
  });
  it('tin khách tự gọi bot, chỉ lưu nháp: không gửi, không hiện đang soạn', async () => {
    bot('n1');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'n1', mode: 'draft' } });
    await ingestMessage(ctx, msg());
    m.byId.mockResolvedValue(REPLY);
    const deliver = { typing: vi.fn(async () => true), send: vi.fn(), sendImages: vi.fn() };
    const id = (await convOf('dm1')).id;
    expect(await runBotTurn(ctx, id, { manual: false, deliver })).toMatchObject({ ok: true, action: 'reply' });
    expect(deliver.send).not.toHaveBeenCalled();
    expect(deliver.typing).not.toHaveBeenCalled();
    expect(await ctx.db.prepare("SELECT text FROM care_drafts WHERE conversation_id=? AND status='open'").get(id)).toEqual({ text: 'dạ ok' });
  });
  it('bot nhờ người thật: không nhắn câu báo tạm', async () => {
    bot('n1');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'n1', mode: 'draft' } });
    await ingestMessage(ctx, msg());
    m.byId.mockResolvedValue({ ok: true, text: '{"action":"handoff","text":"dạ em hỏi lại ạ","reason":"khó"}', botName: 'B' });
    const deliver = { typing: vi.fn(async () => true), send: vi.fn(), sendImages: vi.fn() };
    expect(await runBotTurn(ctx, (await convOf('dm1')).id, { manual: false, deliver })).toMatchObject({ ok: true, action: 'handoff' });
    expect(deliver.send).not.toHaveBeenCalled();
  });
});

describe('bot bật: nhờ người thật', () => {
  const HANDOFF = { ok: true, text: '{"action":"handoff","text":"Dạ để em hỏi lại rồi báo mình nhé","reason":"thiếu thông tin"}', botName: 'B' };
  const okImgs = () => vi.fn(async () => ({ status: 200 as const, body: { ok: true as const, messageId: 1, duplicate: false } }));
  const okSend = () => vi.fn(async () => ({ status: 200 as const, body: { ok: true as const, messageId: 7, duplicate: false } }));
  it('nhóm: nhắn câu báo hỏi lại, không khoá nhóm', async () => {
    bot('d');
    await setAssignment(ctx, 'me', { dm: { botId: null, mode: 'on' }, group: { botId: 'd', mode: 'on', dailyCap: 5 } });
    await ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true }));
    m.byId.mockResolvedValue(HANDOFF);
    const deliver = { typing: vi.fn(async () => true), send: okSend(), sendImages: okImgs() };
    expect(await runBotTurn(ctx, (await convOf('grp')).id, { manual: false, deliver })).toMatchObject({ ok: true, action: 'handoff' });
    expect((deliver.send.mock.calls[0] as unknown[])[1]).toBe('Dạ để em hỏi lại rồi báo mình nhé');
    expect((await convOf('grp')).needs_human).toBe(0);
  });
  it('chat 1-1: nhắn câu báo hỏi lại rồi chờ người thật', async () => {
    bot('n1');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'n1', mode: 'on' } });
    await ingestMessage(ctx, msg());
    m.byId.mockResolvedValue(HANDOFF);
    const deliver = { typing: vi.fn(async () => true), send: okSend(), sendImages: okImgs() };
    expect(await runBotTurn(ctx, (await convOf('dm1')).id, { manual: false, deliver })).toMatchObject({ ok: true, action: 'handoff' });
    expect(deliver.send).toHaveBeenCalledTimes(1);
    expect((await convOf('dm1')).needs_human).toBe(1);
  });
});

describe('trả lời bù sau khi khởi động lại', () => {
  it('chỉ hẹn hội thoại có tin khách còn mới và chưa xử lý', async () => {
    const { catchUpBotTurns, cancelAllBotTimers } = await import('./bot.js');
    const now = Date.now();
    await ingestMessage(ctx, msg({ peerId: 'fresh', sentAtMs: now - 60_000 }));
    await ingestMessage(ctx, msg({ peerId: 'old', sentAtMs: now - 3600_000 }));
    await ingestMessage(ctx, msg({ peerId: 'mine', sentAtMs: now - 60_000 }));
    await ingestMessage(ctx, msg({ peerId: 'mine', isSelf: true, sentAtMs: now - 30_000 }));
    cancelAllBotTimers();
    expect(await catchUpBotTurns(ctx, 'me', undefined, now)).toBe(1);
    cancelAllBotTimers();
  });
});

describe('một luồng GenBot cho mỗi hội thoại', () => {
  const R = (thread: string, extra: Record<string, unknown> = {}) => ({ ok: true, text: '{"action":"skip","reason":"x"}', botName: 'B', botDbId: 'n1', thread, chars: 100, ...extra });
  const setup = async () => {
    bot('n1');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'n1', mode: 'on' } });
  };
  it('lượt sau dùng lại luồng, chỉ gửi tin mới, không gửi lại lời dặn', async () => {
    await setup();
    await ingestMessage(ctx, msg({ text: 'tin một' }));
    m.byId.mockResolvedValueOnce(R('t-1'));
    await runBotTurn(ctx, (await convOf('dm1')).id, { manual: false });
    const first = m.byId.mock.calls[0]![2];
    expect(first.thread).toBeUndefined();
    expect(first.system).toContain('Quy tắc');
    await ingestMessage(ctx, msg({ text: 'tin hai' }));
    m.byId.mockResolvedValueOnce(R('t-1'));
    await runBotTurn(ctx, (await convOf('dm1')).id, { manual: false });
    const second = m.byId.mock.calls[1]![2];
    expect(second).toMatchObject({ thread: 't-1', system: '' });
    expect(second.prompt).toContain('tin hai');
    expect(second.prompt).not.toContain('tin một');
    expect(await ctx.db.prepare('SELECT thread, turns FROM care_bot_threads').get()).toEqual({ thread: 't-1', turns: 2 });
  });
  it('luồng đầy thì mở luồng mới với đủ lời dặn', async () => {
    await setup();
    await ingestMessage(ctx, msg());
    const id = (await convOf('dm1')).id;
    await ctx.db.prepare('INSERT INTO care_bot_threads (conversation_id, bot_db_id, thread, turns, chars, last_msg_id, created_ms) VALUES (?,?,?,?,?,?,?)').run(id, 'n1', 't-old', 30, 1000, 0, Date.now());
    m.byId.mockResolvedValueOnce(R('t-new'));
    await runBotTurn(ctx, id, { manual: false });
    const input = m.byId.mock.calls[0]![2];
    expect(input.thread).toBeUndefined();
    expect(input.system).toContain('Quy tắc');
    expect(await ctx.db.prepare('SELECT thread, turns FROM care_bot_threads').get()).toEqual({ thread: 't-new', turns: 1 });
    expect((await acts(id)).some((a) => a.kind === 'thread-new')).toBe(true);
  });
});

describe('chống hai bot của mình đáp nhau', () => {
  it('tin @nhắc do bot của nick khác gửi thì bỏ qua; người thật nhắc thì vẫn trả lời', async () => {
    bot('d');
    await ctx.db.prepare("INSERT INTO zalo_accounts (id,label) VALUES ('other','Nick 2')").run();
    await setAssignment(ctx, 'me', { dm: { botId: null, mode: 'on' }, group: { botId: 'd', mode: 'on', dailyCap: 5 } });
    await ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true, extId: 'bot-msg-1', text: '@nick ơi' }));
    // Cùng tin đó, phía nick kia ghi là bot (agent) gửi.
    const oth = Number((await ctx.db.prepare("INSERT INTO zalo_threads (account_id, peer_id, kind, name) VALUES ('other','grp','group','G')").run()).lastInsertRowid);
    await ctx.db.prepare("INSERT INTO zalo_messages (account_id, thread_id, ext_id, sender, kind, text, sent_at) VALUES ('other', ?, 'bot-msg-1', 'agent', 'text', '@nick ơi', datetime('now'))").run(oth);
    expect(await runBotTurn(ctx, (await convOf('grp')).id, { manual: false })).toMatchObject({ ok: false });
    expect(m.byId).not.toHaveBeenCalled();
    expect((await acts((await convOf('grp')).id)).some((a) => a.reason.startsWith('own-bot'))).toBe(true);
    await ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true, text: '@nick người thật hỏi' }));
    m.byId.mockResolvedValue({ ...REPLY, botDbId: 'd' });
    expect(await runBotTurn(ctx, (await convOf('grp')).id, { manual: false })).toMatchObject({ ok: true });
  });
});

describe('đổi sản phẩm thì mở luồng mới', () => {
  it('lời dặn/danh mục khác dấu vân tay -> luồng mới', async () => {
    bot('n1');
    await setAssignment(ctx, 'me', { ...(await getAssignment(ctx, 'me')), dm: { botId: 'n1', mode: 'on' } });
    await ingestMessage(ctx, msg());
    const id = (await convOf('dm1')).id;
    await ctx.db.prepare("INSERT INTO care_bot_threads (conversation_id, bot_db_id, thread, turns, chars, last_msg_id, created_ms, catalog_hash) VALUES (?,?,?,?,?,?,?,?)").run(id, 'n1', 't-old', 1, 100, 0, Date.now(), 'hash-cu');
    m.byId.mockResolvedValueOnce({ ok: true, text: '{"action":"skip"}', botName: 'B', botDbId: 'n1', thread: 't-new', chars: 10 });
    await runBotTurn(ctx, id, { manual: false });
    expect(m.byId.mock.calls[0]![2].thread).toBeUndefined();
    expect((await acts(id)).find((a) => a.kind === 'thread-new')!.reason).toContain('Sản phẩm hoặc lời dặn vừa đổi');
  });
});
