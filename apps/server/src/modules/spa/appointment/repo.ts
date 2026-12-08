// Lenxy SMP — truy vấn lịch hẹn. Mọi hàm ghi nhiều bảng chạy trong một transaction.
// Hai quy tắc không được sai, cài ngay ở tầng này chứ không ở UI:
//   1. end_at = start_at + Σ duration_min; dịch vụ duration_min <= 0 thì từ chối tạo lịch (422).
//   2. Một KTV không có 2 lịch chồng giờ — kiểm cả khi tạo và khi đổi KTV (409 staff_busy).
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import {
  SPA_APPT_BUSY_STATUS,
  SPA_APPT_CLOSE_MIN,
  SPA_APPT_OPEN_MIN,
  SPA_APPT_REPEAT_COUNT,
  SPA_APPT_SLOT_MIN,
  type SpaAppointment,
  type SpaAppointmentBoard,
  type SpaAppointmentCreateResult,
  type SpaAppointmentInput,
  type SpaAppointmentListResult,
  type SpaAppointmentListQueryParsed,
  type SpaAppointmentPatch,
  type SpaAppointmentService,
  type SpaAppointmentStaff,
  type SpaApptClash,
  type SpaApptOrderResult,
  type SpaApptRemindInput,
  type SpaApptStatus,
  type SpaServiceDurationIssue,
  type SpaSlotQueryParsed,
  type SpaSlotResult,
} from '@aios/shared';
import { audit } from '../audit.js';
import { nextCode, orderCode } from '../ids.js';

type Db = Database.Database;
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

/**
 * Đọc dịch vụ và chặn ngay nếu thiếu thời lượng. Đây chính là thứ làm module lịch hẹn của
 * hệ thống cũ chết (27/27 dịch vụ để 0 phút): không có duration_min thì end_at vô nghĩa.
 */
export function loadServices(db: Db, ids: string[]): ServiceRow[] {
  const uniq = uniqServiceIds(ids);
  const rows = db
    .prepare(
      `SELECT id, code, name, COALESCE(duration_min, 0) AS duration_min, COALESCE(price, 0) AS price,
              COALESCE(sale_price, 0) AS sale_price
         FROM spa_service WHERE id IN (${uniq.map(() => '?').join(',')})`,
    )
    .all(...uniq) as ServiceRow[];
  return checkServices(uniq, rows);
}

/** Kiểm mẻ dịch vụ đã đọc: thiếu → 404, thời lượng 0 → 422. Dùng chung cho bản SQLite và Postgres. */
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

/** Đếm dịch vụ còn thiếu thời lượng — nuôi banner cảnh báo ở đầu màn lịch. */
export function missingDurationIssue(db: Db): SpaServiceDurationIssue {
  try {
    const rows = db
      .prepare(
        `SELECT name FROM spa_service
          WHERE COALESCE(duration_min, 0) <= 0 AND COALESCE(status, 'active') <> 'blocked'
          ORDER BY name LIMIT 200`,
      )
      .all() as { name: string }[];
    return { count: rows.length, names: rows.slice(0, 5).map((r) => r.name) };
  } catch {
    // Bảng spa_service thuộc lát cắt khác; chưa có thì coi như không có cảnh báo.
    return { count: 0, names: [] };
  }
}

// ---------- chồng giờ KTV ----------

const BUSY_LIST = SPA_APPT_BUSY_STATUS.map(() => '?').join(',');

/**
 * Lịch đang chiếm giờ của các KTV trong khoảng [startAt, endAt).
 * Điều kiện chồng: cũ.start < mới.end AND cũ.end > mới.start — hai lịch nối đuôi nhau không tính chồng.
 */
export function findClashes(
  db: Db,
  staffIds: string[],
  startAt: string,
  endAt: string,
  excludeIds: string[] = [],
): SpaApptClash[] {
  const ids = [...new Set(staffIds.filter(Boolean))];
  if (ids.length === 0) return [];
  const exclude = excludeIds.filter(Boolean);
  const sql =
    `SELECT a.id AS appointment_id, a.code, s.staff_id, st.full_name AS staff_name,
            a.start_at, a.end_at, c.full_name AS customer_name
       FROM spa_appointment_staff s
       JOIN spa_appointment a ON a.id = s.appointment_id
       LEFT JOIN spa_staff st ON st.id = s.staff_id
       LEFT JOIN spa_customer c ON c.id = a.customer_id
      WHERE s.staff_id IN (${ids.map(() => '?').join(',')})
        AND a.status IN (${BUSY_LIST})
        AND a.start_at < ? AND a.end_at > ?` +
    (exclude.length ? ` AND a.id NOT IN (${exclude.map(() => '?').join(',')})` : '') +
    ' ORDER BY a.start_at';
  return db.prepare(sql).all(...ids, ...SPA_APPT_BUSY_STATUS, endAt, startAt, ...exclude) as SpaApptClash[];
}

function assertFree(db: Db, staffIds: string[], startAt: string, endAt: string, excludeIds: string[] = []): void {
  const err = busyError(findClashes(db, staffIds, startAt, endAt, excludeIds));
  if (err) throw err;
}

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

const APPT_FROM =
  `FROM spa_appointment a
   LEFT JOIN spa_customer c ON c.id = a.customer_id
   LEFT JOIN spa_branch b ON b.id = a.branch_id`;

/** Bù services[] và staff[] cho một mẻ lịch bằng 2 truy vấn, không N+1. */
function hydrate(db: Db, rows: Row[]): SpaAppointment[] {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => String(r.id));
  const marks = ids.map(() => '?').join(',');

  const svcRows = db
    .prepare(
      `SELECT x.appointment_id, x.service_id, x.card_item_id,
              s.code AS service_code, s.name AS service_name, s.duration_min, s.price
         FROM spa_appointment_service x
         LEFT JOIN spa_service s ON s.id = x.service_id
        WHERE x.appointment_id IN (${marks})`,
    )
    .all(...ids) as ApptServiceRow[];

  const staffRows = db
    .prepare(
      `SELECT x.appointment_id, x.staff_id, st.full_name AS staff_name, st.code AS staff_code
         FROM spa_appointment_staff x
         LEFT JOIN spa_staff st ON st.id = x.staff_id
        WHERE x.appointment_id IN (${marks})`,
    )
    .all(...ids) as ApptStaffRow[];

  // order_code đọc rời vì bảng spa_order do lát cắt bán hàng tạo.
  const orderCodes = new Map<string, string>();
  const orderIds = [...new Set(rows.map((r) => r.order_id).filter(Boolean) as string[])];
  if (orderIds.length > 0) {
    try {
      const got = db
        .prepare(`SELECT id, code FROM spa_order WHERE id IN (${orderIds.map(() => '?').join(',')})`)
        .all(...orderIds) as { id: string; code: string }[];
      for (const o of got) orderCodes.set(o.id, o.code);
    } catch {
      // chưa có bảng đơn hàng: bỏ qua, mã đơn để null
    }
  }
  return assembleAppointments(rows, svcRows, staffRows, orderCodes);
}

export type ApptServiceRow = SpaAppointmentService & { appointment_id: string };
export type ApptStaffRow = SpaAppointmentStaff & { appointment_id: string };

/** Ghép hàng lịch + dịch vụ + KTV + mã đơn thành DTO. Dùng chung cho bản SQLite và Postgres. */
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

export function getAppointment(db: Db, id: string, actor?: SpaActor): SpaAppointment {
  const row = db.prepare(`SELECT ${APPT_COLS} ${APPT_FROM} WHERE a.id = ?`).get(id) as Row | undefined;
  if (!row) throw new SpaApptError('not_found', 'Không tìm thấy lịch hẹn.', 404);
  const appt = hydrate(db, [row])[0];
  if (!appt) throw new SpaApptError('not_found', 'Không tìm thấy lịch hẹn.', 404);
  const own = ownOnlyStaffId(actor);
  if (own && !appt.staff.some((s) => s.staff_id === own)) {
    throw new SpaApptError('not_found', 'Không tìm thấy lịch hẹn.', 404);
  }
  return appt;
}

// ---------- danh sách ----------

export function listAppointments(
  db: Db,
  q: SpaAppointmentListQueryParsed,
  actor?: SpaActor,
): SpaAppointmentListResult {
  const where: string[] = [];
  const args: unknown[] = [];

  if (q.from) {
    where.push('a.end_at > ?');
    args.push(toVnIso(parseVn(q.from)));
  }
  if (q.to) {
    // `to` là ngày thì lấy hết ngày đó.
    const to = /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? addDays(toVnIso(parseVn(q.to)), 1) : toVnIso(parseVn(q.to));
    where.push('a.start_at < ?');
    args.push(to);
  }
  if (q.status && q.status.length > 0) {
    where.push(`a.status IN (${q.status.map(() => '?').join(',')})`);
    args.push(...q.status);
  }
  if (q.kind && q.kind.length > 0) {
    where.push(`a.kind IN (${q.kind.map(() => '?').join(',')})`);
    args.push(...q.kind);
  }
  if (q.customer_id) {
    where.push('a.customer_id = ?');
    args.push(q.customer_id);
  }
  if (q.q) {
    where.push('(a.code = ? OR c.full_name LIKE ? OR c.phone LIKE ? OR a.walkin_name LIKE ? OR a.walkin_phone LIKE ?)');
    const like = `%${q.q}%`;
    args.push(q.q.toUpperCase(), like, like, like, like);
  }
  if (q.unassigned) {
    where.push('NOT EXISTS (SELECT 1 FROM spa_appointment_staff s WHERE s.appointment_id = a.id)');
  }

  // scope.appointment.own_only thắng mọi bộ lọc staff_id do client gửi lên.
  const own = ownOnlyStaffId(actor);
  const staffFilter = own ?? q.staff_id;
  if (staffFilter) {
    where.push('EXISTS (SELECT 1 FROM spa_appointment_staff s WHERE s.appointment_id = a.id AND s.staff_id = ?)');
    args.push(staffFilter);
  }

  const sql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const total = Number(
    (db.prepare(`SELECT COUNT(*) AS n ${APPT_FROM}${sql}`).get(...args) as { n: number }).n,
  );
  const order = q.sort === 'start_desc' ? 'DESC' : 'ASC';
  const size = q.size;
  const page = q.page;
  const rows = db
    .prepare(`SELECT ${APPT_COLS} ${APPT_FROM}${sql} ORDER BY a.start_at ${order}, a.code LIMIT ? OFFSET ?`)
    .all(...args, size, (page - 1) * size) as Row[];

  return { items: hydrate(db, rows), total, page, size, missing_duration: missingDurationIssue(db) };
}

// ---------- màn lịch theo cột KTV ----------

export function board(db: Db, date: string, actor?: SpaActor): SpaAppointmentBoard {
  const day = toVnIso(parseVn(date)).slice(0, 10);
  const { from, to } = dayRange(day);
  const own = ownOnlyStaffId(actor);

  const rows = db
    .prepare(`SELECT ${APPT_COLS} ${APPT_FROM} WHERE a.start_at < ? AND a.end_at > ? ORDER BY a.start_at, a.code`)
    .all(to, from) as Row[];
  let items = hydrate(db, rows);
  if (own) items = items.filter((a) => a.staff.some((s) => s.staff_id === own));

  // Cột là KTV nhận lịch được; giữ cả KTV đã nghỉ nếu hôm đó vẫn còn lịch của họ.
  let staffRows: { id: string; full_name: string; code: string | null }[] = [];
  try {
    staffRows = db
      .prepare(
        `SELECT id, full_name, code FROM spa_staff
          WHERE COALESCE(bookable, 1) = 1 AND COALESCE(status, 'active') = 'active'
          ORDER BY full_name`,
      )
      .all() as { id: string; full_name: string; code: string | null }[];
  } catch {
    staffRows = [];
  }
  return buildBoard(day, from, to, own, items, staffRows, missingDurationIssue(db));
}

export type BoardStaffRow = { id: string; full_name: string; code: string | null };

/** Chia lịch đã đọc thành cột KTV + dải chưa ai nhận, tính khung giờ. Dùng chung cho bản SQLite và Postgres. */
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

export function slots(db: Db, q: SpaSlotQueryParsed, actor?: SpaActor): SpaSlotResult {
  const day = toVnIso(parseVn(q.date)).slice(0, 10);
  const services = loadServices(db, q.service_ids); // ném 422 nếu còn dịch vụ 0 phút
  const duration = sumDuration(services);

  const own = ownOnlyStaffId(actor);
  let staffRows: { id: string; full_name: string }[] = [];
  try {
    staffRows = db
      .prepare(
        `SELECT id, full_name FROM spa_staff
          WHERE COALESCE(bookable, 1) = 1 AND COALESCE(status, 'active') = 'active'
          ORDER BY full_name`,
      )
      .all() as { id: string; full_name: string }[];
  } catch {
    staffRows = [];
  }
  const want = own ?? q.staff_id;
  if (want) staffRows = staffRows.filter((s) => s.id === want);

  const exclude = q.exclude_id ? [q.exclude_id] : [];
  const dayStart = dayRange(day).from;
  const out = staffRows.map((s) => {
    const list = [];
    for (let m = SPA_APPT_OPEN_MIN; m + duration <= SPA_APPT_CLOSE_MIN; m += SPA_APPT_SLOT_MIN) {
      const start = addMinutes(dayStart, m);
      const end = addMinutes(start, duration);
      list.push({ start_at: start, end_at: end, free: findClashes(db, [s.id], start, end, exclude).length === 0 });
    }
    return { staff_id: s.id, staff_name: s.full_name, slots: list, free_count: list.filter((x) => x.free).length };
  });

  return { date: day, duration_min: duration, slot_min: SPA_APPT_SLOT_MIN, staff: out, missing_duration: missingDurationIssue(db) };
}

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

interface InsertArgs {
  input: SpaAppointmentInput;
  services: ServiceRow[];
  startAt: string;
  endAt: string;
  repeatGroupId: string | null;
  repeatIndex: number;
  actor: SpaActor;
}

/** Chèn một hàng lịch + dịch vụ + KTV. Gọi trong transaction của hàm ngoài. */
function insertOne(db: Db, a: InsertArgs): string {
  const id = randomUUID();
  const code = nextCode(db, APPT_SEQ, apptSeqCode);
  const now = nowVn();
  const staffIds = [...new Set((a.input.staff_ids ?? []).filter(Boolean))];
  const status: SpaApptStatus = a.input.status ?? (staffIds.length === 0 && a.input.source === 'online' ? 'dat_online' : 'chua_xac_nhan');

  db.prepare(
    `INSERT INTO spa_appointment
       (id, code, customer_id, walkin_name, walkin_phone, branch_id, kind, start_at, end_at, status, source,
        repeat_rule, repeat_group_id, repeat_index, remind_sms, note, created_by, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    id,
    code,
    a.input.customer_id ?? null,
    a.input.walkin_name ?? null,
    a.input.walkin_phone ?? null,
    a.input.branch_id ?? null,
    a.input.kind,
    a.startAt,
    a.endAt,
    status,
    a.input.source ?? 'nhan_vien',
    a.input.repeat_rule ?? null,
    a.repeatGroupId,
    a.repeatIndex,
    a.input.remind_sms ? 1 : 0,
    a.input.note ?? null,
    a.actor.staffId ?? null,
    now,
    now,
  );

  const svcStmt = db.prepare('INSERT INTO spa_appointment_service (appointment_id, service_id, card_item_id) VALUES (?,?,?)');
  for (const s of a.services) svcStmt.run(id, s.id, a.input.card_item_ids?.[s.id] ?? null);
  const staffStmt = db.prepare('INSERT INTO spa_appointment_staff (appointment_id, staff_id) VALUES (?,?)');
  for (const sid of staffIds) staffStmt.run(id, sid);
  return id;
}

export function createAppointment(db: Db, input: SpaAppointmentInput, actor: SpaActor): SpaAppointmentCreateResult {
  const services = loadServices(db, input.service_ids); // 422 nếu còn dịch vụ 0 phút
  const duration = sumDuration(services);
  const startAt = toVnIso(parseVn(input.start_at));
  const endAt = addMinutes(startAt, duration);
  const staffIds = [...new Set((input.staff_ids ?? []).filter(Boolean))];
  const rule = parseRepeat(input.repeat_rule);

  const run = db.transaction((): SpaAppointmentCreateResult => {
    assertFree(db, staffIds, startAt, endAt);
    const firstId = insertOne(db, { input, services, startAt, endAt, repeatGroupId: null, repeatIndex: 0, actor });

    const repeats: SpaAppointment[] = [];
    const skipped: { start_at: string; reason: 'staff_busy' }[] = [];
    if (rule) {
      // Lịch lặp sinh sẵn SPA_APPT_REPEAT_COUNT kỳ, tính cả kỳ đầu. Mỗi kỳ là một hàng
      // độc lập nên sửa một kỳ sau này chỉ ảnh hưởng đúng kỳ đó.
      db.prepare('UPDATE spa_appointment SET repeat_group_id = ? WHERE id = ?').run(firstId, firstId);
      for (let i = 1; i < SPA_APPT_REPEAT_COUNT; i++) {
        const s = occurrenceAt(startAt, rule, i);
        const e = addMinutes(s, duration);
        if (findClashes(db, staffIds, s, e).length > 0) {
          skipped.push({ start_at: s, reason: 'staff_busy' });
          continue;
        }
        const rid = insertOne(db, { input, services, startAt: s, endAt: e, repeatGroupId: firstId, repeatIndex: i, actor });
        repeats.push(getAppointment(db, rid));
      }
    }

    const appointment = getAppointment(db, firstId);
    audit(db, {
      entity: 'spa_appointment', entityId: firstId, action: 'create',
      after: { ...appointment, repeats: repeats.length, skipped: skipped.length },
      actorId: actor.id, ip: actor.ip,
    });
    for (const r of repeats) {
      audit(db, { entity: 'spa_appointment', entityId: r.id, action: 'create_repeat', after: r, actorId: actor.id, ip: actor.ip });
    }
    return { appointment, repeats, skipped };
  });
  return run();
}

export function updateAppointment(db: Db, id: string, patch: SpaAppointmentPatch, actor: SpaActor): SpaAppointment {
  const run = db.transaction((): SpaAppointment => {
    const before = getAppointment(db, id, actor);
    if (before.status === 'huy') throw new SpaApptError('conflict', 'Lịch đã huỷ, không sửa được.', 409);

    const serviceIds = patch.service_ids ?? before.services.map((s) => s.service_id);
    const services = loadServices(db, serviceIds);
    const duration = sumDuration(services);
    const startAt = patch.start_at ? toVnIso(parseVn(patch.start_at)) : before.start_at;
    const endAt = addMinutes(startAt, duration);
    const staffIds = patch.staff_ids ? [...new Set(patch.staff_ids.filter(Boolean))] : before.staff.map((s) => s.staff_id);

    assertFree(db, staffIds, startAt, endAt, [id]);

    const set: string[] = [];
    const args: unknown[] = [];
    const put = (col: string, v: unknown) => {
      set.push(`${col} = ?`);
      args.push(v);
    };
    if (patch.customer_id !== undefined) put('customer_id', patch.customer_id || null);
    if (patch.walkin_name !== undefined) put('walkin_name', patch.walkin_name || null);
    if (patch.walkin_phone !== undefined) put('walkin_phone', patch.walkin_phone || null);
    if (patch.branch_id !== undefined) put('branch_id', patch.branch_id || null);
    if (patch.kind !== undefined) put('kind', patch.kind);
    if (patch.status !== undefined) put('status', patch.status);
    if (patch.source !== undefined) put('source', patch.source);
    if (patch.note !== undefined) put('note', patch.note || null);
    if (patch.remind_sms !== undefined) put('remind_sms', patch.remind_sms ? 1 : 0);
    // repeat_rule chỉ ghi lên đúng kỳ này; không sinh thêm kỳ mới khi sửa.
    if (patch.repeat_rule !== undefined) put('repeat_rule', patch.repeat_rule || null);
    put('start_at', startAt);
    put('end_at', endAt);
    put('updated_at', nowVn());
    db.prepare(`UPDATE spa_appointment SET ${set.join(', ')} WHERE id = ?`).run(...args, id);

    if (patch.service_ids) {
      db.prepare('DELETE FROM spa_appointment_service WHERE appointment_id = ?').run(id);
      const stmt = db.prepare('INSERT INTO spa_appointment_service (appointment_id, service_id, card_item_id) VALUES (?,?,?)');
      for (const s of services) stmt.run(id, s.id, patch.card_item_ids?.[s.id] ?? null);
    }
    if (patch.staff_ids) {
      db.prepare('DELETE FROM spa_appointment_staff WHERE appointment_id = ?').run(id);
      const stmt = db.prepare('INSERT INTO spa_appointment_staff (appointment_id, staff_id) VALUES (?,?)');
      for (const sid of staffIds) stmt.run(id, sid);
    }

    const after = getAppointment(db, id);
    audit(db, { entity: 'spa_appointment', entityId: id, action: 'update', before, after, actorId: actor.id, ip: actor.ip });
    return after;
  });
  return run();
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

export function setStatus(db: Db, id: string, status: SpaApptStatus, actor: SpaActor): SpaAppointment {
  const run = db.transaction((): SpaAppointment => {
    const before = getAppointment(db, id, actor);
    if (before.status === status) return before;
    if (!STATUS_NEXT[before.status].includes(status)) {
      throw new SpaApptError('conflict', `Không chuyển được lịch từ "${before.status}" sang "${status}".`, 409);
    }
    db.prepare('UPDATE spa_appointment SET status = ?, updated_at = ? WHERE id = ?').run(status, nowVn(), id);
    const after = getAppointment(db, id);
    audit(db, { entity: 'spa_appointment', entityId: id, action: `status:${status}`, before, after, actorId: actor.id, ip: actor.ip });
    return after;
  });
  return run();
}

/** Gán / đổi KTV. Kiểm chồng giờ lại từ đầu: đây là cửa thứ hai lịch trùng hay lọt qua. */
export function assignStaff(db: Db, id: string, staffIds: string[], actor: SpaActor): SpaAppointment {
  const run = db.transaction((): SpaAppointment => {
    const before = getAppointment(db, id, actor);
    const ids = [...new Set(staffIds.filter(Boolean))];
    assertFree(db, ids, before.start_at, before.end_at, [id]);

    db.prepare('DELETE FROM spa_appointment_staff WHERE appointment_id = ?').run(id);
    const stmt = db.prepare('INSERT INTO spa_appointment_staff (appointment_id, staff_id) VALUES (?,?)');
    for (const sid of ids) stmt.run(id, sid);

    // Khách tự đặt, nay có người nhận → rời dải "chưa ai nhận".
    const next = before.status === 'dat_online' && ids.length > 0 ? 'chua_xac_nhan' : before.status;
    db.prepare('UPDATE spa_appointment SET status = ?, updated_at = ? WHERE id = ?').run(next, nowVn(), id);

    const after = getAppointment(db, id);
    audit(db, { entity: 'spa_appointment', entityId: id, action: 'assign', before, after, actorId: actor.id, ip: actor.ip });
    return after;
  });
  return run();
}

export function remind(db: Db, id: string, body: SpaApptRemindInput, actor: SpaActor): SpaAppointment {
  const run = db.transaction((): SpaAppointment => {
    const before = getAppointment(db, id, actor);
    const flag = body.remind_sms === undefined ? before.remind_sms : body.remind_sms ? 1 : 0;
    const at = body.sent ? nowVn() : before.reminded_at ?? null;
    db.prepare('UPDATE spa_appointment SET remind_sms = ?, reminded_at = ?, updated_at = ? WHERE id = ?')
      .run(flag, at, nowVn(), id);
    const after = getAppointment(db, id);
    audit(db, { entity: 'spa_appointment', entityId: id, action: 'remind', before, after, actorId: actor.id, ip: actor.ip });
    return after;
  });
  return run();
}

/** Xoá hẳn một lịch. Lịch đã sinh đơn thì không xoá — huỷ đơn trước, dấu vết tiền phải giữ. */
export function removeAppointment(db: Db, id: string, actor: SpaActor): void {
  const run = db.transaction(() => {
    const before = getAppointment(db, id, actor);
    if (before.order_id) {
      throw new SpaApptError('conflict', `Lịch đã sinh đơn ${before.order_code ?? before.order_id}, không xoá được.`, 409);
    }
    db.prepare('DELETE FROM spa_appointment WHERE id = ?').run(id); // services/staff xoá theo ON DELETE CASCADE
    audit(db, { entity: 'spa_appointment', entityId: id, action: 'delete', before, actorId: actor.id, ip: actor.ip });
  });
  run();
}

// ---------- tạo đơn từ lịch ----------

/** Kiểm lịch có tạo đơn được không; trả người lập đơn. Dùng chung cho bản SQLite và Postgres. */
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

/**
 * Sinh đơn hàng từ lịch: mỗi dịch vụ một dòng, giá snapshot tại thời điểm tạo đơn.
 * Buổi trừ thẻ (có card_item_id) thành dòng `tru_buoi` giá 0 theo 04-business-rules.md mục 1.
 */
export function createOrderFromAppointment(db: Db, id: string, actor: SpaActor): SpaApptOrderResult {
  const run = db.transaction((): SpaApptOrderResult => {
    const appt = getAppointment(db, id, actor);
    const createdBy = orderCreator(appt, actor);
    const services = loadServices(db, appt.services.map((s) => s.service_id));
    const { lines, subtotal, total, orderKind, status, mainStaff } = orderPlan(appt, services);

    const orderId = randomUUID();
    const code = nextCode(db, 'order', orderCode);
    const now = nowVn();

    db.prepare(
      `INSERT INTO spa_order
         (id, code, customer_id, walkin_name, walkin_phone, branch_id, kind, subtotal, discount,
          service_charge, vat, total, paid, debt, status, note, created_by, ordered_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,0,0,0,?,0,?,?,?,?,?,?)`,
    ).run(
      orderId, code, appt.customer_id ?? null, appt.walkin_name ?? null, appt.walkin_phone ?? null,
      appt.branch_id ?? null, orderKind, subtotal, total, total, status,
      `Sinh từ lịch hẹn ${appt.code}`, createdBy, now, now,
    );

    const lineStmt = db.prepare(
      `INSERT INTO spa_order_line
         (id, order_id, kind, service_id, card_item_id, name_snapshot, unit_price, qty, discount, amount, staff_id)
       VALUES (?,?,?,?,?,?,?,1,0,?,?)`,
    );
    for (const l of lines) {
      lineStmt.run(l.id, orderId, l.kind, l.service_id, l.card_item_id, l.name, l.unit_price, l.amount, mainStaff);
    }

    // Lịch đã sinh đơn nghĩa là khách đã tới.
    db.prepare('UPDATE spa_appointment SET order_id = ?, status = ?, updated_at = ? WHERE id = ?')
      .run(orderId, 'da_den', now, id);

    const after = getAppointment(db, id);
    audit(db, {
      entity: 'spa_appointment', entityId: id, action: 'create_order',
      before: appt, after, actorId: actor.id, ip: actor.ip,
    });
    audit(db, {
      entity: 'spa_order', entityId: orderId, action: 'create_from_appointment',
      after: { id: orderId, code, total, status, appointment_id: id }, actorId: actor.id, ip: actor.ip,
    });

    return { appointment: after, order: { id: orderId, code, total, status } };
  });
  return run();
}
