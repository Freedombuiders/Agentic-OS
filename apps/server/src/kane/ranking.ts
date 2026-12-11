// Mức nền riêng của từng kênh: bài của kênh nào so với chính kênh đó, không so chéo nền tảng.
import type { ServerContext } from '../context.js';

export const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export const BASELINE_MIN_POSTS = 5;
export const BASELINE_WINDOW = 30;

/**
 * Mức nền của kênh = trung vị d7 của 30 bài Kane đã đăng gần nhất của kênh (cần ≥ 5, bỏ bài excludeJobId);
 * chưa đủ thì dùng trung vị lượt xem 7 ngày của bài đồng bộ (mkt_post_metrics, mốc '7d') khi ≥ 5; không thì null.
 */
export async function channelBaseline(ctx: ServerContext, channelId: string, excludeJobId = ''): Promise<number | null> {
  const own = ((await ctx.db.prepare(
      "SELECT d7 FROM kane_publications WHERE channel_id = ? AND status = 'posted' AND d7 IS NOT NULL AND job_id != ? ORDER BY posted_at DESC LIMIT ?",
    ).all(channelId, excludeJobId, BASELINE_WINDOW)) as { d7: number }[]).map((r) => r.d7);
  if (own.length >= BASELINE_MIN_POSTS) return median(own);
  const synced = (await ctx.db.prepare(
      `SELECT p.id, m.views FROM mkt_posts p JOIN mkt_post_metrics m ON m.post_id = p.id
      WHERE p.channel_id = ? AND m.milestone = '7d' AND m.views IS NOT NULL ORDER BY p.sort_at DESC, m.captured_at DESC`,
    ).all(channelId)) as { id: string; views: number }[];
  const seen = new Set<string>();
  const views: number[] = [];
  for (const r of synced) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    views.push(r.views);
    if (views.length >= BASELINE_WINDOW) break;
  }
  return views.length >= BASELINE_MIN_POSTS ? median(views) : null;
}
