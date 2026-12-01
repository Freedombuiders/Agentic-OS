import { describe, expect, it } from 'vitest';
import { createYtdlpSource, mapYtdlpListing } from './ytdlp-source.js';

const listing = {
  id: 'MS4wLjABAAAA_secuid',
  title: 'ai5phut',
  entries: [
    { id: '7300000000000000001', url: 'https://www.tiktok.com/@ai5phut/video/7300000000000000001', title: 'Tập 1', timestamp: 1764400000, duration: 41, view_count: 120000, like_count: 9000, comment_count: 300, repost_count: 50, save_count: 700 },
    { id: '7300000000000000002', url: 'https://www.tiktok.com/@ai5phut/video/7300000000000000002', title: 'Tập 2', timestamp: 1764500000, view_count: '5000' },
    { id: 'x', url: 'javascript:alert(1)' },
    { url: 'https://www.tiktok.com/@ai5phut/video/9' },
  ],
};

describe('yt-dlp channel source', () => {
  it('maps the flat listing, newest first, numbers kept, bad links dropped', () => {
    const v = mapYtdlpListing(listing, 10);
    expect(v.map((x) => x.nativeId)).toEqual(['7300000000000000002', '7300000000000000001']);
    expect(v[1]).toEqual({
      nativeId: '7300000000000000001', url: 'https://www.tiktok.com/@ai5phut/video/7300000000000000001', title: 'Tập 1',
      postedAt: 1764400000 * 1000, durationS: 41, views: 120000, likes: 9000, comments: 300, shares: 50, saves: 700,
    });
    expect(v[0].views).toBe(5000);
    expect(mapYtdlpListing(listing, 1)).toHaveLength(1);
    expect(mapYtdlpListing({}, 5)).toEqual([]);
  });

  it('only takes TikTok when the owner chose it and yt-dlp is installed; free', async () => {
    let args: string[] = [];
    let chosen: string[] = ['tiktok'];
    let bin: string | null = '/opt/homebrew/bin/yt-dlp';
    const src = createYtdlpSource({
      bin: () => bin, platforms: () => chosen as never,
      exec: async (_b, a) => { args = a; return JSON.stringify(listing); },
    });
    expect(src.paid).toBe(false);
    expect(src.supports('tiktok')).toBe(true);
    expect(src.supports('instagram')).toBe(false);
    const r = await src.listRecent({ platform: 'tiktok', url: 'https://www.tiktok.com/@ai5phut', handle: 'ai5phut' }, 3);
    expect(r.charge).toBeNull();
    expect(r.videos).toHaveLength(2);
    expect(args).toEqual(['--ignore-config', '--no-cookies', '--flat-playlist', '-J', '--no-warnings', '--playlist-end', '3', '--', 'https://www.tiktok.com/@ai5phut']);
    chosen = [];
    expect(src.supports('tiktok')).toBe(false);
    chosen = ['tiktok'];
    bin = null;
    // still the owner's source: the scan must wait, not fall through to Apify
    expect(src.supports('tiktok')).toBe(true);
    await expect(src.listRecent({ platform: 'tiktok', url: 'https://www.tiktok.com/@ai5phut', handle: 'ai5phut' }, 3)).rejects.toThrow('không chuyển sang nguồn trả phí');
  });

  it('says plainly when yt-dlp fails', async () => {
    const src = createYtdlpSource({ bin: () => '/x/yt-dlp', platforms: () => ['tiktok'], exec: async () => { throw new Error('ERROR: [tiktok:user] blocked'); } });
    await expect(src.listRecent({ platform: 'tiktok', url: 'https://www.tiktok.com/@a', handle: 'a' }, 5)).rejects.toThrow('yt-dlp không đọc được kênh: ERROR: [tiktok:user] blocked');
    const bad = createYtdlpSource({ bin: () => '/x/yt-dlp', platforms: () => ['tiktok'], exec: async () => 'not json' });
    await expect(bad.listRecent({ platform: 'tiktok', url: 'https://www.tiktok.com/@a', handle: 'a' }, 5)).rejects.toThrow('không đọc được');
  });
});
