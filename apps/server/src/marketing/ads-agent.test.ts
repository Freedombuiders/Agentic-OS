import { beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import type { ServerContext } from '../context.js';
import { getComposioService } from '../composio/service.js';
import { TOOLS } from '../mcp/tools.js';
import { getMarketingService } from './service.js';
import { marketingRoutes } from './routes.js';
import { pickResult, currencyOffset } from './ads-composio.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const KEY = 'ak_secretKEY1234';
const cipher = createCipher('k');
const NOW = '2026-11-30T05:00:00Z'; // 12:00 ngày 30 giờ VN
const j = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });

interface Rec { slug: string; args: any }
/** Composio giả: 1 kết nối metaads, 2 tài khoản quảng cáo (VND và USD). Ghi lại mọi lệnh tool/proxy. */
function fakeComposio(rec: Rec[]) {
  const dayList = (since: string, until: string) => {
    const out: string[] = [];
    for (let d = new Date(`${since}T00:00:00Z`); d <= new Date(`${until}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
    return out;
  };
  return (async (url: any, init: any) => {
    const u = String(url);
    if (init.headers['x-api-key'] !== KEY) return new Response('no', { status: 401 });
    if (u.includes('/connected_accounts/ca_1')) return j({ id: 'ca_1', status: 'ACTIVE', user_id: 'user-x' });
    if (u.includes('/connected_accounts')) return j({ items: [{ id: 'ca_1', toolkit: { slug: 'metaads' }, status: 'ACTIVE', user_id: 'user-x' }, { id: 'ca_old', toolkit: { slug: 'metaads' }, status: 'EXPIRED' }], next_cursor: null });
    const body = JSON.parse(init.body);
    if (u.endsWith('/tools/execute/proxy')) {
      rec.push({ slug: 'PROXY', args: body });
      return j({ data: { success: true }, status: 200 });
    }
    const slug = decodeURIComponent(u.split('/tools/execute/')[1]!);
    const a = body.arguments;
    rec.push({ slug, args: a });
    const ok = (data: unknown) => j({ successful: true, data });
    if (slug === 'METAADS_GET_AD_ACCOUNTS') return ok({ data: [
      { id: 'act_1', name: 'TK VND', currency: 'VND', timezone_name: 'Asia/Ho_Chi_Minh', account_status: 1 },
      { id: 'act_2', name: 'TK USD', currency: 'USD', timezone_name: 'Asia/Ho_Chi_Minh', account_status: 1 },
    ] });
    const vnd = a.ad_account_id === 'act_1' || a.object_id === 'act_1';
    if (slug === 'METAADS_LIST_CAMPAIGNS') return ok({ data: vnd ? [
      { id: '1001', name: 'C1 Lead', effective_status: 'ACTIVE', objective: 'OUTCOME_LEADS', daily_budget: '500000' },
      { id: '1002', name: 'C2 chi 0', effective_status: 'ACTIVE', objective: 'OUTCOME_TRAFFIC', daily_budget: '300000' },
      { id: '1003', name: 'C3 tắt', effective_status: 'PAUSED', objective: 'OUTCOME_TRAFFIC', lifetime_budget: '9000000' },
    ] : [{ id: '2001', name: 'U1', effective_status: 'ACTIVE', objective: 'OUTCOME_SALES', daily_budget: '5000' }] });
    if (slug === 'METAADS_READ_ADSETS') return ok({ data: vnd ? [
      { id: '3001', name: 'S1', campaign_id: '1001', effective_status: 'ACTIVE', daily_budget: '200000' },
      { id: '3002', name: 'S2 CBO', campaign_id: '1002', effective_status: 'ACTIVE' },
    ] : [] });
    if (slug === 'METAADS_GET_INSIGHTS') {
      const days = dayList(a.time_range.since, a.time_range.until);
      if (!vnd) return ok({ data: a.level === 'campaign' ? [{ campaign_id: '2001', campaign_name: 'U1', objective: 'OUTCOME_SALES', date_start: days[days.length - 1], spend: '12.5', impressions: '100', clicks: '5', actions: [{ action_type: 'purchase', value: '2' }, { action_type: 'link_click', value: '5' }] }] : [] });
      const rows = days.map((d) => a.level === 'campaign'
        ? { campaign_id: '1001', campaign_name: 'C1 Lead', objective: 'OUTCOME_LEADS', date_start: d, spend: '700000', impressions: '1000', clicks: '50', actions: [{ action_type: 'link_click', value: '50' }, { action_type: 'lead', value: '4', '7d_click': '4' }] }
        : { campaign_id: '1001', campaign_name: 'C1 Lead', adset_id: '3001', adset_name: 'S1', objective: 'OUTCOME_LEADS', date_start: d, spend: '700000', impressions: '1000', clicks: '50', actions: [{ action_type: 'lead', value: '4' }] });
      return ok({ data: rows });
    }
    if (slug === 'METAADS_SET_AD_OBJECT_STATUS') return ok({ success: true });
    return j({ successful: false, error: `tool lạ ${slug}` });
  }) as typeof fetch;
}

async function setup(mode?: 'manual' | 'approve' | 'auto') {
  const db = openDb(':memory:');
  const ctx: ServerContext = { db, dataDir: '/tmp', log: () => {} };
  const rec: Rec[] = [];
  const f = fakeComposio(rec);
  const comp = getComposioService(ctx, { fetch: f, cipher });
  const sent: string[] = [];
  const botFetch = (async (_u: any, init: any) => { sent.push(JSON.parse(init.body).message); return j({ thread: 'th-1', status: 'working' }, 202); }) as typeof fetch;
  const svc = getMarketingService(ctx, { cipher, now: () => new Date(NOW), actions: { bot: { ui: null }, agent: { fetch: botFetch, cipher, now: () => new Date(NOW) } } });
  void comp.saveKey(KEY);
  if (mode) await db.prepare("UPDATE mkt_ad_accounts SET agent_mode = ?").run(mode);
  return { db, ctx, svc, rec, sent, comp };
}
async function ready(mode?: 'manual' | 'approve' | 'auto') {
  const s = await setup();
  await s.comp.saveKey(KEY);
  await s.svc.startSync(['ads']);
  await s.svc.idle();
  if (mode) await s.db.prepare('UPDATE mkt_ad_accounts SET agent_mode = ?').run(mode);
  return s;
}
const writes = (rec: Rec[]) => rec.filter((r) => r.slug === 'PROXY' || r.slug === 'METAADS_SET_AD_OBJECT_STATUS');

beforeEach(() => resetGate());

describe('pickResult', () => {
  it('chọn loại kết quả theo objective, ưu tiên loại của tài khoản', () => {
    const acts = [{ action_type: 'link_click', value: '50' }, { action_type: 'offsite_conversion.fb_pixel_lead', value: '3' }, { action_type: 'lead', value: '4' }];
    expect(pickResult(acts, 'OUTCOME_LEADS', null)).toEqual({ n: 4, type: 'lead' });
    expect(pickResult(acts, 'OUTCOME_TRAFFIC', null)).toEqual({ n: 50, type: 'link_click' });
    expect(pickResult(acts, 'OUTCOME_SALES', null)).toEqual({ n: 0, type: null });
    expect(pickResult(acts, 'OUTCOME_LEADS', 'offsite_conversion.fb_pixel_lead')).toEqual({ n: 3, type: 'offsite_conversion.fb_pixel_lead' });
    expect(pickResult([{ action_type: 'x', value: '1' }], 'KHAC', null)).toEqual({ n: 0, type: null });
    expect(currencyOffset('vnd')).toBe(1);
    expect(currencyOffset('USD')).toBe(100);
  });
});

describe('đồng bộ Composio', () => {
  it('chỉ có Composio vẫn chạy phần ads; chia offset tiền tệ; kết quả theo objective; chiến dịch chi 0 vẫn hiện', async () => {
    const { svc, db, rec } = await ready();
    expect(svc.hasAdsSource()).toBe(true);
    expect((await svc.syncStatus()).parts.find((p) => p.part === 'ads')!.lastError).toBeNull();
    const accs = await svc.ads.listAccounts();
    expect(accs.map((a) => [a.id, a.source, a.canWrite, a.agent.mode])).toEqual([['act_1', 'composio', true, 'manual'], ['act_2', 'composio', true, 'manual']]);
    expect(accs[0]!.resultType).toBe('lead');
    const ov = await svc.ads.overview('act_1', 7, true);
    expect(ov.campaigns.map((c) => c.externalId).sort()).toEqual(['1001', '1002', '1003']);
    const c1 = ov.campaigns.find((c) => c.externalId === '1001')!;
    expect(c1).toMatchObject({ dailyBudget: 500000, status: 'ACTIVE' });
    expect(c1.kpis).toMatchObject({ spend: 7 * 700000, results: 28 });
    const c2 = ov.campaigns.find((c) => c.externalId === '1002')!;
    expect(c2).toMatchObject({ dailyBudget: 300000, status: 'ACTIVE' });
    expect(c2.kpis.spend).toBe(0);
    expect(ov.campaigns.find((c) => c.externalId === '1003')).toMatchObject({ status: 'PAUSED', dailyBudget: null, lifetimeBudget: 9000000 });
    // USD: ngân sách chia 100, spend giữ nguyên
    const usd = (await svc.ads.overview('act_2', 7, true)).campaigns[0]!;
    expect(usd).toMatchObject({ dailyBudget: 50, status: 'ACTIVE' });
    expect(usd.kpis).toMatchObject({ spend: 12.5, results: 2 });
    // nhóm quảng cáo, kể cả chi 0
    expect((await svc.ads.adsets('act_1', 7)).map((s) => s.externalId).sort()).toEqual(['3001', '3002']);
    expect((await svc.ads.adsets('act_1', 7, '1001'))[0]).toMatchObject({ dailyBudget: 200000, parentName: 'C1 Lead' });
    // ngày chốt: gọi insights theo khoảng một lần mỗi cấp (30 ngày + 7 ngày cho act_1)
    const ins = rec.filter((r) => r.slug === 'METAADS_GET_INSIGHTS' && r.args.object_id === 'act_1');
    expect(ins.map((r) => [r.args.level, r.args.time_range.since, r.args.time_range.until])).toEqual([['campaign', '2026-11-01', '2026-11-30'], ['adset', '2026-11-24', '2026-11-30']]);
    expect(((await db.prepare("SELECT closed FROM mkt_ad_days WHERE account_id='act_1' AND day='2026-11-29'").get()) as any).closed).toBe(1);
    expect(((await db.prepare("SELECT closed FROM mkt_ad_days WHERE account_id='act_1' AND day='2026-11-30'").get()) as any).closed).toBe(0);
    // lượt sau: chỉ 3 ngày gần nhất
    rec.length = 0;
    await db.prepare('UPDATE mkt_sync SET last_run_at = ?').run('2026-11-30T04:00:00Z');
    await svc.startSync(['ads']);
    await svc.idle();
    const ins2 = rec.filter((r) => r.slug === 'METAADS_GET_INSIGHTS' && r.args.object_id === 'act_1');
    expect(ins2.map((r) => [r.args.level, r.args.time_range.since])).toEqual([['campaign', '2026-11-28'], ['adset', '2026-11-28']]);
    expect(writes(rec)).toEqual([]);
  });

  it('tài khoản Rocket trùng mã Meta bị thay bằng bản Composio, giữ mục tiêu CPA', async () => {
    const s = await setup();
    await s.comp.saveKey(KEY);
    await s.db.prepare("INSERT INTO mkt_ad_accounts (id, external_id, name, currency, timezone, target_cpa) VALUES ('77','act_1','Rocket','VND','Asia/Ho_Chi_Minh', 250000)").run();
    await s.svc.startSync(['ads']);
    await s.svc.idle();
    expect(await s.db.prepare("SELECT id FROM mkt_ad_accounts WHERE source='rocket'").all()).toEqual([]);
    expect(((await s.db.prepare("SELECT target_cpa FROM mkt_ad_accounts WHERE id='act_1'").get()) as any).target_cpa).toBe(250000);
  });
});

describe('thao tác của chủ', () => {
  it('tắt, bật, đổi ngân sách áp dụng ngay và cập nhật dữ liệu; USD nhân 100', async () => {
    const { svc, rec } = await ready();
    const a = await svc.actions.create('act_1', { level: 'campaign', entityExternalId: '1001', kind: 'pause', reason: 'thử' });
    expect(a).toMatchObject({ status: 'applied', source: 'owner', entityName: 'C1 Lead' });
    expect(writes(rec)[0]).toMatchObject({ slug: 'METAADS_SET_AD_OBJECT_STATUS', args: { object_id: '1001', status: 'PAUSED' } });
    expect((await svc.ads.overview('act_1', 7, true)).campaigns.find((c) => c.externalId === '1001')!.status).toBe('PAUSED');
    const b = await svc.actions.create('act_1', { level: 'campaign', entityExternalId: '1001', kind: 'resume', reason: '' });
    expect(b.status).toBe('applied');
    expect(writes(rec)[1]!.args.status).toBe('ACTIVE');
    const c = await svc.actions.create('act_1', { level: 'campaign', entityExternalId: '1001', kind: 'budget', toBudget: 600000, reason: '' });
    expect(c).toMatchObject({ status: 'applied', fromBudget: 500000, toBudget: 600000 });
    expect(writes(rec)[2]).toMatchObject({ slug: 'PROXY', args: { endpoint: '/1001?daily_budget=600000', method: 'POST', connected_account_id: 'ca_1' } });
    expect((await svc.ads.overview('act_1', 7, true)).campaigns.find((x) => x.externalId === '1001')!.dailyBudget).toBe(600000);
    await svc.actions.create('act_2', { level: 'campaign', entityExternalId: '2001', kind: 'budget', toBudget: 60, reason: '' });
    expect(writes(rec)[3]!.args.endpoint).toBe('/2001?daily_budget=6000');
    expect(await svc.actions.list({ status: 'applied' })).toHaveLength(4);
  });

  it('lỗi rõ ràng, không ghi: đã tắt, không có ngân sách ngày, tài khoản Rocket, Meta từ chối', async () => {
    const { svc, rec, db } = await ready();
    await expect(svc.actions.create('act_1', { level: 'campaign', entityExternalId: '1003', kind: 'pause', reason: '' })).rejects.toThrow('đang tạm dừng');
    await expect(svc.actions.create('act_1', { level: 'campaign', entityExternalId: '1001', kind: 'resume', reason: '' })).rejects.toThrow('đang chạy');
    await expect(svc.actions.create('act_1', { level: 'campaign', entityExternalId: '1003', kind: 'budget', toBudget: 1000, reason: '' })).rejects.toThrow('không có ngân sách ngày');
    await expect(svc.actions.create('act_1', { level: 'adset', entityExternalId: '3002', kind: 'budget', toBudget: 1000, reason: '' })).rejects.toThrow('không có ngân sách ngày');
    await expect(svc.actions.create('act_1', { level: 'campaign', entityExternalId: '999', kind: 'pause', reason: '' })).rejects.toThrow('Không thấy');
    await expect(svc.actions.create('act_1', { level: 'campaign', entityExternalId: '1001; DROP', kind: 'pause', reason: '' })).rejects.toThrow('không hợp lệ');
    await db.prepare("INSERT INTO mkt_ad_accounts (id, external_id, name, source) VALUES ('77','999','Rocket','rocket')").run();
    await expect(svc.actions.create('77', { level: 'campaign', entityExternalId: '1', kind: 'pause', reason: '' })).rejects.toThrow('chỉ đọc');
    expect(writes(rec)).toEqual([]);
    expect(await svc.actions.list()).toEqual([]);
  });
});

describe('chế độ agent', () => {
  const budget = (id: string, to: number) => ({ level: 'campaign' as const, entityExternalId: id, kind: 'budget' as const, toBudget: to, reason: 'tăng' });

  it('auto: giới hạn bước, trần, 3 ngày, resume luôn chờ, pause chạy ngay', async () => {
    const { svc, rec, db } = await ready('auto');
    await db.prepare("UPDATE mkt_ad_accounts SET max_step_pct = 20, max_daily_budget = 580000 WHERE id='act_1'").run();
    const bot = { source: 'bot' as const };
    expect((await svc.actions.propose('act_1', budget('1001', 550000), bot))!.status).toBe('applied'); // +10%
    // tăng lần hai trong 3 ngày -> chờ
    const again = (await svc.actions.propose('act_1', budget('1001', 560000), bot))!;
    expect(again.status).toBe('pending');
    expect(again.reason).toContain('3 ngày');
    // vượt bước 20%
    expect((await svc.actions.propose('act_1', budget('1002', 400000), bot))!.reason).toContain('vượt giới hạn 20%');
    // vượt trần
    await db.prepare("UPDATE mkt_ad_accounts SET max_daily_budget = 210000 WHERE id='act_1'").run();
    expect((await svc.actions.propose('act_1', { ...budget('3001', 230000), level: 'adset' }, bot))!.reason).toContain('vượt trần');
    // giảm ngân sách trong bước: được, kể cả khi vừa tăng (cooldown chỉ cho tăng)
    expect((await svc.actions.propose('act_1', budget('1001', 450000), bot))!.status).toBe('pending'); // đang có pending cho đối tượng này
    // pause chạy ngay; resume chờ
    expect((await svc.actions.propose('act_1', { level: 'adset', entityExternalId: '3002', kind: 'pause', reason: 'x' }, bot))!.status).toBe('applied');
    const rs = (await svc.actions.propose('act_1', { level: 'adset', entityExternalId: '3002', kind: 'resume', reason: 'x' }, bot))!;
    expect(rs.status).toBe('pending');
    expect(rs.reason).toContain('luôn cần chủ duyệt');
    expect(writes(rec)).toHaveLength(2);
    // trùng pending cùng loại: trả lại cái cũ
    expect((await svc.actions.propose('act_1', { level: 'adset', entityExternalId: '3002', kind: 'resume', reason: 'y' }, bot))!.id).toBe(rs.id);
    // sau 3 ngày thì được tăng lại
    await db.prepare("UPDATE mkt_ad_actions SET applied_at = '2026-11-20T00:00:00.000Z' WHERE kind = 'budget'").run();
    await db.prepare("UPDATE mkt_ad_actions SET status = 'rejected' WHERE status = 'pending'").run();
    await db.prepare("UPDATE mkt_ad_accounts SET max_daily_budget = NULL WHERE id='act_1'").run();
    expect((await svc.actions.propose('act_1', budget('1001', 600000), bot))!.status).toBe('applied');
  });

  it('manual: luật không tạo gì, bot đề xuất thì chờ duyệt; approve chờ duyệt; duyệt và từ chối', async () => {
    const { svc, rec } = await ready('manual');
    expect(await svc.actions.propose('act_1', { level: 'campaign', entityExternalId: '1001', kind: 'pause', reason: 'luật' }, { source: 'rule' })).toBeNull();
    const p = (await svc.actions.propose('act_1', { level: 'campaign', entityExternalId: '1001', kind: 'pause', reason: 'bot nói' }, { source: 'bot' }))!;
    expect(p).toMatchObject({ status: 'pending', source: 'bot', botName: 'bot' });
    expect((await svc.ads.listAccounts())[0]!.pendingActions).toBe(1);
    expect(writes(rec)).toEqual([]);
    const done = await svc.actions.decide(p.id, 'approve');
    expect(done).toMatchObject({ status: "applied", error: null });
    expect(writes(rec)).toHaveLength(1);
    await expect(svc.actions.decide(p.id, 'approve')).rejects.toThrow('đã được xử lý');
    const q = (await svc.actions.propose('act_1', { level: 'campaign', entityExternalId: '1002', kind: 'pause', reason: '' }, { source: 'bot' }))!;
    expect((await svc.actions.decide(q.id, 'reject')).status).toBe('rejected');
    expect(writes(rec)).toHaveLength(1);
  });

  it('khuyến nghị luật -> thao tác theo chế độ; approve đánh dấu rec done; không tạo trùng', async () => {
    const { svc, db, rec } = await ready('approve');
    await svc.ads.patchAccount('act_1', { targetCpa: 1_000_000 });
    expect((await svc.ads.listRecommendations('act_1')).map((r) => [r.entityExternalId, r.action])).toEqual([['1001', 'up'], ['3001', 'up']]);
    await svc.actions.processRecs('act_1');
    await svc.actions.processRecs('act_1');
    const pend = await svc.actions.list({ accountId: 'act_1', status: 'pending' });
    expect(pend).toHaveLength(2);
    const c1 = pend.find((x) => x.entityExternalId === '1001')!;
    expect(c1).toMatchObject({ kind: 'budget', fromBudget: 500000, toBudget: 600000, source: 'rule' });
    expect((await svc.actions.decide(c1.id, 'approve')).status).toBe('applied');
    expect(((await db.prepare("SELECT status FROM mkt_ad_recs WHERE entity_external_id='1001'").get()) as any).status).toBe('done');
    expect(writes(rec)).toHaveLength(1);
    // max_step_pct nhỏ hơn 20% thì dùng nó
    await db.prepare("UPDATE mkt_ad_actions SET status = 'rejected'").run();
    await db.prepare("DELETE FROM mkt_ad_actions").run();
    await db.prepare("UPDATE mkt_ad_recs SET status = 'open', done_at = NULL").run();
    await db.prepare("UPDATE mkt_ad_accounts SET agent_mode = 'auto', max_step_pct = 10 WHERE id = 'act_1'").run();
    await db.prepare("UPDATE mkt_ad_daily SET daily_budget = 500000 WHERE external_id = '1001'").run();
    await svc.actions.processRecs('act_1');
    expect((await svc.actions.list({ status: 'applied' })).find((x) => x.entityExternalId === '1001')).toMatchObject({ toBudget: 550000, status: 'applied' });
  });
});

describe('MCP ads_propose / ads_overview', () => {
  const tool = (n: string) => TOOLS.find((t) => t.name === n)!;
  const run = (n: string, ctx: ServerContext, a: unknown) => (tool(n).run as any)(ctx, tool(n).schema.parse(a));

  it('ads_propose theo chế độ của chủ', async () => {
    const s = await ready('approve');
    const r1 = await run('ads_propose', s.ctx, { accountId: 'act_1', level: 'campaign', entityExternalId: '1002', kind: 'pause', reason: 'chi 0' });
    expect(r1).toMatchObject({ ok: true, status: 'pending' });
    expect(tool('ads_propose').description).toContain('KHÔNG phải lệnh chắc chắn chạy');
    await s.db.prepare("UPDATE mkt_ad_actions SET status = 'rejected'").run();
    await s.db.prepare("UPDATE mkt_ad_accounts SET agent_mode = 'auto'").run();
    const r2 = await run('ads_propose', s.ctx, { accountId: 'act_1', level: 'campaign', entityExternalId: '1002', kind: 'pause', reason: 'chi 0' });
    expect(r2).toMatchObject({ ok: true, status: 'applied' });
    expect(writes(s.rec)).toHaveLength(1);
    expect(await run('ads_propose', s.ctx, { accountId: 'act_1', level: 'campaign', entityExternalId: '1001', kind: 'budget', reason: 'x' })).toMatchObject({ ok: false });
    expect(await run('ads_propose', s.ctx, { accountId: 'zzz', level: 'campaign', entityExternalId: '1', kind: 'pause', reason: 'x' })).toMatchObject({ ok: false, error: expect.stringContaining('Không tìm thấy') });
  });

  it('ads_overview: danh sách rồi chi tiết', async () => {
    const s = await ready('approve');
    const list = await run('ads_overview', s.ctx, {});
    expect(list.accounts[0]).toMatchObject({ id: 'act_1', canWrite: true, mode: 'approve', currency: 'VND' });
    const d = await run('ads_overview', s.ctx, { accountId: 'act_1', days: 7 });
    expect(d.kpis.spend).toBe(7 * 700000);
    const c1 = d.campaigns.find((c: any) => c.id === '1001');
    expect(c1.adsets.map((x: any) => x.id)).toEqual(['3001']);
    expect(d.agent).toMatchObject({ mode: 'approve', maxStepPct: 20 });
  });
});

describe('route và agent bot', () => {
  it('GET accounts, PATCH agent, actions, decision, review', async () => {
    const s = await ready();
    addBotRow(s.db, { id: 'b1', name: 'Bot Ads', role: 'noi-dung', bot_id: 'gb-1', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('k1') });
    const app = new Hono();
    app.route('/api/marketing', marketingRoutes(s.ctx));
    // marketingRoutes dùng getMarketingService(ctx) -> dùng instance của ctx; dựng lại bằng svc đã đăng ký
    const req = (m: string, p: string, b?: unknown) => app.request(`/api/marketing${p}`, { method: m, body: b === undefined ? undefined : JSON.stringify(b) });
    // route dùng service mặc định (không có deps giả); chỉ kiểm phần không cần bot
    const acc = await (await req('GET', '/ads/accounts')).json();
    expect(acc.sources).toEqual({ rocket: false, composio: true });
    expect(acc.accounts).toHaveLength(2);
    const bad = await req('PATCH', '/ads/accounts/act_1/agent', { maxStepPct: 500 });
    expect(bad.status).toBe(400);
    const pa = await req('PATCH', '/ads/accounts/act_1/agent', { mode: 'approve', maxStepPct: 15, maxDailyBudget: 900000 });
    expect((await pa.json()).account.agent).toMatchObject({ mode: 'approve', maxStepPct: 15, maxDailyBudget: 900000, botId: null });
    expect((await req('POST', '/ads/agent/review?accountId=act_1', {})).status).toBe(400);
    expect((await req('POST', '/ads/actions', { level: 'campaign', entityExternalId: '1', kind: 'pause' })).status).toBe(400);
    expect((await req('GET', '/ads/actions?status=pending')).status).toBe(200);
    expect((await req('POST', '/ads/actions/999/decision', { decision: 'approve' })).status).toBe(404);
    expect((await req('PATCH', '/ads/accounts/zzz/agent', { mode: 'auto' })).status).toBe(404);
  });

  it('chọn bot, giao việc xem quảng cáo, mỗi ngày một lần', async () => {
    const s = await ready('approve');
    addBotRow(s.db, { id: 'b1', name: 'Bot Ads', role: 'noi-dung', bot_id: 'gb-1', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('k1') });
    await expect(s.svc.actions.patchAgent('act_1', { botId: 'nope' })).rejects.toThrow('Không thấy bot');
    await s.svc.actions.patchAgent('act_1', { botId: 'b1', mode: 'auto', maxStepPct: 10 });
    expect((await s.svc.ads.fullAccount('act_1')).agent).toMatchObject({ botId: 'b1', botName: 'Bot Ads', mode: 'auto', maxStepPct: 10 });
    await s.db.prepare("UPDATE mkt_ad_accounts SET target_cpa = 250000 WHERE id='act_1'").run();
    const t = await s.svc.actions.review('act_1', 'xem kỹ chiến dịch lead');
    expect(t).toMatchObject({ kind: 'ads-review', subjectId: 'act_1', botName: 'Bot Ads', status: 'sent' });
    const msg = s.sent[0]!;
    expect(msg).toContain('ads_overview');
    expect(msg).toContain('ads_propose');
    expect(msg).toContain('TỰ ĐỘNG');
    expect(msg).toContain('10%');
    expect(msg).toContain('250.000');
    expect(msg).toContain('không bịa');
    expect(msg).toContain('xem kỹ chiến dịch lead');
    expect((await s.svc.ads.fullAccount('act_1')).agent.lastReviewDay).toBe('2026-11-30');
    // tự động hằng ngày: hôm nay đã giao rồi
    expect(await s.svc.actions.dailyReview('act_1')).toBeNull();
    await s.db.prepare("UPDATE mkt_ad_accounts SET agent_last_review_day = '2026-11-29'").run();
    expect(await s.svc.actions.dailyReview('act_1')).not.toBeNull();
    expect(s.sent).toHaveLength(2);
    // manual thì không tự giao
    await s.db.prepare("UPDATE mkt_ad_accounts SET agent_mode = 'manual', agent_last_review_day = NULL").run();
    expect(await s.svc.actions.dailyReview('act_1')).toBeNull();
    expect(s.sent).toHaveLength(2);
  });
});
