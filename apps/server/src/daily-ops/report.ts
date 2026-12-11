// Tổng hợp cho dashboard và cho tin báo cáo sáng/tối gửi quản lý. Chỉ đọc store, không gửi gì.
import type { DopsDay, DopsMtd, DopsOverview, DopsSettings, DopsStatus, DopsTodayRow, DopsWeek } from '@aios/shared';
import type { DopsStore, StaffFull } from './store.js';
import { addDays, mondayOf, toMinutes, viDate, viTime, weekdayOf, workdaysOfMonth } from './time.js';

export const isWorkday = (s: DopsSettings, date: string) => s.workdays.includes(weekdayOf(date));
export const isPeriodicDay = (s: DopsSettings, date: string) => s.periodicDays.includes(weekdayOf(date));

/** Số tháng tới ngày date: chỉ số sum thì cộng dồn, latest thì lấy số gần nhất. Kèm số kỳ vọng theo nhịp ngày làm việc. */
export function monthToDate(store: DopsStore, s: DopsSettings, staff: StaffFull, date: string): DopsMtd[] {
  const days = store.monthMetrics(staff.id, date);
  const { elapsed, total } = workdaysOfMonth(date, s.workdays);
  return staff.config.metrics.map((m) => {
    let value: number | null = null;
    if (m.agg === 'sum') {
      for (const d of days) if (typeof d.metrics[m.key] === 'number') value = (value ?? 0) + d.metrics[m.key]!;
    } else {
      for (const d of days) if (typeof d.metrics[m.key] === 'number') value = d.metrics[m.key]!;
    }
    const todayRow = days.find((d) => d.date === date);
    const today = typeof todayRow?.metrics[m.key] === 'number' ? todayRow.metrics[m.key]! : null;
    const expected = m.target !== null && total > 0 && !m.lowerIsBetter ? Math.round((m.target * elapsed) / total * 10) / 10 : null;
    return { key: m.key, label: m.label, unit: m.unit, cadence: m.cadence, value, target: m.target, expected, lowerIsBetter: m.lowerIsBetter, today };
  });
}

const statusOf = (day: DopsDay | null, openBlockers: number): DopsStatus => {
  if (!day) return openBlockers > 0 ? 'blocked' : 'none';
  if (day.status === 'working' && openBlockers > 0) return 'blocked';
  return day.status;
};

export function overview(store: DopsStore, date: string): DopsOverview {
  const s = store.settings();
  const staff = store.listStaff({ activeOnly: true });
  const days = store.daysOn(date);
  const open = store.listBlockers({ status: 'open' }).filter((b) => b.date <= date);
  const openBy = new Map<string, number>();
  for (const b of open) openBy.set(b.staffId, (openBy.get(b.staffId) ?? 0) + 1);
  const c = { active: staff.length, linked: 0, checkedIn: 0, onTime: 0, checkedOut: 0, off: 0, blockersOpen: open.length, tasksDone: 0, tasksTotal: 0, prioDone: 0, prioTotal: 0 };
  const rows: DopsTodayRow[] = staff.map((st) => {
    const day = days.get(st.id) ?? null;
    const ob = openBy.get(st.id) ?? 0;
    if (st.telegram.linked) c.linked++;
    if (day?.offReason) c.off++;
    if (day?.checkinAt) {
      c.checkedIn++;
      if (!day.lateIn) c.onTime++;
    }
    if (day?.checkoutAt) c.checkedOut++;
    if (day && !day.offReason) {
      c.tasksTotal += day.plan.length;
      c.tasksDone += day.plan.filter((i) => i.done).length;
      c.prioTotal += day.plan.filter((i) => i.priority).length;
      c.prioDone += day.plan.filter((i) => i.priority && i.done).length;
    }
    return {
      staff: { id: st.id, name: st.name, title: st.title, team: st.team, isManager: st.isManager, telegram: st.telegram },
      day,
      status: statusOf(day, ob),
      openBlockers: ob,
      mtd: monthToDate(store, s, st, date),
    };
  });
  return { date, workday: isWorkday(s, date), periodicDay: isPeriodicDay(s, date), settings: { checkinBy: s.checkinBy, checkoutBy: s.checkoutBy }, counts: c, rows };
}

export function week(store: DopsStore, start?: string, today?: string): DopsWeek {
  const s = store.settings();
  const mon = mondayOf(start ?? today ?? new Date().toISOString().slice(0, 10));
  const dates = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const all = store.daysBetween(dates[0]!, dates[6]!);
  const by = new Map(all.map((d) => [`${d.staffId}|${d.date}`, d]));
  const rows = store.listStaff({ activeOnly: true }).map((st) => {
    let wd = 0;
    let onTime = 0;
    let done = 0;
    let total = 0;
    const cells = dates.map((date) => {
      const d = by.get(`${st.id}|${date}`) ?? null;
      const workday = isWorkday(s, date);
      const past = !today || date <= today;
      if (workday && past && !d?.offReason) {
        wd++;
        if (d?.checkinAt && !d.lateIn) onTime++;
      }
      const dn = d ? d.plan.filter((i) => i.done).length : 0;
      const tt = d ? d.plan.length : 0;
      done += dn;
      total += tt;
      return { date, status: d ? d.status : ('none' as DopsStatus), lateIn: !!d?.lateIn, lateOut: !!d?.lateOut, done: dn, total: tt, workday };
    });
    return { staffId: st.id, name: st.name, team: st.team, cells, onTimeRate: wd ? onTime / wd : null, doneRate: total ? done / total : null };
  });
  return { start: mon, dates, rows };
}

// ---------- tin nhắn (HTML của Telegram) ----------
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmtNum = (n: number | null) => (n === null ? '–' : Number.isInteger(n) ? n.toLocaleString('vi-VN') : n.toLocaleString('vi-VN', { maximumFractionDigits: 1 }));

function mtdLine(r: DopsTodayRow): string {
  const parts: string[] = [];
  for (const m of r.mtd) {
    if (m.cadence === 'daily' && m.today !== null) parts.push(`${esc(m.label)}: ${fmtNum(m.today)}`);
  }
  return parts.join(' · ');
}

/** Báo cáo sau giờ chốt check-in: ai đã vào, ai chưa, ưu tiên hôm nay. */
export function morningText(store: DopsStore, date: string, extra: string[] = []): string {
  const o = overview(store, date);
  const s = store.settings();
  const lines = [`☀️ <b>Check-in ${esc(viDate(date))}</b> · ${o.counts.checkedIn}/${o.counts.active - o.counts.off} người (đúng giờ ${o.counts.onTime})`];
  const missing = o.rows.filter((r) => !r.day?.checkinAt && !r.day?.offReason);
  if (missing.length) lines.push(`⛔ Chưa check-in: ${missing.map((r) => esc(r.staff.name)).join(', ')}`);
  const late = o.rows.filter((r) => r.day?.lateIn);
  if (late.length) lines.push(`⏰ Trễ: ${late.map((r) => `${esc(r.staff.name)} (${viTime(r.day!.checkinAt, s.tz)})`).join(', ')}`);
  const off = o.rows.filter((r) => r.day?.offReason);
  if (off.length) lines.push(`🏖 Nghỉ: ${off.map((r) => esc(r.staff.name)).join(', ')}`);
  lines.push('', '<b>Ưu tiên hôm nay</b>');
  for (const r of o.rows) {
    const pr = r.day?.plan.filter((i) => i.priority) ?? [];
    if (!r.day?.checkinAt || !pr.length) continue;
    lines.push(`• <b>${esc(r.staff.name)}</b>: ${pr.map((i) => esc(i.label)).join('; ')}`);
  }
  const open = store.listBlockers({ status: 'open' });
  if (open.length) {
    lines.push('', `⚠️ <b>Nghẽn đang mở (${open.length})</b>`);
    for (const b of open.slice(0, 10)) lines.push(`• ${esc(b.staffName)}${b.helperName ? ` → ${esc(b.helperName)}` : ''}: ${esc(b.text)}`);
  }
  lines.push(...extra);
  return lines.join('\n');
}

/** Báo cáo cuối ngày cho quản lý. */
export function eveningText(store: DopsStore, date: string): string {
  const o = overview(store, date);
  const s = store.settings();
  const c = o.counts;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
  const lines = [
    `📊 <b>Daily Ops ${esc(viDate(date))}</b>`,
    `Check-in ${c.checkedIn}/${c.active - c.off} (đúng giờ ${c.onTime}) · Check-out ${c.checkedOut}/${c.active - c.off}`,
    `Việc xong ${c.tasksDone}/${c.tasksTotal} (${pct(c.tasksDone, c.tasksTotal)}) · Ưu tiên xong ${c.prioDone}/${c.prioTotal} · Nghẽn mở ${c.blockersOpen}`,
  ];
  const teams = new Map<string, DopsTodayRow[]>();
  for (const r of o.rows) teams.set(r.staff.team || 'Khác', [...(teams.get(r.staff.team || 'Khác') ?? []), r]);
  for (const [team, rows] of teams) {
    lines.push('', `<b>${esc(team)}</b>`);
    for (const r of rows) {
      const d = r.day;
      if (d?.offReason) {
        lines.push(`🏖 ${esc(r.staff.name)}: nghỉ${d.offReason ? ` (${esc(d.offReason)})` : ''}`);
        continue;
      }
      if (!d?.checkinAt && !d?.checkoutAt) {
        lines.push(`⛔ ${esc(r.staff.name)}: chưa check-in`);
        continue;
      }
      const done = d.plan.filter((i) => i.done).length;
      const pr = d.plan.filter((i) => i.priority);
      const prDone = pr.filter((i) => i.done).length;
      const icon = d.checkoutAt ? (r.openBlockers ? '⚠️' : '✅') : '⏳';
      const extra = mtdLine(r);
      let line = `${icon} ${esc(r.staff.name)}: ${done}/${d.plan.length} việc, ⭐ ${prDone}/${pr.length}`;
      if (extra) line += ` · ${extra}`;
      if (!d.checkoutAt) line += ' · <i>chưa check-out</i>';
      if (d.lateIn) line += ` · vào ${viTime(d.checkinAt, s.tz)}`;
      lines.push(line);
      if (d.result) lines.push(`   ↳ ${esc(d.result.slice(0, 160))}`);
    }
  }
  const open = store.listBlockers({ status: 'open' });
  if (open.length) {
    lines.push('', `⚠️ <b>Nghẽn đang mở (${open.length})</b>`);
    for (const b of open.slice(0, 10)) lines.push(`• ${esc(b.staffName)}${b.helperName ? ` → ${esc(b.helperName)}` : ''}: ${esc(b.text)}`);
  }
  // Lệch nhịp tháng: chỉ số có mục tiêu đang dưới 80% mức kỳ vọng.
  const behind: string[] = [];
  for (const r of o.rows) {
    for (const m of r.mtd) {
      if (m.expected === null || m.value === null || m.expected <= 0) continue;
      if (m.value < m.expected * 0.8) behind.push(`${esc(r.staff.name)}: ${esc(m.label.replace(/ \(cộng dồn tháng\)/, ''))} ${fmtNum(m.value)}/${fmtNum(m.target)} (nhịp cần ${fmtNum(m.expected)})`);
    }
  }
  if (behind.length) {
    lines.push('', '📉 <b>Chậm nhịp tháng</b>');
    for (const b of behind.slice(0, 12)) lines.push(`• ${b}`);
  }
  return lines.join('\n');
}

/** Giờ dạng HH:MM đã qua mốc chưa (so trong ngày). */
export const isAfter = (hhmm: string, minutes: number) => minutes >= toMinutes(hhmm);
