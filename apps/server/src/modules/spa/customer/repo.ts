// Lenxy SMP — truy vấn SQLite cho lát cắt Khách hàng.
// Mẫu bám theo apps/server/src/crm/repo.ts: prepared statement trần, không ORM,
// hàm ghi nhiều bảng chạy trong một transaction.
//
// LƯU Ý QUAN TRỌNG — bảng của lát cắt khác:
// Công nợ, tổng chi tiêu, thẻ đang chạy, lịch hẹn, hành trình đều phải đọc spa_order,
// spa_payment, spa_card, spa_card_item, spa_card_usage, spa_appointment, spa_prepaid_card.
// Những bảng đó do các lát cắt khác tạo ở migration SAU 061, nên lúc chạy có thể chưa tồn tại.
// Vì vậy mọi truy vấn chạm vào chúng đều đi qua hasTable(): chưa có bảng thì trả 0 / mảng rỗng
// chứ không ném lỗi, và overview đánh dấu `partial: true` để web biết số đang là tạm.
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { audit } from '../audit.js';
import { customerCode, nextCode } from '../ids.js';
import {
  spaNormPhone,
  spaIsValidPhone,
  type SpaCustomer,
  type SpaCustomerApptBrief,
  type SpaCustomerCardBrief,
  type SpaCustomerInput,
  type SpaCustomerListItem,
  type SpaCustomerListQueryParsed,
  type SpaCustomerMergeResult,
  type SpaCustomerOverview,
  type SpaCustomerPatch,
  type SpaCustomerTodo,
  type SpaList,
  type SpaMedicalRecord,
  type SpaMedicalRecordInput,
  type SpaPhoneCheck,
  type SpaPhoto,
  type SpaPhotoInput,
  type SpaTag,
  type SpaTimelineItem,
} from '@aios/shared';

type Db = Database.Database;
type Row = Record<string, unknown>;

/** Lỗi nghiệp vụ trả về đúng khuôn { error: { code, message, field? } } của 03-api-spec.md. */
export class SpaError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: 400 | 403 | 404 | 409 | 422 = 400,
    public field?: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

/** Người thao tác ghi vào nhật ký: id nhân viên / id phiên / 'system', kèm IP. */
export interface SpaActorRef {
  actorId: string;
  ip?: string;
}

/** Mốc "chưa quay lại": quá ngần này ngày không đến thì hiện việc "Mời quay lại". */
export const SPA_REVISIT_DAYS = 90;

export const nowIso = (): string => new Date().toISOString();

const q = <T = Row>(db: Db, sql: string, ...p: unknown[]): T[] => db.prepare(sql).all(...(p as never[])) as T[];
const q1 = <T = Row>(db: Db, sql: string, ...p: unknown[]): T | undefined => db.prepare(sql).get(...(p as never[])) as T | undefined;

/** Bỏ dấu + chữ thường để tìm kiếm tiếng Việt không phụ thuộc dấu. */
export function norm(s: string): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/** Bảng đã tồn tại chưa — chốt chặn cho mọi truy vấn chạm vào lát cắt chưa dựng. */
export function hasTable(db: Db, name: string): boolean {
  return !!q1(db, "SELECT name FROM sqlite_master WHERE type='table' AND name = ?", name);
}

/** Cache trong một request: tránh hỏi sqlite_master nhiều lần cho cùng một bảng. */
function tableSet(db: Db, names: string[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const n of names) out[n] = hasTable(db, n);
  return out;
}

// ---------- ánh xạ cột ----------

/** Các cột người dùng được ghi. Mã (code) và dấu thời gian do server giữ. */
export const WRITABLE = [
  'code2', 'full_name', 'phone', 'email', 'gender', 'birthday', 'job', 'facebook',
  'nationality', 'id_number', 'tax_code', 'address', 'province', 'district', 'ward',
  'branch_id', 'group_id', 'source_id', 'referrer_code', 'owner_staff_id', 'contact_staff_id',
  'bank_holder', 'bank_name', 'bank_account', 'note',
] as const;

/** Chuỗi rỗng ở ô tuỳ chọn lưu thành NULL cho sạch dữ liệu. */
function cell(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function cols(body: Record<string, unknown>): Row {
  const out: Row = {};
  for (const k of WRITABLE) {
    if (!(k in body) || body[k] === undefined) continue;
    out[k] = cell(body[k]);
  }
  const rawPhone = out.phone;
  if (typeof rawPhone === 'string') out.phone = spaNormPhone(rawPhone);
  if (out.full_name === null) throw new SpaError('invalid', 'Chưa nhập tên khách.', 400, 'full_name');
  return out;
}

/** Cùng luật làm sạch cột cho mọi backend (SQLite cũ và Postgres) — xem customer/store.ts. */
export const customerWritableColumns = cols;

// ---------- nhãn ----------

function tagsOf(db: Db, customerId: string): SpaTag[] {
  return q<SpaTag>(
    db,
    `SELECT t.id, t.name FROM spa_customer_tag ct JOIN spa_tag t ON t.id = ct.tag_id
     WHERE ct.customer_id = ? ORDER BY t.name`,
    customerId,
  );
}

/** Nhận danh sách TÊN nhãn; tên chưa có thì tạo mới trong spa_tag rồi gắn. */
function setTags(db: Db, customerId: string, names: string[]): void {
  const clean = [...new Set(names.map((n) => String(n).trim()).filter(Boolean))];
  db.prepare('DELETE FROM spa_customer_tag WHERE customer_id = ?').run(customerId);
  for (const name of clean) {
    const found = q1<{ id: string }>(db, 'SELECT id FROM spa_tag WHERE lower(name) = lower(?)', name);
    const id = found?.id ?? randomUUID();
    if (!found) db.prepare('INSERT INTO spa_tag (id, name) VALUES (?, ?)').run(id, name);
    db.prepare('INSERT OR IGNORE INTO spa_customer_tag (customer_id, tag_id) VALUES (?, ?)').run(customerId, id);
  }
}

// ---------- đọc hồ sơ ----------

const CUSTOMER_SELECT = `
  SELECT c.*, g.name AS group_name, s.name AS source_name, st.full_name AS owner_staff_name
  FROM spa_customer c
  LEFT JOIN spa_customer_group  g  ON g.id  = c.group_id
  LEFT JOIN spa_customer_source s  ON s.id  = c.source_id
  LEFT JOIN spa_staff           st ON st.id = c.owner_staff_id`;

export function getCustomer(db: Db, id: string, opts: { withDeleted?: boolean } = {}): SpaCustomer {
  const row = q1<Row>(db, `${CUSTOMER_SELECT} WHERE c.id = ?`, id);
  if (!row) throw new SpaError('not_found', 'Không tìm thấy khách hàng.', 404);
  if (row.deleted_at && !opts.withDeleted) throw new SpaError('not_found', 'Hồ sơ khách đã bị xoá.', 404);
  return { ...(row as unknown as SpaCustomer), tags: tagsOf(db, id) };
}

/** Hồ sơ đang giữ số điện thoại này (đã chuẩn hoá), bỏ qua chính mình khi sửa. */
export function findByPhone(db: Db, phone: string, excludeId?: string): SpaCustomer | null {
  const p = spaNormPhone(phone);
  if (!p) return null;
  const row = q1<Row>(
    db,
    `${CUSTOMER_SELECT} WHERE c.phone = ? AND c.deleted_at IS NULL ${excludeId ? 'AND c.id <> ?' : ''} LIMIT 1`,
    ...(excludeId ? [p, excludeId] : [p]),
  );
  return row ? { ...(row as unknown as SpaCustomer), tags: tagsOf(db, String(row.id)) } : null;
}

export function checkPhone(db: Db, raw: string, excludeId?: string): SpaPhoneCheck {
  const phone = spaNormPhone(raw);
  return { phone, valid: spaIsValidPhone(raw), duplicate: findByPhone(db, phone, excludeId) };
}

// ---------- danh sách ----------

/**
 * Mệnh đề JOIN + biểu thức tổng hợp. Bảng nào chưa có thì biểu thức rút về hằng số,
 * nhờ vậy cùng một câu SQL chạy được cả trước và sau khi lát cắt đơn hàng/thẻ lên.
 */
function aggParts(db: Db) {
  const t = tableSet(db, ['spa_order', 'spa_card']);
  const joins: string[] = [];
  if (t.spa_order) {
    joins.push(`LEFT JOIN (
      SELECT customer_id,
             SUM(total) AS total_spend, SUM(paid) AS paid_total, SUM(debt) AS debt,
             COUNT(*) AS order_count, MAX(ordered_at) AS last_visit_at, MIN(ordered_at) AS first_visit_at
      FROM spa_order WHERE status <> 'huy' AND customer_id IS NOT NULL
      GROUP BY customer_id) o ON o.customer_id = c.id`);
  }
  if (t.spa_card) {
    joins.push(`LEFT JOIN (
      SELECT customer_id, COUNT(*) AS active_card_count
      FROM spa_card WHERE status = 'active' GROUP BY customer_id) k ON k.customer_id = c.id`);
  }
  return {
    partial: !t.spa_order || !t.spa_card,
    joins: joins.join('\n'),
    spend: t.spa_order ? 'COALESCE(o.total_spend, 0)' : '0',
    paid: t.spa_order ? 'COALESCE(o.paid_total, 0)' : '0',
    debt: t.spa_order ? 'COALESCE(o.debt, 0)' : '0',
    orders: t.spa_order ? 'COALESCE(o.order_count, 0)' : '0',
    lastVisit: t.spa_order ? 'o.last_visit_at' : 'NULL',
    firstVisit: t.spa_order ? 'o.first_visit_at' : 'NULL',
    cards: t.spa_card ? 'COALESCE(k.active_card_count, 0)' : '0',
  };
}

export function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

/** Việc cần làm của một khách: ưu tiên tiền trước, rồi mới tới chăm sóc. */
export function todoOf(debt: number, lastVisitAt: string | null, createdAt: string): SpaCustomerTodo {
  if (debt > 0) return 'thu_no';
  // Chưa từng mua thì tính từ ngày tạo hồ sơ, để khách mới không bị gắn nhãn sai.
  const d = daysSince(lastVisitAt ?? createdAt);
  if (d !== null && d >= SPA_REVISIT_DAYS) return 'moi_quay_lai';
  return 'chua_toi_han';
}

export function listCustomers(db: Db, p: SpaCustomerListQueryParsed): SpaList<SpaCustomerListItem> {
  const a = aggParts(db);
  const where: string[] = ['c.deleted_at IS NULL'];
  const args: unknown[] = [];
  if (p.group_id) { where.push('c.group_id = ?'); args.push(p.group_id); }
  if (p.source_id) { where.push('c.source_id = ?'); args.push(p.source_id); }
  if (p.owner_staff_id) { where.push('c.owner_staff_id = ?'); args.push(p.owner_staff_id); }
  if (p.has_debt) where.push(`${a.debt} > 0`);
  if (p.has_active_card) where.push(`${a.cards} > 0`);
  if (p.no_visit_days) {
    // Lượt gặp gần nhất, chưa có thì lấy ngày tạo hồ sơ làm mốc.
    where.push(`julianday('now') - julianday(COALESCE(${a.lastVisit}, c.created_at)) >= ?`);
    args.push(p.no_visit_days);
  }
  if (p.new_days) {
    where.push(`julianday('now') - julianday(c.created_at) <= ?`);
    args.push(p.new_days);
  }

  const sql = `
    SELECT c.*, g.name AS group_name, s.name AS source_name, st.full_name AS owner_staff_name,
           ${a.spend} AS total_spend, ${a.debt} AS debt, ${a.orders} AS visit_count,
           ${a.lastVisit} AS last_visit_at, ${a.cards} AS active_card_count
    FROM spa_customer c
    LEFT JOIN spa_customer_group  g  ON g.id  = c.group_id
    LEFT JOIN spa_customer_source s  ON s.id  = c.source_id
    LEFT JOIN spa_staff           st ON st.id = c.owner_staff_id
    ${a.joins}
    WHERE ${where.join(' AND ')}`;

  let rows = q<Row>(db, sql, ...args);

  // Tìm kiếm bỏ dấu làm ở JS: SQLite LIKE không bỏ dấu tiếng Việt được.
  const needle = norm(String(p.q ?? ''));
  if (needle) {
    const digits = needle.replace(/\D/g, '');
    rows = rows.filter((r) => {
      const hay = norm([r.full_name, r.code, r.code2, r.email, r.facebook].filter(Boolean).join(' '));
      if (hay.includes(needle)) return true;
      return digits.length >= 3 && String(r.phone ?? '').includes(digits);
    });
  }

  const cmp: Record<string, (x: Row, y: Row) => number> = {
    name: (x, y) => String(x.full_name).localeCompare(String(y.full_name), 'vi'),
    spend: (x, y) => Number(y.total_spend) - Number(x.total_spend),
    debt: (x, y) => Number(y.debt) - Number(x.debt),
    last_visit: (x, y) => String(y.last_visit_at ?? '').localeCompare(String(x.last_visit_at ?? '')),
    recent: (x, y) => String(y.updated_at).localeCompare(String(x.updated_at)),
  };
  rows.sort(cmp[p.sort ?? 'recent'] ?? cmp.recent!);

  const total = rows.length;
  const size = p.size || 20;
  const page = Math.max(1, Math.min(p.page || 1, Math.max(1, Math.ceil(total / size))));
  const slice = rows.slice((page - 1) * size, page * size);

  const items: SpaCustomerListItem[] = slice.map((r) => {
    const debt = Number(r.debt ?? 0);
    const lastVisit = (r.last_visit_at as string | null) ?? null;
    return {
      ...(r as unknown as SpaCustomer),
      tags: tagsOf(db, String(r.id)),
      debt,
      total_spend: Number(r.total_spend ?? 0),
      visit_count: Number(r.visit_count ?? 0),
      last_visit_at: lastVisit,
      active_card_count: Number(r.active_card_count ?? 0),
      todo: todoOf(debt, lastVisit, String(r.created_at)),
    };
  });
  return { items, total, page, size };
}

// ---------- tạo / sửa ----------

/** Tạo khách + audit "create" trong CÙNG transaction: không có khách nào được tạo mà thiếu nhật ký. */
export function createCustomer(db: Db, body: SpaCustomerInput, actor: SpaActorRef): SpaCustomer {
  const phone = spaNormPhone(body.phone);
  if (!spaIsValidPhone(phone)) throw new SpaError('invalid', 'Số điện thoại không hợp lệ.', 422, 'phone');
  return db.transaction(() => {
    // Chống trùng ngay trong transaction: chỉ số điện thoại mới là khoá nhận diện khách.
    const dup = findByPhone(db, phone);
    if (dup) {
      throw new SpaError('duplicate_phone', `Số ${phone} đã thuộc về khách ${dup.full_name} (${dup.code}).`, 409, 'phone', { customer: dup });
    }
    const c = cols({ ...body, phone });
    if (!c.full_name) throw new SpaError('invalid', 'Chưa nhập tên khách.', 422, 'full_name');
    const id = randomUUID();
    const code = nextCode(db, 'customer', customerCode);
    const keys = ['id', 'code', ...Object.keys(c)];
    const values = [id, code, ...Object.values(c)];
    db.prepare(
      `INSERT INTO spa_customer (${keys.map((k) => `"${k}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
    ).run(...(values as never[]));
    if (body.tags) setTags(db, id, body.tags);
    const created = getCustomer(db, id);
    audit(db, { entity: 'spa_customer', entityId: id, action: 'create', after: created, actorId: actor.actorId, ip: actor.ip });
    return created;
  })();
}

export function updateCustomer(db: Db, id: string, body: SpaCustomerPatch, actor: SpaActorRef): SpaCustomer {
  return db.transaction(() => {
    const before = getCustomer(db, id); // ném 404 nếu hồ sơ không tồn tại hoặc đã xoá
    const c = cols(body as Record<string, unknown>);
    if (typeof c.phone === 'string') {
      if (!spaIsValidPhone(String(c.phone))) throw new SpaError('invalid', 'Số điện thoại không hợp lệ.', 422, 'phone');
      const dup = findByPhone(db, String(c.phone), id);
      if (dup) {
        throw new SpaError('duplicate_phone', `Số ${c.phone} đã thuộc về khách ${dup.full_name} (${dup.code}).`, 409, 'phone', { customer: dup });
      }
    }
    const keys = Object.keys(c);
    if (keys.length) {
      db.prepare(`UPDATE spa_customer SET ${keys.map((k) => `"${k}"=?`).join(',')}, updated_at=? WHERE id=?`)
        .run(...(Object.values(c) as never[]), nowIso(), id);
    } else {
      db.prepare('UPDATE spa_customer SET updated_at=? WHERE id=?').run(nowIso(), id);
    }
    if (body.tags) setTags(db, id, body.tags);
    const after = getCustomer(db, id);
    audit(db, { entity: 'spa_customer', entityId: id, action: 'update', before, after, actorId: actor.actorId, ip: actor.ip });
    return after;
  })();
}

// ---------- hồ sơ 360 ----------

function activeCards(db: Db, customerId: string): SpaCustomerCardBrief[] {
  if (!hasTable(db, 'spa_card')) return [];
  const withItems = hasTable(db, 'spa_card_item');
  const pkg = hasTable(db, 'spa_package');
  return q<SpaCustomerCardBrief>(
    db,
    `SELECT ca.id, ca.code, ${pkg ? 'p.name' : 'NULL'} AS package_name, ca.status,
            ${withItems ? "COALESCE((SELECT SUM(total) FROM spa_card_item WHERE card_id = ca.id), 0)" : '0'} AS total_sessions,
            ${withItems ? "COALESCE((SELECT SUM(used)  FROM spa_card_item WHERE card_id = ca.id), 0)" : '0'} AS used_sessions,
            ca.value, ca.paid, ca.expires_at
     FROM spa_card ca
     ${pkg ? 'LEFT JOIN spa_package p ON p.id = ca.package_id' : ''}
     WHERE ca.customer_id = ? AND ca.status = 'active'
     ORDER BY ca.created_at DESC`,
    customerId,
  );
}

function upcomingAppointments(db: Db, customerId: string): SpaCustomerApptBrief[] {
  if (!hasTable(db, 'spa_appointment')) return [];
  return q<SpaCustomerApptBrief>(
    db,
    `SELECT id, code, start_at, end_at, status, kind, note
     FROM spa_appointment
     WHERE customer_id = ? AND start_at >= datetime('now') AND status NOT IN ('huy','khong_den')
     ORDER BY start_at LIMIT 10`,
    customerId,
  );
}

function prepaidBalance(db: Db, customerId: string): number {
  if (!hasTable(db, 'spa_prepaid_card')) return 0;
  const r = q1<{ s: number }>(
    db,
    "SELECT COALESCE(SUM(balance),0) AS s FROM spa_prepaid_card WHERE customer_id = ? AND status = 'active'",
    customerId,
  );
  return Number(r?.s ?? 0);
}

export function customerOverview(db: Db, id: string): SpaCustomerOverview {
  const customer = getCustomer(db, id);
  const a = aggParts(db);
  const row = q1<Row>(
    db,
    `SELECT ${a.spend} AS total_spend, ${a.paid} AS paid_total, ${a.debt} AS debt,
            ${a.orders} AS order_count, ${a.lastVisit} AS last_visit_at, ${a.firstVisit} AS first_visit_at
     FROM spa_customer c ${a.joins} WHERE c.id = ?`,
    id,
  ) ?? {};

  const cards = activeCards(db, id);
  const totalSpend = Number(row.total_spend ?? 0);
  const orderCount = Number(row.order_count ?? 0);
  const lastVisit = (row.last_visit_at as string | null) ?? null;
  const debt = Number(row.debt ?? 0);

  return {
    customer,
    total_spend: totalSpend,
    paid_total: Number(row.paid_total ?? 0),
    debt,
    order_count: orderCount,
    // Lượt đến = số đơn chưa huỷ; khi lát cắt lịch hẹn lên có thể đổi sang đếm buổi đã đến.
    visit_count: orderCount,
    first_visit_at: (row.first_visit_at as string | null) ?? null,
    last_visit_at: lastVisit,
    days_since_visit: daysSince(lastVisit),
    avg_order_value: orderCount > 0 ? Math.round(totalSpend / orderCount) : 0,
    session_total: cards.reduce((s, c) => s + Number(c.total_sessions ?? 0), 0),
    session_used: cards.reduce((s, c) => s + Number(c.used_sessions ?? 0), 0),
    active_cards: cards,
    upcoming_appointments: upcomingAppointments(db, id),
    prepaid_balance: prepaidBalance(db, id),
    todo: todoOf(debt, lastVisit, customer.created_at),
    partial: a.partial,
  };
}

// ---------- hành trình ----------

/**
 * Gom mọi dấu vết của khách theo thời gian giảm dần. Mỗi nguồn là một truy vấn riêng,
 * nguồn nào chưa có bảng thì bỏ qua — nhờ vậy hành trình vẫn chạy khi mới có mỗi lát khách hàng.
 */
export function customerTimeline(db: Db, id: string, p: { page?: number; size?: number } = {}): SpaList<SpaTimelineItem> {
  getCustomer(db, id);
  const out: SpaTimelineItem[] = [];

  if (hasTable(db, 'spa_order')) {
    for (const r of q<Row>(
      db,
      `SELECT id, code, total, debt, status, ordered_at, note, kind FROM spa_order
       WHERE customer_id = ? ORDER BY ordered_at DESC LIMIT 500`,
      id,
    )) {
      out.push({
        id: `order:${String(r.id)}`,
        kind: 'order',
        at: String(r.ordered_at),
        title: r.kind === 'tru_buoi' ? `Trừ buổi · ${String(r.code)}` : `Đơn hàng ${String(r.code)}`,
        detail: String(r.status ?? ''),
        amount: Number(r.total ?? 0),
        ref_id: String(r.id),
        staff_name: null,
      });
    }
  }

  if (hasTable(db, 'spa_payment') && hasTable(db, 'spa_order')) {
    for (const r of q<Row>(
      db,
      `SELECT pm.id, pm.code, pm.amount, pm.method, pm.paid_at FROM spa_payment pm
       JOIN spa_order o ON o.id = pm.order_id
       WHERE o.customer_id = ? ORDER BY pm.paid_at DESC LIMIT 500`,
      id,
    )) {
      out.push({
        id: `payment:${String(r.id)}`,
        kind: 'payment',
        at: String(r.paid_at),
        title: Number(r.amount) < 0 ? `Hoàn tiền ${String(r.code)}` : `Thu tiền ${String(r.code)}`,
        detail: String(r.method ?? ''),
        amount: Number(r.amount ?? 0),
        ref_id: String(r.id),
        staff_name: null,
      });
    }
  }

  if (hasTable(db, 'spa_card_usage') && hasTable(db, 'spa_card_item') && hasTable(db, 'spa_card')) {
    const svc = hasTable(db, 'spa_service');
    for (const r of q<Row>(
      db,
      `SELECT u.id, u.seq, u.used_at, u.voided_at, u.note, ca.code AS card_code,
              ${svc ? 'sv.name' : 'NULL'} AS service_name, st.full_name AS staff_name
       FROM spa_card_usage u
       JOIN spa_card_item ci ON ci.id = u.card_item_id
       JOIN spa_card ca ON ca.id = ci.card_id
       ${svc ? 'LEFT JOIN spa_service sv ON sv.id = ci.service_id' : ''}
       LEFT JOIN spa_staff st ON st.id = u.staff_id
       WHERE ca.customer_id = ? ORDER BY u.used_at DESC LIMIT 500`,
      id,
    )) {
      out.push({
        id: `session:${String(r.id)}`,
        kind: 'session',
        at: String(r.used_at),
        title: `Buổi ${String(r.seq)} · ${String(r.service_name ?? r.card_code ?? '')}`.trim(),
        detail: r.voided_at ? 'Đã huỷ buổi' : ((r.note as string | null) ?? null),
        amount: null,
        ref_id: String(r.id),
        staff_name: (r.staff_name as string | null) ?? null,
      });
    }
  }

  if (hasTable(db, 'spa_appointment')) {
    for (const r of q<Row>(
      db,
      `SELECT id, code, start_at, status, kind, note FROM spa_appointment
       WHERE customer_id = ? ORDER BY start_at DESC LIMIT 500`,
      id,
    )) {
      out.push({
        id: `appointment:${String(r.id)}`,
        kind: 'appointment',
        at: String(r.start_at),
        title: `Lịch hẹn ${String(r.code)}`,
        detail: `${String(r.kind ?? '')} · ${String(r.status ?? '')}`,
        amount: null,
        ref_id: String(r.id),
        staff_name: null,
      });
    }
  }

  for (const r of q<Row>(
    db,
    `SELECT ph.id, ph.phase, ph.region, ph.taken_at, ph.url, st.full_name AS staff_name
     FROM spa_photo ph LEFT JOIN spa_staff st ON st.id = ph.created_by
     WHERE ph.customer_id = ? ORDER BY ph.taken_at DESC LIMIT 500`,
    id,
  )) {
    out.push({
      id: `photo:${String(r.id)}`,
      kind: 'photo',
      at: String(r.taken_at),
      title: r.phase === 'sau' ? 'Ảnh sau' : 'Ảnh trước',
      detail: (r.region as string | null) ?? null,
      amount: null,
      ref_id: String(r.url),
      staff_name: (r.staff_name as string | null) ?? null,
    });
  }

  const cus = q1<Row>(db, 'SELECT note, created_at FROM spa_customer WHERE id = ?', id);
  if (cus?.note) {
    out.push({
      id: `note:${id}`,
      kind: 'note',
      at: String(cus.created_at),
      title: 'Ghi chú hồ sơ',
      detail: String(cus.note),
      amount: null,
      ref_id: id,
      staff_name: null,
    });
  }

  out.sort((x, y) => y.at.localeCompare(x.at));
  const size = Math.min(Math.max(Number(p.size) || 30, 1), 200);
  const total = out.length;
  const page = Math.max(1, Math.min(Number(p.page) || 1, Math.max(1, Math.ceil(total / size))));
  return { items: out.slice((page - 1) * size, page * size), total, page, size };
}

// ---------- hồ sơ y tế ----------

export const MEDICAL_FIELDS = ['conditions', 'allergies', 'current_need', 'consult_guidance', 'consult_target', 'symptoms', 'extra'] as const;

export function getMedical(db: Db, customerId: string): SpaMedicalRecord {
  getCustomer(db, customerId);
  const row = q1<SpaMedicalRecord>(db, 'SELECT * FROM spa_medical_record WHERE customer_id = ?', customerId);
  if (row) return row;
  // Chưa có hồ sơ y tế thì trả bản rỗng để web khỏi phải xử lý 404.
  return {
    customer_id: customerId,
    conditions: null, allergies: null, current_need: null, consult_guidance: null,
    consult_target: null, symptoms: null, extra: null,
    updated_at: '',
  };
}

/** Ghi hồ sơ y tế, không audit — dùng bên trong saveMedical và mergeCustomers. */
function saveMedicalRow(db: Db, customerId: string, body: SpaMedicalRecordInput): SpaMedicalRecord {
  return db.transaction(() => {
    getCustomer(db, customerId);
    const values = MEDICAL_FIELDS.map((f) => cell((body as Record<string, unknown>)[f]));
    db.prepare(
      `INSERT INTO spa_medical_record (customer_id, ${MEDICAL_FIELDS.join(',')}, updated_at)
       VALUES (?, ${MEDICAL_FIELDS.map(() => '?').join(',')}, ?)
       ON CONFLICT(customer_id) DO UPDATE SET
         ${MEDICAL_FIELDS.map((f) => `${f}=excluded.${f}`).join(', ')}, updated_at=excluded.updated_at`,
    ).run(customerId, ...(values as never[]), nowIso());
    return getMedical(db, customerId);
  })();
}

export function saveMedical(db: Db, customerId: string, body: SpaMedicalRecordInput, actor: SpaActorRef): SpaMedicalRecord {
  return db.transaction(() => {
    const before = getMedical(db, customerId);
    const after = saveMedicalRow(db, customerId, body);
    audit(db, { entity: 'spa_medical_record', entityId: customerId, action: 'update', before, after, actorId: actor.actorId, ip: actor.ip });
    return after;
  })();
}

// ---------- ảnh trước/sau ----------

export function listPhotos(db: Db, customerId: string): SpaPhoto[] {
  getCustomer(db, customerId);
  return q<SpaPhoto>(db, 'SELECT * FROM spa_photo WHERE customer_id = ? ORDER BY taken_at DESC', customerId);
}

export function addPhoto(
  db: Db,
  customerId: string,
  body: SpaPhotoInput,
  actorStaffId: string | null,
  actor: SpaActorRef,
): SpaPhoto {
  return db.transaction(() => {
    getCustomer(db, customerId);
    const id = randomUUID();
    db.prepare(
      `INSERT INTO spa_photo (id, customer_id, card_usage_id, phase, region, url, taken_at, created_by)
       VALUES (?,?,?,?,?,?,?,?)`,
    ).run(id, customerId, cell(body.card_usage_id), body.phase ?? null, cell(body.region), body.url, body.taken_at || nowIso(), actorStaffId);
    const photo = q1<SpaPhoto>(db, 'SELECT * FROM spa_photo WHERE id = ?', id)!;
    audit(db, { entity: 'spa_photo', entityId: id, action: 'create', after: photo, actorId: actor.actorId, ip: actor.ip });
    return photo;
  })();
}

// ---------- gộp hồ sơ trùng ----------

/** Bảng có cột customer_id cần chuyển sang hồ sơ giữ lại khi gộp. */
export const MERGE_TABLES = ['spa_order', 'spa_appointment', 'spa_card', 'spa_prepaid_card', 'spa_photo'] as const;

export function mergeCustomers(db: Db, keepId: string, mergeId: string, actor: SpaActorRef): SpaCustomerMergeResult {
  if (!keepId || !mergeId || keepId === mergeId) throw new SpaError('invalid', 'Chọn hai hồ sơ khác nhau để gộp.', 422);
  return db.transaction(() => {
    const keep = getCustomer(db, keepId);
    const gone = getCustomer(db, mergeId);
    const moved: Record<string, number> = {};

    for (const t of MERGE_TABLES) {
      if (!hasTable(db, t)) continue; // bảng của lát cắt khác chưa dựng
      const r = db.prepare(`UPDATE ${t} SET customer_id = ? WHERE customer_id = ?`).run(keepId, mergeId);
      moved[t] = r.changes;
    }
    // Nhãn: gộp tập hợp, bỏ trùng.
    db.prepare('INSERT OR IGNORE INTO spa_customer_tag (customer_id, tag_id) SELECT ?, tag_id FROM spa_customer_tag WHERE customer_id = ?').run(keepId, mergeId);
    db.prepare('DELETE FROM spa_customer_tag WHERE customer_id = ?').run(mergeId);

    // Hồ sơ y tế: chỉ lấp ô nào hồ sơ giữ lại đang trống, không ghi đè thông tin đã có.
    const goneMed = q1<Row>(db, 'SELECT * FROM spa_medical_record WHERE customer_id = ?', mergeId);
    if (goneMed) {
      const keepMed = getMedical(db, keepId);
      // saveMedicalRow ghi CẢ bản ghi (ô thiếu trong body thành NULL), nên truyền đủ mọi ô: ô đang có của hồ sơ giữ lại
      // giữ nguyên, chỉ ô trống mới lấy giá trị hồ sơ bị gộp.
      const merged: Record<string, string | null> = {};
      let filled = false;
      for (const f of MEDICAL_FIELDS) {
        const cur = (keepMed as unknown as Row)[f] as string | null;
        if (!cur && goneMed[f]) {
          merged[f] = String(goneMed[f]);
          filled = true;
        } else merged[f] = cur ?? null;
      }
      if (filled || !keepMed.updated_at) saveMedicalRow(db, keepId, merged as SpaMedicalRecordInput);
      db.prepare('DELETE FROM spa_medical_record WHERE customer_id = ?').run(mergeId);
    }

    // Lấp các ô trống của hồ sơ giữ lại bằng dữ liệu hồ sơ bị gộp.
    const fillable = WRITABLE.filter((f) => f !== 'phone' && f !== 'full_name' && f !== 'note');
    const patch: Row = {};
    for (const f of fillable) {
      const cur = (keep as unknown as Row)[f];
      const old = (gone as unknown as Row)[f];
      if (!cur && old) patch[f] = old;
    }
    const noteParts = [keep.note, gone.note ? `— Gộp từ "${gone.full_name}" (${gone.phone}): ${gone.note}` : ''].filter(Boolean);
    if (noteParts.length) patch.note = noteParts.join('\n');
    if (!keep.code2 && gone.code2) patch.code2 = gone.code2;

    // Xoá mềm hồ sơ bị gộp TRƯỚC khi ghi hồ sơ giữ lại: chỉ mục duy nhất trên phone
    // chỉ xét bản ghi chưa xoá, nên bỏ qua bước này là đụng ràng buộc khi hai số giống nhau.
    db.prepare('UPDATE spa_customer SET deleted_at = ?, updated_at = ? WHERE id = ?').run(nowIso(), nowIso(), mergeId);
    const keys = Object.keys(patch);
    if (keys.length) {
      db.prepare(`UPDATE spa_customer SET ${keys.map((k) => `"${k}"=?`).join(',')}, updated_at=? WHERE id=?`)
        .run(...(Object.values(patch) as never[]), nowIso(), keepId);
    }
    const res = { customer: getCustomer(db, keepId), moved };
    audit(db, { entity: 'spa_customer', entityId: keepId, action: 'merge', before: { keep, merged: gone }, after: res, actorId: actor.actorId, ip: actor.ip });
    return res;
  })();
}

// ---------- danh mục dùng cho bộ lọc / form ----------

export function listGroups(db: Db): { id: string; name: string; sort: number }[] {
  return q(db, 'SELECT id, name, COALESCE(sort,0) AS sort FROM spa_customer_group ORDER BY sort, name');
}
export function listSources(db: Db): { id: string; name: string; sort: number }[] {
  return q(db, 'SELECT id, name, COALESCE(sort,0) AS sort FROM spa_customer_source ORDER BY sort, name');
}
export function listAllTags(db: Db): SpaTag[] {
  return q<SpaTag>(db, 'SELECT id, name FROM spa_tag ORDER BY name');
}
/** Nhân viên để chọn "NV phụ trách". Lát cắt đội ngũ chưa seed thì danh sách rỗng là đúng. */
export function listStaffBrief(db: Db): { id: string; full_name: string; code: string }[] {
  if (!hasTable(db, 'spa_staff')) return [];
  return q(db, "SELECT id, full_name, code FROM spa_staff WHERE status = 'active' ORDER BY full_name");
}

export interface SpaCustomerMeta {
  groups: { id: string; name: string; sort: number }[];
  sources: { id: string; name: string; sort: number }[];
  tags: SpaTag[];
  staff: { id: string; full_name: string; code: string }[];
  revisit_days: number;
}

/** Gói danh mục cho bộ lọc / form khách hàng trong một lần gọi. */
export function customerMeta(db: Db): SpaCustomerMeta {
  return {
    groups: listGroups(db),
    sources: listSources(db),
    tags: listAllTags(db),
    staff: listStaffBrief(db),
    revisit_days: SPA_REVISIT_DAYS,
  };
}
