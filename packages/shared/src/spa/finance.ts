// Lenxy SMP — lát cắt Thu chi & Báo cáo. Dùng chung giữa apps/server và apps/web.
// Hình dạng của SpaRevenueReport bám đúng docs/lenxy-smp/03-api-spec.md mục 8.
import { z } from 'zod';
import { SpaMoney, SpaPayMethod } from './enums.js';

export const SpaCashKind = z.enum(['thu', 'chi']);
export type SpaCashKind = z.infer<typeof SpaCashKind>;

export const SpaCashCategory = z.object({
  id: z.string(),
  name: z.string(),
  kind: SpaCashKind,
  sort: z.number().int(),
});
export type SpaCashCategory = z.infer<typeof SpaCashCategory>;

/** Phiếu thu/chi. `amount` luôn dương, chiều tiền nằm ở `kind`. */
export const SpaCashEntry = z.object({
  id: z.string(),
  code: z.string(),
  kind: SpaCashKind,
  category_id: z.string().nullable(),
  category_name: z.string().nullable(),
  amount: SpaMoney,
  method: z.string(),
  partner_name: z.string().nullable(),
  partner_phone: z.string().nullable(),
  payment_id: z.string().nullable(),
  reason: z.string().nullable(),
  branch_id: z.string().nullable(),
  created_by: z.string(),
  created_by_name: z.string().nullable(),
  entry_at: z.string(),
  created_at: z.string(),
});
export type SpaCashEntry = z.infer<typeof SpaCashEntry>;

export const SpaCashEntryInput = z.object({
  kind: SpaCashKind,
  category_id: z.string().nullable().optional(),
  amount: SpaMoney.positive('Số tiền phải lớn hơn 0.'),
  method: z.string().min(1).default('tien_mat'),
  partner_name: z.string().nullable().optional(),
  partner_phone: z.string().nullable().optional(),
  payment_id: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
  branch_id: z.string().nullable().optional(),
  created_by: z.string().nullable().optional(),
  /** ISO 8601. Bỏ trống = thời điểm hiện tại. */
  entry_at: z.string().optional(),
});
export type SpaCashEntryInput = z.infer<typeof SpaCashEntryInput>;

export const SpaCashListQuery = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  kind: SpaCashKind.optional(),
  method: z.string().optional(),
  category_id: z.string().optional(),
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
export type SpaCashListQuery = z.infer<typeof SpaCashListQuery>;

/** Dòng tiền của kỳ, đọc thành một câu: đầu kỳ + thu − chi = cuối kỳ. */
export const SpaCashFlow = z.object({
  opening: SpaMoney,
  in: SpaMoney,
  out: SpaMoney,
  closing: SpaMoney,
});
export type SpaCashFlow = z.infer<typeof SpaCashFlow>;

export const SpaCashList = z.object({
  period: z.object({ from: z.string().nullable(), to: z.string().nullable() }),
  items: z.array(SpaCashEntry),
  total: z.number().int(),
  flow: SpaCashFlow,
  by_method: z.record(z.string(), SpaMoney),
  /** Số phiếu chi trong kỳ. 0 ⇒ mọi con số lợi nhuận chưa phản ánh chi phí thật. */
  expense_count: z.number().int(),
  categories: z.array(SpaCashCategory),
});
export type SpaCashList = z.infer<typeof SpaCashList>;

/**
 * GET /api/spa/reports/revenue — giữ đúng 5 phần của báo cáo cũ.
 * `summary.profit` là `number | null`: null khi kỳ chưa có phiếu chi nào.
 * Khi đó `profit_note` giải thích vì sao, và tuyệt đối không được coi chi phí bằng 0.
 */
export const SpaRevenueReport = z.object({
  period: z.object({ from: z.string(), to: z.string() }),
  orders: z.object({ count: z.number().int(), paid: SpaMoney, debt: SpaMoney, deposit: SpaMoney, fee_ecom: SpaMoney }),
  cards: z.object({ count: z.number().int(), paid: SpaMoney, debt: SpaMoney }),
  total: z.object({ count: z.number().int(), paid: SpaMoney, debt: SpaMoney }),
  by_method: z.record(SpaPayMethod, SpaMoney),
  cash: z.object({ in: SpaMoney, out: SpaMoney }),
  tip: z.object({ count: z.number().int(), amount: SpaMoney }),
  summary: z.object({
    in: SpaMoney,
    out: SpaMoney,
    profit: SpaMoney.nullable(),
    profit_note: z.string().nullable(),
    expense_count: z.number().int(),
  }),
  by_month: z.array(z.object({ month: z.string(), gross: SpaMoney, paid: SpaMoney })),
});
export type SpaRevenueReport = z.infer<typeof SpaRevenueReport>;

export const SpaDebtRow = z.object({
  order_id: z.string(),
  order_code: z.string(),
  customer_id: z.string().nullable(),
  customer_name: z.string().nullable(),
  customer_phone: z.string().nullable(),
  total: SpaMoney,
  paid: SpaMoney,
  debt: SpaMoney,
  ordered_at: z.string(),
  days: z.number().int(),
});
export type SpaDebtRow = z.infer<typeof SpaDebtRow>;

/** Công nợ đang mở, chia theo tuổi nợ để biết khoản nào phải đòi trước. */
export const SpaDebtReport = z.object({
  period: z.object({ from: z.string(), to: z.string() }),
  total: z.object({ count: z.number().int(), debt: SpaMoney }),
  aging: z.array(z.object({ bucket: z.enum(['0-30', '31-60', '61-90', 'tren-90']), count: z.number().int(), debt: SpaMoney })),
  items: z.array(SpaDebtRow),
});
export type SpaDebtReport = z.infer<typeof SpaDebtReport>;

export const SpaServiceReport = z.object({
  period: z.object({ from: z.string(), to: z.string() }),
  total: z.object({ qty: z.number(), revenue: SpaMoney }),
  items: z.array(z.object({ service_id: z.string().nullable(), name: z.string(), qty: z.number(), revenue: SpaMoney })),
});
export type SpaServiceReport = z.infer<typeof SpaServiceReport>;

export const SpaProductReport = z.object({
  period: z.object({ from: z.string(), to: z.string() }),
  total: z.object({ qty: z.number(), revenue: SpaMoney }),
  items: z.array(z.object({ product_id: z.string().nullable(), name: z.string(), qty: z.number(), revenue: SpaMoney })),
});
export type SpaProductReport = z.infer<typeof SpaProductReport>;

export const SpaCommissionReport = z.object({
  period: z.object({ from: z.string(), to: z.string() }),
  total: z.object({ amount: SpaMoney, paid: SpaMoney, unpaid: SpaMoney }),
  items: z.array(
    z.object({
      staff_id: z.string(),
      staff_name: z.string().nullable(),
      role: z.string(),
      count: z.number().int(),
      revenue: SpaMoney,
      amount: SpaMoney,
      paid: SpaMoney,
    }),
  ),
});
export type SpaCommissionReport = z.infer<typeof SpaCommissionReport>;

export const SpaCustomerReport = z.object({
  period: z.object({ from: z.string(), to: z.string() }),
  total: z.object({ customers: z.number().int(), new_customers: z.number().int(), paid: SpaMoney }),
  items: z.array(
    z.object({
      customer_id: z.string(),
      name: z.string().nullable(),
      phone: z.string().nullable(),
      orders: z.number().int(),
      paid: SpaMoney,
      debt: SpaMoney,
      last_order_at: z.string().nullable(),
    }),
  ),
});
export type SpaCustomerReport = z.infer<typeof SpaCustomerReport>;

/** Thẻ liệu trình: tiền đã thu và giá trị dịch vụ còn phải cung cấp. */
export const SpaCardReport = z.object({
  period: z.object({ from: z.string(), to: z.string() }),
  total: z.object({
    count: z.number().int(),
    value: SpaMoney,
    paid: SpaMoney,
    debt: SpaMoney,
    sessions_total: z.number().int(),
    sessions_used: z.number().int(),
    sessions_left: z.number().int(),
    liability: SpaMoney,
  }),
  items: z.array(
    z.object({
      card_id: z.string(),
      code: z.string(),
      customer_name: z.string().nullable(),
      value: SpaMoney,
      paid: SpaMoney,
      sessions_total: z.number().int(),
      sessions_used: z.number().int(),
      status: z.string(),
      created_at: z.string(),
    }),
  ),
});
export type SpaCardReport = z.infer<typeof SpaCardReport>;
