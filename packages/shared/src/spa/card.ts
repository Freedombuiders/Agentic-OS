// Lenxy SMP — thẻ liệu trình, gói liệu trình và thẻ trả trước (ví khách).
// Buổi trong thẻ là tiền khách đã trả nhưng chưa nhận dịch vụ, nên mọi kiểu ở đây
// phải nói rõ còn bao nhiêu buổi và còn treo bao nhiêu tiền.
// Quy ước: khoá JSON giữ nguyên snake_case như cột DB (đúng 03-api-spec.md).
import { z } from 'zod';
import { SpaCardStatus, SpaMoney } from './enums.js';

/** Số buổi: số nguyên không âm. 0 ở `total` nghĩa là gói unlimited, không phải hết buổi. */
export const SpaSessions = z.number().int().min(0);

export const SpaPackageScope = z.enum(['theo_vung', 'nua_dau', 'nguyen_dau', 'khac']);
export type SpaPackageScope = z.infer<typeof SpaPackageScope>;

export const SpaPrepaidCardStatus = z.enum(['active', 'used_up', 'expired', 'revoked']);
export type SpaPrepaidCardStatus = z.infer<typeof SpaPrepaidCardStatus>;

// ---------------------------------------------------------------------------
// Gói liệu trình (combo đem bán)
// ---------------------------------------------------------------------------

export const SpaPackageService = z.object({
  package_id: z.string(),
  service_id: z.string(),
  service_name: z.string().optional(), // tên dịch vụ để hiển thị, server join sẵn
  sessions: SpaSessions,
  unit_price: SpaMoney,
});
export type SpaPackageService = z.infer<typeof SpaPackageService>;

export const SpaPackageProduct = z.object({
  package_id: z.string(),
  product_id: z.string(),
  product_name: z.string().optional(),
  qty: z.number().int().min(0),
  unit_price: SpaMoney,
});
export type SpaPackageProduct = z.infer<typeof SpaPackageProduct>;

export const SpaPackage = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  scope: SpaPackageScope.nullable(),
  face_value: SpaMoney,
  discount: SpaMoney,
  sale_price: SpaMoney,
  validity_days: z.number().int().nullable(),
  unlimited: z.number().int().min(0).max(1),
  /** Nhịp buổi: 7 = mỗi tuần một buổi. NULL = gói không quy định phác đồ. */
  session_gap_days: z.number().int().nullable(),
  /** Phải dùng hết trong bao nhiêu ngày kể từ ngày phát hành thẻ. */
  finish_within_days: z.number().int().nullable(),
  note: z.string().nullable(),
  status: z.enum(['active', 'blocked']),
  created_at: z.string(),
  /** Tổng buổi của gói = Σ sessions. 0 khi unlimited. */
  total_sessions: SpaSessions.optional(),
  services: z.array(SpaPackageService).optional(),
  products: z.array(SpaPackageProduct).optional(),
});
export type SpaPackage = z.infer<typeof SpaPackage>;

export const SpaPackageInput = z.object({
  name: z.string().min(1, 'Tên gói không được để trống.'),
  code: z.string().optional(),
  scope: SpaPackageScope.nullish(),
  face_value: SpaMoney.min(0),
  discount: SpaMoney.min(0).optional(),
  sale_price: SpaMoney.min(0),
  validity_days: z.number().int().min(0).nullish(),
  unlimited: z.boolean().optional(),
  session_gap_days: z.number().int().min(0).nullish(),
  finish_within_days: z.number().int().min(0).nullish(),
  note: z.string().nullish(),
  status: z.enum(['active', 'blocked']).optional(),
  services: z
    .array(z.object({ service_id: z.string().min(1), sessions: SpaSessions, unit_price: SpaMoney.min(0) }))
    .optional(),
  products: z
    .array(z.object({ product_id: z.string().min(1), qty: z.number().int().min(0), unit_price: SpaMoney.min(0) }))
    .optional(),
});
export type SpaPackageInput = z.infer<typeof SpaPackageInput>;

/** PATCH /packages/:id — mọi trường tuỳ chọn, chỉ ghi khoá được gửi lên. */
export const SpaPackagePatch = SpaPackageInput.partial();
export type SpaPackagePatch = z.infer<typeof SpaPackagePatch>;

// ---------------------------------------------------------------------------
// Thẻ liệu trình đã phát hành
// ---------------------------------------------------------------------------

export const SpaCardItem = z.object({
  id: z.string(),
  card_id: z.string(),
  service_id: z.string(),
  service_name: z.string().optional(),
  /** Tổng buổi. 0 = unlimited, không có trần. */
  total: SpaSessions,
  used: SpaSessions,
  /** total - used, null khi unlimited (không đếm được). */
  remaining: z.number().int().nullable().optional(),
  legacy_code: z.string().nullable(),
});
export type SpaCardItem = z.infer<typeof SpaCardItem>;

export const SpaCardUsage = z.object({
  id: z.string(),
  card_item_id: z.string(),
  order_id: z.string(),
  staff_id: z.string().nullable(),
  staff_name: z.string().nullable().optional(),
  service_name: z.string().nullable().optional(),
  order_code: z.string().nullable().optional(),
  seq: z.number().int(),
  note: z.string().nullable(),
  used_at: z.string(),
  voided_at: z.string().nullable(),
  voided_by: z.string().nullable(),
  void_reason: z.string().nullable(),
  /** Cách buổi trước bao nhiêu ngày (chỉ tính các buổi chưa huỷ). null = buổi đầu tiên. */
  gap_days: z.number().int().nullable().optional(),
});
export type SpaCardUsage = z.infer<typeof SpaCardUsage>;

export const SpaCard = z.object({
  id: z.string(),
  code: z.string(),
  customer_id: z.string(),
  customer_name: z.string().nullable().optional(),
  customer_phone: z.string().nullable().optional(),
  package_id: z.string(),
  package_name: z.string().nullable().optional(),
  order_id: z.string().nullable(),
  order_code: z.string().nullable().optional(),
  value: SpaMoney,
  paid: SpaMoney,
  expires_at: z.string().nullable(),
  status: SpaCardStatus,
  note: z.string().nullable(),
  created_at: z.string(),
  unlimited: z.number().int().min(0).max(1).optional(),
  total_sessions: SpaSessions.optional(),
  used_sessions: SpaSessions.optional(),
  /** Buổi còn lại. null khi unlimited: không đếm được, đừng coi là 0. */
  remaining_sessions: z.number().int().nullable().optional(),
  /** Tiền đã thu nhưng chưa trả dịch vụ = value × còn lại / tổng. null khi unlimited. */
  unused_value: SpaMoney.nullable().optional(),
  /** Số ngày kể từ ngày phát hành thẻ — thẻ treo càng lâu càng rủi ro. */
  age_days: z.number().int().optional(),
  /** Số ngày kể từ buổi gần nhất. null khi chưa dùng buổi nào. */
  days_since_last_use: z.number().int().nullable().optional(),
  session_gap_days: z.number().int().nullable().optional(),
  finish_within_days: z.number().int().nullable().optional(),
});
export type SpaCard = z.infer<typeof SpaCard>;

/** GET /cards/:id — thẻ kèm dịch vụ bên trong và toàn bộ lịch sử buổi. */
export const SpaCardDetail = SpaCard.extend({
  items: z.array(SpaCardItem),
  usages: z.array(SpaCardUsage),
  /** Nhịp buổi thực tế, tính từ lịch sử. */
  rhythm: z.object({
    /** Số ngày từ lúc mua thẻ tới buổi đầu tiên. null = chưa dùng buổi nào. */
    days_to_first: z.number().int().nullable(),
    /** Giãn cách trung bình giữa các buổi, ngày. null khi có dưới 2 buổi. */
    avg_gap_days: z.number().nullable(),
    /** Tổng thời gian dùng hết: buổi đầu → buổi cuối, ngày. null khi có dưới 2 buổi. */
    span_days: z.number().int().nullable(),
    /** Nhịp gói quy định (spa_package.session_gap_days) để đối chiếu. */
    planned_gap_days: z.number().int().nullable(),
    /** Dự kiến còn bao nhiêu ngày nữa mới dùng hết, theo nhịp thực tế. null khi không suy ra được. */
    projected_days_left: z.number().int().nullable(),
  }),
});
export type SpaCardDetail = z.infer<typeof SpaCardDetail>;

export const SpaCardListQuery = z.object({
  customer_id: z.string().optional(),
  status: SpaCardStatus.optional(),
  /** 'con' = còn buổi chưa dùng (gồm cả unlimited), 'het' = đã dùng hết. */
  remaining: z.enum(['con', 'het']).optional(),
  q: z.string().optional(),
  /** Mặc định 'risk': treo nhiều tiền và treo lâu lên trước, không phải theo ngày tạo. */
  sort: z.enum(['risk', 'created', 'value', 'age']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  size: z.coerce.number().int().min(1).max(200).optional(),
});
export type SpaCardListQuery = z.infer<typeof SpaCardListQuery>;

export const SpaCardList = z.object({
  items: z.array(SpaCard),
  total: z.number().int(),
  page: z.number().int(),
  size: z.number().int(),
  /** Tổng tiền đã thu chưa trả dịch vụ của chính bộ lọc đang xem. */
  unused_value_total: SpaMoney,
  /** Số thẻ unlimited trong bộ lọc — không quy đổi ra tiền được. */
  unlimited_count: z.number().int(),
});
export type SpaCardList = z.infer<typeof SpaCardList>;

/** POST /cards/:id/use — trừ một hoặc nhiều buổi trong cùng một transaction. */
export const SpaCardUseInput = z.object({
  items: z
    .array(
      z.object({
        card_item_id: z.string().min(1, 'Thiếu dịch vụ cần trừ buổi.'),
        staff_id: z.string().min(1, 'Phải ghi KTV thực hiện buổi này.'),
        note: z.string().nullish(),
      }),
    )
    .min(1, 'Phải chọn ít nhất một dịch vụ để trừ buổi.'),
  appointment_id: z.string().nullish(),
  used_at: z.string().nullish(),
});
export type SpaCardUseInput = z.infer<typeof SpaCardUseInput>;

export const SpaCardUseResult = z.object({
  order_id: z.string(),
  order_code: z.string(),
  usages: z.array(z.object({ id: z.string(), card_item_id: z.string(), seq: z.number().int() })),
  card_status: SpaCardStatus,
});
export type SpaCardUseResult = z.infer<typeof SpaCardUseResult>;

export const SpaCardVoidInput = z.object({
  reason: z.string().min(1, 'Huỷ một buổi đã trừ phải ghi lý do.'),
});
export type SpaCardVoidInput = z.infer<typeof SpaCardVoidInput>;

export const SpaCardExtendInput = z.object({
  expires_at: z.string().nullable(),
  reason: z.string().nullish(),
});
export type SpaCardExtendInput = z.infer<typeof SpaCardExtendInput>;

export const SpaCardRevokeInput = z.object({
  reason: z.string().min(1, 'Thu hồi thẻ phải ghi lý do.'),
});
export type SpaCardRevokeInput = z.infer<typeof SpaCardRevokeInput>;

/**
 * GET /cards/unused-value — tiền đã thu nhưng chưa trả dịch vụ.
 * Thẻ unlimited không quy đổi được ra buổi nên tách riêng, không cộng 0 vào tổng.
 */
export const SpaCardUnusedValue = z.object({
  /** Σ value × (buổi còn lại / tổng buổi) của thẻ active đếm được buổi. */
  total: SpaMoney,
  card_count: z.number().int(),
  session_count: z.number().int(),
  unlimited: z.object({
    card_count: z.number().int(),
    /** Tổng tiền đã thu của các thẻ unlimited — KHÔNG cộng vào `total`. */
    value: SpaMoney,
    reason: z.string(),
  }),
  by_card: z.array(
    z.object({
      card_id: z.string(),
      code: z.string(),
      customer_id: z.string(),
      customer_name: z.string().nullable(),
      value: SpaMoney,
      unused_value: SpaMoney.nullable(),
      remaining_sessions: z.number().int().nullable(),
      total_sessions: z.number().int(),
      age_days: z.number().int(),
    }),
  ),
});
export type SpaCardUnusedValue = z.infer<typeof SpaCardUnusedValue>;

// ---------------------------------------------------------------------------
// Thẻ trả trước (ví khách)
// ---------------------------------------------------------------------------

export const SpaPrepaidValue = z.object({
  id: z.string(),
  name: z.string(),
  face_value: SpaMoney,
  sale_price: SpaMoney,
  validity_days: z.number().int().nullable(),
  status: z.enum(['active', 'blocked']),
});
export type SpaPrepaidValue = z.infer<typeof SpaPrepaidValue>;

export const SpaPrepaidValueInput = z.object({
  name: z.string().min(1, 'Tên mệnh giá không được để trống.'),
  face_value: SpaMoney.min(0),
  sale_price: SpaMoney.min(0),
  validity_days: z.number().int().min(0).nullish(),
  status: z.enum(['active', 'blocked']).optional(),
});
export type SpaPrepaidValueInput = z.infer<typeof SpaPrepaidValueInput>;

export const SpaPrepaidCard = z.object({
  id: z.string(),
  code: z.string(),
  customer_id: z.string(),
  customer_name: z.string().nullable().optional(),
  value_id: z.string(),
  value_name: z.string().nullable().optional(),
  order_id: z.string().nullable(),
  face_value: SpaMoney,
  paid: SpaMoney,
  /** Số dư khả dụng. Không bao giờ âm. */
  balance: SpaMoney,
  expires_at: z.string().nullable(),
  status: SpaPrepaidCardStatus,
  created_at: z.string(),
});
export type SpaPrepaidCard = z.infer<typeof SpaPrepaidCard>;

export const SpaPrepaidCardInput = z.object({
  customer_id: z.string().min(1, 'Phải chọn khách hàng.'),
  value_id: z.string().min(1, 'Phải chọn mệnh giá.'),
  order_id: z.string().nullish(),
  /** Tiền khách trả. Mặc định = sale_price của mệnh giá. */
  paid: SpaMoney.min(0).optional(),
});
export type SpaPrepaidCardInput = z.infer<typeof SpaPrepaidCardInput>;

export const SpaPrepaidTxn = z.object({
  id: z.string(),
  card_id: z.string(),
  /** Âm = tiêu, dương = nạp/hoàn. */
  amount: SpaMoney,
  order_id: z.string().nullable(),
  order_code: z.string().nullable().optional(),
  note: z.string().nullable(),
  created_by: z.string().nullable(),
  created_at: z.string(),
  /** Số dư sau giao dịch này, server tính sẵn để khỏi cộng dồn ở web. */
  balance_after: SpaMoney.optional(),
});
export type SpaPrepaidTxn = z.infer<typeof SpaPrepaidTxn>;
