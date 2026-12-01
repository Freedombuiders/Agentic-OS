// Kiểu dùng chung cho "Theo dõi chuyên gia" (server + web).
import { z } from 'zod';

export const EXPERT_PLATFORMS = ['github', 'reddit', 'x'] as const;
export const expertPlatformSchema = z.enum(EXPERT_PLATFORMS);
export type ExpertPlatform = z.infer<typeof expertPlatformSchema>;
export const EXPERT_PLATFORM_LABEL: Record<ExpertPlatform, string> = { github: 'GitHub', reddit: 'Reddit', x: 'X' };

export const EXPERT_MAX_PEOPLE = 100;

export const expertAccountStatusSchema = z.enum(['active', 'paused', 'error']);
export type ExpertAccountStatus = z.infer<typeof expertAccountStatusSchema>;

export const expertAccountSchema = z.object({
  id: z.string(),
  platform: expertPlatformSchema,
  handle: z.string(),
  url: z.string(),
  status: expertAccountStatusSchema,
  source: z.string().nullable(),
  lastError: z.string().nullable(),
  failDays: z.number(),
  lastScanAt: z.number().nullable(),
  median: z.number().nullable(),
  posts: z.number(),
});
export type ExpertAccount = z.infer<typeof expertAccountSchema>;

export const expertPersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  why: z.string().nullable(),
  createdAt: z.number(),
  accounts: z.array(expertAccountSchema),
});
export type ExpertPerson = z.infer<typeof expertPersonSchema>;

/** Thêm hoặc sửa một người: mỗi nền tảng một ô (tên hoặc link hồ sơ), để trống = không có tài khoản đó. */
export const expertPersonInputSchema = z.object({
  name: z.string().trim().min(1, 'Cần tên chuyên gia.').max(80),
  why: z.string().trim().max(300).optional(),
  github: z.string().trim().max(300).optional(),
  reddit: z.string().trim().max(300).optional(),
  x: z.string().trim().max(300).optional(),
});
export type ExpertPersonInput = z.infer<typeof expertPersonInputSchema>;

export const expertAccountStatusRequestSchema = z.object({ status: z.enum(['active', 'paused']) });

// ── bài ──────────────────────────────────────────────────────────────

export const EXPERT_POST_KINDS = ['post', 'repost', 'repo', 'release', 'star'] as const;
export const expertPostSchema = z.object({
  id: z.string(),
  platform: expertPlatformSchema,
  kind: z.enum(EXPERT_POST_KINDS),
  url: z.string(),
  title: z.string().nullable(),
  text: z.string().nullable(),
  postedAt: z.number().nullable(),
  engagement: z.number().nullable(),
  ratio: z.number().nullable(),
  outlierDay: z.string().nullable(),
  sentToDream: z.boolean(),
  person: z.string(),
  handle: z.string(),
});
export type ExpertPost = z.infer<typeof expertPostSchema>;

export const expertPostsModeSchema = z.enum(['outliers', 'recent']);
export type ExpertPostsMode = z.infer<typeof expertPostsModeSchema>;

export const expertDreamResultSchema = z.object({ queued: z.boolean(), videoId: z.string().nullable() });
export type ExpertDreamResult = z.infer<typeof expertDreamResultSchema>;

// ── báo cáo ──────────────────────────────────────────────────────────

export const EXPERT_FORMATS = ['giai-thich', 'huong-dan', 'tin-nong', 'so-sanh', 'phan-ung', 'danh-sach', 'khac'] as const;
export const expertFormatSchema = z.enum(EXPERT_FORMATS);
export type ExpertFormat = z.infer<typeof expertFormatSchema>;
export const EXPERT_FORMAT_LABEL: Record<ExpertFormat, string> = {
  'giai-thich': 'Giải thích',
  'huong-dan': 'Hướng dẫn',
  'tin-nong': 'Tin nóng',
  'so-sanh': 'So sánh',
  'phan-ung': 'Phản ứng, bình luận',
  'danh-sach': 'Danh sách',
  khac: 'Khác',
};

export const expertSignalSchema = z.object({
  id: z.string(),
  type: z.enum(['outlier', 'co_star', 'new_repo']),
  platform: expertPlatformSchema,
  people: z.array(z.string()),
  url: z.string(),
  title: z.string().nullable(),
  text: z.string().nullable(),
  engagement: z.number().nullable(),
  ratio: z.number().nullable(),
  /** id bài trong experts_posts (chỉ có ở bài vượt trội), cho nút "Phân tích video bằng Dream 100" */
  postId: z.string().nullable(),
});
export type ExpertSignal = z.infer<typeof expertSignalSchema>;

export const expertTopicSchema = z.object({
  ten: z.string(),
  vi_sao: z.string(),
  nguon: z.array(z.string()),
  y_tuong_video: z.string(),
  hook: z.string(),
  dinh_dang: expertFormatSchema,
});
export type ExpertTopic = z.infer<typeof expertTopicSchema>;

export const expertReportAnswerSchema = z.object({
  tieu_de: z.string(),
  tom_tat: z.string(),
  chu_de: z.array(expertTopicSchema),
});
export type ExpertReportAnswer = z.infer<typeof expertReportAnswerSchema>;

export const expertReportStatusSchema = z.enum(['running', 'done', 'failed', 'empty']);
export const expertReportListItemSchema = z.object({
  day: z.string(),
  status: expertReportStatusSchema,
  title: z.string().nullable(),
});
export type ExpertReportListItem = z.infer<typeof expertReportListItemSchema>;

export const expertReportSchema = z.object({
  day: z.string(),
  status: expertReportStatusSchema,
  title: z.string().nullable(),
  bodyMd: z.string().nullable(),
  answer: expertReportAnswerSchema.nullable(),
  signals: z.array(expertSignalSchema),
  reason: z.string().nullable(),
  botName: z.string().nullable(),
  notePath: z.string().nullable(),
  createdAt: z.number(),
  finishedAt: z.number().nullable(),
});
export type ExpertReport = z.infer<typeof expertReportSchema>;

// ── lượt quét ────────────────────────────────────────────────────────

export const expertRunSchema = z.object({
  day: z.string(),
  trigger: z.enum(['schedule', 'manual']),
  status: z.enum(['running', 'ok', 'partial', 'budget', 'failed', 'interrupted']),
  accounts: z.number(),
  scanned: z.number(),
  failed: z.number(),
  skipped: z.number(),
  newPosts: z.number(),
  outliers: z.number(),
  costUsd: z.number(),
  log: z.string().nullable(),
  startedAt: z.number(),
  finishedAt: z.number().nullable(),
});
export type ExpertRun = z.infer<typeof expertRunSchema>;

export const expertScanStartSchema = z.object({ started: z.boolean(), day: z.string() });
export type ExpertScanStart = z.infer<typeof expertScanStartSchema>;

// ── cài đặt ──────────────────────────────────────────────────────────

/** Reddit: rss = miễn phí (không có điểm); rss_treg = RSS trước, bị chặn thì dùng Treg; treg = luôn dùng Treg. */
export const expertRedditSourceSchema = z.enum(['rss', 'rss_treg', 'treg']);
export type ExpertRedditSource = z.infer<typeof expertRedditSourceSchema>;

export const expertSettingsSchema = z.object({
  enabled: z.boolean(),
  hour: z.number().int().min(0).max(23),
  outlierRatio: z.number().min(1.5).max(50),
  botId: z.string().nullable(),
  brainFolder: z.string(),
  redditSource: expertRedditSourceSchema,
  tregBudgetUsd: z.number().min(0).max(10_000),
});
export type ExpertSettings = z.infer<typeof expertSettingsSchema>;

/** Lưu cài đặt: trường nào bỏ trống thì giữ nguyên. githubToken / tregKey: chuỗi = đặt, null = xoá. */
export const expertSettingsPatchSchema = expertSettingsSchema.partial().extend({
  githubToken: z.string().trim().min(1).max(300).nullable().optional(),
  tregKey: z.string().trim().min(1).max(500).nullable().optional(),
});
export type ExpertSettingsPatch = z.infer<typeof expertSettingsPatchSchema>;

export const expertOverviewSchema = z.object({
  settings: expertSettingsSchema,
  hasGithubToken: z.boolean(),
  hasTregKey: z.boolean(),
  tregKeyLast4: z.string().nullable(),
  tregSpentUsd: z.number(),
  running: z.boolean(),
  today: expertRunSchema.nullable(),
  people: z.number(),
  latestReportDay: z.string().nullable(),
});
export type ExpertOverview = z.infer<typeof expertOverviewSchema>;
