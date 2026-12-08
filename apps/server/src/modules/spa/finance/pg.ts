// Lenxy SMP — bản Postgres của lát cắt Thu chi & báo cáo. CÙNG hợp đồng với repo.ts (SQLite): mỗi hàm cùng tên,
// cùng tham số (x: SpaExec thay cho db), trả Promise của cùng kiểu. Ghép thành store ở store.ts.
// Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 4–7.
//
// Khác bản SQLite (cố ý):
//   - Không hasTable: mọi bảng của lát cắt khác đã có từ migration 0002.
//   - Cắt kỳ theo NGÀY NGHIỆP VỤ Việt Nam: (col AT TIME ZONE 'Asia/Ho_Chi_Minh')::date. Bản SQLite cắt bằng
//     substr(col, 1, 10) trên chuỗi ISO UTC, nên phiếu lập 00:00–07:00 giờ VN rơi về ngày hôm trước — bản pg đúng hơn.
//   - Tên (loại thu chi, mặt hàng) xếp bằng COLLATE "C" để khớp so sánh nhị phân của SQLite.
//   - Mã phiếu PT-/PC- chỉ sinh qua cashEntryCodePg — cùng bộ đếm với phiếu tự sinh khi bán/hoàn ở order/pg.ts.
import { randomUUID } from 'node:crypto';
import { sql, type RawBuilder } from 'kysely';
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
import type { PgImpl } from '../db/bind.js';
import { SPA_TZ } from '../db/codec.js';
import type { SpaExec } from '../db/pg.js';
import { auditPg, cashEntryCodePg } from '../db/shared-pg.js';
import { likeAscii, pgTs } from '../order/pg.js';
import {
  PROFIT_NOTE_NO_EXPENSE,
  SpaFinanceError,
  assertCashCategory,
  buildDebtReport,
  emptyByMethod,
  last12Months,
  lineAgg,
  mapEntry,
  period,
  shapeCardReport,
  shapeCommissionReport,
  shapeCustomerReport,
  shapeProductReport,
  shapeServiceReport,
  shapeSourceReport,
  type CashQuery,
  type Period,
} from './repo.js';
import type { FinanceOps } from './store.js';

type Row = Record<string, unknown>;

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const money = (v: unknown): number => Math.round(num(v));
const nowIso = (): string => new Date().toISOString();

/** Ngày nghiệp vụ (giờ Việt Nam) của một cột timestamptz. */
const day = (col: string): RawBuilder<string> => sql<string>`(${sql.ref(col)} AT TIME ZONE ${sql.lit(SPA_TZ)})::date`;
/** col thuộc kỳ [from, to] tính theo ngày nghiệp vụ, hai đầu đều tính. */
const inPeriod = (col: string, p: Period): RawBuilder<boolean> => sql<boolean>`${day(col)} BETWEEN ${p.from}::date AND ${p.to}::date`;

async function one<T extends Row>(x: SpaExec, q: RawBuilder<T>): Promise<T> {
  return ((await q.execute(x)).rows[0] ?? {}) as T;
}
async function many<T extends Row>(x: SpaExec, q: RawBuilder<T>): Promise<T[]> {
  return (await q.execute(x)).rows;
}

// ---------- thu chi ----------

export async function listCategories(x: SpaExec): Promise<SpaCashCategory[]> {
  const rows = await many<Row>(x, sql`SELECT id, name, kind, sort FROM spa_cash_category ORDER BY kind DESC, sort, name COLLATE "C"`);
  return rows.map((r) => ({ id: String(r.id), name: String(r.name), kind: String(r.kind) as SpaCashCategory['kind'], sort: num(r.sort) }));
}

const ENTRY_SELECT = sql`SELECT e.id, e.code, e.kind, e.category_id, e.amount, e.method, e.partner_name, e.partner_phone,
         e.payment_id, e.reason, e.branch_id, e.created_by, e.entry_at, e.created_at,
         c.name AS category_name, s.full_name AS created_by_name
    FROM spa_cash_entry e
    LEFT JOIN spa_cash_category c ON c.id = e.category_id
    LEFT JOIN spa_staff s ON s.id = e.created_by`;

export async function listCash(x: SpaExec, q: CashQuery): Promise<SpaCashList> {
  const p = period(q.from, q.to);
  const conds: RawBuilder<unknown>[] = [inPeriod('e.entry_at', p)];
  if (q.kind) conds.push(sql`e.kind = ${q.kind}`);
  if (q.method) conds.push(sql`e.method = ${q.method}`);
  if (q.category_id) conds.push(sql`e.category_id = ${q.category_id}`);
  if (q.q) {
    // Ngữ nghĩa LIKE của SQLite: chỉ gập hoa thường chữ ASCII.
    const like = `%${q.q}%`;
    conds.push(sql`(${likeAscii(sql`e.reason`, like)} OR ${likeAscii(sql`e.partner_name`, like)} OR ${likeAscii(sql`e.code`, like)})`);
  }
  const w = sql`WHERE ${sql.join(conds, sql` AND `)}`;
  const total = num((await one<Row>(x, sql`SELECT COUNT(*) AS n FROM spa_cash_entry e ${w}`)).n);
  // SQLite xếp phụ theo rowid; ở đây created_at rồi mã phiếu.
  const rows = await many<Row>(
    x,
    sql`${ENTRY_SELECT} ${w} ORDER BY e.entry_at DESC, e.created_at DESC, e.code DESC LIMIT ${q.limit ?? 100} OFFSET ${q.offset ?? 0}`,
  );

  // Dòng tiền của kỳ tính trên TOÀN BỘ phiếu trong kỳ, không phụ thuộc bộ lọc đang bật.
  const sums = await one<Row>(
    x,
    sql`SELECT COALESCE(SUM(amount) FILTER (WHERE kind = 'thu'), 0) AS cin,
               COALESCE(SUM(amount) FILTER (WHERE kind = 'chi'), 0) AS cout,
               COUNT(*) FILTER (WHERE kind = 'chi') AS expense_count
          FROM spa_cash_entry e WHERE ${inPeriod('e.entry_at', p)}`,
  );
  const opening = money(
    (
      await one<Row>(
        x,
        sql`SELECT COALESCE(SUM(CASE WHEN kind = 'thu' THEN amount ELSE -amount END), 0) AS v
              FROM spa_cash_entry e WHERE ${day('e.entry_at')} < ${p.from}::date`,
      )
    ).v,
  );
  const cin = money(sums.cin);
  const cout = money(sums.cout);

  const byMethodRows = await many<Row>(
    x,
    sql`SELECT method, COALESCE(SUM(CASE WHEN kind = 'thu' THEN amount ELSE -amount END), 0) AS v
          FROM spa_cash_entry e WHERE ${inPeriod('e.entry_at', p)} GROUP BY method ORDER BY method`,
  );
  const by_method: Record<string, number> = {};
  for (const r of byMethodRows) by_method[String(r.method)] = money(r.v);

  return {
    period: { from: p.from, to: p.to },
    items: rows.map(mapEntry),
    total,
    flow: { opening, in: cin, out: cout, closing: opening + cin - cout },
    by_method,
    expense_count: num(sums.expense_count),
    categories: await listCategories(x),
  };
}

/** Nhân viên lập phiếu: phiên đăng nhập → body → nhân viên đầu tiên (giữ đúng thứ tự của bản SQLite). */
async function resolveStaffId(x: SpaExec, explicit?: string | null, fromActor?: string | null): Promise<string> {
  for (const id of [fromActor, explicit]) {
    if (id && (await x.selectFrom('spa_staff').select('id').where('id', '=', id).executeTakeFirst())) return id;
  }
  const r = await x
    .selectFrom('spa_staff')
    .select('id')
    .where('status', '=', 'active')
    .orderBy('created_at')
    .orderBy(sql`code COLLATE "C"`)
    .limit(1)
    .executeTakeFirst();
  if (!r) throw new SpaFinanceError('Chưa có nhân viên nào trong hệ thống để ghi người lập phiếu.', 409);
  return r.id;
}

export async function createCash(x: SpaExec, input: SpaCashEntryInput, actorId: string | null, ip?: string): Promise<SpaCashEntry> {
  if (input.amount <= 0) throw new SpaFinanceError('Số tiền phải lớn hơn 0.');
  if (input.category_id) {
    const cat = await x.selectFrom('spa_cash_category').select('kind').where('id', '=', input.category_id).executeTakeFirst();
    assertCashCategory(input, cat);
  }
  const staffId = await resolveStaffId(x, input.created_by ?? null, actorId);
  const entryAt =
    input.entry_at && input.entry_at.length >= 10
      ? pgTs(input.entry_at, () => new SpaFinanceError('entry_at không phải ngày/giờ hợp lệ.'))
      : nowIso();
  const id = randomUUID();
  const code = await cashEntryCodePg(x, input.kind);
  await x
    .insertInto('spa_cash_entry')
    .values({
      id,
      code,
      kind: input.kind,
      category_id: input.category_id ?? null,
      amount: Math.round(input.amount),
      method: input.method || 'tien_mat',
      partner_name: input.partner_name ?? null,
      partner_phone: input.partner_phone ?? null,
      payment_id: input.payment_id ?? null,
      reason: input.reason ?? null,
      branch_id: input.branch_id ?? null,
      created_by: staffId,
      entry_at: entryAt,
    })
    .execute();
  await auditPg(x, { entity: 'spa_cash_entry', entityId: id, action: 'create', after: { code, kind: input.kind, amount: input.amount }, actorId: staffId, ip });
  return getCash(x, id);
}

export async function getCash(x: SpaExec, id: string): Promise<SpaCashEntry> {
  const r = (await many<Row>(x, sql`${ENTRY_SELECT} WHERE e.id = ${id}`))[0];
  if (!r) throw new SpaFinanceError('Không tìm thấy phiếu thu chi.', 404);
  return mapEntry(r);
}

// ---------- báo cáo doanh thu ----------

export async function revenueReport(x: SpaExec, from?: string, to?: string): Promise<SpaRevenueReport> {
  const p = period(from, to);

  // 1 + 2. Thực thu theo nguồn và theo phương thức, lấy từ sổ phiếu thu.
  const orders = { count: 0, paid: 0, debt: 0, deposit: 0, fee_ecom: 0 };
  const cards = { count: 0, paid: 0, debt: 0 };
  const by_method = emptyByMethod();

  for (const r of await many<Row>(
    x,
    sql`SELECT method, COALESCE(SUM(amount), 0) AS v FROM spa_payment p WHERE ${inPeriod('p.paid_at', p)} GROUP BY method ORDER BY method`,
  )) {
    const m = String(r.method) as keyof typeof by_method;
    if (m in by_method) by_method[m] = money(r.v);
    else by_method.khac += money(r.v);
  }
  const o = await one<Row>(
    x,
    sql`SELECT COUNT(DISTINCT order_id) AS n, COALESCE(SUM(amount), 0) AS v FROM spa_payment p
         WHERE order_id IS NOT NULL AND ${inPeriod('p.paid_at', p)}`,
  );
  orders.count = num(o.n);
  orders.paid = money(o.v);
  const k = await one<Row>(
    x,
    sql`SELECT COUNT(DISTINCT card_id) AS n, COALESCE(SUM(amount), 0) AS v FROM spa_payment p
         WHERE card_id IS NOT NULL AND ${inPeriod('p.paid_at', p)}`,
  );
  cards.count = num(k.n);
  cards.paid = money(k.v);

  const d = await one<Row>(
    x,
    sql`SELECT COALESCE(SUM(debt), 0) AS v FROM spa_order o
         WHERE status <> 'huy' AND debt > 0 AND ${inPeriod('o.ordered_at', p)}`,
  );
  orders.debt = money(d.v);
  const cd = await one<Row>(
    x,
    sql`SELECT COALESCE(SUM(CASE WHEN value > paid THEN value - paid ELSE 0 END), 0) AS v FROM spa_card k
         WHERE ${inPeriod('k.created_at', p)}`,
  );
  cards.debt = money(cd.v);

  // 3 + 4. Tiền quỹ và tiền tip. Tip nhận diện qua loại thu chi có tên chứa "tip"/"boa".
  const cash = await one<Row>(
    x,
    sql`SELECT COALESCE(SUM(amount) FILTER (WHERE kind = 'thu'), 0) AS cin,
               COALESCE(SUM(amount) FILTER (WHERE kind = 'chi'), 0) AS cout,
               COUNT(*) FILTER (WHERE kind = 'chi') AS expense_count,
               -- Thu khác = phiếu thu tay, không sinh từ bán hàng → cộng vào mới không đếm trùng.
               COALESCE(SUM(amount) FILTER (WHERE kind = 'thu' AND payment_id IS NULL), 0) AS other_in
          FROM spa_cash_entry e WHERE ${inPeriod('e.entry_at', p)}`,
  );
  const cashIn = money(cash.cin);
  const cashOut = money(cash.cout);
  const expense_count = num(cash.expense_count);
  const otherIn = money(cash.other_in);
  const tipRow = await one<Row>(
    x,
    sql`SELECT COUNT(*) AS n, COALESCE(SUM(e.amount), 0) AS v
          FROM spa_cash_entry e JOIN spa_cash_category c ON c.id = e.category_id
         WHERE e.kind = 'thu' AND (lower(c.name) LIKE '%tip%' OR lower(c.name) LIKE '%boa%')
           AND ${inPeriod('e.entry_at', p)}`,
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
    by_month: await monthlySeries(x, p.to),
  };
}

/** Doanh số (tổng đơn) và thực thu (tổng phiếu thu) theo 12 tháng gần nhất. */
export async function monthlySeries(x: SpaExec, to: string): Promise<Array<{ month: string; gross: number; paid: number }>> {
  const months = last12Months(to);
  const from = `${months[0]}-01`;
  const month = (col: string) => sql<string>`to_char(${sql.ref(col)} AT TIME ZONE ${sql.lit(SPA_TZ)}, 'YYYY-MM')`;
  const gross = new Map<string, number>();
  const paid = new Map<string, number>();
  for (const r of await many<Row>(
    x,
    sql`SELECT ${month('o.ordered_at')} AS m, COALESCE(SUM(total), 0) AS v FROM spa_order o
         WHERE status <> 'huy' AND ${day('o.ordered_at')} >= ${from}::date GROUP BY 1`,
  ))
    gross.set(String(r.m), money(r.v));
  for (const r of await many<Row>(
    x,
    sql`SELECT ${month('p.paid_at')} AS m, COALESCE(SUM(amount), 0) AS v FROM spa_payment p
         WHERE ${day('p.paid_at')} >= ${from}::date GROUP BY 1`,
  ))
    paid.set(String(r.m), money(r.v));
  return months.map((m) => ({ month: m, gross: gross.get(m) ?? 0, paid: paid.get(m) ?? 0 }));
}

// ---------- công nợ ----------

export async function debtReport(x: SpaExec, from?: string, to?: string): Promise<SpaDebtReport> {
  const p = period(from, to);
  const rows = await many<Row>(
    x,
    sql`SELECT o.id, o.code, o.customer_id, o.total, o.paid, o.debt, o.ordered_at,
               c.full_name AS customer_name, c.phone AS customer_phone
          FROM spa_order o LEFT JOIN spa_customer c ON c.id = o.customer_id
         WHERE o.debt > 0 AND o.status <> 'huy' AND ${inPeriod('o.ordered_at', p)}
         ORDER BY o.debt DESC, o.ordered_at, o.id`,
  );
  return buildDebtReport(p, rows);
}

// ---------- dịch vụ / sản phẩm ----------

async function lineReport(x: SpaExec, p: Period, kind: 'dich_vu' | 'san_pham') {
  const col = sql.ref(kind === 'dich_vu' ? 'l.service_id' : 'l.product_id');
  const rows = await many<Row>(
    x,
    sql`SELECT ${col} AS ref, l.name_snapshot AS name, COALESCE(SUM(l.qty), 0) AS q, COALESCE(SUM(l.amount), 0) AS v
          FROM spa_order_line l JOIN spa_order o ON o.id = l.order_id
         WHERE l.kind = ${kind} AND o.status <> 'huy' AND ${inPeriod('o.ordered_at', p)}
         GROUP BY ${col}, l.name_snapshot ORDER BY v DESC, l.name_snapshot COLLATE "C"`,
  );
  return lineAgg(rows);
}

export async function serviceReport(x: SpaExec, from?: string, to?: string): Promise<SpaServiceReport> {
  const p = period(from, to);
  return shapeServiceReport(p, await lineReport(x, p, 'dich_vu'));
}

export async function productReport(x: SpaExec, from?: string, to?: string): Promise<SpaProductReport> {
  const p = period(from, to);
  return shapeProductReport(p, await lineReport(x, p, 'san_pham'));
}

// ---------- hoa hồng ----------

export async function commissionReport(x: SpaExec, from?: string, to?: string, staffId?: string): Promise<SpaCommissionReport> {
  const p = period(from, to);
  const extra = staffId ? sql` AND k.staff_id = ${staffId}` : sql``;
  const rows = await many<Row>(
    x,
    sql`SELECT k.staff_id, k.role, COUNT(*) AS n, COALESCE(SUM(k.revenue), 0) AS rev,
               COALESCE(SUM(k.amount), 0) AS amt,
               COALESCE(SUM(CASE WHEN k.paid_at IS NOT NULL THEN k.amount ELSE 0 END), 0) AS paid,
               s.full_name AS staff_name
          FROM spa_commission k
          JOIN spa_order o ON o.id = k.order_id
          LEFT JOIN spa_staff s ON s.id = k.staff_id
         WHERE o.status <> 'huy' AND ${inPeriod('o.ordered_at', p)}${extra}
         GROUP BY k.staff_id, k.role, s.full_name ORDER BY amt DESC, k.staff_id, k.role`,
  );
  return shapeCommissionReport(p, rows);
}

// ---------- khách hàng ----------

export async function customerReport(x: SpaExec, from?: string, to?: string): Promise<SpaCustomerReport> {
  const p = period(from, to);
  const rows = await many<Row>(
    x,
    sql`SELECT o.customer_id, c.full_name AS name, c.phone,
               COUNT(*) AS orders, COALESCE(SUM(o.paid), 0) AS paid, COALESCE(SUM(o.debt), 0) AS debt,
               MAX(o.ordered_at) AS last_at
          FROM spa_order o JOIN spa_customer c ON c.id = o.customer_id
         WHERE o.status <> 'huy' AND ${inPeriod('o.ordered_at', p)}
         GROUP BY o.customer_id, c.full_name, c.phone ORDER BY paid DESC, o.customer_id LIMIT 200`,
  );
  const n = await one<Row>(
    x,
    sql`SELECT COUNT(*) AS n FROM spa_customer c WHERE c.deleted_at IS NULL AND ${inPeriod('c.created_at', p)}`,
  );
  return shapeCustomerReport(p, rows, num(n.n));
}

// ---------- nguồn khách ----------

export async function sourceReport(x: SpaExec, from?: string, to?: string): Promise<SpaSourceReport> {
  const p = period(from, to);
  const sources = await many<Row>(x, sql`SELECT id, name FROM spa_customer_source ORDER BY sort, id COLLATE "C"`);
  const created = await many<Row>(
    x,
    sql`SELECT c.source_id, COUNT(*) AS n FROM spa_customer c
         WHERE c.deleted_at IS NULL AND ${inPeriod('c.created_at', p)} GROUP BY c.source_id`,
  );
  const sales = await many<Row>(
    x,
    sql`SELECT c.source_id, COUNT(DISTINCT o.customer_id) AS buyers, COUNT(*) AS orders, COALESCE(SUM(o.paid), 0) AS paid
          FROM spa_order o JOIN spa_customer c ON c.id = o.customer_id
         WHERE o.status <> 'huy' AND ${inPeriod('o.ordered_at', p)} GROUP BY c.source_id`,
  );
  return shapeSourceReport(p, sources, created, sales);
}

// ---------- thẻ liệu trình ----------

export async function cardReport(x: SpaExec, from?: string, to?: string): Promise<SpaCardReport> {
  const p = period(from, to);
  const rows = await many<Row>(
    x,
    sql`SELECT k.id, k.code, k.value, k.paid, k.status, k.created_at, c.full_name AS customer_name,
               (SELECT COALESCE(SUM(i.total), 0) FROM spa_card_item i WHERE i.card_id = k.id) AS st,
               (SELECT COALESCE(SUM(i.used), 0) FROM spa_card_item i WHERE i.card_id = k.id) AS su
          FROM spa_card k LEFT JOIN spa_customer c ON c.id = k.customer_id
         WHERE ${inPeriod('k.created_at', p)}
         ORDER BY k.created_at DESC, k.id LIMIT 500`,
  );
  return shapeCardReport(p, rows);
}

export const financePgImpl: PgImpl<FinanceOps> = {
  listCategories,
  listCash,
  createCash,
  getCash,
  revenueReport,
  monthlySeries,
  debtReport,
  serviceReport,
  productReport,
  commissionReport,
  customerReport,
  sourceReport,
  cardReport,
};
