import { afterEach, describe, expect, it } from 'vitest';

import { ComposioConnectionExpiredError, FbBudgetExceeded } from '../../_lib/social-stats/index.js';
import { channelPage, overview } from './dashboard.js';
import { createSocialFeed } from './feed.js';
import { conn, makeSocialKit, type Script, type SocialKit } from './test-kit.js';

const T0 = Date.UTC(2026, 10, 27, 5, 0, 0) / 1000; // 12:00 Vietnam
const HOUR = 3600;
const DAY = 86400;
const iso = (sec: number) => new Date(sec * 1000).toISOString();

let k: SocialKit;
afterEach(() => k?.cleanup());

/** A YouTube channel with three videos: 1.5 hours, 2 days and 10 days old. */
function youtube(over: Partial<Script> = {}): Script {
  const vids = [
    { id: 'aaaaaaaaaa1', title: 'Cách ướp trà sen', at: T0 - 1.5 * HOUR, views: '900', likes: '40', comments: '5' },
    { id: 'aaaaaaaaaa2', title: 'Mở hộp ô long', at: T0 - 2 * DAY, views: '3100', likes: '96', comments: undefined },
    { id: 'aaaaaaaaaa3', title: 'Chính sách đại lý', at: T0 - 10 * DAY, views: '1400', likes: '31', comments: '9' },
  ];
  return {
    YOUTUBE_GET_CHANNEL_STATISTICS: () => ({ items: [{ id: 'UC1', snippet: { title: 'Trà Sen Việt', customUrl: '@trasen' }, statistics: { subscriberCount: '1120', viewCount: '86300', videoCount: '24' } }] }),
    YOUTUBE_LIST_CHANNEL_VIDEOS: () => ({ items: vids.map((v) => ({ id: { kind: 'youtube#video', videoId: v.id }, snippet: { title: v.title, publishedAt: iso(v.at) } })) }),
    YOUTUBE_GET_VIDEO_DETAILS_BATCH: () => ({ items: vids.map((v) => ({ id: v.id, snippet: { title: v.title, publishedAt: iso(v.at) }, contentDetails: { duration: 'PT2M' }, statistics: { viewCount: v.views, likeCount: v.likes, commentCount: v.comments } })) }),
    ...over,
  };
}

function instagram(over: Partial<Script> = {}): Script {
  return {
    INSTAGRAM_GET_USER_INFO: () => ({ user_id: '1784', username: 'trasen', account_type: 'BUSINESS', followers_count: 2050, media_count: 61 }),
    INSTAGRAM_GET_IG_USER_MEDIA: () => ({ data: [
      { id: 'm1', caption: 'Reel ướp trà', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/A1/', timestamp: iso(T0 - 1.5 * HOUR), like_count: 50, comments_count: 10 },
      { id: 'm2', caption: 'Ảnh hộp quà', media_type: 'IMAGE', permalink: 'https://www.instagram.com/p/A2/', timestamp: iso(T0 - 40 * DAY), like_count: 20, comments_count: 2 },
    ] }),
    INSTAGRAM_GET_IG_MEDIA_INSIGHTS: (a) => ({ data: [{ name: 'reach', values: [{ value: a.ig_media_id === 'm1' ? 600 : 300 }] }, { name: 'shares', values: [{ value: 6 }] }] }),
    ...over,
  };
}

async function linked(scripts: Script): Promise<void> {
  k.connections([conn('ca_yt', 'youtube'), conn('ca_ig', 'instagram')]);
  k.script(scripts);
  if (scripts.YOUTUBE_GET_CHANNEL_STATISTICS) await k.social.link('youtube', 'ca_yt');
  if (scripts.INSTAGRAM_GET_USER_INFO) await k.social.link('instagram', 'ca_ig');
  k.calls.length = 0;
}

describe('account linking and channel states', () => {
  it('links the channel a Composio connection owns, with its account numbers', async () => {
    k = makeSocialKit(T0);
    expect(k.social.channelStatus('youtube').state).toBe('not-linked');
    k.connections([conn('ca_yt', 'youtube'), conn('ca_old', 'youtube', 'EXPIRED')]);
    k.script(youtube());
    const a = await k.social.link('youtube', 'ca_yt');
    expect(a).toMatchObject({ platform: 'youtube', externalId: 'UC1', handle: '@trasen', followers: 1120, views: 86300, posts: 24, status: 'ACTIVE' });
    expect(k.social.channelStatus('youtube')).toMatchObject({ state: 'connected', stateText: 'Đã kết nối' });
    await expect(k.social.link('youtube', 'ca_old')).rejects.toMatchObject({ status: 409 });
    await expect(k.social.link('youtube', 'nope')).rejects.toMatchObject({ status: 404 });
    const list = await k.social.connections();
    expect(list.connections.map((c) => `${c.id}:${c.linkedAccountId ? 'linked' : '-'}`)).toEqual(['ca_yt:linked', 'ca_old:-']);
  });

  it('a personal Instagram account is refused; without a Composio key every channel says so', async () => {
    k = makeSocialKit(T0);
    k.connections([conn('ca_ig', 'instagram')]);
    k.script({ INSTAGRAM_GET_USER_INFO: () => ({ id: '1', username: 'me', account_type: 'PERSONAL' }) });
    await expect(k.social.link('instagram', 'ca_ig')).rejects.toMatchObject({ status: 409, message: expect.stringContaining('Business hoặc Creator') });
    k.hasKey.v = false;
    expect(k.social.channelStatus('instagram')).toMatchObject({ state: 'no-key', stateText: 'Chưa nhập khoá Composio' });
    await expect(k.social.link('instagram', 'ca_ig')).rejects.toMatchObject({ status: 412 });
    expect(await k.social.sync()).toMatchObject({ skipped: 'no-key' });
  });
});

describe('sync', () => {
  it('YouTube: the account’s own videos, the due milestone, a rolling latest; no reach, no ER', async () => {
    k = makeSocialKit(T0);
    await linked(youtube());
    const r = await k.social.sync();
    expect(r).toMatchObject({ accounts: 1, posts: 3, expired: [], failed: [] });
    const stats = k.db.prepare('SELECT p.external_id, s.milestone, s.views, s.comments, s.reach, s.er FROM social_video_stats s JOIN social_posts p ON p.id = s.post_id ORDER BY p.external_id, s.milestone').all();
    expect(stats).toEqual([
      { external_id: 'aaaaaaaaaa1', milestone: '1h', views: 900, comments: 5, reach: null, er: null },
      { external_id: 'aaaaaaaaaa1', milestone: 'latest', views: 900, comments: 5, reach: null, er: null },
      // 2 days old: inside the 24h window (24–48 h)
      { external_id: 'aaaaaaaaaa2', milestone: '24h', views: 3100, comments: null, reach: null, er: null },
      { external_id: 'aaaaaaaaaa2', milestone: 'latest', views: 3100, comments: null, reach: null, er: null },
      // 10 days old when first seen: past its 7d window (7–14 d) → 7d taken; never back-filled to 1h/24h
      { external_id: 'aaaaaaaaaa3', milestone: '7d', views: 1400, comments: 9, reach: null, er: null },
      { external_id: 'aaaaaaaaaa3', milestone: 'latest', views: 1400, comments: 9, reach: null, er: null },
    ]);
    expect(r.snapshots).toBe(3);
    // the same milestone is not taken twice
    k.clock.t += 30 * 60;
    expect((await k.social.sync()).snapshots).toBe(0);
    const daily = k.db.prepare('SELECT day, followers, views FROM social_account_daily').all();
    expect(daily).toEqual([{ day: '2026-11-27', followers: 1120, views: 86300 }]);
  });

  it('Instagram: insights only for posts at a milestone or with a stale latest; ER from reach', async () => {
    k = makeSocialKit(T0);
    await linked(instagram());
    await k.social.sync();
    // m1 at its 1h milestone; m2 is 40 days old: latest refreshed only while the post is under 90 days, once per 12 h
    expect(k.calls.filter((c) => c.slug === 'INSTAGRAM_GET_IG_MEDIA_INSIGHTS').map((c) => c.args.ig_media_id)).toEqual(['m1', 'm2']);
    const m1 = k.db.prepare(`SELECT s.* FROM social_video_stats s JOIN social_posts p ON p.id = s.post_id WHERE p.external_id = 'm1' AND milestone = '1h'`).get() as Record<string, number>;
    expect(m1).toMatchObject({ reach: 600, likes: 50, comments: 10, shares: 6 });
    expect(m1.er).toBeCloseTo(11);
    k.calls.length = 0;
    k.clock.t += 30 * 60;
    await k.social.sync();
    expect(k.calls.filter((c) => c.slug === 'INSTAGRAM_GET_IG_MEDIA_INSIGHTS')).toHaveLength(0);
  });

  it('Instagram without insights permission keeps the listed counters and leaves ER unknown', async () => {
    k = makeSocialKit(T0);
    await linked(instagram({ INSTAGRAM_GET_IG_MEDIA_INSIGHTS: () => { throw new Error('(#10) Application does not have permission for this action'); } }));
    const r = await k.social.sync();
    expect(r.failed).toEqual([]);
    const row = k.db.prepare(`SELECT s.* FROM social_video_stats s JOIN social_posts p ON p.id = s.post_id WHERE p.external_id = 'm1' AND milestone = '1h'`).get();
    expect(row).toMatchObject({ likes: 50, comments: 10, reach: null, er: null, shares: null });
  });

  it('an expired channel is marked and reported; the other channel still syncs', async () => {
    k = makeSocialKit(T0);
    await linked({ ...youtube(), ...instagram() });
    k.script({ ...instagram(), ...youtube({ YOUTUBE_GET_CHANNEL_STATISTICS: () => { throw new ComposioConnectionExpiredError('Error validating access token: Session has expired'); } }) });
    const r = await k.social.sync();
    expect(r.expired).toHaveLength(1);
    expect(r.posts).toBe(2);
    expect(k.social.channelStatus('youtube')).toMatchObject({ state: 'expired', stateText: 'Hết hạn, cần nối lại' });
    expect(k.social.channelStatus('instagram').state).toBe('connected');
    expect(k.attention.raised[0]!.title).toContain('YouTube');
    // later passes skip it until the owner picks a new connection
    k.calls.length = 0;
    k.clock.t += HOUR;
    await k.social.sync();
    expect(k.calls.some((c) => c.slug.startsWith('YOUTUBE'))).toBe(false);
    k.connections([conn('ca_yt2', 'youtube'), conn('ca_ig', 'instagram')]);
    k.script({ ...youtube(), ...instagram() });
    await k.social.link('youtube', 'ca_yt2');
    expect(k.social.channelStatus('youtube').state).toBe('connected');
  });

  it('stops when the hourly Composio budget is spent and runs again the next hour', async () => {
    k = makeSocialKit(T0 + 10 * 60);
    await linked({ ...youtube(), ...instagram() });
    k.script({ ...youtube(), ...instagram(), INSTAGRAM_GET_IG_USER_MEDIA: () => { throw new FbBudgetExceeded(600, 600); } });
    const r = await k.social.sync();
    expect(r.budgetStopped).toBe(true);
    // Instagram comes first; the pass stops there and YouTube is not called this hour
    expect(k.calls.some((c) => c.slug.startsWith('YOUTUBE'))).toBe(false);
    expect(k.social.budgetStoppedUntil()).toBe(T0 + HOUR);
    k.calls.length = 0;
    k.clock.t = T0 + 40 * 60;
    expect(await k.social.sync()).toMatchObject({ skipped: 'budget' });
    expect(k.calls).toHaveLength(0);
    k.script({ ...youtube(), ...instagram() });
    k.clock.t = T0 + HOUR + 60;
    expect(await k.social.sync()).toMatchObject({ accounts: 2, budgetStopped: false });
    expect(k.social.budgetStoppedUntil()).toBeNull();
  });

  it('"Lấy số liệu mới" runs at most once every 10 minutes', async () => {
    k = makeSocialKit(T0);
    await linked(youtube());
    await k.social.refresh();
    k.clock.t += 5 * 60;
    await expect(k.social.refresh()).rejects.toMatchObject({ status: 429 });
    expect(k.social.refreshWaitSec()).toBe(300);
    k.clock.t += 5 * 60;
    await expect(k.social.refresh()).resolves.toMatchObject({ accounts: 1 });
  });
});

describe('screens', () => {
  it('YouTube page: five KPIs, views-based rate (not ER), ER always unknown', async () => {
    k = makeSocialKit(T0);
    await linked(youtube());
    await k.social.sync();
    const page = channelPage(k.social, 'youtube', 28, 'latest');
    expect(page.kpis.map((x) => [x.key, x.value])).toEqual([['followers', 1120], ['views', 86300], ['avgViews', 3596], ['viewRate', 3.4], ['cadence', expect.any(Number)]]);
    expect(page.rows).toHaveLength(3);
    expect(page.rows.every((r) => r.er === null && r.reach === null)).toBe(true);
    // a missing counter is unknown (null), and the rate is built from what is known, as marketing's interactions are
    expect(page.rows[1]).toMatchObject({ views: 3100, comments: null });
    expect(page.rows[1]!.viewRate).toBeCloseTo(3.1, 1);
    expect(page.bars.map((b) => b.value)).toEqual([1400, 3100, 900]);
    // 'latest' compares nothing: posts of different ages
    expect(page.median).toBeNull();
    expect(page.rows.every((r) => r.vsMedian === null)).toBe(true);
  });

  it('comparisons use one platform and one milestone only', async () => {
    k = makeSocialKit(T0);
    await linked({ ...youtube(), ...instagram() });
    await k.social.sync();
    const ins = k.db.prepare(`INSERT INTO social_video_stats (post_id, milestone, captured_at, views) VALUES (?, '24h', ?, ?)`);
    const ids = (k.db.prepare(`SELECT id FROM social_posts WHERE platform = 'youtube' ORDER BY published_at DESC`).all() as { id: number }[]).map((r) => r.id);
    // two more 24h values on YouTube (one already measured at 24h: 3100)
    ins.run(ids[0], T0, 1000);
    ins.run(ids[2], T0, 2000);
    const yt = channelPage(k.social, 'youtube', 28, '24h');
    expect(yt).toMatchObject({ median: 2000, medianPosts: 3, mainMetric: 'views' });
    expect(yt.rows.find((r) => r.views === 3100)!.vsMedian).toBe(1.55);
    // Instagram has its own median, on ER, and 1h values are not mixed with 24h ones
    const ig = channelPage(k.social, 'instagram', 90, '24h');
    expect(ig).toMatchObject({ mainMetric: 'er', median: null, medianPosts: 0 });
    expect(channelPage(k.social, 'instagram', 90, '1h').medianPosts).toBe(1);
  });

  it('overview: one card per platform with its state; Instagram ER median, YouTube none', async () => {
    k = makeSocialKit(T0);
    await linked(instagram());
    await k.social.sync();
    const o = overview(k.social, 7);
    expect(o.channels.map((c) => [c.platform, c.state])).toEqual([['youtube', 'not-linked'], ['instagram', 'connected']]);
    expect(o.channels[1]!.erMedian).toBeCloseTo(11);
    expect(o.channels[1]!.postsInRange).toBe(1);
    expect(o.channels[0]!.erMedian).toBeNull();
  });
});

describe('socialFeed', () => {
  it('published and snapshot events with a cursor; get() returns fixed milestones only', async () => {
    k = makeSocialKit(T0);
    await linked(youtube());
    await k.social.sync();
    const feed = createSocialFeed(() => k.social);
    const page = feed.since(0);
    expect(page.events.filter((e) => e.kind === 'published')).toHaveLength(3);
    expect(page.events.filter((e) => e.kind === 'snapshot').map((e) => e.milestone)).toEqual(['1h', '24h', '7d']);
    expect(feed.since(page.cursor).events).toEqual([]);
    const first = feed.get(page.events[0]!.postId)!;
    expect(first).toMatchObject({ platform: 'youtube', externalId: 'aaaaaaaaaa1', account: '@trasen', durationS: 120 });
    expect(first.snapshots.map((s) => s.milestone)).toEqual(['1h']);
    expect(first.snapshots[0]).toMatchObject({ reach: null, er: null, views: 900 });
    expect(feed.publishedSince(T0 - 3 * DAY)).toHaveLength(2);
    k.social.unlink(first.accountId);
    expect(feed.get(first.id)).toBeUndefined();
  });
});
