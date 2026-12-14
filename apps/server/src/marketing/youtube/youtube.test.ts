import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../../db.js';
import type { ServerContext } from '../../context.js';
import type { ComposioClient } from '../../composio/client.js';
import { MarketingService } from '../service.js';
import { createCipher } from '../../crypto.js';
import { readDashboard } from '../channel/dashboard.js';
import { isShort, parseDuration, runYoutubeSync, youtubeStatus } from './sync.js';

const NOW = new Date('2026-12-01T12:00:00Z');
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const mkCtx = (): ServerContext => ({ db: openDb(':memory:'), dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'yt-')), log: () => {} });

function fake(over: Record<string, (a: any) => any> = {}) {
  const h: Record<string, (a: any) => any> = {
    YOUTUBE_LIST_CHANNELS: () => ({ data: { items: [{ id: 'UCa', snippet: { title: 'Kênh A', thumbnails: { high: { url: 'https://yt/a.jpg' } } }, statistics: { subscriberCount: '1234' }, contentDetails: { relatedPlaylists: { uploads: 'UUa' } } }] } }),
    YOUTUBE_LIST_PLAYLIST_ITEMS: () => ({ data: { items: [{ contentDetails: { videoId: 'v1', videoPublishedAt: ago(2) } }, { contentDetails: { videoId: 'v2', videoPublishedAt: ago(100) } }, { contentDetails: { videoId: 'old', videoPublishedAt: ago(24 * 400) } }] } }),
    YOUTUBE_GET_VIDEO_DETAILS_BATCH: () => ({ data: { items: [
      { id: 'v1', snippet: { title: 'Short 1', description: 'd', publishedAt: ago(2), thumbnails: { high: { url: 'https://i.ytimg.com/vi/v1/hq.jpg' } } }, statistics: { viewCount: '10', likeCount: '2', commentCount: '1' }, contentDetails: { duration: 'PT45S' } },
      { id: 'v2', snippet: { title: 'Long', description: '', publishedAt: ago(100) }, statistics: { viewCount: '500', likeCount: '20', commentCount: '3' }, contentDetails: { duration: 'PT10M5S' } },
    ] } }),
    YOUTUBE_QUERY_ANALYTICS: () => ({ data: { rows: [['2026-11-30', 100, 50, 3]] } }),
    ...over,
  };
  return { listConnectedAccounts: async () => [{ id: 'ca1', status: 'ACTIVE' }, { id: 'ca2', status: 'ACTIVE' }, { id: 'ca3', status: 'EXPIRED' }],
    execute: async (slug: string, args: any) => { const f = h[slug]; if (!f) throw new Error('no ' + slug); return f(args); } } as unknown as ComposioClient;
}
const run = (ctx: ServerContext, client: ComposioClient, now = NOW) => runYoutubeSync(ctx, { client, now: () => now, accountUserId: async () => 'u' });
const count = async (ctx: ServerContext, t: string) => ((await ctx.db.prepare(`SELECT COUNT(*) n FROM ${t}`).get()) as { n: number }).n;

describe('youtube helpers', () => {
  it('duration và short', () => {
    expect(parseDuration('PT45S')).toBe(45);
    expect(parseDuration('PT1H2M3S')).toBe(3723);
    expect(parseDuration('P1DT1M')).toBe(86460);
    expect(parseDuration('P0D')).toBe(0);
    expect(parseDuration('xx')).toBeNull();
    expect(isShort(60)).toBe(true);
    expect(isShort(61)).toBe(false);
    expect(isShort(120, 'x #Shorts')).toBe(true);
    expect(isShort(120, 'x')).toBe(false);
  });
});

describe('youtube sync', () => {
  it('nhập kênh/video, bỏ video quá hạn, dedupe kênh qua nhiều tài khoản, idempotent', async () => {
    const ctx = mkCtx();
    const s = await run(ctx, fake());
    expect(s).toMatchObject({ channels: 1, videos: 2, analytics: 'ok' });
    const p = (await ctx.db.prepare("SELECT * FROM mkt_posts WHERE id = 'youtube:UCa#v1'").get()) as any;
    expect(p).toMatchObject({ post_type: 'short', permalink: 'https://www.youtube.com/shorts/v1', source: 'page', status: 'published', external_post_id: 'v1' });
    expect(((await ctx.db.prepare("SELECT post_type, permalink FROM mkt_posts WHERE id = 'youtube:UCa#v2'").get()) as any)).toEqual({ post_type: 'video', permalink: 'https://www.youtube.com/watch?v=v2' });
    expect(await ctx.db.prepare("SELECT is_vertical, length_s FROM mkt_post_media WHERE post_id='youtube:UCa#v1'").get()).toEqual({ is_vertical: 1, length_s: 45 });
    expect(((await ctx.db.prepare("SELECT followers FROM mkt_channel_daily WHERE channel_id='youtube:UCa' AND followers IS NOT NULL").get()) as any).followers).toBe(1234);
    const before = [await count(ctx, 'mkt_posts'), await count(ctx, 'mkt_channels'), await count(ctx, 'mkt_post_metrics')];
    await run(ctx, fake());
    expect([await count(ctx, 'mkt_posts'), await count(ctx, 'mkt_channels'), await count(ctx, 'mkt_post_metrics')]).toEqual(before);
    expect((await youtubeStatus(ctx)).channels).toEqual([{ channelId: 'UCa', title: 'Kênh A', videos: 2, subscribers: 1234 }]);
  });

  it('mốc chụp: lần đầu, rồi chỉ khi qua mốc mới', async () => {
    const ctx = mkCtx();
    await run(ctx, fake());
    const ms = async () => ((await ctx.db.prepare("SELECT milestone FROM mkt_post_metrics WHERE post_id='youtube:UCa#v1' ORDER BY captured_at").all()) as any[]).map((r) => r.milestone);
    expect(await ms()).toEqual(['1h']); // video 2 giờ tuổi: chụp ngay ở mốc 1h
    await run(ctx, fake(), new Date(NOW.getTime() + 30 * 60_000));
    expect(await ms()).toEqual(['1h']); // chưa qua mốc mới
    await run(ctx, fake(), new Date(NOW.getTime() + 5 * 3_600_000)); // 7h: mốc 6h
    expect(await ms()).toEqual(['1h', '6h']);
  });

  it('Analytics lỗi thì vẫn nhập video', async () => {
    const ctx = mkCtx();
    const s = await run(ctx, fake({ YOUTUBE_QUERY_ANALYTICS: () => { throw new Error('Composio trả lỗi (403): insufficient scope'); } }));
    expect(s).toMatchObject({ videos: 2, analytics: 'no-scope' });
    expect(await count(ctx, 'mkt_yt_channel_daily')).toBe(0);
    expect((await youtubeStatus(ctx)).analytics).toBe('no-scope');
  });

  it('Rocket sync không vô hiệu hoá kênh YouTube', async () => {
    const ctx = mkCtx();
    await run(ctx, fake());
    const svc = new MarketingService(ctx, { cipher: createCipher('k'), now: () => NOW });
    const rocket: any = { callTool: async () => ({ items: [] }) };
    await svc.syncChannels(rocket);
    expect(((await ctx.db.prepare("SELECT status FROM mkt_channels WHERE id='youtube:UCa'").get()) as any).status).toBe('active');
    expect(await count(ctx, 'mkt_posts')).toBe(2);
  });
});

describe('dashboard YouTube', () => {
  it('số theo ngày là lượt xem từ mkt_yt_channel_daily, nói rõ là lượt xem', async () => {
    const ctx = mkCtx();
    await run(ctx, fake());
    await ctx.db.prepare("INSERT OR REPLACE INTO mkt_yt_channel_daily (channel_id, day, views) VALUES ('UCa','2026-11-29',321)").run();
    const d = (await readDashboard(ctx, 'youtube:UCa', 28, NOW))!;
    expect(d.dailyMetric).toBe('views');
    expect(d.reachDaily.find((x) => x.day === '2026-11-29')?.reach).toBe(321);
    expect(d.kpis.find((k) => k.key === 'reach')).toMatchObject({ label: 'Lượt xem', value: 421 });
    expect(d.funnel.some((f) => f.key === 'reach')).toBe(false);
    expect(d.coverage.note).toMatch(/lượt xem/);
  });

  it('ER = (like + bình luận) / lượt xem', async () => {
    const ctx = mkCtx();
    await run(ctx, fake());
    const d = (await readDashboard(ctx, 'youtube:UCa', 28, NOW))!;
    // v1: (2+1)/10 = 30%, v2: (20+3)/500 = 4.6% -> trung vị 17,3
    expect(d.kpis.find((k) => k.key === 'er')!.value).toBeCloseTo(17.3, 1);
  });

  it('không hiện delta khi kỳ trước chỉ có số chụp lần đầu thấy (cộng dồn cả đời)', async () => {
    const ctx = mkCtx();
    const old = (n: number) => ({ id: `o${n}`, snippet: { title: `Cũ ${n}`, description: '', publishedAt: ago(24 * (40 + n)) }, statistics: { viewCount: '900', likeCount: '90', commentCount: '9' }, contentDetails: { duration: 'PT10M' } });
    const pl = { data: { items: [{ contentDetails: { videoId: 'v1', videoPublishedAt: ago(2) }, }, ...[0, 1, 2, 3].map((n) => ({ contentDetails: { videoId: `o${n}`, videoPublishedAt: ago(24 * (40 + n)) } }))] } };
    const det = { data: { items: [
      { id: 'v1', snippet: { title: 'Mới', description: '', publishedAt: ago(2) }, statistics: { viewCount: '10', likeCount: '1', commentCount: '1' }, contentDetails: { duration: 'PT45S' } },
      ...[0, 1, 2, 3].map(old),
    ] } };
    await run(ctx, fake({ YOUTUBE_LIST_PLAYLIST_ITEMS: () => pl, YOUTUBE_GET_VIDEO_DETAILS_BATCH: () => det }));
    const d = (await readDashboard(ctx, 'youtube:UCa', 28, NOW))!;
    expect(d.kpis.filter((k) => k.key !== 'followers').every((k) => k.delta === null)).toBe(true);
  });
});
