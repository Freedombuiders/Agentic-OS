import { describe, expect, it } from 'vitest';

import {
  ComposioConnectionExpiredError,
  FbBudgetExceeded,
  SocialStatsError,
  classifyExecError,
  instagramIdentity,
  instagramMediaInsights,
  instagramMediaMetrics,
  instagramShortcodeOf,
  isPermissionError,
  isoDurationSec,
  listInstagramMedia,
  listYoutubeVideos,
  requireActiveConnection,
  samePost,
  toUnix,
  youtubeIdentity,
  youtubeVideoIdOf,
  youtubeVideoStats,
  type Execute,
} from './index.js';

type Script = Record<string, (args: Record<string, unknown>) => unknown>;

function fake(map: Script): { execute: Execute; calls: { slug: string; args: Record<string, unknown> }[] } {
  const calls: { slug: string; args: Record<string, unknown> }[] = [];
  const execute: Execute = async (slug, args) => {
    calls.push({ slug, args });
    const fn = map[slug];
    if (!fn) throw new Error(`unexpected tool ${slug}`);
    return fn(args);
  };
  return { execute, calls };
}

describe('identity', () => {
  it('YouTube: subscribers, total views and video count of the channel', async () => {
    const { execute } = fake({
      YOUTUBE_GET_CHANNEL_STATISTICS: () => ({ data: { items: [{ id: 'UC1', snippet: { title: 'Trà Sen', customUrl: 'trasen' }, statistics: { subscriberCount: '1120', viewCount: '86300', videoCount: '24' } }] } }),
    });
    expect(await youtubeIdentity(execute)).toMatchObject({ externalId: 'UC1', handle: '@trasen', followers: 1120, views: 86300, posts: 24 });
  });

  it('YouTube: hidden subscribers and missing counters stay null, never 0', async () => {
    const { execute } = fake({ YOUTUBE_GET_CHANNEL_STATISTICS: () => ({ items: [{ id: 'UC1', snippet: { title: 'T' }, statistics: { hiddenSubscriberCount: true, subscriberCount: '0' } }] }) });
    expect(await youtubeIdentity(execute)).toMatchObject({ followers: null, views: null, posts: null });
  });

  it('YouTube: a channel the connection does not own is refused with 409', async () => {
    const { execute } = fake({ YOUTUBE_GET_CHANNEL_STATISTICS: () => ({ items: [{ id: 'UC1' }] }) });
    await expect(youtubeIdentity(execute, 'UC2')).rejects.toMatchObject({ status: 409 });
  });

  it('Instagram: followers and media count; personal accounts refused', async () => {
    const ok = fake({ INSTAGRAM_GET_USER_INFO: () => ({ data: { id: 'app', user_id: '1784', username: 'trasen', account_type: 'BUSINESS', followers_count: 2050, media_count: '61' } }) });
    expect(await instagramIdentity(ok.execute)).toMatchObject({ externalId: '1784', handle: '@trasen', followers: 2050, posts: 61, views: null });
    const personal = fake({ INSTAGRAM_GET_USER_INFO: () => ({ id: '1', username: 'me', account_type: 'PERSONAL' }) });
    await expect(instagramIdentity(personal.execute)).rejects.toBeInstanceOf(SocialStatsError);
  });
});

describe('YouTube videos', () => {
  it('lists the channel videos with title, publish time, duration and counters, newest first', async () => {
    const { execute, calls } = fake({
      YOUTUBE_LIST_CHANNEL_VIDEOS: () => ({ data: { items: [
        { id: { kind: 'youtube#video', videoId: 'aaaaaaaaaaa' }, snippet: { title: 'Cũ', publishedAt: '2026-11-01T10:00:00Z' } },
        { id: { kind: 'youtube#video', videoId: 'bbbbbbbbbbb' }, snippet: { title: 'Mới', publishedAt: '2026-11-20T10:00:00Z' } },
        { id: { kind: 'youtube#playlist', playlistId: 'PL1' }, snippet: { title: 'Danh sách' } },
      ] } }),
      YOUTUBE_GET_VIDEO_DETAILS_BATCH: () => ({ items: [
        { id: 'aaaaaaaaaaa', snippet: { title: 'Cũ', publishedAt: '2026-11-01T10:00:00Z' }, contentDetails: { duration: 'PT1M5S' }, statistics: { viewCount: '9800', likeCount: '402', commentCount: '57' } },
        { id: 'bbbbbbbbbbb', snippet: { title: 'Mới', publishedAt: '2026-11-20T10:00:00Z' }, statistics: { viewCount: '3100' } },
      ] }),
    });
    const list = await listYoutubeVideos(execute, 'UC1', 12);
    expect(calls[0]).toEqual({ slug: 'YOUTUBE_LIST_CHANNEL_VIDEOS', args: { channelId: 'UC1', maxResults: 12, part: 'snippet' } });
    expect(calls[1]!.args).toEqual({ id: ['aaaaaaaaaaa', 'bbbbbbbbbbb'], parts: ['snippet', 'statistics', 'contentDetails'] });
    expect(list.map((v) => v.post.title)).toEqual(['Mới', 'Cũ']);
    expect(list[1]).toMatchObject({ post: { durationS: 65, permalink: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' }, metrics: { views: 9800, likes: 402, comments: 57, reach: null } });
    // missing likes/comments are unknown, not 0
    expect(list[0]!.metrics).toMatchObject({ views: 3100, likes: null, comments: null, reach: null });
  });

  it('counters only, in batches of 50', async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `v${i}`);
    const { execute, calls } = fake({ YOUTUBE_GET_VIDEO_DETAILS_BATCH: (a) => ({ items: (a.id as string[]).map((id) => ({ id, statistics: { viewCount: 1 } })) }) });
    const m = await youtubeVideoStats(execute, ids);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.args.parts).toEqual(['statistics']);
    expect(m.size).toBe(51);
  });
});

describe('Instagram posts', () => {
  it('lists the posts with format and listed counters', async () => {
    const { execute } = fake({
      INSTAGRAM_GET_IG_USER_MEDIA: () => ({ data: { data: [
        { id: 'm1', caption: 'Ướp trà sen\nchi tiết', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/AbC/', timestamp: '2026-11-20T12:00:00+0000', like_count: 96, comments_count: 11 },
        { id: 'm2', media_type: 'CAROUSEL_ALBUM', timestamp: '2026-11-18T12:00:00+0000' },
        { id: 'm3' },
      ] } }),
    });
    const list = await listInstagramMedia(execute, '1784');
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ post: { externalId: 'm1', title: 'Ướp trà sen', format: 'reel' }, metrics: { likes: 96, comments: 11, reach: null } });
    expect(list[1]).toMatchObject({ post: { format: 'carousel' }, metrics: { likes: null, comments: null } });
  });

  it('insights: reach, views, saves and shares; a permission error keeps the listed counters', async () => {
    const full = fake({ INSTAGRAM_GET_IG_MEDIA_INSIGHTS: () => ({ data: [{ name: 'reach', values: [{ value: 900 }] }, { name: 'saved', total_value: { value: 4 } }] }) });
    expect(await instagramMediaInsights(full.execute, 'm1')).toEqual({ reach: 900, saves: 4 });
    const denied = fake({ INSTAGRAM_GET_IG_MEDIA_INSIGHTS: () => { throw new Error('(#10) Application does not have permission for this action'); } });
    expect(await instagramMediaInsights(denied.execute, 'm1')).toEqual({});
    const both = fake({
      INSTAGRAM_GET_IG_MEDIA: () => ({ like_count: 5, comments_count: 1 }),
      INSTAGRAM_GET_IG_MEDIA_INSIGHTS: () => { throw new Error('(#10) permission'); },
    });
    expect(await instagramMediaMetrics(both.execute, 'm1')).toEqual({ views: null, likes: 5, comments: 1, shares: null, saves: null, reach: null });
  });

  it('insights: an expired connection or a spent budget is thrown', async () => {
    const expired = fake({ INSTAGRAM_GET_IG_MEDIA_INSIGHTS: () => { throw new ComposioConnectionExpiredError('token expired'); } });
    await expect(instagramMediaInsights(expired.execute, 'm1')).rejects.toBeInstanceOf(ComposioConnectionExpiredError);
    const spent = fake({ INSTAGRAM_GET_IG_MEDIA_INSIGHTS: () => { throw new FbBudgetExceeded(600, 600); } });
    await expect(instagramMediaInsights(spent.execute, 'm1')).rejects.toBeInstanceOf(FbBudgetExceeded);
  });
});

describe('errors and parsing', () => {
  it('classifies login errors as expired, media "expired" as a plain error', () => {
    expect(classifyExecError(new Error('Error validating access token: Session has expired'))).toBeInstanceOf(ComposioConnectionExpiredError);
    expect(classifyExecError(new Error('The media container has expired'))).not.toBeInstanceOf(ComposioConnectionExpiredError);
    expect(isPermissionError(new Error('(#10) Application does not have permission'))).toBe(true);
    expect(isPermissionError(new Error('network down'))).toBe(false);
  });

  it('durations and times', () => {
    expect(isoDurationSec('PT1H2M3S')).toBe(3723);
    expect(isoDurationSec('PT45S')).toBe(45);
    expect(isoDurationSec('nope')).toBeNull();
    expect(toUnix('2026-11-20T12:00:00+0000')).toBe(Date.UTC(2026, 10, 20, 12) / 1000);
    expect(toUnix(null)).toBeNull();
  });
});

describe('post-id mapping', () => {
  it('reads video ids and shortcodes from links', () => {
    expect(youtubeVideoIdOf('https://www.youtube.com/watch?v=aaaaaaaaaaa&t=3')).toBe('aaaaaaaaaaa');
    expect(youtubeVideoIdOf('https://youtu.be/aaaaaaaaaaa')).toBe('aaaaaaaaaaa');
    expect(youtubeVideoIdOf('https://www.youtube.com/shorts/aaaaaaaaaaa')).toBe('aaaaaaaaaaa');
    expect(youtubeVideoIdOf('https://example.com/watch?v=aaaaaaaaaaa')).toBeNull();
    expect(instagramShortcodeOf('https://www.instagram.com/reel/AbC_1/')).toBe('AbC_1');
    expect(instagramShortcodeOf('https://www.instagram.com/trasen/p/XyZ/')).toBe('XyZ');
  });

  it('matches a published post with the same post in the account listing', () => {
    expect(samePost('youtube', { externalId: null, permalink: 'https://www.youtube.com/shorts/aaaaaaaaaaa' }, { externalId: 'aaaaaaaaaaa', permalink: '' })).toBe(true);
    expect(samePost('instagram', { externalId: '1', permalink: 'https://www.instagram.com/p/AbC/' }, { externalId: '2', permalink: 'https://instagram.com/reel/AbC' })).toBe(true);
    expect(samePost('instagram', { externalId: '1', permalink: '' }, { externalId: '2', permalink: '' })).toBe(false);
  });
});

describe('account linking', () => {
  const conn = (id: string, status = 'ACTIVE') => ({ id, toolkit: 'youtube', status, alias: null, entityId: `u-${id}`, authConfigId: 'ac' });
  it('returns the ACTIVE connection as a target; 404 / 409 / 502 otherwise', async () => {
    const list = async () => [conn('ca1'), conn('ca2', 'EXPIRED')];
    expect(await requireActiveConnection(list, 'youtube', 'ca1', 'YouTube')).toEqual({ connectionId: 'ca1', entityId: 'u-ca1' });
    await expect(requireActiveConnection(list, 'youtube', 'ca2', 'YouTube')).rejects.toMatchObject({ status: 409 });
    await expect(requireActiveConnection(list, 'youtube', 'nope', 'YouTube')).rejects.toMatchObject({ status: 404 });
    await expect(requireActiveConnection(async () => { throw new Error('down'); }, 'youtube', 'ca1', 'YouTube')).rejects.toMatchObject({ status: 502 });
  });
});
