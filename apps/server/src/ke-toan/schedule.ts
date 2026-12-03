// Ngày phát sinh của khoản định kỳ trong một khoảng.
import type { KtRecurring } from '@aios/shared';
import { addDays, daysInMonth, isoWeekday, p2 } from './util.js';

/** Các ngày (YYYY-MM-DD) khoản định kỳ rơi vào trong [from, to]. Tuần: day = thứ (1 = Thứ hai). Tháng: ngày trong tháng, tháng ngắn thì lấy ngày cuối. Quý: cách 3 tháng từ tháng bắt đầu (mặc định 1, 4, 7, 10). Năm: tháng bắt đầu (mặc định tháng 1). */
export function occurrences(r: KtRecurring, from: string, to: string): string[] {
  if (!r.active || from > to) return [];
  const lo = r.startDate && r.startDate > from ? r.startDate : from;
  const hi = r.endDate && r.endDate < to ? r.endDate : to;
  if (lo > hi) return [];
  const out: string[] = [];
  if (r.cadence === 'tuan') {
    const wd = ((r.day - 1) % 7) + 1;
    for (let d = lo; d <= hi; d = addDays(d, 1)) if (isoWeekday(d) === wd) out.push(d);
    return out;
  }
  const anchor = r.startDate ? Number(r.startDate.slice(5, 7)) : r.cadence === 'nam' ? 1 : 1;
  let y = Number(lo.slice(0, 4));
  let m = Number(lo.slice(5, 7));
  const endY = Number(hi.slice(0, 4));
  const endM = Number(hi.slice(5, 7));
  while (y < endY || (y === endY && m <= endM)) {
    const hit = r.cadence === 'thang' || (r.cadence === 'quy' && (((m - anchor) % 3) + 3) % 3 === 0) || (r.cadence === 'nam' && m === anchor);
    if (hit) {
      const d = `${y}-${p2(m)}-${p2(Math.min(r.day, daysInMonth(y, m)))}`;
      if (d >= lo && d <= hi) out.push(d);
    }
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
