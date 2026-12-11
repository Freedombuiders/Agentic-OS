// Lenxy SMP — truy vấn và ghi dữ liệu cho lát cắt bán hàng.
//
// Ba nguyên tắc chi phối cả file:
//  1. Server tự tính lại mọi con số tiền (money.ts → spaComputeTotals). Con số client gửi lên
//     chỉ để đối chiếu; lệch thì 422 amount_mismatch.
//  2. Trạng thái đơn suy ra từ tiền, không có đường nào đặt status bằng tay.
//  3. Không xoá cứng bản ghi tiền. Phiếu thu sai thì lập phiếu đối ứng; đơn sai thì huỷ có dấu vết.
import { randomUUID } from 'node:crypto';
import type { SpaDebtBucket, SpaOrderLineKind } from '@aios/shared';
import { spaDebtBucket } from '@aios/shared';
import type { IssueCardsResult } from './cards.js';
import { isExpired } from '../card/repo.js';
import {
  SpaOrderError,
  assertMoneySane,
  assertNoMismatch,
  spaComputeTotals,
  spaDebtAgeDays,
  spaRefundApprovalThreshold,
  spaRound,
  toMoney,
  toPercent,
  toQty,
} from './money.js';
type Row = Record<string, unknown>;

/** Người đang thao tác. staffId luôn là id trong spa_staff (routes.ts giải ra trước khi gọi repo). */
export interface SpaActor {
  staffId: string;
  ip?: string;
}

export const nowIso = (): string => new Date().toISOString();
// ---------------------------------------------------------------- đọc

/**
 * GET /orders/customer-snapshot — ảnh chụp nhanh một khách cho màn POS: công nợ hiện có và lần gặp gần nhất.
 * Thẻ còn buổi do lát cắt thẻ phục vụ ở /api/spa/cards; chỗ này chỉ trả phần tiền mà lát cắt bán hàng tự biết.
 */
export interface CustomerSnapshot {
  customer_id: string;
  orders: number;
  debt: number;
  last_at: string | null;
  spend: number;
}

/** Dải công nợ theo tuổi nợ (dùng chung cho hai backend). */
export function buildDebtBuckets(debtRows: { ordered_at: string; debt: number }[]): SpaDebtBucket[] {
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
  return [...buckets.values()];
}

/** Trang và cỡ trang của GET /orders (dùng chung cho hai backend). */
export function pageOf(q: ListQuery): { page: number; size: number } {
  const page = Math.max(1, Number(q.page ?? 1) || 1);
  const size = Math.min(200, Math.max(1, Number(q.size ?? 20) || 20));
  return { page, size };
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

export const truthy = (v: unknown): boolean => v === true || v === 1 || v === '1' || v === 'true';
// ---------------------------------------------------------------- chuẩn hoá dòng hàng

export interface NormLine {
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
/** Phần không cần DB của snapshot(): tên/giá client gửi kèm và bảng danh mục cần tra. Dùng chung cho hai backend. */
export function snapshotPlan(raw: Row, index: number): {
  kind: string;
  given: string | null;
  givenPrice: number | null;
  table: 'spa_service' | 'spa_product' | 'spa_package' | 'spa_prepaid_value';
  refId: string | undefined;
} {
  const given = typeof raw.name_snapshot === 'string' && raw.name_snapshot.trim() ? raw.name_snapshot.trim() : null;
  const givenPrice = raw.unit_price === undefined || raw.unit_price === null ? null : toMoney(raw.unit_price, `lines.${index}.unit_price`, { min: 0 });
  const kind = String(raw.kind);
  const table = kind === 'dich_vu' ? 'spa_service' : kind === 'san_pham' ? 'spa_product' : kind === 'goi_lieu_trinh' ? 'spa_package' : 'spa_prepaid_value';
  const refKey = kind === 'dich_vu' ? 'service_id' : kind === 'san_pham' ? 'product_id' : kind === 'goi_lieu_trinh' ? 'package_id' : 'prepaid_value_id';
  return { kind, given, givenPrice, table, refId: raw[refKey] as string | undefined };
}

/** Đã tra được (hoặc không tra được) mặt hàng trong danh mục → tên + giá chụp. `found` undefined = không tra. */
export function snapshotResolve(
  plan: Awaited<ReturnType<typeof snapshotPlan>>,
  index: number,
  found: { name: string; price?: number; sale_price?: number } | null | undefined,
): { name: string; price: number } {
  const { given, givenPrice, refId } = plan;
  if (found !== undefined) {
    if (!found) throw new SpaOrderError('not_found', `Dòng ${index + 1}: không tìm thấy mặt hàng ${refId}.`, 404, `lines.${index}`);
    const price = givenPrice ?? catalogPrice(found);
    if (price === null) throw new SpaOrderError('bad_request', `Dòng ${index + 1}: mặt hàng chưa có giá.`, 400, `lines.${index}.unit_price`);
    return { name: given ?? found.name, price };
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

/** Danh sách dòng gửi lên phải là mảng khác rỗng. */
export function assertLineArray(rawLines: unknown): Row[] {
  if (!Array.isArray(rawLines) || rawLines.length === 0)
    throw new SpaOrderError('bad_request', 'Đơn phải có ít nhất một dòng hàng.', 400, 'lines');
  return rawLines as Row[];
}

const LINE_KINDS = new Set(['dich_vu', 'san_pham', 'goi_lieu_trinh', 'the_tra_truoc', 'tru_buoi']);

/** Kiểm loại dòng trước khi tra danh mục; trả kind. */
export function checkLineShape(raw: Row, i: number): string {
  const kind = String(raw.kind ?? '');
  if (!LINE_KINDS.has(kind)) throw new SpaOrderError('bad_request', `Dòng ${i + 1}: loại hàng không hợp lệ.`, 400, `lines.${i}.kind`);
  if (kind === 'tru_buoi' && !raw.card_item_id)
    throw new SpaOrderError('bad_request', `Dòng ${i + 1}: dòng trừ buổi phải trỏ tới card_item_id.`, 400, `lines.${i}.card_item_id`);
  return kind;
}

/** Dựng một dòng đã chuẩn hoá từ dòng gửi lên + ảnh chụp tên/giá. */
export function toNormLine(raw: Row, i: number, kind: string, snap: { name: string; price: number }): NormLine {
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
}

// ---------------------------------------------------------------- tính lại & ghi lại

/** Tính tiền của đơn từ dòng đã lưu + tổng phiếu thu. Dùng chung cho recalcOrder của hai backend. */
export function totalsFromStored(o: Row, lines: Row[], paid: number): Awaited<ReturnType<typeof spaComputeTotals>> {
  return spaComputeTotals({
    lines: lines.map((l) => ({ kind: l.kind as never, unit_price: Number(l.unit_price), qty: Number(l.qty), discount: Number(l.discount) })),
    discount_amount: Number(o.discount_amount ?? 0),
    discount_percent: Number(o.discount_percent ?? 0),
    service_charge_percent: Number(o.service_charge_percent ?? 0),
    vat_percent: Number(o.vat_percent ?? 0),
    payments: [{ amount: paid }],
  });
}

// ---------------------------------------------------------------- hoa hồng

export const ROLE_TARGET: Record<string, 'service' | 'product' | 'package'> = {
  dich_vu: 'service',
  san_pham: 'product',
  goi_lieu_trinh: 'package',
};

/** Tiền hoa hồng một dòng theo một quy tắc. */
export function commissionAmount(r: { basis: string; amount: number; rate: number }, l: Row): { revenue: number; amount: number } {
  const revenue = Number(l.amount);
  // tiền tour nhân theo số lượng; phần trăm tính trên line.amount (sau giảm giá dòng), không trên total đơn.
  const amount = r.basis === 'tien_tour' ? spaRound(r.amount * Number(l.qty)) : spaRound((revenue * r.rate) / 100);
  return { revenue, amount };
}

/** KTV lấy từ dòng; các vai trò khác lấy người phụ trách tương ứng trên đơn. */
export function resolveCommissionStaff(order: Row, line: Row, role: string): string | null {
  if (role === 'ktv') return (line.staff_id as string | null) ?? null;
  if (role === 'tu_van') return ((order.consultant_staff_id as string | null) ?? (order.created_by as string)) || null;
  if (role === 'marketing') return (order.marketing_staff_id as string | null) ?? null;
  if (role === 'ke_toan') return (order.created_by as string) ?? null;
  return null;
}

/** Giá trị mới của một dòng hoa hồng khi sửa tay (dùng chung cho hai backend). */
export function commissionPatch(
  it: Row,
  cur: Row | undefined,
  id: string,
  canEditPaid: boolean,
): { amount: number; rate: number; staffId: string; note: string | null } {
  if (!cur) throw new SpaOrderError('not_found', `Không tìm thấy dòng hoa hồng ${id}.`, 404, 'items');
  if (cur.paid_at && !canEditPaid)
    throw new SpaOrderError('forbidden', 'Hoa hồng đã chi: cần quyền order.commission.edit_paid.', 403, 'items');
  const amount = it.amount === undefined ? Number(cur.amount) : toMoney(it.amount, 'amount');
  const rate = it.rate === undefined ? Number(cur.rate) : Number(it.rate);
  const staffId = (it.staff_id as string) ?? String(cur.staff_id);
  const note = it.note === undefined ? (cur.note as string | null) : String(it.note);
  return { amount, rate, staffId, note };
}

export function assertCommissionItems(items: Row[]): void {
  if (!Array.isArray(items) || items.length === 0) throw new SpaOrderError('bad_request', 'Không có dòng hoa hồng nào để sửa.', 400, 'items');
}

// ---------------------------------------------------------------- quỹ tiền mặt

/**
 * Mỗi phiếu thu sinh một spa_cash_entry loại thu, danh mục "Bán hàng" (mục 2).
 * Bảng quỹ thuộc lát cắt thu chi; chưa có thì bỏ qua — tiền của đơn vẫn đúng, sổ quỹ dựng sau.
 */
/** Chiều và lý do của phiếu quỹ sinh từ một phiếu thu (dùng chung cho hai backend). */
export function cashEntryFor(payment: Row): { kind: 'thu' | 'chi'; amount: number; reason: string } {
  const amount = Number(payment.amount);
  return amount >= 0
    ? { kind: 'thu', amount: Math.abs(amount), reason: 'Bán hàng' }
    : { kind: 'chi', amount: Math.abs(amount), reason: 'Hoàn tiền bán hàng' };
}

// ---------------------------------------------------------------- ghi phiếu thu

export interface PaymentInput {
  method: string;
  amount: number;
  paid_at?: string;
  note?: string;
  reverses?: string;
  /** Ví trả trước bị trừ (amount > 0) hoặc được cộng lại (amount < 0). Chỉ đi với method 'tk_tra_truoc'. */
  prepaid_card_id?: string;
}

/** prepaid_card_id gửi lên: chuỗi khác rỗng hoặc undefined. */
export const prepaidIdOf = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

const PAY_METHODS = new Set([
  'tien_mat', 'chuyen_khoan', 'the_atm', 'visa_master', 'momo', 'mpos',
  'payon_qr', 'payoo', 'payoo_qr', 'tk_thuong', 'tk_tra_truoc', 'khac',
]);

export function assertPaymentInput(input: PaymentInput): void {
  if (!PAY_METHODS.has(input.method)) throw new SpaOrderError('bad_request', 'Phương thức thanh toán không hợp lệ.', 400, 'method');
  if (input.amount === 0) throw new SpaOrderError('bad_request', 'Số tiền phiếu thu không được bằng 0.', 400, 'amount');
  if (input.prepaid_card_id && input.method !== 'tk_tra_truoc')
    throw new SpaOrderError('bad_request', 'Chỉ phiếu trả bằng ví trả trước (tk_tra_truoc) mới kèm prepaid_card_id.', 400, 'prepaid_card_id');
}

// ---------------------------------------------------------------- ví trả trước (mục 6.2)
//
// 04-business-rules.md mục 4: dùng ví trả đơn = một spa_payment method 'tk_tra_truoc' VÀ một spa_prepaid_txn âm
// tương ứng, trong CÙNG transaction; balance không bao giờ âm. spa_payment.prepaid_card_id ghi phiếu chạm ví nào.
//   - Thu (amount > 0): bắt buộc prepaid_card_id — thẻ của chính khách của đơn, active, chưa hết hạn, đủ số dư.
//   - Hoàn về ví (amount < 0, không phải đối ứng): thẻ của khách của đơn, chưa thu hồi, không hoàn quá số đã trả
//     bằng chính ví đó trên đơn này.
//   - Đối ứng: mang ví của phiếu gốc; phiếu gốc trừ ví thì đối ứng cộng lại (và ngược lại). Phiếu gốc nhập từ
//     MySpa (tk_tra_truoc nhưng prepaid_card_id NULL, ví chưa từng bị trừ) → đối ứng không chạm ví.
// Thứ tự khoá (Postgres): spa_order → spa_payment → spa_prepaid_card.

/** Ví mà phiếu sắp ghi phải chạm tới, hoặc null. Thu/hoàn tk_tra_truoc mà không chỉ ví → 422 prepaid_card_required. */
export function prepaidCardIdFor(input: PaymentInput): string | null {
  if (input.method !== 'tk_tra_truoc') return null;
  if (input.prepaid_card_id) return input.prepaid_card_id;
  if (input.reverses) return null; // đối ứng phiếu cũ không gắn ví
  throw new SpaOrderError(
    'prepaid_card_required',
    'Trả bằng ví trả trước phải chọn thẻ trả trước của khách (prepaid_card_id).',
    422,
    'prepaid_card_id',
  );
}

/**
 * Kiểm ví trên hàng ĐÃ khoá/đọc (dùng chung cho hai backend). `customerId` = khách của đơn; `paidViaCard` = tổng
 * phiếu của đơn này đã chạm ví đó (chỉ dùng khi hoàn về ví). Trả số tiền ví thay đổi: âm = trừ, dương = cộng lại.
 */
export function checkPrepaidMove(
  input: PaymentInput,
  card: Row | undefined,
  customerId: string | null,
  paidViaCard: number,
  at: string = nowIso(),
): number {
  const invalid = (msg: string) => new SpaOrderError('prepaid_card_invalid', msg, 422, 'prepaid_card_id');
  const inactive = (msg: string) => new SpaOrderError('prepaid_card_inactive', msg, 422, 'prepaid_card_id');
  if (!card) throw invalid('Không tìm thấy thẻ trả trước.');
  const delta = -input.amount;
  // Đối ứng phiếu ví: trả ví về đúng như trước phiếu gốc. Chỉ chiều trừ ví mới cần ví còn dùng được và đủ tiền.
  const ownedCheck = (): void => {
    if (!customerId) throw invalid('Đơn khách lẻ không trả bằng ví trả trước được: chọn khách hàng cho đơn trước.');
    if (String(card.customer_id) !== customerId) throw invalid('Thẻ trả trước không thuộc khách của đơn này.');
  };
  if (delta < 0) {
    if (!input.reverses) ownedCheck();
    if (card.status !== 'active') throw inactive(`Thẻ trả trước đang "${String(card.status)}", không dùng được.`);
    if (isExpired(card.expires_at, at)) throw inactive('Thẻ trả trước đã hết hạn.');
    const balance = Number(card.balance);
    if (-delta > balance)
      throw new SpaOrderError('prepaid_insufficient', `Số dư ví chỉ còn ${balance}đ, không trả được ${-delta}đ.`, 422, 'amount');
    return delta;
  }
  if (input.reverses) return delta;
  ownedCheck();
  if (card.status === 'revoked') throw inactive('Thẻ trả trước đã thu hồi, không hoàn về ví được.');
  if (delta > paidViaCard)
    throw new SpaOrderError(
      'prepaid_refund_exceeds',
      `Hoàn về ví ${delta}đ nhưng đơn này mới trả bằng ví đó ${Math.max(paidViaCard, 0)}đ.`,
      422,
      'amount',
    );
  return delta;
}

/** Ghi chú giao dịch ví sinh từ một phiếu thu. */
export const prepaidTxnNote = (paymentCode: string, delta: number): string =>
  delta < 0 ? `Trả đơn — phiếu ${paymentCode}` : `Hoàn về ví — phiếu ${paymentCode}`;

/** Không cho thu quá tổng đơn: tiền thừa là tiền trả lại khách, không ghi vào paid (mục 1). */
export function assertNoOverpay(total: number, paidAfter: number): void {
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
  cards: IssueCardsResult;
  commissions: number;
}

/** Phần kiểm và tính trước khi ghi của createOrder — không chạm DB, dùng chung cho hai backend. */
export function prepareCreate(body: Row, lines: NormLine[]) {
  const discountAmount = body.discount_amount === undefined ? 0 : toMoney(body.discount_amount, 'discount_amount', { min: 0 });
  const discountPercent = toPercent(body.discount_percent, 'discount_percent');
  const servicePercent = toPercent(body.service_charge_percent, 'service_charge_percent');
  const vatPercent = toPercent(body.vat_percent, 'vat_percent');

  const payInputs = Array.isArray(body.payments) ? (body.payments as Row[]) : [];
  const payments: PaymentInput[] = payInputs.map((p, i) => ({
    method: String(p.method ?? ''),
    amount: toMoney(p.amount, `payments.${i}.amount`, { min: 1 }),
    paid_at: p.paid_at ? String(p.paid_at) : undefined,
    note: p.note ? String(p.note) : undefined,
    prepaid_card_id: prepaidIdOf(p.prepaid_card_id),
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

  return { discountAmount, discountPercent, servicePercent, vatPercent, payments, totals, walkin, customerId, orderId, orderedAt };
}

// ---------------------------------------------------------------- sửa đơn

/** Đơn đã huỷ không sửa; đơn đã thu thì không sửa phần chạm tiền (dùng chung cho hai backend). */
export function assertUpdatable(before: Row, body: Row): void {
  if (before.status === 'huy') throw new SpaOrderError('conflict', 'Đơn đã huỷ, không sửa được.', 409);
  const touchesMoney =
    body.lines !== undefined ||
    body.discount_amount !== undefined ||
    body.discount_percent !== undefined ||
    body.service_charge_percent !== undefined ||
    body.vat_percent !== undefined;
  if (touchesMoney && Number(before.paid) !== 0)
    throw new SpaOrderError('order_locked', 'Đơn đã có phiếu thu: hoàn tiền trước khi sửa tiền hoặc dòng hàng.', 409, 'lines');
}

/** Tính lại tiền cho bản sửa (chưa ghi). `stored` = dòng đang lưu, dùng khi body không gửi dòng mới. */
export function prepareUpdate(before: Row, body: Row, lines: NormLine[] | null, stored: Row[]) {
  const discountAmount = body.discount_amount === undefined ? Number(before.discount_amount) : toMoney(body.discount_amount, 'discount_amount', { min: 0 });
  const discountPercent = body.discount_percent === undefined ? Number(before.discount_percent) : toPercent(body.discount_percent, 'discount_percent');
  const servicePercent = body.service_charge_percent === undefined ? Number(before.service_charge_percent) : toPercent(body.service_charge_percent, 'service_charge_percent');
  const vatPercent = body.vat_percent === undefined ? Number(before.vat_percent) : toPercent(body.vat_percent, 'vat_percent');

  const forCheck =
    lines ?? stored.map((l) => ({ kind: String(l.kind), unit_price: Number(l.unit_price), qty: Number(l.qty), discount: Number(l.discount) }));
  const totals = assertMoneySane({
    lines: forCheck as never,
    discount_amount: discountAmount,
    discount_percent: discountPercent,
    service_charge_percent: servicePercent,
    vat_percent: vatPercent,
    payments: [{ amount: Number(before.paid) }],
  });
  assertNoMismatch(totals, body.expect as never, (lines ?? []).map((l) => l.expectAmount));
  return { discountAmount, discountPercent, servicePercent, vatPercent, totals };
}

/** Kiểm thu tiền trên đơn ĐÃ khoá/đọc; trả số tiền và phiếu thu cần ghi. */
export function preparePay(before: Row, body: Row): PaymentInput {
  if (before.status === 'huy') throw new SpaOrderError('conflict', 'Đơn đã huỷ, không thu tiền được.', 409);
  const amount = toMoney(body.amount, 'amount', { min: 1 });
  assertNoOverpay(Number(before.total), Number(before.paid) + amount);
  return {
    method: String(body.method ?? ''),
    amount,
    paid_at: body.paid_at ? String(body.paid_at) : undefined,
    note: body.note ? String(body.note) : undefined,
    prepaid_card_id: prepaidIdOf(body.prepaid_card_id),
  };
}

/** Kiểm đối ứng phiếu thu. `already` = đã có phiếu đối ứng trỏ về phiếu này. */
export function prepareReverse(p: Row | undefined, reason: string, already: boolean, paymentId: string): PaymentInput {
  if (!p) throw new SpaOrderError('not_found', 'Không tìm thấy phiếu thu.', 404);
  if (!reason || !reason.trim()) throw new SpaOrderError('bad_request', 'Phải nêu lý do huỷ phiếu thu.', 400, 'reason');
  if (already) throw new SpaOrderError('conflict', 'Phiếu thu này đã có phiếu đối ứng.', 409);
  if (p.reverses_payment_id) throw new SpaOrderError('conflict', 'Đây đã là phiếu đối ứng, không đối ứng tiếp.', 409);
  return {
    method: String(p.method),
    amount: -Number(p.amount),
    note: `Đối ứng phiếu ${p.code}: ${reason.trim()}`,
    reverses: paymentId,
    prepaid_card_id: (p.prepaid_card_id as string | null) ?? undefined,
  };
}

/** Kiểm hoàn tiền trên đơn ĐÃ khoá/đọc: không hoàn quá số khách đã trả. */
export function prepareRefund(before: Row, body: Row): { input: PaymentInput; reason: string } {
  const amount = toMoney(body.amount, 'amount', { min: 1 });
  const reason = String(body.reason ?? '').trim();
  if (!reason) throw new SpaOrderError('bad_request', 'Phải nêu lý do hoàn tiền.', 400, 'reason');
  if (amount > Number(before.paid))
    throw new SpaOrderError('bad_request', `Hoàn ${amount}đ nhưng khách mới trả ${before.paid}đ.`, 422, 'amount');
  return {
    input: {
      method: String(body.method ?? 'tien_mat'),
      amount: -amount,
      paid_at: body.paid_at ? String(body.paid_at) : undefined,
      note: `Hoàn tiền: ${reason}`,
      prepaid_card_id: prepaidIdOf(body.prepaid_card_id),
    },
    reason,
  };
}

/**
 * Hoàn tiền vượt ngưỡng phải được duyệt (04-business-rules.md mục 1, 11-backend-postgres-s3.md mục 6.3).
 * Ngưỡng: env SPA_REFUND_APPROVAL_THRESHOLD (money.ts). Khoản hoàn > ngưỡng chỉ người có quyền
 * order.refund.approve mới làm được — chính người đó là người duyệt; không có → 403 refund_approval_required.
 * Trả thông tin duyệt để ghi vào audit.
 */
export function checkRefundApproval(
  amount: number,
  canApprove: boolean,
  actor: SpaActor,
  threshold: number = spaRefundApprovalThreshold(),
): { threshold: number; over_threshold: boolean; approved_by: string | null } {
  const over = amount > threshold;
  if (over && !canApprove)
    throw new SpaOrderError(
      'refund_approval_required',
      `Khoản hoàn ${amount}đ vượt ngưỡng ${threshold}đ: cần người có quyền duyệt hoàn tiền (order.refund.approve) thực hiện.`,
      403,
      'amount',
      { threshold },
    );
  return { threshold, over_threshold: over, approved_by: over ? actor.staffId : null };
}

export function assertCancellable(before: Row, reason: string): void {
  if (before.status === 'huy') throw new SpaOrderError('conflict', 'Đơn đã huỷ rồi.', 409);
  if (!reason || !reason.trim()) throw new SpaOrderError('bad_request', 'Phải nêu lý do huỷ đơn.', 400, 'reason');
  if (before.status === 'da_thanh_toan')
    throw new SpaOrderError('conflict', 'Đơn đã thanh toán: hoàn tiền trước rồi mới huỷ được.', 409);
}

// ---------------------------------------------------------------- thu tiền
// ---------------------------------------------------------------- nhật ký & in
const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const vnd = (n: number): string => `${new Intl.NumberFormat('vi-VN').format(n)}đ`;

/** HTML hoá đơn từ DTO đơn (getOrder) — dùng chung cho hai backend. */
export function renderOrderHtml(o: Row): string {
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
