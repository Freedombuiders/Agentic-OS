// Kho nội dung: mỗi nội dung GenBot (hoặc chủ) tạo ra được ghi lại cùng "ý đồ" lúc tạo — hook, kiểu hook, loại kịch bản,
// trụ cột, 4A, nguồn ý tưởng, ghi chú bản thảo ở thư mục nào — để khi bài đã đăng có số đo, vòng học so được ý đồ với kết quả.
// GenBot ghi qua MCP "aios" (apps/server/src/mcp), giao diện đọc qua /api/content.
import { z } from 'zod';

export const CONTENT_STATUSES = ['draft', 'ready', 'scheduled', 'published', 'discarded'] as const;
export const contentStatusSchema = z.enum(CONTENT_STATUSES);
export type ContentStatus = z.infer<typeof contentStatusSchema>;

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  draft: 'Bản nháp',
  ready: 'Chờ đăng',
  scheduled: 'Đã lên lịch',
  published: 'Đã đăng',
  discarded: 'Bỏ',
};

/** Nguồn ý tưởng của nội dung (để biết nguồn nào ra bài tốt). */
export const CONTENT_SOURCE_KINDS = ['dream-idea', 'dream-video', 'dream-script', 'learn-lesson', 'studio-job', 'owner', 'other'] as const;
export const contentSourceKindSchema = z.enum(CONTENT_SOURCE_KINDS);
export type ContentSourceKind = z.infer<typeof contentSourceKindSchema>;

const line = (max: number) => z.string().trim().max(max);

/** Ý đồ lúc tạo. Mã (hookType, formula, scriptType, format4a) lấy từ marketing_taxonomy; mã lạ vẫn nhận nhưng bị đánh dấu. */
export const contentIntentSchema = z.object({
  /** Câu hook thật (câu mở đầu / 3 giây đầu). */
  hook: line(500).optional(),
  hookType: line(40).optional(),
  formula: line(40).optional(),
  /** Loại kịch bản: huong-dan, ke-chuyen, phan-tich, re-short… */
  scriptType: line(40).optional(),
  /** Số trụ cột nội dung 1..9. */
  pillar: z.number().int().min(1).max(9).optional(),
  format4a: line(40).optional(),
  /** Định dạng sẽ đăng: video-ngan | video | anh | album | chu | lien-ket. */
  format: line(30).optional(),
  cta: line(300).optional(),
  /** Khán giả / đối tượng nhắm tới. */
  audience: line(200).optional(),
  /** Giả thuyết đang thử ("hook con số chạy tốt hơn câu hỏi với chủ shop"). */
  hypothesis: line(500).optional(),
  /** Độ dài video dự kiến (giây). */
  videoLengthS: z.number().int().min(1).max(36_000).optional(),
});
export type ContentIntent = z.infer<typeof contentIntentSchema>;

export const contentSourceSchema = z.object({
  kind: contentSourceKindSchema,
  /** id bên AIOS: dream_ideas.id, dream_videos.id, dream_scripts.id, đường dẫn bài học… */
  ref: line(300).optional(),
  url: line(1000).optional(),
  note: line(500).optional(),
});
export type ContentSource = z.infer<typeof contentSourceSchema>;

export const contentCreateSchema = z.object({
  title: line(200).min(1, 'Cần tiêu đề nội dung'),
  /** Toàn bộ chữ: caption hoặc kịch bản. */
  body: z.string().max(50_000).default(''),
  intent: contentIntentSchema.default({}),
  source: contentSourceSchema.optional(),
  /** Kênh dự định đăng: id mkt_channels (vd "facebook:123") hoặc tên nền tảng. */
  channels: z.array(line(200)).max(10).default([]),
  status: contentStatusSchema.default('draft'),
  /** Đường dẫn trong Kho kiến thức tới file kịch bản/tài nguyên khác bot đã lưu (không bắt buộc). */
  assets: z.array(line(500)).max(20).default([]),
  tags: z.array(line(40)).max(20).default([]),
});
export type ContentCreateInput = z.infer<typeof contentCreateSchema>;

export const contentUpdateSchema = z.object({
  title: line(200).min(1).optional(),
  body: z.string().max(50_000).optional(),
  intent: contentIntentSchema.optional(),
  source: contentSourceSchema.nullable().optional(),
  channels: z.array(line(200)).max(10).optional(),
  status: contentStatusSchema.optional(),
  assets: z.array(line(500)).max(20).optional(),
  tags: z.array(line(40)).max(20).optional(),
  /** Khi đã lên lịch / đã đăng: mã bài phía nền tảng (Facebook post id Rocket trả về) để ghép với mkt_posts. */
  externalPostId: line(200).optional(),
  permalink: line(1000).optional(),
  channelId: line(200).optional(),
  /** ISO 8601. */
  scheduledAt: line(40).optional(),
  publishedAt: line(40).optional(),
});
export type ContentUpdateInput = z.infer<typeof contentUpdateSchema>;

/** Kết quả đo của bài đã đăng (lấy từ ghi chú `bai-dang` của Học từ bài đăng). */
export const contentResultSchema = z.object({
  /** Ghi chú bai-dang trong Kho kiến thức. */
  notePath: z.string().nullable(),
  /** Mốc mới nhất có số đo (1h…28d). */
  moc: z.string().nullable(),
  reach: z.number().nullable(),
  er: z.number().nullable(),
  comments: z.number().nullable(),
  shares: z.number().nullable(),
  avgWatchS: z.number().nullable(),
});
export type ContentResult = z.infer<typeof contentResultSchema>;

export const contentItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  status: contentStatusSchema,
  intent: contentIntentSchema,
  source: contentSourceSchema.nullable(),
  channels: z.array(z.string()),
  assets: z.array(z.string()),
  tags: z.array(z.string()),
  /** Thư mục Kho kiến thức + đường dẫn ghi chú bản thảo (noi-dung/ban-thao/…). */
  folderId: z.string().nullable(),
  notePath: z.string().nullable(),
  /** Ai tạo: "bot:<tên>" hoặc "owner". */
  createdBy: z.string(),
  /** mkt_posts.id khi đã ghép được bài đã đăng. */
  postId: z.string().nullable(),
  externalPostId: z.string().nullable(),
  permalink: z.string().nullable(),
  channelId: z.string().nullable(),
  scheduledAt: z.string().nullable(),
  publishedAt: z.string().nullable(),
  result: contentResultSchema.nullable(),
  /** Mã ý đồ không có trong bộ phân loại (để chủ thấy và sửa). */
  unknownCodes: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ContentItem = z.infer<typeof contentItemSchema>;

export const contentListQuerySchema = z.object({
  status: contentStatusSchema.optional(),
  scriptType: z.string().max(40).optional(),
  hookType: z.string().max(40).optional(),
  q: z.string().max(200).optional(),
  /** Lọc theo giờ đăng (chưa đăng thì giờ hẹn), ISO; dùng cho lịch nội dung. */
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type ContentListQuery = z.infer<typeof contentListQuerySchema>;

/** Một nhóm trong bảng học: ER trung vị theo một trục (kiểu hook, loại kịch bản, trụ cột…). */
export const contentAxisGroupSchema = z.object({
  key: z.string(),
  label: z.string(),
  n: z.number(),
  measured: z.number(),
  medianEr: z.number().nullable(),
  medianReach: z.number().nullable(),
});
export type ContentAxisGroup = z.infer<typeof contentAxisGroupSchema>;

export const contentLearningsSchema = z.object({
  moc: z.string(),
  days: z.number(),
  totals: z.object({ contents: z.number(), published: z.number(), measured: z.number() }),
  byScriptType: z.array(contentAxisGroupSchema),
  byHookType: z.array(contentAxisGroupSchema),
  byPillar: z.array(contentAxisGroupSchema),
  byFormat4a: z.array(contentAxisGroupSchema),
  /** Bài học đã kiểm chứng trong Playbook (tiêu đề + tóm tắt). */
  verifiedLessons: z.array(z.object({ path: z.string(), title: z.string(), summary: z.string() })),
});
export type ContentLearnings = z.infer<typeof contentLearningsSchema>;

/** Trạng thái MCP "aios" trong GenBot. */
export const mcpLinkStatusSchema = z.object({
  /** URL MCP của AIOS (http://127.0.0.1:4480/api/mcp). */
  url: z.string(),
  genbotRunning: z.boolean(),
  /** Đã có server "aios" trong GenBot › Apps › MCP servers và đúng URL/khoá. */
  registered: z.boolean(),
  enabled: z.boolean().nullable(),
  autoRegister: z.boolean(),
  /** Danh sách công cụ MCP đang phục vụ. */
  tools: z.array(z.object({ name: z.string(), description: z.string() })),
  error: z.string().nullable(),
});
export type McpLinkStatus = z.infer<typeof mcpLinkStatusSchema>;

/** Bộ phân loại dùng khi ghi ý đồ (mã → nhãn). Gộp từ marketing/phan-loai-hook.md trong Kho kiến thức nếu có. */
export const contentTaxonomySchema = z.object({
  hookTypes: z.record(z.string(), z.string()),
  formulas: z.record(z.string(), z.string()),
  pillars: z.record(z.string(), z.string()),
  formats4a: z.record(z.string(), z.string()),
  scriptTypes: z.record(z.string(), z.string()),
  formats: z.record(z.string(), z.string()),
});
export type ContentTaxonomy = z.infer<typeof contentTaxonomySchema>;
