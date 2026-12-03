// Audit chiến lược nội dung: hệ số vượt nền theo từng chiều (format kể chuyện, chủ đề, kiểu hook, kỹ thuật kịch bản, trụ),
// công thức thắng (chủ đề + format + hook) và theo dõi thực thi giữa hai lần audit. Thuật toán: docs/CONTENT-AUDIT.md.
import { z } from 'zod';

const n = z.number().nullable();

/** Các chiều phân tích. tactic là nhiều nhãn (một bài có 0–4 kỹ thuật); các chiều khác một nhãn. */
export const AUDIT_DIMENSIONS = ['storyFormat', 'topic', 'hook', 'tactic', 'pillar'] as const;
export const auditDimensionSchema = z.enum(AUDIT_DIMENSIONS);
export type AuditDimension = z.infer<typeof auditDimensionSchema>;
/** Ba chiều ghép thành công thức thắng. */
export const RECIPE_DIMENSIONS = ['topic', 'storyFormat', 'hook'] as const satisfies readonly AuditDimension[];
export type RecipeDimension = (typeof RECIPE_DIMENSIONS)[number];

export const auditTagsSchema = z.object({
  storyFormat: z.string().nullable(),
  topic: z.string().nullable(),
  hook: z.string().nullable(),
  tactics: z.array(z.string()),
  pillar: z.string().nullable(),
});
export type AuditTags = z.infer<typeof auditTagsSchema>;

/** Một bài trong cửa sổ audit, đã chấm điểm vượt nền. */
export const auditVideoSchema = z.object({
  postId: z.string(),
  channelId: z.string(),
  channelName: z.string(),
  platform: z.string(),
  title: z.string(),
  permalink: z.string().nullable(),
  thumb: z.string().nullable(),
  publishedAt: z.string(),
  /** Lượt xem (hoặc tiếp cận với bài không phải video) ở mức trưởng thành; ước lượng khi bài chưa đủ tuổi. */
  value: n,
  valueKind: z.enum(['views', 'reach']),
  /** true khi value được suy từ số đo sớm × hệ số tăng trưởng của kênh. */
  estimated: z.boolean(),
  /** value ÷ mức nền (trung vị 30 bài trước đó cùng kênh, cùng loại media). */
  ratio: n,
  /** (chia sẻ + lưu) ÷ tiếp cận × 100, null khi thiếu. */
  shareRate: n,
  tags: auditTagsSchema,
});
export type AuditVideo = z.infer<typeof auditVideoSchema>;

export const auditVerdictSchema = z.enum(['win', 'ok', 'lose', 'thin']);
export type AuditVerdict = z.infer<typeof auditVerdictSchema>;

/** Thống kê một nhóm (vd chủ đề "Hook") trong một chiều. */
export const auditBucketSchema = z.object({
  key: z.string(),
  label: z.string(),
  /** Số bài có nhãn này (đã chấm điểm). */
  n: z.number(),
  /** Hệ số hiển thị = exp(trung bình log ratio đã co về 0 theo Bayes thực nghiệm). 1 = bằng mức của kênh. */
  lift: z.number(),
  /** Sai số chuẩn của log lift đã co, dùng cho Shuffle (lấy mẫu Thompson). */
  se: z.number(),
  /** Khoảng tin cậy 90% của lift (bootstrap), null khi n < 3. */
  ciLow: n,
  ciHigh: n,
  /** Trung vị ratio thô, để đối chiếu. */
  medianRatio: n,
  /** Hệ số riêng phần từ hồi quy ridge (đã trừ ảnh hưởng của các chiều khác), null khi không tính được. */
  partial: n,
  verdict: auditVerdictSchema,
  /** postId các bài bằng chứng, xếp ratio giảm dần (tối đa 8). */
  evidence: z.array(z.string()),
});
export type AuditBucket = z.infer<typeof auditBucketSchema>;

export const auditInsightSchema = z.object({
  dimension: auditDimensionSchema,
  key: z.string(),
  bullets: z.array(z.string()).max(4),
});
export type AuditInsight = z.infer<typeof auditInsightSchema>;

export const auditRecipePartSchema = z.object({
  dimension: z.enum(RECIPE_DIMENSIONS),
  key: z.string(),
  label: z.string(),
  lift: z.number(),
  /** (lift − 1) × 100, vd +556. */
  upliftPct: z.number(),
});
export type AuditRecipePart = z.infer<typeof auditRecipePartSchema>;

export const auditRecipeSchema = z.object({
  parts: z.array(auditRecipePartSchema),
  /** Hệ số dự đoán cho cả công thức từ mô hình ridge (exp(β0 + Σβ)), null khi không tính được. */
  predicted: n,
  /** Lựa chọn khác cho dropdown, xếp lift giảm dần (chỉ nhóm verdict khác 'thin'). */
  options: z.object({ topic: z.array(z.string()), storyFormat: z.array(z.string()), hook: z.array(z.string()) }),
  seed: z.number(),
});
export type AuditRecipe = z.infer<typeof auditRecipeSchema>;

export const auditExecutionKindSchema = z.enum(['keep', 'drop', 'investigate']);
export const auditExecutionItemSchema = z.object({
  kind: auditExecutionKindSchema,
  text: z.string(),
  dimension: auditDimensionSchema.nullable(),
  key: z.string().nullable(),
  postIds: z.array(z.string()),
});
export type AuditExecutionItem = z.infer<typeof auditExecutionItemSchema>;

export const auditStatusSchema = z.enum(['computing', 'writing', 'done', 'error']);
export type AuditStatus = z.infer<typeof auditStatusSchema>;

export const contentAuditSchema = z.object({
  id: z.string(),
  /** 'mine' = kênh của chủ (mặc định), 'all' = mọi kênh đang bật (điểm đã chuẩn hoá theo kênh nên gộp được), hoặc một channelId. */
  scope: z.string(),
  createdAt: z.string(),
  status: auditStatusSchema,
  error: z.string().nullable(),
  basis: z.object({ posts: z.number(), tagged: z.number(), from: z.string().nullable(), to: z.string().nullable(), limit: z.number() }),
  buckets: z.record(auditDimensionSchema, z.array(auditBucketSchema)),
  videos: z.array(auditVideoSchema),
  insights: z.array(auditInsightSchema),
  recipe: auditRecipeSchema.nullable(),
  /** Một câu vì sao công thức thắng (bot viết), null khi chưa có. */
  recipeWhy: z.string().nullable(),
  execution: z.array(auditExecutionItemSchema),
  previousId: z.string().nullable(),
  botName: z.string().nullable(),
});
export type ContentAudit = z.infer<typeof contentAuditSchema>;

export const contentAuditSummarySchema = z.object({ id: z.string(), createdAt: z.string(), status: auditStatusSchema, posts: z.number() });
export type ContentAuditSummary = z.infer<typeof contentAuditSummarySchema>;

export const auditCoverageSchema = z.object({
  /** Bài đã đăng trong phạm vi. */
  posts: z.number(),
  /** Bài đã có số đo. */
  measured: z.number(),
  /** Bài đã gắn nhãn audit (tag_v mới nhất). */
  tagged: z.number(),
  /** Bài đang chờ bot gắn nhãn. */
  pendingTagging: z.number(),
});
export type AuditCoverage = z.infer<typeof auditCoverageSchema>;

/** GET /api/content-audit?scope= */
export const contentAuditOverviewSchema = z.object({
  latest: contentAuditSchema.nullable(),
  history: z.array(contentAuditSummarySchema),
  coverage: auditCoverageSchema,
  channels: z.array(z.object({ id: z.string(), name: z.string(), platform: z.string(), avatarUrl: z.string().nullable() })),
});
export type ContentAuditOverview = z.infer<typeof contentAuditOverviewSchema>;

/** POST /api/content-audit/run */
export const auditRunSchema = z.object({ scope: z.string().min(1).default('mine'), limit: z.number().int().min(10).max(200).default(50) });
export type AuditRunInput = z.infer<typeof auditRunSchema>;

/** POST /api/content-audit/:id/ideas — giao bot Chiến lược viết ý tưởng theo công thức. */
export const auditRecipeIdeasSchema = z.object({
  topic: z.string().min(1).max(80),
  storyFormat: z.string().min(1).max(80),
  hook: z.string().min(1).max(80),
  count: z.number().int().min(1).max(10).default(5),
});
export type AuditRecipeIdeasInput = z.infer<typeof auditRecipeIdeasSchema>;
