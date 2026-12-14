// Đọc dữ liệu thô của một kênh (bài + ảnh chụp số đo + số đo phụ + phân tích) thành PostFact để các hàm thuần tính toán.
import type { ServerContext } from '../../context.js';
import { milestoneFor } from '../../learn/format.js';
import { seqMap } from "../../lib/seq.js";

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
export const TZ = 'Asia/Ho_Chi_Minh';

export interface Snap {
  capturedAt: string; ageHours: number | null; milestone: string | null;
  views: number | null; reach: number | null; reactions: number | null; comments: number | null; shares: number | null;
}
export interface Extra { clicks: number | null; views3s: number | null; avgWatchS: number | null; plays: number | null; follows: number | null }
export interface PostFact {
  id: string; title: string; postType: string | null; permalink: string | null; thumb: string | null; publishedAt: string;
  vertical: boolean | null; lengthS: number | null; mediaCount: number | null;
  snaps: Snap[]; extra: Extra | null;
  pillar: number | null; hookType: string | null; formula: string | null;
  /** Mẫu số của ER: 'reach' (Facebook, Instagram) hoặc 'views' (YouTube, không có reach). */
  erBase?: 'reach' | 'views';
}

export type Format = 'reel' | 'video' | 'photo' | 'text' | 'link' | 'album';
export function formatOf(p: Pick<PostFact, 'postType' | 'permalink' | 'vertical' | 'lengthS' | 'mediaCount'>): Format {
  const t = (p.postType ?? '').toLowerCase();
  if (t === 'reel' || /\/reel\//.test(p.permalink ?? '')) return 'reel';
  if (t === 'video') return 'video';
  if (t === 'link') return 'link';
  if (t === 'album' || t === 'carousel' || (t === 'photo' && (p.mediaCount ?? 0) > 1)) return 'album';
  if (t === 'photo' || t === 'image') return 'photo';
  if (p.lengthS && p.lengthS > 0) return p.vertical ? 'reel' : 'video';
  if ((p.mediaCount ?? 0) > 1) return 'album';
  if ((p.mediaCount ?? 0) === 1) return 'photo';
  return 'text';
}

export const interactions = (s: Snap | null): number | null => {
  if (!s) return null;
  if (s.reactions === null && s.comments === null && s.shares === null) return null;
  return (s.reactions ?? 0) + (s.comments ?? 0) + (s.shares ?? 0);
};
/** ER % = (phản ứng + bình luận + chia sẻ) / reach × 100; null khi thiếu reach. YouTube: chia cho lượt xem (base = 'views'). */
export const erOf = (s: Snap | null, base: 'reach' | 'views' = 'reach'): number | null => {
  const i = interactions(s);
  const d = s ? s[base] : null;
  return s && i !== null && d !== null && d > 0 ? (i / d) * 100 : null;
};

/**
 * Ảnh chụp "đúng mốc": tuổi bài lúc chụp vẫn nằm trong khoảng của mốc ghi trên ảnh (xem milestoneFor). Ảnh chụp lần đầu thấy một
 * bài đã cũ (số cộng dồn cả đời, gắn mốc cuối) không đạt, nên không dùng để so kỳ này với kỳ trước.
 */
export function onTimeSnap(s: Snap): boolean {
  return s.milestone !== null && s.ageHours !== null && milestoneFor(s.ageHours) === s.milestone;
}
export const hasOnTimeSnap = (p: PostFact): boolean => p.snaps.some(onTimeSnap);

/** Ảnh chụp dùng để so sánh: mới nhất đã ≥24 giờ tuổi, không có thì mới nhất. */
export function refSnap(p: PostFact): Snap | null {
  const mature = [...p.snaps].reverse().find((s) => (s.ageHours ?? 0) >= 24);
  return mature ?? p.snaps[p.snaps.length - 1] ?? null;
}
export const latestSnap = (p: PostFact): Snap | null => p.snaps[p.snaps.length - 1] ?? null;
export const milestoneSnap = (p: PostFact, m: string): Snap | null => [...p.snaps].reverse().find((s) => s.milestone === m) ?? null;

export async function loadFacts(ctx: ServerContext, channelId: string, fromIso: string, toIso: string): Promise<PostFact[]> {
  const db = ctx.db;
  const posts = (await db.prepare(
      `SELECT p.id, p.title, p.text, p.post_type, p.permalink, p.thumbnail_url, p.published_at, p.media_count, m.is_vertical, m.length_s
     FROM mkt_posts p LEFT JOIN mkt_post_media m ON m.post_id = p.id
     WHERE p.channel_id = ? AND p.status NOT IN ('scheduled','draft') AND p.published_at IS NOT NULL AND p.published_at >= ? AND p.published_at < ?
     ORDER BY p.published_at`,
    ).all(channelId, fromIso, toIso)) as Array<{ id: string; title: string | null; text: string; post_type: string | null; permalink: string | null; thumbnail_url: string | null; published_at: string; media_count: number | null; is_vertical: number | null; length_s: number | null }>;
  const snapStmt = db.prepare('SELECT captured_at, age_hours, milestone, views, reach, reactions, comments, shares FROM mkt_post_metrics WHERE post_id = ? ORDER BY captured_at ASC');
  const extraStmt = db.prepare('SELECT clicks, views_3s, avg_watch_s, plays, follows FROM mkt_post_metrics_extra WHERE post_id = ? ORDER BY captured_at DESC');
  const anStmt = db.prepare("SELECT pillar, hook_type, formula FROM mkt_post_analysis WHERE post_id = ? AND status = 'done'");
  return await seqMap(posts, async (p) => {
        const snaps = ((await snapStmt.all(p.id)) as Array<Record<string, any>>).map((r) => ({
          capturedAt: r.captured_at, ageHours: r.age_hours, milestone: r.milestone, views: r.views, reach: r.reach, reactions: r.reactions, comments: r.comments, shares: r.shares,
        })) as Snap[];
        // Mỗi cột lấy giá trị khác null gần nhất (một lần chụp có thể chỉ đo được một phần).
        const ex = (await extraStmt.all(p.id)) as Array<{ clicks: number | null; views_3s: number | null; avg_watch_s: number | null; plays: number | null; follows: number | null }>;
        const pick = <K extends keyof (typeof ex)[number]>(k: K): number | null => ex.find((r) => r[k] !== null)?.[k] ?? null;
        const extraV: Extra = { clicks: pick('clicks'), views3s: pick('views_3s'), avgWatchS: pick('avg_watch_s'), plays: pick('plays'), follows: pick('follows') };
        const extra: Extra | null = Object.values(extraV).some((v) => v !== null) ? extraV : null;
        const an = (await anStmt.get(p.id)) as { pillar: number | null; hook_type: string | null; formula: string | null } | undefined;
        const firstLine = (p.text ?? '').split('\n').find((l) => l.trim())?.trim() ?? '';
        return {
          id: p.id, title: (p.title?.trim() || firstLine).slice(0, 90), postType: p.post_type, permalink: p.permalink, thumb: p.thumbnail_url,
          publishedAt: p.published_at, vertical: p.is_vertical === null ? null : !!p.is_vertical, lengthS: p.length_s, mediaCount: p.media_count,
          erBase: channelId.startsWith('youtube:') ? 'views' : 'reach',
          snaps, extra, pillar: an?.pillar ?? null, hookType: an?.hook_type ?? null, formula: an?.formula ?? null,
        };
      });
}

/** Ngày, thứ (0 = Thứ Hai), giờ theo múi giờ `tz`. */
export function localParts(iso: string | number | Date, tz = TZ): { day: string; weekday: number; hour: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((x) => x.type === t)?.value ?? '';
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(g('weekday'));
  return { day: `${g('year')}-${g('month')}-${g('day')}`, weekday: wd, hour: Number(g('hour')) };
}
