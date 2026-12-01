// The account's own videos and posts, and their counters, for YouTube and Instagram. Pure functions of a Composio
// `execute` bound to one connection. A counter the platform did not return stays null (never 0).
import { ComposioConnectionExpiredError, FbBudgetExceeded } from './errors.js';
import { youtubePermalink } from './ids.js';
import { asArr, asNum, asObj, asStr, findList, findRecord, parseInsights, toUnix } from './parse.js';
import { EMPTY_METRICS, type AccountPost, type Execute, type MetricValues } from './types.js';

const BATCH = 50;

/** ISO 8601 duration (PT1H2M3S) in seconds, or null. */
export function isoDurationSec(v: unknown): number | null {
  const s = asStr(v);
  const m = s?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
  if (!m || s === 'P' || s === 'PT') return null;
  const [, d, h, min, sec] = m;
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Math.round(Number(sec ?? 0));
}

const firstLine = (t: string) => t.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? '';

function youtubeIdOfItem(item: Record<string, unknown>): string | null {
  const id = item.id;
  return asStr(id)
    ?? asStr(asObj(id).videoId)
    ?? asStr(asObj(item.contentDetails).videoId)
    ?? asStr(asObj(asObj(item.snippet).resourceId).videoId)
    ?? asStr(item.videoId)
    ?? asStr(item.video_id);
}

function thumbOf(snippet: Record<string, unknown>): string {
  const t = asObj(snippet.thumbnails);
  return asStr(asObj(t.medium).url) ?? asStr(asObj(t.high).url) ?? asStr(asObj(t.default).url) ?? '';
}

function youtubePostOf(id: string, snippet: Record<string, unknown>, durationS: number | null): AccountPost | null {
  const publishedAt = toUnix(snippet.publishedAt ?? snippet.published_at);
  if (publishedAt === null) return null;
  const description = asStr(snippet.description) ?? '';
  return {
    externalId: id,
    title: asStr(snippet.title) ?? '',
    caption: description,
    permalink: youtubePermalink(id, false),
    thumbUrl: thumbOf(snippet),
    publishedAt,
    format: 'video',
    durationS,
  };
}

export interface YoutubeVideoDetail {
  /** null when the batch did not return a snippet with a publish time */
  post: AccountPost | null;
  metrics: MetricValues;
}

/**
 * YOUTUBE_GET_VIDEO_DETAILS_BATCH in chunks of 50. `parts` defaults to statistics only (what a counter refresh
 * needs); pass ['snippet', 'statistics', 'contentDetails'] to also get title, publish time and duration.
 * Public counters only: views, likes, comments. No reach, no watch time.
 */
export async function youtubeVideoDetails(execute: Execute, videoIds: string[], parts: string[] = ['statistics']): Promise<Map<string, YoutubeVideoDetail>> {
  const out = new Map<string, YoutubeVideoDetail>();
  for (let i = 0; i < videoIds.length; i += BATCH) {
    const chunk = videoIds.slice(i, i + BATCH);
    const res = await execute('YOUTUBE_GET_VIDEO_DETAILS_BATCH', { id: chunk, parts });
    const holder = findRecord(res, ['items']) ?? {};
    for (const raw of asArr(holder.items)) {
      const v = asObj(raw);
      const id = asStr(v.id);
      if (!id) continue;
      const s = asObj(v.statistics);
      const snippet = asObj(v.snippet);
      out.set(id, {
        post: Object.keys(snippet).length ? youtubePostOf(id, snippet, isoDurationSec(asObj(v.contentDetails).duration)) : null,
        metrics: { ...EMPTY_METRICS, views: asNum(s.viewCount), likes: asNum(s.likeCount), comments: asNum(s.commentCount) },
      });
    }
  }
  return out;
}

/** Counters only, by video id (KOL Studio's snapshot of the videos it published). */
export async function youtubeVideoStats(execute: Execute, videoIds: string[]): Promise<Map<string, MetricValues>> {
  const details = await youtubeVideoDetails(execute, videoIds);
  return new Map([...details].map(([id, d]) => [id, d.metrics]));
}

/**
 * The channel's latest videos (newest first, at most `max`, ≤ 50) with title, publish time, duration and
 * counters: YOUTUBE_LIST_CHANNEL_VIDEOS for the ids, then one details batch.
 */
export async function listYoutubeVideos(execute: Execute, channelId: string, max = 50): Promise<{ post: AccountPost; metrics: MetricValues }[]> {
  const n = Math.max(1, Math.min(BATCH, Math.floor(max)));
  const res = await execute('YOUTUBE_LIST_CHANNEL_VIDEOS', { channelId, maxResults: n, part: 'snippet' });
  const listed = new Map<string, Record<string, unknown>>();
  for (const raw of findList(res, ['items', 'videos'])) {
    const item = asObj(raw);
    const id = youtubeIdOfItem(item);
    const kind = asStr(asObj(item.id).kind);
    if (!id || (kind && !/video/i.test(kind))) continue;
    if (!listed.has(id)) listed.set(id, asObj(item.snippet));
    if (listed.size >= n) break;
  }
  if (!listed.size) return [];
  const details = await youtubeVideoDetails(execute, [...listed.keys()], ['snippet', 'statistics', 'contentDetails']);
  const out: { post: AccountPost; metrics: MetricValues }[] = [];
  for (const [id, snippet] of listed) {
    const d = details.get(id);
    const post = d?.post ?? youtubePostOf(id, snippet, null);
    if (!post) continue;
    out.push({ post, metrics: d?.metrics ?? { ...EMPTY_METRICS } });
  }
  return out.sort((a, b) => b.post.publishedAt - a.post.publishedAt);
}

// ── Instagram ────────────────────────────────────────────────────────

const IG_MEDIA_FIELDS = 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url';

function instagramFormat(mediaType: string | null, productType: string | null): string {
  if (productType && /reels?/i.test(productType)) return 'reel';
  if (mediaType && /carousel/i.test(mediaType)) return 'carousel';
  if (mediaType && /video/i.test(mediaType)) return 'video';
  return 'image';
}

/**
 * INSTAGRAM_GET_IG_USER_MEDIA: the account's latest posts (newest first, at most `max`, ≤ 50) with likes and
 * comments as listed. Reach, views, saves and shares need the insights call per post.
 */
export async function listInstagramMedia(execute: Execute, igUserId: string, max = 50): Promise<{ post: AccountPost; metrics: MetricValues }[]> {
  const n = Math.max(1, Math.min(BATCH, Math.floor(max)));
  const res = await execute('INSTAGRAM_GET_IG_USER_MEDIA', { ig_user_id: igUserId, fields: IG_MEDIA_FIELDS, limit: n });
  const out: { post: AccountPost; metrics: MetricValues }[] = [];
  for (const raw of findList(res, ['data', 'media', 'items'])) {
    const m = asObj(raw);
    const id = asStr(m.id);
    const publishedAt = toUnix(m.timestamp);
    if (!id || publishedAt === null) continue;
    const caption = asStr(m.caption) ?? '';
    out.push({
      post: {
        externalId: id,
        title: firstLine(caption).slice(0, 120),
        caption,
        permalink: asStr(m.permalink) ?? '',
        thumbUrl: asStr(m.thumbnail_url) ?? asStr(m.media_url) ?? '',
        publishedAt,
        format: instagramFormat(asStr(m.media_type), asStr(m.media_product_type)),
        durationS: null,
      },
      metrics: { ...EMPTY_METRICS, likes: asNum(m.like_count), comments: asNum(m.comments_count) },
    });
    if (out.length >= n) break;
  }
  return out.sort((a, b) => b.post.publishedAt - a.post.publishedAt);
}

/**
 * INSTAGRAM_GET_IG_MEDIA_INSIGHTS for one post: views, reach, saved, shares (and likes, comments). An expired
 * connection or a spent budget is thrown; any other failure (insights not available for this media, missing
 * permission) returns an empty object so the listed counters are kept.
 */
export async function instagramMediaInsights(execute: Execute, mediaId: string): Promise<Partial<MetricValues>> {
  try {
    const ins = parseInsights(await execute('INSTAGRAM_GET_IG_MEDIA_INSIGHTS', { ig_media_id: mediaId, metric: ['views', 'reach', 'saved', 'shares', 'likes', 'comments'] }));
    const out: Partial<MetricValues> = {};
    if (ins.views !== undefined) out.views = ins.views;
    if (ins.reach !== undefined) out.reach = ins.reach;
    if (ins.saved !== undefined) out.saves = ins.saved;
    if (ins.shares !== undefined) out.shares = ins.shares;
    if (ins.likes !== undefined) out.likes = ins.likes;
    if (ins.comments !== undefined) out.comments = ins.comments;
    return out;
  } catch (err) {
    if (err instanceof ComposioConnectionExpiredError || err instanceof FbBudgetExceeded) throw err;
    return {};
  }
}

/** INSTAGRAM_GET_IG_MEDIA counters + insights of one post (KOL Studio's snapshot of the posts it published). */
export async function instagramMediaMetrics(execute: Execute, mediaId: string): Promise<MetricValues> {
  const media = findRecord(await execute('INSTAGRAM_GET_IG_MEDIA', { ig_media_id: mediaId, fields: 'id,like_count,comments_count,media_product_type' }), ['like_count', 'comments_count', 'id']) ?? {};
  const out: MetricValues = { ...EMPTY_METRICS, likes: asNum(media.like_count), comments: asNum(media.comments_count) };
  const ins = await instagramMediaInsights(execute, mediaId);
  return {
    ...out,
    views: ins.views ?? null,
    reach: ins.reach ?? null,
    saves: ins.saves ?? null,
    shares: ins.shares ?? null,
    likes: ins.likes ?? out.likes,
    comments: ins.comments ?? out.comments,
  };
}

export function hasAnyMetric(m: MetricValues): boolean {
  return Object.values(m).some((v) => v !== null);
}
