import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { dreamVideoFilterSchema } from '@aios/shared';
import { openDb } from '../db.js';
import { parseChannelInput } from './links.js';
import { listChannelVideos, scrapedToVideos, SourceUnavailableError, type SourceDeps } from './sources.js';
import { isOutlier, scoreMetric } from './outliers.js';
import { DreamService } from './service.js';
import { dreamRoutes } from './routes.js';
import { ScraperError, type ScrapedPost } from '../scrapers/types.js';

const post = (o: Partial<ScrapedPost> = {}): ScrapedPost => ({
  platform: 'linkedin', postId: '1', url: 'https://www.linkedin.com/feed/update/urn:li:activity:1/', pageName: 'Acme', pageUrl: 'https://www.linkedin.com/company/acme/',
  text: '  \nDòng đầu\nDòng hai', time: null, timestamp: 1000, likes: 10, comments: 2, shares: null, viewsCount: null, reactions: null, isVideo: true, durationS: 30,
  media: [{ type: 'video', url: 'u', thumbnail: 'https://t/1.jpg' }], pageFollowers: 500, inputUrl: 'x', ...o,
});
const deps = (scrape: SourceDeps['scrape']): SourceDeps => ({ fetch, ytdlp: () => null, exec: async () => '', scrape });

describe('links LinkedIn / Facebook', () => {
  it('company và in', () => {
    expect(parseChannelInput('https://www.linkedin.com/company/hubspot/posts/')).toEqual({ platform: 'linkedin', handle: 'hubspot', url: 'https://www.linkedin.com/company/hubspot/' });
    expect(parseChannelInput('linkedin.com/in/jane-doe')).toMatchObject({ platform: 'linkedin', handle: 'in/jane-doe', url: 'https://www.linkedin.com/in/jane-doe/' });
    expect(parseChannelInput('microsoft', 'linkedin')).toMatchObject({ platform: 'linkedin', handle: 'microsoft' });
    expect(parseChannelInput('https://www.facebook.com/garyvee')).toMatchObject({ platform: 'facebook', url: 'https://www.facebook.com/garyvee' });
  });
});

describe('scrapedToVideos', () => {
  it('chỉ giữ video, ánh xạ trường', () => {
    const out = scrapedToVideos([post(), post({ postId: '2', isVideo: false, platform: 'facebook' }), post({ postId: '3', text: null })]);
    expect(out.map((v) => v.nativeId)).toEqual(['1', '3']); // Facebook: bỏ bài không phải video
    expect(out[0]).toMatchObject({ title: 'Dòng đầu', thumbnail: 'https://t/1.jpg', postedAt: 1000, views: null, likes: 10, durationS: 30, channelFollowers: 500, description: '  \nDòng đầu\nDòng hai' });
    expect(out[1]!.title).toBe('Video của Acme');
    expect(scrapedToVideos([post({ text: 'x'.repeat(300) })])[0]!.title).toHaveLength(120);
  });
  it('tham số cào và NOT_INSTALLED → SourceUnavailableError', async () => {
    const seen: unknown[] = [];
    await listChannelVideos(deps(async (p, o) => { seen.push([p, o.resultsLimit, o.includeReels]); return []; }), { id: 'facebook:a', platform: 'facebook', handle: 'a', url: 'https://www.facebook.com/a' }, true);
    await listChannelVideos(deps(async (p, o) => { seen.push([p, o.resultsLimit]); return []; }), { id: 'linkedin:a', platform: 'linkedin', handle: 'a', url: 'u' }, false);
    expect(seen).toEqual([['facebook', 120, true], ['linkedin', 20]]); // kênh mới: lấy đủ 3 tháng (trần 120 bài)
    await expect(listChannelVideos(deps(async () => { throw new ScraperError('thiếu', 'NOT_INSTALLED'); }), { id: 'linkedin:a', platform: 'linkedin', handle: 'a', url: 'u' }, true)).rejects.toBeInstanceOf(SourceUnavailableError);
  });
});

describe('giữ bài chữ', () => {
  it('LinkedIn/Instagram giữ mọi bài, YouTube dùng title', () => {
    const out = scrapedToVideos([post({ isVideo: false, media: [], text: 'Bài chữ\nhai' }), post({ platform: 'instagram', postId: '9', isVideo: false }), post({ platform: 'youtube', postId: '8', title: 'Tên video', text: 'mô tả' })]);
    expect(out.map((v) => [v.nativeId, v.title])).toEqual([['1', 'Bài chữ'], ['9', 'Dòng đầu'], ['8', 'Tên video']]);
    expect(scrapedToVideos([post({ platform: 'facebook', isVideo: false })], true)).toHaveLength(1);
  });
});

describe('chấm điểm bằng tương tác (LinkedIn)', () => {
  it('scoreMetric / isOutlier', () => {
    expect(scoreMetric('linkedin', { views: 5, likes: 10, comments: 2, shares: null })).toBe(16);
    expect(scoreMetric('youtube', { views: 5, likes: 10 })).toBe(5);
    expect(isOutlier(4, 40, 'linkedin')).toBe(true);
    expect(isOutlier(4, 40, 'youtube')).toBe(false);
  });
  const NOW = Date.parse('2026-12-01T00:00:00Z');
  it('quét kênh LinkedIn: views NULL, ratio theo tương tác, nổi bật; lọc nhiều nền tảng', async () => {
    const db = openDb(':memory:');
    const vids = [1, 2, 3, 4, 5, 6].map((i) => ({ nativeId: `n${i}`, url: `https://x/${i}`, title: `t${i}`, thumbnail: null, postedAt: NOW - (5 * 24 + i) * 3_600_000, views: null, likes: i === 6 ? 400 : 20, comments: 0, shares: 0 }));
    const svc = new DreamService({ db, dataDir: '/tmp', log: () => {} }, { source: deps(async () => []), listVideos: async () => vids, now: () => NOW, pauseMs: 0 });
    const ch = await svc.addChannel('https://www.linkedin.com/company/acme/');
    expect(ch.scannable).toBe(true);
    await db.prepare("UPDATE dream_channels SET last_error='Chưa hỗ trợ quét ở bản này' WHERE id=?").run(ch.id);
    const run = await svc.scanAndWait();
    expect(run.channelsOk).toBe(1);
    const list = await svc.listVideos({ platform: 'facebook,linkedin' });
    expect(list).toHaveLength(6);
    expect(list.every((v) => v.views === null)).toBe(true);
    const top = list.find((v) => v.id === 'linkedin:n6')!;
    expect(top.ratio).toBe(20);
    expect(top.outlier).toBe(true);
    expect((await svc.listVideos({ outliersOnly: true })).map((v) => v.id)).toEqual(['linkedin:n6']);
    expect(await svc.listVideos({ platform: 'youtube' })).toHaveLength(0);
    expect(await svc.listVideos({ platform: 'linkedin' })).toHaveLength(6);
    expect(await db.prepare('SELECT last_error FROM dream_channels WHERE id=?').get(ch.id)).toEqual({ last_error: null });
  });

  it('quét xong đổi tên kênh từ handle sang tên thật, không ghi đè tên đã có', async () => {
    const db = openDb(':memory:');
    const vids = [{ nativeId: 'n1', url: 'https://x/1', title: 't', thumbnail: null, postedAt: NOW - 3 * 24 * 3_600_000, views: null, likes: 5, comments: 1, shares: 0, channelName: 'Vijeth Reddy' }];
    const svc = new DreamService({ db, dataDir: '/tmp', log: () => {} }, { source: deps(async () => []), listVideos: async () => vids, now: () => NOW, pauseMs: 0 });
    const ch = await svc.addChannel('https://www.linkedin.com/in/vijeth-reddy-933503b2/');
    expect(ch.name).toBe('in/vijeth-reddy-933503b2');
    await svc.scanAndWait();
    expect((await svc.getChannel(ch.id))!.name).toBe('Vijeth Reddy');
    await db.prepare("UPDATE dream_channels SET name='Tên tự đặt' WHERE id=?").run(ch.id);
    await svc.scanAndWait();
    expect((await svc.getChannel(ch.id))!.name).toBe('Tên tự đặt');
  });
  it('route nhận platform dạng danh sách', async () => {
    const app = new Hono();
    app.route('/api/dream', dreamRoutes({ db: openDb(':memory:'), dataDir: '/tmp', log: () => {} } as never));
    const res = await app.request('/api/dream/videos?platform=facebook,linkedin');
    expect(res.status).toBe(200);
  });
  it('searchVideos / filter nhận nhiều nền tảng', async () => {
    const db = openDb(':memory:');
    const svc = new DreamService({ db, dataDir: '/tmp', log: () => {} }, { source: deps(async () => []), listVideos: async () => [], now: () => NOW, pauseMs: 0 });
    for (const [pl, id] of [['youtube', 'a'], ['facebook', 'b'], ['linkedin', 'c']] as const) {
      await db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url) VALUES (?,?,?,?,'u')").run(`${pl}:${id}`, pl, id, id);
      await db.prepare('INSERT INTO dream_videos (id, channel_id, title, url, captured_at, platform) VALUES (?,?,?,?,?,?)').run(`${pl}:v`, `${pl}:${id}`, 't', `https://x/${pl}`, NOW, pl);
    }
    expect((await svc.searchVideos({ platform: 'youtube,linkedin' })).map((v) => v.platform).sort()).toEqual(['linkedin', 'youtube']);
    expect(await svc.searchVideos({ platform: 'facebook' })).toHaveLength(1);
    expect(dreamVideoFilterSchema.safeParse({ platform: 'youtube,facebook' }).success).toBe(true);
    expect(dreamVideoFilterSchema.safeParse({ platform: 'youtube,nope' }).success).toBe(false);
  });
});
