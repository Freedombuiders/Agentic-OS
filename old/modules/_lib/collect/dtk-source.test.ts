import { describe, expect, it } from 'vitest';
import { createDtkSource, douyinSecUid, mapDtkPage } from './dtk-source.js';
import { tiktokIdTime } from './ytdlp-source.js';

const page = {
  items: [
    {
      content_id: '7440000000000000001', kind: 'video', web_url: 'https://www.douyin.com/video/7440000000000000001', title: '三个错误',
      created_at: '2026-11-29T08:00:00Z', duration_ms: 42000,
      stats: { play_count: 0, digg_count: 412000, comment_count: 9400, share_count: 18000, collect_count: 31000 },
      media: { covers: [{ url: 'https://p3.douyinpic.com/x.jpg' }] },
    },
    { content_id: '2', kind: 'image_album', web_url: 'https://www.douyin.com/note/2' },
    { content_id: '3', kind: 'video', web_url: 'javascript:1' },
  ],
  cursor: null, has_more: false,
};

describe('Douyin through the self-hosted API', () => {
  it('maps a page: no views (Douyin sends 0), engagement kept, albums and bad links dropped', () => {
    expect(mapDtkPage(page, 10)).toEqual([{
      nativeId: '7440000000000000001', url: 'https://www.douyin.com/video/7440000000000000001', title: '三个错误',
      postedAt: Date.parse('2026-11-29T08:00:00Z'), durationS: 42, views: null, likes: 412000, comments: 9400, shares: 18000, saves: 31000,
      thumbnail: 'https://p3.douyinpic.com/x.jpg',
    }]);
    expect(douyinSecUid('https://www.douyin.com/user/MS4wLjABAAAAabcdef?from=x')).toBe('MS4wLjABAAAAabcdef');
    expect(douyinSecUid('https://www.douyin.com/video/1')).toBeNull();
  });

  it('is free, needs an address, sends the key, and follows a 202 task', async () => {
    let base = '';
    const seen: { url: string; key: string | null }[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seen.push({ url, key: new Headers(init?.headers).get('x-api-key') });
      if (url.includes('/user/posts')) return new Response(JSON.stringify({ success: true, data: { task_id: 't1', state: 'queued' } }), { status: 202 });
      return new Response(JSON.stringify({ success: true, data: { state: 'done', data: page } }));
    }) as unknown as typeof fetch;
    const src = createDtkSource({ baseUrl: () => base, apiKey: () => 'k', fetchImpl, pollMs: 1 });
    expect(src.paid).toBe(false);
    expect(src.supports('douyin')).toBe(false);
    base = 'http://127.0.0.1:8000/';
    expect(src.supports('douyin')).toBe(true);
    expect(src.supports('tiktok')).toBe(false);
    const r = await src.listRecent({ platform: 'douyin', url: 'https://www.douyin.com/user/MS4wLjABAAAAabcdef', handle: 'MS4wLjABAAAAabcdef' }, 5);
    expect(r).toMatchObject({ charge: null });
    expect(r.videos).toHaveLength(1);
    expect(seen[0]).toEqual({ url: 'http://127.0.0.1:8000/api/v1/douyin/user/posts?count=5&wait=25&sec_user_id=MS4wLjABAAAAabcdef', key: 'k' });
    expect(seen[1].url).toBe('http://127.0.0.1:8000/api/v1/tasks/t1');
  });

  it('says plainly when the service is down or refuses the key', async () => {
    const down = createDtkSource({ baseUrl: () => 'http://127.0.0.1:1', apiKey: () => '', fetchImpl: (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch });
    await expect(down.listRecent({ platform: 'douyin', url: 'https://www.douyin.com/user/MS4wLjABAAAAabcdef', handle: 'x' }, 5)).rejects.toThrow('Dịch vụ có đang chạy không?');
    const refused = createDtkSource({ baseUrl: () => 'http://127.0.0.1:8000', apiKey: () => 'bad', fetchImpl: (async () => new Response('{}', { status: 401 })) as unknown as typeof fetch });
    await expect(refused.listRecent({ platform: 'douyin', url: 'https://www.douyin.com/user/MS4wLjABAAAAabcdef', handle: 'x' }, 5)).rejects.toThrow('từ chối khoá API');
  });
});

describe('post time from a TikTok / Douyin id', () => {
  it('reads the top 32 bits, refuses junk', () => {
    const t = tiktokIdTime('7300000000000000001')!;
    expect(new Date(t).getUTCFullYear()).toBe(2023);
    expect(tiktokIdTime('abc')).toBeNull();
    expect(tiktokIdTime('123')).toBeNull();
  });
});
