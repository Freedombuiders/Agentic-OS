// Tính mốc gửi theo lịch (thuần, không đụng DB). Giờ trong lịch là giờ Việt Nam (UTC+7, không có giờ mùa hè).
const VN_OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;

export interface ScheduleSpec {
  kind: 'now' | 'once' | 'daily' | 'weekly';
  /** ISO UTC, cho 'once'. */
  runAt?: string | null;
  /** ['08:00', '20:00'] giờ VN. */
  timesOfDay?: string[];
  /** 0 = CN .. 6 = T7. */
  daysOfWeek?: number[];
  /** YYYY-MM-DD giờ VN, tính cả ngày này. */
  endDate?: string | null;
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** Ngày giờ VN dạng YYYY-MM-DD. */
export function vnDayKey(now: Date): string {
  const d = new Date(now.getTime() + VN_OFFSET_MS);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
}

/** Thời điểm UTC bắt đầu ngày VN chứa `now`. */
export function vnDayStart(now: Date): Date {
  const t = now.getTime() + VN_OFFSET_MS;
  return new Date(Math.floor(t / DAY_MS) * DAY_MS - VN_OFFSET_MS);
}

/** Số phút trong ngày (giờ VN) của `now`. */
export function vnMinutes(now: Date): number {
  const d = new Date(now.getTime() + VN_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Đang trong khung giờ [start, end) giờ VN. */
export function inWindow(now: Date, start: string, end: string): boolean {
  const m = vnMinutes(now);
  return m >= toMinutes(start) && m < toMinutes(end);
}

/** Mốc kế tiếp sau `after` (chặt: > after). null = không còn. 'now' không có mốc lặp; 'once' chỉ chạy khi runAt còn ở tương lai. */
export function nextRunAt(spec: ScheduleSpec, after: Date): Date | null {
  if (spec.kind === 'now') return null;
  if (spec.kind === 'once') {
    if (!spec.runAt) return null;
    const t = Date.parse(spec.runAt);
    return Number.isNaN(t) || t <= after.getTime() ? null : new Date(t);
  }
  const times = [...new Set(spec.timesOfDay ?? [])].sort();
  if (!times.length) return null;
  const days = spec.kind === 'weekly' ? new Set(spec.daysOfWeek ?? []) : null;
  if (days && days.size === 0) return null;
  const startOfDay = vnDayStart(after).getTime();
  for (let i = 0; i < 9; i++) {
    const dayMs = startOfDay + i * DAY_MS; // 00:00 VN của ngày thứ i
    const dayKey = vnDayKey(new Date(dayMs));
    if (spec.endDate && dayKey > spec.endDate) return null;
    const dow = new Date(dayMs + VN_OFFSET_MS).getUTCDay();
    if (days && !days.has(dow)) continue;
    for (const t of times) {
      const at = dayMs + toMinutes(t) * 60_000;
      if (at > after.getTime()) return new Date(at);
    }
  }
  return null;
}
