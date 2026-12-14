// Lenxy SMP — truy vấn lịch hẹn. Mọi hàm ghi nhiều bảng chạy trong một transaction.
// Hai quy tắc không được sai, cài ngay ở tầng này chứ không ở UI:
//   1. end_at = start_at + Σ duration_min; dịch vụ duration_min <= 0 thì từ chối tạo lịch (422).
//   2. Một KTV không có 2 lịch chồng giờ — kiểm cả khi tạo và khi đổi KTV (409 staff_busy).
import { randomUUID } from 'node:crypto';
import {
  SPA_APPT_CLOSE_MIN,
  SPA_APPT_OPEN_MIN,
  SPA_APPT_SLOT_MIN,
  type SpaAppointment,
  type SpaAppointmentBoard,
  type SpaAppointmentService,
  type SpaAppointmentStaff,
  type SpaApptClash,
  type SpaApptStatus,
  type SpaServiceDurationIssue,
} from '@aios/shared';
type Row = Record<string, unknown>;

/** Người thao tác, lấy từ middleware xác thực của AIOS (c.get('actor')). */
export interface SpaActor {
  id: string;
  /** spa_staff.id của tài khoản — cần cho scope.appointment.own_only và cho created_by của đơn. */
  staffId?: string | null;
  perms?: Set<string> | string[];
  ip?: string;
}

/** Lỗi có mã + thân phụ, route chỉ việc trả nguyên về client. */
export class SpaApptError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: 400 | 403 | 404 | 409 | 422 = 400,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export function hasPerm(actor: SpaActor | undefined, key: string): boolean {
  const p = actor?.perms;
  if (!p) return false;
  return p instanceof Set ? p.has(key) : p.includes(key);
}

/** KTV chỉ thấy lịch của chính mình: trả về staff_id phải lọc, hoặc null khi không bị giới hạn. */
export function ownOnlyStaffId(actor?: SpaActor): string | null {
  if (!actor?.staffId) return null;
  return hasPerm(actor, 'scope.appointment.own_only') ? actor.staffId : null;
}

// ---------- thời gian: luôn làm việc ở múi +07:00 ----------

const VN_OFFSET_MIN = 7 * 60;
const p2 = (n: number): string => String(n).padStart(2, '0');

/** Chuỗi ISO thiếu offset được hiểu là giờ Việt Nam; chuỗi chỉ có ngày lấy 00:00. */
export function parseVn(input: string): Date {
  const s = String(input ?? '').trim();
  if (!s) throw new SpaApptError('invalid', 'Thiếu mốc thời gian.', 400);
  let iso = s.replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso = `${iso}T00:00:00+07:00`;
  else if (!/(Z|[+-]\d{2}:?\d{2})$/.test(iso)) iso = `${iso}+07:00`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new SpaApptError('invalid', `Mốc thời gian không hợp lệ: ${s}`, 400);
  return d;
}

/** Date → TEXT ISO 8601 có offset +07:00. Mọi giá trị ghi xuống DB đi qua đây. */
export function toVnIso(d: Date): string {
  const t = new Date(d.getTime() + VN_OFFSET_MIN * 60_000);
  return (
    `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}` +
    `T${p2(t.getUTCHours())}:${p2(t.getUTCMinutes())}:${p2(t.getUTCSeconds())}+07:00`
  );
}

export const nowVn = (): string => toVnIso(new Date());
export const addMinutes = (iso: string, min: number): string => toVnIso(new Date(parseVn(iso).getTime() + min * 60_000));
export const addDays = (iso: string, days: number): string => addMinutes(iso, days * 24 * 60);

/** Cộng tháng theo lịch Việt Nam, kẹp ngày cuối tháng (31/01 + 1 tháng = 28/02). */
export function addMonthsVn(iso: string, months: number): string {
  const t = new Date(parseVn(iso).getTime() + VN_OFFSET_MIN * 60_000);
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth() + months;
  const day = t.getUTCDate();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const out = new Date(Date.UTC(y, m, Math.min(day, last), t.getUTCHours(), t.getUTCMinutes(), t.getUTCSeconds()));
  return toVnIso(new Date(out.getTime() - VN_OFFSET_MIN * 60_000));
}

/** Ngày YYYY-MM-DD → [đầu ngày, đầu ngày hôm sau) theo giờ Việt Nam. */
export function dayRange(date: string): { from: string; to: string } {
  const from = toVnIso(parseVn(date));
  return { from, to: addDays(from, 1) };
}

export const minuteOfDay = (iso: string): number => {
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};

export const diffMinutes = (from: string, to: string): number =>
  Math.round((parseVn(to).getTime() - parseVn(from).getTime()) / 60_000);

// ---------- dịch vụ: chặn thời lượng 0 ----------

export interface ServiceRow {
  id: string;
  code: string | null;
  name: string;
  duration_min: number;
  price: number;
  sale_price: number;
}

/** Kiểm mẻ dịch vụ đã đọc: thiếu → 404, thời lượng 0 → 422. Dùng chung cho route và pg.ts. */
export function checkServices(uniq: string[], rows: ServiceRow[]): ServiceRow[] {
  const found = new Set(rows.map((r) => r.id));
  const missing = uniq.filter((id) => !found.has(id));
  if (missing.length > 0) {
    throw new SpaApptError('not_found', `Không tìm thấy dịch vụ: ${missing.join(', ')}`, 404, { field: 'service_ids' });
  }
  const zero = rows.filter((r) => !Number.isFinite(r.duration_min) || r.duration_min <= 0);
  if (zero.length > 0) {
    const names = zero.map((r) => `${r.name}${r.code ? ` (${r.code})` : ''}`).join(', ');
    throw new SpaApptError(
      'service_duration',
      `Chưa đặt được lịch: ${zero.length} dịch vụ còn để thời lượng 0 phút — ${names}. ` +
        'Vào màn Dịch vụ điền số phút cho từng dịch vụ rồi quay lại.',
      422,
      {
        field: 'service_ids',
        services: zero.map((r) => ({ id: r.id, code: r.code, name: r.name, duration_min: r.duration_min })),
      },
    );
  }
  // Giữ đúng thứ tự người dùng chọn để tổng thời lượng và thứ tự dòng đơn ổn định.
  return uniq.map((id) => rows.find((r) => r.id === id) as ServiceRow);
}

/** Bỏ trùng, bỏ rỗng; rỗng hết thì 400. */
export function uniqServiceIds(ids: string[]): string[] {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (uniq.length === 0) throw new SpaApptError('invalid', 'Chưa chọn dịch vụ cho lịch hẹn.', 400, { field: 'service_ids' });
  return uniq;
}

export const sumDuration = (rows: ServiceRow[]): number => rows.reduce((s, r) => s + r.duration_min, 0);
// ---------- chồng giờ KTV ----------

/** Lỗi 409 staff_busy cho mẻ lịch chồng giờ; không có lịch chồng thì null. */
export function busyError(clashes: SpaApptClash[]): SpaApptError | null {
  const first = clashes[0];
  if (!first) return null;
  return new SpaApptError(
    'staff_busy',
    `KTV ${first.staff_name ?? first.staff_id} đã có lịch ${first.code} từ ` +
      `${first.start_at.slice(11, 16)} đến ${first.end_at.slice(11, 16)} cùng ngày.`,
    409,
    { clashes },
  );
}

// ---------- đọc & bù thông tin ----------

export const APPT_COLS =
  `a.id, a.code, a.customer_id, a.walkin_name, a.walkin_phone, a.branch_id, a.kind, a.start_at, a.end_at,
   a.status, a.source, a.repeat_rule, a.repeat_group_id, a.repeat_index, a.order_id, a.remind_sms,
   a.reminded_at, a.note, a.created_by, a.created_at, a.updated_at, a.legacy_id,
   c.full_name AS customer_name, c.phone AS customer_phone, c.code AS customer_code,
   b.name AS branch_name`;
export type ApptServiceRow = SpaAppointmentService & { appointment_id: string };
export type ApptStaffRow = SpaAppointmentStaff & { appointment_id: string };

/** Ghép hàng lịch + dịch vụ + KTV + mã đơn thành DTO. Dùng chung cho route và pg.ts. */
export function assembleAppointments(
  rows: Row[],
  svcRows: ApptServiceRow[],
  staffRows: ApptStaffRow[],
  orderCodes: Map<string, string>,
): SpaAppointment[] {
  const svcByAppt = new Map<string, SpaAppointmentService[]>();
  for (const r of svcRows) {
    const { appointment_id, ...rest } = r;
    const list = svcByAppt.get(appointment_id) ?? [];
    list.push(rest);
    svcByAppt.set(appointment_id, list);
  }
  const staffByAppt = new Map<string, SpaAppointmentStaff[]>();
  for (const r of staffRows) {
    const { appointment_id, ...rest } = r;
    const list = staffByAppt.get(appointment_id) ?? [];
    list.push(rest);
    staffByAppt.set(appointment_id, list);
  }
  return rows.map((r) => {
    const id = String(r.id);
    return {
      ...(r as unknown as SpaAppointment),
      remind_sms: Number(r.remind_sms ?? 0),
      repeat_index: Number(r.repeat_index ?? 0),
      order_code: r.order_id ? (orderCodes.get(String(r.order_id)) ?? null) : null,
      services: svcByAppt.get(id) ?? [],
      staff: staffByAppt.get(id) ?? [],
      duration_min: diffMinutes(String(r.start_at), String(r.end_at)),
    };
  });
}

// ---------- danh sách ----------
// ---------- màn lịch theo cột KTV ----------
export type BoardStaffRow = { id: string; full_name: string; code: string | null };

/** Chia lịch đã đọc thành cột KTV + dải chưa ai nhận, tính khung giờ. Dùng chung cho route và pg.ts. */
export function buildBoard(
  day: string,
  from: string,
  to: string,
  own: string | null,
  items: SpaAppointment[],
  staffAll: BoardStaffRow[],
  missingDuration: SpaServiceDurationIssue,
): SpaAppointmentBoard {
  const staffRows = own ? staffAll.filter((s) => s.id === own) : staffAll;

  const byId = new Map(staffRows.map((s) => [s.id, { staff_id: s.id, staff_name: s.full_name, staff_code: s.code, items: [] as SpaAppointment[] }]));
  const unassigned: SpaAppointment[] = [];
  for (const a of items) {
    if (a.staff.length === 0) {
      // Lịch khách tự đặt chưa ai nhận → dải riêng ở đầu màn.
      unassigned.push(a);
      continue;
    }
    for (const s of a.staff) {
      if (own && s.staff_id !== own) continue;
      let col = byId.get(s.staff_id);
      if (!col) {
        col = { staff_id: s.staff_id, staff_name: s.staff_name ?? s.staff_id, staff_code: s.staff_code ?? null, items: [] };
        byId.set(s.staff_id, col);
      }
      col.items.push(a);
    }
  }

  // Khung giờ rút gọn quanh giờ làm thật: bám vào lịch sớm nhất / muộn nhất trong ngày,
  // đệm nửa khung mỗi đầu. Không có lịch thì lấy giờ làm mặc định.
  let openMin = SPA_APPT_OPEN_MIN;
  let closeMin = SPA_APPT_CLOSE_MIN;
  if (items.length > 0) {
    const starts = items.map((a) => (a.start_at < from ? 0 : minuteOfDay(a.start_at)));
    const ends = items.map((a) => (a.end_at > to ? 24 * 60 : minuteOfDay(a.end_at) || 24 * 60));
    const lo = Math.min(...starts, SPA_APPT_OPEN_MIN);
    const hi = Math.max(...ends, SPA_APPT_OPEN_MIN + SPA_APPT_SLOT_MIN);
    openMin = Math.max(0, Math.floor((lo - SPA_APPT_SLOT_MIN) / SPA_APPT_SLOT_MIN) * SPA_APPT_SLOT_MIN);
    closeMin = Math.min(24 * 60, Math.ceil((hi + SPA_APPT_SLOT_MIN) / SPA_APPT_SLOT_MIN) * SPA_APPT_SLOT_MIN);
    if (closeMin <= openMin) closeMin = openMin + SPA_APPT_SLOT_MIN * 2;
  }

  const byStatus: Record<string, number> = {};
  for (const a of items) byStatus[a.status] = (byStatus[a.status] ?? 0) + 1;

  return {
    date: day,
    open_min: openMin,
    close_min: closeMin,
    slot_min: SPA_APPT_SLOT_MIN,
    columns: [...byId.values()],
    unassigned,
    total: items.length,
    by_status: byStatus,
    missing_duration: missingDuration,
    scoped_to_self: own !== null,
  };
}

// ---------- khung giờ trống ----------
// ---------- ghi ----------

/**
 * Mã lịch hẹn tuần tự `LH-<số>` từ bộ đếm spa_seq 'appointment' — cấp nguyên tử trong transaction ghi (như mã đơn/khách),
 * không còn sinh ngẫu nhiên rồi kiểm-rồi-chèn (11-backend-postgres-s3.md mục 6.4).
 * Mã cũ (trước migration 075, và mã nhập từ hệ thống cũ) là 4 ký tự ngẫu nhiên không có dấu '-', nên tiền tố LH- không
 * bao giờ đụng mã cũ. Bản Postgres (pg.ts) dùng cùng hàm định dạng này với nextCodePg.
 */
export const APPT_SEQ = 'appointment';
export const apptSeqCode = (n: number): string => `LH-${n}`;

export interface RepeatRule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  interval: number;
}

/** RRULE rút gọn: `FREQ=WEEKLY;INTERVAL=2`. Không đọc được thì coi như lịch đơn. */
export function parseRepeat(rule?: string | null): RepeatRule | null {
  if (!rule) return null;
  const parts = Object.fromEntries(
    String(rule)
      .split(';')
      .map((x) => x.split('='))
      .filter((x) => x.length === 2)
      .map((x) => [String(x[0]).trim().toUpperCase(), String(x[1]).trim().toUpperCase()]),
  );
  const freq = parts.FREQ;
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY') return null;
  const interval = Math.max(1, Math.min(52, Number(parts.INTERVAL ?? 1) || 1));
  return { freq, interval };
}

export function occurrenceAt(startAt: string, rule: RepeatRule, index: number): string {
  if (index === 0) return startAt;
  const step = rule.interval * index;
  if (rule.freq === 'DAILY') return addDays(startAt, step);
  if (rule.freq === 'WEEKLY') return addDays(startAt, step * 7);
  return addMonthsVn(startAt, step);
}

/** Máy trạng thái lịch hẹn — 04-business-rules.md mục 8. */
export const STATUS_NEXT: Record<SpaApptStatus, SpaApptStatus[]> = {
  dat_online: ['chua_xac_nhan', 'huy'],
  chua_xac_nhan: ['xac_nhan', 'huy'],
  xac_nhan: ['da_den', 'khong_den', 'huy'],
  da_den: [],
  khong_den: [],
  huy: [],
};
// ---------- tạo đơn từ lịch ----------

/** Kiểm lịch có tạo đơn được không; trả người lập đơn. Dùng chung cho route và pg.ts. */
export function orderCreator(appt: SpaAppointment, actor: SpaActor): string {
  if (appt.order_id) {
    throw new SpaApptError('conflict', `Lịch này đã có đơn ${appt.order_code ?? appt.order_id}.`, 409);
  }
  if (appt.status === 'huy' || appt.status === 'khong_den') {
    throw new SpaApptError('conflict', 'Lịch đã huỷ hoặc khách không đến, không tạo đơn.', 409);
  }
  const createdBy = actor.staffId ?? appt.created_by;
  if (!createdBy) throw new SpaApptError('invalid', 'Tài khoản chưa gắn với nhân viên nên không ghi được người lập đơn.', 422);
  return createdBy;
}

/** Dòng đơn + tổng tiền sinh từ lịch: mỗi dịch vụ một dòng, giá snapshot; buổi trừ thẻ giá 0. */
export function orderPlan(appt: SpaAppointment, services: ServiceRow[]) {
  const cardItemOf = new Map(appt.services.map((s) => [s.service_id, s.card_item_id ?? null]));
  const mainStaff = appt.staff[0]?.staff_id ?? null;
  const lines = services.map((s) => {
    const cardItemId = cardItemOf.get(s.id) ?? null;
    const unitPrice = cardItemId ? 0 : s.sale_price > 0 ? s.sale_price : s.price;
    return {
      id: randomUUID(),
      kind: cardItemId ? 'tru_buoi' : 'dich_vu',
      service_id: s.id,
      card_item_id: cardItemId,
      name: s.name,
      unit_price: Math.round(unitPrice),
      amount: Math.round(unitPrice),
    };
  });
  const subtotal = lines.reduce((n, l) => n + l.amount, 0);
  const total = subtotal; // chưa giảm giá, chưa phí dịch vụ, chưa VAT — thu tiền làm ở màn POS
  const orderKind: 'ban' | 'tru_buoi' = lines.every((l) => l.kind === 'tru_buoi') ? 'tru_buoi' : 'ban';
  const status: 'cho_thanh_toan' | 'da_thanh_toan' = total > 0 ? 'cho_thanh_toan' : 'da_thanh_toan';
  return { lines, subtotal, total, orderKind, status, mainStaff };
}
