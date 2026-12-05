// Sản phẩm & dịch vụ: dữ liệu nằm trong second brain (thư mục markdown), không nằm trong SQLite.
// Mỗi sản phẩm là một thư mục <brain>/san-pham/<slug>/ có index.md (frontmatter YAML + nội dung bán hàng)
// và các file .md khác tuỳ ý (faq.md, xu-ly-tu-choi.md…). Mẫu theo loại nằm ở <brain>/san-pham/_mau/<loai>.md.
import { z } from 'zod';

/** dang-ban, sap-mo: bot được dùng để tư vấn. tam-dung, ngung: chỉ hiện trong app. */
export const PRODUCT_STATUSES = ['dang-ban', 'sap-mo', 'tam-dung', 'ngung'] as const;
export const productStatusSchema = z.enum(PRODUCT_STATUSES);
export type ProductStatus = z.infer<typeof productStatusSchema>;
export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  'dang-ban': 'Đang bán',
  'sap-mo': 'Sắp mở',
  'tam-dung': 'Tạm dừng',
  ngung: 'Ngừng bán',
};
/** Trạng thái bot được dùng khi tư vấn. */
export const PRODUCT_BOT_STATUSES: readonly ProductStatus[] = ['dang-ban', 'sap-mo'];

/** Nhãn mặc định cho các loại có sẵn. Loại khác lấy từ `nhan_loai` trong file, hoặc hiện nguyên mã. */
export const PRODUCT_TYPE_LABEL: Record<string, string> = {
  'phan-mem': 'Phần mềm',
  'khoa-hoc': 'Khoá học',
  coaching: 'Coaching',
  'dich-vu': 'Dịch vụ',
  'hang-hoa': 'Hàng hoá',
};

/** Tiền tệ của giá sản phẩm (frontmatter `tien_te`). Mặc định VND. */
export const PRODUCT_CURRENCIES = ['VND', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'JPY', 'SGD'] as const;
export type ProductCurrency = (typeof PRODUCT_CURRENCIES)[number];

/** Một nơi bán sản phẩm (frontmatter `cua_hang: { amazon: url, shopify: url }`). */
export const productShopSchema = z.object({ ten: z.string(), url: z.string() });
export type ProductShop = z.infer<typeof productShopSchema>;

export const productPackageSchema = z.object({
  ten: z.string(),
  gia: z.number().nullable(),
  moTa: z.string().nullable(),
});
export type ProductPackage = z.infer<typeof productPackageSchema>;

/** Một file .md khác index.md trong thư mục sản phẩm. */
export const productDocSchema = z.object({
  file: z.string(),
  /** H1 đầu tiên của file, không có thì tên file. */
  title: z.string(),
  content: z.string(),
});
export type ProductDoc = z.infer<typeof productDocSchema>;

export const productSummarySchema = z.object({
  /** Tên thư mục, dùng làm mã. */
  slug: z.string(),
  ten: z.string(),
  loai: z.string(),
  nhanLoai: z.string(),
  trangThai: productStatusSchema,
  gia: z.number().nullable(),
  giaGoc: z.number().nullable(),
  donVi: z.string().nullable(),
  moTaNgan: z.string().nullable(),
  doiTuong: z.string().nullable(),
  link: z.string().nullable(),
  /** Brand sở hữu sản phẩm (frontmatter `brand`, mã brand trong hồ sơ Marketing). null = chưa gắn brand. */
  brandId: z.string().nullable(),
  tienTe: z.enum(PRODUCT_CURRENCIES),
  cuaHang: z.array(productShopSchema),
  tags: z.array(z.string()),
  thuTu: z.number().nullable(),
  /** Số file tài liệu thêm (ngoài index.md). */
  docCount: z.number().int(),
  /** URL ảnh bìa (/api/products/<slug>/anh/<file>?v=<mtime>) hoặc null. */
  anh: z.string().nullable(),
  updatedAt: z.string(),
  /** Lỗi nhẹ khi đọc (thiếu tên, trạng thái lạ…). Sản phẩm vẫn hiện. */
  warnings: z.array(z.string()),
});
export type ProductSummary = z.infer<typeof productSummarySchema>;

export const productSchema = productSummarySchema.extend({
  /** Khoá `thong_tin` trong frontmatter: nhãn tự do → giá trị (đã đổi sang chuỗi). */
  thongTin: z.record(z.string(), z.string()),
  goi: z.array(productPackageSchema),
  /** Nội dung index.md sau frontmatter. */
  body: z.string(),
  docs: z.array(productDocSchema),
  /** Toàn bộ index.md, để sửa trong app. */
  raw: z.string(),
  /** Đường dẫn tuyệt đối tới thư mục sản phẩm. */
  dir: z.string(),
});
export type Product = z.infer<typeof productSchema>;

export const productTemplateSchema = z.object({
  loai: z.string(),
  nhanLoai: z.string(),
  file: z.string(),
});
export type ProductTemplate = z.infer<typeof productTemplateSchema>;

export const productListResponseSchema = z.object({
  /** Thư mục <brain>/san-pham tuyệt đối. */
  dir: z.string(),
  products: z.array(productSummarySchema),
  templates: z.array(productTemplateSchema),
  /** Thư mục có nhưng không đọc được index.md (YAML hỏng…). */
  errors: z.array(z.object({ slug: z.string(), error: z.string() })),
});
export type ProductListResponse = z.infer<typeof productListResponseSchema>;

export const createProductRequestSchema = z.object({
  ten: z.string().trim().min(1, 'Nhập tên sản phẩm').max(150),
  loai: z.string().trim().regex(/^[a-z0-9-]{1,40}$/, 'Loại không hợp lệ'),
});
export type CreateProductRequest = z.infer<typeof createProductRequestSchema>;

export const saveProductRequestSchema = z.object({
  raw: z.string().min(1).max(200_000),
});
export type SaveProductRequest = z.infer<typeof saveProductRequestSchema>;

/** Việc tạo ảnh bìa bằng Codex của một sản phẩm (giữ trong bộ nhớ server, mất khi khởi động lại). */
export const productCoverJobSchema = z.object({
  status: z.enum(['idle', 'running', 'done', 'error']),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  error: z.string().nullable(),
});
export type ProductCoverJob = z.infer<typeof productCoverJobSchema>;

export const generateCoverRequestSchema = z.object({
  /** Mô tả thêm của chủ (ví dụ "có hình ly cà phê"). Tuỳ chọn. */
  ghiChu: z.string().trim().max(500).optional(),
});
export type GenerateCoverRequest = z.infer<typeof generateCoverRequestSchema>;

export const productKnowledgeResponseSchema = z.object({
  /** Khối markdown bot đọc: các sản phẩm đang bán/sắp mở. */
  text: z.string(),
  count: z.number().int(),
  chars: z.number().int(),
  truncated: z.boolean(),
});
export type ProductKnowledgeResponse = z.infer<typeof productKnowledgeResponseSchema>;
