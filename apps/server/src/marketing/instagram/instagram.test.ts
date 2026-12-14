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
import { allowedIgHost, instagramStatus, postTypeOf, runInstagramSync } from './sync.js';

const NOW = new Date('2026-12-01T12:00:00Z');
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const mkCtx = (): ServerContext => ({ db: openDb(':memory:'), dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ig-')), log: () => {} });
const count = async (ctx: ServerContext, t: string) => ((await ctx.db.prepare(`SELECT COUNT(*) n FROM ${t}`).get()) as { n: number }).n;

function fake(over: Record<string, (a: any) => any> = {}, calls: Array<[string, any]> = []) {
  const h: Record<string, (a: any) => any> = {
    INSTAGRAM_GET_USER_INFO: () => ({ data: { id: 'IG1', username: 'tony', name: 'Tony IG', profile_picture_url: 'https://scontent.cdninstagram.com/a.jpg', followers_count: 777 } }),
    INSTAGRAM_GET_IG_USER_MEDIA: () => ({ data: { data: [
      { id: 'm1', caption: 'Reel đầu\ndòng 2', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/m1/', timestamp: ago(2), thumbnail_url: 'https://scontent.cdninstagram.com/t1.jpg', like_count: 5, comments_count: 2 },
      { id: 'm2', caption: 'Ảnh', media_type: 'IMAGE', media_product_type: 'FEED', permalink: 'https://www.instagram.com/p/m2/', timestamp: ago(100), media_url: 'https://evil.example.com/x.jpg', like_count: 9, comments_count: 0 },
      { id: 'old', caption: 'cũ', media_type: 'IMAGE', timestamp: ago(24 * 400), media_url: 'https://scontent.cdninstagram.com/o.jpg' },
    ] } }),
    INSTAGRAM_GET_IG_MEDIA_INSIGHTS: (a) => ({ data: { data: a.metric.map((n: string) => ({ name: n, values: [{ value: n === 'views' ? 30 : 12 }] })) } }),
    INSTAGRAM_GET_USER_INSIGHTS: (a) => ({ data: { data: [{ name: a.metric[0], values: [{ value: 100, end_time: '2026-11-30T08:00:00+0000' }] }] } }),
    ...over,
  };
  return {
    listConnectedAccounts: async () => [{ id: 'ca1', status: 'ACTIVE' }, { id: 'ca2', status: 'ACTIVE' }, { id: 'ca3', status: 'EXPIRED' }],
    execute: async (slug: string, args: any) => { calls.push([slug, args]); const f = h[slug]; if (!f) throw new Error('no ' + slug); return f(args); },
  } as unknown as ComposioClient;
}
const okFetch = (hosts: string[] = []): typeof fetch => (async (u: any) => { hosts.push(String(u)); return new Response(Buffer.from('jpg'), { headers: { 'content-type': 'image/jpeg' } }); }) as any;
const run = (ctx: ServerContext, client: ComposioClient, hosts: string[] = [], now = NOW) =>
  runInstagramSync(ctx, { client, now: () => now, accountUserId: async () => 'u', fetch: okFetch(hosts) });

describe('instagram helpers', () => {
  it('loại bài và host ảnh', () => {
    expect(postTypeOf({ media_product_type: 'REELS', media_type: 'VIDEO' })).toBe('reel');
    expect(postTypeOf({ media_type: 'CAROUSEL_ALBUM' })).toBe('carousel');
    expect(postTypeOf({ media_type: 'VIDEO', media_product_type: 'FEED' })).toBe('video');
    expect(postTypeOf({ media_type: 'IMAGE' })).toBe('photo');
    expect(allowedIgHost('https://scontent-sin.cdninstagram.com/a.jpg')).toBe(true);
    expect(allowedIgHost('https://x.fbcdn.net/a.jpg')).toBe(true);
    expect(allowedIgHost('http://scontent.cdninstagram.com/a.jpg')).toBe(false);
    expect(allowedIgHost('https://cdninstagram.com.evil.io/a.jpg')).toBe(false);
  });
});

describe('instagram sync', () => {
  it('gộp hai tài khoản cùng IG, reel dọc, chỉ tải ảnh từ host cho phép', async () => {
    const ctx = mkCtx(); const hosts: string[] = [];
    const s = await run(ctx, fake(), hosts);
    expect(s).toMatchObject({ accounts: 1, media: 2 });
    expect(await count(ctx, 'mkt_ig_accounts')).toBe(1);
    expect(await ctx.db.prepare("SELECT platform, name, url, enabled, status FROM mkt_channels WHERE id='instagram:IG1'").get())
      .toEqual({ platform: 'instagram', name: 'Tony IG', url: 'https://www.instagram.com/tony/', enabled: 1, status: 'active' });
    const p = (await ctx.db.prepare("SELECT * FROM mkt_posts WHERE id = 'instagram:IG1#m1'").get()) as any;
    expect(p).toMatchObject({ post_type: 'reel', title: 'Reel đầu', source: 'page', status: 'published', permalink: 'https://www.instagram.com/reel/m1/' });
    expect(p.thumbnail_url).toMatch(/^\/api\/marketing\/insights\/thumbs\/[0-9a-f]{40}\.jpg$/);
    expect(await ctx.db.prepare("SELECT is_vertical FROM mkt_post_media WHERE post_id='instagram:IG1#m1'").get()).toEqual({ is_vertical: 1 });
    expect(await ctx.db.prepare("SELECT is_vertical FROM mkt_post_media WHERE post_id='instagram:IG1#m2'").get()).toEqual({ is_vertical: 0 });
    // host lạ không được tải, bài vẫn nhập và không giữ URL ngoài
    expect(hosts.some((u) => u.includes('evil.example.com'))).toBe(false);
    expect(((await ctx.db.prepare("SELECT thumbnail_url FROM mkt_posts WHERE id='instagram:IG1#m2'").get()) as any).thumbnail_url).toBeNull();
    expect(fs.existsSync(path.join(ctx.dataDir, 'media', 'thumbs', p.thumbnail_url.split('/').pop()))).toBe(true);
    const snap = (await ctx.db.prepare("SELECT views, reach, reactions, comments, shares, raw_json FROM mkt_post_metrics WHERE post_id='instagram:IG1#m1'").get()) as any;
    expect(snap).toMatchObject({ views: 30, reach: 12, reactions: 5, comments: 2, shares: 12 });
    expect(JSON.parse(snap.raw_json)).toMatchObject({ saved: 12 });
    expect(((await ctx.db.prepare("SELECT followers FROM mkt_channel_daily WHERE channel_id='instagram:IG1' AND followers IS NOT NULL").get()) as any).followers).toBe(777);
    expect(((await ctx.db.prepare("SELECT reach FROM mkt_channel_daily WHERE channel_id='instagram:IG1' AND day='2026-11-29'").get()) as any).reach).toBe(100);
    expect((await instagramStatus(ctx)).accounts).toEqual([{ igUserId: 'IG1', username: 'tony', media: 2, followers: 777 }]);
    const before = [await count(ctx, 'mkt_posts'), await count(ctx, 'mkt_channels'), await count(ctx, 'mkt_post_metrics')];
    await run(ctx, fake());
    expect([await count(ctx, 'mkt_posts'), await count(ctx, 'mkt_channels'), await count(ctx, 'mkt_post_metrics')]).toEqual(before);
  });

  it('metric lỗi thì để null, không phải 0, các metric còn lại vẫn lưu', async () => {
    const ctx = mkCtx(); const calls: Array<[string, any]> = [];
    await run(ctx, fake({
      INSTAGRAM_GET_IG_MEDIA_INSIGHTS: (a) => {
        if (a.metric.includes('shares')) throw new Error('metric shares not supported');
        return { data: { data: a.metric.map((n: string) => ({ name: n, values: [{ value: 7 }] })) } };
      },
      INSTAGRAM_GET_USER_INSIGHTS: () => { throw new Error('boom'); },
    }, calls));
    const snap = (await ctx.db.prepare("SELECT views, reach, shares FROM mkt_post_metrics WHERE post_id='instagram:IG1#m1'").get()) as any;
    expect(snap).toEqual({ views: 7, reach: 7, shares: null });
    // 'shares' đã biết hỏng thì bài sau không hỏi lại
    expect(calls.filter(([s, a]) => s === 'INSTAGRAM_GET_IG_MEDIA_INSIGHTS' && a.metric.length === 1 && a.metric[0] === 'shares')).toHaveLength(1);
    expect(await count(ctx, 'mkt_channel_daily')).toBe(1); // chỉ dòng followers hôm nay
  });

  it('Rocket sync không vô hiệu kênh IG do Composio tạo, nhưng vẫn xử lý kênh IG lạ', async () => {
    const ctx = mkCtx();
    await run(ctx, fake());
    await ctx.db.prepare("INSERT INTO mkt_channels (id, platform, name, external_id, status) VALUES ('instagram:other','instagram','Lạ','other','active')").run();
    const svc = new MarketingService(ctx, { cipher: createCipher('k'), now: () => NOW });
    await svc.syncChannels({ callTool: async () => ({ items: [] }) } as any);
    expect(((await ctx.db.prepare("SELECT status FROM mkt_channels WHERE id='instagram:IG1'").get()) as any).status).toBe('active');
    expect(((await ctx.db.prepare("SELECT status FROM mkt_channels WHERE id='instagram:other'").get()) as any).status).toBe('disconnected');
  });

  it('dashboard Instagram: tiếp cận theo ngày từ user insights', async () => {
    const ctx = mkCtx();
    await run(ctx, fake());
    const d = (await readDashboard(ctx, 'instagram:IG1', 28, NOW))!;
    expect(d.dailyMetric).toBe('reach');
    expect(d.reachDaily.find((x) => x.day === '2026-11-29')?.reach).toBe(100);
    expect(d.kpis.find((k) => k.key === 'reach')!.label).toBe('Tiếp cận');
    expect(d.kpis.every((k) => k.key === 'followers' || k.delta === null)).toBe(true);
  });
});
