/** The platforms this library reads beyond Facebook. */
export type SocialPlatform = 'instagram' | 'youtube';

export const SOCIAL_PLATFORMS: readonly SocialPlatform[] = ['youtube', 'instagram'];

export const SOCIAL_PLATFORM_LABEL: Record<SocialPlatform, string> = { youtube: 'YouTube', instagram: 'Instagram' };

/** Composio connected account to act as. */
export interface ExecTarget {
  /** Composio connected account id */
  connectionId: string;
  /** Composio user_id owning that connection */
  entityId: string;
}

/**
 * Runs one Composio tool for an account the caller already chose and returns the tool's `data`. Throws the typed
 * Composio errors (expired connection, rate limit, budget) or a plain Error.
 */
export type Execute = (slug: string, args: Record<string, unknown>) => Promise<unknown>;

/** Counters of one post at one moment. null = the platform did not return it (never 0 for unknown). */
export interface MetricValues {
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  /** Instagram insights only; YouTube has no reach */
  reach: number | null;
}

export const EMPTY_METRICS: MetricValues = { views: null, likes: null, comments: null, shares: null, saves: null, reach: null };

/** One video or post of the account, as the platform lists it. */
export interface AccountPost {
  /** YouTube video id / Instagram media id */
  externalId: string;
  title: string;
  caption: string;
  permalink: string;
  thumbUrl: string;
  /** unix seconds */
  publishedAt: number;
  /** publishedAt was worked out from a relative time ("10 days ago"): an earlier stored value is kept */
  publishedApprox?: boolean;
  /** YouTube: 'video' | 'short' (unknown → 'video'); Instagram: 'reel' | 'image' | 'carousel' | 'video' */
  format: string;
  /** seconds, when the platform returned it */
  durationS: number | null;
}
