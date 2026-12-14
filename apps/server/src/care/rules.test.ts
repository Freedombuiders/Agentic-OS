import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';
import { DEFAULT_CARE_RULES } from '@aios/shared';
import type { NormalizedMessage } from '../zalo/types.js';
import { settingsOf } from '../pg/settings.js';

const m = vi.hoisted(() => ({ role: vi.fn(), byId: vi.fn() }));
vi.mock('../bots/service.js', async (orig) => {
  const actual = await orig<typeof import('../bots/service.js')>();
  return { ...actual, runBotForRole: m.role, runBotById: m.byId };
});
const { runBotTurn } = await import('./bot.js');
const { ingestMessage } = await import('./ingest.js');
const { careRoutes } = await import('./routes.js');
const { getCareRules, getCareSettings, inQuietHours } = await import('./settings.js');

let ctx: ServerContext;
let seq = 0;
const msg = (o: Partial<NormalizedMessage> = {}): NormalizedMessage => {
  seq++;
  return { accountId: 'me', peerId: 'dm1', kind: 'dm', isSelf: false, extId: `e${seq}`, text: 'cho mình hỏi giá', msgKind: 'text', sentAtMs: Date.now() + seq, senderName: 'An', ...o };
};
const conv = async () => (await ctx.db.prepare('SELECT id FROM care_conversations').get()) as { id: number };
const put = (app: Awaited<ReturnType<typeof careRoutes>>, body: unknown) => app.request('/rules', { method: 'PUT', body: JSON.stringify(body) });

beforeEach(async () => {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  m.role.mockReset(); seq = 0;
  m.role.mockResolvedValue({ ok: true, text: '{"action":"reply","text":"dạ"}', botName: 'B' });
  ctx = { db: openDb(':memory:'), dataDir: '/tmp/r' + Math.random(), log: () => {} };
  await ctx.db.prepare("INSERT INTO zalo_accounts (id,label) VALUES ('me','Nick')").run();
  createCipher('k');
});

describe('rules', () => {
  it('mặc định đúng giá trị cũ', () => {
    expect(getCareRules(ctx)).toEqual(DEFAULT_CARE_RULES);
    const s = getCareSettings(ctx);
    expect(s).toMatchObject({ turnDebounceSeconds: 3, humanPauseMinutes: 30, maxRepliesPerConversationDay: 30, handoffKeywords: ['gặp nhân viên', 'gặp người thật', 'khiếu nại'] });
    expect(inQuietHours(s)).toBe(false);
  });
  it('PUT sai bị từ chối, đúng thì lưu vào care.rules.*', async () => {
    const app = careRoutes(ctx);
    expect((await put(app, { ...DEFAULT_CARE_RULES, quietStartHour: 30 })).status).toBe(400);
    expect((await put(app, { ...DEFAULT_CARE_RULES, maxRepliesPerConversationDay: 0 })).status).toBe(400);
    expect((await put(app, { humanPauseMinutes: 5 })).status).toBe(400);
    const ok = await put(app, { ...DEFAULT_CARE_RULES, humanPauseMinutes: 5 });
    expect(ok.status).toBe(200);
    expect((await (await app.request('/rules')).json()).humanPauseMinutes).toBe(5);
    expect(settingsOf(ctx.db).get('care.rules.humanPauseMinutes')).toBe('5');
  });
  it('bot.ts nhường người thật theo số mới', async () => {
    await ingestMessage(ctx, msg({ isSelf: true, text: 'em chào' }));
    await ingestMessage(ctx, msg());
    const id = (await conv()).id;
    await ctx.db.prepare('UPDATE care_conversations SET last_human_at_ms=? WHERE id=?').run(Date.now() - 10 * 60_000, id);
    expect((await runBotTurn(ctx, id, { manual: false })).ok).toBe(false); // 10 phút < 30
    void settingsOf(ctx.db).set('care.rules.humanPauseMinutes', '5');
    await ctx.db.prepare('UPDATE care_conversations SET last_customer_msg_id=0 WHERE id=?').run(id);
    expect(await runBotTurn(ctx, id, { manual: false })).toMatchObject({ ok: true, action: 'reply' });
  });
  it('bot.ts theo giờ nghỉ', async () => {
    await ingestMessage(ctx, msg());
    const h = new Date().getHours();
    (void settingsOf(ctx.db).set('care.rules.quietEnabled', 'true'), void settingsOf(ctx.db).set('care.rules.quietStartHour', String(h)), void settingsOf(ctx.db).set('care.rules.quietEndHour', String((h + 1) % 24)));
    const r = await runBotTurn(ctx, (await conv()).id, { manual: false });
    expect(r.ok).toBe(false);
    expect(await ctx.db.prepare("SELECT reason FROM care_activity WHERE kind='skip'").get()).toMatchObject({ reason: expect.stringContaining('quiet-hours') });
    expect(m.role).not.toHaveBeenCalled();
  });
  it('bot.ts theo từ khoá duyệt mới: không soạn, đánh dấu Cần bạn', async () => {
    void settingsOf(ctx.db).set('care.rules.handoffKeywords', JSON.stringify(['hoàn tiền']));
    await ingestMessage(ctx, msg({ text: 'cho mình xin hoàn tiền nhé' }));
    await ctx.db.prepare('UPDATE care_conversations SET needs_human=0').run();
    const id = (await conv()).id;
    const r = await runBotTurn(ctx, id, { manual: false });
    expect(r.ok).toBe(false);
    expect(m.role).not.toHaveBeenCalled();
    expect(((await ctx.db.prepare('SELECT needs_human FROM care_conversations WHERE id=?').get(id)) as any).needs_human).toBe(1);
  });
});

describe('activity', () => {
  it('phân trang before/limit, lọc action, ẩn bot-used, kèm bot + nguồn', async () => {
    await ingestMessage(ctx, msg());
    const id = (await conv()).id;
    const ins = ctx.db.prepare('INSERT INTO care_activity (conversation_id, kind, reason) VALUES (?,?,?)');
    await ins.run(id, 'bot-used', 'Bot X · nguồn: mặc định');
    for (let i = 0; i < 5; i++) await ins.run(id, i % 2 ? 'skip' : 'reply-draft', i % 2 ? `cap: lý do ${i}` : `soạn ${i}`);
    const app = careRoutes(ctx);
    const p1 = await (await app.request('/activity?limit=2')).json();
    expect(p1.activity).toHaveLength(2);
    expect(p1.nextBefore).toBe(p1.activity[1].id);
    const p2 = await (await app.request(`/activity?limit=2&before=${p1.nextBefore}`)).json();
    expect(p2.activity.every((a: any) => a.id < p1.nextBefore)).toBe(true);
    const p3 = await (await app.request(`/activity?limit=10&before=${p2.nextBefore}`)).json();
    expect(p3.nextBefore).toBeNull();
    const all = await (await app.request('/activity?limit=50')).json();
    expect(all.activity.some((a: any) => a.kind === 'bot-used')).toBe(false);
    const drafts = await (await app.request('/activity?action=draft')).json();
    expect(drafts.activity.length).toBeGreaterThan(0);
    expect(drafts.activity.every((a: any) => a.action === 'draft')).toBe(true);
    expect(drafts.activity[0]).toMatchObject({ botName: 'Bot X', botSource: 'mặc định', account: 'Nick' });
    const skip = (await (await app.request('/activity?action=skip')).json()).activity[0];
    expect(skip.reason).toBe('lý do 3');
    expect((await app.request('/activity?action=zzz')).status).toBe(400);
  });
});
