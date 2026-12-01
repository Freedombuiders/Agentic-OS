// "Video nổi bật" grid: every tracked video of the active channels with its ratio to the channel's same-age median,
// filtered and sorted for the owner, plus the four numbers on top of the page. Titles from the network are display
// data only (they never reach a prompt).
import type { ModuleContext } from '../../../src/modules/sdk.js';
import { monthSpent } from '../../_lib/collect/spend.js';

export type FeedSort = 'ratio' | 'newest' | 'views';

export interface FeedQuery {
  platform?: string | null;
  /** 0 = every video, also those without a ratio yet */
  minRatio?: number;
  /** posted within this many days; 0 = any time */
  days?: number;
  sort?: FeedSort;
  q?: string | null;
  limit?: number;
}

export interface FeedItem {
  id: string;
  channel_id: string;
  channel_handle: string;
  platform: string;
  url: string;
  title: string | null;
  thumbnail: string | null;
  posted_at: number | null;
  duration_s: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  ratio: number | null;
  median_views: number | null;
  age_bucket: string | null;
  picked_day: string | null;
  analysis_id: string | null;
  analysis_status: string | null;
}

export interface FeedKpis {
  channels: number;
  maxChannels: number;
  new24h: number;
  outliers7d: number;
  strong7d: number;
  spentUsd: number;
}

const DAY = 86_400_000;

/** YouTube serves a cover for every video id; other platforms only when the scan stored one. */
export function coverOf(platform: string, nativeId: string, stored: string | null): string | null {
  if (stored) return stored;
  if (platform === 'youtube' && /^[\w-]{6,20}$/.test(nativeId)) return `https://i.ytimg.com/vi/${nativeId}/hqdefault.jpg`;
  return null;
}

export function listFeed(ctx: Pick<ModuleContext, 'db'>, q: FeedQuery, now = Date.now()): FeedItem[] {
  const where = ["c.status = 'active'"];
  const args: (string | number)[] = [];
  if (q.platform && q.platform !== 'all') { where.push('c.platform = ?'); args.push(q.platform); }
  if (q.minRatio && q.minRatio > 0) { where.push('t.ratio >= ?'); args.push(q.minRatio); }
  if (q.days && q.days > 0) { where.push('t.posted_at >= ?'); args.push(now - q.days * DAY); }
  const text = q.q?.trim().toLowerCase();
  if (text) { where.push('(lower(COALESCE(t.title, \'\')) LIKE ? OR lower(c.handle) LIKE ?)'); args.push(`%${text}%`, `%${text}%`); }
  const order = q.sort === 'newest' ? 't.posted_at DESC' : q.sort === 'views' ? 'COALESCE(t.views, -1) DESC' : 'COALESCE(t.ratio, -1) DESC, t.posted_at DESC';
  const limit = Math.min(Math.max(Math.round(q.limit ?? 120), 1), 300);
  const rows = ctx.db.prepare(`SELECT t.id, t.channel_id, c.handle AS channel_handle, c.platform, t.native_id, t.url, t.title, t.thumbnail, t.posted_at, t.duration_s,
                                      t.views, t.likes, t.comments, t.shares, t.saves, t.ratio, t.median_views, t.age_bucket, t.picked_day, t.analysis_id,
                                      v.status AS analysis_status
                               FROM dream_tracked t JOIN dream_channels c ON c.id = t.channel_id LEFT JOIN dream_videos v ON v.id = t.analysis_id
                               WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${limit}`).all(...args) as Array<FeedItem & { native_id: string }>;
  return rows.map(({ native_id, ...r }) => ({ ...r, thumbnail: coverOf(r.platform, native_id, r.thumbnail) }));
}

export function feedKpis(ctx: Pick<ModuleContext, 'db'>, opts: { threshold: number; maxChannels: number }, now = Date.now()): FeedKpis {
  const one = (sql: string, ...a: (string | number)[]) => (ctx.db.prepare(sql).get(...a) as { n: number }).n;
  const active = "JOIN dream_channels c ON c.id = t.channel_id AND c.status = 'active'";
  return {
    channels: one("SELECT COUNT(*) AS n FROM dream_channels WHERE status = 'active'"),
    maxChannels: opts.maxChannels,
    new24h: one(`SELECT COUNT(*) AS n FROM dream_tracked t ${active} WHERE t.first_seen_at >= ?`, now - DAY),
    outliers7d: one(`SELECT COUNT(*) AS n FROM dream_tracked t ${active} WHERE t.ratio >= ? AND t.posted_at >= ?`, opts.threshold, now - 7 * DAY),
    strong7d: one(`SELECT COUNT(*) AS n FROM dream_tracked t ${active} WHERE t.ratio >= ? AND t.posted_at >= ?`, Math.max(5, opts.threshold), now - 7 * DAY),
    spentUsd: Math.round((monthSpent(ctx.db, { provider: 'apify', module: 'dream' }) + monthSpent(ctx.db, { provider: 'treg', module: 'dream' })) * 100) / 100,
  };
}
