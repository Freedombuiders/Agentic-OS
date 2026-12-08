// Lenxy SMP — truy vấn và ghi dữ liệu cho lát cắt bán hàng.
//
// Ba nguyên tắc chi phối cả file:
//  1. Server tự tính lại mọi con số tiền (money.ts → spaComputeTotals). Con số client gửi lên
//     chỉ để đối chiếu; lệch thì 422 amount_mismatch.
//  2. Trạng thái đơn suy ra từ tiền, không có đường nào đặt status bằng tay.
//  3. Không xoá cứng bản ghi tiền. Phiếu thu sai thì lập phiếu đối ứng; đơn sai thì huỷ có dấu vết.
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type { SpaDebtBucket, SpaOrderLineKind } from '@aios/shared';
import { spaDebtBucket } from '@aios/shared';
import { audit } from '../audit.js';
import { nextCode, orderCode, pad, paymentCode } from '../ids.js';
import { issueCardsForOrder, tableExists } from './cards.js';
import {
  SpaOrderError,
  assertMoneySane,
  assertNoMismatch,
  spaComputeTotals,
  spaDebtAgeDays,
  spaRound,
  toMoney,
  toPercent,
  toQty,
} from './money.js';

type Db = Database.Database;
type Row = Record<string, unknown>;

/** Người đang thao tác. staffId luôn là id trong spa_staff (routes.ts giải ra trước khi gọi repo). */
export interface SpaActor {
  staffId: string;
  ip?: string;
}

export const nowIso = (): string => new Date().toISOString();
const log = (msg: string): void => {
  // Ghi ra stderr của tiến trình server; ctx.log được truyền xuống ở routes.ts khi cần.
  console.warn(msg);
};

// ---------------------------------------------------------------- đọc

const ORDER_COLS = `id, code, customer_id, walkin_name, walkin_phone, branch_id, kind,
  subtotal, discount, service_charge, vat, total, paid, debt,
  discount_amount, discount_percent, service_charge_percent, vat_percent,
  status, promo_code, room_bed, note, consultant_staff_id, marketing_staff_id,
  created_by, ordered_at, created_at, updated_at, cancelled_at, cancel_reason`;

function orderRow(db: Db, id: string): Row {
  const row = db.prepare(`SELECT ${ORDER_COLS} FROM spa_order WHERE id = ?`).get(id) as Row | undefined;
  if (!row) throw new SpaOrderError('not_found', 'Không tìm thấy đơn hàng.', 404);
  return row;
}

function linesOf(db: Db, orderId: string): Row[] {
  return db
    .prepare(
      `SELECT id, order_id, kind, service_id, product_id, package_id, card_item_id, prepaid_value_id,
              name_snapshot, unit_price, qty, discount, amount, staff_id, note, sort
         FROM spa_order_line WHERE order_id = ? ORDER BY sort, rowid`,
    )
    .all(orderId) as Row[];
}

function paymentsOf(db: Db, orderId: string): Row[] {
  return db
    .prepare(
      `SELECT id, code, order_id, card_id, method, amount, paid_at, created_by, note,
              reverses_payment_id, created_at
         FROM spa_payment WHERE order_id = ? ORDER BY paid_at, rowid`,
    )
    .all(orderId) as Row[];
}

/** Tên nhân viên / khách hàng chỉ tra khi bảng của lát cắt kia đã có. */
function staffNames(db: Db, ids: (string | null | undefined)[]): Map<string, string> {
  const out = new Map<string, string>();
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  if (!list.length || !tableExists(db, 'spa_staff')) return out;
  const rows = db
    .prepare(`SELECT id, full_name FROM spa_staff WHERE id IN (${list.map(() => '?').join(',')})`)
    .all(...list) as { id: string; full_name: string }[];
  for (const r of rows) out.set(r.id, r.full_name);
  return out;
}

function customerBrief(db: Db, id: string | null): { name: string | null; phone: string | null } {
  if (!id || !tableExists(db, 'spa_customer')) return { name: null, phone: null };
  const r = db.prepare('SELECT full_name, phone FROM spa_customer WHERE id = ?').get(id) as
    | { full_name: string; phone: string }
    | undefined;
  return { name: r?.full_name ?? null, phone: r?.phone ?? null };
}

function shapeOrder(db: Db, row: Row, opts: { lines?: boolean; payments?: boolean } = {}): Row {
  const id = String(row.id);
  const cust = customerBrief(db, (row.customer_id as string | null) ?? null);
  const names = staffNames(db, [row.created_by as string]);
  const debt = Number(row.debt ?? 0);
  return {
    ...row,
    customer_name: cust.name ?? (row.walkin_name as string | null) ?? null,
    customer_phone: cust.phone ?? (row.walkin_phone as string | null) ?? null,
    created_by_name: names.get(String(row.created_by)) ?? null,
    debt_age_days: debt > 0 ? spaDebtAgeDays(String(row.ordered_at)) : null,
    lines: opts.lines === false ? [] : linesOf(db, id),
    payments: opts.payments === false ? [] : paymentsOf(db, id),
  };
}

export function getOrder(db: Db, id: string): Row {
  return shapeOrder(db, orderRow(db, id));
}

export interface ListQuery {
  status?: string;
  from?: string;
  to?: string;
  customer_id?: string;
  has_debt?: string | boolean;
  q?: string;
  sort?: string;
  page?: number | string;
  size?: number | string;
}

const truthy = (v: unknown): boolean => v === true || v === 1 || v === '1' || v === 'true';

/** GET /orders — lọc status, from, to, customer_id, has_debt; kèm dải công nợ theo tuổi nợ. */
export function listOrders(db: Db, q: ListQuery): Row {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.status) {
    where.push('status = ?');
    args.push(q.status);
  }
  if (q.from) {
    where.push('ordered_at >= ?');
    args.push(q.from);
  }
  if (q.to) {
    where.push('ordered_at <= ?');
    args.push(q.to);
  }
  if (q.customer_id) {
    where.push('customer_id = ?');
    args.push(q.customer_id);
  }
  if (truthy(q.has_debt)) where.push("debt > 0 AND status <> 'huy'");
  if (q.q) {
    where.push("(code LIKE ? OR IFNULL(walkin_name, '') LIKE ? OR IFNULL(walkin_phone, '') LIKE ?)");
    const like = `%${q.q}%`;
    args.push(like, like, like);
  }
  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const page = Math.max(1, Number(q.page ?? 1) || 1);
  const size = Math.min(200, Math.max(1, Number(q.size ?? 20) || 20));
  // sort = 'debt': đơn còn nợ lên trước, nợ lâu nhất lên đầu — đúng thứ tự màn Đơn hàng cần.
  const order =
    q.sort === 'debt'
      ? "CASE WHEN debt > 0 AND status <> 'huy' THEN 0 ELSE 1 END, ordered_at ASC"
      : 'ordered_at DESC, rowid DESC';

  const total = (db.prepare(`SELECT COUNT(*) AS n FROM spa_order ${sql}`).get(...args) as { n: number }).n;
  const rows = db
    .prepare(`SELECT ${ORDER_COLS} FROM spa_order ${sql} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...args, size, (page - 1) * size) as Row[];

  // Dải công nợ theo tuổi nợ, tính trên toàn bộ tập đã lọc chứ không chỉ trang hiện tại.
  const debtRows = db
    .prepare(`SELECT ordered_at, debt FROM spa_order ${sql ? `${sql} AND` : 'WHERE'} debt > 0 AND status <> 'huy'`)
    .all(...args) as { ordered_at: string; debt: number }[];
  const buckets = new Map<SpaDebtBucket['key'], SpaDebtBucket>([
    ['0-7', { key: '0-7', orders: 0, debt: 0 }],
    ['8-30', { key: '8-30', orders: 0, debt: 0 }],
    ['31-90', { key: '31-90', orders: 0, debt: 0 }],
    ['90+', { key: '90+', orders: 0, debt: 0 }],
  ]);
  for (const r of debtRows) {
    const b = buckets.get(spaDebtBucket(spaDebtAgeDays(r.ordered_at)))!;
    b.orders += 1;
    b.debt += r.debt;
  }

  return {
    items: rows.map((r) => shapeOrder(db, r, { payments: false })),
    total,
    page,
    size,
    debt_buckets: [...buckets.values()],
  };
}

// ---------------------------------------------------------------- chuẩn hoá dòng hàng

interface NormLine {
  kind: SpaOrderLineKind;
  service_id: string | null;
  product_id: string | null;
  package_id: string | null;
  card_item_id: string | null;
  prepaid_value_id: string | null;
  name_snapshot: string;
  unit_price: number;
  qty: number;
  discount: number;
  staff_id: string | null;
  note: string | null;
  /** Con số client tính sẵn, chỉ để đối chiếu. */
  expectAmount?: number;
}

/** Giá bán hiện hành: sale_price > 0 thì ưu tiên, nếu không lấy price. */
function catalogPrice(r: { price?: number; sale_price?: number } | undefined): number | null {
  if (!r) return null;
  if (r.sale_price && r.sale_price > 0) return r.sale_price;
  return r.price ?? null;
}

/**
 * Lấy ảnh chụp tên + giá tại thời điểm bán.
 * Danh mục chưa có bảng (lát cắt khác chưa chạy) thì bắt buộc client gửi kèm name_snapshot
 * và unit_price — thà bắt gửi đủ còn hơn bán ra một dòng không biết tên, không biết giá.
 */
function snapshot(db: Db, raw: Row, index: number): { name: string; price: number } {
  const given = typeof raw.name_snapshot === 'string' && raw.name_snapshot.trim() ? raw.name_snapshot.trim() : null;
  const givenPrice = raw.unit_price === undefined || raw.unit_price === null ? null : toMoney(raw.unit_price, `lines.${index}.unit_price`, { min: 0 });
  const kind = String(raw.kind);

  if (kind === 'tru_buoi') {
    // Dòng trừ buổi luôn 0đ. Tên lấy từ dịch vụ của card_item nếu tra được.
    let name = given;
    if (!name && raw.card_item_id && tableExists(db, 'spa_card_item') && tableExists(db, 'spa_service')) {
      const r = db
        .prepare('SELECT s.name AS name FROM spa_card_item i JOIN spa_service s ON s.id = i.service_id WHERE i.id = ?')
        .get(raw.card_item_id) as { name: string } | undefined;
      name = r?.name ?? null;
    }
    return { name: name ?? 'Trừ buổi', price: 0 };
  }

  const table = kind === 'dich_vu' ? 'spa_service' : kind === 'san_pham' ? 'spa_product' : kind === 'goi_lieu_trinh' ? 'spa_package' : 'spa_prepaid_value';
  const refKey = kind === 'dich_vu' ? 'service_id' : kind === 'san_pham' ? 'product_id' : kind === 'goi_lieu_trinh' ? 'package_id' : 'prepaid_value_id';
  const refId = raw[refKey] as string | undefined;

  if (refId && tableExists(db, table)) {
    const cols = table === 'spa_package' || table === 'spa_prepaid_value' ? 'name, sale_price, sale_price AS price' : 'name, price, sale_price';
    const r = db.prepare(`SELECT ${cols} FROM ${table} WHERE id = ?`).get(refId) as
      | { name: string; price?: number; sale_price?: number }
      | undefined;
    if (!r) throw new SpaOrderError('not_found', `Dòng ${index + 1}: không tìm thấy mặt hàng ${refId}.`, 404, `lines.${index}`);
    const price = givenPrice ?? catalogPrice(r);
    if (price === null) throw new SpaOrderError('bad_request', `Dòng ${index + 1}: mặt hàng chưa có giá.`, 400, `lines.${index}.unit_price`);
    return { name: given ?? r.name, price };
  }

  if (given === null || givenPrice === null)
    throw new SpaOrderError(
      'bad_request',
      `Dòng ${index + 1}: chưa tra được mặt hàng trong danh mục, phải gửi kèm name_snapshot và unit_price.`,
      400,
      `lines.${index}`,
    );
  return { name: given, price: givenPrice };
}

function normalizeLines(db: Db, rawLines: unknown): NormLine[] {
  if (!Array.isArray(rawLines) || rawLines.length === 0)
    throw new SpaOrderError('bad_request', 'Đơn phải có ít nhất một dòng hàng.', 400, 'lines');
  const KINDS = new Set(['dich_vu', 'san_pham', 'goi_lieu_trinh', 'the_tra_truoc', 'tru_buoi']);
  return (rawLines as Row[]).map((raw, i) => {
    const kind = String(raw.kind ?? '');
    if (!KINDS.has(kind)) throw new SpaOrderError('bad_request', `Dòng ${i + 1}: loại hàng không hợp lệ.`, 400, `lines.${i}.kind`);
    if (kind === 'tru_buoi' && !raw.card_item_id)
      throw new SpaOrderError('bad_request', `Dòng ${i + 1}: dòng trừ buổi phải trỏ tới card_item_id.`, 400, `lines.${i}.card_item_id`);
    const snap = snapshot(db, raw, i);
    return {
      kind: kind as SpaOrderLineKind,
      service_id: (raw.service_id as string) ?? null,
      product_id: (raw.product_id as string) ?? null,
      package_id: (raw.package_id as string) ?? null,
      card_item_id: (raw.card_item_id as string) ?? null,
      prepaid_value_id: (raw.prepaid_value_id as string) ?? null,
      name_snapshot: snap.name,
      unit_price: kind === 'tru_buoi' ? 0 : snap.price,
      qty: toQty(raw.qty ?? 1, `lines.${i}.qty`),
      discount: raw.discount === undefined || raw.discount === null ? 0 : toMoney(raw.discount, `lines.${i}.discount`, { min: 0 }),
      staff_id: (raw.staff_id as string) ?? null,
      note: (raw.note as string) ?? null,
      expectAmount: raw.amount === undefined || raw.amount === null ? undefined : toMoney(raw.amount, `lines.${i}.amount`),
    };
  });
}

// ---------------------------------------------------------------- tính lại & ghi lại

/**
 * Tính lại toàn bộ tiền của đơn từ dòng hàng + phiếu thu rồi ghi đè.
 * Đây là chỗ duy nhất đặt subtotal/discount/service_charge/vat/total/paid/debt/status —
 * nhờ vậy bất biến 1 và 2 luôn đúng dù đường vào là tạo đơn, sửa đơn, thu tiền hay hoàn tiền.
 */
export function recalcOrder(db: Db, orderId: string): Row {
  const o = orderRow(db, orderId);
  const lines = linesOf(db, orderId);
  const paid = (db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM spa_payment WHERE order_id = ?').get(orderId) as { s: number }).s;

  const totals = spaComputeTotals({
    lines: lines.map((l) => ({ kind: l.kind as never, unit_price: Number(l.unit_price), qty: Number(l.qty), discount: Number(l.discount) })),
    discount_amount: Number(o.discount_amount ?? 0),
    discount_percent: Number(o.discount_percent ?? 0),
    service_charge_percent: Number(o.service_charge_percent ?? 0),
    vat_percent: Number(o.vat_percent ?? 0),
    payments: [{ amount: paid }],
  });

  const upd = db.prepare('UPDATE spa_order_line SET amount = ? WHERE id = ?');
  lines.forEach((l, i) => {
    if (Number(l.amount) !== totals.lineAmounts[i]) upd.run(totals.lineAmounts[i] ?? 0, l.id);
  });

  // Đơn đã huỷ giữ nguyên status 'huy'; đơn nháp giữ nguyên 'nhap'.
  const keep = o.status === 'huy' || o.status === 'nhap';
  db.prepare(
    `UPDATE spa_order SET subtotal = ?, discount = ?, service_charge = ?, vat = ?, total = ?, paid = ?, debt = ?,
            kind = ?, status = ?, updated_at = ? WHERE id = ?`,
  ).run(
    totals.subtotal,
    totals.discount,
    totals.service_charge,
    totals.vat,
    totals.total,
    totals.paid,
    totals.debt,
    totals.kind,
    keep ? o.status : totals.status,
    nowIso(),
    orderId,
  );
  return orderRow(db, orderId);
}

// ---------------------------------------------------------------- hoa hồng

const ROLE_TARGET: Record<string, 'service' | 'product' | 'package'> = {
  dich_vu: 'service',
  san_pham: 'product',
  goi_lieu_trinh: 'package',
};

/**
 * Sinh hoa hồng khi đơn chuyển sang da_thanh_toan hoặc ghi_no lần đầu (mục 5).
 * Chỉ sinh lại những dòng chưa trả hoa hồng (paid_at IS NULL) để không đụng vào tiền đã chi.
 * Bảng spa_commission_rule thuộc lát cắt danh mục; chưa có thì bỏ qua và ghi log.
 */
export function generateCommissions(db: Db, orderId: string): number {
  if (!tableExists(db, 'spa_commission_rule')) {
    log(`[spa.order] spa_commission_rule chưa tồn tại — bỏ qua sinh hoa hồng cho đơn ${orderId}.`);
    return 0;
  }
  const o = orderRow(db, orderId);
  if (o.status !== 'da_thanh_toan' && o.status !== 'ghi_no') return 0;

  db.prepare('DELETE FROM spa_commission WHERE order_id = ? AND paid_at IS NULL').run(orderId);
  const paidLines = new Set(
    (db.prepare('SELECT line_id FROM spa_commission WHERE order_id = ? AND paid_at IS NOT NULL').all(orderId) as { line_id: string }[]).map(
      (r) => `${r.line_id}`,
    ),
  );

  const rules = db.prepare('SELECT role, basis, amount, rate FROM spa_commission_rule WHERE target = ? AND target_id = ?');
  let made = 0;
  for (const l of linesOf(db, orderId)) {
    const target = ROLE_TARGET[String(l.kind)];
    if (!target) continue; // trừ buổi và thẻ trả trước không sinh hoa hồng ở đây
    const refId = (l.service_id ?? l.product_id ?? l.package_id) as string | null;
    if (!refId) continue;
    for (const r of rules.all(target, refId) as { role: string; basis: string; amount: number; rate: number }[]) {
      if (paidLines.has(`${l.id}`)) continue;
      const staffId = resolveCommissionStaff(o, l, r.role);
      if (!staffId) continue;
      const revenue = Number(l.amount);
      // tiền tour nhân theo số lượng; phần trăm tính trên line.amount (sau giảm giá dòng), không trên total đơn.
      const amount = r.basis === 'tien_tour' ? spaRound(r.amount * Number(l.qty)) : spaRound((revenue * r.rate) / 100);
      db.prepare(
        `INSERT INTO spa_commission (id, order_id, line_id, staff_id, role, basis, rate, revenue, amount)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(randomUUID(), orderId, l.id, staffId, r.role, r.basis, r.rate, revenue, amount);
      made += 1;
    }
  }
  return made;
}

/** KTV lấy từ dòng; các vai trò khác lấy người phụ trách tương ứng trên đơn. */
function resolveCommissionStaff(order: Row, line: Row, role: string): string | null {
  if (role === 'ktv') return (line.staff_id as string | null) ?? null;
  if (role === 'tu_van') return ((order.consultant_staff_id as string | null) ?? (order.created_by as string)) || null;
  if (role === 'marketing') return (order.marketing_staff_id as string | null) ?? null;
  if (role === 'ke_toan') return (order.created_by as string) ?? null;
  return null;
}

export function listCommissions(db: Db, orderId: string): Row[] {
  orderRow(db, orderId);
  const rows = db
    .prepare(
      `SELECT c.id, c.order_id, c.line_id, c.staff_id, c.role, c.basis, c.rate, c.revenue, c.amount, c.paid_at, c.note,
              l.name_snapshot AS line_name
         FROM spa_commission c LEFT JOIN spa_order_line l ON l.id = c.line_id
        WHERE c.order_id = ? ORDER BY c.rowid`,
    )
    .all(orderId) as Row[];
  const names = staffNames(db, rows.map((r) => r.staff_id as string));
  return rows.map((r) => ({ ...r, staff_name: names.get(String(r.staff_id)) ?? null }));
}

/** PATCH /orders/:id/commissions — sửa tay từng dòng hoa hồng, luôn ghi audit. */
export function updateCommissions(db: Db, orderId: string, items: Row[], actor: SpaActor, canEditPaid: boolean): Row[] {
  if (!Array.isArray(items) || items.length === 0) throw new SpaOrderError('bad_request', 'Không có dòng hoa hồng nào để sửa.', 400, 'items');
  const run = db.transaction(() => {
    for (const it of items) {
      const id = String(it.id ?? '');
      const cur = db.prepare('SELECT * FROM spa_commission WHERE id = ? AND order_id = ?').get(id, orderId) as Row | undefined;
      if (!cur) throw new SpaOrderError('not_found', `Không tìm thấy dòng hoa hồng ${id}.`, 404, 'items');
      if (cur.paid_at && !canEditPaid)
        throw new SpaOrderError('forbidden', 'Hoa hồng đã chi: cần quyền order.commission.edit_paid.', 403, 'items');
      const amount = it.amount === undefined ? Number(cur.amount) : toMoney(it.amount, 'amount');
      const rate = it.rate === undefined ? Number(cur.rate) : Number(it.rate);
      const staffId = (it.staff_id as string) ?? String(cur.staff_id);
      const note = it.note === undefined ? (cur.note as string | null) : String(it.note);
      db.prepare('UPDATE spa_commission SET amount = ?, rate = ?, staff_id = ?, note = ? WHERE id = ?').run(amount, rate, staffId, note, id);
      audit(db, {
        entity: 'spa_commission',
        entityId: id,
        action: 'update',
        before: cur,
        after: { ...cur, amount, rate, staff_id: staffId, note },
        actorId: actor.staffId,
        ip: actor.ip,
      });
    }
  });
  run();
  return listCommissions(db, orderId);
}

// ---------------------------------------------------------------- quỹ tiền mặt

/**
 * Mỗi phiếu thu sinh một spa_cash_entry loại thu, danh mục "Bán hàng" (mục 2).
 * Bảng quỹ thuộc lát cắt thu chi; chưa có thì bỏ qua — tiền của đơn vẫn đúng, sổ quỹ dựng sau.
 */
function writeCashEntry(db: Db, payment: Row, actor: SpaActor): void {
  if (!tableExists(db, 'spa_cash_entry')) {
    log(`[spa.order] spa_cash_entry chưa tồn tại — bỏ qua ghi quỹ cho phiếu ${payment.code}.`);
    return;
  }
  const amount = Number(payment.amount);
  let categoryId: string | null = null;
  if (tableExists(db, 'spa_cash_category')) {
    const r = db.prepare("SELECT id FROM spa_cash_category WHERE name = 'Bán hàng' LIMIT 1").get() as { id: string } | undefined;
    categoryId = r?.id ?? null;
  }
  db.prepare(
    `INSERT INTO spa_cash_entry (id, code, kind, category_id, amount, method, payment_id, reason, created_by, entry_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    nextCode(db, 'cash', (n) => `PT-${pad(n, 6)}`),
    amount >= 0 ? 'thu' : 'chi',
    categoryId,
    Math.abs(amount),
    String(payment.method),
    String(payment.id),
    amount >= 0 ? 'Bán hàng' : 'Hoàn tiền bán hàng',
    actor.staffId,
    String(payment.paid_at),
  );
}

// ---------------------------------------------------------------- ghi phiếu thu

function insertPayment(
  db: Db,
  orderId: string,
  input: { method: string; amount: number; paid_at?: string; note?: string; reverses?: string },
  actor: SpaActor,
): Row {
  const METHODS = new Set([
    'tien_mat', 'chuyen_khoan', 'the_atm', 'visa_master', 'momo', 'mpos',
    'payon_qr', 'payoo', 'payoo_qr', 'tk_thuong', 'tk_tra_truoc', 'khac',
  ]);
  if (!METHODS.has(input.method)) throw new SpaOrderError('bad_request', 'Phương thức thanh toán không hợp lệ.', 400, 'method');
  if (input.amount === 0) throw new SpaOrderError('bad_request', 'Số tiền phiếu thu không được bằng 0.', 400, 'amount');

  const id = randomUUID();
  const code = nextCode(db, 'payment', paymentCode);
  const paidAt = input.paid_at ?? nowIso();
  db.prepare(
    `INSERT INTO spa_payment (id, code, order_id, method, amount, paid_at, created_by, note, reverses_payment_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, code, orderId, input.method, input.amount, paidAt, actor.staffId, input.note ?? null, input.reverses ?? null);

  const row = db.prepare('SELECT * FROM spa_payment WHERE id = ?').get(id) as Row;
  writeCashEntry(db, row, actor);
  audit(db, { entity: 'spa_payment', entityId: id, action: 'create', after: row, actorId: actor.staffId, ip: actor.ip });
  return row;
}

/** Không cho thu quá tổng đơn: tiền thừa là tiền trả lại khách, không ghi vào paid (mục 1). */
function assertNoOverpay(total: number, paidAfter: number): void {
  if (paidAfter > total)
    throw new SpaOrderError(
      'overpay',
      `Thu ${paidAfter}đ trong khi đơn chỉ ${total}đ. Ghi đúng số tiền thực nhận, phần thừa trả lại khách.`,
      422,
      'amount',
    );
}

// ---------------------------------------------------------------- tạo đơn

export interface CreateResult {
  order: Row;
  cards: ReturnType<typeof issueCardsForOrder>;
  commissions: number;
}

export function createOrder(db: Db, body: Row, actor: SpaActor): CreateResult {
  const lines = normalizeLines(db, body.lines);
  const discountAmount = body.discount_amount === undefined ? 0 : toMoney(body.discount_amount, 'discount_amount', { min: 0 });
  const discountPercent = toPercent(body.discount_percent, 'discount_percent');
  const servicePercent = toPercent(body.service_charge_percent, 'service_charge_percent');
  const vatPercent = toPercent(body.vat_percent, 'vat_percent');

  const payInputs = Array.isArray(body.payments) ? (body.payments as Row[]) : [];
  const payments = payInputs.map((p, i) => ({
    method: String(p.method ?? ''),
    amount: toMoney(p.amount, `payments.${i}.amount`, { min: 1 }),
    paid_at: p.paid_at ? String(p.paid_at) : undefined,
    note: p.note ? String(p.note) : undefined,
  }));

  const totals = assertMoneySane({
    lines,
    discount_amount: discountAmount,
    discount_percent: discountPercent,
    service_charge_percent: servicePercent,
    vat_percent: vatPercent,
    payments,
  });
  assertNoMismatch(totals, body.expect as never, lines.map((l) => l.expectAmount));
  assertNoOverpay(totals.total, totals.paid);

  const walkin = (body.walkin as Row | undefined) ?? undefined;
  const customerId = (body.customer_id as string) ?? null;
  if (!customerId && !walkin?.name) throw new SpaOrderError('bad_request', 'Đơn phải có khách hàng hoặc tên khách lẻ.', 400, 'customer_id');

  const orderId = randomUUID();
  const orderedAt = body.ordered_at ? String(body.ordered_at) : nowIso();

  const run = db.transaction(() => {
    const code = nextCode(db, 'order', orderCode);
    db.prepare(
      `INSERT INTO spa_order (id, code, customer_id, walkin_name, walkin_phone, branch_id, kind,
         subtotal, discount, service_charge, vat, total, paid, debt,
         discount_amount, discount_percent, service_charge_percent, vat_percent,
         status, promo_code, room_bed, note, consultant_staff_id, marketing_staff_id,
         created_by, ordered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, ?, ?, ?, ?, 'nhap', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      orderId,
      code,
      customerId,
      walkin?.name ? String(walkin.name) : null,
      walkin?.phone ? String(walkin.phone) : null,
      (body.branch_id as string) ?? null,
      totals.kind,
      discountAmount,
      discountPercent,
      servicePercent,
      vatPercent,
      (body.promo_code as string) ?? null,
      (body.room_bed as string) ?? null,
      (body.note as string) ?? null,
      (body.consultant_staff_id as string) ?? null,
      (body.marketing_staff_id as string) ?? null,
      actor.staffId,
      orderedAt,
    );

    const ins = db.prepare(
      `INSERT INTO spa_order_line (id, order_id, kind, service_id, product_id, package_id, card_item_id, prepaid_value_id,
         name_snapshot, unit_price, qty, discount, amount, staff_id, note, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    lines.forEach((l, i) => {
      ins.run(
        randomUUID(), orderId, l.kind, l.service_id, l.product_id, l.package_id, l.card_item_id, l.prepaid_value_id,
        l.name_snapshot, l.unit_price, l.qty, l.discount, totals.lineAmounts[i] ?? 0, l.staff_id, l.note, i,
      );
    });

    // Đơn vừa lưu rời trạng thái nhap; tiền quyết định status tiếp theo.
    db.prepare("UPDATE spa_order SET status = 'cho_thanh_toan' WHERE id = ?").run(orderId);
    for (const p of payments) insertPayment(db, orderId, p, actor);

    const saved = recalcOrder(db, orderId);
    audit(db, { entity: 'spa_order', entityId: orderId, action: 'create', after: saved, actorId: actor.staffId, ip: actor.ip });

    const cards = issueCardsForOrder(db, orderId, actor.staffId, log);
    const commissions = generateCommissions(db, orderId);
    return { cards, commissions };
  });

  const extra = run();
  return { order: getOrder(db, orderId), ...extra };
}

// ---------------------------------------------------------------- sửa đơn

/**
 * PATCH /orders/:id. Sửa dòng hàng chỉ được phép khi đơn chưa thu đồng nào —
 * thu rồi mà còn sửa dòng thì số tiền khách đã trả không còn nghĩa gì. Thu rồi muốn đổi:
 * hoàn tiền rồi lập đơn mới. Phần không chạm dòng (ghi chú, phòng giường, người phụ trách)
 * vẫn sửa được bình thường.
 */
export function updateOrder(db: Db, orderId: string, body: Row, actor: SpaActor): Row {
  const before = orderRow(db, orderId);
  // Chụp dòng hàng cũ NGAY ở đây: audit phải giữ được bản trước khi thay, không phải bản sau.
  const beforeLines = linesOf(db, orderId);
  if (before.status === 'huy') throw new SpaOrderError('conflict', 'Đơn đã huỷ, không sửa được.', 409);

  const touchesMoney =
    body.lines !== undefined ||
    body.discount_amount !== undefined ||
    body.discount_percent !== undefined ||
    body.service_charge_percent !== undefined ||
    body.vat_percent !== undefined;
  if (touchesMoney && Number(before.paid) !== 0)
    throw new SpaOrderError('order_locked', 'Đơn đã có phiếu thu: hoàn tiền trước khi sửa tiền hoặc dòng hàng.', 409, 'lines');

  const lines = body.lines === undefined ? null : normalizeLines(db, body.lines);
  const discountAmount = body.discount_amount === undefined ? Number(before.discount_amount) : toMoney(body.discount_amount, 'discount_amount', { min: 0 });
  const discountPercent = body.discount_percent === undefined ? Number(before.discount_percent) : toPercent(body.discount_percent, 'discount_percent');
  const servicePercent = body.service_charge_percent === undefined ? Number(before.service_charge_percent) : toPercent(body.service_charge_percent, 'service_charge_percent');
  const vatPercent = body.vat_percent === undefined ? Number(before.vat_percent) : toPercent(body.vat_percent, 'vat_percent');

  const forCheck =
    lines ??
    linesOf(db, orderId).map((l) => ({ kind: String(l.kind), unit_price: Number(l.unit_price), qty: Number(l.qty), discount: Number(l.discount) }));
  const totals = assertMoneySane({
    lines: forCheck as never,
    discount_amount: discountAmount,
    discount_percent: discountPercent,
    service_charge_percent: servicePercent,
    vat_percent: vatPercent,
    payments: [{ amount: Number(before.paid) }],
  });
  assertNoMismatch(totals, body.expect as never, (lines ?? []).map((l) => l.expectAmount));

  const run = db.transaction(() => {
    const sets: string[] = [];
    const args: unknown[] = [];
    const put = (col: string, v: unknown): void => {
      sets.push(`${col} = ?`);
      args.push(v);
    };
    if (body.customer_id !== undefined) put('customer_id', (body.customer_id as string) ?? null);
    if (body.walkin !== undefined) {
      const w = body.walkin as Row | null;
      put('walkin_name', w?.name ? String(w.name) : null);
      put('walkin_phone', w?.phone ? String(w.phone) : null);
    }
    if (body.branch_id !== undefined) put('branch_id', (body.branch_id as string) ?? null);
    if (body.ordered_at !== undefined) put('ordered_at', String(body.ordered_at));
    if (body.promo_code !== undefined) put('promo_code', (body.promo_code as string) ?? null);
    if (body.room_bed !== undefined) put('room_bed', (body.room_bed as string) ?? null);
    if (body.note !== undefined) put('note', (body.note as string) ?? null);
    if (body.consultant_staff_id !== undefined) put('consultant_staff_id', (body.consultant_staff_id as string) ?? null);
    if (body.marketing_staff_id !== undefined) put('marketing_staff_id', (body.marketing_staff_id as string) ?? null);
    put('discount_amount', discountAmount);
    put('discount_percent', discountPercent);
    put('service_charge_percent', servicePercent);
    put('vat_percent', vatPercent);
    db.prepare(`UPDATE spa_order SET ${sets.join(', ')} WHERE id = ?`).run(...args, orderId);

    if (lines) {
      // Thay toàn bộ dòng của một đơn chưa thu tiền. Bản cũ được giữ nguyên trong audit log.
      db.prepare('DELETE FROM spa_commission WHERE order_id = ? AND paid_at IS NULL').run(orderId);
      db.prepare('DELETE FROM spa_order_line WHERE order_id = ?').run(orderId);
      const ins = db.prepare(
        `INSERT INTO spa_order_line (id, order_id, kind, service_id, product_id, package_id, card_item_id, prepaid_value_id,
           name_snapshot, unit_price, qty, discount, amount, staff_id, note, sort)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      lines.forEach((l, i) => {
        ins.run(
          randomUUID(), orderId, l.kind, l.service_id, l.product_id, l.package_id, l.card_item_id, l.prepaid_value_id,
          l.name_snapshot, l.unit_price, l.qty, l.discount, totals.lineAmounts[i] ?? 0, l.staff_id, l.note, i,
        );
      });
    }

    const after = recalcOrder(db, orderId);
    audit(db, {
      entity: 'spa_order',
      entityId: orderId,
      action: 'update',
      before: { ...before, lines: beforeLines },
      after,
      actorId: actor.staffId,
      ip: actor.ip,
    });
    issueCardsForOrder(db, orderId, actor.staffId, log);
    generateCommissions(db, orderId);
  });
  run();
  return getOrder(db, orderId);
}

// ---------------------------------------------------------------- thu tiền

export function addPayment(db: Db, orderId: string, body: Row, actor: SpaActor): Row {
  const before = orderRow(db, orderId);
  if (before.status === 'huy') throw new SpaOrderError('conflict', 'Đơn đã huỷ, không thu tiền được.', 409);
  const amount = toMoney(body.amount, 'amount', { min: 1 });
  assertNoOverpay(Number(before.total), Number(before.paid) + amount);

  const run = db.transaction(() => {
    insertPayment(
      db,
      orderId,
      { method: String(body.method ?? ''), amount, paid_at: body.paid_at ? String(body.paid_at) : undefined, note: body.note ? String(body.note) : undefined },
      actor,
    );
    const after = recalcOrder(db, orderId);
    audit(db, { entity: 'spa_order', entityId: orderId, action: 'pay', before, after, actorId: actor.staffId, ip: actor.ip });
    // Lần đầu đơn sang da_thanh_toan hoặc ghi_no thì sinh hoa hồng.
    issueCardsForOrder(db, orderId, actor.staffId, log);
    generateCommissions(db, orderId);
  });
  run();
  return getOrder(db, orderId);
}

/**
 * DELETE /orders/:id/payments/:paymentId — KHÔNG xoá phiếu cũ.
 * Lập một phiếu đối ứng cùng phương thức, số tiền ngược dấu, trỏ về phiếu gốc (bất biến 5).
 */
export function reversePayment(db: Db, orderId: string, paymentId: string, reason: string, actor: SpaActor): Row {
  const before = orderRow(db, orderId);
  const p = db.prepare('SELECT * FROM spa_payment WHERE id = ? AND order_id = ?').get(paymentId, orderId) as Row | undefined;
  if (!p) throw new SpaOrderError('not_found', 'Không tìm thấy phiếu thu.', 404);
  if (!reason || !reason.trim()) throw new SpaOrderError('bad_request', 'Phải nêu lý do huỷ phiếu thu.', 400, 'reason');
  const already = db.prepare('SELECT id FROM spa_payment WHERE reverses_payment_id = ?').get(paymentId) as Row | undefined;
  if (already) throw new SpaOrderError('conflict', 'Phiếu thu này đã có phiếu đối ứng.', 409);
  if (p.reverses_payment_id) throw new SpaOrderError('conflict', 'Đây đã là phiếu đối ứng, không đối ứng tiếp.', 409);

  const run = db.transaction(() => {
    insertPayment(
      db,
      orderId,
      { method: String(p.method), amount: -Number(p.amount), note: `Đối ứng phiếu ${p.code}: ${reason.trim()}`, reverses: paymentId },
      actor,
    );
    const after = recalcOrder(db, orderId);
    audit(db, { entity: 'spa_order', entityId: orderId, action: 'payment_reverse', before: { order: before, payment: p }, after, actorId: actor.staffId, ip: actor.ip });
  });
  run();
  return getOrder(db, orderId);
}

/** POST /orders/:id/refund — hoàn tiền là một phiếu thu âm, không bao giờ sửa phiếu cũ. */
export function refundOrder(db: Db, orderId: string, body: Row, actor: SpaActor): Row {
  const before = orderRow(db, orderId);
  const amount = toMoney(body.amount, 'amount', { min: 1 });
  const reason = String(body.reason ?? '').trim();
  if (!reason) throw new SpaOrderError('bad_request', 'Phải nêu lý do hoàn tiền.', 400, 'reason');
  if (amount > Number(before.paid))
    throw new SpaOrderError('bad_request', `Hoàn ${amount}đ nhưng khách mới trả ${before.paid}đ.`, 422, 'amount');

  const run = db.transaction(() => {
    insertPayment(
      db,
      orderId,
      { method: String(body.method ?? 'tien_mat'), amount: -amount, paid_at: body.paid_at ? String(body.paid_at) : undefined, note: `Hoàn tiền: ${reason}` },
      actor,
    );
    const after = recalcOrder(db, orderId);
    audit(db, { entity: 'spa_order', entityId: orderId, action: 'refund', before, after: { ...after, reason }, actorId: actor.staffId, ip: actor.ip });
  });
  run();
  return getOrder(db, orderId);
}

/** POST /orders/:id/cancel — huỷ có dấu vết, không xoá. Đơn đã thanh toán phải hoàn tiền trước. */
export function cancelOrder(db: Db, orderId: string, reason: string, actor: SpaActor): Row {
  const before = orderRow(db, orderId);
  if (before.status === 'huy') throw new SpaOrderError('conflict', 'Đơn đã huỷ rồi.', 409);
  if (!reason || !reason.trim()) throw new SpaOrderError('bad_request', 'Phải nêu lý do huỷ đơn.', 400, 'reason');
  if (before.status === 'da_thanh_toan')
    throw new SpaOrderError('conflict', 'Đơn đã thanh toán: hoàn tiền trước rồi mới huỷ được.', 409);

  const run = db.transaction(() => {
    db.prepare("UPDATE spa_order SET status = 'huy', cancelled_at = ?, cancelled_by = ?, cancel_reason = ?, updated_at = ? WHERE id = ?").run(
      nowIso(),
      actor.staffId,
      reason.trim(),
      nowIso(),
      orderId,
    );
    // Hoa hồng chưa chi của đơn huỷ thì bỏ; hoa hồng đã chi giữ nguyên để đối soát.
    db.prepare('DELETE FROM spa_commission WHERE order_id = ? AND paid_at IS NULL').run(orderId);
    const after = orderRow(db, orderId);
    audit(db, { entity: 'spa_order', entityId: orderId, action: 'cancel', before, after, actorId: actor.staffId, ip: actor.ip });
  });
  run();
  return getOrder(db, orderId);
}

// ---------------------------------------------------------------- nhật ký & in

export function orderAudit(db: Db, orderId: string): Row[] {
  const payIds = (db.prepare('SELECT id FROM spa_payment WHERE order_id = ?').all(orderId) as { id: string }[]).map((r) => r.id);
  const ids = [orderId, ...payIds];
  return db
    .prepare(
      `SELECT id, entity, entity_id, action, actor_id, created_at
         FROM spa_audit_log WHERE entity_id IN (${ids.map(() => '?').join(',')})
        ORDER BY created_at DESC, rowid DESC LIMIT 200`,
    )
    .all(...ids) as Row[];
}

const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const vnd = (n: number): string => `${new Intl.NumberFormat('vi-VN').format(n)}đ`;

/** GET /orders/:id/print — HTML hoá đơn, in thẳng từ trình duyệt. */
export function printOrder(db: Db, orderId: string): string {
  const o = getOrder(db, orderId);
  const lines = o.lines as Row[];
  const payments = o.payments as Row[];
  const rows = lines
    .map(
      (l, i) => `<tr><td>${i + 1}</td><td>${esc(l.name_snapshot)}</td><td class="n">${esc(l.qty)}</td>
      <td class="n">${vnd(Number(l.unit_price))}</td><td class="n">${vnd(Number(l.discount))}</td>
      <td class="n">${vnd(Number(l.amount))}</td></tr>`,
    )
    .join('');
  const money = (label: string, v: number): string => `<tr><th>${esc(label)}</th><td class="n">${vnd(v)}</td></tr>`;
  const pays = payments
    .map((p) => `<tr><td>${esc(p.code)}</td><td>${esc(p.method)}</td><td>${esc(String(p.paid_at).slice(0, 16).replace('T', ' '))}</td><td class="n">${vnd(Number(p.amount))}</td></tr>`)
    .join('');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8">
<title>Hoá đơn ${esc(o.code)}</title>
<style>
 body{font:13px/1.5 system-ui,sans-serif;color:#111;margin:24px;max-width:720px}
 h1{font-size:18px;margin:0 0 2px} .muted{color:#666}
 table{width:100%;border-collapse:collapse;margin-top:14px}
 th,td{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left}
 .n{text-align:right;font-variant-numeric:tabular-nums}
 tfoot th{text-align:right}
</style></head><body onload="window.print&&0">
<h1>Hoá đơn ${esc(o.code)}</h1>
<p class="muted">Khách: ${esc(o.customer_name ?? 'Khách lẻ')} · ${esc(o.customer_phone ?? '')}<br>
Giờ bán: ${esc(String(o.ordered_at).slice(0, 16).replace('T', ' '))} · Người bán: ${esc(o.created_by_name ?? o.created_by)}</p>
<table><thead><tr><th>#</th><th>Mặt hàng</th><th class="n">SL</th><th class="n">Đơn giá</th><th class="n">Giảm</th><th class="n">Thành tiền</th></tr></thead>
<tbody>${rows}</tbody></table>
<table>${money('Tiền hàng', Number(o.subtotal))}${money('Giảm giá đơn', Number(o.discount))}${money('Phụ thu', Number(o.service_charge))}${money('VAT', Number(o.vat))}${money('Tổng cộng', Number(o.total))}${money('Đã thu', Number(o.paid))}${money('Còn nợ', Number(o.debt))}</table>
${payments.length ? `<h2 style="font-size:14px;margin-top:18px">Phiếu thu</h2><table><tbody>${pays}</tbody></table>` : ''}
<p class="muted" style="margin-top:22px">Cảm ơn quý khách. Lenxy SMP.</p>
</body></html>`;
}

export { SpaOrderError };
