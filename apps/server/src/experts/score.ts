// Chấm điểm: bài nào vượt trội so với chính người đăng, repo nào nhiều chuyên gia cùng star. Hàm thuần, không I/O.
//
// Một bài được so với trung vị tương tác của 30 bài gần nhất của cùng tài khoản mà đã cũ ít nhất 20 giờ (bài X và
// Reddit gom phần lớn số trong ngày đầu). Bài dưới 20 giờ chưa chấm: lượt quét sáng chấm bài hôm qua. Chưa đủ 5 bài
// như vậy thì không có trung vị, không chấm gì. Bài đăng lại và bài không có số (Reddit qua RSS) không bao giờ được
// chấm. GitHub không chấm kiểu này: tín hiệu là repo nhiều chuyên gia cùng star, repo và bản phát hành mới kèm số sao.

export const MIN_AGE_H = 20;
/** Bài cũ hơn mức này không còn là tin: không chọn dù vượt ngưỡng muộn. */
export const MAX_AGE_H = 7 * 24;
export const MEDIAN_WINDOW = 30;
export const MIN_MEDIAN_POSTS = 5;
export const DEFAULT_THRESHOLD = 3;
export const MAX_OUTLIERS_PER_DAY = 15;
/** Cùng một repo được nhiều chuyên gia star trong khoảng này thì thành tín hiệu. */
export const CO_STAR_DAYS = 7;

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export const ageHours = (postedAt: number | null, now: number): number | null =>
  postedAt === null ? null : Math.max(0, (now - postedAt) / 3_600_000);

export interface ScoredPost {
  id: string;
  postedAt: number | null;
  engagement: number | null;
  /** đã được chọn vào ngày trước */
  picked: boolean;
}

/** Trung vị tương tác của một tài khoản; null khi chưa đủ 5 bài đủ tuổi có số. */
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
  /** vượt ngưỡng, bài 20 giờ đến 7 ngày tuổi, chưa từng được chọn */
  candidate: boolean;
}

/** Tỉ lệ của mọi bài có số; trung vị tối thiểu là 1 để tài khoản số gần 0 không sinh nhiễu. */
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

/** Bài vượt trội trong ngày trên mọi tài khoản: tỉ lệ cao nhất trước, tối đa `max`. */
export function pickOutliers<T extends { ratio: number | null }>(candidates: readonly T[], max = MAX_OUTLIERS_PER_DAY): T[] {
  return [...candidates].sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0)).slice(0, max);
}

export interface StarRow {
  ref: string;
  personId: string;
  postedAt: number | null;
}

/** Repo được ít nhất hai chuyên gia khác nhau star trong 7 ngày, nhiều người nhất trước. */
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
