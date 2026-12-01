// Kiểu dùng chung cho Kho kiến thức (Second Brain cũ, server + web). Hợp đồng giữa apps/server/src/brain và
// apps/web/src/features/brain. Sửa ở đây thì sửa cả hai phía.
import { z } from 'zod';

// ---------------------------------------------------------------- thư mục

/** Một thư mục kiến thức khai báo trong data/brain.yaml. Có thể trỏ sang vault Obsidian thật (hỗ trợ ~). */
export const brainFolderSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** đường dẫn như chủ nhập (có thể tương đối với gốc repo hoặc bắt đầu bằng ~) */
  path: z.string(),
  /** đường dẫn tuyệt đối đã mở ~ */
  absPath: z.string(),
  description: z.string().optional(),
});
export type BrainFolder = z.infer<typeof brainFolderSchema>;

export const brainFolderViewSchema = brainFolderSchema.extend({
  exists: z.boolean(),
  /** có thư mục .obsidian */
  isVault: z.boolean(),
  /** chính thư mục là gốc một repo git: máy ghi sẽ tự commit, sửa được hoàn tác */
  isGitRepo: z.boolean(),
  /** số ghi chú đã vào chỉ mục */
  docs: z.number().int(),
  /** id các bot (bots.id) đọc / ghi được thư mục này */
  readers: z.array(z.string()),
  writers: z.array(z.string()),
});
export type BrainFolderView = z.infer<typeof brainFolderViewSchema>;

export const brainFolderInputSchema = z.object({
  id: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'id chỉ gồm chữ thường, số và "-"').optional(),
  name: z.string().trim().min(1, 'Nhập tên thư mục').max(120),
  path: z.string().trim().min(1, 'Chọn đường dẫn'),
  description: z.string().trim().max(500).optional(),
});
export type BrainFolderInput = z.infer<typeof brainFolderInputSchema>;
export const brainFolderPatchSchema = brainFolderInputSchema.omit({ id: true }).partial();
export type BrainFolderPatch = z.infer<typeof brainFolderPatchSchema>;

/** GET /api/brain/dirs?path= : duyệt thư mục trên máy để chọn đường dẫn. */
export const dirListingSchema = z.object({
  path: z.string(),
  parent: z.string().nullable(),
  dirs: z.array(z.object({ name: z.string(), path: z.string(), isVault: z.boolean() })),
});
export type DirListing = z.infer<typeof dirListingSchema>;

// ---------------------------------------------------------------- quyền của bot

/**
 * Bot nào đọc / ghi thư mục nào. Không có dòng nào cho một bot = bot đó đọc mọi thư mục, không ghi đâu cả.
 * Thư mục con `cong-thuc/` luôn chỉ đọc với bot.
 */
export const brainBotAccessSchema = z.object({
  botId: z.string(),
  botName: z.string(),
  /** true = bot dùng mặc định (đọc hết, không ghi), chưa đặt riêng */
  isDefault: z.boolean(),
  read: z.array(z.string()),
  write: z.array(z.string()),
});
export type BrainBotAccess = z.infer<typeof brainBotAccessSchema>;
export const brainBotAccessInputSchema = z.object({
  /** null = trả về mặc định */
  read: z.array(z.string()).nullable(),
  write: z.array(z.string()).default([]),
});
export type BrainBotAccessInput = z.infer<typeof brainBotAccessInputSchema>;

// ---------------------------------------------------------------- ghi chú

export interface BrainTreeNode {
  name: string;
  /** tương đối với gốc thư mục, dấu / */
  path: string;
  type: 'dir' | 'file';
  children?: BrainTreeNode[];
}
export const brainTreeNodeSchema: z.ZodType<BrainTreeNode> = z.lazy(() =>
  z.object({ name: z.string(), path: z.string(), type: z.enum(['dir', 'file']), children: z.array(brainTreeNodeSchema).optional() }),
);

/** GET /api/brain/file?folder=&path= */
export const brainFileSchema = z.object({
  folder: z.string(),
  path: z.string(),
  content: z.string(),
  mtimeMs: z.number(),
  /** sha256 hex của nội dung; gửi lại làm expectHash khi lưu */
  hash: z.string(),
});
export type BrainFile = z.infer<typeof brainFileSchema>;

/** PUT /api/brain/file. Ghi chú đã có phải gửi expectHash (hoặc expectMtimeMs); lệch thì 409. Ghi chú mới thì bỏ trống. */
export const brainFileSaveSchema = z.object({
  folder: z.string().min(1),
  path: z.string().min(1),
  content: z.string().max(2_000_000),
  expectHash: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  expectMtimeMs: z.number().nonnegative().optional(),
});
export type BrainFileSave = z.infer<typeof brainFileSaveSchema>;

export const brainHitSchema = z.object({
  folderId: z.string(),
  path: z.string(),
  title: z.string(),
  snippet: z.string(),
  score: z.number(),
});
export type BrainHit = z.infer<typeof brainHitSchema>;

// ---------------------------------------------------------------- đồ thị

export const brainGraphSchema = z.object({
  nodes: z.array(z.object({ path: z.string(), title: z.string(), dir: z.string(), loai: z.string().nullable() })),
  /** [[liên kết]] đã giải được giữa các ghi chú; bỏ liên kết tới ghi chú không có và tự liên kết */
  edges: z.array(z.object({ from: z.string(), to: z.string() })),
  /** thư mục có nhiều ghi chú hơn số trả về (tối đa 5000) */
  truncated: z.boolean(),
});
export type BrainGraph = z.infer<typeof brainGraphSchema>;

// ---------------------------------------------------------------- lượt dùng

export const brainUsageRowSchema = z.object({
  folderId: z.string(),
  /** '' = bot thiếu kiến thức mà không ghi chú nào gần đúng */
  path: z.string(),
  hits: z.number().int(),
  misses: z.number().int(),
  bots: z.array(z.object({ botId: z.string(), hits: z.number().int(), misses: z.number().int() })),
});
export type BrainUsageRow = z.infer<typeof brainUsageRowSchema>;
/** GET /api/brain/usage?day=YYYY-MM-DD&folder= */
export const brainUsageSchema = z.object({ day: z.string(), items: z.array(brainUsageRowSchema) });
export type BrainUsage = z.infer<typeof brainUsageSchema>;

export const brainCommitSchema = z.object({
  hash: z.string(),
  at: z.string(),
  author: z.string(),
  message: z.string(),
});
export type BrainCommit = z.infer<typeof brainCommitSchema>;

/** GET /api/brain/note-info?folder=&path= : cột phải màn Ghi chú. */
export const brainNoteInfoSchema = z.object({
  folder: z.string(),
  path: z.string(),
  backlinks: z.array(z.string()),
  /** rỗng khi thư mục không phải repo git */
  history: z.array(brainCommitSchema),
  bots: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      paused: z.boolean(),
      read: z.boolean(),
      write: z.boolean(),
      hitsToday: z.number().int(),
      missesToday: z.number().int(),
    }),
  ),
  /** câu khách hỏi mà bot thiếu kiến thức, 7 ngày gần nhất */
  questions: z.array(z.object({ question: z.string(), count: z.number().int(), lastAt: z.string() })),
});
export type BrainNoteInfo = z.infer<typeof brainNoteInfoSchema>;

/** Sự kiện SSE GET /api/brain/events: ghi chú đổi (do app ghi hoặc sửa từ Obsidian). */
export const brainChangedSchema = z.object({
  folderId: z.string(),
  paths: z.array(z.string()),
  /** 'owner' | 'bot:<id>' | 'system:<tên>' | 'external' (sửa ngoài app) */
  by: z.string(),
});
export type BrainChanged = z.infer<typeof brainChangedSchema>;
