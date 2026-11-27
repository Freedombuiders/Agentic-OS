/**
 * Contract of the social module's durable feed (provided as `socialFeed`; another module reads it through
 * `ctx.modules.get('social')`). Same pattern as marketing's contentFeed: module events are not used (the SDK
 * prefixes event names with the listener's module id, and in-memory events are lost on restart). The feed is a
 * table; a consumer keeps its own cursor and calls `since(cursor)` at start and on each pass.
 */
import type { SocialPlatform } from './social-stats/types.js';

export interface SocialFeedEvent {
  /** Increasing; pass the last one seen (or the returned `cursor`) to the next `since`. */
  id: number;
  /** 'published': the post was first seen in the account's listing. 'snapshot': a fixed milestone was measured. */
  kind: 'published' | 'snapshot';
  postId: number;
  /** 1h|6h|24h|3d|7d|28d for 'snapshot'; null for 'published' */
  milestone: string | null;
  at: number;
}

export interface SocialFeedPage {
  events: SocialFeedEvent[];
  cursor: number;
}

/** Numbers of one post at one milestone. null = the platform did not return it (never 0 for unknown). */
export interface SocialSnapshot {
  milestone: string;
  capturedAt: number;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  /** Instagram only; always null on YouTube (no reach) */
  reach: number | null;
  /** (likes + comments + shares) ÷ reach × 100 by marketing's metric function; null without reach (always on YouTube) */
  er: number | null;
}

export interface SocialPost {
  id: number;
  platform: SocialPlatform;
  /** YouTube video id / Instagram media id */
  externalId: string;
  accountId: string;
  /** '@handle' of the channel */
  account: string;
  title: string;
  caption: string;
  permalink: string;
  /** YouTube: 'video'; Instagram: 'reel' | 'image' | 'carousel' | 'video' */
  format: string;
  durationS: number | null;
  publishedAt: number;
  /** fixed milestones only, in time order ('latest' is never compared) */
  snapshots: SocialSnapshot[];
}

export interface SocialFeed {
  /** Events after `cursor` (0 = from the start), oldest first, at most `limit` (1–500, default 100). */
  since(cursor: number, limit?: number): SocialFeedPage;
  /** The post now, or undefined when its channel was unlinked. */
  get(postId: number): SocialPost | undefined;
  /** Ids of posts published at or after `sinceSec`, id > `afterId`, ascending, at most `limit` (backfill). */
  publishedSince(sinceSec: number, afterId?: number, limit?: number): number[];
}
