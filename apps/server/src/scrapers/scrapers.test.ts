import { describe, expect, it } from 'vitest';
import { detectPlatform, parsePostLink } from './detect.js';
import { downloadArgs } from './download.js';
import { scrapeVideo } from './video.js';
import { scrapeTiktokWith, tiktokHandle } from './tiktok.js';
import { scrapeYoutubeWith } from './youtube.js';
import { parseLinkedinPostHtml, linkedinPostId } from './linkedin.js';
import { ScraperError } from './types.js';
import type { YtdlpDeps } from './ytdlp.js';

const RSS = `<feed><title>Kênh A</title><entry><yt:videoId>vid00000001</yt:videoId><title>T1</title><link href="https://www.youtube.com/watch?v=vid00000001"/><published>2026-11-01T00:00:00Z</published><media:statistics views="500"/></entry></feed>`;
const UC = 'UCBJycsmduvYEL83R_U4JriQ';
const deps = (exec: YtdlpDeps['exec'] = async () => '{}', ytdlp: string | null = '/bin/yt-dlp'): YtdlpDeps => ({ fetch: (async () => new Response(RSS)) as typeof fetch, ytdlp: () => ytdlp, exec });

describe('detect', () => {
  it('nền tảng và link bài lẻ', () => {
    expect(detectPlatform('https://youtu.be/abc')).toBe('youtube');
    expect(detectPlatform('https://www.facebook.com/reel/1689409286147436')).toBe('facebook');
    expect(detectPlatform('https://example.com')).toBeNull();
    expect(parsePostLink('https://www.facebook.com/reel/1689409286147436')).toMatchObject({ platform: 'facebook', nativeId: '1689409286147436' });
    expect(parsePostLink('https://www.facebook.com/watch/?v=123456789')).toMatchObject({ platform: 'facebook', nativeId: '123456789' });
    expect(parsePostLink('https://www.facebook.com/somepage/videos/123456789/')).toMatchObject({ nativeId: '123456789', user: 'somepage' });
    expect(parsePostLink('https://www.instagram.com/reel/Cabc123xyz/?igsh=1')).toMatchObject({ platform: 'instagram', nativeId: 'Cabc123xyz' });
    expect(parsePostLink('https://www.instagram.com/p/Cabc123xyz/')).toMatchObject({ url: 'https://www.instagram.com/p/Cabc123xyz/' });
    expect(parsePostLink('https://www.linkedin.com/posts/hubspot_hear-activity-7533545807417950208-Bvfp')).toMatchObject({ platform: 'linkedin', nativeId: '7533545807417950208', user: 'hubspot' });
    expect(parsePostLink('https://www.linkedin.com/feed/update/urn:li:activity:7533545807417950208/')).toMatchObject({ nativeId: '7533545807417950208' });
    expect(parsePostLink('https://www.facebook.com/garyvee')).toBeNull();
    expect(parsePostLink('https://www.instagram.com/nasa/')).toBeNull();
  });
});

describe('youtube / tiktok', () => {
  it('YouTube: RSS, gộp yt-dlp khi resultsLimit > 15', async () => {
    const calls: string[][] = [];
    const exec: YtdlpDeps['exec'] = async (_b, args) => {
      calls.push(args);
      if (args.at(-1)!.endsWith('/shorts')) return JSON.stringify({ entries: [{ id: 'sho00000001', webpage_url: 'https://www.youtube.com/watch?v=sho00000001', view_count: 70, timestamp: 1_790_000_000, duration: 30 }] });
      return JSON.stringify({ entries: [{ id: 'vid00000001', url: 'https://www.youtube.com/watch?v=vid00000001', view_count: 900 }, { id: 'vid00000002', url: 'https://www.youtube.com/watch?v=vid00000002', view_count: 10, duration: 61, timestamp: 1_780_000_000 }] });
    };
    const small = await scrapeYoutubeWith(deps(exec), { url: `https://www.youtube.com/channel/${UC}`, resultsLimit: 15 });
    expect(calls).toHaveLength(0);
    expect(small[0]).toMatchObject({ platform: 'youtube', postId: 'vid00000001', title: 'T1', viewsCount: 500, isVideo: true, pageName: 'Kênh A', channelId: UC });
    const big = await scrapeYoutubeWith(deps(exec), { url: `https://www.youtube.com/channel/${UC}`, resultsLimit: 30 });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('youtubetab:approximate_date');
    expect(calls[1]).toContain('--skip-download');
    expect(big.map((p) => p.postId).sort()).toEqual(['sho00000001', 'vid00000001', 'vid00000002']);
    expect(big.find((p) => p.postId === 'sho00000001')).toMatchObject({ url: 'https://www.youtube.com/shorts/sho00000001', timestamp: 1_790_000_000_000 });
    expect(big.find((p) => p.postId === 'vid00000002')!.timestamp).toBe(1_780_000_000_000);
    // RSS giữ ngày giờ chính xác của nó
    expect(big.find((p) => p.postId === 'vid00000001')!.timestamp).toBe(Date.parse('2026-11-01T00:00:00Z'));
    expect(big.find((p) => p.postId === 'vid00000001')!.viewsCount).toBe(900);
    expect(big.find((p) => p.postId === 'vid00000002')!.durationS).toBe(61);

    // Toàn bộ RSS cũ hơn newerThan: bỏ qua yt-dlp (không mất thời gian quét sâu kênh đã ngừng đăng)
    calls.length = 0;
    const stale = await scrapeYoutubeWith(deps(exec), { url: `https://www.youtube.com/channel/${UC}`, resultsLimit: 60, newerThan: Date.parse('2026-12-01T00:00:00Z') });
    expect(calls).toHaveLength(0);
    expect(stale).toEqual([]);
  });
  it('TikTok: cần yt-dlp, đọc @tên', async () => {
    expect(tiktokHandle('https://www.tiktok.com/@garyvee')).toBe('@garyvee');
    await expect(scrapeTiktokWith(deps(async () => '{}', null), { url: 'https://www.tiktok.com/@garyvee' })).rejects.toMatchObject({ code: 'NOT_INSTALLED' });
    await expect(scrapeTiktokWith(deps(), { url: 'https://www.tiktok.com/video/1' })).rejects.toMatchObject({ code: 'BAD_URL' });
    const out = await scrapeTiktokWith(deps(async () => JSON.stringify({ entries: [{ id: '7300000000000000001', url: 'https://www.tiktok.com/@garyvee/video/7300000000000000001', view_count: 7, like_count: 3, timestamp: 1_700_000_000 }] })), { url: 'https://www.tiktok.com/@garyvee' });
    expect(out[0]).toMatchObject({ platform: 'tiktok', viewsCount: 7, likes: 3, author: '@garyvee' });
  });
});

describe('scrapeVideo', () => {
  it('yt-dlp -J cho video lẻ; lỗi rõ khi thiếu yt-dlp hoặc link lạ', async () => {
    const info = JSON.stringify({ id: 'abc12345678', webpage_url: 'https://www.youtube.com/watch?v=abc12345678', title: 'Tiêu đề', view_count: 42, channel_id: UC, channel: 'Kênh', channel_follower_count: 1000, duration: 30 });
    const p = await scrapeVideo('https://youtu.be/abc12345678', deps(async () => info));
    expect(p).toMatchObject({ platform: 'youtube', postId: 'abc12345678', title: 'Tiêu đề', viewsCount: 42, channelId: UC, pageFollowers: 1000, durationS: 30 });
    await expect(scrapeVideo('https://youtu.be/abc12345678', deps(async () => info, null))).rejects.toMatchObject({ code: 'NOT_INSTALLED' });
    await expect(scrapeVideo('https://example.com/x')).rejects.toBeInstanceOf(ScraperError);
  });
});

describe('download / linkedin post', () => {
  it('đối số tải', () => {
    expect(downloadArgs('/t', { maxHeight: 360, subs: false })).toContain('bv*[height<=360]+ba/b[height<=360]/worst');
    expect(downloadArgs('/t', {})).toContain('--write-subs');
    expect(downloadArgs('/t', { subs: false })).not.toContain('--write-subs');
  });
  it('trang bài LinkedIn (ld+json)', () => {
    const html = `<meta property="og:url" content="https://www.linkedin.com/posts/vijeth-reddy-933503b2_x-activity-7533779076268982272-44iS"><script type="application/ld+json">{"@type":"SocialMediaPosting","datePublished":"2026-12-02T06:28:22.628Z","articleBody":"Nội dung\\n\\nhai","commentCount":1,"author":{"name":"Vijeth Reddy","url":"https://in.linkedin.com/in/vijeth-reddy-933503b2?trk=x"}}</script><a data-num-reactions="6" data-num-comments="1">`;
    const p = parseLinkedinPostHtml(html, 'https://www.linkedin.com/posts/vijeth-reddy-933503b2_x-activity-7533779076268982272-44iS')!;
    expect(p).toMatchObject({ postId: '7533779076268982272', text: 'Nội dung\n\nhai', likes: 6, comments: 1, pageName: 'Vijeth Reddy', isVideo: false, timestamp: Date.parse('2026-12-02T06:28:22.628Z') });
    expect(linkedinPostId('https://www.linkedin.com/feed/update/urn:li:activity:7533779076268982272/')).toBe('7533779076268982272');
  });
});
