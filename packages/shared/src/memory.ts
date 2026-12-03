import { z } from 'zod';

// Bộ nhớ của bot về chủ và doanh nghiệp (học từ Javis OS, docs/BO-NHO.md). Nằm trong Kho kiến thức chính, thư mục BRAIN_PATHS.memory:
// mỗi ký ức một file `<memory>/<kieu>/<slug>.md`, mục lục `<memory>/MEMORY.md` do máy dựng. Bot đọc mục lục đầu mỗi luồng (tool bo_nho).

import { BRAIN_PATHS } from './brain-layout.js';

export const MEMORY_DIR = BRAIN_PATHS.memory;
export const MEMORY_INDEX = `${BRAIN_PATHS.memory}/MEMORY.md`;

export const MEMORY_TYPES = ['ve-ban', 'so-thich', 'doanh-nghiep', 'quyet-dinh'] as const;
export const memoryTypeSchema = z.enum(MEMORY_TYPES);
export type MemoryType = z.infer<typeof memoryTypeSchema>;

export const MEMORY_TYPE_LABELS: Record<MemoryType, { label: string; hint: string }> = {
  've-ban': { label: 'Về bạn', hint: 'Bạn là ai, vai trò, hoàn cảnh.' },
  'so-thich': { label: 'Cách bạn muốn làm việc', hint: 'Giọng văn, thói quen, điều nên và không nên.' },
  'doanh-nghiep': { label: 'Doanh nghiệp', hint: 'Sản phẩm, giá, giờ mở cửa, khách hàng, kênh.' },
  'quyet-dinh': { label: 'Quyết định đã chốt', hint: 'Việc đã quyết, để bot không hỏi lại hay làm ngược.' },
};

export interface MemoryItem {
  folderId: string;
  /** Đường dẫn trong thư mục, vd bo-nho/doanh-nghiep/nghi-chu-nhat.md */
  path: string;
  type: MemoryType;
  title: string;
  text: string;
  /** owner | bot:<tên> | system:<tên> */
  source: string;
  createdAt: string;
  updatedAt: string;
}

export const MEMORY_ACTIONS = ['add', 'update', 'forget', 'undo'] as const;
export type MemoryAction = (typeof MEMORY_ACTIONS)[number];
export const MEMORY_ACTION_LABELS: Record<MemoryAction, string> = { add: 'Đã nhớ', update: 'Đã sửa', forget: 'Đã quên', undo: 'Đã hoàn tác' };

/** Một lần bộ nhớ thay đổi: "biên nhận" để chủ thấy bot vừa nhớ gì và hoàn tác bằng một chạm. */
export interface MemoryEvent {
  id: number;
  action: MemoryAction;
  path: string;
  title: string;
  by: string;
  at: string;
  /** Đã bị hoàn tác (ISO) hoặc null. */
  undoneAt: string | null;
  /** Còn hoàn tác được không (chưa hoàn tác, và file không bị sửa tiếp sau lần này). */
  canUndo: boolean;
}

export interface MemoryOverview {
  folderId: string;
  /** Thư mục chính chưa có / chưa chọn thì null kèm lý do. */
  error: string | null;
  /** Bot được ghi ký ức mới không (tắt thì bot vẫn đọc). */
  learning: boolean;
  items: MemoryItem[];
  /** 40 thay đổi mới nhất. */
  events: MemoryEvent[];
  /** Mục lục bot đang đọc (đúng chữ trong MEMORY.md). */
  indexText: string;
}

export const memoryAddSchema = z.object({
  type: memoryTypeSchema,
  text: z.string().trim().min(3, 'Viết điều cần nhớ').max(4000),
  title: z.string().trim().max(120).optional(),
});
export type MemoryAddInput = z.infer<typeof memoryAddSchema>;

export const memoryUpdateSchema = z.object({
  path: z.string().trim().min(1).max(400),
  text: z.string().trim().min(3).max(4000).optional(),
  type: memoryTypeSchema.optional(),
  title: z.string().trim().min(1).max(120).optional(),
});
export type MemoryUpdateInput = z.infer<typeof memoryUpdateSchema>;

export const memoryForgetSchema = z.object({ path: z.string().trim().min(1).max(400) });
export const memorySettingsSchema = z.object({ learning: z.boolean() });

/** Kết quả ghi nhớ trả cho bot/giao diện. */
export interface MemorySaveResult {
  item: MemoryItem | null;
  event: MemoryEvent | null;
  /** Câu ngắn: "Đã nhớ: …", "Đã có sẵn: …", lý do từ chối. */
  message: string;
}

/** Chuẩn hoá chữ để so trùng và lấy dấu vân tay khi quên (bỏ dấu, chữ thường, gộp khoảng trắng). */
export function normalizeMemoryText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const SECRET_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/, /\bsk-ant-[A-Za-z0-9_-]{16,}/, /\bxai-[A-Za-z0-9]{16,}/, /\bgsk_[A-Za-z0-9]{16,}/, /\bhf_[A-Za-z0-9]{16,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bAIza[0-9A-Za-z_-]{30,}/, /\bcbx_key_[A-Za-z0-9_-]{8,}/,
  /\bck_[A-Za-z0-9]{20,}/, /\brk_(live|test)_[A-Za-z0-9]{10,}/, /\b(sk|pk)_(live|test)_[A-Za-z0-9]{10,}/, /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /(mật khẩu|mat khau|mã pin|ma pin|password|passwd|\bpass\b|\bmk\b|\botp\b)[^.\n]{0,40}?(là|:|=)\s*\S{4,}/i,
];

/** Chữ có giống khoá / mật khẩu không. Ký ức không bao giờ lưu bí mật. */
export function looksLikeSecret(s: string): boolean {
  const t = s.normalize('NFC');
  return SECRET_PATTERNS.some((re) => re.test(t));
}
