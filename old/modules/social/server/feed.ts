// socialFeed (contract: modules/_lib/social-feed.ts), read by learn with its own cursor.
import type { SocialFeed, SocialPost, SocialSnapshot } from '../../_lib/social-feed.js';
import type { AccountRow, PostRow, Social, StatRow } from './service.js';
import { FIXED_MILESTONES } from './types.js';

const clampLimit = (limit: number | undefined) => Math.max(1, Math.min(500, Math.floor(limit ?? 100) || 100));
const ORDER = FIXED_MILESTONES as readonly string[];

export function createSocialFeed(social: () => Social | null): SocialFeed {
  return {
    since(cursor, limit) {
      const s = social();
      const after = Math.max(0, Math.floor(cursor) || 0);
      if (!s) return { events: [], cursor: after };
      const rows = s.db.prepare('SELECT id, kind, post_id, milestone, at FROM social_feed WHERE id > ? ORDER BY id LIMIT ?').all(after, clampLimit(limit)) as
        Array<{ id: number; kind: 'published' | 'snapshot'; post_id: number; milestone: string | null; at: number }>;
      const events = rows.map((r) => ({ id: r.id, kind: r.kind, postId: r.post_id, milestone: r.milestone, at: r.at }));
      return { events, cursor: events.length ? events[events.length - 1]!.id : after };
    },
    get(postId) {
      const s = social();
      if (!s) return undefined;
      const p = s.db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as PostRow | undefined;
      if (!p) return undefined;
      const a = s.db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(p.account_id) as AccountRow | undefined;
      if (!a) return undefined;
      const stats = (s.db.prepare('SELECT * FROM social_video_stats WHERE post_id = ?').all(postId) as StatRow[])
        .filter((r) => ORDER.includes(r.milestone))
        .sort((x, y) => ORDER.indexOf(x.milestone) - ORDER.indexOf(y.milestone));
      const snapshots: SocialSnapshot[] = stats.map((r) => ({
        milestone: r.milestone, capturedAt: r.captured_at, views: r.views, likes: r.likes, comments: r.comments, shares: r.shares, saves: r.saves,
        reach: p.platform === 'youtube' ? null : r.reach, er: p.platform === 'youtube' ? null : r.er,
      }));
      const post: SocialPost = {
        id: p.id, platform: p.platform, externalId: p.external_id, accountId: a.id, account: a.handle || a.display_name, title: p.title, caption: p.caption,
        permalink: p.permalink, format: p.format, durationS: p.duration_s, publishedAt: p.published_at, snapshots,
      };
      return post;
    },
    publishedSince(sinceSec, afterId = 0, limit) {
      const s = social();
      if (!s) return [];
      return (s.db.prepare('SELECT id FROM social_posts WHERE published_at >= ? AND id > ? ORDER BY id LIMIT ?').all(sinceSec, afterId, clampLimit(limit)) as { id: number }[]).map((r) => r.id);
    },
  };
}
