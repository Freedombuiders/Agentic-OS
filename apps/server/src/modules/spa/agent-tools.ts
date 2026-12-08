// Lenxy SMP — công cụ ĐỌC cho agent AIOS (03-api-spec.md mục 10).
//
// Nguyên tắc v1, đừng phá:
//   Agent **không** được cấp tool ghi tiền — không tạo đơn, không thu tiền, không trừ buổi,
//   không phát hành/gia hạn/thu hồi thẻ, không lập phiếu thu chi. Mọi hàm trong file này chỉ SELECT.
//   Việc chạm vào tiền phải do người thật bấm trên giao diện để còn truy được trách nhiệm trong spa_audit_log.
//
// Mỗi tool là một hàm thuần `(db, params) => dữ liệu đã chuẩn hoá`, nên gọi được cả từ MCP lẫn từ route.
// Lát cắt khác có thể chưa chạy migration của mình; thiếu bảng thì trả `partial: true` + `missing`,
// tuyệt đối không ném lỗi làm hỏng phiên của agent.
import { z } from 'zod';
import type Database from 'better-sqlite3';
import type { ServerContext } from '../../context.js';
import type { Tool } from '../../mcp/tools.js';

type Db = Database.Database;

const hasTable = (db: Db, name: string): boolean =>
  !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);

/** Bảng nào thiếu trong số các bảng cần cho một truy vấn. */
const missingTables = (db: Db, names: string[]): string[] => names.filter((n) => !hasTable(db, n));

const todayIso = (): string => new Date().toISOString();

/** Kết quả chung: luôn có `note` tiếng Việt để agent đọc ra ngữ cảnh thay vì đoán. */
export interface SpaAgentResult<T> {
  items: T[];
  count: number;
  note: string;
  /** true = thiếu bảng của lát cắt khác, số liệu chưa đầy đủ. */
  partial: boolean;
  missing: string[];
}

const empty = <T>(missing: string[], what: string): SpaAgentResult<T> => ({
  items: [],
  count: 0,
  note: `Chưa đọc được ${what}: thiếu bảng ${missing.join(', ')}. Hãy nói rõ là chưa có dữ liệu, đừng đoán số.`,
  partial: true,
  missing,
});

// ---------- 1. Khách cần chăm sóc ----------

export const spaCustomersNeedingCareParams = z.object({
  days: z.coerce.number().int().min(1).max(3650).default(60).describe('Chưa quay lại quá bao nhiêu ngày'),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** Khách chưa từng đến lần nào cũng tính là cần chăm sóc. */
  include_never: z.coerce.boolean().default(true),
});
export type SpaCustomersNeedingCareParams = z.infer<typeof spaCustomersNeedingCareParams>;

export interface SpaCareRow {
  customer_id: string;
  code: string;
  full_name: string;
  phone: string;
  last_visit_at: string | null;
  days_since_visit: number | null;
  last_service: string | null;
  total_spend: number;
  debt: number;
  active_cards: number;
}

/** Khách chưa quay lại quá N ngày, kèm dịch vụ gần nhất đã làm. */
export function spa_customers_needing_care(db: Db, params: Partial<SpaCustomersNeedingCareParams> = {}): SpaAgentResult<SpaCareRow> {
  const p = spaCustomersNeedingCareParams.parse(params);
  const miss = missingTables(db, ['spa_customer', 'spa_order']);
  if (miss.length) return empty(miss, 'danh sách khách cần chăm sóc');
  const hasLine = hasTable(db, 'spa_order_line');
  const hasCard = hasTable(db, 'spa_card');
  const rows = db
    .prepare(
      `WITH visit AS (
         SELECT customer_id, MAX(ordered_at) AS last_visit_at, SUM(total) AS total_spend, SUM(debt) AS debt
           FROM spa_order WHERE status <> 'huy' AND customer_id IS NOT NULL GROUP BY customer_id
       )
       SELECT c.id AS customer_id, c.code, c.full_name, c.phone,
              v.last_visit_at,
              CAST(julianday('now') - julianday(IFNULL(v.last_visit_at, c.created_at)) AS INTEGER) AS days_since_visit,
              IFNULL(v.total_spend, 0) AS total_spend,
              IFNULL(v.debt, 0) AS debt,
              ${hasCard ? "(SELECT COUNT(*) FROM spa_card k WHERE k.customer_id = c.id AND k.status = 'active')" : '0'} AS active_cards,
              ${
                hasLine
                  ? `(SELECT l.name_snapshot FROM spa_order_line l
                        JOIN spa_order o2 ON o2.id = l.order_id
                       WHERE o2.customer_id = c.id AND o2.status <> 'huy' AND l.kind IN ('dich_vu','tru_buoi','goi_lieu_trinh')
                       ORDER BY o2.ordered_at DESC LIMIT 1)`
                  : 'NULL'
              } AS last_service
         FROM spa_customer c
         LEFT JOIN visit v ON v.customer_id = c.id
        WHERE c.deleted_at IS NULL
          AND ( (v.last_visit_at IS NOT NULL AND julianday('now') - julianday(v.last_visit_at) >= ?)
                ${p.include_never ? 'OR v.last_visit_at IS NULL' : ''} )
        ORDER BY v.last_visit_at IS NULL, v.last_visit_at ASC
        LIMIT ?`,
    )
    .all(p.days, p.limit) as unknown as SpaCareRow[];
  return {
    items: rows,
    count: rows.length,
    note: `Khách chưa quay lại từ ${p.days} ngày trở lên${p.include_never ? ' (kể cả khách chưa từng đến)' : ''}. last_service là dịch vụ gần nhất đã làm. Chỉ đọc: muốn mời khách thì soạn tin, không tự tạo đơn hay lịch.`,
    partial: !hasLine,
    missing: hasLine ? [] : ['spa_order_line'],
  };
}

// ---------- 2. Thẻ còn buổi chưa đặt lịch ----------

export const spaCardsWithRemainingParams = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** Chỉ lấy thẻ không có lịch hẹn nào từ hôm nay trở đi. */
  only_unscheduled: z.coerce.boolean().default(true),
  min_remaining: z.coerce.number().int().min(1).default(1),
});
export type SpaCardsWithRemainingParams = z.infer<typeof spaCardsWithRemainingParams>;

export interface SpaCardRemainingRow {
  card_id: string;
  code: string;
  customer_id: string;
  customer_name: string | null;
  phone: string | null;
  package_name: string | null;
  total_sessions: number;
  used_sessions: number;
  remaining: number;
  value: number;
  paid: number;
  /** Tiền đã thu nhưng chưa trả bằng dịch vụ (ước theo tỉ lệ buổi còn lại). */
  unused_value: number;
  expires_at: string | null;
  next_appointment_at: string | null;
}

/** Thẻ liệu trình còn buổi; mặc định chỉ lấy thẻ chưa có lịch hẹn sắp tới. */
export function spa_cards_with_remaining_sessions(db: Db, params: Partial<SpaCardsWithRemainingParams> = {}): SpaAgentResult<SpaCardRemainingRow> {
  const p = spaCardsWithRemainingParams.parse(params);
  const miss = missingTables(db, ['spa_card', 'spa_card_item']);
  if (miss.length) return empty(miss, 'danh sách thẻ còn buổi');
  const hasAppt = hasTable(db, 'spa_appointment');
  const hasPkg = hasTable(db, 'spa_package');
  const hasCustomer = hasTable(db, 'spa_customer');
  const rows = db
    .prepare(
      `SELECT k.id AS card_id, k.code, k.customer_id,
              ${hasCustomer ? 'cus.full_name' : 'NULL'} AS customer_name,
              ${hasCustomer ? 'cus.phone' : 'NULL'} AS phone,
              ${hasPkg ? 'pk.name' : 'NULL'} AS package_name,
              IFNULL(SUM(i.total), 0) AS total_sessions,
              IFNULL(SUM(i.used), 0) AS used_sessions,
              IFNULL(SUM(i.total - i.used), 0) AS remaining,
              k.value, k.paid, k.expires_at,
              ${
                hasAppt
                  ? `(SELECT MIN(a.start_at) FROM spa_appointment a
                        WHERE a.customer_id = k.customer_id AND a.start_at >= datetime('now')
                          AND a.status NOT IN ('huy','khong_den'))`
                  : 'NULL'
              } AS next_appointment_at
         FROM spa_card k
         JOIN spa_card_item i ON i.card_id = k.id
         ${hasCustomer ? 'LEFT JOIN spa_customer cus ON cus.id = k.customer_id' : ''}
         ${hasPkg ? 'LEFT JOIN spa_package pk ON pk.id = k.package_id' : ''}
        WHERE k.status = 'active'
        GROUP BY k.id
       HAVING remaining >= ?
          ${p.only_unscheduled && hasAppt ? 'AND next_appointment_at IS NULL' : ''}
        ORDER BY remaining DESC, k.created_at ASC
        LIMIT ?`,
    )
    .all(p.min_remaining, p.limit) as unknown as Omit<SpaCardRemainingRow, 'unused_value'>[];
  const items: SpaCardRemainingRow[] = rows.map((r) => ({
    ...r,
    unused_value: r.total_sessions > 0 ? Math.round((r.paid * r.remaining) / r.total_sessions) : 0,
  }));
  return {
    items,
    count: items.length,
    note: `Thẻ liệu trình đang chạy, còn ít nhất ${p.min_remaining} buổi${p.only_unscheduled ? ' và chưa có lịch hẹn nào từ hôm nay trở đi' : ''}. unused_value là tiền đã thu nhưng chưa trả bằng dịch vụ (ước theo tỉ lệ buổi còn lại). Chỉ đọc: KHÔNG được trừ buổi.`,
    partial: !hasAppt,
    missing: hasAppt ? [] : ['spa_appointment'],
  };
}

// ---------- 3. Công nợ đang mở ----------

export const spaOpenDebtsParams = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  min_amount: z.coerce.number().int().min(0).default(1).describe('Chỉ lấy đơn còn nợ từ mức này trở lên (VND)'),
  older_than_days: z.coerce.number().int().min(0).default(0).describe('Chỉ lấy đơn bán cách đây quá bao nhiêu ngày'),
});
export type SpaOpenDebtsParams = z.infer<typeof spaOpenDebtsParams>;

export interface SpaOpenDebtRow {
  order_id: string;
  order_code: string;
  customer_id: string | null;
  customer_name: string | null;
  phone: string | null;
  total: number;
  paid: number;
  debt: number;
  status: string;
  ordered_at: string;
  days_open: number;
}

/** Đơn còn nợ (debt > 0), đơn cũ nhất trước. */
export function spa_open_debts(db: Db, params: Partial<SpaOpenDebtsParams> = {}): SpaAgentResult<SpaOpenDebtRow> & { total_debt: number } {
  const p = spaOpenDebtsParams.parse(params);
  const miss = missingTables(db, ['spa_order']);
  if (miss.length) return { ...empty<SpaOpenDebtRow>(miss, 'công nợ đang mở'), total_debt: 0 };
  const hasCustomer = hasTable(db, 'spa_customer');
  const where = `WHERE o.debt >= ? AND o.status <> 'huy' AND julianday('now') - julianday(o.ordered_at) >= ?`;
  const rows = db
    .prepare(
      `SELECT o.id AS order_id, o.code AS order_code, o.customer_id,
              ${hasCustomer ? 'cus.full_name' : 'o.walkin_name'} AS customer_name,
              ${hasCustomer ? 'cus.phone' : 'o.walkin_phone'} AS phone,
              o.total, o.paid, o.debt, o.status, o.ordered_at,
              CAST(julianday('now') - julianday(o.ordered_at) AS INTEGER) AS days_open
         FROM spa_order o
         ${hasCustomer ? 'LEFT JOIN spa_customer cus ON cus.id = o.customer_id' : ''}
         ${where}
        ORDER BY o.ordered_at ASC
        LIMIT ?`,
    )
    .all(Math.max(1, p.min_amount), p.older_than_days, p.limit) as unknown as SpaOpenDebtRow[];
  const sum = db
    .prepare(`SELECT IFNULL(SUM(o.debt), 0) AS n FROM spa_order o ${where}`)
    .get(Math.max(1, p.min_amount), p.older_than_days) as { n: number };
  return {
    items: rows,
    count: rows.length,
    total_debt: sum.n,
    note: 'Đơn còn nợ, cũ nhất trước. total_debt là tổng nợ của toàn bộ đơn khớp bộ lọc, không chỉ phần đang hiện. Chỉ đọc: KHÔNG được ghi nhận thanh toán.',
    partial: false,
    missing: [],
  };
}

// ---------- 4. Doanh thu theo kỳ ----------

export const spaRevenueSummaryParams = z.object({
  from: z.string().optional().describe('Từ ngày, dạng YYYY-MM-DD; bỏ trống = đầu tháng này'),
  to: z.string().optional().describe('Đến ngày, dạng YYYY-MM-DD; bỏ trống = hôm nay'),
});
export type SpaRevenueSummaryParams = z.infer<typeof spaRevenueSummaryParams>;

export interface SpaRevenueSummary {
  period: { from: string; to: string };
  orders: { count: number; total: number; paid: number; debt: number };
  by_method: Record<string, number>;
  cash: { in: number; out: number };
  summary: { in: number; out: number; profit: number };
  by_month: { month: string; gross: number }[];
  note: string;
  partial: boolean;
  missing: string[];
}

/** Doanh thu theo kỳ: đơn, thực thu theo phương thức, thu chi ngoài bán hàng, 12 tháng gần nhất. */
export function spa_revenue_summary(db: Db, params: Partial<SpaRevenueSummaryParams> = {}): SpaRevenueSummary {
  const p = spaRevenueSummaryParams.parse(params);
  const today = todayIso().slice(0, 10);
  const from = p.from || `${today.slice(0, 7)}-01`;
  const to = p.to || today;
  const lo = `${from}T00:00:00`;
  const hi = `${to}T23:59:59`;
  const base: SpaRevenueSummary = {
    period: { from, to },
    orders: { count: 0, total: 0, paid: 0, debt: 0 },
    by_method: {},
    cash: { in: 0, out: 0 },
    summary: { in: 0, out: 0, profit: 0 },
    by_month: [],
    note: '',
    partial: false,
    missing: [],
  };
  const miss = missingTables(db, ['spa_order']);
  if (miss.length) {
    return { ...base, partial: true, missing: miss, note: `Chưa đọc được doanh thu: thiếu bảng ${miss.join(', ')}. Hãy nói rõ là chưa có dữ liệu.` };
  }
  const o = db
    .prepare(
      `SELECT COUNT(*) AS count, IFNULL(SUM(total), 0) AS total, IFNULL(SUM(paid), 0) AS paid, IFNULL(SUM(debt), 0) AS debt
         FROM spa_order WHERE status <> 'huy' AND ordered_at BETWEEN ? AND ?`,
    )
    .get(lo, hi) as { count: number; total: number; paid: number; debt: number };
  base.orders = o;

  const missing: string[] = [];
  if (hasTable(db, 'spa_payment')) {
    for (const r of db
      .prepare(
        `SELECT method, IFNULL(SUM(amount), 0) AS n FROM spa_payment WHERE paid_at BETWEEN ? AND ? GROUP BY method ORDER BY n DESC`,
      )
      .all(lo, hi) as { method: string; n: number }[]) {
      base.by_method[r.method] = r.n;
    }
  } else missing.push('spa_payment');

  if (hasTable(db, 'spa_cash_entry')) {
    const c = db
      .prepare(
        `SELECT IFNULL(SUM(CASE WHEN kind = 'thu' THEN amount ELSE 0 END), 0) AS cin,
                IFNULL(SUM(CASE WHEN kind = 'chi' THEN amount ELSE 0 END), 0) AS cout
           FROM spa_cash_entry WHERE entry_at BETWEEN ? AND ?`,
      )
      .get(lo, hi) as { cin: number; cout: number };
    base.cash = { in: c.cin, out: c.cout };
  } else missing.push('spa_cash_entry');

  base.summary = { in: o.paid + base.cash.in, out: base.cash.out, profit: o.paid + base.cash.in - base.cash.out };
  base.by_month = db
    .prepare(
      `SELECT substr(ordered_at, 1, 7) AS month, IFNULL(SUM(total), 0) AS gross
         FROM spa_order WHERE status <> 'huy' AND ordered_at >= date('now', '-12 months')
        GROUP BY month ORDER BY month`,
    )
    .all() as { month: string; gross: number }[];
  base.missing = missing;
  base.partial = missing.length > 0;
  base.note = [
    `Kỳ ${from} → ${to}.`,
    'orders.paid là thực thu của đơn trong kỳ; orders.debt là phần còn nợ.',
    'by_method cộng theo giờ thu tiền nên có thể lệch orders.paid khi khách trả cho đơn kỳ trước.',
    missing.length ? `Thiếu bảng ${missing.join(', ')} nên phần tương ứng đang để 0.` : '',
    'Chỉ đọc: KHÔNG được tạo phiếu thu chi.',
  ]
    .filter(Boolean)
    .join(' ');
  return base;
}

// ---------- Đăng ký cho MCP "aios" ----------
//
// Cách nối: thêm `...SPA_AGENT_TOOLS` vào mảng TOOLS trong apps/server/src/mcp/tools.ts
// (giống KE_TOAN_TOOLS, KANE_TOOLS…). File này cố tình không tự sửa tools.ts.

const tool = <S extends z.ZodType>(
  name: string,
  description: string,
  schema: S,
  run: (ctx: ServerContext, args: z.infer<S>) => unknown,
): Tool => ({ name, description, schema, run: run as Tool['run'] });

export const SPA_AGENT_TOOLS: Tool[] = [
  tool(
    'spa_customers_needing_care',
    'Lenxy SMP (spa): danh sách khách CHƯA QUAY LẠI quá N ngày, kèm dịch vụ gần nhất đã làm, tổng chi tiêu, công nợ và số thẻ đang chạy. Dùng khi chủ hỏi "khách nào lâu rồi không đến", khi lên danh sách mời quay lại hoặc soạn tin chăm sóc. days mặc định 60. Chỉ đọc — không tạo đơn, không đặt lịch, không trừ buổi. Nếu partial = true thì thiếu bảng, hãy nói là chưa có dữ liệu thay vì đoán.',
    spaCustomersNeedingCareParams,
    (ctx, a) => spa_customers_needing_care(ctx.db, a),
  ),
  tool(
    'spa_cards_with_remaining_sessions',
    'Lenxy SMP (spa): thẻ liệu trình ĐANG CHẠY còn buổi chưa dùng và CHƯA ĐẶT LỊCH nào từ hôm nay trở đi, kèm số buổi còn lại, hạn thẻ và tiền đã thu nhưng chưa trả bằng dịch vụ (unused_value). Dùng khi chủ hỏi "thẻ nào còn buổi mà khách chưa quay lại" hoặc cần nhắc khách đặt lịch. Chỉ đọc — TUYỆT ĐỐI không trừ buổi, không gia hạn, không thu hồi thẻ.',
    spaCardsWithRemainingParams,
    (ctx, a) => spa_cards_with_remaining_sessions(ctx.db, a),
  ),
  tool(
    'spa_open_debts',
    'Lenxy SMP (spa): công nợ đang mở — các đơn còn nợ (debt > 0, chưa huỷ), cũ nhất trước, kèm khách, số điện thoại, số ngày treo nợ và tổng nợ của cả bộ lọc. Dùng khi chủ hỏi "ai còn nợ", khi lập danh sách nhắc nợ. older_than_days để lọc nợ treo lâu. Chỉ đọc — không ghi nhận thanh toán, không xoá nợ.',
    spaOpenDebtsParams,
    (ctx, a) => spa_open_debts(ctx.db, a),
  ),
  tool(
    'spa_revenue_summary',
    'Lenxy SMP (spa): doanh thu theo kỳ — số đơn, tổng tiền, thực thu, còn nợ, thực thu tách theo phương thức thanh toán, thu chi ngoài bán hàng và 12 tháng gần nhất. from/to dạng YYYY-MM-DD, bỏ trống thì lấy từ đầu tháng này đến hôm nay. Dùng khi chủ hỏi doanh thu, lãi lỗ của spa. Chỉ đọc — không tạo phiếu thu chi.',
    spaRevenueSummaryParams,
    (ctx, a) => spa_revenue_summary(ctx.db, a),
  ),
];

/** Tra nhanh theo tên khi muốn gọi thẳng trong code thay vì qua MCP. */
export const SPA_AGENT_READERS = {
  spa_customers_needing_care,
  spa_cards_with_remaining_sessions,
  spa_open_debts,
  spa_revenue_summary,
} as const;
