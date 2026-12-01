export const DEFAULT_TZ = 'Asia/Ho_Chi_Minh';

export function num(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
}
export function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
}

/** YYYY-MM-DD của thời điểm `d` theo múi giờ `tz`. */
export function dayIn(d: Date | string | number, tz: string): string {
  const dt = d instanceof Date ? d : new Date(d);
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(dt);
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Danh sách ngày từ `from` đến `to` (gồm cả hai). */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
export function daysInMonth(day: string): number {
  const [y, m] = day.split('-').map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
}

export function fmtMoney(n: number, currency: string): string {
  const dec = currency === 'VND' ? 0 : 2;
  const s = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
  return `${s} ${currency === 'VND' ? '₫' : currency}`;
}

/** '2026-11-28T12:30:00+0000' -> ISO chuẩn. */
export function normIso(s: string | null | undefined): string | null {
  if (!s) return null;
  const fixed = s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  const d = new Date(fixed);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function arr(v: unknown, ...keys: string[]): any[] {
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') for (const k of keys) if (Array.isArray((v as any)[k])) return (v as any)[k];
  return [];
}

export class MarketingError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 | 500 = 400) {
    super(message);
  }
}
