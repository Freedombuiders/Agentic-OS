// Lenxy SMP — truy vấn thu chi & báo cáo. Xem docs/lenxy-smp/03-api-spec.md mục 8.
//
// Nguyên tắc của file này: báo cáo phải chạy được ngay cả khi các lát cắt khác
// (đơn hàng, thẻ, hoa hồng…) chưa chạy migration — thiếu bảng thì trả 0 / mảng rỗng,
// không ném lỗi. Nhưng "chưa có dữ liệu" KHÔNG được quy ước thành "bằng 0" ở chỗ nào
// mà con số đó đổi nghĩa: lợi nhuận khi chưa có phiếu chi trả null kèm lý do.
import type {
  SpaCardReport,
  SpaCashEntry,
  SpaCashEntryInput,
  SpaCommissionReport,
  SpaCustomerReport,
  SpaDebtReport,
  SpaProductReport,
  SpaServiceReport,
  SpaSourceReport,
} from '@aios/shared';
import { pad } from '../ids.js';

export class SpaFinanceError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

type Row = Record<string, unknown>;

const nowIso = (): string => new Date().toISOString();
const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const money = (v: unknown): number => Math.round(num(v));
const str = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));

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

/** Kiểm loại thu chi của phiếu (dùng chung cho hai backend). `cat` undefined = không tìm thấy. */
export function assertCashCategory(input: SpaCashEntryInput, cat: { kind: string } | undefined): void {
  if (!cat) throw new SpaFinanceError('Không tìm thấy loại thu chi.', 404);
  if (String(cat.kind) !== input.kind) throw new SpaFinanceError('Loại thu chi không khớp chiều tiền của phiếu.');
}

// ---------- báo cáo doanh thu ----------

export const PROFIT_NOTE_NO_EXPENSE =
  'Kỳ này chưa có phiếu chi nào nên chưa tính được lợi nhuận. Con số thực thu bên trên là doanh thu, không phải lãi: hãy nhập chi phí (lương, mặt bằng, vật tư, marketing) rồi xem lại.';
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

export function shapeProductReport(p: Period, agg: LineAgg): SpaProductReport {
  const items = agg.map((r) => ({ product_id: r.id, name: r.name, qty: r.qty, revenue: r.revenue }));
  return {
    period: p,
    total: { qty: items.reduce((s, i) => s + i.qty, 0), revenue: items.reduce((s, i) => s + i.revenue, 0) },
    items,
  };
}

// ---------- hoa hồng ----------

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
