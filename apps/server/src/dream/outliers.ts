// Which scanned videos stand out against their own channel. Pure functions, no I/O.
//
// A channel's median is taken over the readings of videos of the SAME AGE. Each video keeps its latest reading inside
// each age group (2–4 days, 4–10 days, 10–30 days, over 30 days). A video is compared with the median of its current
// age group, over the up-to-30 most recent videos that have a reading in that group. So an older video whose numbers
// were last read when it was two days old counts in the 2–4 day median only, and never drags down the median that a
// 7-day-old video is compared with. Videos under 48 hours are not scored and are in no median.
export const MIN_AGE_H = 48;
export const MEDIAN_WINDOW = 30;
export const MIN_MEDIAN_VIDEOS = 5;
export const DEFAULT_THRESHOLD = 3;
export const MAX_OUTLIERS_PER_DAY = 10;
/** A video under this many views is never picked for analysis: ×4 on 200 views says nothing (last30days uses the same floor). */
export const MIN_OUTLIER_VIEWS = 1000;

/**
 * Weighted engagement, for platforms that give no views (Douyin). A comment, a share or a save says more than a like.
 * null when the source gave none of the four numbers.
 */
export function engagementScore(m: { likes?: number | null; comments?: number | null; shares?: number | null; saves?: number | null }): number | null {
  if ([m.likes, m.comments, m.shares, m.saves].every((v) => v === null || v === undefined)) return null;
  return (m.likes ?? 0) + 3 * (m.comments ?? 0) + 4 * (m.shares ?? 0) + 2 * (m.saves ?? 0);
}

/** Nền tảng không công khai lượt xem: dùng điểm tương tác (engagementScore) thay cho lượt xem khi chấm, cột views để NULL. */
export const NO_VIEW_PLATFORMS: readonly string[] = ['linkedin', 'instagram', 'douyin'];
/** Sàn tương tác cho nền tảng không có lượt xem (tương đương MIN_OUTLIER_VIEWS). */
export const MIN_OUTLIER_ENGAGEMENT = 30;
export const hasViews = (platform: string): boolean => !NO_VIEW_PLATFORMS.includes(platform);
/** Số đo để chấm điểm: lượt xem, hoặc điểm tương tác khi nền tảng không có lượt xem. */
export function scoreMetric(platform: string, m: { views?: number | null; likes?: number | null; comments?: number | null; shares?: number | null }): number | null {
  return hasViews(platform) ? (m.views ?? null) : engagementScore(m);
}

export type AgeBucket = '2-4d' | '4-10d' | '10-30d' | '30d+';
export const AGE_BUCKETS: readonly AgeBucket[] = ['2-4d', '4-10d', '10-30d', '30d+'];
export const BUCKET_LABEL: Record<AgeBucket, string> = { '2-4d': '2–4 ngày tuổi', '4-10d': '4–10 ngày tuổi', '10-30d': '10–30 ngày tuổi', '30d+': 'trên 30 ngày tuổi' };

/** The age group of a reading, or null under 48 hours (or unknown age). */
export function ageBucket(ageH: number | null | undefined): AgeBucket | null {
  if (ageH === null || ageH === undefined || !Number.isFinite(ageH) || ageH < MIN_AGE_H) return null;
  if (ageH < 96) return '2-4d';
  if (ageH < 240) return '4-10d';
  if (ageH < 720) return '10-30d';
  return '30d+';
}

/** Hours between posting and reading; null when the posting time is unknown. */
export const ageHours = (postedAt: number | null | undefined, capturedAt: number): number | null =>
  postedAt === null || postedAt === undefined ? null : Math.max(0, (capturedAt - postedAt) / 3_600_000);

/** Video ngắn theo link: YouTube Shorts (/shorts/), Facebook/Instagram Reels (/reel/). Cùng luật với bộ lọc dọc/ngang. */
export const isShortVideoUrl = (url: string | null | undefined): boolean => !!url && /\/(shorts|reels?)\//.test(url);

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export interface Reading {
  bucket: AgeBucket;
  views: number | null;
}

export interface TrackedVideo {
  id: string;
  channelId: string;
  postedAt: number | null;
  /** latest reading */
  views: number | null;
  ageH: number | null;
  /** one reading per age group (the latest inside it) */
  readings: readonly Reading[];
  /** already picked once (analysed or queued): never picked again */
  picked: boolean;
  /** latest reading is from this scan */
  fresh: boolean;
  /** (likes + comments + shares) ÷ views of the latest reading; null when views are unknown (Douyin) */
  engagementRate?: number | null;
}

/** Two wider groups used when a channel's own age group has fewer than 5 videos (new channels, weekly posters). */
export type MergedBucket = 'young' | 'old';
const MERGED: Record<AgeBucket, MergedBucket> = { '2-4d': 'young', '4-10d': 'young', '10-30d': 'old', '30d+': 'old' };

export type Medians = Partial<Record<AgeBucket | MergedBucket, { median: number; n: number }>>;

/** Medians of one channel per age group: up to 30 most recent videos with a reading there; fewer than 5 = none. */
export function channelMedians(videos: readonly TrackedVideo[]): Medians {
  const recent = [...videos].sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0));
  const out: Medians = {};
  for (const b of AGE_BUCKETS) {
    const vals: number[] = [];
    for (const v of recent) {
      const r = v.readings.find((x) => x.bucket === b);
      if (r && typeof r.views === 'number') vals.push(r.views);
      if (vals.length >= MEDIAN_WINDOW) break;
    }
    const m = median(vals);
    if (m !== null && vals.length >= MIN_MEDIAN_VIDEOS && m > 0) out[b] = { median: Math.round(m), n: vals.length };
  }
  // the merged groups: each video counts once, with its latest reading inside the group
  for (const g of ['young', 'old'] as const) {
    const vals: number[] = [];
    for (const v of recent) {
      // the oldest reading inside the group: closest to the video's final numbers
      const r = v.readings
        .filter((x) => MERGED[x.bucket] === g && typeof x.views === 'number')
        .sort((a, b) => AGE_BUCKETS.indexOf(b.bucket) - AGE_BUCKETS.indexOf(a.bucket))[0];
      if (r) vals.push(r.views as number);
      if (vals.length >= MEDIAN_WINDOW) break;
    }
    const m = median(vals);
    if (m !== null && vals.length >= MIN_MEDIAN_VIDEOS && m > 0) out[g] = { median: Math.round(m), n: vals.length };
  }
  return out;
}

/** The median shown for a channel: the age group with the most videos (ties: the older group, closer to final). */
export function headlineMedian(m: Medians): { bucket: AgeBucket; median: number; n: number } | null {
  let best: { bucket: AgeBucket; median: number; n: number } | null = null;
  for (const b of AGE_BUCKETS) {
    const x = m[b];
    if (x && (!best || x.n >= best.n)) best = { bucket: b, ...x };
  }
  if (!best && m.old) best = { bucket: '30d+', ...m.old };
  if (!best && m.young) best = { bucket: '4-10d', ...m.young };
  return best;
}

export interface Score {
  videoId: string;
  channelId: string;
  bucket: AgeBucket;
  views: number;
  median: number;
  ratio: number;
  engagementRate?: number | null;
}

/** Ratio of each scorable video (≥ 48 h, known views, a median for its age group). */
export function scoreChannel(videos: readonly TrackedVideo[], medians: Medians): Score[] {
  const out: Score[] = [];
  for (const v of videos) {
    const b = ageBucket(v.ageH);
    if (!b || typeof v.views !== 'number') continue;
    const m = medians[b] ?? medians[MERGED[b]];
    if (!m) continue;
    out.push({ videoId: v.id, channelId: v.channelId, bucket: b, views: v.views, median: m.median, ratio: Math.round((v.views / m.median) * 100) / 100, engagementRate: v.engagementRate ?? null });
  }
  return out;
}

/** The owner's rules for "worth analysing" (Cài đặt quét). All relative to the channel; no absolute viral bar. */
/** Video nổi bật: hệ số từ ngưỡng này, và đủ lượt xem tối thiểu. */
export const isOutlier = (ratio: number | null, metric: number | null, platform = 'youtube'): boolean =>
  ratio !== null && metric !== null && ratio >= DEFAULT_THRESHOLD && metric >= (hasViews(platform) ? MIN_OUTLIER_VIEWS : MIN_OUTLIER_ENGAGEMENT);
