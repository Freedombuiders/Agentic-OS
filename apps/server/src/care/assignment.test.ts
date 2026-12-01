import { beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { normalize } from '../zalo/manager.js';
import type { NormalizedMessage } from '../zalo/types.js';
import { createCipher } from '../crypto.js';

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
  ctx.db.prepare('INSERT INTO bots (id,name,role,bot_id,base_url,key_cipher,key_last4,max_runs_day,paused) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, `Bot ${id}`, o.role ?? 'cskh', `g-${id}`, 'http://127.0.0.1:8800', c.encrypt('secret-key-abcd'), 'abcd', 50, o.paused ?? 0);
}
function msg(o: Partial<NormalizedMessage> & { kind?: 'dm' | 'group' } = {}): NormalizedMessage {
  seq++;
  return { accountId: 'me', peerId: o.kind === 'group' ? 'grp' : 'dm1', kind: 'dm', isSelf: false, extId: `e${seq}`, text: 'cho mình hỏi giá', msgKind: 'text', sentAtMs: Date.now() + seq, senderName: 'An', ...o };
}
const convOf = (peer: string) => ctx.db.prepare('SELECT c.* , t.account_id, t.kind FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE t.peer_id=?').get(peer) as any;
const acts = (id: number) => (ctx.db.prepare('SELECT kind, reason FROM care_activity WHERE conversation_id=? ORDER BY id').all(id) as any[]);

beforeEach(() => {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  m.role.mockReset(); m.byId.mockReset(); seq = 0;
  ctx = { db: openDb(':memory:'), dataDir: '/tmp/a' + Math.random(), log: () => {} };
  ctx.db.prepare("INSERT INTO zalo_accounts (id,label) VALUES ('me','Nick')").run();
});

describe('thứ tự ưu tiên', () => {
  it('hội thoại > nick-dm/nick-group > mặc định', () => {
    bot('d'); bot('n1'); bot('n2'); bot('c');
    ingestMessage(ctx, msg()); ingestMessage(ctx, msg({ kind: 'group', peerId: 'grp' }));
    const dm = convOf('dm1'); const gr = convOf('grp');
    expect(resolveEffective(ctx, dm, 'me', 'dm')).toMatchObject({ botSource: 'default', botName: 'Bot d', mode: 'draft', modeSource: 'nick-dm' });
    expect(resolveEffective(ctx, gr, 'me', 'group')).toMatchObject({ mode: 'observe', modeSource: 'nick-group' });
    setAssignment(ctx, 'me', { dm: { botId: 'n1', mode: 'observe' }, group: { botId: 'n2', mode: 'draft', dailyCap: 5 } });
    expect(resolveEffective(ctx, dm, 'me', 'dm')).toMatchObject({ botId: 'n1', botSource: 'nick-dm', mode: 'observe' });
    expect(resolveEffective(ctx, gr, 'me', 'group')).toMatchObject({ botId: 'n2', botSource: 'nick-group', mode: 'draft' });
    expect(resolveEffective(ctx, { bot_id: 'c', ai_mode_override: 'draft' }, 'me', 'dm')).toMatchObject({ botId: 'c', botSource: 'conversation', mode: 'draft', modeSource: 'conversation' });
    // Ghi đè chỉ bot, chế độ vẫn theo nick
    expect(resolveEffective(ctx, { bot_id: 'c', ai_mode_override: null }, 'me', 'dm')).toMatchObject({ botSource: 'conversation', mode: 'observe', modeSource: 'nick-dm' });
  });
  it('hội thoại mới không chép cứng chế độ: đổi mặc định nick áp ngay', async () => {
    bot('d');
    ingestMessage(ctx, msg());
    expect(convOf('dm1').ai_mode_override).toBeNull();
    setAssignment(ctx, 'me', { ...getAssignment(ctx, 'me'), dm: { botId: null, mode: 'observe' } });
    m.role.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, convOf('dm1').id, { manual: false })).toMatchObject({ ok: false });
    expect(m.role).not.toHaveBeenCalled();
    expect(acts(convOf('dm1').id).some((a) => a.kind === 'skip' && a.reason.startsWith('observe'))).toBe(true);
  });
  it('dùng bot ghép (runBotById) và ghi nhật ký nguồn', async () => {
    bot('n1');
    setAssignment(ctx, 'me', { ...getAssignment(ctx, 'me'), dm: { botId: 'n1', mode: 'draft' } });
    ingestMessage(ctx, msg());
    m.byId.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, convOf('dm1').id, { manual: false })).toMatchObject({ ok: true, action: 'reply' });
    expect(m.byId.mock.calls[0]![1]).toBe('n1');
    expect(m.role).not.toHaveBeenCalled();
    expect(acts(convOf('dm1').id).find((a) => a.kind === 'bot-used')!.reason).toContain('nick (chat cá nhân)');
  });
});

describe('nhóm', () => {
  const groupDraft = () => setAssignment(ctx, 'me', { dm: { botId: null, mode: 'draft' }, group: { botId: null, mode: 'draft', dailyCap: 2 } });
  it('không nhắc -> bỏ qua; ingest không hẹn bot', async () => {
    bot('d'); groupDraft();
    const hook = vi.fn();
    ingestMessage(ctx, msg({ kind: 'group' }), { onCustomerMessage: hook });
    expect(hook).not.toHaveBeenCalled();
    m.role.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, convOf('grp').id, { manual: false })).toMatchObject({ ok: false });
    expect(m.role).not.toHaveBeenCalled();
    expect(acts(convOf('grp').id)[0]!.reason).toContain('group-no-mention');
  });
  it('có @nhắc -> soạn nháp bằng prompt nhóm', async () => {
    bot('d'); groupDraft();
    const hook = vi.fn();
    ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true, text: '@Nick giá bao nhiêu' }), { onCustomerMessage: hook });
    expect(hook).toHaveBeenCalled();
    m.role.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, convOf('grp').id, { manual: false })).toMatchObject({ ok: true, action: 'reply' });
    const arg = m.role.mock.calls[0]![2];
    expect(arg.system).toContain('NHÓM Zalo');
    expect(arg.prompt).toContain('An [nhắc bạn]: @Nick giá bao nhiêu');
  });
  it('quote tin của mình -> soạn', async () => {
    bot('d'); groupDraft();
    ingestMessage(ctx, msg({ kind: 'group', quoteOfMine: true }));
    m.role.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, convOf('grp').id, { manual: false })).toMatchObject({ ok: true });
  });
  it('trần câu/ngày của nhóm', async () => {
    bot('d'); groupDraft();
    m.role.mockResolvedValue(REPLY);
    for (let i = 0; i < 3; i++) {
      ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true }));
      const r = await runBotTurn(ctx, convOf('grp').id, { manual: false });
      expect(r.ok).toBe(i < 2);
    }
    expect(m.role).toHaveBeenCalledTimes(2);
    expect(acts(convOf('grp').id).at(-1)!.reason).toContain('cap');
  });
  it('người thật vừa trả lời trong nhóm -> nhường', async () => {
    bot('d'); groupDraft();
    ingestMessage(ctx, msg({ kind: 'group', isSelf: true, text: 'để mình xem' }));
    ingestMessage(ctx, msg({ kind: 'group', mentionsMe: true }));
    expect(await runBotTurn(ctx, convOf('grp').id, { manual: false })).toMatchObject({ ok: false });
    expect(acts(convOf('grp').id).some((a) => a.reason.includes('human-recent'))).toBe(true);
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
    setAssignment(ctx, 'me', { ...getAssignment(ctx, 'me'), dm: { botId: 'p', mode: 'draft' } });
    ingestMessage(ctx, msg());
    m.byId.mockImplementation(real.runBotById);
    const r = await runBotTurn(ctx, convOf('dm1').id, { manual: false });
    expect(r).toMatchObject({ ok: false });
    expect(m.role).not.toHaveBeenCalled();
    expect(acts(convOf('dm1').id).some((a) => a.kind === 'bot-error' && a.reason.startsWith('PAUSED'))).toBe(true);
    expect(ctx.db.prepare('SELECT COUNT(*) n FROM care_drafts').get()).toEqual({ n: 0 });
  });
  it('bị xoá -> về bot mặc định, có nhật ký', async () => {
    bot('d');
    setAssignment(ctx, 'me', { ...getAssignment(ctx, 'me'), dm: { botId: 'gone', mode: 'draft' } });
    ingestMessage(ctx, msg());
    m.role.mockResolvedValue(REPLY);
    expect(await runBotTurn(ctx, convOf('dm1').id, { manual: false })).toMatchObject({ ok: true });
    expect(m.byId).not.toHaveBeenCalled();
    expect(m.role).toHaveBeenCalled();
    expect(acts(convOf('dm1').id).some((a) => a.kind === 'bot-fallback')).toBe(true);
  });
});

describe('API', () => {
  it('assignment + PATCH hội thoại trả về giá trị hiệu lực', async () => {
    bot('n1');
    ingestMessage(ctx, msg());
    const app = careRoutes(ctx);
    const put = await app.request('/accounts/me/assignment', { method: 'PUT', body: JSON.stringify({ dm: { botId: 'n1', mode: 'observe' }, group: { botId: null, mode: 'observe', dailyCap: 7 } }) });
    expect(put.status).toBe(200);
    expect((await (await app.request('/accounts/me/assignment')).json() as any).group.dailyCap).toBe(7);
    expect((await app.request('/accounts/me/assignment', { method: 'PUT', body: JSON.stringify({ dm: { botId: 'nope', mode: 'draft' }, group: { botId: null, mode: 'observe', dailyCap: 7 } }) })).status).toBe(400);
    const id = convOf('dm1').id;
    const r = await (await app.request(`/threads/${id}`, { method: 'PATCH', body: JSON.stringify({ aiMode: 'draft' }) })).json() as any;
    expect(r.thread).toMatchObject({ aiMode: 'draft', aiModeOverride: 'draft', botId: null, effective: { botId: 'n1', botName: 'Bot n1', botSource: 'nick-dm', modeSource: 'conversation' } });
    const r2 = await (await app.request(`/threads/${id}`, { method: 'PATCH', body: JSON.stringify({ aiMode: null, botId: null }) })).json() as any;
    expect(r2.thread).toMatchObject({ aiMode: 'observe', aiModeOverride: null });
  });
});

describe('migration 005 giữ dữ liệu cũ', () => {
  it('draft mặc định -> NULL, giá trị khác mặc định -> ghi đè', () => {
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    for (const f of fs.readdirSync(dir).filter((x) => x < '005').sort()) db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
    db.prepare("INSERT INTO zalo_accounts (id,label) VALUES ('a','A')").run();
    const th = (peer: string, kind: string) => Number(db.prepare('INSERT INTO zalo_threads (account_id,peer_id,kind) VALUES (?,?,?)').run('a', peer, kind).lastInsertRowid);
    const cv = (t: number, mode: string) => db.prepare('INSERT INTO care_conversations (thread_id, ai_mode) VALUES (?,?)').run(t, mode);
    cv(th('1', 'dm'), 'draft'); cv(th('2', 'dm'), 'observe'); cv(th('3', 'group'), 'observe'); cv(th('4', 'group'), 'draft');
    db.prepare("INSERT INTO zalo_messages (account_id,thread_id,ext_id,sender,sent_at) VALUES ('a',1,'x','customer','t')").run();
    db.exec(fs.readFileSync(path.join(dir, '005_care_assignment.sql'), 'utf8'));
    const rows = db.prepare('SELECT t.peer_id p, c.ai_mode_override o, c.bot_id b FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id ORDER BY t.id').all();
    expect(rows).toEqual([{ p: '1', o: null, b: null }, { p: '2', o: 'observe', b: null }, { p: '3', o: null, b: null }, { p: '4', o: 'draft', b: null }]);
    expect(db.prepare('SELECT mentions_me, quote_of_mine FROM zalo_messages').get()).toEqual({ mentions_me: 0, quote_of_mine: 0 });
  });
});
