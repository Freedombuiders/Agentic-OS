// Đọc mốc ngày kiểu Apify: YYYY-MM-DD, ISO, hoặc tương đối ("7 days", "2 months", "1 year").
const UNIT_MS: Record<string, number> = { minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 7 * 86_400_000, month: 30 * 86_400_000, year: 365 * 86_400_000 };

/** → ms, hoặc null nếu không đọc được. `now` để test. */
export function parseDateInput(v: string, now = Date.now()): number | null {
  const s = v.trim();
  const rel = /^(\d+)\s*(minute|hour|day|week|month|year)s?(?:\s+ago)?$/i.exec(s);
  if (rel) return now - Number(rel[1]) * UNIT_MS[rel[2]!.toLowerCase()]!;
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}
