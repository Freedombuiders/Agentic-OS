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

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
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
}

export type Medians = Partial<Record<AgeBucket, { median: number; n: number }>>;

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
  return out;
}

/** The median shown for a channel: the age group with the most videos (ties: the older group, closer to final). */
export function headlineMedian(m: Medians): { bucket: AgeBucket; median: number; n: number } | null {
  let best: { bucket: AgeBucket; median: number; n: number } | null = null;
  for (const b of AGE_BUCKETS) {
    const x = m[b];
    if (x && (!best || x.n >= best.n)) best = { bucket: b, ...x };
  }
  return best;
}

export interface Score {
  videoId: string;
  channelId: string;
  bucket: AgeBucket;
  views: number;
  median: number;
  ratio: number;
}

/** Ratio of each scorable video (≥ 48 h, known views, a median for its age group). */
export function scoreChannel(videos: readonly TrackedVideo[], medians: Medians): Score[] {
  const out: Score[] = [];
  for (const v of videos) {
    const b = ageBucket(v.ageH);
    if (!b || typeof v.views !== 'number') continue;
    const m = medians[b];
    if (!m) continue;
    out.push({ videoId: v.id, channelId: v.channelId, bucket: b, views: v.views, median: m.median, ratio: Math.round((v.views / m.median) * 100) / 100 });
  }
  return out;
}

/**
 * Today's outliers over all channels: ratio ≥ threshold, read in this scan, never picked before; highest ratio first,
 * at most `max` (minus those already picked today).
 */
export function pickOutliers(scores: readonly Score[], videos: ReadonlyMap<string, Pick<TrackedVideo, 'picked' | 'fresh'>>, threshold = DEFAULT_THRESHOLD, max = MAX_OUTLIERS_PER_DAY): Score[] {
  return scores
    .filter((s) => s.ratio >= threshold && videos.get(s.videoId)?.fresh && !videos.get(s.videoId)?.picked)
    .sort((a, b) => b.ratio - a.ratio || b.views - a.views)
    .slice(0, Math.max(0, max));
}
