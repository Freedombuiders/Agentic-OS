import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { parseChannelInput, youtubeIdFromPage } from './links.js';
import { parseSubscriberText, parseYoutubeFeed, parseYoutubeSubscribers } from '../scrapers/youtube.js';
import { parseYtdlpListing, tiktokIdTime } from '../scrapers/ytdlp.js';
import type { VideoIn } from './sources.js';
import { csvCell, videosToCsv } from './core-csv.js';
import { parseVideoUrl } from './links.js';
import { ageBucket, channelMedians, isOutlier, median, scoreChannel, type TrackedVideo } from './outliers.js';
import { DreamError, DreamService } from './service.js';

const UC = 'UCBJycsmduvYEL83R_U4JriQ';

describe('parseChannelInput', () => {
  it('YouTube: mã, /channel, @handle, /c', () => {
    expect(parseChannelInput(UC)?.youtubeId).toBe(UC);
    expect(parseChannelInput(`https://www.youtube.com/channel/${UC}`)?.youtubeId).toBe(UC);
    expect(parseChannelInput('https://youtube.com/@mkbhd')?.pageUrl).toBe('https://www.youtube.com/@mkbhd');
    expect(parseChannelInput('@mkbhd')?.platform).toBe('youtube');
    expect(parseChannelInput('youtube.com/c/Foo')?.pageUrl).toBe('https://www.youtube.com/c/Foo');
  });
  it('TikTok, nền tảng khác, link video bị từ chối', () => {
    expect(parseChannelInput('https://www.tiktok.com/@nasa?lang=vi')).toMatchObject({ platform: 'tiktok', handle: '@nasa' });
    expect(parseChannelInput('@nasa', 'tiktok')?.platform).toBe('tiktok');
    expect(parseChannelInput('https://instagram.com/nasa/')?.platform).toBe('instagram');
    expect(parseChannelInput('https://facebook.com/nasa')?.platform).toBe('facebook');
    expect(parseChannelInput('https://www.douyin.com/user/MS4wLjABAAAA')?.platform).toBe('douyin');
    expect(parseChannelInput('https://www.youtube.com/watch?v=abc')).toBeNull();
    expect(parseChannelInput('xin chào')).toBeNull();
  });
  it('mã kênh trong trang', () => {
    expect(youtubeIdFromPage(`x "externalId":"${UC}" y`)).toBe(UC);
  });
});

const RSS = `<feed xmlns:yt="y" xmlns:media="m"><title>Kênh &amp; Thử</title>
<entry><yt:videoId>aaa111</yt:videoId><title>Video &quot;một&quot;</title><link rel="alternate" href="https://www.youtube.com/watch?v=aaa111"/>
<published>2026-11-20T10:00:00+00:00</published><media:group><media:thumbnail url="https://i.ytimg.com/vi/aaa111/hq.jpg" width="480"/>
<media:community><media:starRating count="120" average="5"/><media:statistics views="4567"/></media:community></media:group></entry>
<entry><yt:videoId>bbb222</yt:videoId><title>Hai</title><published>2026-11-21T10:00:00+00:00</published></entry></feed>`;

describe('parse nguồn', () => {
  it('RSS YouTube', () => {
    const f = parseYoutubeFeed(RSS);
    expect(f.channelTitle).toBe('Kênh & Thử');
    expect(f.videos).toHaveLength(2);
    expect(f.videos[0]!).toMatchObject({ nativeId: 'aaa111', title: 'Video "một"', views: 4567, likes: 120, thumbnail: 'https://i.ytimg.com/vi/aaa111/hq.jpg' });
    expect(f.videos[1]!.views).toBeNull();
  });
  it('JSON yt-dlp: sắp mới nhất trước, ngày thiếu suy từ mã video TikTok', () => {
    const id = String((BigInt(1_760_000_000) << 32n) + 5n);
    const list = parseYtdlpListing({ entries: [
      { id: '7000000000000000001', url: 'https://www.tiktok.com/@a/video/1', title: 'cũ', timestamp: 1_700_000_000, view_count: 10, like_count: 1, comment_count: 2 },
      { id, webpage_url: 'https://www.tiktok.com/@a/video/2', description: 'mới', view_count: 99, thumbnails: [{ url: 'https://t/1.jpg' }, { url: 'https://t/2.jpg' }] },
      { id: 'x', url: 'http://khong-https' },
    ] }, 30, 'tiktok');
    expect(list.map((v) => v.title)).toEqual(['mới', 'cũ']);
    expect(list[0]!.postedAt).toBe(1_760_000_000_000);
    expect(list[0]!.thumbnail).toBe('https://t/2.jpg');
    expect(tiktokIdTime('123')).toBeNull();
  });
});

describe('trung vị và vượt trội', () => {
  const mk = (i: number, views: number, ageH: number): TrackedVideo => ({ id: `v${i}`, channelId: 'c', postedAt: 1000 - i, views, ageH, readings: [{ bucket: ageBucket(ageH)!, views }], picked: false, fresh: true });
  it('median, nhóm tuổi', () => {
    expect(median([1, 5, 3])).toBe(3);
    expect(ageBucket(10)).toBeNull();
    expect(ageBucket(100)).toBe('4-10d');
  });
  it('chấm điểm: cần ≥5 video, hệ số = lượt xem / trung vị', () => {
    const vids = [mk(1, 1000, 100), mk(2, 1000, 100), mk(3, 1000, 100), mk(4, 1000, 100), mk(5, 5000, 100)];
    const s = scoreChannel(vids, channelMedians(vids));
    expect(s.find((x) => x.videoId === 'v5')?.ratio).toBe(5);
    expect(scoreChannel(vids.slice(0, 4), channelMedians(vids.slice(0, 4)))).toEqual([]);
  });
  it('ngưỡng nổi bật: ≥3 lần và ≥1.000 lượt', () => {
    expect(isOutlier(3.2, 5000)).toBe(true);
    expect(isOutlier(5, 900)).toBe(false);
    expect(isOutlier(2.9, 9000)).toBe(false);
  });
});

describe('quét với nguồn giả', () => {
  const NOW = Date.parse('2026-12-01T00:00:00Z');
  const mkSvc = (listVideos: (ch: { id: string }) => Promise<VideoIn[]>) => {
    const db = openDb(':memory:');
    const svc = new DreamService({ db, dataDir: '/tmp', log: () => {} }, {
      source: { fetch: (async () => new Response(RSS)) as typeof fetch, ytdlp: () => null, exec: async () => '', scrape: async () => [] },
      listVideos, now: () => NOW, pauseMs: 0,
    });
    return { db, svc };
  };
  const vid = (i: number, views: number): VideoIn => ({ nativeId: `n${i}`, url: `https://x/${i}`, title: `t${i}`, thumbnail: null, postedAt: NOW - (5 * 24 + i) * 3_600_000, views, likes: null, comments: null });

  it('thêm kênh, quét, tìm video vượt trội; một kênh lỗi không dừng lượt quét', async () => {
    const { svc } = mkSvc(async (ch) => {
      if (ch.id === 'tiktok:@hong') throw new Error('hỏng');
      return [vid(1, 2000), vid(2, 2000), vid(3, 2000), vid(4, 2000), vid(5, 2000), vid(6, 20000)];
    });
    await svc.addChannel(`https://youtube.com/channel/${UC}`);
    await svc.addChannel('https://tiktok.com/@hong');
    const ig = await svc.addChannel('https://www.douyin.com/user/abc');
    expect(ig.lastError).toContain('Chưa hỗ trợ');
    expect(ig.scannable).toBe(false);
    await expect(svc.addChannel('https://www.douyin.com/user/abc')).rejects.toBeInstanceOf(DreamError);

    const run = await svc.scanAndWait();
    expect(run).toMatchObject({ status: 'partial', channelsTotal: 2, channelsDone: 2, channelsOk: 1, videosSeen: 6 });
    expect(run.errors[0]!).toMatchObject({ channelId: 'tiktok:@hong', error: 'hỏng' });

    const out = await svc.listVideos({ outliersOnly: true });
    expect(out).toHaveLength(1);
    expect(out[0]!).toMatchObject({ views: 20000, median: 2000, ratio: 10, outlier: true });
    const ch = (await svc.listChannels()).find((c) => c.id === `youtube:${UC}`)!;
    expect(ch).toMatchObject({ videoCount: 6, medianViews: 2000, lastError: null });
    expect((await svc.listChannels()).find((c) => c.id === 'tiktok:@hong')!.lastError).toBe('hỏng');
  });

  it('không chạy 2 lượt cùng lúc', async () => {
    const { svc } = mkSvc(async () => { await new Promise((r) => setTimeout(r, 30)); return []; });
    await svc.addChannel('https://tiktok.com/@a');
    const a = await svc.startScan('manual');
    const b = await svc.startScan('manual');
    expect(b).toEqual({ runId: a.runId, alreadyRunning: true });
    await svc.scanAndWait();
    expect((await svc.latestRun())?.status).toBe('ok');
  });

  it('lịch: tắt thì không quét; bật, tới giờ thì quét một lần mỗi ngày', async () => {
    const { svc } = mkSvc(async () => []);
    await svc.addChannel('https://tiktok.com/@a');
    expect(svc.getSchedule()).toEqual({ enabled: false, time: '06:30' });
    expect(await svc.tick(new Date(2026, 11, 1, 7, 0))).toBe(false);
    svc.setSchedule({ enabled: true, time: '06:30' });
    expect(await svc.tick(new Date(2026, 11, 1, 6, 0))).toBe(false);
    expect(await svc.tick(new Date(2026, 11, 1, 6, 31))).toBe(true);
    expect(await svc.tick(new Date(2026, 11, 1, 6, 32))).toBe(false);
    await svc.scanAndWait();
  });

  it('giới hạn 100 kênh', async () => {
    const { svc, db } = mkSvc(async () => []);
    for (let i = 0; i < 100; i++) await db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url) VALUES (?, 'tiktok', ?, ?, 'u')").run(`tiktok:@c${i}`, `@c${i}`, `@c${i}`);
    await expect(svc.addChannel('https://tiktok.com/@moi')).rejects.toMatchObject({ status: 409 });
  });

  it('YouTube: Shorts và video dài tính mức nền riêng', async () => {
    const DAY = 86_400_000;
    const long = [1, 2, 3, 4, 5].map((i) => ({ nativeId: `l${i}`, url: `https://www.youtube.com/watch?v=l${i}`, title: `Dài ${i}`, thumbnail: null, postedAt: NOW - 5 * DAY, views: 1000, likes: 10, comments: 1 }));
    const shorts = [1, 2, 3, 4, 5].map((i) => ({ nativeId: `s${i}`, url: `https://www.youtube.com/shorts/s${i}`, title: `Ngắn ${i}`, thumbnail: null, postedAt: NOW - 5 * DAY, views: 50_000, likes: 10, comments: 1 }));
    const { svc } = mkSvc(async () => [...long, ...shorts,
      { nativeId: 'sx', url: 'https://www.youtube.com/shorts/sx', title: 'Short bình thường', thumbnail: null, postedAt: NOW - 5 * DAY, views: 60_000, likes: 10, comments: 1 },
      { nativeId: 'lx', url: 'https://www.youtube.com/watch?v=lx', title: 'Dài vượt nền', thumbnail: null, postedAt: NOW - 5 * DAY, views: 5000, likes: 10, comments: 1 },
    ]);
    await svc.addChannel(`https://youtube.com/channel/${UC}`);
    await svc.scanAndWait();
    const byId = new Map((await svc.listVideos({})).map((v) => [v.id, v]));
    // gộp chung thì short 60.000 lượt là ×60 so với video dài; tách riêng thì chỉ ×1,2
    expect(byId.get('youtube:sx')!.ratio).toBe(1.2);
    expect(byId.get('youtube:lx')!.ratio).toBe(5);
  });

  it('bộ lọc video: từ khoá tiếng Việt, định dạng dọc/ngang, mức nổi bật, lượt xem, thời gian đăng, sắp xếp', async () => {
    const DAY = 86_400_000;
    const { svc } = mkSvc(async (ch) => {
      if (ch.id.startsWith('tiktok:')) {
        return [
          { nativeId: 'tk1', url: 'https://www.tiktok.com/@tt/video/1', title: 'Bí quyết đầu tư nhỏ', thumbnail: null, postedAt: NOW - 3 * DAY, views: 500, likes: 80, comments: 5 },
          { nativeId: 'tk2', url: 'https://www.tiktok.com/@tt/video/2', title: 'Mẹo bán hàng', thumbnail: null, postedAt: NOW - 3 * DAY, views: 100, likes: 10, comments: 1 },
          { nativeId: 'tk3', url: 'https://www.tiktok.com/@tt/video/3', title: 't3', thumbnail: null, postedAt: NOW - 3 * DAY, views: 100, likes: 1, comments: 0 },
          { nativeId: 'tk4', url: 'https://www.tiktok.com/@tt/video/4', title: 't4', thumbnail: null, postedAt: NOW - 3 * DAY, views: 100, likes: 1, comments: 0 },
          { nativeId: 'tk5', url: 'https://www.tiktok.com/@tt/video/5', title: 't5', thumbnail: null, postedAt: NOW - 3 * DAY, views: 100, likes: 1, comments: 0 },
        ];
      }
      return [
        { nativeId: 'yt1', url: 'https://www.youtube.com/watch?v=yt1', title: 'Học AI thực chiến', thumbnail: null, postedAt: NOW - 5 * DAY, views: 25_000, likes: 300, comments: 20 },
        { nativeId: 'yt2', url: 'https://www.youtube.com/shorts/yt2short', title: 'Short tăng trưởng nhanh', thumbnail: null, postedAt: NOW - 9 * DAY, views: 12_000, likes: 900, comments: 10 },
        { nativeId: 'yt3', url: 'https://www.youtube.com/watch?v=yt3', title: 'Video nền 1', thumbnail: null, postedAt: NOW - 5 * DAY, views: 2000, likes: 20, comments: 2 },
        { nativeId: 'yt4', url: 'https://www.youtube.com/watch?v=yt4', title: 'Video nền 2', thumbnail: null, postedAt: NOW - 6 * DAY, views: 2000, likes: 20, comments: 2 },
        { nativeId: 'yt5', url: 'https://www.youtube.com/watch?v=yt5', title: 'Video nền 3', thumbnail: null, postedAt: NOW - 7 * DAY, views: 2000, likes: 20, comments: 2 },
        { nativeId: 'yt6', url: 'https://www.youtube.com/watch?v=yt6', title: 'Video nền 4', thumbnail: null, postedAt: NOW - 8 * DAY, views: 2000, likes: 20, comments: 2 },
        // Shorts nền: Shorts so với trung vị của Shorts, không so với video dài
        ...[1, 2, 3, 4].map((i) => ({ nativeId: `ys${i}`, url: `https://www.youtube.com/shorts/ys${i}`, title: `Short nền ${i}`, thumbnail: null, postedAt: NOW - 9 * DAY, views: 2000, likes: 20, comments: 2 })),
      ];
    });
    await svc.addChannel(`https://youtube.com/channel/${UC}`);
    await svc.addChannel('https://tiktok.com/@tt');
    await svc.scanAndWait();

    // Mặc định nổi bật (≥×3 & ≥1.000 lượt): yt1 (×12.5) và yt2 (×6), loại tk1 vì 500 < 1.000 lượt
    expect((await svc.listVideos({ minRatio: 3, minViews: 1000 })).map((v) => v.id)).toEqual(['youtube:yt1', 'youtube:yt2']);
    // Hạ lượt xem tối thiểu xuống 0: thấy cả tk1 (×5 trên kênh nhỏ)
    expect((await svc.listVideos({ minRatio: 3, minViews: 0 })).map((v) => v.id)).toContain('tiktok:tk1');
    // Từ ×10
    expect((await svc.listVideos({ minRatio: 10, minViews: 1000 })).map((v) => v.id)).toEqual(['youtube:yt1']);
    // Định dạng dọc (TikTok + YouTube Shorts) vs ngang
    expect((await svc.listVideos({ format: 'vertical', minRatio: 3, minViews: 0 })).map((v) => v.id)).toEqual(['youtube:yt2', 'tiktok:tk1']);
    expect((await svc.listVideos({ format: 'horizontal', minRatio: 3, minViews: 1000 })).map((v) => v.id)).toEqual(['youtube:yt1']);
    // Đăng trong 7 ngày qua (loại yt2 đăng 20 ngày trước)
    expect((await svc.listVideos({ minRatio: 3, minViews: 1000, days: 7 })).map((v) => v.id)).toEqual(['youtube:yt1']);
    // Tìm không dấu tiếng Việt ("dau tu" khớp "Bí quyết đầu tư nhỏ") và tìm theo tên kênh
    expect((await svc.listVideos({ q: 'dau tu' })).map((v) => v.id)).toEqual(['tiktok:tk1']);
    expect(await svc.listVideos({ q: 'Kenh Thu', minRatio: 3, minViews: 1000 })).toHaveLength(2);
    // Sắp xếp theo lượt thích, lượt xem, mới đăng
    expect((await svc.listVideos({ minRatio: 3, minViews: 1000, sort: 'likes' })).map((v) => v.id)).toEqual(['youtube:yt2', 'youtube:yt1']);
    expect((await svc.listVideos({ minRatio: 3, minViews: 0, sort: 'newest' }))[0]?.id).toBe('tiktok:tk1');
  });
});

describe('Dream mở rộng: kênh, lọc, CSV, video dán tay', () => {
  const NOW = Date.parse('2026-12-01T00:00:00Z');
  const DAY = 86_400_000;
  type Exec = (bin: string, args: string[], t: number) => Promise<string>;
  const mk = (listVideos: (ch: { id: string }) => Promise<VideoIn[]> = async () => [], exec: Exec = async () => '{}') => {
    const db = openDb(':memory:');
    const svc = new DreamService({ db, dataDir: '/tmp', log: () => {} }, {
      source: { fetch: (async () => new Response(RSS)) as typeof fetch, ytdlp: () => '/bin/yt-dlp', exec, scrape: async () => [] },
      listVideos, now: () => NOW, pauseMs: 0,
    });
    return { db, svc };
  };
  const addCh = async (db: Awaited<ReturnType<typeof openDb>>, id: string, grp: string | null = null) =>
    await db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url, grp, followers) VALUES (?, ?, ?, ?, 'u', ?, 1000)").run(id, id.split(':')[0], id.split(':')[1], `Kênh ${id}`, grp);
  const addVid = async (db: Awaited<ReturnType<typeof openDb>>, id: string, ch: string, o: Record<string, unknown> = {}) => {
    const r = { views: 1000, likes: 0, comments: 0, shares: null, ratio: null, posted: NOW - DAY, title: id, desc: null, ...o };
    await db.prepare('INSERT INTO dream_videos (id, channel_id, title, url, posted_at, views, likes, comments, shares, ratio, description, captured_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(id, ch, r.title, `https://x/${id}`, r.posted, r.views, r.likes, r.comments, r.shares, r.ratio, r.desc, NOW);
  };

  it('parse số người đăng ký', () => {
    expect(parseSubscriberText('1.2M subscribers')).toBe(1_200_000);
    expect(parseSubscriberText('1,2 Tr người đăng ký')).toBe(1_200_000);
    expect(parseSubscriberText('345K subscribers')).toBe(345_000);
    expect(parseSubscriberText('12.345 subscribers')).toBe(12_345);
    expect(parseSubscriberText('89 người đăng ký')).toBe(89);
    expect(parseSubscriberText('không có')).toBeNull();
    expect(parseSubscriberText('175 thousand subscribers')).toBe(175_000);
    expect(parseSubscriberText('1.79 million subscribers')).toBe(1_790_000);
    // Trang thật: kênh gợi ý đứng trước (175K) — phải lấy dòng đầu trang của chính kênh (4.69M).
    // Trang thật: kênh nổi bật đứng trước, cùng dạng dòng — phải khớp @tên của chính kênh.
    const page = '"vanityChannelUrl":"http://www.youtube.com/@danmartell" "subscriberCountText":{"simpleText":"175K subscribers"}'
      + ' "subtitle":{"content":"\u200e\u2068@MartellOnBusiness\u2069 • \u206818.1K subscribers\u2069"}'
      + ' "content":"\u200e\u2068@danmartell\u2069 • \u20683.19M subscribers\u2069"';
    expect(parseYoutubeSubscribers(page)).toBe(3_190_000);
    expect(parseYoutubeSubscribers('"vanityChannelUrl":"http://www.youtube.com/@kenh" "content":"@kenh • 2,5 Tr người đăng ký"')).toBe(2_500_000);
    expect(parseYoutubeSubscribers('"vanityChannelUrl":"http://www.youtube.com/@jl" "metadataParts":[{"text":{"content":"@jl"}}]},{"metadataParts":[{"text":{"content":"220K subscribers"}}')).toBe(220_000);
    // Không có @tên: đọc trong khối đầu trang.
    expect(parseYoutubeSubscribers('"pageHeaderViewModel":{"accessibilityLabel":"220 thousand subscribers, 112 videos"}')).toBe(220_000);
    // Chỉ có số của kênh gợi ý: không đoán.
    expect(parseYoutubeSubscribers('"subscriberCountText":{"simpleText":"175K subscribers"}')).toBeNull();
    expect(parseYoutubeSubscribers('<html>nothing</html>')).toBeNull();
  });

  it('lưu số người đăng ký YouTube khi thêm kênh', async () => {
    const { svc } = mk();
    const page = `"externalId":"${UC}" "vanityChannelUrl":"http://www.youtube.com/@abc" "subtitle":{"content":"@abc • 1.5M subscribers"}`;
    (svc.deps.source as { fetch: typeof fetch }).fetch = (async () => new Response(page)) as typeof fetch;
    expect((await svc.addChannel('https://youtube.com/@abc')).followers).toBe(1_500_000);
  });

  it('thêm hàng loạt: link lỗi/trùng không dừng, gán nhóm', async () => {
    const { svc } = mk();
    const r = await svc.bulkAddChannels('https://tiktok.com/@a, xin chao\nhttps://tiktok.com/@b https://tiktok.com/@a', { group: 'Marketing' });
    expect(r.added.map((x) => x.channelId)).toEqual(['tiktok:@a', 'tiktok:@b']);
    expect(r.failed.map((x) => x.input)).toEqual(['xin', 'chao']);
    expect((await svc.listChannels()).every((c) => c.group === 'Marketing')).toBe(true);
    const again = await svc.bulkAddChannels('https://tiktok.com/@a');
    expect(again.failed).toHaveLength(1);
    expect(await svc.groups()).toEqual(['Marketing']);
    expect(await svc.patchChannel('tiktok:@a', { group: null, enabled: false })).toMatchObject({ group: null, enabled: false });
    await expect((async () => await svc.patchChannel('nope', {}))()).rejects.toThrow(DreamError);
  });

  it('kênh ẩn không hiện, không tính giới hạn, không quét', async () => {
    const { svc, db } = mk();
    expect(await svc.listChannels()).toEqual([]);
    for (let i = 0; i < 100; i++) await addCh(db, `tiktok:@c${i}`);
    expect(await svc.listChannels()).toHaveLength(100);
    await expect(svc.addChannel('https://tiktok.com/@moi')).rejects.toMatchObject({ status: 409 });
    await svc.startScan('manual');
    expect((await svc.latestRun())?.channelsTotal).toBe(100);
    await svc.scanAndWait();
  });

  it('search: khoảng tương tác, analyzed, nhóm, sắp xếp, tìm trong mô tả', async () => {
    const { svc, db } = mk();
    await addCh(db, 'tiktok:@a', 'G1');
    await addCh(db, 'tiktok:@b');
    await addVid(db, 'tiktok:1', 'tiktok:@a', { views: 1000, likes: 100, ratio: 5 }); // 10%
    await addVid(db, 'tiktok:2', 'tiktok:@a', { views: 1000, likes: 10, comments: 5, shares: 5, ratio: 2 }); // 2%
    await addVid(db, 'tiktok:3', 'tiktok:@b', { views: 0, likes: 5 }); // null
    await addVid(db, 'tiktok:4', 'tiktok:@b', { views: 2000, likes: 20, desc: 'mô tả đặc biệt' }); // 1%
    await db.prepare("INSERT INTO dream_analyses (video_id, status, queued_at) VALUES ('tiktok:1','done',1), ('tiktok:2','queued',1)").run();
    const ids = async (f: Parameters<typeof svc.searchVideos>[0]) => (await svc.searchVideos(f)).map((v) => v.id);
    expect(await ids({ minEngagement: 2 })).toEqual(['tiktok:1', 'tiktok:2']);
    expect((await ids({ minEngagement: 1, maxEngagement: 2 })).sort()).toEqual(['tiktok:2', 'tiktok:4']);
    expect(await ids({ analyzed: 'analyzed' })).toEqual(['tiktok:1']);
    expect((await ids({ analyzed: 'unanalyzed' })).sort()).toEqual(['tiktok:2', 'tiktok:3', 'tiktok:4']);
    expect(await ids({ group: 'G1', sort: 'engagement' })).toEqual(['tiktok:1', 'tiktok:2']);
    expect(await ids({ sort: 'engagement' })).toEqual(['tiktok:1', 'tiktok:2', 'tiktok:4', 'tiktok:3']);
    expect(await ids({ q: 'dac biet' })).toEqual(['tiktok:4']);
    expect(await ids({ channels: ['tiktok:@b'], maxViews: 500 })).toEqual(['tiktok:3']);
    expect(await svc.getVideo('tiktok:1')).toMatchObject({ engagement: 10, analysisStatus: 'done', channelHandle: '@a', followers: 1000, manual: false, platform: 'tiktok' });
    expect((await svc.getVideo('tiktok:3'))!.engagement).toBeNull();
    expect(await svc.getVideo('khong')).toBeNull();
  });

  it('search & list: lọc theo khoảng ngày đăng postedFrom / postedTo', async () => {
    const { svc, db } = mk();
    await addCh(db, 'tiktok:@a');
    const localMs = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0, 0).getTime();
    await addVid(db, 'tiktok:d1', 'tiktok:@a', { posted: localMs(2026, 4, 1) });
    await addVid(db, 'tiktok:d2', 'tiktok:@a', { posted: localMs(2026, 4, 5) });
    await addVid(db, 'tiktok:d3', 'tiktok:@a', { posted: localMs(2026, 4, 10) });
    await addVid(db, 'tiktok:d4', 'tiktok:@a', { posted: null });
    const ids = async (f: Parameters<typeof svc.searchVideos>[0]) => (await svc.searchVideos({ sort: 'newest', ...f })).map((v) => v.id);
    expect(await ids({ postedFrom: '2026-04-05' })).toEqual(['tiktok:d3', 'tiktok:d2']);
    expect(await ids({ postedTo: '2026-04-05' })).toEqual(['tiktok:d2', 'tiktok:d1']);
    expect(await ids({ postedFrom: '2026-04-02', postedTo: '2026-04-09' })).toEqual(['tiktok:d2']);
    // postedFrom/postedTo được ưu tiên hơn days nếu cả hai cùng xuất hiện.
    expect(await ids({ postedFrom: '2026-04-01', postedTo: '2026-04-01', days: 1 })).toEqual(['tiktok:d1']);
    expect((await svc.listVideos({ postedFrom: '2026-04-05', postedTo: '2026-04-10', sort: 'newest' })).map((v) => v.id)).toEqual(['tiktok:d3', 'tiktok:d2']);
  });

  it('CSV: escape dấu phẩy, ngoặc kép, xuống dòng; có BOM', async () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('nói "hay"')).toBe('"nói ""hay"""');
    expect(csvCell('x\ny')).toBe('"x\ny"');
    expect(csvCell(null)).toBe('');
    const { svc, db } = mk();
    await addCh(db, 'tiktok:@a');
    await addVid(db, 'tiktok:1', 'tiktok:@a', { title: 'Tít, "lạ"', views: 100, likes: 5 });
    const csv = videosToCsv(await svc.searchVideos({}));
    expect(csv.startsWith('﻿Kênh,Tiêu đề,Link')).toBe(true);
    expect(csv).toContain('"Tít, ""lạ"""');
    expect(csv).toContain(',5,0,,5,');
  });

  it('thêm video tay: vào kênh theo dõi hoặc _manual; trùng trả bản có sẵn', async () => {
    const info = (id: string, extra: Record<string, unknown>) => JSON.stringify({ id, webpage_url: `https://www.youtube.com/watch?v=${id}`, title: 'Tiêu đề', view_count: 500, like_count: 50, comment_count: 5, repost_count: 5, description: 'mô tả', duration: 33.4, timestamp: NOW / 1000 - 3600, ...extra });
    const calls: string[][] = [];
    const exec: Exec = async (_b, args) => {
      calls.push(args);
      const url = args[args.length - 1]!;
      if (url.includes('tiktok')) return JSON.stringify({ id: '7300000000000000001', webpage_url: url, title: 'tk', uploader: 'hong', view_count: 10 });
      return url.includes('inchannel1') ? info('inchannel1', { channel_id: UC }) : info('other00001', { channel_id: 'UCzzzzzzzzzzzzzzzzzzzzzz' });
    };
    const { svc, db } = mk(async () => [], exec);
    const seen: [string, boolean][] = [];
    svc.onVideoAdded = (id, a) => seen.push([id, a]);
    await addCh(db, `youtube:${UC}`);
    await addCh(db, 'tiktok:@hong');
    const a = await svc.addVideoByUrl('https://youtu.be/inchannel1');
    expect(a).toMatchObject({ id: 'youtube:inchannel1', channelId: `youtube:${UC}`, manual: false, shares: 5, engagement: 12 });
    const b = await svc.addVideoByUrl('https://www.youtube.com/shorts/other00001', false);
    expect(b).toMatchObject({ id: 'youtube:other00001', channelId: '_manual', manual: true, platform: 'youtube', ratio: null });
    const c = await svc.addVideoByUrl('https://www.tiktok.com/@hong/video/7300000000000000001');
    expect(c.channelId).toBe('tiktok:@hong');
    const again = await svc.addVideoByUrl('https://youtu.be/other00001');
    expect(again.id).toBe(b.id);
    expect(calls).toHaveLength(3);
    expect(calls[0]).toEqual(expect.arrayContaining(['--ignore-config', '--no-cookies', '-J', '--skip-download']));
    expect(seen).toEqual([['youtube:inchannel1', true], ['youtube:other00001', false], ['tiktok:7300000000000000001', true], ['youtube:other00001', true]]);
    expect((await svc.searchVideos({})).map((v) => v.id)).toContain('youtube:other00001');
    expect((await svc.listChannels()).map((x) => x.id)).not.toContain('_manual');
    await expect(svc.addVideoByUrl('https://example.com/x')).rejects.toBeInstanceOf(DreamError);
    expect(parseVideoUrl('https://www.youtube.com/watch?v=abcDEF12345')?.nativeId).toBe('abcDEF12345');
  });

  it('bộ lọc đã lưu và onScanDone', async () => {
    const { svc } = mk();
    const s = await svc.saveFilter('Nổi bật', { minRatio: 3 });
    expect(await svc.listFilters()).toEqual([expect.objectContaining({ id: s.id, name: 'Nổi bật', filter: { minRatio: 3 } })]);
    await svc.deleteFilter(s.id);
    await expect((async () => await svc.deleteFilter(s.id))()).rejects.toThrow(DreamError);
    const done: number[] = [];
    svc.onScanDone = (id) => { done.push(id); throw new Error('x'); };
    const run = await svc.scanAndWait();
    expect(done).toEqual([run.id]);
  });

  it('kênh quét thành công với 0 video không bị quét sâu lặp lại; kênh lỗi lần đầu vẫn quét sâu lại', async () => {
    const calls: [string, boolean][] = [];
    let failOnce = true;
    let returnFresh = false;
    const oldVid: VideoIn = { nativeId: 'old1', url: 'https://www.youtube.com/watch?v=old1', title: 'Cũ', thumbnail: null, postedAt: NOW - 200 * DAY, views: 500, likes: 10, comments: 0 };
    const freshVid: VideoIn = { nativeId: 'new1', url: 'https://www.youtube.com/watch?v=new1', title: 'Mới', thumbnail: null, postedAt: NOW - 2 * DAY, views: 1500, likes: 30, comments: 2, durationS: 45 };
    const db = openDb(':memory:');
    const svc = new DreamService({ db, dataDir: '/tmp', log: () => {} }, {
      source: { fetch: (async () => new Response(RSS)) as typeof fetch, ytdlp: () => '/bin/yt-dlp', exec: async () => '{}', scrape: async () => [] },
      listVideos: async (ch, first) => {
        calls.push([ch.id, first]);
        if (ch.id === 'tiktok:@flaky' && failOnce) { failOnce = false; throw new Error('mạng lỗi'); }
        return returnFresh ? [oldVid, freshVid] : [oldVid];
      },
      now: () => NOW, pauseMs: 0,
    });
    await svc.addChannel(`https://youtube.com/channel/${UC}`);
    await svc.addChannel('https://tiktok.com/@flaky');

    // Lượt 1: cả hai kênh đều mới → first = true; YouTube ra 0 video (bài cũ >90 ngày bị lọc), TikTok lỗi.
    await svc.scanAndWait();
    expect(calls).toEqual([[`youtube:${UC}`, true], ['tiktok:@flaky', true]]);
    expect((await svc.getChannel(`youtube:${UC}`))!.videoCount).toBe(0);
    expect((await svc.getChannel('tiktok:@flaky'))!.lastError).toBe('mạng lỗi');

    // Lượt 2: YouTube đã quét xong không lỗi → first = false (nhanh) và vẫn không nhập bài cũ >90 ngày;
    // TikTok lần trước lỗi + chưa có video → vẫn retry với first = true.
    calls.length = 0;
    await svc.scanAndWait();
    expect(calls).toEqual([[`youtube:${UC}`, false], ['tiktok:@flaky', true]]);
    expect((await svc.getChannel(`youtube:${UC}`))!.videoCount).toBe(0);

    // Lượt 3: kênh YouTube đăng video mới → lượt quét nhanh (first = false) vẫn bắt được ngay.
    calls.length = 0;
    returnFresh = true;
    await svc.scanAndWait();
    expect(calls).toEqual([[`youtube:${UC}`, false], ['tiktok:@flaky', false]]);
    expect((await svc.listVideos({ channel: `youtube:${UC}` })).map((v) => v.id)).toEqual(['youtube:new1']);
  });
});
