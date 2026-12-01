// Where the latest videos of a channel come from (plan §5.7.3). A source is a plug: Dream 100 asks the first source that
// supports a platform, so a new provider (a pay-per-call gateway such as Treg, yt-dlp, …) is one more ChannelSource and
// nothing else changes. Paid sources go through the shared spend ledger (spend.ts) themselves and report the charge.
//
// Built in:
//   rss    YouTube channels through the public RSS feed: free, views (and likes) only, last 15 videos.
//   apify  TikTok, Instagram, Facebook through Apify actors: paid, reserved before each run, capped at the reservation.
//   treg   TikTok, Instagram, YouTube through pinned Treg endpoints (treg-source.ts): paid per call, same ledger.
//   none   anything else: says plainly that there is no source yet.
import type { DB } from '../../../src/core/db.js';
import type { RotationStore } from './apify.js';
import { runApifyBudgeted } from './apify-spend.js';
import { num, obj, pick, str, toIso } from './parse.js';
import type { Charge } from './spend.js';
import { parseYoutubeFeed, resolveYoutubeChannelId } from './youtube.js';

export type ChannelPlatform = 'youtube' | 'tiktok' | 'douyin' | 'facebook' | 'instagram' | 'threads' | 'web';

export interface ChannelRef {
  platform: ChannelPlatform;
  /** normalised channel link */
  url: string;
  /** @handle without the @, or the last path segment */
  handle: string;
}

/** One video of a channel with its public numbers at `capturedAt` (null = the source does not give it). */
export interface ChannelVideo {
  nativeId: string;
  url: string;
  title: string | null;
  postedAt: number | null;
  /** postedAt was worked out from a relative time ("10 days ago"): keep an earlier reading of it */
  postedApprox?: boolean;
  durationS: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  /** cover image (https), when the source gives one */
  thumbnail?: string | null;
}

export interface ListResult {
  videos: ChannelVideo[];
  /** what this call counted in the spend ledger; null for a free source */
  charge: Charge | null;
}

export interface ChannelSource {
  /** 'rss' | 'apify' | 'treg' | 'none' (stored on the channel as `lay_bang`) */
  id: string;
  /** Vietnamese name for the screens */
  label: string;
  /** true when a call costs money (it then goes through the spend ledger) */
  paid: boolean;
  supports(platform: ChannelPlatform): boolean;
  /** The latest videos of a channel, newest first, at most `limit`. Throws with a Vietnamese message on failure. */
  listRecent(channel: ChannelRef, limit: number, signal?: AbortSignal): Promise<ListResult>;
}

/** No source can read this channel (yet). */
export class SourceUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SourceUnavailableError';
  }
}

const ms = (v: unknown): number | null => {
  const iso = toIso(v);
  return iso ? Date.parse(iso) : null;
};
const n = (v: unknown): number | null => num(v) ?? null;
/** Only https image links are kept (they are shown as <img src>). */
export const httpsUrl = (v: string | undefined | null): string | null => (v && /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null);
/** `{ thumbnail }` when there is a usable cover, else nothing (rows stay as they were without one). */
export const cover = (v: string | undefined | null): { thumbnail?: string } => {
  const u = httpsUrl(v);
  return u ? { thumbnail: u } : {};
};

// ── rss (YouTube) ──────────────────────────────────────────────────────

export function createRssSource(opts: { fetchImpl?: typeof fetch } = {}): ChannelSource {
  const f = opts.fetchImpl ?? fetch;
  return {
    id: 'rss',
    label: 'RSS YouTube (miễn phí)',
    paid: false,
    supports: (p) => p === 'youtube',
    async listRecent(channel, limit, signal) {
      const id = await resolveYoutubeChannelId(channel.url, f, signal);
      if (!id) throw new Error('Không tìm ra Channel ID của kênh YouTube này.');
      const res = await f(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(id)}`, { signal, headers: { Accept: 'application/atom+xml,*/*' } });
      if (!res.ok) throw new Error(`YouTube RSS trả lỗi HTTP ${res.status}.`);
      const videos = parseYoutubeFeed(await res.text()).slice(0, limit).map((v): ChannelVideo => ({
        nativeId: v.nativeId, url: v.url, title: v.title || null, postedAt: v.postedAt, durationS: null,
        views: v.views, likes: v.likes, comments: null, shares: null, saves: null, ...cover(v.thumbnail),
      }));
      return { videos, charge: null };
    },
  };
}

// ── apify (TikTok, Instagram, Facebook) ────────────────────────────────

export const CHANNEL_ACTORS = {
  tiktok: 'clockworks/tiktok-scraper',
  instagram: 'apify/instagram-scraper',
  facebook: 'apify/facebook-posts-scraper',
} as const;

type ApifyPlatform = keyof typeof CHANNEL_ACTORS;

/** Actor input asking for the `limit` latest videos of one channel, nothing downloaded. */
export function actorInput(channel: ChannelRef, limit: number): Record<string, unknown> {
  switch (channel.platform) {
    case 'tiktok':
      return {
        profiles: [channel.handle], resultsPerPage: limit, profileScrapeSections: ['videos'], profileSorting: 'latest', excludePinnedPosts: true,
        shouldDownloadVideos: false, shouldDownloadCovers: false, shouldDownloadSubtitles: false, shouldDownloadSlideshowImages: false,
      };
    case 'instagram':
      return { directUrls: [channel.url], resultsType: 'posts', resultsLimit: limit, addParentData: false };
    case 'facebook':
      return { startUrls: [{ url: channel.url }], resultsLimit: limit };
    default:
      throw new SourceUnavailableError('Apify không đọc nền tảng này.');
  }
}

/** One dataset row → ChannelVideo, or null when it is not a video of the channel. */
export function mapActorItem(platform: ChannelPlatform, raw: unknown): ChannelVideo | null {
  const o = obj(raw);
  if (platform === 'tiktok') {
    const url = str(pick(o, 'webVideoUrl', 'url'));
    const id = str(pick(o, 'id', 'videoId'));
    if (!url || !id) return null;
    return {
      nativeId: id, url, title: str(o.text) ?? null, postedAt: ms(pick(o, 'createTimeISO', 'createTime')), durationS: n(obj(o.videoMeta).duration),
      views: n(o.playCount), likes: n(o.diggCount), comments: n(o.commentCount), shares: n(o.shareCount), saves: n(o.collectCount),
      ...cover(str(pick(obj(o.videoMeta), 'coverUrl', 'originalCoverUrl'))),
    };
  }
  if (platform === 'instagram') {
    const isVideo = /video|clips/i.test(String(o.type ?? '')) || /clips/i.test(String(o.productType ?? '')) || o.videoViewCount !== undefined || o.videoPlayCount !== undefined;
    const url = str(o.url);
    const id = str(pick(o, 'shortCode', 'id'));
    if (!isVideo || !url || !id) return null;
    return {
      nativeId: id, url, title: str(o.caption) ?? null, postedAt: ms(o.timestamp), durationS: n(o.videoDuration),
      views: n(pick(o, 'videoPlayCount', 'videoViewCount')), likes: n(o.likesCount), comments: n(o.commentsCount), shares: null, saves: null,
      ...cover(str(o.displayUrl)),
    };
  }
  if (platform === 'facebook') {
    const url = str(pick(o, 'url', 'postUrl'));
    const id = str(pick(o, 'postId', 'id'));
    if (!url || !id) return null;
    const media = Array.isArray(o.media) ? o.media : [];
    const isVideo = media.some((m) => /video/i.test(String(obj(m).__typename ?? obj(m).type ?? ''))) || num(pick(o, 'viewsCount', 'videoViewCount')) !== undefined;
    if (!isVideo) return null;
    return {
      nativeId: id, url, title: str(o.text) ?? null, postedAt: ms(pick(o, 'time', 'timestamp')), durationS: null,
      views: n(pick(o, 'viewsCount', 'videoViewCount', 'playCount')), likes: n(pick(o, 'likes', 'likesCount')), comments: n(pick(o, 'comments', 'commentsCount')),
      shares: n(pick(o, 'shares', 'sharesCount')), saves: null,
    };
  }
  return null;
}

export interface ApifySourceOptions {
  db: DB;
  /** module recorded in the spend ledger */
  module: string;
  /** stored tokens, read on every call (the owner may change them) */
  tokens: () => string[];
  /** monthly Apify budget of the module; null = no budget */
  budgetUsd: () => number | null;
  /** held per run, and the most Apify is asked to charge for it */
  reserveUsd: () => number;
  fetchImpl?: typeof fetch;
  store?: RotationStore;
  pollMs?: number;
  /** how long one run may take before it is aborted on Apify (default 5 minutes) */
  maxWaitMs?: number;
  log?: (line: string) => void;
}

export function createApifySource(o: ApifySourceOptions): ChannelSource {
  return {
    id: 'apify',
    label: 'Apify (trả phí)',
    paid: true,
    supports: (p) => p in CHANNEL_ACTORS,
    async listRecent(channel, limit, signal) {
      const actor = CHANNEL_ACTORS[channel.platform as ApifyPlatform];
      if (!actor) throw new SourceUnavailableError('Apify không đọc nền tảng này.');
      const tokens = o.tokens();
      if (!tokens.length) throw new SourceUnavailableError('Chưa có Apify token. Thêm ở Kết nối › Apify.');
      let charge: Charge | null = null;
      const r = await runApifyBudgeted(actor, actorInput(channel, limit), {
        db: o.db, module: o.module, purpose: `quét kênh ${channel.platform} @${channel.handle}`,
        reserveUsd: o.reserveUsd(), budgetUsd: o.budgetUsd(), capAtReserve: true,
        tokens, store: o.store, fetchImpl: o.fetchImpl, signal, pollMs: o.pollMs, maxWaitMs: o.maxWaitMs ?? 5 * 60_000,
        limit: limit * 2, maxItems: limit, onSwitch: o.log,
        onCharge: (c) => { charge = c; },
      }).catch((e) => {
        // the charge is recorded before the error travels on
        throw Object.assign(e instanceof Error ? e : new Error(String(e)), { charge });
      });
      const videos = r.items.map((x) => mapActorItem(channel.platform, x)).filter((v): v is ChannelVideo => !!v).slice(0, limit);
      return { videos, charge };
    },
  };
}

// ── none ───────────────────────────────────────────────────────────────

export const noneSource: ChannelSource = {
  id: 'none',
  label: 'Chưa có nguồn',
  paid: false,
  supports: () => true,
  async listRecent(channel) {
    throw new SourceUnavailableError(`Chưa có nguồn nào đọc được kênh ${channel.platform === 'web' ? 'trang web' : channel.platform} tự động. Vẫn dán link video tay được.`);
  },
};

/** The first source that reads this platform (the list ends with `noneSource`). */
export function pickSource(sources: readonly ChannelSource[], platform: ChannelPlatform): ChannelSource {
  return sources.find((s) => s.supports(platform)) ?? noneSource;
}
