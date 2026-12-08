// Lenxy SMP — bản Postgres của lát cắt Bán hàng. CÙNG hợp đồng với repo.ts (SQLite): mỗi hàm cùng tên, cùng
// tham số (x: SpaExec thay cho db), trả Promise của cùng kiểu. Ghép thành store ở store.ts.
// Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 4–7.
//
// Phần kiểm và tính tiền KHÔNG viết lại ở đây: gọi đúng các hàm thuần của repo.ts (prepareCreate, preparePay,
// prepareRefund, totalsFromStored… → spaComputeTotals ở packages/shared), nên hai backend không thể lệch công thức.
//
// Đồng thời (mục 5): Postgres mặc định READ COMMITTED, nên mọi chuỗi "đọc → kiểm → ghi" chạm tiền khoá spa_order
// FOR UPDATE TRƯỚC khi đọc paid/debt/status để kiểm. Thứ tự khoá cố định: spa_order → spa_payment → (thẻ, do
// card/pg.ts khoá tiếp). Hai lần thu cùng lúc vì vậy chạy nối tiếp: lần sau thấy paid mới và bị chặn overpay.
// Đối ứng một phiếu hai lần còn có UNIQUE spa_payment_reverses_uq chặn ở DB → lỗi nghiệp vụ 409.
//
// Khác bản SQLite (cố ý):
//   - Không tableExists: mọi bảng của lát cắt khác đã có từ migration 0002 (bất biến 3, 4 luôn được kiểm).
//   - Thời điểm client gửi lên không kèm múi giờ (vd "2026-12-08T23:59:59" của màn Đơn hàng) hiểu là giờ Việt Nam;
//     chuỗi không phải ngày/giờ ISO → 400 thay vì để Postgres báo lỗi 500.
//   - SQLite không có rowid ở đây: thứ tự phụ dùng code / created_at (xem từng truy vấn).
import { randomUUID } from 'node:crypto';
import { sql, type RawBuilder } from 'kysely';
import type { PgImpl } from '../db/bind.js';
import { SPA_TZ } from '../db/codec.js';
import { nextCodePg, pgError, PG_UNIQUE_VIOLATION, type SpaExec } from '../db/pg.js';
import { auditPg, cashEntryCodePg } from '../db/shared-pg.js';
import { orderCode, paymentCode } from '../ids.js';
import { creditPrepaid, issueCardsForOrder as issueCardsFromCardSlice, spendPrepaid } from '../card/pg.js';
import type { IssueCardsResult } from './cards.js';
import type { SpaInvariantReport, SpaInvariantViolation } from './invariants.js';
import { SpaOrderError, spaComputeTotals, spaDebtAgeDays } from './money.js';
import {
  ROLE_TARGET,
  assertCancellable,
  assertCommissionItems,
  assertLineArray,
  assertPaymentInput,
  assertUpdatable,
  buildDebtBuckets,
  cashEntryFor,
  checkLineShape,
  checkPrepaidMove,
  checkRefundApproval,
  commissionAmount,
  commissionPatch,
  pageOf,
  preparePay,
  prepareCreate,
  prepareRefund,
  prepareReverse,
  prepareUpdate,
  prepaidCardIdFor,
  prepaidTxnNote,
  renderOrderHtml,
  resolveCommissionStaff,
  snapshotPlan,
  snapshotResolve,
  toNormLine,
  totalsFromStored,
  truthy,
  type CreateResult,
  type CustomerSnapshot,
  type ListQuery,
  type NormLine,
  type PaymentInput,
  type SpaActor,
} from './repo.js';
import type { OrderOps } from './store.js';

type Row = Record<string, unknown>;

const nowIso = (): string => new Date().toISOString();

// ---------------------------------------------------------------- thời điểm

const ISO_LIKE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?)?(Z|[+-]\d{2}:?\d{2})?$/i;

/**
 * Chuỗi thời điểm client gửi → tham số timestamptz. Có múi giờ (Z, +07:00…) thì giữ nguyên; không có thì hiểu là
 * giờ Việt Nam (không phụ thuộc TimeZone của phiên Postgres). Sai khuôn → `onBad()` (route trả 400).
 */
export function pgTs(v: string, onBad: () => Error): RawBuilder<string> {
  const s = v.trim();
  const m = ISO_LIKE.exec(s);
  if (!m) throw onBad();
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) throw onBad();
  if (m[5]) return sql<string>`${s}::timestamptz`;
  return sql<string>`(${s}::timestamp AT TIME ZONE ${SPA_TZ})`;
}

const tsOrder = (v: string, field: string): RawBuilder<string> =>
  pgTs(v, () => new SpaOrderError('bad_request', `${field} không phải ngày/giờ hợp lệ.`, 400, field));

// ---------------------------------------------------------------- tìm kiếm

const UPPER_ASCII = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER_ASCII = 'abcdefghijklmnopqrstuvwxyz';

/**
 * `expr LIKE pattern` theo đúng ngữ nghĩa SQLite: chỉ bỏ phân biệt hoa thường với chữ ASCII ("đh" KHÔNG khớp "ĐH").
 * Không dùng ILIKE (gập cả chữ có dấu) để hai backend trả cùng kết quả.
 */
export function likeAscii(expr: RawBuilder<unknown>, pattern: string): RawBuilder<boolean> {
  return sql<boolean>`translate(${expr}, ${UPPER_ASCII}, ${LOWER_ASCII}) LIKE translate(${pattern}, ${UPPER_ASCII}, ${LOWER_ASCII})`;
}

// ---------------------------------------------------------------- đọc

const ORDER_COLS = [
  'id', 'code', 'customer_id', 'walkin_name', 'walkin_phone', 'branch_id', 'kind',
  'subtotal', 'discount', 'service_charge', 'vat', 'total', 'paid', 'debt',
  'discount_amount', 'discount_percent', 'service_charge_percent', 'vat_percent',
  'status', 'promo_code', 'room_bed', 'note', 'consultant_staff_id', 'marketing_staff_id',
  'created_by', 'ordered_at', 'created_at', 'updated_at', 'cancelled_at', 'cancel_reason',
] as const;

const LINE_COLS = [
  'id', 'order_id', 'kind', 'service_id', 'product_id', 'package_id', 'card_item_id', 'prepaid_value_id',
  'name_snapshot', 'unit_price', 'qty', 'discount', 'amount', 'staff_id', 'note', 'sort',
] as const;

const PAYMENT_COLS = [
  'id', 'code', 'order_id', 'card_id', 'method', 'amount', 'paid_at', 'created_by', 'note', 'reverses_payment_id',
  'prepaid_card_id', 'created_at',
] as const;

/** Đọc đơn; `lock` = khoá FOR UPDATE đến hết transaction (mọi lệnh ghi tiền phải khoá trước khi kiểm). */
async function orderRow(x: SpaExec, id: string, lock = false): Promise<Row> {
  let q = x.selectFrom('spa_order').select([...ORDER_COLS]).where('id', '=', id);
  if (lock) q = q.forUpdate();
  const row = (await q.executeTakeFirst()) as Row | undefined;
  if (!row) throw new SpaOrderError('not_found', 'Không tìm thấy đơn hàng.', 404);
  return row;
}

async function linesOf(x: SpaExec, orderId: string): Promise<Row[]> {
  return (await x
    .selectFrom('spa_order_line')
    .select([...LINE_COLS])
    .where('order_id', '=', orderId)
    .orderBy('sort')
    .orderBy('id')
    .execute()) as Row[];
}

async function paymentsOf(x: SpaExec, orderId: string): Promise<Row[]> {
  // SQLite xếp theo (paid_at, rowid); ở đây mã phiếu tăng dần đóng vai rowid.
  return (await x
    .selectFrom('spa_payment')
    .select([...PAYMENT_COLS])
    .where('order_id', '=', orderId)
    .orderBy('paid_at')
    .orderBy('code')
    .execute()) as Row[];
}

async function staffNames(x: SpaExec, ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const list = [...new Set(ids.filter((v): v is string => !!v))];
  if (!list.length) return out;
  const rows = await x.selectFrom('spa_staff').select(['id', 'full_name']).where('id', 'in', list).execute();
  for (const r of rows) out.set(r.id, r.full_name);
  return out;
}

async function customerBrief(x: SpaExec, id: string | null): Promise<{ name: string | null; phone: string | null }> {
  if (!id) return { name: null, phone: null };
  const r = await x.selectFrom('spa_customer').select(['full_name', 'phone']).where('id', '=', id).executeTakeFirst();
  return { name: r?.full_name ?? null, phone: r?.phone ?? null };
}

async function shapeOrder(x: SpaExec, row: Row, opts: { lines?: boolean; payments?: boolean } = {}): Promise<Row> {
  const id = String(row.id);
  const cust = await customerBrief(x, (row.customer_id as string | null) ?? null);
  const names = await staffNames(x, [row.created_by as string]);
  const debt = Number(row.debt ?? 0);
  return {
    ...row,
    customer_name: cust.name ?? (row.walkin_name as string | null) ?? null,
    customer_phone: cust.phone ?? (row.walkin_phone as string | null) ?? null,
    created_by_name: names.get(String(row.created_by)) ?? null,
    debt_age_days: debt > 0 ? spaDebtAgeDays(String(row.ordered_at)) : null,
    lines: opts.lines === false ? [] : await linesOf(x, id),
    payments: opts.payments === false ? [] : await paymentsOf(x, id),
  };
}

export async function getOrder(x: SpaExec, id: string): Promise<Row> {
  return shapeOrder(x, await orderRow(x, id));
}

export async function listOrders(x: SpaExec, q: ListQuery): Promise<Row> {
  const conds: RawBuilder<unknown>[] = [];
  if (q.status) conds.push(sql`status = ${q.status}`);
  if (q.from) conds.push(sql`ordered_at >= ${tsOrder(String(q.from), 'from')}`);
  if (q.to) conds.push(sql`ordered_at <= ${tsOrder(String(q.to), 'to')}`);
  if (q.customer_id) conds.push(sql`customer_id = ${q.customer_id}`);
  if (truthy(q.has_debt)) conds.push(sql`debt > 0 AND status <> 'huy'`);
  if (q.q) {
    const like = `%${q.q}%`;
    conds.push(sql`(${likeAscii(sql`code`, like)} OR ${likeAscii(sql`COALESCE(walkin_name, '')`, like)} OR ${likeAscii(sql`COALESCE(walkin_phone, '')`, like)})`);
  }
  const where = conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``;
  const debtWhere = sql`WHERE ${sql.join([...conds, sql`debt > 0 AND status <> 'huy'`], sql` AND `)}`;

  const { page, size } = pageOf(q);
  const order =
    q.sort === 'debt'
      ? sql`CASE WHEN debt > 0 AND status <> 'huy' THEN 0 ELSE 1 END, ordered_at ASC, created_at ASC, id`
      : sql`ordered_at DESC, created_at DESC, id DESC`;
  const cols = sql.join(ORDER_COLS.map((c) => sql.ref(c)));

  const total = Number((await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_order ${where}`.execute(x)).rows[0]?.n ?? 0);
  const rows = (await sql<Row>`SELECT ${cols} FROM spa_order ${where} ORDER BY ${order} LIMIT ${size} OFFSET ${(page - 1) * size}`.execute(x))
    .rows;
  const debtRows = (await sql<{ ordered_at: string; debt: number }>`SELECT ordered_at, debt FROM spa_order ${debtWhere}`.execute(x)).rows;

  const items: Row[] = [];
  for (const r of rows) items.push(await shapeOrder(x, r, { payments: false }));
  return { items, total, page, size, debt_buckets: buildDebtBuckets(debtRows) };
}

export async function customerSnapshot(x: SpaExec, customerId: string): Promise<CustomerSnapshot> {
  const r = (
    await sql<{ orders: number; debt: number; last_at: string | null; spend: number }>`
      SELECT COUNT(*) AS orders, COALESCE(SUM(debt), 0) AS debt, MAX(ordered_at) AS last_at, COALESCE(SUM(total), 0) AS spend
        FROM spa_order WHERE customer_id = ${customerId} AND status <> 'huy'`.execute(x)
  ).rows[0];
  return {
    customer_id: customerId,
    orders: Number(r?.orders ?? 0),
    debt: Number(r?.debt ?? 0),
    last_at: r?.last_at ?? null,
    spend: Number(r?.spend ?? 0),
  };
}

export async function activeStaffId(x: SpaExec, id: string): Promise<string | null> {
  const r = await x.selectFrom('spa_staff').select('id').where('id', '=', id).where('status', '=', 'active').executeTakeFirst();
  return r?.id ?? null;
}

// ---------------------------------------------------------------- chuẩn hoá dòng hàng

async function snapshot(x: SpaExec, raw: Row, index: number): Promise<{ name: string; price: number }> {
  const plan = snapshotPlan(raw, index);
  const { kind, given, table, refId } = plan;
  if (kind === 'tru_buoi') {
    let name = given;
    if (!name && raw.card_item_id) {
      const r = await x
        .selectFrom('spa_card_item as i')
        .innerJoin('spa_service as s', 's.id', 'i.service_id')
        .select('s.name')
        .where('i.id', '=', String(raw.card_item_id))
        .executeTakeFirst();
      name = r?.name ?? null;
    }
    return { name: name ?? 'Trừ buổi', price: 0 };
  }
  if (!refId) return snapshotResolve(plan, index, undefined);
  let found: { name: string; price?: number; sale_price?: number } | undefined;
  if (table === 'spa_package' || table === 'spa_prepaid_value') {
    const r = await x.selectFrom(table).select(['name', 'sale_price']).where('id', '=', refId).executeTakeFirst();
    found = r ? { name: r.name, sale_price: r.sale_price, price: r.sale_price } : undefined;
  } else {
    found = await x.selectFrom(table).select(['name', 'price', 'sale_price']).where('id', '=', refId).executeTakeFirst();
  }
  return snapshotResolve(plan, index, found ?? null);
}

async function normalizeLines(x: SpaExec, rawLines: unknown): Promise<NormLine[]> {
  const out: NormLine[] = [];
  const list = assertLineArray(rawLines);
  for (let i = 0; i < list.length; i++) {
    const raw = list[i]!;
    const kind = checkLineShape(raw, i);
    out.push(toNormLine(raw, i, kind, await snapshot(x, raw, i)));
  }
  return out;
}

async function insertLines(x: SpaExec, orderId: string, lines: NormLine[], lineAmounts: number[]): Promise<void> {
  if (!lines.length) return;
  await x
    .insertInto('spa_order_line')
    .values(
      lines.map((l, i) => ({
        id: randomUUID(),
        order_id: orderId,
        kind: l.kind,
        service_id: l.service_id,
        product_id: l.product_id,
        package_id: l.package_id,
        card_item_id: l.card_item_id,
        prepaid_value_id: l.prepaid_value_id,
        name_snapshot: l.name_snapshot,
        unit_price: l.unit_price,
        qty: l.qty,
        discount: l.discount,
        amount: lineAmounts[i] ?? 0,
        staff_id: l.staff_id,
        note: l.note,
        sort: i,
      })),
    )
    .execute();
}

// ---------------------------------------------------------------- tính lại & ghi lại

export async function recalcOrder(x: SpaExec, orderId: string): Promise<Row> {
  const o = await orderRow(x, orderId, true);
  const lines = await linesOf(x, orderId);
  const paidRow = await x
    .selectFrom('spa_payment')
    .select((eb) => eb.fn.coalesce(eb.fn.sum<number>('amount'), sql<number>`0`).as('s'))
    .where('order_id', '=', orderId)
    .executeTakeFirst();
  const totals = totalsFromStored(o, lines, Number(paidRow?.s ?? 0));

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (Number(l.amount) !== totals.lineAmounts[i])
      await x.updateTable('spa_order_line').set({ amount: totals.lineAmounts[i] ?? 0 }).where('id', '=', String(l.id)).execute();
  }

  // Đơn đã huỷ giữ nguyên status 'huy'; đơn nháp giữ nguyên 'nhap'.
  const keep = o.status === 'huy' || o.status === 'nhap';
  await x
    .updateTable('spa_order')
    .set({
      subtotal: totals.subtotal,
      discount: totals.discount,
      service_charge: totals.service_charge,
      vat: totals.vat,
      total: totals.total,
      paid: totals.paid,
      debt: totals.debt,
      kind: totals.kind,
      status: keep ? String(o.status) : totals.status,
      updated_at: sql<string>`now()`,
    })
    .where('id', '=', orderId)
    .execute();
  return orderRow(x, orderId);
}

// ---------------------------------------------------------------- hoa hồng

export async function generateCommissions(x: SpaExec, orderId: string): Promise<number> {
  const o = await orderRow(x, orderId, true);
  if (o.status !== 'da_thanh_toan' && o.status !== 'ghi_no') return 0;

  await x.deleteFrom('spa_commission').where('order_id', '=', orderId).where('paid_at', 'is', null).execute();
  const paidLines = new Set(
    (await x.selectFrom('spa_commission').select('line_id').where('order_id', '=', orderId).where('paid_at', 'is not', null).execute()).map(
      (r) => `${r.line_id}`,
    ),
  );

  let made = 0;
  for (const l of await linesOf(x, orderId)) {
    const target = ROLE_TARGET[String(l.kind)];
    if (!target) continue; // trừ buổi và thẻ trả trước không sinh hoa hồng ở đây
    const refId = (l.service_id ?? l.product_id ?? l.package_id) as string | null;
    if (!refId) continue;
    const rules = await x
      .selectFrom('spa_commission_rule')
      .select(['role', 'basis', 'amount', 'rate'])
      .where('target', '=', target)
      .where('target_id', '=', refId)
      .orderBy('role')
      .execute();
    for (const r of rules) {
      if (paidLines.has(`${l.id}`)) continue;
      const staffId = resolveCommissionStaff(o, l, r.role);
      if (!staffId) continue;
      const { revenue, amount } = commissionAmount(r, l);
      await x
        .insertInto('spa_commission')
        .values({ id: randomUUID(), order_id: orderId, line_id: String(l.id), staff_id: staffId, role: r.role, basis: r.basis, rate: r.rate, revenue, amount })
        .execute();
      made += 1;
    }
  }
  return made;
}

export async function listCommissions(x: SpaExec, orderId: string): Promise<Row[]> {
  await orderRow(x, orderId);
  const rows = (await x
    .selectFrom('spa_commission as c')
    .leftJoin('spa_order_line as l', 'l.id', 'c.line_id')
    .select([
      'c.id', 'c.order_id', 'c.line_id', 'c.staff_id', 'c.role', 'c.basis', 'c.rate', 'c.revenue', 'c.amount', 'c.paid_at', 'c.note',
      'l.name_snapshot as line_name',
    ])
    .where('c.order_id', '=', orderId)
    // SQLite xếp theo rowid (thứ tự sinh: theo dòng rồi theo quy tắc); ở đây dựng lại đúng thứ tự đó.
    .orderBy(sql`l.sort NULLS LAST`)
    .orderBy('c.created_at')
    .orderBy('c.role')
    .orderBy('c.id')
    .execute()) as Row[];
  const names = await staffNames(x, rows.map((r) => r.staff_id as string));
  return rows.map((r) => ({ ...r, staff_name: names.get(String(r.staff_id)) ?? null }));
}

export async function updateCommissions(x: SpaExec, orderId: string, items: Row[], actor: SpaActor, canEditPaid: boolean): Promise<Row[]> {
  assertCommissionItems(items);
  // Khoá đơn trước (cùng thứ tự khoá với các lệnh tiền khác) rồi mới khoá từng dòng hoa hồng.
  await orderRow(x, orderId, true);
  for (const it of items) {
    const id = String(it.id ?? '');
    const cur = (await x
      .selectFrom('spa_commission')
      .selectAll()
      .where('id', '=', id)
      .where('order_id', '=', orderId)
      .forUpdate()
      .executeTakeFirst()) as Row | undefined;
    const { amount, rate, staffId, note } = commissionPatch(it, cur, id, canEditPaid);
    await x.updateTable('spa_commission').set({ amount, rate, staff_id: staffId, note }).where('id', '=', id).execute();
    await auditPg(x, {
      entity: 'spa_commission',
      entityId: id,
      action: 'update',
      before: cur,
      after: { ...cur, amount, rate, staff_id: staffId, note },
      actorId: actor.staffId,
      ip: actor.ip,
    });
  }
  return listCommissions(x, orderId);
}

// ---------------------------------------------------------------- phiếu thu + quỹ

async function writeCashEntry(x: SpaExec, payment: Row, actor: SpaActor): Promise<void> {
  // Trả/hoàn bằng ví trả trước không phải tiền vào/ra quỹ: tiền đã vào quỹ lúc khách mua thẻ (phiếu thu của đơn bán thẻ).
  // Ghi thêm phiếu quỹ ở đây sẽ đếm tiền hai lần. Sổ ví (spa_prepaid_txn) mới là nơi ghi biến động này.
  if (String(payment.method) === 'tk_tra_truoc') return;
  const cat = await x.selectFrom('spa_cash_category').select('id').where('name', '=', 'Bán hàng').limit(1).executeTakeFirst();
  const { kind, amount, reason } = cashEntryFor(payment);
  await x
    .insertInto('spa_cash_entry')
    .values({
      id: randomUUID(),
      // Bộ đếm duy nhất của phiếu quỹ (PT-/PC-), dùng chung với phiếu lập tay ở finance.
      code: await cashEntryCodePg(x, kind),
      kind,
      category_id: cat?.id ?? null,
      amount,
      method: String(payment.method),
      payment_id: String(payment.id),
      reason,
      created_by: actor.staffId,
      entry_at: String(payment.paid_at),
    })
    .execute();
}

/**
 * Phiếu thu 'tk_tra_truoc' chạm ví (mục 6.2, quy tắc ở repo.ts checkPrepaidMove). Khoá spa_prepaid_card FOR UPDATE
 * SAU spa_order (người gọi đã khoá) và spa_payment gốc (đối ứng) — đúng thứ tự khoá của module.
 */
async function insertPayment(x: SpaExec, orderId: string, input: PaymentInput, actor: SpaActor): Promise<Row> {
  assertPaymentInput(input);
  const cardId = prepaidCardIdFor(input);
  let delta = 0;
  if (cardId) {
    const card = (await x
      .selectFrom('spa_prepaid_card')
      .select(['id', 'customer_id', 'status', 'balance', 'expires_at'])
      .where('id', '=', cardId)
      .forUpdate()
      .executeTakeFirst()) as Row | undefined;
    const order = await x.selectFrom('spa_order').select('customer_id').where('id', '=', orderId).executeTakeFirst();
    let via = 0;
    if (input.amount < 0 && !input.reverses) {
      const r = await x
        .selectFrom('spa_payment')
        .select(sql<number>`COALESCE(SUM(amount), 0)::bigint`.as('s'))
        .where('order_id', '=', orderId)
        .where('prepaid_card_id', '=', cardId)
        .executeTakeFirst();
      via = Number(r?.s ?? 0);
    }
    delta = checkPrepaidMove(input, card, order?.customer_id ?? null, via);
  }
  const id = randomUUID();
  const code = await nextCodePg(x, 'payment', paymentCode);
  let row: Row;
  try {
    row = (await x
      .insertInto('spa_payment')
      .values({
        id,
        code,
        order_id: orderId,
        method: input.method,
        amount: input.amount,
        paid_at: input.paid_at ? tsOrder(input.paid_at, 'paid_at') : nowIso(),
        created_by: actor.staffId,
        note: input.note ?? null,
        reverses_payment_id: input.reverses ?? null,
        prepaid_card_id: cardId,
      })
      .returningAll()
      .executeTakeFirstOrThrow()) as Row;
  } catch (err) {
    // Lưới cuối: hai request đối ứng cùng một phiếu lọt qua kiểm (không thể khi đã khoá đơn, nhưng DB vẫn chặn).
    const pe = pgError(err);
    if (pe?.code === PG_UNIQUE_VIOLATION && (pe.constraint === 'spa_payment_reverses_uq' || (!pe.constraint && input.reverses)))
      throw new SpaOrderError('conflict', 'Phiếu thu này đã có phiếu đối ứng.', 409);
    throw err;
  }
  // Ví đi cùng phiếu trong CÙNG transaction: lỗi ở đây cuộn lại cả phiếu thu.
  if (cardId && delta < 0) await spendPrepaid(x, cardId, -delta, orderId, actor.staffId, prepaidTxnNote(code, delta));
  if (cardId && delta > 0) await creditPrepaid(x, cardId, delta, orderId, actor.staffId, prepaidTxnNote(code, delta));
  await writeCashEntry(x, row, actor);
  await auditPg(x, { entity: 'spa_payment', entityId: id, action: 'create', after: row, actorId: actor.staffId, ip: actor.ip });
  return row;
}

// ---------------------------------------------------------------- thẻ liệu trình

/** Cầu nối sang lát cắt thẻ (order/cards.ts bản pg). Bảng thẻ luôn có trên Postgres nên không có nhánh 'skipped'. */
async function issueCards(x: SpaExec, orderId: string, actorId: string): Promise<IssueCardsResult> {
  const cards = await issueCardsFromCardSlice(x, orderId, actorId);
  return { outcome: cards.length ? 'issued' : 'none', cardIds: cards.map((c) => c.id) };
}

// ---------------------------------------------------------------- tạo đơn

export async function createOrder(x: SpaExec, body: Row, actor: SpaActor): Promise<CreateResult> {
  const lines = await normalizeLines(x, body.lines);
  const { discountAmount, discountPercent, servicePercent, vatPercent, payments, totals, walkin, customerId, orderId, orderedAt } =
    prepareCreate(body, lines);

  const code = await nextCodePg(x, 'order', orderCode);
  await x
    .insertInto('spa_order')
    .values({
      id: orderId,
      code,
      customer_id: customerId,
      walkin_name: walkin?.name ? String(walkin.name) : null,
      walkin_phone: walkin?.phone ? String(walkin.phone) : null,
      branch_id: (body.branch_id as string) ?? null,
      kind: totals.kind,
      subtotal: 0,
      discount: 0,
      service_charge: 0,
      vat: 0,
      total: 0,
      paid: 0,
      debt: 0,
      discount_amount: discountAmount,
      discount_percent: discountPercent,
      service_charge_percent: servicePercent,
      vat_percent: vatPercent,
      status: 'nhap',
      promo_code: (body.promo_code as string) ?? null,
      room_bed: (body.room_bed as string) ?? null,
      note: (body.note as string) ?? null,
      consultant_staff_id: (body.consultant_staff_id as string) ?? null,
      marketing_staff_id: (body.marketing_staff_id as string) ?? null,
      created_by: actor.staffId,
      ordered_at: body.ordered_at ? tsOrder(orderedAt, 'ordered_at') : orderedAt,
    })
    .execute();
  await insertLines(x, orderId, lines, totals.lineAmounts);

  // Đơn vừa lưu rời trạng thái nhap; tiền quyết định status tiếp theo.
  await x.updateTable('spa_order').set({ status: 'cho_thanh_toan' }).where('id', '=', orderId).execute();
  for (const p of payments) await insertPayment(x, orderId, p, actor);

  const saved = await recalcOrder(x, orderId);
  await auditPg(x, { entity: 'spa_order', entityId: orderId, action: 'create', after: saved, actorId: actor.staffId, ip: actor.ip });

  const cards = await issueCards(x, orderId, actor.staffId);
  const commissions = await generateCommissions(x, orderId);
  return { order: await getOrder(x, orderId), cards, commissions };
}

// ---------------------------------------------------------------- sửa đơn

export async function updateOrder(x: SpaExec, orderId: string, body: Row, actor: SpaActor): Promise<Row> {
  const before = await orderRow(x, orderId, true);
  const beforeLines = await linesOf(x, orderId);
  assertUpdatable(before, body);

  const lines = body.lines === undefined ? null : await normalizeLines(x, body.lines);
  const { discountAmount, discountPercent, servicePercent, vatPercent, totals } = prepareUpdate(before, body, lines, beforeLines);

  const set: Record<string, unknown> = {};
  if (body.customer_id !== undefined) set.customer_id = (body.customer_id as string) ?? null;
  if (body.walkin !== undefined) {
    const w = body.walkin as Row | null;
    set.walkin_name = w?.name ? String(w.name) : null;
    set.walkin_phone = w?.phone ? String(w.phone) : null;
  }
  if (body.branch_id !== undefined) set.branch_id = (body.branch_id as string) ?? null;
  if (body.ordered_at !== undefined) set.ordered_at = tsOrder(String(body.ordered_at), 'ordered_at');
  if (body.promo_code !== undefined) set.promo_code = (body.promo_code as string) ?? null;
  if (body.room_bed !== undefined) set.room_bed = (body.room_bed as string) ?? null;
  if (body.note !== undefined) set.note = (body.note as string) ?? null;
  if (body.consultant_staff_id !== undefined) set.consultant_staff_id = (body.consultant_staff_id as string) ?? null;
  if (body.marketing_staff_id !== undefined) set.marketing_staff_id = (body.marketing_staff_id as string) ?? null;
  set.discount_amount = discountAmount;
  set.discount_percent = discountPercent;
  set.service_charge_percent = servicePercent;
  set.vat_percent = vatPercent;
  await x.updateTable('spa_order').set(set as never).where('id', '=', orderId).execute();

  if (lines) {
    // Thay toàn bộ dòng của một đơn chưa thu tiền. Bản cũ được giữ nguyên trong audit log.
    await x.deleteFrom('spa_commission').where('order_id', '=', orderId).where('paid_at', 'is', null).execute();
    await x.deleteFrom('spa_order_line').where('order_id', '=', orderId).execute();
    await insertLines(x, orderId, lines, totals.lineAmounts);
  }

  const after = await recalcOrder(x, orderId);
  await auditPg(x, {
    entity: 'spa_order',
    entityId: orderId,
    action: 'update',
    before: { ...before, lines: beforeLines },
    after,
    actorId: actor.staffId,
    ip: actor.ip,
  });
  await issueCards(x, orderId, actor.staffId);
  await generateCommissions(x, orderId);
  return getOrder(x, orderId);
}

// ---------------------------------------------------------------- thu tiền, đối ứng, hoàn, huỷ

export async function addPayment(x: SpaExec, orderId: string, body: Row, actor: SpaActor): Promise<Row> {
  // Khoá đơn TRƯỚC khi đọc paid/total: lần thu đồng thời thứ hai chờ ở đây và thấy paid mới.
  const before = await orderRow(x, orderId, true);
  const input = preparePay(before, body);
  await insertPayment(x, orderId, input, actor);
  const after = await recalcOrder(x, orderId);
  await auditPg(x, { entity: 'spa_order', entityId: orderId, action: 'pay', before, after, actorId: actor.staffId, ip: actor.ip });
  // Lần đầu đơn sang da_thanh_toan hoặc ghi_no thì sinh hoa hồng.
  await issueCards(x, orderId, actor.staffId);
  await generateCommissions(x, orderId);
  return getOrder(x, orderId);
}

export async function reversePayment(x: SpaExec, orderId: string, paymentId: string, reason: string, actor: SpaActor): Promise<Row> {
  const before = await orderRow(x, orderId, true);
  const p = (await x
    .selectFrom('spa_payment')
    .selectAll()
    .where('id', '=', paymentId)
    .where('order_id', '=', orderId)
    .forUpdate()
    .executeTakeFirst()) as Row | undefined;
  let already = false;
  if (p && reason?.trim()) {
    already = !!(await x.selectFrom('spa_payment').select('id').where('reverses_payment_id', '=', paymentId).executeTakeFirst());
  }
  const input = prepareReverse(p, reason, already, paymentId);
  await insertPayment(x, orderId, input, actor);
  const after = await recalcOrder(x, orderId);
  await auditPg(x, {
    entity: 'spa_order',
    entityId: orderId,
    action: 'payment_reverse',
    before: { order: before, payment: p },
    after,
    actorId: actor.staffId,
    ip: actor.ip,
  });
  return getOrder(x, orderId);
}

export async function refundOrder(x: SpaExec, orderId: string, body: Row, actor: SpaActor, canApprove = false): Promise<Row> {
  // Khoá đơn trước khi so số hoàn với paid: hai lần hoàn đồng thời không vượt được số đã thu.
  const before = await orderRow(x, orderId, true);
  const { input, reason } = prepareRefund(before, body);
  // Vượt ngưỡng (SPA_REFUND_APPROVAL_THRESHOLD) cần quyền order.refund.approve — mục 6.3.
  const approval = checkRefundApproval(-input.amount, canApprove, actor);
  await insertPayment(x, orderId, input, actor);
  const after = await recalcOrder(x, orderId);
  await auditPg(x, {
    entity: 'spa_order',
    entityId: orderId,
    action: 'refund',
    before,
    after: { ...after, reason, approval },
    actorId: actor.staffId,
    ip: actor.ip,
  });
  return getOrder(x, orderId);
}

export async function cancelOrder(x: SpaExec, orderId: string, reason: string, actor: SpaActor): Promise<Row> {
  const before = await orderRow(x, orderId, true);
  assertCancellable(before, reason);
  await x
    .updateTable('spa_order')
    .set({ status: 'huy', cancelled_at: sql<string>`now()`, cancelled_by: actor.staffId, cancel_reason: reason.trim(), updated_at: sql<string>`now()` })
    .where('id', '=', orderId)
    .execute();
  // Hoa hồng chưa chi của đơn huỷ thì bỏ; hoa hồng đã chi giữ nguyên để đối soát.
  await x.deleteFrom('spa_commission').where('order_id', '=', orderId).where('paid_at', 'is', null).execute();
  const after = await orderRow(x, orderId);
  await auditPg(x, { entity: 'spa_order', entityId: orderId, action: 'cancel', before, after, actorId: actor.staffId, ip: actor.ip });
  return getOrder(x, orderId);
}

// ---------------------------------------------------------------- nhật ký & in

export async function orderAudit(x: SpaExec, orderId: string): Promise<Row[]> {
  const payIds = (await x.selectFrom('spa_payment').select('id').where('order_id', '=', orderId).execute()).map((r) => r.id);
  return (await x
    .selectFrom('spa_audit_log')
    .select(['id', 'entity', 'entity_id', 'action', 'actor_id', 'created_at'])
    .where('entity_id', 'in', [orderId, ...payIds])
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .limit(200)
    .execute()) as Row[];
}

export async function printOrder(x: SpaExec, orderId: string): Promise<string> {
  return renderOrderHtml(await getOrder(x, orderId));
}

// ---------------------------------------------------------------- 5 bất biến (invariants.ts bản pg)

export async function spaCheckInvariants(x: SpaExec): Promise<SpaInvariantReport> {
  const violations: SpaInvariantViolation[] = [];

  // (1) total bằng công thức tính lại từ các dòng; (2) paid = Σ phiếu thu, debt = max(total − paid, 0).
  const orders = (await x
    .selectFrom('spa_order')
    .select([
      'id', 'code', 'subtotal', 'discount', 'service_charge', 'vat', 'total', 'paid', 'debt',
      'discount_amount', 'discount_percent', 'service_charge_percent', 'vat_percent', 'status',
    ])
    .orderBy('created_at')
    .orderBy('id')
    .execute()) as Row[];
  for (const o of orders) {
    const id = String(o.id);
    const lines = await x
      .selectFrom('spa_order_line')
      .select(['kind', 'unit_price', 'qty', 'discount', 'amount'])
      .where('order_id', '=', id)
      .orderBy('sort')
      .orderBy('id')
      .execute();
    const paidRow = await x
      .selectFrom('spa_payment')
      .select((eb) => eb.fn.coalesce(eb.fn.sum<number>('amount'), sql<number>`0`).as('s'))
      .where('order_id', '=', id)
      .executeTakeFirst();
    const paid = Number(paidRow?.s ?? 0);
    const t = spaComputeTotals({
      lines: lines.map((l) => ({ kind: l.kind as never, unit_price: l.unit_price, qty: l.qty, discount: l.discount })),
      discount_amount: Number(o.discount_amount ?? 0),
      discount_percent: Number(o.discount_percent ?? 0),
      service_charge_percent: Number(o.service_charge_percent ?? 0),
      vat_percent: Number(o.vat_percent ?? 0),
      payments: [{ amount: paid }],
    });
    lines.forEach((l, i) => {
      if (l.amount !== t.lineAmounts[i])
        violations.push({ rule: 1, entity: 'spa_order_line', entityId: id, message: `Dòng ${i + 1}: amount ${l.amount} ≠ ${t.lineAmounts[i]}` });
    });
    for (const k of ['subtotal', 'discount', 'service_charge', 'vat', 'total'] as const) {
      if (Number(o[k]) !== t[k]) violations.push({ rule: 1, entity: 'spa_order', entityId: id, message: `${k} ${o[k]} ≠ ${t[k]}` });
    }
    if (Number(o.paid) !== paid)
      violations.push({ rule: 2, entity: 'spa_order', entityId: id, message: `paid ${o.paid} ≠ Σ phiếu thu ${paid}` });
    if (Number(o.debt) !== Math.max(Number(o.total) - paid, 0))
      violations.push({ rule: 2, entity: 'spa_order', entityId: id, message: `debt ${o.debt} ≠ max(total − paid, 0)` });
  }

  // (3) spa_card_item.used = số spa_card_usage chưa voided_at.
  const items = (
    await sql<{ id: string; used: number; live: number }>`
      SELECT i.id, i.used,
             (SELECT COUNT(*) FROM spa_card_usage u WHERE u.card_item_id = i.id AND u.voided_at IS NULL) AS live
        FROM spa_card_item i ORDER BY i.id`.execute(x)
  ).rows;
  for (const r of items)
    if (Number(r.used) !== Number(r.live))
      violations.push({ rule: 3, entity: 'spa_card_item', entityId: r.id, message: `used ${r.used} ≠ số buổi còn hiệu lực ${r.live}` });

  // (4) spa_stock.qty = opening_qty + Σ spa_stock_move.qty.
  const stock = (
    await sql<{ wh: string; prod: string; qty: number; opening: number; moved: number }>`
      SELECT s.warehouse_id AS wh, s.product_id AS prod, s.qty, COALESCE(s.opening_qty, 0) AS opening,
             (SELECT COALESCE(SUM(m.qty), 0) FROM spa_stock_move m
               WHERE m.product_id = s.product_id AND m.warehouse_id = s.warehouse_id) AS moved
        FROM spa_stock s ORDER BY s.warehouse_id, s.product_id`.execute(x)
  ).rows;
  for (const r of stock)
    if (Math.abs(Number(r.qty) - (Number(r.opening) + Number(r.moved))) > 1e-9)
      violations.push({
        rule: 4,
        entity: 'spa_stock',
        entityId: `${r.wh}/${r.prod}`,
        message: `qty ${r.qty} ≠ tồn đầu ${r.opening} + biến động ${r.moved}`,
      });

  // (5) Không xoá cứng bản ghi tiền hay buổi; chỉ huỷ có dấu vết.
  // FK trên Postgres đã chặn phiếu đối ứng mồ côi và dòng đơn mồ côi; vẫn kiểm để báo cáo giống bản SQLite.
  const dangling = (
    await sql<{ id: string }>`
      SELECT p.id FROM spa_payment p
       WHERE p.reverses_payment_id IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM spa_payment q WHERE q.id = p.reverses_payment_id)`.execute(x)
  ).rows;
  for (const d of dangling)
    violations.push({ rule: 5, entity: 'spa_payment', entityId: d.id, message: 'Phiếu đối ứng trỏ tới một phiếu thu đã biến mất.' });

  const noTrace = await x
    .selectFrom('spa_order')
    .select('id')
    .where('status', '=', 'huy')
    .where((eb) => eb.or([eb('cancelled_at', 'is', null), eb('cancel_reason', 'is', null)]))
    .execute();
  for (const o of noTrace)
    violations.push({ rule: 5, entity: 'spa_order', entityId: o.id, message: 'Đơn bị huỷ nhưng thiếu dấu vết (cancelled_at / cancel_reason).' });

  const orphan = (
    await sql<{ id: string }>`
      SELECT l.id FROM spa_order_line l WHERE NOT EXISTS (SELECT 1 FROM spa_order o WHERE o.id = l.order_id)`.execute(x)
  ).rows;
  for (const l of orphan)
    violations.push({ rule: 5, entity: 'spa_order_line', entityId: l.id, message: 'Dòng đơn mồ côi: đơn đã bị xoá cứng.' });

  const badVoid = await x
    .selectFrom('spa_card_usage')
    .select('id')
    .where('voided_at', 'is not', null)
    .where((eb) => eb.or([eb('voided_by', 'is', null), eb('void_reason', 'is', null)]))
    .execute();
  for (const u of badVoid)
    violations.push({ rule: 5, entity: 'spa_card_usage', entityId: u.id, message: 'Buổi bị huỷ nhưng thiếu người huỷ hoặc lý do.' });

  return { violations, skipped: [] };
}

export const orderPgImpl: PgImpl<OrderOps> = {
  getOrder,
  listOrders,
  customerSnapshot,
  activeStaffId,
  printOrder,
  orderAudit,
  listCommissions,
  createOrder,
  updateOrder,
  addPayment,
  reversePayment,
  refundOrder,
  cancelOrder,
  updateCommissions,
  recalcOrder,
  generateCommissions,
  spaCheckInvariants,
};
