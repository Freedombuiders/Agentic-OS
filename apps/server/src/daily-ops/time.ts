// Giờ và ngày theo múi giờ của đội (mặc định Asia/Ho_Chi_Minh). Mọi mốc lưu ISO UTC, ngày làm việc lưu YYYY-MM-DD giờ địa phương.

export interface LocalNow {
  date: string; // YYYY-MM-DD
  hhmm: string; // HH:MM
  minutes: number; // phút trong ngày
  weekday: number; // 0 = Chủ nhật
}

export function localNow(now: Date, tz: string): LocalNow {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(now);
  }
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const hh = g('hour') === '24' ? '00' : g('hour');
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday'));
  return { date: `${g('year')}-${g('month')}-${g('day')}`, hhmm: `${hh}:${g('minute')}`, minutes: Number(hh) * 60 + Number(g('minute')), weekday: wd };
}

export const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** Ngày làm việc mà một thao tác thuộc về: trước 4h sáng vẫn tính cho hôm trước (check-out muộn sau nửa đêm). */
export function workDate(now: Date, tz: string): string {
  const l = localNow(now, tz);
  return l.minutes < 4 * 60 ? addDays(l.date, -1) : l.date;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Thứ Hai của tuần chứa ngày này. */
export function mondayOf(date: string): string {
  const wd = weekdayOf(date);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

/** Số ngày làm việc trong tháng của ngày này: đã qua (tính cả hôm nay) và tổng. */
export function workdaysOfMonth(date: string, workdays: number[]): { elapsed: number; total: number } {
  const first = `${date.slice(0, 7)}-01`;
  let elapsed = 0;
  let total = 0;
  for (let d = first; d.slice(0, 7) === date.slice(0, 7); d = addDays(d, 1)) {
    if (!workdays.includes(weekdayOf(d))) continue;
    total++;
    if (d <= date) elapsed++;
  }
  return { elapsed, total };
}

const WD_VI = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export const viDate = (date: string): string => `${WD_VI[weekdayOf(date)]} ${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** Giờ:phút địa phương của một mốc ISO. */
export const viTime = (iso: string | null, tz: string): string => (iso ? localNow(new Date(iso), tz).hhmm : '');

/** Mốc ISO UTC của ngày + phút trong ngày theo giờ địa phương (múi giờ tz). */
export function localToIso(date: string, minutes: number, tz: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const guess = Date.UTC(y!, m! - 1, d!, Math.floor(minutes / 60), minutes % 60);
  const l = localNow(new Date(guess), tz);
  const asUtc = Date.UTC(Number(l.date.slice(0, 4)), Number(l.date.slice(5, 7)) - 1, Number(l.date.slice(8, 10)), Math.floor(l.minutes / 60), l.minutes % 60);
  return new Date(guess - (asUtc - guess)).toISOString();
}

/** Số ngày từ ngày a tới ngày b (YYYY-MM-DD). */
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
