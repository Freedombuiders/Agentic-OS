// The daily scan reading channels through Treg (owner's choice per platform), with the real Treg service over a fake
// treg.to. No paid call is ever made: every answer comes from modules/_lib/collect/treg-fake.ts.
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { errorBody, handleError } from '../../../src/api/errors.js';
import type { ModuleContext } from '../../../src/modules/sdk.js';
import { testLog } from '../../../src/shared/test-kit.js';
import type { ChannelSource, ChannelVideo } from '../../_lib/collect/source.js';
import { listSpend, monthSpent } from '../../_lib/collect/spend.js';
import { makeTregKit, TIKTOK_ANSWER, type TregKit } from '../../_lib/collect/treg-fake.js';
import { createTregSource, TREG_CHANNEL_ENDPOINTS } from '../../_lib/collect/treg-source.js';
import { addChannels, getChannel, type ChannelRow } from './channels.js';
import dream, { _setSourcesForTests, sourcesFor } from './index.js';
import { recordVideos, runScan, scanSettings } from './scan.js';
import { FOLDER, makeDreamKit, type DreamKit } from './test-kit.js';

const H = 3_600_000;
const D = 24 * H;
const NOW = Date.UTC(2026, 10, 26, 23, 30);
const DAY = '2026-11-27';
const TIKTOK = TREG_CHANNEL_ENDPOINTS.tiktok;

let kit: DreamKit;
let tk: TregKit;
/** the dream context, with ctx.integrations.treg() reaching the fake treg.to */
let ctx: ModuleContext;

beforeEach(() => {
  kit = makeDreamKit();
  tk = makeTregKit();
  ctx = { ...kit.ctx, integrations: { ...kit.ctx.integrations, treg: () => tk.client('dream') } } as ModuleContext;
});
afterEach(async () => {
  _setSourcesForTests(null);
  await dream.stop?.(kit.ctx);
  tk.cleanup();
  kit.cleanup();
});

const add = (...urls: string[]): ChannelRow[] => addChannels(kit.ctx, { text: urls.join('\n'), folderId: FOLDER }).added;
const tiktok = (...handles: string[]) => add(...handles.map((h) => `https://www.tiktok.com/@${h}`));

function useTreg(over: { budget?: number; platforms?: Record<string, string> } = {}) {
  kit.settings.set('treg_budget_usd', over.budget ?? 1);
  for (const [p, v] of Object.entries(over.platforms ?? { tiktok: 'treg' })) kit.settings.set(`source_${p}`, v);
}

describe('Dream 100 reading channels through Treg', () => {
  it('the owner sets TikTok to Treg: the scan calls the pinned endpoint, holds money in the ledger and records the cost', async () => {
    await tk.connect();
    useTreg();
    kit.settings.set('apify_budget_usd', 5); // Apify has money too: TikTok still goes to Treg, because the owner chose it
    tk.fake.replies[TIKTOK] = { body: TIKTOK_ANSWER, costMicro: 500, callId: 'call_tt_1' };
    const [ch] = tiktok('nasa');
    const r = await runScan(ctx, DAY, { trigger: 'manual', now: () => NOW, sources: sourcesFor(ctx) });
    expect(r.run).toMatchObject({ status: 'ok', scanned: 1, failed: 0, new_videos: 2, cost_usd: 0.0005, cost_unknown: 0 });
    expect(getChannel(kit.ctx, ch!.id)).toMatchObject({ source: 'treg', last_error: null });
    expect(tk.fake.calls().map((c) => c.path)).toEqual([`/call/${TIKTOK}`]);
    expect(tk.fake.calls()[0]!.body).toEqual({ account: 'nasa', limit: 10 });
    expect(listSpend(kit.ctx.db)).toEqual([expect.objectContaining({ provider: 'treg', module: 'dream', target: TIKTOK, external_id: 'call_tt_1', charged_usd: 0.0005 })]);
    expect(monthSpent(kit.ctx.db, { provider: 'apify' })).toBe(0);
  });

  it('Treg chosen but Dream 100 not allowed in Kết nối › Treg: the channel waits with the reason and a link, no paid fallback', async () => {
    await tk.connect({ modules: 'social' });
    useTreg();
    kit.settings.set('apify_budget_usd', 5);
    const [ch] = tiktok('nasa');
    const r = await runScan(ctx, DAY, { trigger: 'manual', now: () => NOW, sources: sourcesFor(ctx) });
    expect(r.run).toMatchObject({ scanned: 0, failed: 0, skipped: 1, cost_usd: 0 });
    expect(r.run!.log).toContain('Module được dùng');
    expect(getChannel(kit.ctx, ch!.id)).toMatchObject({ source: 'treg', fail_days: 0 });
    expect(kit.attention.raised).toContainEqual(expect.objectContaining({ key: 'dream:treg', link: '/connections?service=treg' }));
    expect(tk.fake.requests).toEqual([]);
    expect(listSpend(kit.ctx.db)).toEqual([]); // nothing reserved, nothing sent to Apify either
  });

  it('no monthly Treg budget: channels set to Treg are skipped (not failing) and the log says why', async () => {
    await tk.connect();
    useTreg({ budget: 0 });
    tiktok('nasa');
    const r = await runScan(ctx, DAY, { trigger: 'manual', now: () => NOW, sources: sourcesFor(ctx) });
    expect(r.run).toMatchObject({ status: 'ok', skipped: 1, failed: 0 });
    expect(r.run!.log).toContain('Chưa đặt ngân sách Treg mỗi tháng');
    expect(tk.fake.requests).toEqual([]);
  });

  it("Dream's monthly Treg budget stops Treg channels; a free source in the same run goes on", async () => {
    await tk.connect();
    useTreg({ budget: 0.015 }); // one call holds 0.01: the second would pass the budget
    tk.fake.replies[TIKTOK] = { body: TIKTOK_ANSWER, costMicro: 500, callId: 'c' };
    tiktok('a1', 'a2', 'a3');
    add('https://www.youtube.com/@tealab');
    const free: ChannelSource = { id: 'rss', label: 'RSS', paid: false, supports: (p) => p === 'youtube', listRecent: async () => ({ videos: videos('tealab'), charge: null }) };
    const treg = createTregSource({ db: kit.ctx.db, module: 'dream', treg: () => tk.client('dream'), platforms: () => ['tiktok'], budgetUsd: () => scanSettings(kit.ctx).tregBudgetUsd, now: () => NOW });
    const r = await runScan(ctx, DAY, { trigger: 'manual', now: () => NOW, sources: [treg, free] });
    expect(r.run).toMatchObject({ status: 'budget', scanned: 2, skipped: 2 });
    expect(r.run!.log).toContain('Hết ngân sách Treg tháng này');
    expect(kit.attention.raised.map((a) => a.key)).toContain('dream:budget:treg');
    expect(tk.fake.calls()).toHaveLength(1);
  });

  it("Treg's own day cap stops Treg channels for the run (status partial, owner told with a link); RSS still runs", async () => {
    await tk.connect({ cap_day_usd: '0.0006', cap_call_usd: '0.0006' });
    useTreg();
    tk.fake.replies[TIKTOK] = { body: TIKTOK_ANSWER, costMicro: 500, callId: 'c' };
    tiktok('a1', 'a2', 'a3');
    add('https://www.youtube.com/@tealab');
    const free: ChannelSource = { id: 'rss', label: 'RSS', paid: false, supports: (p) => p === 'youtube', listRecent: async () => ({ videos: videos('tealab'), charge: null }) };
    const treg = createTregSource({ db: kit.ctx.db, module: 'dream', treg: () => tk.client('dream'), platforms: () => ['tiktok'], budgetUsd: () => 1, now: () => NOW });
    const r = await runScan(ctx, DAY, { trigger: 'manual', now: () => NOW, sources: [treg, free] });
    expect(r.run).toMatchObject({ status: 'partial', scanned: 2, failed: 0, skipped: 2 });
    expect(r.run!.log).toContain('trần chi Treg trong ngày');
    expect(kit.attention.raised).toContainEqual(expect.objectContaining({ key: 'dream:treg', link: '/connections?service=treg' }));
    expect(tk.fake.calls()).toHaveLength(1); // the refused calls never left the machine
    // refused calls are in the ledger at 0
    expect(listSpend(kit.ctx.db).filter((s) => s.status === 'not_started').every((s) => s.charged_usd === 0)).toBe(true);
  });

  it('an approximate posting time ("5 hours ago" then "1 day ago") keeps the first reading', () => {
    const [ch] = add('https://www.youtube.com/@tealab');
    const v = (postedAt: number): ChannelVideo => ({ nativeId: 'yt1', url: 'https://www.youtube.com/watch?v=yt1', title: 'x', postedAt, postedApprox: true, durationS: null, views: 10, likes: null, comments: null, shares: null, saves: null });
    recordVideos(kit.ctx, ch!.id, [v(NOW - 5 * H)], NOW);
    recordVideos(kit.ctx, ch!.id, [{ ...v(NOW + 20 * H - 1 * D), views: 50 }], NOW + 20 * H);
    expect(kit.ctx.db.prepare('SELECT posted_at, views, age_h FROM dream_tracked').get()).toEqual({ posted_at: NOW - 5 * H, views: 50, age_h: 25 });
  });
});

describe('scan settings: source per platform', () => {
  let app: Hono;
  beforeEach(() => {
    app = new Hono();
    app.onError(handleError(testLog));
    app.notFound((c) => c.json(errorBody('not_found', 'x'), 404));
    dream.routes!(app, ctx);
  });
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await app.request(url, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, json: (await res.json()) as any };
  };

  it('defaults to free yt-dlp (TikTok), Apify (Instagram) and RSS; the owner switches TikTok and YouTube to Treg and sets a Treg budget', async () => {
    tiktok('nasa');
    add('https://www.instagram.com/tra/', 'https://www.youtube.com/@tealab');
    let s = (await call('GET', '/scan')).json;
    expect(s.settings).toMatchObject({ sources: { tiktok: 'ytdlp', instagram: 'apify', youtube: 'rss' }, tregBudgetUsd: 0 });
    expect(s.channels).toMatchObject({ needApify: 1, needTreg: 0 });
    expect(s.treg).toMatchObject({ chosen: [], reason: null, link: '/connections?service=treg' });

    const put = await call('PUT', '/scan/settings', { sources: { tiktok: 'treg', youtube: 'treg' }, tregBudgetUsd: 2 });
    expect(put.json.settings).toMatchObject({ sources: { tiktok: 'treg', instagram: 'apify', youtube: 'treg' }, tregBudgetUsd: 2 });
    s = (await call('GET', '/scan')).json;
    expect(s.channels).toMatchObject({ needApify: 1, needTreg: 2 });
    // Treg not connected yet: the panel gets the reason to show next to the link
    expect(s.treg).toMatchObject({ chosen: ['tiktok', 'youtube'], ok: false, reason: expect.stringContaining('Chưa kết nối Treg') });
    await tk.connect({ modules: 'social' });
    expect((await call('GET', '/scan')).json.treg.reason).toContain('Module được dùng');
    await tk.connect();
    expect((await call('GET', '/scan')).json.treg).toMatchObject({ ok: true, reason: null });

    expect((await call('PUT', '/scan/settings', { sources: { facebook: 'treg' } })).status).toBe(400);
    expect((await call('PUT', '/scan/settings', { sources: { youtube: 'apify' } })).status).toBe(400);
    expect((await call('PUT', '/scan/settings', { tregBudgetUsd: -1 })).status).toBe(400);
  });
});

function videos(handle: string): ChannelVideo[] {
  return Array.from({ length: 5 }, (_, i) => ({
    nativeId: `${handle}-${i}`, url: `https://www.youtube.com/watch?v=${handle}${i}`, title: `Video ${i}`, postedAt: NOW - (5 + i) * D,
    durationS: null, views: 1000 + i, likes: null, comments: null, shares: null, saves: null,
  }));
}
