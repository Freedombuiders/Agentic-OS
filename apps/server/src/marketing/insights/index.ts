// Số đo bài qua Composio: đọc từ DB (đồng bộ). Phần ghi nằm ở sync.ts.
import type { MktPostMetrics } from '@aios/shared';
import type { ServerContext } from '../../context.js';

export interface PostMedia { isVertical: boolean; lengthS: number | null }

const CHUNK = 400;
const chunks = <T>(a: T[]): T[][] => { const o: T[][] = []; for (let i = 0; i < a.length; i += CHUNK) o.push(a.slice(i, i + CHUNK)); return o; };

interface SnapRow {
  post_id: string; captured_at: string; age_hours: number | null;
  views: number | null; reach: number | null; reactions: number | null; comments: number | null; shares: number | null;
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function gradeOf(outlier: number | null): 'A' | 'B' | 'C' | null {
  if (outlier === null) return null;
  return outlier >= 3 ? 'A' : outlier < 1 / 3 ? 'C' : 'B';
}

/** Lần chụp dùng để so sánh: mới nhất có tuổi ≥ 72 giờ, không có thì mới nhất. snaps đã xếp theo captured_at tăng dần. */
function referenceViews(snaps: SnapRow[]): number | null {
  const mature = [...snaps].reverse().find((s) => (s.age_hours ?? 0) >= 72 && s.views !== null);
  if (mature) return mature.views;
  return [...snaps].reverse().find((s) => s.views !== null)?.views ?? null;
}

export async function metricsFor(ctx: ServerContext, postIds: string[]): Promise<Map<string, MktPostMetrics>> {
  const out = new Map<string, MktPostMetrics>();
  if (!postIds.length) return out;
  const db = ctx.db;

  const latest = new Map<string, SnapRow>();
  for (const part of chunks(postIds)) {
    const rows = (await db.prepare(
          `SELECT post_id, captured_at, age_hours, views, reach, reactions, comments, shares FROM mkt_post_metrics
       WHERE post_id IN (${part.map(() => '?').join(',')}) ORDER BY captured_at ASC`,
        ).all(...part)) as SnapRow[];
    for (const r of rows) latest.set(r.post_id, r);
  }
  if (!latest.size) return out;

  // Kênh + định dạng + thời điểm của các bài cần tính, và toàn bộ bài cùng kênh để lấy mẫu so sánh.
  const info = new Map<string, { channel: string; sort: string; vertical: number | null }>();
  for (const part of chunks([...latest.keys()])) {
    const rows = (await db.prepare(
          `SELECT p.id, p.channel_id, p.sort_at, m.is_vertical FROM mkt_posts p LEFT JOIN mkt_post_media m ON m.post_id = p.id
       WHERE p.id IN (${part.map(() => '?').join(',')})`,
        ).all(...part)) as { id: string; channel_id: string; sort_at: string; is_vertical: number | null }[];
    for (const r of rows) info.set(r.id, { channel: r.channel_id, sort: r.sort_at, vertical: r.is_vertical });
  }
  const channelCache = new Map<string, { id: string; sort: string; vertical: number; ref: number }[]>();
  const pool = async (channel: string) => {
    let hit = channelCache.get(channel);
    if (hit) return hit;
    const posts = (await db.prepare(
          `SELECT p.id, p.sort_at, m.is_vertical FROM mkt_posts p JOIN mkt_post_media m ON m.post_id = p.id
       WHERE p.channel_id = ? AND EXISTS (SELECT 1 FROM mkt_post_metrics x WHERE x.post_id = p.id) ORDER BY p.sort_at DESC`,
        ).all(channel)) as { id: string; sort_at: string; is_vertical: number }[];
    hit = [];
    const snapStmt = db.prepare('SELECT post_id, captured_at, age_hours, views, reach, reactions, comments, shares FROM mkt_post_metrics WHERE post_id = ? ORDER BY captured_at ASC');
    for (const p of posts) {
      const ref = referenceViews((await snapStmt.all(p.id)) as SnapRow[]);
      if (ref !== null) hit.push({ id: p.id, sort: p.sort_at, vertical: p.is_vertical, ref });
    }
    channelCache.set(channel, hit);
    return hit;
  };

  for (const [id, s] of latest) {
    let outlier: number | null = null;
    const i = info.get(id);
    if (i && i.vertical !== null && s.views !== null) {
      const prev = (await pool(i.channel)).filter((x) => x.id !== id && x.vertical === i.vertical && x.sort < i.sort).slice(0, 30);
      if (prev.length >= 5) {
        const med = median(prev.map((x) => x.ref));
        if (med > 0) outlier = s.views / med;
      }
    }
    out.set(id, {
      views: s.views, reach: s.reach, reactions: s.reactions, comments: s.comments, shares: s.shares,
      capturedAt: s.captured_at, ageHours: s.age_hours, outlier, grade: gradeOf(outlier),
    });
  }
  return out;
}

export async function mediaFor(ctx: ServerContext, postIds: string[]): Promise<Map<string, PostMedia>> {
  const out = new Map<string, PostMedia>();
  for (const part of chunks(postIds)) {
    const rows = (await ctx.db.prepare(
          `SELECT post_id, is_vertical, length_s FROM mkt_post_media WHERE post_id IN (${part.map(() => '?').join(',')})`,
        ).all(...part)) as { post_id: string; is_vertical: number; length_s: number | null }[];
    for (const r of rows) out.set(r.post_id, { isVertical: !!r.is_vertical, lengthS: r.length_s });
  }
  return out;
}
