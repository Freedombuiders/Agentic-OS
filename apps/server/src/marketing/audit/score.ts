// Chấm điểm vượt nền cho từng bài (docs/CONTENT-AUDIT.md §2): số đo cùng tuổi, ước lượng trưởng thành, mức nền trượt, thang log.
import { formatOf, median, type PostFact, type Snap } from '../channel/data.js';

export const REF_AGE_H = 72;
export const MATURE_AGE_H = 28 * 24;
export type MediaClass = 'video' | 'static';
type Metric = 'views' | 'reach';

export function mediaClassOf(p: PostFact): MediaClass {
  const f = formatOf(p);
  return f === 'reel' || f === 'video' || p.erBase === 'views' ? 'video' : 'static';
}

export function metricOf(p: PostFact): Metric {
  const has = (m: Metric) => p.snaps.some((s) => s[m] !== null);
  if (mediaClassOf(p) === 'video') return has('views') ? 'views' : 'reach';
  return has('reach') ? 'reach' : 'views';
}

/** Ảnh chụp dùng được: có tuổi dương và có số đo, xếp theo tuổi tăng dần. */
function usable(snaps: Snap[], metric: Metric): Array<{ a: number; v: number }> {
  return snaps
    .filter((s) => s.ageHours !== null && s.ageHours > 0 && s[metric] !== null)
    .map((s) => ({ a: s.ageHours as number, v: s[metric] as number }))
    .sort((x, y) => x.a - y.a);
}

/** Giá trị ở tuổi T: ảnh chụp gần T nhất trong [0,8T; 1,5T], không có thì nội suy theo log thời gian giữa hai ảnh kẹp T. */
export function valueAt(snaps: Snap[], ageH: number, metric: Metric): number | null {
  const u = usable(snaps, metric);
  const inWin = u.filter((x) => x.a >= 0.8 * ageH && x.a <= 1.5 * ageH);
  if (inWin.length) return inWin.reduce((b, x) => (Math.abs(x.a - ageH) < Math.abs(b.a - ageH) ? x : b)).v;
  const lo = [...u].reverse().find((x) => x.a < ageH);
  const hi = u.find((x) => x.a > ageH);
  if (!lo || !hi) return null;
  const t = (Math.log(ageH) - Math.log(lo.a)) / (Math.log(hi.a) - Math.log(lo.a));
  return lo.v + (hi.v - lo.v) * t;
}

/** Mức trưởng thành: ảnh chụp mới nhất có tuổi ≥ 28 ngày. */
export function matureValue(snaps: Snap[], metric: Metric): number | null {
  const u = usable(snaps, metric).filter((x) => x.a >= MATURE_AGE_H);
  return u.length ? u[u.length - 1]!.v : null;
}

/** Hệ số tăng trưởng g = trung vị (trưởng thành ÷ giá trị ở tuổi `ageH`, mặc định 72h); cần ≥ 5 bài có cả hai. */
export function growthFactor(facts: PostFact[], ageH: number = REF_AGE_H): number | null {
  const rs: number[] = [];
  for (const p of facts) {
    const m = metricOf(p);
    const mv = matureValue(p.snaps, m);
    const rv = valueAt(p.snaps, ageH, m);
    if (mv !== null && rv !== null && mv > 0 && rv > 0) rs.push(mv / rv);
  }
  return rs.length >= 5 ? median(rs) : null;
}

/**
 * Đường tăng trưởng đến mức trưởng thành: mốc 72h và 7 ngày, học từ dữ liệu (kênh → gộp mọi kênh), thiếu thì dùng giá trị mặc định.
 * Mặc định lấy từ dữ liệu thật 03/12/2026: bài Facebook gần như ngừng tăng sau 7 ngày (5 cặp 7d→28d, tỷ lệ 1,0).
 */
export const GROWTH_PRIOR: Readonly<Record<number, number>> = { 72: 1.25, 168: 1.05 };
export const GROWTH_ANCHORS = [72, 168] as const;
export type GrowthCurve = Array<{ a: number; g: number }>;

export function growthCurve(facts: PostFact[], fallback?: PostFact[]): GrowthCurve {
  const pts = GROWTH_ANCHORS.map((a) => ({ a, g: growthFactor(facts, a) ?? (fallback ? growthFactor(fallback, a) : null) ?? GROWTH_PRIOR[a]! }));
  return [...pts, { a: MATURE_AGE_H, g: 1 }];
}

/** Hệ số nhân ở tuổi a (giờ) theo nội suy log thời gian giữa các mốc; ≥ 28 ngày là 1; dưới mốc đầu: null (chưa đủ tuổi để so). */
export function growthAt(curve: GrowthCurve, a: number): number | null {
  if (a >= MATURE_AGE_H) return 1;
  if (a < curve[0]!.a * 0.8) return null;
  if (a <= curve[0]!.a) return curve[0]!.g;
  for (let i = 1; i < curve.length; i++) {
    const lo = curve[i - 1]!, hi = curve[i]!;
    if (a <= hi.a) return lo.g + (hi.g - lo.g) * (Math.log(a) - Math.log(lo.a)) / (Math.log(hi.a) - Math.log(lo.a));
  }
  return 1;
}

export interface ScoredPost {
  id: string; channelId: string; publishedAt: string; mediaClass: MediaClass; metric: Metric;
  value: number | null; estimated: boolean; baseline: number | null; ratio: number | null; s: number | null;
}

export function scorePosts(byChannel: Map<string, PostFact[]>, opts: { window?: number; minPrior?: number; now?: Date } = {}): ScoredPost[] {
  const window = opts.window ?? 30;
  const minPrior = opts.minPrior ?? 5;
  const nowMs = (opts.now ?? new Date()).getTime();
  const all = [...byChannel.values()].flat();
  const out: ScoredPost[] = [];
  for (const [channelId, facts] of byChannel) {
    const curve = growthCurve(facts, all);
    const rows: ScoredPost[] = facts.map((p) => {
      const metric = metricOf(p);
      const ageH = (nowMs - new Date(p.publishedAt).getTime()) / 3_600_000;
      let value: number | null = null;
      let estimated = false;
      const mv = ageH >= MATURE_AGE_H ? matureValue(p.snaps, metric) : null;
      if (mv !== null) value = mv;
      else {
        // Chưa có số trưởng thành: lấy ảnh chụp mới nhất (≥ 72h tuổi) × hệ số tăng trưởng ở đúng tuổi đó.
        const last = usable(p.snaps, metric).filter((x) => x.a >= REF_AGE_H * 0.8).pop();
        const g = last ? growthAt(curve, last.a) : null;
        if (last && g !== null) { value = last.v * g; estimated = g !== 1; }
      }
      return { id: p.id, channelId, publishedAt: p.publishedAt, mediaClass: mediaClassOf(p), metric, value, estimated, baseline: null, ratio: null, s: null };
    });
    const time = (r: ScoredPost) => new Date(r.publishedAt).getTime();
    for (const r of rows) {
      const same = rows.filter((x) => x !== r && x.mediaClass === r.mediaClass && x.value !== null);
      const prior = same.filter((x) => time(x) < time(r) || (time(x) === time(r) && rows.indexOf(x) < rows.indexOf(r)))
        .sort((a, b) => time(a) - time(b)).slice(-window);
      if (prior.length >= minPrior) r.baseline = median(prior.map((x) => x.value as number));
      else if (same.length >= 3) r.baseline = median(same.map((x) => x.value as number));
      if (r.value !== null && r.baseline !== null && r.value > 0 && r.baseline > 0) {
        r.ratio = r.value / r.baseline;
        r.s = Math.log(r.ratio);
      }
    }
    out.push(...rows);
  }
  return out;
}
