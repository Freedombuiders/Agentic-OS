import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Hono } from 'hono';
import { openDb } from '../../db.js';
import type { ServerContext } from '../../context.js';
import type { ComposioClient } from '../../composio/client.js';
import { ComposioError } from '../../composio/client.js';
import { runInsightsSync, thumbsDir } from './sync.js';
import { gradeOf, mediaFor, metricsFor } from './index.js';
import { insightsRoutes } from './routes.js';
import { settingsOf } from '../../pg/settings.js';

const NOW = new Date('2026-12-01T12:00:00Z');
const PAGE = '111';
const CH = `facebook:${PAGE}`;

async function mkCtx(): Promise<ServerContext> {
  const db = openDb(':memory:');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ins-'));
  await db.prepare("INSERT INTO mkt_channels (id, platform, name, external_id, enabled) VALUES (?, 'facebook', 'Trang A', ?, 1)").run(CH, PAGE);
  await db.prepare("INSERT INTO mkt_channels (id, platform, name, external_id, enabled) VALUES ('facebook:999', 'facebook', 'Trang B', '999', 1)").run();
  return { db, dataDir, log: () => {} };
}
async function post(ctx: ServerContext, id: string, o: { ext?: string | null; permalink?: string | null; at: string; source?: string }) {
  await ctx.db.prepare(
        `INSERT INTO mkt_posts (id, channel_id, channel_name, platform, source, status, text, permalink, published_at, external_post_id, sort_at)
     VALUES (?, ?, 'Trang A', 'facebook', ?, 'published', '', ?, ?, ?, ?)`,
      ).run(`${CH}#${id}`, CH, o.source ?? 'scheduler', o.permalink ?? null, o.at, o.ext ?? null, o.at);
}
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

interface Fake { client: ComposioClient; calls: { slug: string; args: any }[] }
function fake(handlers: Record<string, (args: any) => any>): Fake {
  const calls: Fake['calls'] = [];
  const client = {
    listConnectedAccounts: async () => [{ id: 'ca_1', status: 'ACTIVE' }, { id: 'ca_old', status: 'EXPIRED' }],
    execute: async (slug: string, args: any) => { calls.push({ slug, args }); const h = handlers[slug]; if (!h) throw new Error('no handler ' + slug); return h(args); },
  } as unknown as ComposioClient;
  return { client, calls };
}
const base = (over: Record<string, (a: any) => any> = {}) => ({
  FACEBOOK_LIST_MANAGED_PAGES: () => ({ data: [{ id: PAGE, name: 'Trang A' }] }),
  FACEBOOK_GET_PAGE_POSTS: () => ({ data: [
    { id: `${PAGE}_900`, created_time: hoursAgo(30), full_picture: 'https://scontent.fbcdn.net/a.jpg', permalink_url: `https://www.facebook.com/${PAGE}/posts/900`,
      reactions: { summary: { total_count: 7 } }, comments: { summary: { total_count: 2 } }, access_token: 'SECRET_TOKEN_XYZ' },
    { id: `${PAGE}_901`, created_time: hoursAgo(0.5), permalink_url: 'https://www.facebook.com/reel/555/', reactions: { summary: { total_count: 1 } }, comments: { summary: { total_count: 0 } } },
  ] }),
  FACEBOOK_LIST_PAGE_REELS: () => ({ data: [{ id: '555', length: 61.2, permalink_url: 'https://www.facebook.com/reel/555/', thumbnails: { data: [{ uri: 'https://video.fbcdn.net/t.jpg', is_preferred: true, width: 540, height: 960 }] } }] }),
  FACEBOOK_GET_POST_INSIGHTS: () => ({ data: [{ name: 'post_media_view', period: 'lifetime', values: [{ value: 41 }] }, { name: 'post_total_media_view_unique', period: 'lifetime', values: [{ value: 32 }] }] }),
  FACEBOOK_GET_PAGE_INSIGHTS: () => ({ data: [{ name: 'page_follows', values: [{ end_time: '2026-11-30T08:00:00+0000', value: 9075 }] }] }),
  ...over,
});
const imgFetch = (async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } })) as unknown as typeof fetch;

describe('insights sync', () => {
  it('khớp reel với dòng lịch đăng, tải ảnh, chụp số đo, không lưu token', async () => {
    const ctx = await mkCtx();
    await post(ctx, 's1', { ext: '555', permalink: 'https://www.facebook.com/reel/555/', at: hoursAgo(0.5) });
    await post(ctx, 'p1', { ext: `${PAGE}_900`, at: hoursAgo(30), source: 'page' });
    const f = fake(base());
    const sum = await runInsightsSync(ctx, { client: f.client, now: () => NOW, accountUserId: async () => 'u1', fetch: imgFetch, force: true });
    expect(sum!.pagesMapped).toBe(1);
    expect(sum!.postsMatched).toBe(2);
    expect(sum!.unreachable).toEqual(['Trang B']);
    expect(sum!.thumbsDownloaded).toBe(2);
    const m = await mediaFor(ctx, [`${CH}#s1`, `${CH}#p1`]);
    expect(m.get(`${CH}#s1`)).toEqual({ isVertical: true, lengthS: 61.2 });
    expect(m.get(`${CH}#p1`)?.isVertical).toBe(false);
    const th = (await ctx.db.prepare('SELECT thumbnail_url FROM mkt_posts WHERE id = ?').get(`${CH}#s1`)) as { thumbnail_url: string };
    expect(th.thumbnail_url).toMatch(/^\/api\/marketing\/insights\/thumbs\/[a-f0-9]{40}\.jpg$/);
    expect(fs.existsSync(path.join(thumbsDir(ctx), th.thumbnail_url.split('/').pop()!))).toBe(true);
    const mt = (await metricsFor(ctx, [`${CH}#p1`])).get(`${CH}#p1`)!;
    expect(mt).toMatchObject({ views: 41, reach: 32, reactions: 7, comments: 2, shares: null, outlier: null, grade: null });
    const dump = JSON.stringify(await ctx.db.prepare('SELECT * FROM mkt_post_metrics').all()) + JSON.stringify(await ctx.db.prepare('SELECT * FROM mkt_post_media').all());
    expect(dump).not.toContain('SECRET_TOKEN_XYZ');
    expect(await ctx.db.prepare('SELECT COUNT(*) n FROM mkt_channel_daily').get()).toEqual({ n: 1 });
  });

  it('chỉ chụp khi tới mốc', async () => {
    const ctx = await mkCtx();
    await post(ctx, 'p1', { ext: `${PAGE}_900`, at: hoursAgo(30), source: 'page' });
    const run = (now: Date) => runInsightsSync(ctx, { client: fake(base()).client, now: () => now, accountUserId: async () => 'u', fetch: imgFetch });
    await run(NOW);
    await run(new Date(NOW.getTime() + 3_600_000)); // vẫn mốc 24h
    expect(await ctx.db.prepare('SELECT COUNT(*) n FROM mkt_post_metrics').get()).toEqual({ n: 1 });
    await run(new Date(NOW.getTime() + 45 * 3_600_000)); // qua 72h
    const rows = await ctx.db.prepare('SELECT milestone FROM mkt_post_metrics ORDER BY captured_at').all();
    expect(rows).toEqual([{ milestone: '24h' }, { milestone: '3d' }]);
  });

  it('bỏ qua nhóm metric lỗi nhưng vẫn lấy nhóm còn lại', async () => {
    const ctx = await mkCtx();
    await post(ctx, 'p1', { ext: `${PAGE}_900`, at: hoursAgo(30), source: 'page' });
    const f = fake(base({
      FACEBOOK_GET_POST_INSIGHTS: (a: any) => {
        if (String(a.metrics).includes('post_total_media_view_unique')) throw new ComposioError('(#100) The value must be a valid insights metric', 'tool');
        return { data: [{ name: 'post_media_view', period: 'lifetime', values: [{ value: 50 }] }] };
      },
    }));
    const sum = await runInsightsSync(ctx, { client: f.client, now: () => NOW, accountUserId: async () => 'u', fetch: imgFetch });
    expect(sum!.errors).toBe(0);
    const m = (await metricsFor(ctx, [`${CH}#p1`])).get(`${CH}#p1`)!;
    expect(m.views).toBe(50);
    expect(m.reach).toBeNull();
  });

  it('lỗi auth dừng cả lượt với thông báo tiếng Việt', async () => {
    const ctx = await mkCtx();
    const f = fake(base({ FACEBOOK_LIST_MANAGED_PAGES: () => { throw new ComposioError('x', 'auth'); } }));
    const sum = await runInsightsSync(ctx, { client: f.client, now: () => NOW, accountUserId: async () => 'u', fetch: imgFetch });
    expect(sum!.stoppedReason).toMatch(/Facebook/);
    expect(settingsOf(ctx.db).get('mkt.insights.last_error')).toMatch(/nối lại/);
  });
});

describe('outlier / grade', () => {
  async function seed(ctx: ServerContext, n: number, views: number, vertical = 0) {
    for (let i = 0; i < n; i++) {
      const id = `${CH}#c${vertical}-${i}`;
      await post(ctx, `c${vertical}-${i}`, { at: hoursAgo(1000 + i * 10) });
      await ctx.db.prepare('INSERT INTO mkt_post_media (post_id, is_vertical) VALUES (?, ?)').run(id, vertical);
      await ctx.db.prepare('INSERT INTO mkt_post_metrics (post_id, captured_at, age_hours, views) VALUES (?, ?, 100, ?)').run(id, NOW.toISOString(), views);
    }
  }
  async function target(ctx: ServerContext, views: number) {
    await post(ctx, 't', { at: hoursAgo(5) });
    await ctx.db.prepare('INSERT INTO mkt_post_media (post_id, is_vertical) VALUES (?, 0)').run(`${CH}#t`);
    await ctx.db.prepare('INSERT INTO mkt_post_metrics (post_id, captured_at, age_hours, views) VALUES (?, ?, 5, ?)').run(`${CH}#t`, NOW.toISOString(), views);
    return (await metricsFor(ctx, [`${CH}#t`])).get(`${CH}#t`)!;
  }
  it('A khi ≥ 3× trung vị, loại chính bài và khác định dạng', async () => {
    const ctx = await mkCtx();
    await seed(ctx, 6, 100); await seed(ctx, 6, 5000, 1);
    const m = await target(ctx, 300);
    expect(m.outlier).toBeCloseTo(3);
    expect(m.grade).toBe('A');
  });
  it('null khi dưới 5 mẫu cùng loại', async () => {
    const ctx = await mkCtx();
    await seed(ctx, 4, 100); await seed(ctx, 9, 100, 1);
    const m = await target(ctx, 300);
    expect(m.outlier).toBeNull();
    expect(m.grade).toBeNull();
  });
  it('ngưỡng nhãn', () => {
    expect(gradeOf(0.3)).toBe('C');
    expect(gradeOf(0.5)).toBe('B');
    expect(gradeOf(3)).toBe('A');
    expect(gradeOf(null)).toBeNull();
  });
});

describe('route thumbs', () => {
  it('từ chối tên tệp không hợp lệ / path traversal', async () => {
    const ctx = await mkCtx();
    const app = new Hono().route('/i', insightsRoutes(ctx));
    for (const bad of ['..%2F..%2Fetc%2Fpasswd', 'abc.jpg', '../x.jpg', `${'a'.repeat(40)}.png`]) {
      expect((await app.request(`/i/thumbs/${bad}`)).status).toBe(404);
    }
    fs.mkdirSync(thumbsDir(ctx), { recursive: true });
    const name = `${'a'.repeat(40)}.jpg`;
    fs.writeFileSync(path.join(thumbsDir(ctx), name), 'x');
    const ok = await app.request(`/i/thumbs/${name}`);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('image/jpeg');
  });
});
