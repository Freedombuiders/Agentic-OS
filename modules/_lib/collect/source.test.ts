// Channel sources with fakes only: the YouTube RSS feed, Apify dataset rows for TikTok / Instagram / Facebook, the
// budget held before a paid call, and the plug that picks a source per platform.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb, type DB } from '../../../src/core/db.js';
import { memoryRotationStore } from './apify.js';
import { actorInput, createApifySource, createRssSource, mapActorItem, noneSource, pickSource, SourceUnavailableError, type ChannelSource } from './source.js';
import { BudgetError } from './spend.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const FEED = `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
<entry><yt:videoId>AAA111bbb22</yt:videoId><title>Pha trà 3 bước</title><link rel="alternate" href="https://www.youtube.com/shorts/AAA111bbb22"/>
<published>2026-11-20T10:00:00+00:00</published><media:group><media:community><media:starRating count="321" average="5"/><media:statistics views="45678"/></media:community></media:group></entry>
<entry><yt:videoId>CCC333ddd44</yt:videoId><title>Video 2</title><link rel="alternate" href="https://www.youtube.com/watch?v=CCC333ddd44"/>
<published>2026-11-18T10:00:00+00:00</published><media:group><media:community><media:statistics views="1200"/></media:community></media:group></entry>
</feed>`;

let db: DB;
beforeEach(() => { db = openDb(':memory:'); });
afterEach(() => db.close());

describe('rss source (YouTube)', () => {
  it('resolves the channel id from the page and reads views and likes from the feed, for free', async () => {
    const urls: string[] = [];
    const f = (async (u: string | URL | Request) => {
      urls.push(String(u));
      if (String(u).includes('/@teatalk')) return new Response('<html>"externalId":"UCabcdefghijklmnopqrstuv"</html>');
      if (String(u).includes('feeds/videos.xml?channel_id=UCabcdefghijklmnopqrstuv')) return new Response(FEED);
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const r = await createRssSource({ fetchImpl: f }).listRecent({ platform: 'youtube', url: 'https://youtube.com/@teatalk', handle: 'teatalk' }, 10);
    expect(r.charge).toBeNull();
    expect(r.videos).toEqual([
      { nativeId: 'AAA111bbb22', url: 'https://www.youtube.com/shorts/AAA111bbb22', title: 'Pha trà 3 bước', postedAt: Date.parse('2026-11-20T10:00:00Z'), durationS: null, views: 45678, likes: 321, comments: null, shares: null, saves: null },
      expect.objectContaining({ nativeId: 'CCC333ddd44', views: 1200, likes: null }),
    ]);
  });
});

describe('apify source', () => {
  it('maps TikTok, Instagram (videos only) and Facebook video rows; anything else is dropped', () => {
    expect(mapActorItem('tiktok', { id: '7301', webVideoUrl: 'https://www.tiktok.com/@b/video/7301', text: 'x', createTimeISO: '2026-11-20T00:00:00.000Z', playCount: 412000, diggCount: 15300, commentCount: 210, shareCount: 90, collectCount: 800, videoMeta: { duration: 31 } }))
      .toEqual({ nativeId: '7301', url: 'https://www.tiktok.com/@b/video/7301', title: 'x', postedAt: Date.parse('2026-11-20T00:00:00Z'), durationS: 31, views: 412000, likes: 15300, comments: 210, shares: 90, saves: 800 });
    expect(mapActorItem('instagram', { type: 'Video', shortCode: 'Cx1', url: 'https://www.instagram.com/p/Cx1/', timestamp: '2026-11-21T00:00:00.000Z', videoPlayCount: 9000, likesCount: 300, commentsCount: 12, videoDuration: 22.5 }))
      .toMatchObject({ nativeId: 'Cx1', views: 9000, likes: 300, durationS: 22.5 });
    expect(mapActorItem('instagram', { type: 'Image', shortCode: 'Cx2', url: 'https://www.instagram.com/p/Cx2/', likesCount: 3 })).toBeNull();
    expect(mapActorItem('facebook', { postId: '55', url: 'https://www.facebook.com/x/videos/55', time: '2026-11-22T00:00:00.000Z', viewsCount: 7000, likes: 70, comments: 7, shares: 1, media: [{ __typename: 'Video' }] }))
      .toMatchObject({ nativeId: '55', views: 7000, likes: 70, shares: 1 });
    expect(mapActorItem('facebook', { postId: '56', url: 'https://www.facebook.com/x/posts/56', text: 'chỉ chữ' })).toBeNull();
    expect(mapActorItem('tiktok', { text: 'không có link' })).toBeNull();
  });

  it('asks for the latest videos of one profile, downloads nothing, caps results and charge, and holds the money first', async () => {
    const starts: string[] = [];
    const bodies: unknown[] = [];
    const f = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = String(u);
      if (url.includes('/acts/') && init?.method === 'POST') {
        starts.push(url);
        bodies.push(JSON.parse(String(init.body)));
        return json({ data: { id: 'r1', status: 'SUCCEEDED', defaultDatasetId: 'd', usageTotalUsd: 0.03 } });
      }
      if (url.includes('/datasets/d/items')) return json([{ id: '1', webVideoUrl: 'https://www.tiktok.com/@b/video/1', playCount: 5 }, { id: '2', webVideoUrl: 'https://www.tiktok.com/@b/video/2', playCount: 6 }]);
      return json({}, 404);
    }) as typeof fetch;
    const src = createApifySource({ db, module: 'dream', tokens: () => ['K'], budgetUsd: () => 5, reserveUsd: () => 0.2, fetchImpl: f, store: memoryRotationStore(), pollMs: 1 });
    const r = await src.listRecent({ platform: 'tiktok', url: 'https://www.tiktok.com/@b', handle: 'b' }, 3);
    expect(r.videos.map((v) => v.nativeId)).toEqual(['1', '2']);
    expect(r.charge).toEqual({ chargedUsd: 0.03, known: true });
    expect(starts[0]).toContain('/acts/clockworks~tiktok-scraper/runs');
    expect(starts[0]).toContain('maxItems=3');
    expect(starts[0]).toContain('maxTotalChargeUsd=0.2');
    expect(bodies[0]).toMatchObject({ profiles: ['b'], resultsPerPage: 3, profileSorting: 'latest', shouldDownloadVideos: false });
    // no budget left: refused before Apify is called
    const tight = createApifySource({ db, module: 'dream', tokens: () => ['K'], budgetUsd: () => 0.1, reserveUsd: () => 0.2, fetchImpl: f, store: memoryRotationStore(), pollMs: 1 });
    await expect(tight.listRecent({ platform: 'tiktok', url: 'https://www.tiktok.com/@b', handle: 'b' }, 3)).rejects.toBeInstanceOf(BudgetError);
    expect(starts).toHaveLength(1);
  });

  it('says plainly when there is no token', async () => {
    const src = createApifySource({ db, module: 'dream', tokens: () => [], budgetUsd: () => 5, reserveUsd: () => 0.2 });
    await expect(src.listRecent({ platform: 'instagram', url: 'https://www.instagram.com/x', handle: 'x' }, 3)).rejects.toThrow(/Chưa có Apify token/);
    expect(actorInput({ platform: 'instagram', url: 'https://www.instagram.com/x', handle: 'x' }, 4)).toEqual({ directUrls: ['https://www.instagram.com/x'], resultsType: 'posts', resultsLimit: 4, addParentData: false });
  });
});

describe('pickSource', () => {
  it('takes the first source for the platform; a new provider is one more ChannelSource', async () => {
    const treg: ChannelSource = { id: 'treg', label: 'Treg', paid: true, supports: (p) => p === 'threads', listRecent: async () => ({ videos: [], charge: { chargedUsd: 0.01, known: true } }) };
    const list = [createRssSource(), createApifySource({ db, module: 'dream', tokens: () => [], budgetUsd: () => null, reserveUsd: () => 0 }), treg, noneSource];
    expect(pickSource(list, 'youtube').id).toBe('rss');
    expect(pickSource(list, 'tiktok').id).toBe('apify');
    expect(pickSource(list, 'threads').id).toBe('treg');
    expect(pickSource(list, 'web').id).toBe('none');
    await expect(noneSource.listRecent({ platform: 'web', url: 'https://a.vn', handle: 'a.vn' }, 3)).rejects.toBeInstanceOf(SourceUnavailableError);
  });
});
