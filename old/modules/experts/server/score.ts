// Which posts stand out against their own author, and which repos several experts star. Pure functions, no I/O.
//
// A post is compared with the median engagement of the same account's 30 most recent posts that are at least 20 hours
// old (X and Reddit posts gather most of their numbers in the first day). Posts under 20 hours are not scored yet:
// the morning scan scores yesterday's posts. Fewer than 5 such posts: no median, nothing scored. Reposts and posts
// without numbers (Reddit read through RSS) are never scored. GitHub is not scored this way: its signal is what
// several experts star, and new repos or releases with their stars.

export const MIN_AGE_H = 20;
/** A post older than this is no longer news: not picked even if it crosses the threshold late. */
export const MAX_AGE_H = 7 * 24;
export const MEDIAN_WINDOW = 30;
export const MIN_MEDIAN_POSTS = 5;
export const DEFAULT_THRESHOLD = 3;
export const MAX_OUTLIERS_PER_DAY = 15;
/** Stars of the same repo by different experts within this window make a signal. */
export const CO_STAR_DAYS = 7;

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export const ageHours = (postedAt: number | null, now: number): number | null =>
  postedAt === null ? null : Math.max(0, (now - postedAt) / 3_600_000);

export interface ScoredPost {
  id: string;
  postedAt: number | null;
  engagement: number | null;
  /** already picked on an earlier day */
  picked: boolean;
}

/** Median engagement of an account, or null when it has fewer than 5 old-enough posts with numbers. */
export function accountMedian(posts: readonly ScoredPost[], now: number): number | null {
  const old = posts
    .filter((p) => p.engagement !== null && (ageHours(p.postedAt, now) ?? -1) >= MIN_AGE_H)
    .sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0))
    .slice(0, MEDIAN_WINDOW)
    .map((p) => p.engagement as number);
  return old.length >= MIN_MEDIAN_POSTS ? median(old) : null;
}

export interface Score {
  id: string;
  ratio: number | null;
  /** crosses the threshold, between 20 hours and 7 days old, not picked before */
  candidate: boolean;
}

/** Ratio of every post with numbers; the median is floored at 1 so an account with near-zero numbers is not noise. */
export function scoreAccount(posts: readonly ScoredPost[], now: number, threshold = DEFAULT_THRESHOLD): { median: number | null; scores: Score[] } {
  const med = accountMedian(posts, now);
  const scores = posts.map((p): Score => {
    if (med === null || p.engagement === null) return { id: p.id, ratio: null, candidate: false };
    const ratio = Math.round((p.engagement / Math.max(1, med)) * 100) / 100;
    const age = ageHours(p.postedAt, now);
    const candidate = !p.picked && ratio >= threshold && age !== null && age >= MIN_AGE_H && age <= MAX_AGE_H;
    return { id: p.id, ratio, candidate };
  });
  return { median: med, scores };
}

/** The day's outliers across accounts: highest ratio first, at most `max`. */
export function pickOutliers<T extends { ratio: number | null }>(candidates: readonly T[], max = MAX_OUTLIERS_PER_DAY): T[] {
  return [...candidates].sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0)).slice(0, max);
}

export interface StarRow {
  ref: string;
  personId: string;
  postedAt: number | null;
}

/** Repos starred by at least two different experts in the last 7 days, most experts first. */
export function coStars(rows: readonly StarRow[], now: number, minPeople = 2): { ref: string; people: string[] }[] {
  const since = now - CO_STAR_DAYS * 86_400_000;
  const by = new Map<string, Set<string>>();
  for (const r of rows) {
    if (r.postedAt === null || r.postedAt < since) continue;
    const set = by.get(r.ref) ?? new Set<string>();
    set.add(r.personId);
    by.set(r.ref, set);
  }
  return [...by.entries()]
    .filter(([, s]) => s.size >= minPeople)
    .map(([ref, s]) => ({ ref, people: [...s].sort() }))
    .sort((a, b) => b.people.length - a.people.length || a.ref.localeCompare(b.ref));
}
