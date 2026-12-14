// Lenxy SMP — lát cắt Kho. Dùng chung giữa apps/server và apps/web.
// Quy ước: tên trường giữ nguyên snake_case như docs/lenxy-smp/02-data-model.md và 03-api-spec.md
// để payload API đọc thẳng được so với tài liệu; mọi export mang tiền tố Spa.
import { z } from 'zod';
import { SpaStockDocKind } from './enums.js';

/** Kho vật lý. `kind` NULL = kho dùng chung cho cả hàng bán lẫn vật tư tiêu hao. */
export const SpaWarehouse = z.object({
  id: z.string(),
  name: z.string(),
  branch_id: z.string().nullable(),
  kind: z.enum(['ban', 'tieu_hao']).nullable(),
  active: z.number().int(),
});
export type SpaWarehouse = z.infer<typeof SpaWarehouse>;

/** Tình trạng tồn của một mã trong một kho. Dùng cho cột đầu bảng kho. */
export const SpaStockState = z.enum(['am', 'het', 'binh_thuong']);
export type SpaStockState = z.infer<typeof SpaStockState>;

/**
 * Một dòng tồn kho. `qty` luôn theo `base_unit` và luôn bằng
 * `opening_qty + Σ spa_stock_move.qty` (bất biến mục 9.4).
 * `qty_sub` là cùng con số quy ra đơn vị phụ: `qty_sub = qty * sub_ratio`.
 */
export const SpaStock = z.object({
  warehouse_id: z.string(),
  warehouse_name: z.string().nullable(),
  product_id: z.string(),
  product_code: z.string().nullable(),
  product_name: z.string().nullable(),
  /** Ảnh bìa sản phẩm; route gắn sau khi đọc (catalog/images.ts). */
  cover_url: z.string().nullable().optional(),
  base_unit: z.string().nullable(),
  sub_unit: z.string().nullable(),
  sub_ratio: z.number().nullable(),
  opening_qty: z.number(),
  qty: z.number(),
  qty_sub: z.number().nullable(),
  state: SpaStockState,
  /** Giá nhập gần nhất (VND/base_unit). null = chưa từng có phiếu nhập ghi giá. */
  cost_price: z.number().int().nullable(),
  /** qty * cost_price. null khi thiếu giá nhập — không được thay bằng 0. */
  value: z.number().int().nullable(),
});
export type SpaStock = z.infer<typeof SpaStock>;

/** Dải tổng quan của màn kho. `value` null = chưa tính được, kèm `value_note`. */
export const SpaStockSummary = z.object({
  product_count: z.number().int(),
  negative_count: z.number().int(),
  negative_qty: z.number(),
  zero_count: z.number().int(),
  missing_cost_count: z.number().int(),
  value: z.number().int().nullable(),
  value_note: z.string().nullable(),
});
export type SpaStockSummary = z.infer<typeof SpaStockSummary>;

export const SpaStockList = z.object({
  items: z.array(SpaStock),
  total: z.number().int(),
  summary: SpaStockSummary,
  warehouses: z.array(SpaWarehouse),
});
export type SpaStockList = z.infer<typeof SpaStockList>;

export const SpaStockListQuery = z.object({
  warehouse_id: z.string().optional(),
  /** '1' | 'true' → chỉ lấy mã đang âm. */
  negative_only: z.union([z.boolean(), z.string()]).optional(),
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
  offset: z.coerce.number().int().min(0).default(0),
});
export type SpaStockListQuery = z.infer<typeof SpaStockListQuery>;

export const SpaStockDocStatus = z.enum(['draft', 'posted', 'void']);
export type SpaStockDocStatus = z.infer<typeof SpaStockDocStatus>;

export const SpaStockDocLine = z.object({
  id: z.string(),
  doc_id: z.string(),
  product_id: z.string(),
  product_code: z.string().nullable(),
  product_name: z.string().nullable(),
  qty: z.number(),
  unit: z.string(),
  unit_cost: z.number().int().nullable(),
  /** Số lượng đã quy về base_unit: `qty_base = qty / sub_ratio` khi nhập theo đơn vị phụ. */
  qty_base: z.number(),
});
export type SpaStockDocLine = z.infer<typeof SpaStockDocLine>;

export const SpaStockDoc = z.object({
  id: z.string(),
  code: z.string(),
  kind: SpaStockDocKind,
  warehouse_id: z.string(),
  warehouse_name: z.string().nullable(),
  partner: z.string().nullable(),
  status: SpaStockDocStatus,
  note: z.string().nullable(),
  created_by: z.string(),
  created_by_name: z.string().nullable(),
  posted_at: z.string().nullable(),
  voided_at: z.string().nullable(),
  void_reason: z.string().nullable(),
  created_at: z.string(),
  lines: z.array(SpaStockDocLine),
});
export type SpaStockDoc = z.infer<typeof SpaStockDoc>;

export const SpaStockDocLineInput = z.object({
  product_id: z.string().min(1),
  qty: z.number().refine((v) => v !== 0, 'Số lượng phải khác 0.'),
  unit: z.string().min(1),
  unit_cost: z.number().int().min(0).nullable().optional(),
});
export type SpaStockDocLineInput = z.infer<typeof SpaStockDocLineInput>;

export const SpaStockDocInput = z.object({
  kind: SpaStockDocKind,
  warehouse_id: z.string().min(1),
  partner: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  created_by: z.string().nullable().optional(),
  /** true = ghi sổ ngay sau khi tạo (tạo rồi post trong cùng transaction). */
  post: z.boolean().optional(),
  lines: z.array(SpaStockDocLineInput).min(1, 'Phiếu phải có ít nhất một dòng.'),
});
export type SpaStockDocInput = z.infer<typeof SpaStockDocInput>;

/** Bản ghi sổ cái tồn kho. Chỉ ghi thêm: không sửa, không xoá. */
export const SpaStockMove = z.object({
  id: z.string(),
  warehouse_id: z.string(),
  warehouse_name: z.string().nullable(),
  product_id: z.string(),
  product_code: z.string().nullable(),
  product_name: z.string().nullable(),
  qty: z.number(),
  unit: z.string(),
  ref_kind: z.enum(['stock_doc', 'order', 'service_usage', 'adjust', 'migration']),
  ref_id: z.string(),
  ref_code: z.string().nullable(),
  note: z.string().nullable(),
  created_at: z.string(),
});
export type SpaStockMove = z.infer<typeof SpaStockMove>;

export const SpaStockMoveQuery = z.object({
  product_id: z.string().optional(),
  warehouse_id: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
  offset: z.coerce.number().int().min(0).default(0),
});
export type SpaStockMoveQuery = z.infer<typeof SpaStockMoveQuery>;
