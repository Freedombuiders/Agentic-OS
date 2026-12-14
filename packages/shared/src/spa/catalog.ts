// Lenxy SMP — dịch vụ, sản phẩm, danh mục, nhãn hiệu, định mức vật tư, hoa hồng.
// Mọi export mang tiền tố Spa. Tiền là số nguyên VND, thời gian là chuỗi ISO.
// Payload dùng snake_case đúng như docs/lenxy-smp/03-api-spec.md và tên cột trong DB.
import { z } from 'zod';
import { SpaMoney, SpaProductKind, SpaStaffRole, SpaUnit } from './enums.js';

/** Cờ bật/tắt gửi qua query string: nhận '1'/'true' (z.coerce.boolean coi '0' là true nên không dùng được). */
export const SpaFlag = z
  .union([z.boolean(), z.string()])
  .transform((v) => v === true || v === '1' || v === 'true');

/** Trạng thái chung của một mục trong danh mục: đang bán hay đã khoá. */
export const SpaCatalogStatus = z.enum(['active', 'blocked']);
export type SpaCatalogStatus = z.infer<typeof SpaCatalogStatus>;

/** Khung trả về cho mọi danh sách có phân trang của catalog. */
export interface SpaCatalogList<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
}

// ---------- danh mục & nhãn hiệu ----------

export const SpaServiceCategory = z.object({
  id: z.string(),
  name: z.string(),
  sort: z.number().int(),
  /** Số dịch vụ đang thuộc danh mục — dùng để chặn xoá. */
  used_count: z.number().int().optional(),
});
export type SpaServiceCategory = z.infer<typeof SpaServiceCategory>;

export const SpaProductCategory = z.object({
  id: z.string(),
  name: z.string(),
  sort: z.number().int(),
  used_count: z.number().int().optional(),
});
export type SpaProductCategory = z.infer<typeof SpaProductCategory>;

export const SpaBrand = z.object({
  id: z.string(),
  name: z.string(),
  sort: z.number().int(),
  used_count: z.number().int().optional(),
});
export type SpaBrand = z.infer<typeof SpaBrand>;

/** Dùng chung cho cả 3 bảng tra cứu: chỉ có tên và thứ tự hiển thị. */
export const SpaCatalogTermInput = z.object({
  name: z.string().trim().min(1, 'Tên không được để trống.').max(120),
  sort: z.number().int().min(0).optional(),
});
export type SpaCatalogTermInput = z.infer<typeof SpaCatalogTermInput>;

export const SpaCatalogTermPatch = SpaCatalogTermInput.partial();
export type SpaCatalogTermPatch = z.infer<typeof SpaCatalogTermPatch>;

// ---------- dịch vụ ----------

export const SpaService = z.object({
  id: z.string(),
  code: z.string(),
  code2: z.string().nullable(),
  name: z.string(),
  category_id: z.string().nullable(),
  /** Tên danh mục lấy sẵn qua JOIN để bảng không phải tra thêm lượt nữa. */
  category_name: z.string().nullable(),
  price: SpaMoney,
  sale_price: SpaMoney,
  duration_min: z.number().int(),
  /** 1 = thời lượng chỉ là tạm (nạp từ hệ thống cũ), chủ phòng khám phải điền lại. */
  needs_duration: z.boolean(),
  sort: z.number().int(),
  description: z.string().nullable(),
  bookable: z.boolean(),
  status: SpaCatalogStatus,
  legacy_id: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  /** Ảnh bìa (ảnh đầu tiên) và số ảnh; route gắn thêm sau khi đọc, xem catalog/images.ts. */
  cover_url: z.string().nullable().optional(),
  image_count: z.number().int().optional(),
});
export type SpaService = z.infer<typeof SpaService>;

export const SpaServiceInput = z.object({
  name: z.string().trim().min(1, 'Tên dịch vụ không được để trống.').max(200),
  category_id: z.string().nullable().optional(),
  price: SpaMoney.min(0, 'Giá phải từ 0 trở lên.'),
  sale_price: SpaMoney.min(0).optional(),
  // Khác hệ thống cũ: bắt buộc > 0 để module lịch hẹn tính được giờ kết thúc.
  duration_min: z.number().int().min(1, 'Thời lượng phải lớn hơn 0 phút.').max(24 * 60),
  sort: z.number().int().min(0).optional(),
  description: z.string().nullable().optional(),
  bookable: z.boolean().optional(),
  status: SpaCatalogStatus.optional(),
  code2: z.string().nullable().optional(),
});
export type SpaServiceInput = z.infer<typeof SpaServiceInput>;

export const SpaServicePatch = SpaServiceInput.partial();
export type SpaServicePatch = z.infer<typeof SpaServicePatch>;

export const SpaServiceQuery = z.object({
  q: z.string().trim().optional(),
  category_id: z.string().optional(),
  status: SpaCatalogStatus.optional(),
  bookable: SpaFlag.optional(),
  /** Chỉ lấy dịch vụ còn thiếu thời lượng thật. */
  needs_duration: SpaFlag.optional(),
  /** Chỉ lấy dịch vụ chưa gắn danh mục. */
  no_category: SpaFlag.optional(),
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(200).default(50),
});
export type SpaServiceQuery = z.infer<typeof SpaServiceQuery>;

/** Hai con số của dải cảnh báo đầu màn Dịch vụ. Tính trên toàn bộ bảng, không theo trang. */
export const SpaServiceSummary = z.object({
  total: z.number().int(),
  missing_duration: z.number().int(),
  missing_category: z.number().int(),
});
export type SpaServiceSummary = z.infer<typeof SpaServiceSummary>;

export interface SpaServiceListResult extends SpaCatalogList<SpaService> {
  summary: SpaServiceSummary;
}

// ---------- định mức vật tư ----------

export const SpaServiceConsumable = z.object({
  service_id: z.string(),
  product_id: z.string(),
  product_name: z.string().nullable(),
  product_code: z.string().nullable(),
  qty: z.number(),
  unit: z.string(),
});
export type SpaServiceConsumable = z.infer<typeof SpaServiceConsumable>;

export const SpaServiceConsumableInput = z.object({
  product_id: z.string().min(1),
  qty: z.number().positive('Định mức phải lớn hơn 0.'),
  unit: SpaUnit,
});
export type SpaServiceConsumableInput = z.infer<typeof SpaServiceConsumableInput>;

/** PUT /services/:id/consumables — ghi đè toàn bộ danh sách định mức. */
export const SpaServiceConsumablePut = z.object({
  items: z.array(SpaServiceConsumableInput).max(100),
});
export type SpaServiceConsumablePut = z.infer<typeof SpaServiceConsumablePut>;

// ---------- hoa hồng ----------

export const SpaCommissionTarget = z.enum(['service', 'product', 'package']);
export type SpaCommissionTarget = z.infer<typeof SpaCommissionTarget>;

export const SpaCommissionBasis = z.enum(['tien_tour', 'phan_tram']);
export type SpaCommissionBasis = z.infer<typeof SpaCommissionBasis>;

export const SpaCommissionRule = z.object({
  id: z.string(),
  target: SpaCommissionTarget,
  target_id: z.string(),
  role: SpaStaffRole,
  basis: SpaCommissionBasis,
  /** Tiền tour trả cho 1 lượt, VND. Chỉ dùng khi basis = 'tien_tour'. */
  amount: SpaMoney,
  /** Phần trăm trên doanh thu dòng. Chỉ dùng khi basis = 'phan_tram'. */
  rate: z.number(),
});
export type SpaCommissionRule = z.infer<typeof SpaCommissionRule>;

export const SpaCommissionRuleInput = z.object({
  role: SpaStaffRole,
  basis: SpaCommissionBasis,
  amount: SpaMoney.min(0).optional(),
  rate: z.number().min(0).max(100).optional(),
});
export type SpaCommissionRuleInput = z.infer<typeof SpaCommissionRuleInput>;

/** PUT /services/:id/commission — ghi đè cấu hình hoa hồng của cả 4 vai trò. */
export const SpaCommissionPut = z.object({
  rules: z.array(SpaCommissionRuleInput).max(4),
});
export type SpaCommissionPut = z.infer<typeof SpaCommissionPut>;

// ---------- sản phẩm ----------

/**
 * Sản phẩm trả cho web. Cố ý KHÔNG có cost_price: giá nhập là dữ liệu nhạy cảm,
 * chỉ lấy qua GET /products/:id/cost với quyền product.cost.view.
 */
export const SpaProduct = z.object({
  id: z.string(),
  code: z.string(),
  sku: z.string().nullable(),
  barcode: z.string().nullable(),
  name: z.string(),
  kind: SpaProductKind,
  brand_id: z.string().nullable(),
  brand_name: z.string().nullable(),
  category_id: z.string().nullable(),
  category_name: z.string().nullable(),
  price: SpaMoney,
  sale_price: SpaMoney,
  base_unit: z.string(),
  sub_unit: z.string().nullable(),
  sub_ratio: z.number().nullable(),
  status: SpaCatalogStatus,
  legacy_id: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  /** Tồn còn lại gộp mọi kho. null khi phân hệ kho chưa chạy migration của nó. */
  stock_qty: z.number().nullable(),
  /** Ảnh bìa (ảnh đầu tiên) và số ảnh; route gắn thêm sau khi đọc, xem catalog/images.ts. */
  cover_url: z.string().nullable().optional(),
  image_count: z.number().int().optional(),
});
export type SpaProduct = z.infer<typeof SpaProduct>;

export const SpaProductInput = z.object({
  name: z.string().trim().min(1, 'Tên sản phẩm không được để trống.').max(200),
  kind: SpaProductKind,
  sku: z.string().nullable().optional(),
  barcode: z.string().nullable().optional(),
  brand_id: z.string().nullable().optional(),
  category_id: z.string().nullable().optional(),
  cost_price: SpaMoney.min(0).nullable().optional(),
  price: SpaMoney.min(0, 'Giá bán phải từ 0 trở lên.'),
  sale_price: SpaMoney.min(0).optional(),
  base_unit: SpaUnit,
  sub_unit: SpaUnit.nullable().optional(),
  sub_ratio: z.number().positive().nullable().optional(),
  status: SpaCatalogStatus.optional(),
});
export type SpaProductInput = z.infer<typeof SpaProductInput>;

export const SpaProductPatch = SpaProductInput.partial();
export type SpaProductPatch = z.infer<typeof SpaProductPatch>;

export const SpaProductQuery = z.object({
  q: z.string().trim().optional(),
  kind: SpaProductKind.optional(),
  brand_id: z.string().optional(),
  category_id: z.string().optional(),
  status: SpaCatalogStatus.optional(),
  /** Chỉ lấy sản phẩm đang âm kho — dải cảnh báo đầu màn Sản phẩm. */
  negative_only: SpaFlag.optional(),
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(200).default(50),
});
export type SpaProductQuery = z.infer<typeof SpaProductQuery>;

/** Đếm theo loại cho tab lọc + số dòng cần cảnh báo kho. */
export const SpaProductSummary = z.object({
  total: z.number().int(),
  ban: z.number().int(),
  tieu_hao: z.number().int(),
  thuoc: z.number().int(),
  negative_stock: z.number().int(),
  out_of_stock: z.number().int(),
  /** false khi bảng tồn kho chưa tồn tại, web ẩn cảnh báo kho. */
  stock_ready: z.boolean(),
});
export type SpaProductSummary = z.infer<typeof SpaProductSummary>;

export interface SpaProductListResult extends SpaCatalogList<SpaProduct> {
  summary: SpaProductSummary;
}

/** GET /products/:id/cost — endpoint riêng cho giá nhập. */
export const SpaProductCost = z.object({
  product_id: z.string(),
  cost_price: SpaMoney.nullable(),
});
export type SpaProductCost = z.infer<typeof SpaProductCost>;

// ---------- ảnh minh hoạ ----------

export const SpaCatalogImageKind = z.enum(['product', 'service']);
export type SpaCatalogImageKind = z.infer<typeof SpaCatalogImageKind>;

/** Một ảnh của sản phẩm/dịch vụ. Ảnh sort nhỏ nhất là ảnh bìa. `url` đọc qua /api/spa/media (cần đăng nhập). */
export const SpaCatalogImage = z.object({
  id: z.string(),
  owner_kind: SpaCatalogImageKind,
  owner_id: z.string(),
  url: z.string(),
  mime: z.string(),
  size_bytes: z.number().int(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  sort: z.number().int(),
  created_at: z.string(),
});
export type SpaCatalogImage = z.infer<typeof SpaCatalogImage>;

/** PUT /products/:id/images/order — thứ tự mới, đủ mọi ảnh của mục. */
export const SpaCatalogImageOrder = z.object({ ids: z.array(z.string()).min(1).max(50) });
export type SpaCatalogImageOrder = z.infer<typeof SpaCatalogImageOrder>;

/** Tối đa số ảnh cho một sản phẩm/dịch vụ và dung lượng một ảnh (byte). */
export const SPA_CATALOG_IMAGE_MAX = 12;
export const SPA_CATALOG_IMAGE_BYTES = 8 * 1024 * 1024;
