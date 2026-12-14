// Lenxy SMP — đơn hàng, phiếu thu, hoa hồng.
// Mọi export mang tiền tố Spa để không đụng tên với phần còn lại của AIOS.
//
// QUAN TRỌNG: công thức tính tiền (spaComputeTotals) nằm ở đây, không ở server cũng không ở web.
// Server tính lại để lưu, web tính để hiện ngay cho thu ngân — cả hai gọi đúng một hàm này
// nên không bao giờ có chuyện màn hình hiện một đằng, cơ sở dữ liệu ghi một nẻo.
import { z } from 'zod';
import { SpaMoney, SpaOrderKind, SpaOrderLineKind, SpaOrderStatus, SpaPayMethod, SpaStaffRole } from './enums.js';

// ---------------------------------------------------------------- bản ghi đọc ra

export const SpaOrderLine = z.object({
  id: z.string(),
  order_id: z.string(),
  kind: SpaOrderLineKind,
  service_id: z.string().nullable().default(null),
  product_id: z.string().nullable().default(null),
  package_id: z.string().nullable().default(null),
  card_item_id: z.string().nullable().default(null),
  prepaid_value_id: z.string().nullable().default(null),
  /** Tên tại thời điểm bán. Đổi tên dịch vụ sau không làm đổi hoá đơn đã in. */
  name_snapshot: z.string(),
  /** Giá tại thời điểm bán. Sửa bảng giá sau không làm đổi đơn cũ. */
  unit_price: SpaMoney,
  qty: z.number(),
  discount: SpaMoney,
  /** round(unit_price * qty) - discount */
  amount: SpaMoney,
  staff_id: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  sort: z.number().int().default(0),
});
export type SpaOrderLine = z.infer<typeof SpaOrderLine>;

export const SpaPayment = z.object({
  id: z.string(),
  code: z.string(),
  order_id: z.string().nullable().default(null),
  card_id: z.string().nullable().default(null),
  method: SpaPayMethod,
  /** Âm = hoàn tiền hoặc phiếu đối ứng. Không bao giờ sửa phiếu cũ. */
  amount: SpaMoney,
  paid_at: z.string(),
  created_by: z.string(),
  note: z.string().nullable().default(null),
  reverses_payment_id: z.string().nullable().default(null),
  /** Ví trả trước bị trừ / được cộng lại bởi phiếu này (chỉ phiếu tk_tra_truoc; phiếu cũ nhập từ MySpa để null). */
  prepaid_card_id: z.string().nullable().default(null),
  created_at: z.string(),
});
export type SpaPayment = z.infer<typeof SpaPayment>;

export const SpaCommission = z.object({
  id: z.string(),
  order_id: z.string(),
  line_id: z.string().nullable().default(null),
  staff_id: z.string(),
  staff_name: z.string().nullable().default(null),
  line_name: z.string().nullable().default(null),
  role: SpaStaffRole,
  basis: z.enum(['tien_tour', 'phan_tram']),
  rate: z.number(),
  /** Doanh thu làm căn cứ = line.amount (sau giảm giá dòng), không phải total đơn. */
  revenue: SpaMoney,
  amount: SpaMoney,
  paid_at: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
});
export type SpaCommission = z.infer<typeof SpaCommission>;

export const SpaOrder = z.object({
  id: z.string(),
  code: z.string(),
  customer_id: z.string().nullable().default(null),
  customer_name: z.string().nullable().default(null),
  customer_phone: z.string().nullable().default(null),
  walkin_name: z.string().nullable().default(null),
  walkin_phone: z.string().nullable().default(null),
  branch_id: z.string().nullable().default(null),
  kind: SpaOrderKind,
  subtotal: SpaMoney,
  discount: SpaMoney,
  service_charge: SpaMoney,
  vat: SpaMoney,
  total: SpaMoney,
  paid: SpaMoney,
  debt: SpaMoney,
  discount_amount: SpaMoney,
  discount_percent: z.number(),
  service_charge_percent: z.number(),
  vat_percent: z.number(),
  status: SpaOrderStatus,
  promo_code: z.string().nullable().default(null),
  room_bed: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  consultant_staff_id: z.string().nullable().default(null),
  marketing_staff_id: z.string().nullable().default(null),
  created_by: z.string(),
  created_by_name: z.string().nullable().default(null),
  ordered_at: z.string(),
  created_at: z.string(),
  updated_at: z.string().nullable().default(null),
  cancelled_at: z.string().nullable().default(null),
  cancel_reason: z.string().nullable().default(null),
  /** Số ngày đã nợ, tính từ ordered_at. Chỉ có ý nghĩa khi debt > 0. */
  debt_age_days: z.number().int().nullable().default(null),
  lines: z.array(SpaOrderLine).default([]),
  payments: z.array(SpaPayment).default([]),
});
export type SpaOrder = z.infer<typeof SpaOrder>;

// ---------------------------------------------------------------- body gửi lên

/** Một dòng hàng trong body POST /orders (xem 03-api-spec.md mục 3). */
export const SpaOrderLineInput = z.object({
  kind: SpaOrderLineKind,
  service_id: z.string().optional(),
  product_id: z.string().optional(),
  package_id: z.string().optional(),
  card_item_id: z.string().optional(),
  prepaid_value_id: z.string().optional(),
  qty: z.number().positive().default(1),
  /** Bỏ trống thì server lấy giá hiện hành trong danh mục làm ảnh chụp. */
  unit_price: SpaMoney.min(0).optional(),
  discount: SpaMoney.min(0).default(0),
  staff_id: z.string().optional(),
  note: z.string().optional(),
  /** Chỉ dùng khi danh mục không có bản ghi (hàng nhập tay, di trú). */
  name_snapshot: z.string().optional(),
  /** Client tính sẵn để đối chiếu; lệch thì server trả 422 amount_mismatch. */
  amount: SpaMoney.optional(),
});
export type SpaOrderLineInput = z.infer<typeof SpaOrderLineInput>;

export const SpaPaymentInput = z.object({
  method: SpaPayMethod,
  /** Dương = thu. Âm chỉ được dùng qua POST /orders/:id/refund. */
  amount: SpaMoney,
  paid_at: z.string().optional(),
  note: z.string().optional(),
});
export type SpaPaymentInput = z.infer<typeof SpaPaymentInput>;

export const SpaOrderInput = z.object({
  customer_id: z.string().optional(),
  walkin: z.object({ name: z.string(), phone: z.string().optional() }).optional(),
  branch_id: z.string().optional(),
  ordered_at: z.string().optional(),
  lines: z.array(SpaOrderLineInput).min(1),
  discount_amount: SpaMoney.min(0).default(0),
  discount_percent: z.number().min(0).max(100).default(0),
  service_charge_percent: z.number().min(0).max(100).default(0),
  vat_percent: z.number().min(0).max(100).default(0),
  promo_code: z.string().optional(),
  room_bed: z.string().optional(),
  note: z.string().optional(),
  consultant_staff_id: z.string().optional(),
  marketing_staff_id: z.string().optional(),
  payments: z.array(SpaPaymentInput).default([]),
  /** Con số client tính sẵn, chỉ để đối chiếu. Lệch → 422 amount_mismatch. */
  expect: z
    .object({
      subtotal: SpaMoney.optional(),
      discount: SpaMoney.optional(),
      service_charge: SpaMoney.optional(),
      vat: SpaMoney.optional(),
      total: SpaMoney.optional(),
    })
    .optional(),
});
export type SpaOrderInput = z.infer<typeof SpaOrderInput>;

/**
 * PATCH /orders/:id — sửa dòng hàng, giảm giá, ghi chú…
 * Không có trường status: status luôn suy ra từ tiền, không cho đặt tay.
 * Không có trường payments: thu tiền đi qua POST /orders/:id/payments.
 */
export const SpaOrderPatch = SpaOrderInput.omit({ payments: true }).partial();
export type SpaOrderPatch = z.infer<typeof SpaOrderPatch>;

export const SpaRefundInput = z.object({
  /** Số tiền hoàn, luôn gửi dương; server ghi thành spa_payment có amount âm. */
  amount: SpaMoney.positive(),
  method: SpaPayMethod,
  reason: z.string().min(1),
  paid_at: z.string().optional(),
});
export type SpaRefundInput = z.infer<typeof SpaRefundInput>;

export const SpaCancelInput = z.object({ reason: z.string().min(1) });
export type SpaCancelInput = z.infer<typeof SpaCancelInput>;

export const SpaCommissionPatch = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        staff_id: z.string().optional(),
        amount: SpaMoney.optional(),
        rate: z.number().min(0).optional(),
        note: z.string().optional(),
      }),
    )
    .min(1),
});
export type SpaCommissionPatch = z.infer<typeof SpaCommissionPatch>;

export const SpaOrderListQuery = z.object({
  status: SpaOrderStatus.optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  customer_id: z.string().optional(),
  has_debt: z.union([z.boolean(), z.enum(['1', '0', 'true', 'false'])]).optional(),
  q: z.string().optional(),
  /** 'debt' = đơn còn nợ lên trước, nợ lâu nhất lên đầu (mặc định của màn Đơn hàng). */
  sort: z.enum(['recent', 'debt']).default('recent'),
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(200).default(20),
});
export type SpaOrderListQuery = z.infer<typeof SpaOrderListQuery>;

export interface SpaOrderList {
  items: SpaOrder[];
  total: number;
  page: number;
  size: number;
  /** Tổng công nợ chia theo tuổi nợ, dùng cho dải đầu màn Đơn hàng. */
  debt_buckets: SpaDebtBucket[];
}

export interface SpaDebtBucket {
  key: '0-7' | '8-30' | '31-90' | '90+';
  orders: number;
  debt: number;
}

// ---------------------------------------------------------------- công thức tiền

/** Dòng hàng tối thiểu để tính tiền. Dùng được cả với bản ghi đã lưu lẫn body gửi lên. */
export interface SpaTotalsLine {
  kind: z.infer<typeof SpaOrderLineKind>;
  unit_price?: number | null;
  qty?: number | null;
  discount?: number | null;
}

export interface SpaTotalsInput {
  lines: SpaTotalsLine[];
  discount_amount?: number | null;
  discount_percent?: number | null;
  service_charge_percent?: number | null;
  vat_percent?: number | null;
  /** Phiếu thu đã có (âm = hoàn tiền). */
  payments?: { amount: number }[];
}

export interface SpaOrderTotals {
  /** amount của từng dòng, đúng thứ tự đầu vào. */
  lineAmounts: number[];
  subtotal: number;
  /** Giảm giá cấp đơn đã chốt thành tiền. */
  discount: number;
  after_discount: number;
  service_charge: number;
  vat: number;
  total: number;
  paid: number;
  /** Còn nợ: không bao giờ âm. */
  debt: number;
  /** Tiền thừa trả lại khách, không ghi vào paid. */
  change: number;
  kind: z.infer<typeof SpaOrderKind>;
  status: z.infer<typeof SpaOrderStatus>;
}

const n = (v: number | null | undefined, fallback = 0): number =>
  v === null || v === undefined || !Number.isFinite(v) ? fallback : v;

/** Làm tròn tiền: luôn nửa lên, luôn ra số nguyên đồng. */
export const spaRound = (v: number): number => Math.round(v);

/**
 * Tiền một dòng: round(unit_price × qty) − discount.
 * Dòng trừ buổi luôn 0đ: đơn trừ buổi không sinh doanh thu (04-business-rules.md mục 3.2).
 */
export function spaLineAmount(line: SpaTotalsLine): number {
  if (line.kind === 'tru_buoi') return 0;
  return spaRound(n(line.unit_price) * n(line.qty, 1)) - spaRound(n(line.discount));
}

/**
 * Trạng thái đơn suy ra từ tiền, không cho đặt tay (04-business-rules.md mục 2).
 * Đơn 0đ (chỉ gồm dòng trừ buổi) coi như đã thanh toán.
 */
export function spaDeriveStatus(total: number, paid: number): z.infer<typeof SpaOrderStatus> {
  if (total <= 0) return 'da_thanh_toan';
  if (paid <= 0) return 'cho_thanh_toan';
  if (paid < total) return 'ghi_no';
  return 'da_thanh_toan';
}

/**
 * Công thức tính tiền đơn hàng. Thứ tự là cố định — đổi thứ tự sẽ lệch tiền khi đối soát
 * với hệ thống cũ (04-business-rules.md mục 1):
 *
 *   amount(line)   = round(unit_price × qty) − discount(line)
 *   subtotal       = Σ amount(line)
 *   discount_order = max(discount_amount, round(subtotal × discount_percent / 100))
 *   after_discount = subtotal − discount_order
 *   service_charge = round(after_discount × service_charge_percent / 100)
 *   vat            = round((after_discount + service_charge) × vat_percent / 100)
 *   total          = after_discount + service_charge + vat
 */
export function spaComputeTotals(input: SpaTotalsInput): SpaOrderTotals {
  const lineAmounts = input.lines.map(spaLineAmount);
  const subtotal = lineAmounts.reduce((a, b) => a + b, 0);

  const byAmount = spaRound(n(input.discount_amount));
  const byPercent = spaRound((subtotal * n(input.discount_percent)) / 100);
  const discount = Math.max(byAmount, byPercent);

  const after_discount = subtotal - discount;
  const service_charge = spaRound((after_discount * n(input.service_charge_percent)) / 100);
  const vat = spaRound(((after_discount + service_charge) * n(input.vat_percent)) / 100);
  const total = after_discount + service_charge + vat;

  const paid = (input.payments ?? []).reduce((a, p) => a + spaRound(n(p.amount)), 0);
  const debt = Math.max(total - paid, 0);
  const change = Math.max(paid - total, 0);

  // Đơn chỉ gồm dòng trừ buổi là đơn trừ buổi, total = 0.
  const onlyUse = input.lines.length > 0 && input.lines.every((l) => l.kind === 'tru_buoi');

  return {
    lineAmounts,
    subtotal,
    discount,
    after_discount,
    service_charge,
    vat,
    total,
    paid,
    debt,
    change,
    kind: onlyUse ? 'tru_buoi' : 'ban',
    status: spaDeriveStatus(total, paid),
  };
}

/** Tuổi nợ theo ngày, dùng chung cho bảng đơn và dải công nợ. */
export function spaDebtAgeDays(orderedAt: string, now: Date = new Date()): number {
  const t = Date.parse(orderedAt);
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
}

export const SPA_DEBT_BUCKETS = ['0-7', '8-30', '31-90', '90+'] as const;

export function spaDebtBucket(days: number): SpaDebtBucket['key'] {
  if (days <= 7) return '0-7';
  if (days <= 30) return '8-30';
  if (days <= 90) return '31-90';
  return '90+';
}
