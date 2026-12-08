// Lenxy SMP — truy vấn thu chi & báo cáo. Xem docs/lenxy-smp/03-api-spec.md mục 8.
//
// Nguyên tắc của file này: báo cáo phải chạy được ngay cả khi các lát cắt khác
// (đơn hàng, thẻ, hoa hồng…) chưa chạy migration — thiếu bảng thì trả 0 / mảng rỗng,
// không ném lỗi. Nhưng "chưa có dữ liệu" KHÔNG được quy ước thành "bằng 0" ở chỗ nào
// mà con số đó đổi nghĩa: lợi nhuận khi chưa có phiếu chi trả null kèm lý do.
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type {
  SpaCardReport,
  SpaCashCategory,
  SpaCashEntry,
  SpaCashEntryInput,
  SpaCashList,
  SpaCommissionReport,
  SpaCustomerReport,
  SpaDebtReport,
  SpaProductReport,
  SpaRevenueReport,
  SpaServiceReport,
  SpaSourceReport,
} from '@aios/shared';
import { audit } from '../audit.js';
import { cashEntryCode, nextCode, pad } from '../ids.js';

export class SpaFinanceError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

type Db = Database.Database;
type Row = Record<string, unknown>;

const nowIso = (): string => new Date().toISOString();
const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const money = (v: unknown): number => Math.round(num(v));
const str = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));

/** Lát cắt khác có thể chưa chạy migration; hỏi trước khi truy vấn bảng ngoài. */
export function hasTable(db: Db, name: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(name);
}
const all = (db: Db, tables: string[]): boolean => tables.every((t) => hasTable(db, t));

export interface Period {
  from: string;
  to: string;
}

const dayOf = (iso: string): string => iso.slice(0, 10);

/** Kỳ mặc định: từ đầu tháng hiện tại tới hôm nay. */
export function period(from?: string, to?: string): Period {
  const today = dayOf(nowIso());
  const f = from && /^\d{4}-\d{2}-\d{2}/.test(from) ? dayOf(from) : `${today.slice(0, 7)}-01`;
  const t = to && /^\d{4}-\d{2}-\d{2}/.test(to) ? dayOf(to) : today;
  return f <= t ? { from: f, to: t } : { from: t, to: f };
}

/** Mười hai tháng tính ngược từ tháng của `to`, cũ → mới. */
export function last12Months(to: string): string[] {
  const y = Number(to.slice(0, 4));
  const m = Number(to.slice(5, 7));
  const out: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1, 2)}`);
  }
  return out;
}

export const SPA_PAY_METHODS = [
  'tien_mat', 'chuyen_khoan', 'the_atm', 'visa_master', 'momo', 'mpos',
  'payon_qr', 'payoo', 'payoo_qr', 'tk_thuong', 'tk_tra_truoc', 'khac',
] as const;
type PayMethod = (typeof SPA_PAY_METHODS)[number];

export const emptyByMethod = (): Record<PayMethod, number> =>
  Object.fromEntries(SPA_PAY_METHODS.map((m) => [m, 0])) as Record<PayMethod, number>;

// ---------- thu chi ----------

export function listCategories(db: Db): SpaCashCategory[] {
  const rows = db.prepare('SELECT id, name, kind, sort FROM spa_cash_category ORDER BY kind DESC, sort, name').all() as Row[];
  return rows.map((r) => ({ id: String(r.id), name: String(r.name), kind: String(r.kind) as SpaCashCategory['kind'], sort: num(r.sort) }));
}

export function mapEntry(r: Row): SpaCashEntry {
  return {
    id: String(r.id),
    code: String(r.code),
    kind: String(r.kind) as SpaCashEntry['kind'],
    category_id: str(r.category_id),
    category_name: str(r.category_name),
    amount: money(r.amount),
    method: String(r.method),
    partner_name: str(r.partner_name),
    partner_phone: str(r.partner_phone),
    payment_id: str(r.payment_id),
    reason: str(r.reason),
    branch_id: str(r.branch_id),
    created_by: String(r.created_by),
    created_by_name: str(r.created_by_name),
    entry_at: String(r.entry_at),
    created_at: String(r.created_at),
  };
}

export interface CashQuery {
  from?: string;
  to?: string;
  kind?: 'thu' | 'chi';
  method?: string;
  category_id?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

export function listCash(db: Db, q: CashQuery): SpaCashList {
  const p = period(q.from, q.to);
  const where: string[] = ['substr(e.entry_at, 1, 10) BETWEEN ? AND ?'];
  const args: unknown[] = [p.from, p.to];
  if (q.kind) {
    where.push('e.kind = ?');
    args.push(q.kind);
  }
  if (q.method) {
    where.push('e.method = ?');
    args.push(q.method);
  }
  if (q.category_id) {
    where.push('e.category_id = ?');
    args.push(q.category_id);
  }
  if (q.q) {
    where.push('(e.reason LIKE ? OR e.partner_name LIKE ? OR e.code LIKE ?)');
    const like = `%${q.q}%`;
    args.push(like, like, like);
  }
  const w = `WHERE ${where.join(' AND ')}`;
  const total = num((db.prepare(`SELECT COUNT(*) AS n FROM spa_cash_entry e ${w}`).get(...args) as Row).n);
  const rows = db
    .prepare(
      `SELECT e.*, c.name AS category_name, s.full_name AS created_by_name
         FROM spa_cash_entry e
         LEFT JOIN spa_cash_category c ON c.id = e.category_id
         LEFT JOIN spa_staff s ON s.id = e.created_by
         ${w} ORDER BY e.entry_at DESC, e.rowid DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, q.limit ?? 100, q.offset ?? 0) as Row[];

  // Dòng tiền của kỳ tính trên TOÀN BỘ phiếu trong kỳ, không phụ thuộc bộ lọc đang bật.
  const sum = (kind: 'thu' | 'chi'): number =>
    money(
      (
        db
          .prepare('SELECT COALESCE(SUM(amount), 0) AS v FROM spa_cash_entry WHERE kind = ? AND substr(entry_at, 1, 10) BETWEEN ? AND ?')
          .get(kind, p.from, p.to) as Row
      ).v,
    );
  const opening = money(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN kind = 'thu' THEN amount ELSE -amount END), 0) AS v
             FROM spa_cash_entry WHERE substr(entry_at, 1, 10) < ?`,
        )
        .get(p.from) as Row
    ).v,
  );
  const cin = sum('thu');
  const cout = sum('chi');

  const byMethodRows = db
    .prepare(
      `SELECT method, COALESCE(SUM(CASE WHEN kind = 'thu' THEN amount ELSE -amount END), 0) AS v
         FROM spa_cash_entry WHERE substr(entry_at, 1, 10) BETWEEN ? AND ? GROUP BY method`,
    )
    .all(p.from, p.to) as Row[];
  const by_method: Record<string, number> = {};
  for (const r of byMethodRows) by_method[String(r.method)] = money(r.v);

  const expense_count = num(
    (
      db
        .prepare("SELECT COUNT(*) AS n FROM spa_cash_entry WHERE kind = 'chi' AND substr(entry_at, 1, 10) BETWEEN ? AND ?")
        .get(p.from, p.to) as Row
    ).n,
  );

  return {
    period: { from: p.from, to: p.to },
    items: rows.map(mapEntry),
    total,
    flow: { opening, in: cin, out: cout, closing: opening + cin - cout },
    by_method,
    expense_count,
    categories: listCategories(db),
  };
}

/** Nhân viên lập phiếu: phiên đăng nhập → body → nhân viên đầu tiên. */
function resolveStaffId(db: Db, explicit?: string | null, fromActor?: string | null): string {
  for (const id of [fromActor, explicit]) {
    if (id && db.prepare('SELECT 1 FROM spa_staff WHERE id = ?').get(id)) return id;
  }
  const r = db.prepare("SELECT id FROM spa_staff WHERE status = 'active' ORDER BY created_at, code LIMIT 1").get() as { id: string } | undefined;
  if (!r) throw new SpaFinanceError('Chưa có nhân viên nào trong hệ thống để ghi người lập phiếu.', 409);
  return r.id;
}

/** Kiểm loại thu chi của phiếu (dùng chung cho hai backend). `cat` undefined = không tìm thấy. */
export function assertCashCategory(input: SpaCashEntryInput, cat: { kind: string } | undefined): void {
  if (!cat) throw new SpaFinanceError('Không tìm thấy loại thu chi.', 404);
  if (String(cat.kind) !== input.kind) throw new SpaFinanceError('Loại thu chi không khớp chiều tiền của phiếu.');
}

export function createCash(db: Db, input: SpaCashEntryInput, actorId: string | null, ip?: string): SpaCashEntry {
  if (input.amount <= 0) throw new SpaFinanceError('Số tiền phải lớn hơn 0.');
  if (input.category_id) {
    const cat = db.prepare('SELECT kind FROM spa_cash_category WHERE id = ?').get(input.category_id) as { kind: string } | undefined;
    assertCashCategory(input, cat);
  }
  const staffId = resolveStaffId(db, input.created_by ?? null, actorId);
  const id = randomUUID();
  db.transaction(() => {
    const code = cashEntryCode(db, input.kind);
    db.prepare(
      `INSERT INTO spa_cash_entry (id, code, kind, category_id, amount, method, partner_name, partner_phone, payment_id, reason, branch_id, created_by, entry_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      code,
      input.kind,
      input.category_id ?? null,
      Math.round(input.amount),
      input.method || 'tien_mat',
      input.partner_name ?? null,
      input.partner_phone ?? null,
      input.payment_id ?? null,
      input.reason ?? null,
      input.branch_id ?? null,
      staffId,
      input.entry_at && input.entry_at.length >= 10 ? input.entry_at : nowIso(),
    );
    audit(db, { entity: 'spa_cash_entry', entityId: id, action: 'create', after: { code, kind: input.kind, amount: input.amount }, actorId: staffId, ip });
  })();
  return getCash(db, id);
}

export function getCash(db: Db, id: string): SpaCashEntry {
  const r = db
    .prepare(
      `SELECT e.*, c.name AS category_name, s.full_name AS created_by_name
         FROM spa_cash_entry e
         LEFT JOIN spa_cash_category c ON c.id = e.category_id
         LEFT JOIN spa_staff s ON s.id = e.created_by
        WHERE e.id = ?`,
    )
    .get(id) as Row | undefined;
  if (!r) throw new SpaFinanceError('Không tìm thấy phiếu thu chi.', 404);
  return mapEntry(r);
}

// ---------- báo cáo doanh thu ----------

export const PROFIT_NOTE_NO_EXPENSE =
  'Kỳ này chưa có phiếu chi nào nên chưa tính được lợi nhuận. Con số thực thu bên trên là doanh thu, không phải lãi: hãy nhập chi phí (lương, mặt bằng, vật tư, marketing) rồi xem lại.';

export function revenueReport(db: Db, from?: string, to?: string): SpaRevenueReport {
  const p = period(from, to);
  const hasPay = hasTable(db, 'spa_payment');
  const hasOrder = hasTable(db, 'spa_order');
  const hasCard = hasTable(db, 'spa_card');

  // 1 + 2. Thực thu theo nguồn và theo phương thức, lấy từ sổ phiếu thu.
  const orders = { count: 0, paid: 0, debt: 0, deposit: 0, fee_ecom: 0 };
  const cards = { count: 0, paid: 0, debt: 0 };
  const by_method = emptyByMethod();

  if (hasPay) {
    const rows = db
      .prepare(
        `SELECT method, COALESCE(SUM(amount), 0) AS v FROM spa_payment
          WHERE substr(paid_at, 1, 10) BETWEEN ? AND ? GROUP BY method`,
      )
      .all(p.from, p.to) as Row[];
    for (const r of rows) {
      const m = String(r.method) as PayMethod;
      if (m in by_method) by_method[m] = money(r.v);
      else by_method.khac += money(r.v);
    }
    const o = db
      .prepare(
        `SELECT COUNT(DISTINCT order_id) AS n, COALESCE(SUM(amount), 0) AS v FROM spa_payment
          WHERE order_id IS NOT NULL AND substr(paid_at, 1, 10) BETWEEN ? AND ?`,
      )
      .get(p.from, p.to) as Row;
    orders.count = num(o.n);
    orders.paid = money(o.v);
    const k = db
      .prepare(
        `SELECT COUNT(DISTINCT card_id) AS n, COALESCE(SUM(amount), 0) AS v FROM spa_payment
          WHERE card_id IS NOT NULL AND substr(paid_at, 1, 10) BETWEEN ? AND ?`,
      )
      .get(p.from, p.to) as Row;
    cards.count = num(k.n);
    cards.paid = money(k.v);
  }

  if (hasOrder) {
    const d = db
      .prepare(
        `SELECT COUNT(*) AS n, COALESCE(SUM(debt), 0) AS v FROM spa_order
          WHERE status <> 'huy' AND debt > 0 AND substr(ordered_at, 1, 10) BETWEEN ? AND ?`,
      )
      .get(p.from, p.to) as Row;
    orders.debt = money(d.v);
    if (!hasPay) orders.count = num(d.n);
  }
  if (hasCard) {
    const d = db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN value > paid THEN value - paid ELSE 0 END), 0) AS v FROM spa_card
          WHERE substr(created_at, 1, 10) BETWEEN ? AND ?`,
      )
      .get(p.from, p.to) as Row;
    cards.debt = money(d.v);
  }

  // 3 + 4. Tiền quỹ và tiền tip. Tip nhận diện qua loại thu chi có tên chứa "tip"/"boa".
  const cashIn = money(
    (
      db
        .prepare("SELECT COALESCE(SUM(amount), 0) AS v FROM spa_cash_entry WHERE kind = 'thu' AND substr(entry_at, 1, 10) BETWEEN ? AND ?")
        .get(p.from, p.to) as Row
    ).v,
  );
  const cashOut = money(
    (
      db
        .prepare("SELECT COALESCE(SUM(amount), 0) AS v FROM spa_cash_entry WHERE kind = 'chi' AND substr(entry_at, 1, 10) BETWEEN ? AND ?")
        .get(p.from, p.to) as Row
    ).v,
  );
  const expense_count = num(
    (
      db
        .prepare("SELECT COUNT(*) AS n FROM spa_cash_entry WHERE kind = 'chi' AND substr(entry_at, 1, 10) BETWEEN ? AND ?")
        .get(p.from, p.to) as Row
    ).n,
  );
  const tipRow = db
    .prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(e.amount), 0) AS v
         FROM spa_cash_entry e JOIN spa_cash_category c ON c.id = e.category_id
        WHERE e.kind = 'thu' AND (lower(c.name) LIKE '%tip%' OR lower(c.name) LIKE '%boa%')
          AND substr(e.entry_at, 1, 10) BETWEEN ? AND ?`,
    )
    .get(p.from, p.to) as Row;

  // Thu khác = phiếu thu tay, không sinh từ bán hàng → cộng vào mới không đếm trùng.
  const otherIn = money(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount), 0) AS v FROM spa_cash_entry
            WHERE kind = 'thu' AND payment_id IS NULL AND substr(entry_at, 1, 10) BETWEEN ? AND ?`,
        )
        .get(p.from, p.to) as Row
    ).v,
  );

  // 5. Tổng hợp. Chưa có phiếu chi ⇒ KHÔNG được coi chi phí bằng 0 rồi trả lãi = doanh thu.
  const totalPaid = orders.paid + cards.paid;
  const summaryIn = totalPaid + otherIn;
  const profit = expense_count > 0 ? summaryIn - cashOut : null;

  return {
    period: { from: p.from, to: p.to },
    orders,
    cards,
    total: { count: orders.count + cards.count, paid: totalPaid, debt: orders.debt + cards.debt },
    by_method,
    cash: { in: cashIn, out: cashOut },
    tip: { count: num(tipRow.n), amount: money(tipRow.v) },
    summary: { in: summaryIn, out: cashOut, profit, profit_note: profit === null ? PROFIT_NOTE_NO_EXPENSE : null, expense_count },
    by_month: monthlySeries(db, p.to),
  };
}

/** Doanh số (tổng đơn) và thực thu (tổng phiếu thu) theo 12 tháng gần nhất. */
export function monthlySeries(db: Db, to: string): Array<{ month: string; gross: number; paid: number }> {
  const months = last12Months(to);
  const gross = new Map<string, number>();
  const paid = new Map<string, number>();
  const from = `${months[0]}-01`;
  if (hasTable(db, 'spa_order')) {
    const rows = db
      .prepare(
        `SELECT substr(ordered_at, 1, 7) AS m, COALESCE(SUM(total), 0) AS v FROM spa_order
          WHERE status <> 'huy' AND substr(ordered_at, 1, 10) >= ? GROUP BY m`,
      )
      .all(from) as Row[];
    for (const r of rows) gross.set(String(r.m), money(r.v));
  }
  if (hasTable(db, 'spa_payment')) {
    const rows = db
      .prepare(`SELECT substr(paid_at, 1, 7) AS m, COALESCE(SUM(amount), 0) AS v FROM spa_payment WHERE substr(paid_at, 1, 10) >= ? GROUP BY m`)
      .all(from) as Row[];
    for (const r of rows) paid.set(String(r.m), money(r.v));
  }
  return months.map((m) => ({ month: m, gross: gross.get(m) ?? 0, paid: paid.get(m) ?? 0 }));
}

// ---------- công nợ ----------

function emptyDebtReport(p: Period): SpaDebtReport {
  return {
    period: p,
    total: { count: 0, debt: 0 },
    aging: [
      { bucket: '0-30', count: 0, debt: 0 },
      { bucket: '31-60', count: 0, debt: 0 },
      { bucket: '61-90', count: 0, debt: 0 },
      { bucket: 'tren-90', count: 0, debt: 0 },
    ],
    items: [],
  };
}

export function debtReport(db: Db, from?: string, to?: string): SpaDebtReport {
  const p = period(from, to);
  if (!hasTable(db, 'spa_order')) return emptyDebtReport(p);
  const withCustomer = hasTable(db, 'spa_customer');
  const rows = db
    .prepare(
      `SELECT o.id, o.code, o.customer_id, o.total, o.paid, o.debt, o.ordered_at
              ${withCustomer ? ', c.full_name AS customer_name, c.phone AS customer_phone' : ''}
         FROM spa_order o
         ${withCustomer ? 'LEFT JOIN spa_customer c ON c.id = o.customer_id' : ''}
        WHERE o.debt > 0 AND o.status <> 'huy' AND substr(o.ordered_at, 1, 10) BETWEEN ? AND ?
        ORDER BY o.debt DESC`,
    )
    .all(p.from, p.to) as Row[];

  return buildDebtReport(p, rows);
}

/** Dựng báo cáo công nợ từ các đơn còn nợ (đã xếp theo nợ giảm dần) — dùng chung cho hai backend. */
export function buildDebtReport(p: Period, rows: Row[]): SpaDebtReport {
  const today = Date.parse(`${dayOf(nowIso())}T00:00:00Z`);
  const items = rows.map((r) => {
    const orderedAt = String(r.ordered_at);
    const t = Date.parse(`${dayOf(orderedAt)}T00:00:00Z`);
    return {
      order_id: String(r.id),
      order_code: String(r.code),
      customer_id: str(r.customer_id),
      customer_name: str(r.customer_name),
      customer_phone: str(r.customer_phone),
      total: money(r.total),
      paid: money(r.paid),
      debt: money(r.debt),
      ordered_at: orderedAt,
      days: Number.isFinite(t) ? Math.max(0, Math.round((today - t) / 86_400_000)) : 0,
    };
  });

  const aging = emptyDebtReport(p).aging;
  for (const it of items) {
    const i = it.days <= 30 ? 0 : it.days <= 60 ? 1 : it.days <= 90 ? 2 : 3;
    aging[i]!.count += 1;
    aging[i]!.debt += it.debt;
  }
  return { period: p, total: { count: items.length, debt: items.reduce((s, i) => s + i.debt, 0) }, aging, items };
}

// ---------- dịch vụ / sản phẩm ----------

function lineReport(db: Db, p: Period, kind: 'dich_vu' | 'san_pham'): Array<{ id: string | null; name: string; qty: number; revenue: number }> {
  if (!all(db, ['spa_order', 'spa_order_line'])) return [];
  const col = kind === 'dich_vu' ? 'service_id' : 'product_id';
  const rows = db
    .prepare(
      `SELECT l.${col} AS ref, l.name_snapshot AS name, COALESCE(SUM(l.qty), 0) AS q, COALESCE(SUM(l.amount), 0) AS v
         FROM spa_order_line l JOIN spa_order o ON o.id = l.order_id
        WHERE l.kind = ? AND o.status <> 'huy' AND substr(o.ordered_at, 1, 10) BETWEEN ? AND ?
        GROUP BY l.${col}, l.name_snapshot ORDER BY v DESC`,
    )
    .all(kind, p.from, p.to) as Row[];
  return lineAgg(rows);
}

export function serviceReport(db: Db, from?: string, to?: string): SpaServiceReport {
  const p = period(from, to);
  return shapeServiceReport(p, lineReport(db, p, 'dich_vu'));
}

type LineAgg = Array<{ id: string | null; name: string; qty: number; revenue: number }>;

/** Hàng gộp theo mặt hàng → báo cáo (dùng chung cho hai backend). */
export function lineAgg(rows: Row[]): LineAgg {
  return rows.map((r) => ({ id: str(r.ref), name: String(r.name ?? '—'), qty: num(r.q), revenue: money(r.v) }));
}

export function shapeServiceReport(p: Period, agg: LineAgg): SpaServiceReport {
  const items = agg.map((r) => ({ service_id: r.id, name: r.name, qty: r.qty, revenue: r.revenue }));
  return {
    period: p,
    total: { qty: items.reduce((s, i) => s + i.qty, 0), revenue: items.reduce((s, i) => s + i.revenue, 0) },
    items,
  };
}

export function productReport(db: Db, from?: string, to?: string): SpaProductReport {
  const p = period(from, to);
  return shapeProductReport(p, lineReport(db, p, 'san_pham'));
}

export function shapeProductReport(p: Period, agg: LineAgg): SpaProductReport {
  const items = agg.map((r) => ({ product_id: r.id, name: r.name, qty: r.qty, revenue: r.revenue }));
  return {
    period: p,
    total: { qty: items.reduce((s, i) => s + i.qty, 0), revenue: items.reduce((s, i) => s + i.revenue, 0) },
    items,
  };
}

// ---------- hoa hồng ----------

export function commissionReport(db: Db, from?: string, to?: string, staffId?: string): SpaCommissionReport {
  const p = period(from, to);
  const empty: SpaCommissionReport = { period: p, total: { amount: 0, paid: 0, unpaid: 0 }, items: [] };
  if (!all(db, ['spa_commission', 'spa_order'])) return empty;
  const args: unknown[] = [p.from, p.to];
  let extra = '';
  if (staffId) {
    extra = ' AND k.staff_id = ?';
    args.push(staffId);
  }
  const rows = db
    .prepare(
      `SELECT k.staff_id, k.role, COUNT(*) AS n, COALESCE(SUM(k.revenue), 0) AS rev,
              COALESCE(SUM(k.amount), 0) AS amt,
              COALESCE(SUM(CASE WHEN k.paid_at IS NOT NULL THEN k.amount ELSE 0 END), 0) AS paid,
              s.full_name AS staff_name
         FROM spa_commission k
         JOIN spa_order o ON o.id = k.order_id
         LEFT JOIN spa_staff s ON s.id = k.staff_id
        WHERE o.status <> 'huy' AND substr(o.ordered_at, 1, 10) BETWEEN ? AND ?${extra}
        GROUP BY k.staff_id, k.role ORDER BY amt DESC`,
    )
    .all(...args) as Row[];
  return shapeCommissionReport(p, rows);
}

export function shapeCommissionReport(p: Period, rows: Row[]): SpaCommissionReport {
  const items = rows.map((r) => ({
    staff_id: String(r.staff_id),
    staff_name: str(r.staff_name),
    role: String(r.role),
    count: num(r.n),
    revenue: money(r.rev),
    amount: money(r.amt),
    paid: money(r.paid),
  }));
  const amount = items.reduce((s, i) => s + i.amount, 0);
  const paid = items.reduce((s, i) => s + i.paid, 0);
  return { period: p, total: { amount, paid, unpaid: amount - paid }, items };
}

// ---------- khách hàng ----------

export function customerReport(db: Db, from?: string, to?: string): SpaCustomerReport {
  const p = period(from, to);
  const empty: SpaCustomerReport = { period: p, total: { customers: 0, new_customers: 0, paid: 0 }, items: [] };
  if (!all(db, ['spa_order', 'spa_customer'])) return empty;
  const rows = db
    .prepare(
      `SELECT o.customer_id, c.full_name AS name, c.phone,
              COUNT(*) AS orders, COALESCE(SUM(o.paid), 0) AS paid, COALESCE(SUM(o.debt), 0) AS debt,
              MAX(o.ordered_at) AS last_at
         FROM spa_order o JOIN spa_customer c ON c.id = o.customer_id
        WHERE o.status <> 'huy' AND substr(o.ordered_at, 1, 10) BETWEEN ? AND ?
        GROUP BY o.customer_id ORDER BY paid DESC LIMIT 200`,
    )
    .all(p.from, p.to) as Row[];
  const newCount0 = num(
    (
      db
        .prepare('SELECT COUNT(*) AS n FROM spa_customer WHERE deleted_at IS NULL AND substr(created_at, 1, 10) BETWEEN ? AND ?')
        .get(p.from, p.to) as Row
    ).n,
  );
  return shapeCustomerReport(p, rows, newCount0);
}

export function shapeCustomerReport(p: Period, rows: Row[], newCount: number): SpaCustomerReport {
  const items = rows.map((r) => ({
    customer_id: String(r.customer_id),
    name: str(r.name),
    phone: str(r.phone),
    orders: num(r.orders),
    paid: money(r.paid),
    debt: money(r.debt),
    last_order_at: str(r.last_at),
  }));
  return {
    period: p,
    total: { customers: items.length, new_customers: newCount, paid: items.reduce((s, i) => s + i.paid, 0) },
    items,
  };
}

// ---------- nguồn khách ----------

export function sourceReport(db: Db, from?: string, to?: string): SpaSourceReport {
  const p = period(from, to);
  if (!all(db, ['spa_customer', 'spa_customer_source'])) return { period: p, items: [] };
  const sources = db.prepare('SELECT id, name FROM spa_customer_source ORDER BY sort, id').all() as Row[];
  const created = db
    .prepare(
      `SELECT source_id, COUNT(*) AS n FROM spa_customer
        WHERE deleted_at IS NULL AND substr(created_at, 1, 10) BETWEEN ? AND ? GROUP BY source_id`,
    )
    .all(p.from, p.to) as Row[];
  const sales = hasTable(db, 'spa_order')
    ? (db
        .prepare(
          `SELECT c.source_id, COUNT(DISTINCT o.customer_id) AS buyers, COUNT(*) AS orders, COALESCE(SUM(o.paid), 0) AS paid
             FROM spa_order o JOIN spa_customer c ON c.id = o.customer_id
            WHERE o.status <> 'huy' AND substr(o.ordered_at, 1, 10) BETWEEN ? AND ? GROUP BY c.source_id`,
        )
        .all(p.from, p.to) as Row[])
    : [];
  return shapeSourceReport(p, sources, created, sales);
}

/** Mọi nguồn trong danh mục (kể cả 0) theo thứ tự danh mục; "chưa ghi nguồn" cuối, chỉ khi có số. */
export function shapeSourceReport(p: Period, sources: Row[], created: Row[], sales: Row[]): SpaSourceReport {
  const key = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  const c = new Map(created.map((r) => [key(r.source_id), num(r.n)]));
  const s = new Map(sales.map((r) => [key(r.source_id), r]));
  const known = new Set(sources.map((r) => String(r.id)));
  const row = (id: string | null, name: string) => {
    const k = id ?? '';
    const x = s.get(k);
    return { source_id: id, name, new_customers: c.get(k) ?? 0, buyers: num(x?.buyers), orders: num(x?.orders), paid: money(x?.paid) };
  };
  const items = sources.map((r) => row(String(r.id), String(r.name)));
  // Nguồn đã xoá khỏi danh mục hoặc chưa ghi: gộp vào một dòng.
  const orphan = [...new Set([...c.keys(), ...s.keys()])].filter((k) => !known.has(k));
  if (orphan.length) {
    const o = { source_id: null, name: 'Chưa ghi nguồn', new_customers: 0, buyers: 0, orders: 0, paid: 0 };
    for (const k of orphan) {
      const x = row(k || null, '');
      o.new_customers += x.new_customers;
      o.buyers += x.buyers;
      o.orders += x.orders;
      o.paid += x.paid;
    }
    if (o.new_customers || o.orders) items.push(o);
  }
  return { period: p, items };
}

// ---------- thẻ liệu trình ----------

export function cardReport(db: Db, from?: string, to?: string): SpaCardReport {
  const p = period(from, to);
  const zero: SpaCardReport = {
    period: p,
    total: { count: 0, value: 0, paid: 0, debt: 0, sessions_total: 0, sessions_used: 0, sessions_left: 0, liability: 0 },
    items: [],
  };
  if (!hasTable(db, 'spa_card')) return zero;
  const hasItem = hasTable(db, 'spa_card_item');
  const hasCustomer = hasTable(db, 'spa_customer');
  const rows = db
    .prepare(
      `SELECT k.id, k.code, k.value, k.paid, k.status, k.created_at
              ${hasCustomer ? ', c.full_name AS customer_name' : ''}
              ${hasItem ? ', (SELECT COALESCE(SUM(i.total), 0) FROM spa_card_item i WHERE i.card_id = k.id) AS st' : ''}
              ${hasItem ? ', (SELECT COALESCE(SUM(i.used), 0) FROM spa_card_item i WHERE i.card_id = k.id) AS su' : ''}
         FROM spa_card k
         ${hasCustomer ? 'LEFT JOIN spa_customer c ON c.id = k.customer_id' : ''}
        WHERE substr(k.created_at, 1, 10) BETWEEN ? AND ?
        ORDER BY k.created_at DESC LIMIT 500`,
    )
    .all(p.from, p.to) as Row[];
  return shapeCardReport(p, rows);
}

export function shapeCardReport(p: Period, rows: Row[]): SpaCardReport {
  const items = rows.map((r) => ({
    card_id: String(r.id),
    code: String(r.code),
    customer_name: str(r.customer_name),
    value: money(r.value),
    paid: money(r.paid),
    sessions_total: num(r.st),
    sessions_used: num(r.su),
    status: String(r.status),
    created_at: String(r.created_at),
  }));
  const total = items.reduce(
    (acc, i) => {
      acc.count += 1;
      acc.value += i.value;
      acc.paid += i.paid;
      acc.debt += Math.max(0, i.value - i.paid);
      acc.sessions_total += i.sessions_total;
      acc.sessions_used += i.sessions_used;
      // Giá trị dịch vụ còn phải cung cấp: phần tiền ứng với số buổi chưa dùng.
      const left = Math.max(0, i.sessions_total - i.sessions_used);
      acc.sessions_left += left;
      acc.liability += i.sessions_total > 0 ? Math.round((i.paid * left) / i.sessions_total) : 0;
      return acc;
    },
    { count: 0, value: 0, paid: 0, debt: 0, sessions_total: 0, sessions_used: 0, sessions_left: 0, liability: 0 },
  );
  return { period: p, total, items };
}
