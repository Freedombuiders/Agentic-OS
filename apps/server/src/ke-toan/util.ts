// Tiện ích dùng chung của Phòng Kế toán: lỗi, ngày YYYY-MM-DD (giờ máy), định dạng tiền.
import { localDay } from '../bots/service.js';

export class KtError extends Error {
  constructor(
    message: string,
    public status: 400 | 404 | 409 | 410 = 400,
  ) {
    super(message);
  }
}

export const p2 = (n: number) => String(n).padStart(2, '0');
export const todayStr = (now: Date = new Date()): string => localDay(now);

const utc = (s: string): number => {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (t: number): string => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
};

export const addDays = (s: string, n: number): string => fromUtc(utc(s) + n * 86_400_000);
/** a - b, tính bằng ngày. */
export const diffDays = (a: string, b: string): number => Math.round((utc(a) - utc(b)) / 86_400_000);
export const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** 1 = Thứ hai … 7 = Chủ nhật. */
export const isoWeekday = (s: string): number => ((new Date(utc(s)).getUTCDay() + 6) % 7) + 1;
export const mondayOf = (s: string): string => addDays(s, -(isoWeekday(s) - 1));
export const monthOf = (s: string): string => s.slice(0, 7);
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${p2((t % 12) + 1)}`;
}
export const monthStart = (month: string): string => `${month}-01`;
export const monthEnd = (month: string): string => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return `${month}-${p2(daysInMonth(y, m))}`;
};
export const dayLabel = (s: string): string => `${Number(s.slice(8, 10))}/${Number(s.slice(5, 7))}`;
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

const dec = (x: number, digits: number): string => {
  const s = x.toFixed(digits).replace(/\.?0+$/, '');
  return s.replace('.', ',');
};

/** 186tr, 1,28 tỷ, 850k. Dùng trong tiêu đề cảnh báo. */
export function fmtVnd(n: number): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (a >= 1e9) return `${sign}${dec(a / 1e9, 2)} tỷ`;
  if (a >= 1e8) return `${sign}${Math.round(a / 1e6)}tr`;
  if (a >= 1e6) return `${sign}${dec(a / 1e6, 1)}tr`;
  if (a >= 1e3) return `${sign}${Math.round(a / 1e3)}k`;
  return `${sign}${Math.round(a)}đ`;
}

/** Số đầy đủ kiểu Việt: 1.234.567đ. */
export const fmtFull = (n: number): string => `${Math.round(n).toLocaleString('vi-VN')}đ`;
