// Kiểu dùng chung cho Marketing: kết nối nguồn dữ liệu, Quản lý kênh, Social, Quảng cáo.
// Nguồn chính là Rocket AI (MCP qua HTTP, aios.rocketai.dev). Server là bên duy nhất giữ token.
import { z } from 'zod';

// ── Kết nối ─────────────────────────────────────────────────────────────────

export const MKT_PROVIDERS = ['rocket'] as const;
export const mktProviderSchema = z.enum(MKT_PROVIDERS);
export type MktProvider = z.infer<typeof mktProviderSchema>;

export const MKT_ROCKET_DEFAULT_URL = 'https://aios.rocketai.dev/api/mcp';

export const mktConnectionSchema = z.object({
  provider: mktProviderSchema,
  url: z.string(),
  connected: z.boolean(),
  /** 4 ký tự cuối của token; token không bao giờ ra khỏi server. */
  keyLast4: z.string().nullable(),
  lastCheckedAt: z.string().nullable(),
  lastError: z.string().nullable(),
});
export type MktConnection = z.infer<typeof mktConnectionSchema>;

export const mktSaveConnectionSchema = z.object({
  token: z.string().trim().min(8, 'Dán token Rocket AI').max(500),
  url: z.string().trim().url('Địa chỉ MCP không hợp lệ').max(300).optional(),
});
export type MktSaveConnection = z.infer<typeof mktSaveConnectionSchema>;

// ── Đồng bộ ─────────────────────────────────────────────────────────────────

export const MKT_SYNC_PARTS = ['channels', 'posts', 'ads'] as const;
export const mktSyncPartSchema = z.enum(MKT_SYNC_PARTS);
export type MktSyncPart = z.infer<typeof mktSyncPartSchema>;

export const mktSyncStatusSchema = z.object({
  running: z.boolean(),
  /** Mỗi phần một dòng: lần chạy xong gần nhất và lỗi (nếu có). */
  parts: z.array(
    z.object({
      part: mktSyncPartSchema,
      lastRunAt: z.string().nullable(),
      lastOkAt: z.string().nullable(),
      lastError: z.string().nullable(),
    }),
  ),
  /** Đồng bộ tự động mỗi giờ. */
  nextRunAt: z.string().nullable(),
});
export type MktSyncStatus = z.infer<typeof mktSyncStatusSchema>;

// ── Quản lý kênh ────────────────────────────────────────────────────────────

export const MKT_PLATFORMS = ['facebook', 'instagram', 'youtube', 'tiktok', 'zalo', 'other'] as const;
export const mktPlatformSchema = z.enum(MKT_PLATFORMS);
export type MktPlatform = z.infer<typeof mktPlatformSchema>;

export const mktChannelSchema = z.object({
  /** '<nền tảng>:<mã ngoài>', ví dụ 'facebook:704841222706761'. */
  id: z.string(),
  platform: mktPlatformSchema,
  name: z.string(),
  avatarUrl: z.string().nullable(),
  /** Mã trang/kênh trên nền tảng (Page id, mã kênh YouTube…). */
  externalId: z.string(),
  /** Link mở kênh trên nền tảng (nếu dựng được). */
  url: z.string().nullable(),
  /** Rocket: socialAccountId (đăng bài) và inboxId (hộp thư, bình luận). null khi kênh không có phần đó. */
  socialAccountId: z.string().nullable(),
  inboxId: z.string().nullable(),
  canPublish: z.boolean(),
  canMessage: z.boolean(),
  /** 'active' | 'needs_reconnect' | 'disconnected'. */
  status: z.enum(['active', 'needs_reconnect', 'disconnected']),
  statusNote: z.string().nullable(),
  /** Chủ bật để theo dõi trên Social và đồng bộ bài. */
  enabled: z.boolean(),
  /** Nhãn nhóm tự đặt (công ty, thương hiệu). */
  label: z.string().nullable(),
  lastSyncedAt: z.string().nullable(),
});
export type MktChannel = z.infer<typeof mktChannelSchema>;

export const mktPatchChannelSchema = z
  .object({ enabled: z.boolean(), label: z.string().trim().max(60).nullable() })
  .partial();
export type MktPatchChannel = z.infer<typeof mktPatchChannelSchema>;

// ── Social (bài đăng, lịch, số liệu kênh) ───────────────────────────────────

export const MKT_POST_STATUSES = ['draft', 'scheduled', 'publishing', 'published', 'partial', 'failed', 'cancelled', 'missed'] as const;
export const mktPostStatusSchema = z.enum(MKT_POST_STATUSES);
export type MktPostStatus = z.infer<typeof mktPostStatusSchema>;

export const mktPostSchema = z.object({
  /** '<channelId>#<mã bài>' để một bài đăng nhiều kênh thành nhiều dòng. */
  id: z.string(),
  channelId: z.string(),
  channelName: z.string(),
  platform: mktPlatformSchema,
  /** Nguồn: bài lên lịch qua Rocket hay bài đọc trực tiếp từ Page. */
  source: z.enum(['scheduler', 'page']),
  status: mktPostStatusSchema,
  postType: z.string().nullable(),
  text: z.string(),
  permalink: z.string().nullable(),
  scheduledAt: z.string().nullable(),
  publishedAt: z.string().nullable(),
  errorMessage: z.string().nullable(),
  title: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  mediaCount: z.number().nullable(),
  /** Video dọc (Reels/Shorts): hiển thị khung 9:16. */
  isVertical: z.boolean(),
  /** Độ dài video (giây), null khi không phải video hoặc chưa biết. */
  lengthS: z.number().nullable(),
  /** Số đo mới nhất (Composio). null khi chưa đo. */
  metrics: z.lazy(() => mktPostMetricsSchema).nullable(),
  /** Phân tích hook/công thức + kiểm duyệt (GenBot). null khi chưa phân tích. */
  analysis: z.lazy(() => mktPostAnalysisSchema).nullable(),
});
export type MktPost = z.infer<typeof mktPostSchema>;

/** Một lần chụp số đo bài. Thiếu số thì null, không bao giờ 0 giả. */
export const mktPostMetricsSchema = z.object({
  views: z.number().nullable(),
  reach: z.number().nullable(),
  reactions: z.number().nullable(),
  comments: z.number().nullable(),
  shares: z.number().nullable(),
  /** ISO lúc chụp. */
  capturedAt: z.string(),
  /** Tuổi bài lúc chụp (giờ). */
  ageHours: z.number().nullable(),
  /** view ÷ trung vị view cùng kênh cùng định dạng (không tính chính bài), null khi chưa đủ mẫu. */
  outlier: z.number().nullable(),
  /** Nhãn R1 của chủ: A ≥ 3× trung vị, C < 1/3, còn lại B. */
  grade: z.enum(['A', 'B', 'C']).nullable(),
});
export type MktPostMetrics = z.infer<typeof mktPostMetricsSchema>;

export const mktCheckSchema = z.object({ key: z.string(), label: z.string(), ok: z.boolean(), note: z.string().nullable() });
export type MktCheck = z.infer<typeof mktCheckSchema>;

export const mktPostAnalysisSchema = z.object({
  status: z.enum(['pending', 'done', 'error']),
  /** Câu hook nguyên văn (câu/dòng mở đầu). */
  hook: z.string().nullable(),
  /** Mã kiểu hook trong bộ phân loại (xem marketing/analysis/taxonomy.ts). */
  hookType: z.string().nullable(),
  hookTypeLabel: z.string().nullable(),
  /** Công thức hook của chủ (Hook 1 kinh điển, Hook 2 khi bí, 3W…) hoặc 'khac'. */
  formula: z.string().nullable(),
  formulaLabel: z.string().nullable(),
  /** Trụ content 1–5, null khi không thuộc trụ nào. */
  pillar: z.number().int().nullable(),
  pillarLabel: z.string().nullable(),
  /** Dạng 4A: actionable | aspirational | analytical | anthropological. */
  format4a: z.string().nullable(),
  cta: z.string().nullable(),
  /** Điểm hook 1–5 theo bot. */
  hookScore: z.number().nullable(),
  reason: z.string().nullable(),
  checks: z.array(mktCheckSchema),
  /** Kiểm duyệt: dat = đạt, can-sua = cần sửa trước khi đăng, chua-kiem = chưa chạy. */
  verdict: z.enum(['dat', 'can-sua', 'chua-kiem']),
  analyzedAt: z.string().nullable(),
});
export type MktPostAnalysis = z.infer<typeof mktPostAnalysisSchema>;

export const mktPostsQuerySchema = z.object({
  channelId: z.string().optional(),
  platform: mktPlatformSchema.optional(),
  status: mktPostStatusSchema.optional(),
  /** ISO, lọc theo thời điểm hẹn hoặc đăng. */
  from: z.string().optional(),
  to: z.string().optional(),
  q: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});
export type MktPostsQuery = z.infer<typeof mktPostsQuerySchema>;

export const mktChannelStatsSchema = z.object({
  channelId: z.string(),
  channelName: z.string(),
  platform: mktPlatformSchema,
  avatarUrl: z.string().nullable(),
  publishedInRange: z.number(),
  scheduledUpcoming: z.number(),
  failedInRange: z.number(),
  lastPublishedAt: z.string().nullable(),
  /** Tin nhắn đã gửi trong khoảng (người + bot), null khi nguồn không có. */
  messagesSent: z.number().nullable(),
});
export type MktChannelStats = z.infer<typeof mktChannelStatsSchema>;

export const mktSocialOverviewSchema = z.object({
  from: z.string(),
  to: z.string(),
  totals: z.object({
    channels: z.number(),
    published: z.number(),
    scheduledUpcoming: z.number(),
    failed: z.number(),
    messagesSent: z.number().nullable(),
    botMessagesSent: z.number().nullable(),
  }),
  /** Mỗi ngày trong khoảng (YYYY-MM-DD theo giờ của chủ): số bài đã đăng. */
  daily: z.array(z.object({ day: z.string(), published: z.number(), messagesSent: z.number().nullable() })),
  channels: z.array(mktChannelStatsSchema),
});
export type MktSocialOverview = z.infer<typeof mktSocialOverviewSchema>;

// ── Quảng cáo ───────────────────────────────────────────────────────────────

export const mktAdAccountSchema = z.object({
  id: z.string(),
  /** 'act_123…' (để mở Ads Manager). */
  externalId: z.string(),
  name: z.string(),
  currency: z.string(),
  timezone: z.string(),
  /** Loại kết quả Meta đếm là "chuyển đổi" (ví dụ bắt đầu trò chuyện). */
  resultType: z.string().nullable(),
  enabled: z.boolean(),
  targetCpa: z.number().nullable(),
  monthlyBudget: z.number().nullable(),
  lastSyncedAt: z.string().nullable(),
  syncError: z.string().nullable(),
});
export type MktAdAccount = z.infer<typeof mktAdAccountSchema>;

export const mktPatchAdAccountSchema = z
  .object({
    enabled: z.boolean(),
    targetCpa: z.number().positive().nullable(),
    monthlyBudget: z.number().positive().nullable(),
  })
  .partial();
export type MktPatchAdAccount = z.infer<typeof mktPatchAdAccountSchema>;

export const mktAdKpisSchema = z.object({
  spend: z.number(),
  impressions: z.number(),
  clicks: z.number(),
  results: z.number(),
  cpa: z.number().nullable(),
  ctr: z.number().nullable(),
  cpc: z.number().nullable(),
  cpm: z.number().nullable(),
});
export type MktAdKpis = z.infer<typeof mktAdKpisSchema>;

export const mktAdEntitySchema = z.object({
  id: z.string(),
  accountId: z.string(),
  level: z.enum(['campaign', 'adset']),
  externalId: z.string(),
  parentExternalId: z.string().nullable(),
  parentName: z.string().nullable(),
  name: z.string(),
  status: z.string(),
  dailyBudget: z.number().nullable(),
  lifetimeBudget: z.number().nullable(),
  kpis: mktAdKpisSchema,
  /** Link mở đúng đối tượng trong Ads Manager. */
  adsManagerUrl: z.string(),
});
export type MktAdEntity = z.infer<typeof mktAdEntitySchema>;

export const MKT_AD_ACTIONS = ['off_now', 'off', 'up', 'watch'] as const;
export const mktAdActionSchema = z.enum(MKT_AD_ACTIONS);
export type MktAdAction = z.infer<typeof mktAdActionSchema>;

export const mktAdRecommendationSchema = z.object({
  id: z.number(),
  accountId: z.string(),
  level: z.enum(['campaign', 'adset']),
  entityExternalId: z.string(),
  entityName: z.string(),
  action: mktAdActionSchema,
  /** 'R1' | 'R2' | 'R4' … */
  rule: z.string(),
  /** Câu tiếng Việt kèm con số làm căn cứ. */
  reason: z.string(),
  status: z.enum(['open', 'done', 'snoozed']),
  createdAt: z.string(),
  updatedAt: z.string(),
  snoozedUntil: z.string().nullable(),
  adsManagerUrl: z.string(),
});
export type MktAdRecommendation = z.infer<typeof mktAdRecommendationSchema>;

export const mktAdsOverviewSchema = z.object({
  accountId: z.string(),
  currency: z.string(),
  from: z.string(),
  to: z.string(),
  kpis: mktAdKpisSchema,
  /** Cùng độ dài khoảng ngay trước đó, để so sánh. null khi chưa đủ dữ liệu. */
  previous: mktAdKpisSchema.nullable(),
  daily: z.array(z.object({ day: z.string(), spend: z.number(), results: z.number(), cpa: z.number().nullable() })),
  /** Nhịp ngân sách tháng: đã tiêu từ đầu tháng và dự phóng cuối tháng. */
  budget: z
    .object({ monthlyBudget: z.number(), spentMonthToDate: z.number(), projectedMonth: z.number(), pacePct: z.number() })
    .nullable(),
  campaigns: z.array(mktAdEntitySchema),
  /** Ngày cuối có số liệu chốt (theo giờ tài khoản). */
  closedThrough: z.string().nullable(),
});
export type MktAdsOverview = z.infer<typeof mktAdsOverviewSchema>;

export const mktAdsOverviewQuerySchema = z.object({
  accountId: z.string(),
  days: z.coerce.number().int().refine((n) => [7, 14, 30].includes(n)).default(7),
});

export const mktRecommendationActionSchema = z.object({ action: z.enum(['done', 'snooze', 'reopen']) });

// ── Quảng cáo: Composio (ghi được) + chế độ agent ────────────────────────────

export const MKT_AD_SOURCES = ['rocket', 'composio'] as const;
export type MktAdSource = (typeof MKT_AD_SOURCES)[number];

/** manual: chủ tự bấm · approve: agent đề xuất, chủ duyệt · auto: agent tự làm trong giới hạn an toàn. */
export const MKT_AD_AGENT_MODES = ['manual', 'approve', 'auto'] as const;
export const mktAdAgentModeSchema = z.enum(MKT_AD_AGENT_MODES);
export type MktAdAgentMode = z.infer<typeof mktAdAgentModeSchema>;

export const mktAdAgentSchema = z.object({
  mode: mktAdAgentModeSchema,
  /** bots.id; null = chỉ dùng luật có sẵn. */
  botId: z.string().nullable(),
  botName: z.string().nullable(),
  /** Mỗi lần đổi ngân sách tự động tối đa bao nhiêu % (auto). */
  maxStepPct: z.number(),
  /** Trần ngân sách ngày (tiền tệ tài khoản) mà agent được đặt; null = không trần. */
  maxDailyBudget: z.number().nullable(),
  lastReviewDay: z.string().nullable(),
});
export type MktAdAgent = z.infer<typeof mktAdAgentSchema>;

export const mktPatchAdAgentSchema = z
  .object({
    mode: mktAdAgentModeSchema,
    botId: z.string().min(1).nullable(),
    maxStepPct: z.number().min(1).max(100),
    maxDailyBudget: z.number().positive().nullable(),
  })
  .partial();
export type MktPatchAdAgent = z.infer<typeof mktPatchAdAgentSchema>;

/** Tài khoản quảng cáo kèm nguồn, quyền ghi và cấu hình agent (trả trong /ads/accounts). */
export const mktAdAccountFullSchema = mktAdAccountSchema.extend({
  source: z.enum(MKT_AD_SOURCES),
  /** true khi đọc/ghi qua Composio: tắt/bật, đổi ngân sách ngay trong AIOS. */
  canWrite: z.boolean(),
  agent: mktAdAgentSchema,
  /** Số thao tác đang chờ duyệt. */
  pendingActions: z.number().int(),
});
export type MktAdAccountFull = z.infer<typeof mktAdAccountFullSchema>;

export const MKT_AD_ACTION_KINDS = ['pause', 'resume', 'budget'] as const;
export const mktAdActionKindSchema = z.enum(MKT_AD_ACTION_KINDS);
export type MktAdActionKind = z.infer<typeof mktAdActionKindSchema>;

export const MKT_AD_ACTION_STATUSES = ['pending', 'applied', 'failed', 'rejected'] as const;
export type MktAdActionStatus = (typeof MKT_AD_ACTION_STATUSES)[number];

export const mktAdOpSchema = z.object({
  id: z.number(),
  accountId: z.string(),
  accountName: z.string(),
  currency: z.string(),
  level: z.enum(['campaign', 'adset']),
  entityExternalId: z.string(),
  entityName: z.string(),
  kind: mktAdActionKindSchema,
  fromBudget: z.number().nullable(),
  toBudget: z.number().nullable(),
  reason: z.string(),
  source: z.enum(['owner', 'rule', 'bot']),
  botName: z.string().nullable(),
  status: z.enum(MKT_AD_ACTION_STATUSES),
  error: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
  appliedAt: z.string().nullable(),
  adsManagerUrl: z.string(),
});
export type MktAdOp = z.infer<typeof mktAdOpSchema>;

/** Chủ thao tác trực tiếp (áp dụng ngay) hoặc bot đề xuất (theo chế độ agent). */
export const mktAdOpCreateSchema = z
  .object({
    level: z.enum(['campaign', 'adset']),
    entityExternalId: z.string().min(1).max(64),
    kind: mktAdActionKindSchema,
    /** Bắt buộc khi kind = budget: ngân sách ngày mới, đơn vị chính của tiền tệ tài khoản (VND, USD…). */
    toBudget: z.number().positive().optional(),
    reason: z.string().trim().max(1000).default(''),
  })
  .refine((v) => v.kind !== 'budget' || v.toBudget !== undefined, { message: 'Nhập ngân sách ngày mới.' });
export type MktAdOpCreate = z.infer<typeof mktAdOpCreateSchema>;

export const mktAdOpDecisionSchema = z.object({ decision: z.enum(['approve', 'reject']) });
