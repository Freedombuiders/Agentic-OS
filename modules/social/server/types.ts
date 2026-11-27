// DTOs of the social module's API (also imported, as types, by its web pages).
import type { SocialPlatform } from '../../_lib/social-stats/types.js';

export type { SocialPlatform };

/** Đã kết nối · Hết hạn cần nối lại · Lỗi lần đọc gần nhất · Chưa kết nối · Chưa nhập khoá Composio */
export type ChannelState = 'connected' | 'expired' | 'error' | 'not-linked' | 'no-key';

export const FIXED_MILESTONES = ['1h', '6h', '24h', '3d', '7d', '28d'] as const;
export type Milestone = (typeof FIXED_MILESTONES)[number] | 'latest';

export interface SocialAccountDto {
  id: string;
  platform: SocialPlatform;
  externalId: string;
  handle: string;
  displayName: string;
  pictureUrl: string;
  status: 'ACTIVE' | 'EXPIRED' | 'ERROR';
  lastError: string;
  /** followers (Instagram) or subscribers (YouTube); null = unknown */
  followers: number | null;
  /** media count / video count */
  posts: number | null;
  /** YouTube total views; always null on Instagram */
  views: number | null;
  statsAt: number | null;
  lastSyncAt: number | null;
}

/** Where a platform's numbers come from (owner setting), and what blocks it. */
export interface ChannelSourceDto {
  id: 'composio' | 'treg';
  label: string;
  /** what this source gives and costs ('' for Composio) */
  note: string;
  /** why the channel is not being read right now (Treg not allowed, no Treg budget), or null */
  problem: string | null;
  /** where the owner fixes it */
  link: string | null;
}

export interface ChannelStatusDto {
  platform: SocialPlatform;
  label: string;
  state: ChannelState;
  /** short Vietnamese state label */
  stateText: string;
  /** what the owner should do, per state */
  help: string;
  account: SocialAccountDto | null;
  source: ChannelSourceDto;
}

export interface ChannelCardDto extends ChannelStatusDto {
  /** Instagram: median ER of the posts published in the range, at 'latest' (null = no reach, "không biết") */
  erMedian: number | null;
  /** posts published in the range */
  postsInRange: number;
}

export interface OverviewDto {
  days: number;
  composio: boolean;
  channels: ChannelCardDto[];
  /** unix seconds until which the hourly Composio budget stopped the sync, or null */
  budgetStoppedUntil: number | null;
}

export interface KpiDto {
  key: string;
  label: string;
  value: number | null;
  unit: 'count' | 'pct' | 'perWeek';
  /** where the number comes from, or why it is missing */
  note: string;
  /** change over the range (followers only), null when there is no earlier day to compare with */
  delta?: number | null;
}

export interface PostRowDto {
  id: number;
  externalId: string;
  title: string;
  permalink: string;
  thumbUrl: string;
  format: string;
  durationS: number | null;
  publishedAt: number;
  /** null when the post has no snapshot at the chosen milestone */
  capturedAt: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  /** Instagram only; YouTube has no reach (null, shown as "không biết") */
  reach: number | null;
  /** (likes + comments + shares) ÷ reach × 100; null without reach */
  er: number | null;
  /** (likes + comments) ÷ views × 100: a views-based rate, not ER */
  viewRate: number | null;
  /**
   * The row's main number (YouTube: views, Instagram: ER) divided by the channel median of the same number at the
   * same milestone. null at 'latest' (posts of different ages are not compared) or without enough posts.
   */
  vsMedian: number | null;
}

export interface ChannelPageDto extends ChannelStatusDto {
  days: number;
  milestone: Milestone;
  /** 'views' on YouTube, 'er' on Instagram */
  mainMetric: 'views' | 'er';
  /** channel median of the main metric at this milestone (same platform, same account), null at 'latest' */
  median: number | null;
  /** posts with a value at this milestone used for the median */
  medianPosts: number;
  kpis: KpiDto[];
  /** the 12 latest posts, oldest first, with their latest views (YouTube) or reach (Instagram) */
  bars: { id: number; title: string; publishedAt: number; value: number | null }[];
  rows: PostRowDto[];
  lastSyncAt: number | null;
  /** seconds until "Lấy số liệu mới" may run again (10 minutes between two) */
  refreshWaitSec: number;
  budgetStoppedUntil: number | null;
}

export interface ConnectionChoiceDto {
  id: string;
  platform: SocialPlatform;
  status: string;
  alias: string | null;
  /** the linked account using this connection, if any */
  linkedAccountId: string | null;
}

export interface ConnectionsDto {
  composio: boolean;
  connections: ConnectionChoiceDto[];
  error?: string;
}

export interface SyncSummary {
  accounts: number;
  posts: number;
  snapshots: number;
  expired: string[];
  failed: string[];
  budgetStopped: boolean;
  skipped?: 'budget' | 'running' | 'no-key';
}
