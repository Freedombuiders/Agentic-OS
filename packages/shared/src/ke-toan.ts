import { z } from 'zod';
import { BRAIN_PATHS } from './brain-layout.js';

// Phòng Kế toán (SQLite, bảng kt_* trong migrations/032_ke_toan.sql). API: /api/ke-toan/*. Kế hoạch: docs/KE-TOAN.md.
// Đây là hợp đồng chung giữa server, web và công cụ MCP — đổi gì ở đây thì đổi cả ba bên.
// Mọi số tiền là số nguyên đồng (VND), không dùng số thực.

/** Thư mục skill kế toán trong Kho kiến thức "chinh" (chỉ chủ sửa, bot chỉ đọc). */
export const KE_TOAN_BRAIN_DIR = `${BRAIN_PATHS.formulas}/ke-toan`;

// ---------- danh mục ----------

export const KT_DIRECTIONS = ['thu', 'chi'] as const;
export type KtDirection = (typeof KT_DIRECTIONS)[number];

export const KT_CATEGORIES = [
  { id: 'doanh-thu', label: 'Doanh thu', direction: 'thu' },
  { id: 'thu-khac', label: 'Thu khác', direction: 'thu' },
  { id: 'vay-von', label: 'Vay, góp vốn', direction: 'thu' },
  { id: 'luong', label: 'Lương & nhân sự', direction: 'chi' },
  { id: 'quang-cao', label: 'Quảng cáo', direction: 'chi' },
  { id: 'cong-cu', label: 'Công cụ & AI', direction: 'chi' },
  { id: 'thue-van-phong', label: 'Thuê văn phòng', direction: 'chi' },
  { id: 'gia-von', label: 'Giá vốn, đối tác', direction: 'chi' },
  { id: 'thue-phi', label: 'Thuế, phí, BHXH', direction: 'chi' },
  { id: 'chi-khac', label: 'Chi khác', direction: 'chi' },
  /** Chuyển giữa các tài khoản của mình: tính vào tiền nhưng không vào doanh thu/chi phí. */
  { id: 'chuyen-noi-bo', label: 'Chuyển nội bộ', direction: 'both' },
  { id: 'chua-phan-loai', label: 'Chưa phân loại', direction: 'both' },
] as const;
export type KtCategory = (typeof KT_CATEGORIES)[number]['id'];
export const KT_CATEGORY_IDS = KT_CATEGORIES.map((c) => c.id) as [KtCategory, ...KtCategory[]];
export const KT_CATEGORY_LABEL = Object.fromEntries(KT_CATEGORIES.map((c) => [c.id, c.label])) as Record<KtCategory, string>;
/** Không tính vào lãi lỗ (vẫn tính vào tiền). */
export const KT_NON_PNL: readonly KtCategory[] = ['chuyen-noi-bo', 'vay-von'];

/** sao-ke: sao kê ngân hàng · so-misa: sổ quỹ/sổ tiền gửi (111/112) xuất từ MISA · tay: nhập tay. */
export const KT_TX_SOURCES = ['sao-ke', 'so-misa', 'tay'] as const;
export type KtTxSource = (typeof KT_TX_SOURCES)[number];
export const KT_TX_SOURCE_LABEL: Record<KtTxSource, string> = { 'sao-ke': 'Sao kê', 'so-misa': 'Sổ MISA', tay: 'Nhập tay' };

export const KT_CADENCES = ['tuan', 'thang', 'quy', 'nam'] as const;
export type KtCadence = (typeof KT_CADENCES)[number];
export const KT_CADENCE_LABEL: Record<KtCadence, string> = { tuan: 'Hằng tuần', thang: 'Hằng tháng', quy: 'Hằng quý', nam: 'Hằng năm' };

/** 4 vai trong phòng Kế toán. Mỗi vai gán một bot GenBot (bảng bots của AIOS). */
export const KT_ROLES = ['truong', 'cong-no', 'chung-tu', 'thue'] as const;
export type KtRole = (typeof KT_ROLES)[number];
export const KT_ROLE_LABEL: Record<KtRole, string> = {
  truong: 'Kế toán trưởng',
  'cong-no': 'Công nợ',
  'chung-tu': 'Chứng từ & sổ',
  thue: 'Thuế',
};

export const KT_RISK_LEVELS = ['cao', 'vua', 'thap', 'thong-tin'] as const;
export type KtRiskLevel = (typeof KT_RISK_LEVELS)[number];
export const KT_RISK_LEVEL_LABEL: Record<KtRiskLevel, string> = { cao: 'Cao', vua: 'Vừa', thap: 'Thấp', 'thong-tin': 'Thông tin' };

export const KT_AGING_BUCKETS = ['trong-han', '1-30', '31-60', '61-90', 'tren-90'] as const;
export type KtAgingBucket = (typeof KT_AGING_BUCKETS)[number];
export const KT_AGING_LABEL: Record<KtAgingBucket, string> = {
  'trong-han': 'Trong hạn',
  '1-30': '1–30 ngày',
  '31-60': '31–60 ngày',
  '61-90': '61–90 ngày',
  'tren-90': 'Trên 90 ngày',
};

export const KT_REMINDER_STATUSES = ['nhap', 'da-chuyen', 'bo-qua'] as const;
export type KtReminderStatus = (typeof KT_REMINDER_STATUSES)[number];
export const KT_REMINDER_STATUS_LABEL: Record<KtReminderStatus, string> = { nhap: 'Nháp', 'da-chuyen': 'Đã chuyển sang Chăm sóc Zalo', 'bo-qua': 'Bỏ qua' };

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const dayOrEmpty = z.union([day, z.literal('')]);
const vnd = z.number().int('Số tiền là số nguyên đồng');

// ---------- cài đặt ----------

export const ktSettingsSchema = z.object({
  entityName: z.string().trim().max(200).default(''),
  /** Chế độ kế toán: TT133 (doanh nghiệp nhỏ), TT200 (hoặc chế độ thay thế), hộ kinh doanh. */
  regime: z.enum(['tt133', 'tt200', 'ho-kinh-doanh']).default('tt133'),
  vatPeriod: z.enum(['thang', 'quy']).default('quy'),
  /** Ngưỡng tiền an toàn; 0 = chưa đặt (không cảnh báo theo ngưỡng). */
  safeCashVnd: vnd.min(0).default(0),
  /** Số dư tiền (tiền mặt + ngân hàng) vào cuối ngày openingDate. null = chưa nhập. */
  openingCashVnd: vnd.nullable().default(null),
  openingDate: dayOrEmpty.default(''),
  /** id bảng bots của AIOS cho từng vai; '' = chưa chọn. */
  bots: z
    .object({ truong: z.string().default(''), 'cong-no': z.string().default(''), 'chung-tu': z.string().default(''), thue: z.string().default('') })
    .default({ truong: '', 'cong-no': '', 'chung-tu': '', thue: '' }),
});
export type KtSettings = z.infer<typeof ktSettingsSchema>;
export const KT_SETTINGS_DEFAULT: KtSettings = ktSettingsSchema.parse({});

// ---------- khoản thu/chi định kỳ (lương, thuê…) — dùng cho dự báo dòng tiền và phải trả ----------

export const ktRecurringInputSchema = z.object({
  label: z.string().trim().min(1, 'Nhập tên khoản').max(200),
  direction: z.enum(KT_DIRECTIONS).default('chi'),
  category: z.enum(KT_CATEGORY_IDS).default('chi-khac'),
  amountVnd: vnd.positive('Số tiền phải lớn hơn 0'),
  cadence: z.enum(KT_CADENCES).default('thang'),
  /** Ngày trong tháng (tháng/quý/năm) hoặc thứ trong tuần 1=Thứ hai…7=Chủ nhật (tuần). */
  day: z.number().int().min(1).max(31).default(1),
  startDate: dayOrEmpty.default(''),
  endDate: dayOrEmpty.default(''),
  active: z.boolean().default(true),
});
export type KtRecurringInput = z.infer<typeof ktRecurringInputSchema>;
export interface KtRecurring extends KtRecurringInput {
  id: number;
  createdAt: string;
}

// ---------- sổ thu chi ----------

export const ktTransactionInputSchema = z.object({
  date: day,
  direction: z.enum(KT_DIRECTIONS),
  amountVnd: vnd.positive('Số tiền phải lớn hơn 0'),
  category: z.enum(KT_CATEGORY_IDS).default('chua-phan-loai'),
  counterparty: z.string().trim().max(300).default(''),
  description: z.string().trim().max(1000).default(''),
  docNo: z.string().trim().max(100).default(''),
  /** Tài khoản đối ứng nếu có (vd 6422, 131). */
  account: z.string().trim().max(20).default(''),
});
export type KtTransactionInput = z.infer<typeof ktTransactionInputSchema>;
export const ktTransactionPatchSchema = ktTransactionInputSchema.pick({ category: true, counterparty: true, description: true, account: true }).partial();
export type KtTransactionPatch = z.infer<typeof ktTransactionPatchSchema>;

export interface KtTransaction extends KtTransactionInput {
  id: number;
  source: KtTxSource;
  importId: number | null;
  /** Khớp với một đợt thanh toán CRM (tiền khách trả) — để không tính doanh thu hai lần. */
  crmPaymentId: number | null;
  createdAt: string;
}

export const ktTransactionQuerySchema = z.object({
  from: dayOrEmpty.optional(),
  to: dayOrEmpty.optional(),
  direction: z.enum(KT_DIRECTIONS).optional(),
  category: z.enum(KT_CATEGORY_IDS).optional(),
  q: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
export type KtTransactionQuery = z.infer<typeof ktTransactionQuerySchema>;
export interface KtTransactionList {
  items: KtTransaction[];
  total: number;
  sumThuVnd: number;
  sumChiVnd: number;
}

// ---------- nhập file (Excel .xlsx / .csv) ----------

/** Chỉ số cột (0-based) trong hàng tiêu đề. Có amount (một cột có dấu) HOẶC inflow/outflow (hai cột). */
export const ktImportMappingSchema = z.object({
  date: z.number().int().min(0),
  description: z.number().int().min(0).nullable().default(null),
  amount: z.number().int().min(0).nullable().default(null),
  inflow: z.number().int().min(0).nullable().default(null),
  outflow: z.number().int().min(0).nullable().default(null),
  counterparty: z.number().int().min(0).nullable().default(null),
  docNo: z.number().int().min(0).nullable().default(null),
  account: z.number().int().min(0).nullable().default(null),
});
export type KtImportMapping = z.infer<typeof ktImportMappingSchema>;

export interface KtImportPreview {
  /** Mã tạm của file đã tải lên (giữ 1 giờ), dùng cho bước commit. */
  token: string;
  fileName: string;
  sheets: string[];
  sheet: string;
  /** Chỉ số hàng tiêu đề (0-based) đoán được. */
  headerRow: number;
  columns: string[];
  /** Tối đa 8 hàng dữ liệu sau hàng tiêu đề, đã đổi sang chuỗi. */
  sample: string[][];
  /** null khi không đoán được cột ngày hoặc cột tiền. */
  mapping: KtImportMapping | null;
  source: Exclude<KtTxSource, 'tay'>;
  warnings: string[];
}

export const ktImportCommitSchema = z.object({
  token: z.string().min(1).max(100),
  sheet: z.string().max(200).default(''),
  headerRow: z.number().int().min(0),
  mapping: ktImportMappingSchema,
  source: z.enum(['sao-ke', 'so-misa']),
});
export type KtImportCommit = z.infer<typeof ktImportCommitSchema>;

export interface KtImportResult {
  importId: number;
  added: number;
  duplicates: number;
  skipped: number;
  matchedCrm: number;
  errors: string[];
}

export interface KtImport {
  id: number;
  fileName: string;
  source: Exclude<KtTxSource, 'tay'>;
  rows: number;
  added: number;
  dateFrom: string | null;
  dateTo: string | null;
  createdAt: string;
}

// ---------- tổng quan, dòng tiền, rủi ro ----------

export interface KtSourceStatus {
  id: 'so-du' | 'tien' | 'crm' | 'ads' | 'dinh-ky';
  label: string;
  ok: boolean;
  /** Câu ngắn: có gì / thiếu gì / cập nhật lần cuối. */
  note: string;
}

export interface KtRisk {
  /** Mã ổn định của quy tắc, vd 'tien-duoi-nguong', 'no-qua-han'. */
  id: string;
  level: KtRiskLevel;
  title: string;
  detail: string;
  /** Đường dẫn trong app để xử lý, vd '/accounting/receivables'. */
  to?: string;
  /** Nguồn số liệu, vd 'CRM', 'Sao kê', 'Quảng cáo Meta'. */
  source: string;
}

export interface KtMonthPoint {
  month: string; // YYYY-MM
  revenueVnd: number;
  costVnd: number;
  profitVnd: number;
}

export interface KtOverview {
  month: string; // YYYY-MM
  /** null khi chưa có số dư đầu kỳ. */
  cashVnd: number | null;
  cashAsOf: string | null;
  /** % thay đổi so với 28 ngày trước; null khi không đủ dữ liệu. */
  cashChangePct: number | null;
  revenueVnd: number;
  revenuePrevVnd: number;
  costVnd: number;
  costPrevVnd: number;
  profitVnd: number;
  marginPct: number | null;
  /** Tiền hiện có / chi phí trung bình 3 tháng gần nhất; null khi thiếu tiền hoặc chi phí = 0. */
  runwayMonths: number | null;
  adsToRevenuePct: number | null;
  monthly: KtMonthPoint[]; // 12 tháng, cũ → mới, tháng cuối = month
  costBreakdown: { category: KtCategory; label: string; amountVnd: number }[];
  /** Nguồn doanh thu/chi phí đã dùng (vd ads lấy từ Meta vì sổ chưa có khoản quảng cáo). */
  notes: string[];
  sources: KtSourceStatus[];
  risks: KtRisk[];
}

export interface KtForecastWeek {
  weekStart: string; // YYYY-MM-DD, thứ hai
  label: string; // d/M
  inVnd: number; // thu dự kiến (kịch bản cơ sở)
  outVnd: number; // chi dự kiến
  base: number;
  worst: number;
  best: number;
  notes: string[]; // khoản lớn trong tuần, vd "Lương", "HD-2026-0024 đợt 2"
}

export interface KtForecast {
  /** null khi chưa có số dư — khi đó weeks rỗng và missing nói thiếu gì. */
  startCashVnd: number | null;
  asOf: string;
  safeCashVnd: number;
  past: { weekStart: string; label: string; cashVnd: number }[]; // tối đa 4 tuần thực tế
  weeks: KtForecastWeek[]; // 13 tuần
  totalInVnd: number;
  totalOutVnd: number;
  minBase: { weekStart: string; cashVnd: number } | null;
  minWorst: { weekStart: string; cashVnd: number } | null;
  /** Giả định đang dùng, để hiện cho chủ (vd "Ads ~37tr/tuần theo 28 ngày gần nhất"). */
  assumptions: string[];
  missing: string[];
}

// ---------- công nợ ----------

export interface KtReminder {
  id: number;
  paymentId: number;
  contactId: number | null;
  level: 1 | 2 | 3;
  text: string;
  status: KtReminderStatus;
  careDraftId: number | null;
  createdBy: string; // 'chu' hoặc slug/tên bot
  createdAt: string;
}

export const ktReminderInputSchema = z.object({
  paymentId: z.number().int().positive(),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
  text: z.string().trim().min(1, 'Nội dung trống').max(2000),
});
export type KtReminderInput = z.infer<typeof ktReminderInputSchema>;

export interface KtReceivableItem {
  paymentId: number;
  contractId: number;
  contractCode: string;
  contractTitle: string;
  contactId: number | null;
  contactName: string;
  companyName: string;
  label: string; // tên đợt
  dueDate: string;
  amountVnd: number;
  paidVnd: number;
  remainingVnd: number;
  /** âm/0 = chưa đến hạn. */
  daysOverdue: number;
  bucket: KtAgingBucket;
  /** Khách đã nối hội thoại Zalo ở Chăm sóc (crm_contact_links) → chuyển nháp sang được. */
  hasZalo: boolean;
  reminder: KtReminder | null; // nháp/gần nhất
}

export interface KtReceivables {
  totalVnd: number;
  overdueVnd: number;
  buckets: { id: KtAgingBucket; label: string; amountVnd: number; count: number }[];
  items: KtReceivableItem[]; // quá hạn lâu nhất trước
}

export interface KtPayable {
  recurringId: number;
  label: string;
  category: KtCategory;
  amountVnd: number;
  dueDate: string;
}

// ---------- phòng Kế toán AI ----------

export const ktAskSchema = z.object({
  role: z.enum(KT_ROLES),
  /** Việc cụ thể; trống thì dùng việc mặc định của vai. */
  note: z.string().trim().max(2000).default(''),
  /** Với vai cong-no: đợt thanh toán cần soạn nhắc nợ. */
  paymentId: z.number().int().positive().optional(),
});
export type KtAsk = z.infer<typeof ktAskSchema>;

export interface KtTeamMember {
  role: KtRole;
  label: string;
  botId: string; // '' = chưa gán
  botName: string;
  genbotBotId: string;
  /** Lý do chưa dùng được (chưa gán, tạm dừng, thiếu khoá) hoặc null. */
  problem: string | null;
  lastTask: { id: string; status: string; note: string; thread: string | null; createdAt: string } | null;
}
