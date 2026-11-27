// Reading a linked channel's public numbers through Treg (owner's choice per platform), with the real Treg service
// over a fake treg.to and a scripted Composio. No paid call is ever made. Answer shapes follow the catalog's example
// responses of the pinned endpoints (GET https://treg.to/catalog/endpoints/<id>, 27/11/2026).
import { afterEach, describe, expect, it } from 'vitest';
import { listSpend } from '../../_lib/collect/spend.js';
import { makeTregKit, type TregKit } from '../../_lib/collect/treg-fake.js';
import { channelPage } from './dashboard.js';
import { pickSource, composioSource } from './source.js';
import { conn, makeSocialKit, type Script, type SocialKit } from './test-kit.js';
import { createTregSocialSource, mapTregIdentity, mapTregPosts, TREG_SOCIAL_ENDPOINTS } from './treg-source.js';

const T0 = Date.UTC(2026, 10, 27, 5, 0, 0) / 1000;
const HOUR = 3600;
const DAY = 86400;
const iso = (sec: number) => new Date(sec * 1000).toISOString();

const YT_PROFILE = { recipe: 'youtube-channel', version: 1, rows: [{ channel_id: 'UC1', handle: '@trasen', title: 'Trà Sen Việt', avatar: 'https://yt3.googleusercontent.com/a', subscribers: 1300, videos: 26, views: 91000, subscribers_text: '1.3K subscribers' }] };
const YT_VIDEOS = {
  recipe: 'youtube-channel-videos', version: 3,
  rows: [
    { video_id: 'aaaaaaaaaa1', title: 'Cách ướp trà sen', url: 'https://www.youtube.com/watch?v=aaaaaaaaaa1', published: '2 hours ago', views: 950, thumbnail: 'https://i.ytimg.com/vi/aaaaaaaaaa1/hqdefault.jpg', description: null },
    { video_id: 'bbbbbbbbbb2', title: 'Pha nhanh', url: 'https://www.youtube.com/shorts/bbbbbbbbbb2', published: '3 days ago', views: 4000 },
  ],
};
const IG_PROFILE = { recipe: 'instagram-profile', version: 4, rows: [{ username: 'trasen', full_name: 'Trà Sen', followers: 2100, posts: 62, profile_pic_url: 'https://scontent/x', user_id: '528817151', is_private: false }] };
const IG_POSTS = {
  recipe: 'instagram-posts', version: 3,
  rows: [
    { code: 'A1', url: 'https://www.instagram.com/reel/A1/', caption: 'Reel ướp trà\nphần 2', kind: 'reel', likes: 70, comments: 12, taken_at: iso(T0 - 1.5 * HOUR), image: 'https://scontent/1' },
    { code: 'A3', url: 'https://www.instagram.com/p/A3/', caption: 'Ảnh mới', kind: 'carousel', likes: 5, comments: 0, taken_at: iso(T0 - 3 * DAY) },
  ],
};

/** Composio's answers at linking (the owner links through Composio, as always). */
const composio: Script = {
  YOUTUBE_GET_CHANNEL_STATISTICS: () => ({ items: [{ id: 'UC1', snippet: { title: 'Trà Sen Việt', customUrl: '@trasen' }, statistics: { subscriberCount: '1120', viewCount: '86300', videoCount: '24' } }] }),
  INSTAGRAM_GET_USER_INFO: () => ({ user_id: '1784', username: 'trasen', account_type: 'BUSINESS', followers_count: 2050, media_count: 61 }),
  INSTAGRAM_GET_IG_USER_MEDIA: () => ({ data: [{ id: 'm1', caption: 'Reel ướp trà', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/A1/', timestamp: iso(T0 - 1.5 * HOUR), like_count: 50, comments_count: 10 }] }),
  INSTAGRAM_GET_IG_MEDIA_INSIGHTS: () => ({ data: [{ name: 'reach', values: [{ value: 600 }] }] }),
  YOUTUBE_LIST_CHANNEL_VIDEOS: () => ({ items: [] }),
  YOUTUBE_GET_VIDEO_DETAILS_BATCH: () => ({ items: [] }),
};

let k: SocialKit;
let tk: TregKit;
/** the owner's source per platform, read live */
let choice: Partial<Record<'youtube' | 'instagram', 'treg'>>;
afterEach(() => {
  k?.cleanup();
  tk?.cleanup();
});

/** A social kit whose platforms read through Treg when `choice` says so. */
function setup(initial: Partial<Record<'youtube' | 'instagram', 'treg'>> = {}, budget = { usd: 1 }) {
  choice = { ...initial };
  tk = makeTregKit();
  k = makeSocialKit(T0, ({ db, clock }) => ({
    sourceChoice: (p) => (choice[p] === 'treg' ? 'treg' : 'composio'),
    tregSource: createTregSocialSource({ db, treg: () => tk.client('social'), budgetUsd: () => budget.usd, now: () => clock.t }),
    tregState: () => {
      const a = tk.client('social').available();
      return { ok: a.ok, reason: a.ok ? null : a.reason, budgetUsd: budget.usd };
    },
  }));
  const ids = TREG_SOCIAL_ENDPOINTS;
  tk.fake.replies[ids.youtube.identity] = { body: YT_PROFILE, costMicro: 900, callId: 'yt_p' };
  tk.fake.replies[ids.youtube.posts] = { body: YT_VIDEOS, costMicro: 900, callId: 'yt_v' };
  tk.fake.replies[ids.instagram.identity] = { body: IG_PROFILE, costMicro: 840, callId: 'ig_p' };
  tk.fake.replies[ids.instagram.posts] = { body: IG_POSTS, costMicro: 900, callId: 'ig_v' };
}

async function link(platform: 'youtube' | 'instagram') {
  k.connections([conn('ca_yt', 'youtube'), conn('ca_ig', 'instagram')]);
  k.script(composio);
  await k.social.link(platform, platform === 'youtube' ? 'ca_yt' : 'ca_ig');
  k.calls.length = 0;
}

describe('mapping the pinned social endpoints', () => {
  const yt = { platform: 'youtube' as const, externalId: 'UC1', handle: '@trasen', connectionId: 'c', entityId: 'e' };
  const ig = { platform: 'instagram' as const, externalId: '1784', handle: 'trasen', connectionId: 'c', entityId: 'e' };

  it('identity: subscribers, videos and views (YouTube); followers and posts (Instagram), keeping the Composio id', () => {
    expect(mapTregIdentity(yt, YT_PROFILE)).toEqual({ externalId: 'UC1', handle: '@trasen', displayName: 'Trà Sen Việt', pictureUrl: 'https://yt3.googleusercontent.com/a', followers: 1300, posts: 26, views: 91000 });
    expect(mapTregIdentity(ig, IG_PROFILE)).toEqual({ externalId: '1784', handle: 'trasen', displayName: 'Trà Sen', pictureUrl: 'https://scontent/x', followers: 2100, posts: 62, views: null });
  });

  it('posts: YouTube has views only and never reach; Instagram has likes and comments, no reach', () => {
    const y = mapTregPosts('youtube', YT_VIDEOS, T0);
    expect(y[0]).toEqual({
      post: { externalId: 'aaaaaaaaaa1', title: 'Cách ướp trà sen', caption: '', permalink: 'https://www.youtube.com/watch?v=aaaaaaaaaa1', thumbUrl: 'https://i.ytimg.com/vi/aaaaaaaaaa1/hqdefault.jpg', publishedAt: T0 - 2 * HOUR, publishedApprox: true, format: 'video', durationS: null },
      metrics: { views: 950, likes: null, comments: null, shares: null, saves: null, reach: null },
    });
    expect(y[1]!.post.format).toBe('short');
    const i = mapTregPosts('instagram', IG_POSTS, T0);
    expect(i[0]).toEqual({
      post: { externalId: 'A1', title: 'Reel ướp trà', caption: 'Reel ướp trà\nphần 2', permalink: 'https://www.instagram.com/reel/A1/', thumbUrl: 'https://scontent/1', publishedAt: T0 - 1.5 * HOUR, format: 'reel', durationS: null },
      metrics: { views: null, likes: 70, comments: 12, shares: null, saves: null, reach: null },
    });
    expect(i[1]!.post.format).toBe('carousel');
    expect(mapTregPosts('youtube', { error: 'x' }, T0)).toEqual([]);
  });

  it('pickSource: Treg only when the owner chose it; Composio otherwise', () => {
    const treg = { id: 'treg' } as never;
    expect(pickSource(yt)).toBe(composioSource);
    expect(pickSource(yt, { choice: () => 'treg', treg })).toBe(treg);
    expect(pickSource(yt, { choice: () => 'composio', treg })).toBe(composioSource);
    expect(pickSource(yt, { choice: () => 'treg', treg: null })).toBe(composioSource);
  });
});

describe('syncing through Treg', () => {
  it('YouTube set to Treg: account numbers and videos come from Treg, Composio is not called, every call is in the ledger', async () => {
    setup({ youtube: 'treg' });
    await tk.connect();
    await link('youtube');
    expect(k.social.channelStatus('youtube').source).toMatchObject({ id: 'treg', problem: null });
    const r = await k.social.sync();
    expect(r).toMatchObject({ accounts: 1, posts: 2, failed: [] });
    expect(k.calls).toEqual([]); // no Composio call
    expect(tk.fake.calls().map((c) => [c.path, c.body])).toEqual([
      [`/call/${TREG_SOCIAL_ENDPOINTS.youtube.identity}`, { channel: 'UC1' }],
      [`/call/${TREG_SOCIAL_ENDPOINTS.youtube.posts}`, { channel: 'UC1', limit: 30 }],
    ]);
    expect(k.social.accountFor('youtube')).toMatchObject({ followers: 1300, posts: 26, views: 91000, status: 'ACTIVE' });
    expect(listSpend(k.db).map((s) => [s.provider, s.module, s.external_id, s.charged_usd])).toEqual([
      ['treg', 'social', 'yt_v', 0.0009],
      ['treg', 'social', 'yt_p', 0.0009],
    ]);
    // YouTube never gets reach or ER, whatever the source
    const stats = k.db.prepare('SELECT reach, er, views FROM social_video_stats').all() as { reach: number | null; er: number | null; views: number }[];
    expect(stats.length).toBeGreaterThan(0);
    expect(stats.every((s) => s.reach === null && s.er === null)).toBe(true);
    const page = channelPage(k.social, 'youtube', '28', 'latest');
    expect(page.rows.every((row) => row.er === null && row.reach === null)).toBe(true);
  });

  it('reads through Treg at most once an hour; "Lấy số liệu mới" reads at once; a relative date keeps the first reading', async () => {
    setup({ youtube: 'treg' });
    await tk.connect();
    await link('youtube');
    await k.social.sync();
    const first = (k.db.prepare("SELECT published_at FROM social_posts WHERE external_id = 'aaaaaaaaaa1'").get() as { published_at: number }).published_at;
    k.clock.t += 30 * 60;
    expect((await k.social.sync()).accounts).toBe(0);
    expect(tk.fake.calls()).toHaveLength(2);
    await k.social.refresh();
    expect(tk.fake.calls()).toHaveLength(4);
    // "2 hours ago" read 30 minutes later is still 2 hours: the stored time does not drift
    expect((k.db.prepare("SELECT published_at FROM social_posts WHERE external_id = 'aaaaaaaaaa1'").get() as { published_at: number }).published_at).toBe(first);
  });

  it('Instagram moved from Composio to Treg: the same post (same link) is updated, not duplicated; no reach, so no ER', async () => {
    setup({});
    await tk.connect();
    await link('instagram');
    await k.social.sync(); // Composio: m1 (/reel/A1/) with reach 600
    expect(k.db.prepare("SELECT er FROM social_video_stats WHERE milestone = 'latest'").get()).toEqual({ er: expect.any(Number) });
    choice.instagram = 'treg'; // the owner switches Instagram to Treg
    k.clock.t += 61 * 60; // the next Treg read is due (at most one an hour)
    k.calls.length = 0;
    await k.social.sync();
    expect(k.calls).toEqual([]);
    const posts = k.db.prepare('SELECT external_id, permalink FROM social_posts ORDER BY id').all();
    expect(posts).toEqual([
      { external_id: 'm1', permalink: 'https://www.instagram.com/reel/A1/' },
      { external_id: 'A3', permalink: 'https://www.instagram.com/p/A3/' },
    ]);
    expect(k.social.accountFor('instagram')).toMatchObject({ followers: 2100, posts: 62 });
    const latest = k.db.prepare("SELECT likes, reach, er FROM social_video_stats s JOIN social_posts p ON p.id = s.post_id WHERE p.external_id = 'm1' AND milestone = 'latest'").get();
    expect(latest).toEqual({ likes: 70, reach: null, er: null });
  });

  it('Treg chosen but the module not allowed in Kết nối › Treg: the page says so with the link, the sync calls nothing and never falls back to Composio', async () => {
    setup({ youtube: 'treg' });
    await tk.connect({ modules: 'dream' });
    await link('youtube');
    const src = k.social.channelStatus('youtube').source;
    expect(src).toMatchObject({ id: 'treg', link: '/connections?service=treg' });
    expect(src.problem).toContain('Module "social" chưa được chủ cho dùng Treg');
    expect(src.problem).toContain('không chuyển sang Composio');
    const r = await k.social.sync();
    expect(r.failed).toHaveLength(1);
    expect(k.calls).toEqual([]);
    expect(tk.fake.requests).toEqual([]);
    expect(listSpend(k.db)).toEqual([]);
    expect(k.social.accountFor('youtube')).toMatchObject({ status: 'ERROR', last_error: expect.stringContaining('Module được dùng') });
    expect(k.attention.raised).toContainEqual(expect.objectContaining({ key: 'social:treg', link: '/connections?service=treg' }));
  });

  it('no monthly Treg budget: nothing is sent; the page points to the module settings', async () => {
    setup({ youtube: 'treg' }, { usd: 0 });
    await tk.connect();
    await link('youtube');
    expect(k.social.channelStatus('youtube').source).toMatchObject({ problem: expect.stringContaining('Chưa đặt ngân sách Treg'), link: '/modules' });
    await k.social.sync();
    expect(tk.fake.requests).toEqual([]);
    expect(k.attention.raised).toContainEqual(expect.objectContaining({ key: 'social:treg', link: '/modules' }));
  });

  it("a channel read through Treg keeps working without a Composio key or with an expired connection", async () => {
    setup({ youtube: 'treg' });
    await tk.connect();
    await link('youtube');
    k.db.prepare("UPDATE social_accounts SET status = 'EXPIRED'").run();
    k.hasKey.v = false;
    expect(k.social.channelStatus('youtube').state).not.toBe('no-key');
    expect((await k.social.sync()).accounts).toBe(1);
    expect(k.social.channelStatus('youtube')).toMatchObject({ state: 'connected' });
    // Instagram stays on Composio and has no key: not linked, no-key
    expect(k.social.channelStatus('instagram').state).toBe('no-key');
  });
});
