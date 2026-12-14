import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import type { ServerContext } from '../context.js';
import { createRocket, parseRpcBody, RocketError } from './rocket.js';
import { evaluate, type RuleContext, type RuleObject } from './rules.js';
import { kpisOf } from './ads.js';
import { MarketingService } from './service.js';
import { marketingRoutes } from './routes.js';
import { dayIn, fmtMoney } from './util.js';

const TOKEN = 'secret-token-ABCD';
const ok = (data: unknown) => ({ result: { content: [{ type: 'text', text: JSON.stringify(data) }] } });

type Handler = (args: any) => unknown;
function fakeFetch(tools: Record<string, Handler>, rest: Record<string, unknown> = {}, calls: string[] = []): typeof fetch {
  return (async (url: any, init: any) => {
    if (!String(init.headers.Authorization).endsWith(TOKEN)) return new Response('no', { status: 401 });
    if (init.method === 'GET') {
      const p = String(url).replace('https://aios.rocketai.dev/api/v1', '');
      calls.push(`GET ${p}`);
      return new Response(JSON.stringify(rest[p] ?? {}), { status: 200 });
    }
    const b = JSON.parse(init.body);
    const name = b.params.name as string;
    calls.push(name);
    const h = tools[name];
    if (!h) return new Response(JSON.stringify({ result: { isError: true, content: [{ type: 'text', text: `unknown tool ${name}` }] } }), { status: 200 });
    return new Response(JSON.stringify(ok(h(b.params.arguments))), { status: 200 });
  }) as typeof fetch;
}

function setup(tools: Record<string, Handler>, rest: Record<string, unknown> = {}, now = '2026-11-30T05:00:00Z', calls: string[] = []) {
  const db = openDb(':memory:');
  const ctx: ServerContext = { db, dataDir: '/tmp', log: () => {} };
  const svc = new MarketingService(ctx, { fetch: fakeFetch(tools, rest, calls), cipher: createCipher('k'), now: () => new Date(now) });
  return { db, ctx, svc };
}

const SOCIAL = [
  { id: '1', platform: 'facebook', externalAccountId: '704', displayName: 'Trà Sen', avatarUrl: 'https://x/inboxes/900/avatar/a.png', status: 'active', missingScopes: [] },
  { id: '2', platform: 'instagram', externalAccountId: '55', displayName: 'Trà Sen IG', avatarUrl: null, status: 'expired', missingScopes: ['x'], reconnectBy: '2026-12-05T00:00:00Z' },
  { id: '3', platform: 'youtube', externalAccountId: 'UC1', displayName: 'Kênh YT', avatarUrl: null, status: 'active', missingScopes: [] },
];
const PAGES = [
  { id: '900', name: 'Tên khác hẳn', channel: 'messenger', status: 'connected' },
  { id: '901', name: 'Kênh YT', channel: 'youtube', status: 'connected' },
  { id: '902', name: 'Zalo OA', channel: 'zalo', status: 'connected' },
];

describe('rocket client', () => {
  const mk = (f: typeof fetch) => createRocket({ url: 'https://aios.rocketai.dev/api/mcp', token: TOKEN, fetch: f });
  it('JSON, SSE, isError, 401, network', async () => {
    expect(await mk(fakeFetch({ t: () => [1, 2] })).callTool('t')).toEqual([1, 2]);
    const sse = (async () => new Response(`event: message\ndata: ${JSON.stringify(ok({ a: 1 }))}\n\n`, { status: 200 })) as unknown as typeof fetch;
    expect(await mk(sse).callTool('t')).toEqual({ a: 1 });
    expect(parseRpcBody('data: nonsense\ndata: {"result":{"x":1}}').result.x).toBe(1);
    const err = (async () => new Response(JSON.stringify({ result: { isError: true, content: [{ type: 'text', text: ` ${'x'.repeat(400)} ` }] } }))) as unknown as typeof fetch;
    await expect(mk(err).callTool('t')).rejects.toMatchObject({ message: 'x'.repeat(300) });
    const rpcErr = (async () => new Response(JSON.stringify({ error: { code: -1, message: 'hỏng' } }))) as unknown as typeof fetch;
    await expect(mk(rpcErr).callTool('t')).rejects.toThrow('hỏng');
    await expect(createRocket({ url: 'https://aios.rocketai.dev/api/mcp', token: 'bad', fetch: fakeFetch({}) }).callTool('t')).rejects.toMatchObject({ message: 'Token Rocket AI không hợp lệ hoặc đã hết hạn.', kind: 'auth' });
    const down = (async () => { throw new Error('boom'); }) as unknown as typeof fetch;
    await expect(mk(down).callTool('t')).rejects.toThrow('Không kết nối được Rocket AI.');
    expect(RocketError).toBeDefined();
  });
  it('REST dùng /api/v1', async () => {
    const calls: string[] = [];
    await mk(fakeFetch({}, { '/ads/accounts': { data: [] } }, calls)).rest('/ads/accounts');
    expect(calls).toEqual(['GET /ads/accounts']);
  });
});

describe('kết nối', () => {
  it('từ chối token sai, không trả token', async () => {
    const { svc } = setup({ list_social_accounts: () => [] });
    await expect(svc.saveConnection('wrong-token-123')).rejects.toMatchObject({ status: 400 });
    expect(svc.getConnection().connected).toBe(false);
    const c = await svc.saveConnection(TOKEN);
    expect(c).toMatchObject({ connected: true, keyLast4: 'ABCD' });
    expect(JSON.stringify(c)).not.toContain(TOKEN);
    expect(svc.deleteConnection().connected).toBe(false);
  });
});

const chanTools = { list_social_accounts: () => SOCIAL, list_pages: () => PAGES };

describe('kênh', () => {
  it('ghép theo avatar, theo tên, inbox riêng; giữ trường chủ; disconnected', async () => {
    let social: any[] = SOCIAL;
    const { svc } = setup({ list_social_accounts: () => social, list_pages: () => PAGES });
    await svc.saveConnection(TOKEN);
    await svc.syncChannels(svc.client()!);
    let ch = Object.fromEntries((await svc.listChannels()).map((c) => [c.id, c]));
    expect(ch['facebook:704']).toMatchObject({ inboxId: '900', socialAccountId: '1', canPublish: true, canMessage: true, url: 'https://www.facebook.com/704' });
    expect(ch['youtube:UC1']!.inboxId).toBe('901');
    expect(ch['instagram:55']).toMatchObject({ status: 'needs_reconnect', canPublish: false });
    expect(ch['instagram:55']!.statusNote).toContain('2026-12-05');
    expect(ch['zalo:inbox-902']).toMatchObject({ socialAccountId: null, canMessage: true });
    expect(await svc.listChannels()).toHaveLength(4);

    await svc.patchChannel('facebook:704', { enabled: false, label: ' Công ty A ' });
    social = SOCIAL.slice(1);
    await svc.syncChannels(svc.client()!);
    ch = Object.fromEntries((await svc.listChannels()).map((c) => [c.id, c]));
    expect(ch['facebook:704']).toMatchObject({ status: 'disconnected', enabled: false, label: 'Công ty A', canPublish: false });
    await expect((async () => await svc.patchChannel('nope', {}))()).rejects.toThrow();
  });
});

describe('bài đăng và Social', () => {
  const posts = [{
    id: 'p1', status: 'published', baseText: 'Bài một', scheduledAt: '2026-11-29T10:00:00Z', createdAt: '2026-11-28T00:00:00Z',
    targets: [{ id: 't1', socialAccountId: '1', platform: 'facebook', postType: 'post', textOverride: null, status: 'published', scheduledAt: '2026-11-29T10:00:00Z', publishedAt: '2026-11-29T10:00:05Z', externalPostId: '704_111', permalink: 'https://fb/1' }],
  }, {
    id: 'p2', status: 'scheduled', baseText: 'Sắp đăng', scheduledAt: '2026-12-02T10:00:00Z', createdAt: '2026-11-28T00:00:00Z',
    targets: [{ id: 't2', socialAccountId: '1', platform: 'facebook', status: 'scheduled', scheduledAt: '2026-12-02T10:00:00Z', externalPostId: null }],
  }, {
    id: 'p3', status: 'failed', baseText: 'Lỗi', scheduledAt: '2026-11-27T10:00:00Z', createdAt: '2026-11-26T00:00:00Z',
    targets: [{ id: 't3', socialAccountId: '1', platform: 'facebook', status: 'failed', scheduledAt: '2026-11-27T10:00:00Z', errorMessage: 'Hết quyền' }],
  }, {
    // Reel: lịch giữ mã video, feed Page trả '<pageId>_<postId>' khác hẳn.
    id: 'p4', status: 'published', baseText: 'Reel mới', mediaFileIds: ['f1', 'f2'], scheduledAt: '2026-11-28T08:00:00Z', createdAt: '2026-11-27T00:00:00Z',
    targets: [{ id: 't4', settings: { title: '  Tiêu đề reel ' }, socialAccountId: '1', platform: 'facebook', postType: 'reel', status: 'published', scheduledAt: '2026-11-28T08:00:00Z', publishedAt: '2026-11-28T08:02:10Z', externalPostId: '5550001', permalink: 'https://www.facebook.com/reel/5550001/' }],
  }];
  const tools: Record<string, Handler> = {
    ...chanTools,
    list_posts: (a) => ({ items: a.status === 'scheduled' ? [posts[1]] : posts, nextCursor: null }),
    list_page_posts: () => [{ inboxId: '900', error: false, posts: [
      { id: '704_111', message: 'trùng', createdTime: '2026-11-29T10:00:05+0000' },
      { id: '704_222', message: 'Bài trực tiếp', createdTime: '2026-11-28T12:30:00+0000' },
      { id: '704_333', message: 'Reel mới', createdTime: '2026-11-28T08:02:00+0000' },
    ] }],
    get_message_stats: () => ({ data: [
      { bucket: '2026-11-28T00:00:00.000Z', channel: 'messenger', eventType: 'message_bot_sent', count: 5 },
      { bucket: '2026-11-28T00:00:00.000Z', channel: 'messenger', eventType: 'message_human_sent', count: 2 },
      { bucket: '2026-11-29T00:00:00.000Z', channel: 'unknown', eventType: 'message_bot_sent', count: 3 },
    ] }),
  };

  it('đồng bộ, loại bài Page trùng, tổng quan điền đủ ngày theo múi giờ', async () => {
    // 2026-11-30T20:00Z là 03:00 ngày 12-01 theo giờ Việt Nam.
    const { svc } = setup(tools, {}, '2026-11-30T20:00:00Z');
    await svc.saveConnection(TOKEN);
    await svc.syncChannels(svc.client()!);
    await svc.syncPosts(svc.client()!);
    const all = await svc.listPosts({});
    expect(all.map((p) => p.id)).toEqual(['facebook:704#t2', 'facebook:704#t1', 'facebook:704#page:704_222', 'facebook:704#t4', 'facebook:704#t3']);
    expect(all.find((p) => p.id.endsWith('page:704_222'))).toMatchObject({ source: 'page', status: 'published', permalink: 'https://www.facebook.com/704/posts/222' });
    expect(await svc.listPosts({ q: 'trực tiếp' })).toHaveLength(1);
    expect((await svc.listPosts({ status: 'failed' }))[0]!.errorMessage).toBe('Hết quyền');

    const o = await svc.socialOverview(7);
    expect(o.to).toBe('2026-12-01');
    expect(o.daily).toHaveLength(7);
    expect(o.daily.map((d) => d.day)[0]).toBe('2026-11-25');
    expect(o.daily.find((d) => d.day === '2026-11-29')!.published).toBe(1);
    expect(o.daily.find((d) => d.day === '2026-11-26')!.published).toBe(0);
    expect(o.totals).toMatchObject({ published: 3, scheduledUpcoming: 1, failed: 1, messagesSent: 10, botMessagesSent: 8 });
    expect(o.channels.find((c) => c.channelId === 'facebook:704')).toMatchObject({ publishedInRange: 3, messagesSent: 7 });
    // ngày UTC khác ngày giờ Việt Nam
    expect(dayIn('2026-11-30T20:00:00Z', 'Asia/Ho_Chi_Minh')).toBe('2026-12-01');
  });

  it('lưu tiêu đề, số media; sync lại giữ thumbnail_url; lọc nền tảng/kênh', async () => {
    const { svc, db } = setup(tools, {}, '2026-11-30T20:00:00Z');
    await svc.saveConnection(TOKEN);
    await svc.syncChannels(svc.client()!);
    await svc.syncPosts(svc.client()!);
    const reel = (await svc.listPosts({})).find((p) => p.id === 'facebook:704#t4')!;
    expect(reel).toMatchObject({ title: 'Tiêu đề reel', mediaCount: 2, thumbnailUrl: null });
    await db.prepare("UPDATE mkt_posts SET thumbnail_url = 'https://img/x.jpg' WHERE id IN ('facebook:704#t4', 'facebook:704#page:704_222')").run();
    await svc.syncPosts(svc.client()!);
    const after = await svc.listPosts({});
    expect(after.find((p) => p.id === 'facebook:704#t4')!.thumbnailUrl).toBe('https://img/x.jpg');
    expect(after.find((p) => p.id === 'facebook:704#page:704_222')!.thumbnailUrl).toBe('https://img/x.jpg');
    expect((await svc.listPosts({ platform: 'facebook' })).length).toBe(after.length);
    expect(await svc.listPosts({ platform: 'youtube' })).toEqual([]);
    expect((await svc.listPosts({ channelId: 'facebook:704' })).length).toBe(after.length);
    expect(await svc.listPosts({ channelId: 'youtube:UC1' })).toEqual([]);
    expect((await svc.socialOverview(7, { platform: 'tiktok' })).totals).toMatchObject({ channels: 0, published: 0 });
    expect((await svc.socialOverview(7, { channelId: 'facebook:704' })).totals).toMatchObject({ channels: 1, published: 3 });
  });

  it('chưa kết nối: rỗng và số 0', async () => {
    const { svc } = setup(tools);
    expect(await svc.listChannels()).toEqual([]);
    expect(await svc.listPosts({})).toEqual([]);
    const o = await svc.socialOverview();
    expect(o.daily).toHaveLength(30);
    expect(o.totals).toMatchObject({ channels: 0, published: 0, messagesSent: null });
  });
});

describe('quy tắc quảng cáo', () => {
  const day = (d: string, spend: number, results: number) => ({ day: d, spend, results });
  const ctx = (extra: Partial<RuleContext> = {}): RuleContext => ({ today: '2026-11-30', targetCpa: 1_000_000, currency: 'VND', nowSec: Date.parse('2026-11-30T05:00:00Z') / 1000, ...extra });
  const obj = (id: string, days: Awaited<ReturnType<typeof day>>[], extra: Partial<RuleObject> = {}): RuleObject =>
    ({ level: 'campaign', id, name: id, parentId: null, status: 'ACTIVE', dailyBudget: 500_000, days, ...extra });

  it('R1', () => {
    const [c] = evaluate([obj('a', [day('2026-11-29', 2_000_000, 0)])], ctx());
    expect(c).toMatchObject({ rule: 'R1', action: 'off_now' });
    expect(c!.reason).toBe('Tiêu 2.000.000 ₫ trong 7 ngày, chưa có kết quả nào (mục tiêu 1.000.000 ₫/kết quả).');
    expect(evaluate([obj('a', [day('2026-11-29', 1_900_000, 0)])], ctx())).toEqual([]);
  });
  it('R2', () => {
    const r = evaluate([obj('a', [day('2026-11-29', 3_300_000, 2)])], ctx());
    expect(r[0]).toMatchObject({ rule: 'R2', action: 'off' });
    expect(evaluate([obj('a', [day('2026-11-29', 3_000_000, 3)])], ctx())).toEqual([]); // CPA = 1x
    expect(evaluate([obj('a', [day('2026-11-29', 2_900_000, 1)])], ctx())).toEqual([]); // chưa đủ 3x
  });
  it('R4 và cooldown 3 ngày', () => {
    const days = [day('2026-11-27', 700_000, 4), day('2026-11-28', 700_000, 4), day('2026-11-29', 700_000, 4)];
    const r = evaluate([obj('a', days)], ctx());
    expect(r[0]).toMatchObject({ rule: 'R4', action: 'up' });
    expect(r[0]!.reason).toContain('600.000 ₫');
    expect(evaluate([obj('a', days, { dailyBudget: null })], ctx())).toEqual([]);
    expect(evaluate([obj('a', days.slice(0, 2))], ctx())).toEqual([]); // 8 kết quả < 10
    const recent = ctx({ lastUpAt: () => ctx().nowSec - 86400 });
    expect(evaluate([obj('a', days)], recent)).toEqual([]);
    expect(evaluate([obj('a', days)], ctx({ lastUpAt: () => ctx().nowSec - 4 * 86400 }))).toHaveLength(1);
  });
  it('ưu tiên R1 > R2 > R4, chỉ ACTIVE, cần mục tiêu, chặn nhóm con', () => {
    const bad = obj('c', [day('2026-11-29', 5_000_000, 0)]);
    expect(evaluate([bad], ctx())[0]!.rule).toBe('R1');
    expect(evaluate([{ ...bad, status: 'PAUSED' }], ctx())).toEqual([]);
    expect(evaluate([bad], ctx({ targetCpa: null }))).toEqual([]);
    const child = obj('s', [day('2026-11-29', 5_000_000, 0)], { level: 'adset', parentId: 'c' });
    const other = obj('s2', [day('2026-11-29', 5_000_000, 0)], { level: 'adset', parentId: 'zz' });
    expect(evaluate([bad, child, other], ctx()).map((x) => x.id)).toEqual(['c', 's2']);
  });
  it('định dạng tiền', () => {
    expect(fmtMoney(1500, 'USD')).toBe('1.500,00 USD');
  });
});

describe('quảng cáo: đồng bộ, tổng quan, khuyến nghị', () => {
  const ACC = { id: '77', externalAccountId: 'act_317598776', name: 'TK Test', currency: 'VND', timezoneName: 'Asia/Ho_Chi_Minh', conversionActionType: 'messaging' };
  // 2026-11-30 05:00Z = 12:00 ngày 30 theo giờ VN
  const NOW = '2026-11-30T05:00:00Z';
  const entity = (level: string, ext: string, spend: string, conv: string, extra: any = {}) => ({
    adAccountId: '77', level, externalId: ext, name: `N${ext}`, effectiveStatus: 'ACTIVE', dailyBudget: '500000.0000', lifetimeBudget: null,
    spend, impressions: '1000', clicks: '50', conversions: conv, parentExternalId: level === 'adset' ? 'c1' : null, parentName: null, ...extra,
  });
  function adsTools(calls: string[] = []) {
    return {
      ...chanTools,
      list_ad_entities: (a: any) => {
        calls.push(`${a.level}:${a.from}`);
        // chiến dịch c1 tiêu 700k/ngày, 4 kết quả; c2 tiêu 2tr/ngày không kết quả
        const rows = a.level === 'campaign' ? [entity('campaign', 'c1', '700000', '4'), entity('campaign', 'c2', '600000', '0', { effectiveStatus: 'PAUSED' })] : [entity('adset', 's1', '700000', '4')];
        return { data: rows, total: rows.length, page: a.page, pageSize: a.pageSize };
      },
    } as Record<string, Handler>;
  }
  const REST = { '/ads/accounts': { data: [ACC] } };

  it('đồng bộ 30 ngày rồi chỉ làm mới 3 ngày; KPI, kỳ trước, nhịp ngân sách, khuyến nghị', async () => {
    const calls: string[] = [];
    const { svc, db } = setup(adsTools(calls), REST, NOW);
    await svc.saveConnection(TOKEN);
    expect(await svc.ads.listAccounts()).toEqual([]);
    await svc.startSync(['ads']);
    await svc.idle();
    expect((await svc.syncStatus()).parts.find((p) => p.part === 'ads')!.lastError).toBeNull();
    expect(calls.filter((c) => c.startsWith('campaign:'))).toHaveLength(30);
    expect(calls.filter((c) => c.startsWith('adset:'))).toHaveLength(7);

    await svc.ads.patchAccount('77', { targetCpa: 1_000_000, monthlyBudget: 20_000_000 });
    const o = await svc.ads.overview('77', 7, true);
    expect(o.to).toBe('2026-11-30');
    expect(o.kpis).toMatchObject({ spend: 7 * 1_300_000, results: 28, impressions: 14000, clicks: 700 });
    expect(o.kpis.cpa).toBeCloseTo(9_100_000 / 28);
    expect(o.kpis.ctr).toBeCloseTo(5);
    expect(o.kpis.cpc).toBeCloseTo(9_100_000 / 700);
    expect(o.kpis.cpm).toBeCloseTo((9_100_000 / 14000) * 1000);
    expect(o.previous!.spend).toBe(7 * 1_300_000);
    expect(o.daily).toHaveLength(7);
    expect(o.closedThrough).toBe('2026-11-29');
    // 30 ngày: kỳ trước không có dữ liệu
    expect((await svc.ads.overview('77', 30, true)).previous).toBeNull();
    // tháng 11: 30 ngày × 1,3tr = 39tr, dự phóng = 39tr/30*30
    expect(o.budget).toMatchObject({ spentMonthToDate: 39_000_000 });
    expect(o.budget!.pacePct).toBeCloseTo(195);
    expect(o.campaigns.map((c) => c.externalId)).toEqual(['c1', 'c2']);
    expect(o.campaigns[0]!.adsManagerUrl).toBe('https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=317598776&selected_campaign_ids=c1');
    expect((await svc.ads.adsets('77', 7, 'c1'))[0]!.adsManagerUrl).toContain('adsets?act=317598776&selected_adset_ids=s1');
    expect(await svc.ads.adsets('77', 7, 'zz')).toEqual([]);

    // lượt sau (qua thời gian nghỉ): chỉ 3 ngày
    calls.length = 0;
    await db.prepare('UPDATE mkt_sync SET last_run_at = ?').run('2026-11-30T04:00:00Z');
    await svc.startSync(['ads']);
    await svc.idle();
    expect(calls.filter((c) => c.startsWith('campaign:'))).toHaveLength(3);

    // R2: c1 tiêu 4,9tr/7 ngày với 28 kết quả -> CPA 175k, không vi phạm; R4: 3 ngày CPA 175k < 800k, results7=28, budget 500k -> up
    const recs = await svc.ads.listRecommendations('77');
    expect(recs.map((r) => [r.entityExternalId, r.rule, r.action])).toEqual([['c1', 'R4', 'up'], ['s1', 'R4', 'up']]);
    // đánh dấu đã làm: không lặp lại trong 24h, mở lại thì có
    const done = await svc.ads.actOnRecommendation(recs[0]!.id, 'done');
    expect(done.status).toBe('done');
    await svc.ads.evaluateAccount('77');
    expect((await svc.ads.listRecommendations('77')).filter((r) => r.entityExternalId === 'c1')).toEqual([]);
    expect(await svc.ads.listRecommendations('77', 'done')).toHaveLength(1);
    const snoozed = await svc.ads.actOnRecommendation(recs[1]!.id, 'snooze');
    expect(snoozed.status).toBe('snoozed');
    expect(new Date(snoozed.snoozedUntil!).getTime() - Date.parse(NOW)).toBe(86400_000);
    await svc.ads.evaluateAccount('77');
    expect(await svc.ads.listRecommendations('77', 'snoozed')).toHaveLength(1);
    expect((await svc.ads.actOnRecommendation(recs[1]!.id, 'reopen')).status).toBe('open');
  });

  it('khuyến nghị hết hạn sau 48 giờ không được xác nhận lại', async () => {
    const calls: string[] = [];
    const tools = adsTools(calls);
    let waste = true;
    tools.list_ad_entities = (a: any) => ({ data: waste && a.level === 'campaign' ? [entity('campaign', 'c9', '3000000', '0')] : [], total: 1, page: 1 });
    const { svc, db } = setup(tools, REST, NOW);
    await svc.saveConnection(TOKEN);
    await svc.ads.syncAccounts(svc.client()!);
    await svc.ads.patchAccount('77', { targetCpa: 1_000_000 });
    await svc.ads.sync();
    expect((await svc.ads.listRecommendations('77'))[0]).toMatchObject({ rule: 'R1', action: 'off_now' });
    waste = false;
    await db.prepare("UPDATE mkt_ad_recs SET last_seen_at = '2026-11-27T00:00:00.000Z'").run();
    await svc.ads.sync(); // dữ liệu vẫn còn trong bảng cho các ngày đã chốt, nhưng mất xác nhận lần này
    await db.prepare("DELETE FROM mkt_ad_daily").run();
    await db.prepare("UPDATE mkt_ad_recs SET last_seen_at = '2026-11-27T00:00:00.000Z'").run();
    await svc.ads.evaluateAccount('77');
    expect(await svc.ads.listRecommendations('77')).toEqual([]);
  });

  it('kpisOf chia cho 0', () => {
    expect(kpisOf({ spend: 0, impressions: 0, clicks: 0, results: 0 })).toMatchObject({ cpa: null, ctr: null, cpc: null, cpm: null });
  });

  it('dự phòng danh sách tài khoản từ get_ads_summary', async () => {
    const tools = { ...adsTools(), get_ads_summary: () => ({ dateContexts: [{ adAccountId: '88', timezoneName: 'Asia/Ho_Chi_Minh' }] }) };
    const { svc } = setup(tools, {}, NOW);
    await svc.saveConnection(TOKEN);
    await svc.ads.syncAccounts(svc.client()!);
    expect((await svc.ads.listAccounts())[0]).toMatchObject({ id: '88', name: '88' });
  });
});

describe('routes', () => {
  it('luồng cơ bản, token không lộ, lỗi tiếng Việt', async () => {
    const tools: Record<string, Handler> = { ...chanTools, list_posts: () => ({ items: [], nextCursor: null }), list_page_posts: () => [], get_message_stats: () => ({ data: [] }) };
    const { ctx, svc } = setup(tools, { '/ads/accounts': { data: [] } }, '2026-11-30T05:00:00Z');
    // Dùng chính service đã gắn fake fetch cho routes qua WeakMap.
    const { getMarketingService } = await import('./service.js');
    getMarketingService(ctx, { fetch: (svc as any).fetchImpl, cipher: createCipher('k'), now: () => new Date('2026-11-30T05:00:00Z') });
    const app = marketingRoutes(ctx);
    const j = async (res: Response) => res.json() as Promise<any>;
    const put = (token: string) => app.request('/connection', { method: 'PUT', body: JSON.stringify({ token }), headers: { 'content-type': 'application/json' } });

    expect((await j(await app.request('/channels'))).channels).toEqual([]);
    expect((await j(await app.request('/ads/overview?accountId=x&days=7'))).overview.kpis.spend).toBe(0);
    const bad = await put('wrong-token-123');
    expect(bad.status).toBe(400);
    expect((await j(bad)).error).toBe('Token Rocket AI không hợp lệ hoặc đã hết hạn.');
    expect((await put('short')).status).toBe(400);
    const good = await put(TOKEN);
    const body = await good.text();
    expect(good.status).toBe(200);
    expect(body).not.toContain(TOKEN);
    expect(JSON.parse(body).connection.keyLast4).toBe('ABCD');

    const sync = await app.request('/sync', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
    expect(sync.status).toBe(202);
    await getMarketingService(ctx).idle();
    const ch = (await j(await app.request('/channels'))).channels;
    expect(ch).toHaveLength(4);
    const patched = await j(await app.request(`/channels/${encodeURIComponent(ch[0].id)}`, { method: 'PATCH', body: JSON.stringify({ enabled: false }), headers: { 'content-type': 'application/json' } }));
    expect(patched.channel.enabled).toBe(false);
    expect((await j(await app.request('/social/overview?days=7'))).overview.daily).toHaveLength(7);
    expect((await j(await app.request('/posts?limit=5'))).posts).toEqual([]);
    expect((await app.request('/posts?status=zzz')).status).toBe(400);
    expect((await j(await app.request('/sync'))).status.parts).toHaveLength(3);
    expect((await app.request('/ads/overview?accountId=nope&days=7')).status).toBe(404);
    expect((await app.request('/ads/overview?days=9')).status).toBe(400);
    expect((await j(await app.request('/connection', { method: 'DELETE' }))).connection.connected).toBe(false);
  });

  it('thời gian nghỉ 2 phút: gọi lại trả trạng thái, không chạy lại', async () => {
    const calls: string[] = [];
    const { svc } = setup({ ...chanTools }, {}, '2026-11-30T05:00:00Z', calls);
    await svc.saveConnection(TOKEN);
    await svc.startSync(['channels']);
    await svc.idle();
    const n = calls.length;
    expect((await svc.startSync(['channels'])).running).toBe(false);
    await svc.idle();
    expect(calls.length).toBe(n);
  });
});
