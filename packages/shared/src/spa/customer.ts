// Lenxy SMP — lát cắt Khách hàng. Hợp đồng chung giữa apps/server và apps/web.
// Bảng: spa_customer, spa_medical_record, spa_customer_group, spa_customer_source,
// spa_tag, spa_customer_tag, spa_photo (migrations/061_spa_customer.sql).
// Quy ước: mọi export mang tiền tố Spa. Tiền là số nguyên VND, thời gian là TEXT ISO 8601.
import { z } from 'zod';

/** Giới tính theo đúng CHECK của cột spa_customer.gender. */
export const SpaGender = z.enum(['nam', 'nu', 'khac']);
export type SpaGender = z.infer<typeof SpaGender>;

/**
 * Chuẩn hoá số điện thoại Việt Nam trước khi so trùng và trước khi ghi xuống DB.
 * Bỏ khoảng trắng, dấu chấm, gạch nối, ngoặc; `+84`/`84` đầu số → `0`.
 * Dùng chung cho cả server (chống trùng) và web (kiểm tại ô nhập).
 */
export function spaNormPhone(raw: string | null | undefined): string {
  let t = String(raw ?? '').replace(/[\s.()\-_]/g, '');
  if (t.startsWith('+')) t = t.slice(1);
  if (t.startsWith('84') && t.length >= 10) t = '0' + t.slice(2);
  t = t.replace(/\D/g, '');
  // Số cũ 9 chữ số không có số 0 đứng đầu (ví dụ nhập "912345678").
  if (t.length === 9 && !t.startsWith('0')) t = '0' + t;
  return t;
}

/** Số di động/cố định VN hợp lệ sau khi chuẩn hoá: 10 số bắt đầu bằng 0 (cố định cũ còn 11 số). */
export function spaIsValidPhone(raw: string | null | undefined): boolean {
  const t = spaNormPhone(raw);
  return /^0\d{9,10}$/.test(t);
}

export const SpaPhone = z
  .string()
  .trim()
  .min(1)
  .refine(spaIsValidPhone, { message: 'Số điện thoại không hợp lệ.' });

// ---------- danh mục ----------

export const SpaCustomerGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  sort: z.number().int().nullable().optional(),
});
export type SpaCustomerGroup = z.infer<typeof SpaCustomerGroupSchema>;

export const SpaCustomerSourceSchema = z.object({
  id: z.string(),
  name: z.string(),
  sort: z.number().int().nullable().optional(),
});
export type SpaCustomerSource = z.infer<typeof SpaCustomerSourceSchema>;

export const SpaTagSchema = z.object({ id: z.string(), name: z.string() });
export type SpaTag = z.infer<typeof SpaTagSchema>;

// ---------- hồ sơ khách ----------

const nullableText = z.string().nullable().optional();

/** Một hàng spa_customer, trả nguyên snake_case như trong DB. */
export const SpaCustomerSchema = z.object({
  id: z.string(),
  code: z.string(),
  code2: nullableText,
  full_name: z.string(),
  phone: z.string(),
  email: nullableText,
  gender: SpaGender.nullable().optional(),
  birthday: nullableText,
  job: nullableText,
  facebook: nullableText,
  nationality: nullableText,
  id_number: nullableText,
  tax_code: nullableText,
  address: nullableText,
  province: nullableText,
  district: nullableText,
  ward: nullableText,
  branch_id: nullableText,
  group_id: nullableText,
  source_id: nullableText,
  referrer_code: nullableText,
  owner_staff_id: nullableText,
  contact_staff_id: nullableText,
  bank_holder: nullableText,
  bank_name: nullableText,
  bank_account: nullableText,
  note: nullableText,
  legacy_id: nullableText,
  created_at: z.string(),
  updated_at: z.string(),
  deleted_at: nullableText,
  /** Nhãn gắn kèm, đọc từ spa_customer_tag. */
  tags: z.array(SpaTagSchema).optional(),
  group_name: nullableText,
  source_name: nullableText,
  owner_staff_name: nullableText,
});
export type SpaCustomer = z.infer<typeof SpaCustomerSchema>;

/**
 * Dữ liệu tạo/sửa khách. Chỉ `full_name` và `phone` bắt buộc — đúng với màn form tiệm tiến:
 * lễ tân gõ hai ô là lưu được, phần còn lại bổ sung sau.
 */
export const SpaCustomerInputSchema = z.object({
  full_name: z.string().trim().min(1, 'Chưa nhập tên khách.'),
  phone: SpaPhone,
  code2: z.string().trim().optional(),
  email: z.string().trim().optional(),
  gender: SpaGender.optional(),
  birthday: z.string().trim().optional(),
  job: z.string().trim().optional(),
  facebook: z.string().trim().optional(),
  nationality: z.string().trim().optional(),
  id_number: z.string().trim().optional(),
  tax_code: z.string().trim().optional(),
  address: z.string().trim().optional(),
  province: z.string().trim().optional(),
  district: z.string().trim().optional(),
  ward: z.string().trim().optional(),
  branch_id: z.string().trim().optional(),
  group_id: z.string().trim().optional(),
  source_id: z.string().trim().optional(),
  referrer_code: z.string().trim().optional(),
  owner_staff_id: z.string().trim().optional(),
  contact_staff_id: z.string().trim().optional(),
  bank_holder: z.string().trim().optional(),
  bank_name: z.string().trim().optional(),
  bank_account: z.string().trim().optional(),
  note: z.string().trim().optional(),
  /** Tên nhãn; nhãn chưa có thì server tự tạo trong spa_tag. */
  tags: z.array(z.string().trim().min(1)).optional(),
});
export type SpaCustomerInput = z.infer<typeof SpaCustomerInputSchema>;

/** PATCH: mọi trường đều tuỳ chọn, kể cả hai ô bắt buộc khi tạo. */
export const SpaCustomerPatchSchema = SpaCustomerInputSchema.partial();
export type SpaCustomerPatch = z.infer<typeof SpaCustomerPatchSchema>;

// ---------- bộ lọc danh sách ----------

/** Chuỗi '1'/'true'/'' từ query string → boolean. */
const boolFlag = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((v) => v === true || v === '1' || v === 'true');

const intFromQuery = (def: number, min: number, max: number) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= min ? Math.min(Math.floor(n), max) : def;
    });

/** Bộ lọc của `GET /api/spa/customers` (03-api-spec.md mục 1). */
export const SpaCustomerListQuerySchema = z.object({
  q: z.string().trim().optional(),
  group_id: z.string().trim().optional(),
  source_id: z.string().trim().optional(),
  owner_staff_id: z.string().trim().optional(),
  /** Chỉ khách còn công nợ (tổng debt các đơn chưa huỷ > 0). */
  has_debt: boolFlag,
  /** Chỉ khách không đến quá N ngày (tính từ lượt gặp gần nhất; chưa từng đến cũng tính). */
  no_visit_days: z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
    }),
  /** Chỉ khách đang có thẻ liệu trình status='active'. */
  has_active_card: boolFlag,
  /** Chỉ khách tạo trong N ngày gần đây — dùng cho chip "Khách mới 30 ngày". */
  new_days: z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
    }),
  sort: z.enum(['recent', 'name', 'spend', 'debt', 'last_visit']).optional(),
  page: intFromQuery(1, 1, 100000),
  size: intFromQuery(20, 1, 200),
});
export type SpaCustomerListQuery = z.input<typeof SpaCustomerListQuerySchema>;
export type SpaCustomerListQueryParsed = z.output<typeof SpaCustomerListQuerySchema>;

/** Việc cần làm trên mỗi hàng — cột đầu của bảng khách hàng. */
export const SpaCustomerTodo = z.enum(['thu_no', 'moi_quay_lai', 'chua_toi_han']);
export type SpaCustomerTodo = z.infer<typeof SpaCustomerTodo>;

/** Hàng trong bảng khách hàng: hồ sơ + vài số đã tổng hợp sẵn để khỏi gọi thêm API. */
export const SpaCustomerListItemSchema = SpaCustomerSchema.extend({
  debt: z.number().int(),
  total_spend: z.number().int(),
  visit_count: z.number().int(),
  last_visit_at: nullableText,
  active_card_count: z.number().int(),
  todo: SpaCustomerTodo,
});
export type SpaCustomerListItem = z.infer<typeof SpaCustomerListItemSchema>;

/** Khung phân trang chung của module: { items, total, page, size }. */
export interface SpaList<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
}

// ---------- hồ sơ 360 ----------

export const SpaCustomerCardBriefSchema = z.object({
  id: z.string(),
  code: z.string(),
  package_name: nullableText,
  status: z.string(),
  total_sessions: z.number().int(),
  used_sessions: z.number().int(),
  value: z.number().int(),
  paid: z.number().int(),
  expires_at: nullableText,
});
export type SpaCustomerCardBrief = z.infer<typeof SpaCustomerCardBriefSchema>;

export const SpaCustomerApptBriefSchema = z.object({
  id: z.string(),
  code: z.string(),
  start_at: z.string(),
  end_at: z.string(),
  status: z.string(),
  kind: z.string(),
  note: nullableText,
});
export type SpaCustomerApptBrief = z.infer<typeof SpaCustomerApptBriefSchema>;

/** `GET /customers/:id/overview` — hồ sơ 360. Mọi số tiền là VND nguyên. */
export const SpaCustomerOverviewSchema = z.object({
  customer: SpaCustomerSchema,
  total_spend: z.number().int(),
  paid_total: z.number().int(),
  debt: z.number().int(),
  order_count: z.number().int(),
  visit_count: z.number().int(),
  first_visit_at: nullableText,
  last_visit_at: nullableText,
  /** Số ngày kể từ lượt gặp gần nhất; null khi chưa từng đến. */
  days_since_visit: z.number().int().nullable(),
  avg_order_value: z.number().int(),
  session_total: z.number().int(),
  session_used: z.number().int(),
  active_cards: z.array(SpaCustomerCardBriefSchema),
  upcoming_appointments: z.array(SpaCustomerApptBriefSchema),
  prepaid_balance: z.number().int(),
  todo: SpaCustomerTodo,
  /** Phần dữ liệu lấy từ lát cắt khác chưa có bảng → số trả về là 0, không phải thật. */
  partial: z.boolean(),
});
export type SpaCustomerOverview = z.infer<typeof SpaCustomerOverviewSchema>;

// ---------- hành trình ----------

export const SpaTimelineKind = z.enum(['order', 'session', 'appointment', 'photo', 'note', 'payment']);
export type SpaTimelineKind = z.infer<typeof SpaTimelineKind>;

export const SpaTimelineItemSchema = z.object({
  id: z.string(),
  kind: SpaTimelineKind,
  at: z.string(),
  title: z.string(),
  detail: nullableText,
  amount: z.number().int().nullable().optional(),
  ref_id: nullableText,
  staff_name: nullableText,
});
export type SpaTimelineItem = z.infer<typeof SpaTimelineItemSchema>;

// ---------- hồ sơ y tế ----------

export const SpaMedicalRecordSchema = z.object({
  customer_id: z.string(),
  conditions: nullableText,
  allergies: nullableText,
  current_need: nullableText,
  consult_guidance: nullableText,
  consult_target: nullableText,
  symptoms: nullableText,
  extra: nullableText,
  updated_at: z.string(),
});
export type SpaMedicalRecord = z.infer<typeof SpaMedicalRecordSchema>;

/** PUT /customers/:id/medical — mọi ô đều tuỳ chọn, gửi gì ghi nấy. */
export const SpaMedicalRecordInputSchema = z.object({
  conditions: z.string().optional(),
  allergies: z.string().optional(),
  current_need: z.string().optional(),
  consult_guidance: z.string().optional(),
  consult_target: z.string().optional(),
  symptoms: z.string().optional(),
  extra: z.string().optional(),
});
export type SpaMedicalRecordInput = z.infer<typeof SpaMedicalRecordInputSchema>;

// ---------- ảnh trước/sau ----------

export const SpaPhotoPhase = z.enum(['truoc', 'sau']);
export type SpaPhotoPhase = z.infer<typeof SpaPhotoPhase>;

export const SpaPhotoSchema = z.object({
  id: z.string(),
  customer_id: z.string(),
  card_usage_id: nullableText,
  phase: SpaPhotoPhase.nullable().optional(),
  region: nullableText,
  url: z.string(),
  taken_at: z.string(),
  created_by: nullableText,
});
export type SpaPhoto = z.infer<typeof SpaPhotoSchema>;

export const SpaPhotoInputSchema = z.object({
  url: z.string().trim().min(1),
  phase: SpaPhotoPhase.optional(),
  region: z.string().trim().optional(),
  card_usage_id: z.string().trim().optional(),
  taken_at: z.string().trim().optional(),
});
export type SpaPhotoInput = z.infer<typeof SpaPhotoInputSchema>;

// ---------- gộp hồ sơ trùng ----------

export const SpaCustomerMergeInputSchema = z.object({
  keep_id: z.string().trim().min(1),
  merge_id: z.string().trim().min(1),
});
export type SpaCustomerMergeInput = z.infer<typeof SpaCustomerMergeInputSchema>;

export interface SpaCustomerMergeResult {
  customer: SpaCustomer;
  /** Số bản ghi đã chuyển về hồ sơ giữ lại, theo từng bảng. */
  moved: Record<string, number>;
}

/** Kết quả `GET /customers/check-phone`. */
export interface SpaPhoneCheck {
  phone: string;
  valid: boolean;
  duplicate: SpaCustomer | null;
}

/** Thân lỗi chung của module: { error: { code, message, field? } }. */
export interface SpaErrorBody {
  error: { code: string; message: string; field?: string; customer?: SpaCustomer };
}
