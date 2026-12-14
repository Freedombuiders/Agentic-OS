import { z } from 'zod';
import { BRAIN_PATHS } from './brain-layout.js';

// Kho nội dung theo Viral Content Model của Brendan Kane (docs/CONTENT-KANE.md).
// Vòng: Dream 100 → Format (Gold/Silver/Bronze) → Ý tưởng → Sản xuất (GenBot) → Đăng (lưu URL) → Đo & học.
// Hợp đồng chung giữa server (/api/kane, MCP "aios" kane_*) và web (/content).

// ── Format ────────────────────────────────────────────────────────────────
/** confirmed: creator lặp ≥5 lần vẫn ăn · watching: 2–4 lần, cần thêm dữ liệu · trend: nhất thời, không dựng ý tưởng dài hạn. */
export const KANE_FORMAT_STATUSES = ['confirmed', 'watching', 'trend'] as const;
export type KaneFormatStatus = (typeof KANE_FORMAT_STATUSES)[number];
export const KANE_FORMAT_STATUS_LABELS: Record<KaneFormatStatus, string> = { confirmed: 'Đã xác nhận', watching: 'Đang theo dõi', trend: 'Trend' };

export const KANE_PLATFORMS = ['youtube', 'facebook', 'tiktok', 'instagram', 'linkedin'] as const;
export type KanePlatform = (typeof KANE_PLATFORMS)[number];
export const KANE_PLATFORM_LABELS: Record<KanePlatform, string> = { youtube: 'YouTube', facebook: 'Facebook', tiktok: 'TikTok', instagram: 'Instagram', linkedin: 'LinkedIn' };

/** Loại nội dung, quyết định độ dài và skill viết. */
export const KANE_MEDIA = ['short', 'long', 'post'] as const;
export type KaneMedia = (typeof KANE_MEDIA)[number];
export const KANE_MEDIA_LABELS: Record<KaneMedia, string> = { short: 'Video ngắn', long: 'YouTube dài', post: 'Bài viết' };

/** 5 yếu tố đẩy lên và 4 yếu tố kéo xuống (Brendan Kane). Giá trị mỗi ô: 0 không · 1 một phần · 2 có. */
export const KANE_UP_DRIVERS = ['cleverness', 'absurdity', 'perspective', 'connection', 'tension'] as const;
export const KANE_UP_LABELS: Record<(typeof KANE_UP_DRIVERS)[number], string> = {
  cleverness: 'Thông minh', absurdity: 'Phi lý / bất ngờ', perspective: 'Đổi góc nhìn', connection: 'Kết nối người xem', tension: 'Tạo căng thẳng',
};
export const KANE_DOWN_DRIVERS = ['overBranding', 'overProduction', 'stock', 'standardized'] as const;
export const KANE_DOWN_LABELS: Record<(typeof KANE_DOWN_DRIVERS)[number], string> = {
  overBranding: 'Thương hiệu quá đà', overProduction: 'Làm quá kỹ', stock: 'Ảnh/video stock', standardized: 'Thẩm mỹ rập khuôn',
};
const driverMark = z.number().int().min(0).max(2);

export const kaneBeatSchema = z.object({ at: z.string().trim().max(40).default(''), label: z.string().trim().min(1).max(120), note: z.string().trim().max(300).default('') });
export type KaneBeat = z.infer<typeof kaneBeatSchema>;

export const kaneFormatInputSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên format').max(120),
  status: z.enum(KANE_FORMAT_STATUSES).default('watching'),
  media: z.enum(KANE_MEDIA).default('short'),
  repeatCount: z.number().int().min(0).max(10000).default(0),
  /** Creator nguồn (tên hiển thị). */
  sources: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  beats: z.array(kaneBeatSchema).max(20).default([]),
  coreDrivers: z.array(z.enum(KANE_UP_DRIVERS)).max(5).default([]),
  /** Tên skill Kane dùng để viết, vd "mkt-kane-reels-paste-this-tag-listicle". */
  skill: z.string().trim().max(120).default(''),
  /** Mức nền = mode lượt xem; ngưỡng Gold mặc định 5× mức nền, Bronze dưới trung vị. */
  baselineViews: z.number().int().min(0).nullable().default(null),
  goldThreshold: z.number().int().min(0).nullable().default(null),
  bronzeThreshold: z.number().int().min(0).nullable().default(null),
  notes: z.string().max(5000).default(''),
});
export type KaneFormatInput = z.infer<typeof kaneFormatInputSchema>;
export const kaneFormatPatchSchema = kaneFormatInputSchema.partial();

export const kaneFormatSchema = kaneFormatInputSchema.extend({
  id: z.string(),
  /** Bài của mình đã làm với format này, theo hạng. */
  results: z.object({ gold: z.number(), silver: z.number(), bronze: z.number(), pending: z.number() }),
  gsbCount: z.object({ gold: z.number(), silver: z.number(), bronze: z.number() }),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type KaneFormat = z.infer<typeof kaneFormatSchema>;

export const KANE_TIERS = ['gold', 'silver', 'bronze'] as const;
export type KaneTier = (typeof KANE_TIERS)[number];
export const KANE_TIER_LABELS: Record<KaneTier, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

export const kaneGsbInputSchema = z.object({
  /** Video trong Dream 100 (vd "youtube:abc"); bỏ trống khi nhập tay. */
  videoId: z.string().max(200).nullable().default(null),
  title: z.string().trim().min(1).max(300),
  url: z.string().trim().max(1000).default(''),
  views: z.number().int().min(0).nullable().default(null),
  tier: z.enum(KANE_TIERS),
  eov: z.string().trim().max(80).default(''),
  tactics: z.string().trim().max(500).default(''),
  up: z.array(driverMark).length(5).default([0, 0, 0, 0, 0]),
  down: z.array(driverMark).length(4).default([0, 0, 0, 0]),
});
export type KaneGsbInput = z.infer<typeof kaneGsbInputSchema>;
export const kaneGsbRowSchema = kaneGsbInputSchema.extend({ id: z.string(), formatId: z.string(), createdAt: z.string() });
export type KaneGsbRow = z.infer<typeof kaneGsbRowSchema>;

/** Cùng vòng trạng thái với sổ bài học (Học từ bài đăng). */
export const KANE_HYPOTHESIS_STATUSES = ['gia-thuyet', 'dang-thu', 'da-kiem-chung', 'bi-bac-bo'] as const;
export type KaneHypothesisStatus = (typeof KANE_HYPOTHESIS_STATUSES)[number];
export const KANE_HYPOTHESIS_LABELS: Record<KaneHypothesisStatus, string> = { 'gia-thuyet': 'Giả thuyết', 'dang-thu': 'Đang thử', 'da-kiem-chung': 'Đã kiểm chứng', 'bi-bac-bo': 'Bị bác bỏ' };
export const kaneHypothesisInputSchema = z.object({
  text: z.string().trim().min(1).max(500),
  evidence: z.string().trim().max(500).default(''),
  status: z.enum(KANE_HYPOTHESIS_STATUSES).default('gia-thuyet'),
});
export const kaneHypothesisSchema = kaneHypothesisInputSchema.extend({
  id: z.string(), formatId: z.string(),
  /** "H1", "H2"… theo thứ tự tạo trong format. */
  code: z.string(),
  /** Đường dẫn note trong sổ bài học khi đã gửi sang. */
  lessonPath: z.string().nullable(),
  createdAt: z.string(), updatedAt: z.string(),
});
export type KaneHypothesis = z.infer<typeof kaneHypothesisSchema>;

export const kaneFormatDetailSchema = z.object({ format: kaneFormatSchema, gsb: z.array(kaneGsbRowSchema), hypotheses: z.array(kaneHypothesisSchema) });
export type KaneFormatDetail = z.infer<typeof kaneFormatDetailSchema>;

// ── Ý tưởng (mở rộng dream_ideas) ─────────────────────────────────────────
export const KANE_EOVS = ['aha', 'curiosity', 'perspective', 'clarity', 'inspiration', 'validation', 'belonging', 'satisfaction', 'gut-punch', 'calm', 'urgency', 'excitement', 'confidence'] as const;
export type KaneEov = (typeof KANE_EOVS)[number];
export const KANE_EOV_LABELS: Record<KaneEov, string> = {
  aha: 'Aha', curiosity: 'Tò mò', perspective: 'Đổi góc nhìn', clarity: 'Rõ ràng', inspiration: 'Cảm hứng', validation: 'Được đồng cảm',
  belonging: 'Thuộc về', satisfaction: 'Thoả mãn', 'gut-punch': 'Chạm mạnh', calm: 'Bình an', urgency: 'Cấp bách', excitement: 'Háo hức', confidence: 'Tự tin',
};
/** 5 góc generalist. */
export const KANE_ANGLES = ['money', 'time', 'status', 'fear', 'curiosity'] as const;
export type KaneAngle = (typeof KANE_ANGLES)[number];
export const KANE_ANGLE_LABELS: Record<KaneAngle, string> = { money: 'Tiền', time: 'Thời gian', status: 'Địa vị', fear: 'Nỗi sợ', curiosity: 'Tò mò' };

/** inbox: mới · shortlist: đã chọn · assigned: đã giao GenBot · discarded: bỏ. */
export const KANE_IDEA_STATUSES = ['inbox', 'shortlist', 'assigned', 'discarded'] as const;
export type KaneIdeaStatus = (typeof KANE_IDEA_STATUSES)[number];

export const kaneIdeaFieldsSchema = z.object({
  formatId: z.string().nullable().default(null),
  eov: z.enum(KANE_EOVS).nullable().default(null),
  angle: z.enum(KANE_ANGLES).nullable().default(null),
  lastDab: z.string().trim().max(300).default(''),
  /** Hạng 1–5, 1 là mạnh nhất (Kane). null = chưa chấm. */
  rank: z.number().int().min(1).max(5).nullable().default(null),
  /** Giả thuyết bài này kiểm, vd "H2" hoặc câu đầy đủ. */
  hypothesis: z.string().trim().max(300).default(''),
  media: z.enum(KANE_MEDIA).nullable().default(null),
  /** Thương hiệu và kênh đích gợi ý (mkt_channels.id). Trống = chưa gán. */
  brandId: z.string().max(100).nullable().default(null),
  channelIds: z.array(z.string().min(1).max(200)).max(20).default([]),
});
export const kaneIdeaCreateSchema = kaneIdeaFieldsSchema.extend({
  title: z.string().trim().min(1).max(200),
  summary: z.string().max(2000).default(''),
  videoId: z.string().max(200).nullable().default(null),
});
export type KaneIdeaCreate = z.infer<typeof kaneIdeaCreateSchema>;
export const kaneIdeaPatchSchema = kaneIdeaFieldsSchema.partial().extend({
  title: z.string().trim().min(1).max(200).optional(),
  summary: z.string().max(2000).optional(),
  status: z.enum(KANE_IDEA_STATUSES).optional(),
});
export const kaneIdeaSchema = z.object({
  id: z.number(),
  title: z.string(),
  summary: z.string(),
  status: z.enum(KANE_IDEA_STATUSES),
  source: z.enum(['manual', 'auto', 'bot']),
  formatId: z.string().nullable(),
  formatName: z.string().nullable(),
  formatStatus: z.enum(KANE_FORMAT_STATUSES).nullable(),
  eov: z.enum(KANE_EOVS).nullable(),
  angle: z.enum(KANE_ANGLES).nullable(),
  lastDab: z.string(),
  rank: z.number().nullable(),
  hypothesis: z.string(),
  media: z.enum(KANE_MEDIA).nullable(),
  brandId: z.string().nullable(),
  channelIds: z.array(z.string()),
  video: z.object({ id: z.string(), title: z.string(), url: z.string(), channelName: z.string(), ratio: z.number().nullable(), views: z.number().nullable() }).nullable(),
  /** Brand khác đã lấy cùng video gốc (cùng ngách thì dễ đụng khán giả). */
  alsoUsedBy: z.array(z.object({ brandId: z.string(), brandName: z.string(), ideaId: z.number(), status: z.string(), angle: z.string().nullable(), daysAgo: z.number(), conflict: z.boolean() })).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type KaneIdea = z.infer<typeof kaneIdeaSchema>;

// ── Sản xuất (bảng cột) ───────────────────────────────────────────────────
/** working: GenBot đang làm · review: chờ duyệt · approved: đã duyệt, chờ đăng · published: đã đăng, đang đo · ranked: đã xếp hạng 7 ngày · discarded: bỏ. */
export const KANE_STAGES = ['working', 'review', 'approved', 'published', 'ranked', 'discarded'] as const;
export type KaneStage = (typeof KANE_STAGES)[number];
export const KANE_STAGE_LABELS: Record<KaneStage, string> = {
  working: 'GenBot đang làm', review: 'Chờ duyệt', approved: 'Đã duyệt · chờ đăng', published: 'Đã đăng · đang đo', ranked: 'Đã xếp hạng', discarded: 'Đã bỏ',
};
/** Bước con khi stage = working. */
export const KANE_STEPS = ['write', 'review', 'video'] as const;
export type KaneStep = (typeof KANE_STEPS)[number];
export const KANE_STEP_STATES = ['off', 'todo', 'doing', 'done'] as const;
export type KaneStepState = (typeof KANE_STEP_STATES)[number];

export const KANE_VIDEO_MODES = ['studio', 'self-shot', 'flow', 'ghost', 'viral', 'higgsfield', 'topview', 'none'] as const;
export type KaneVideoMode = (typeof KANE_VIDEO_MODES)[number];
export const KANE_VIDEO_MODE_LABELS: Record<KaneVideoMode, string> = {
  studio: 'Video Studio tự dựng',
  'self-shot': 'Tony tự quay · bot chuẩn bị bối cảnh và giọng',
  flow: 'Google Flow qua bot "Acts as me"',
  ghost: 'Talking Head Editor · chủ tải footage lên',
  viral: 'Viral Shorts (master prompt)',
  higgsfield: 'Higgsfield AI (OAuth MCP · video điện ảnh)',
  topview: 'TopView AI (OAuth MCP · avatar UGC & video ads)',
  none: 'Không làm video (bài viết)',
};
/** review: chờ chủ duyệt · auto: tự đăng nếu đạt ngưỡng điểm và format đã xác nhận, không thì về chờ duyệt. */
export const KANE_AFTER = ['review', 'auto'] as const;
export type KaneAfter = (typeof KANE_AFTER)[number];

/** 8 yếu tố chấm so với video Gold (gold-comparison-reviewer), mỗi yếu tố 0–5. */
export const KANE_SCORE_DRIVERS = ['first3s', 'generalist', 'connection', 'tension', 'cleverness', 'novelty', 'eov', 'cta'] as const;
export const KANE_SCORE_LABELS: Record<(typeof KANE_SCORE_DRIVERS)[number], string> = {
  first3s: '3 giây đầu', generalist: 'Góc generalist', connection: 'Kết nối người xem', tension: 'Tạo căng thẳng',
  cleverness: 'Thông minh', novelty: 'Bất ngờ', eov: 'Cảm xúc rõ', cta: 'CTA không ra lệnh',
};
export const kaneScoreSchema = z.object({
  /** Tổng 0–100 do Bot Kiểm duyệt chấm. */
  total: z.number().int().min(0).max(100),
  drivers: z.record(z.enum(KANE_SCORE_DRIVERS), z.number().int().min(0).max(5)).optional(),
  /** Tỷ lệ % Cảm xúc / Dữ kiện / Vui (Communication Algorithm). */
  mix: z.object({ feelings: z.number().min(0).max(100), facts: z.number().min(0).max(100), fun: z.number().min(0).max(100) }).optional(),
  fixes: z.array(z.string().max(300)).max(5).optional(),
  rewrites: z.number().int().min(0).max(10).optional(),
});
export type KaneScore = z.infer<typeof kaneScoreSchema>;

/** Một lần đăng = một kênh cụ thể (mkt_channels.id). Việc cũ chưa có kênh dùng mã "unassigned:<platform>". */
export const kanePublicationSchema = z.object({
  channelId: z.string(),
  /** Tên kênh (từ mkt_channels); null khi kênh không còn hoặc là mã unassigned. */
  channelName: z.string().nullable(),
  platform: z.enum(KANE_PLATFORMS),
  /** Bản riêng của kênh: hook và caption. Trống = dùng kịch bản chung. */
  hook: z.string(),
  caption: z.string(),
  /** Khung giờ đăng đã xếp (ISO). */
  slotAt: z.string().nullable(),
  /** Hạng và tỉ lệ so với mức nền của chính kênh, khi đã có d7. */
  tier: z.enum(['gold', 'silver', 'bronze']).nullable(),
  ratio: z.number().nullable(),
  /** pending: chọn đăng nhưng chưa đăng · posted: đã đăng, có URL · failed: lỗi · skipped: không đăng kênh này. */
  status: z.enum(['pending', 'posted', 'failed', 'skipped']),
  url: z.string().max(1000).nullable(),
  account: z.string().max(200).nullable(),
  /** true khi URL do bot/API tự ghi, false khi chủ dán tay. */
  auto: z.boolean(),
  postedAt: z.string().nullable(),
  error: z.string().nullable(),
  /** Số đo theo mốc (cập nhật bởi bot Đăng & Đo hoặc nhập tay). */
  metrics: z.object({ h24: z.number().nullable(), h72: z.number().nullable(), d7: z.number().nullable() }),
});
export type KanePublication = z.infer<typeof kanePublicationSchema>;

export const kaneJobEventSchema = z.object({ at: z.string(), text: z.string() });

export const kaneJobSchema = z.object({
  id: z.string(),
  title: z.string(),
  ideaId: z.number().nullable(),
  formatId: z.string().nullable(),
  formatName: z.string().nullable(),
  brandId: z.string().nullable(),
  media: z.enum(KANE_MEDIA),
  skill: z.string(),
  stage: z.enum(KANE_STAGES),
  steps: z.record(z.enum(KANE_STEPS), z.enum(KANE_STEP_STATES)),
  videoMode: z.enum(KANE_VIDEO_MODES),
  after: z.enum(KANE_AFTER),
  platforms: z.array(z.enum(KANE_PLATFORMS)),
  /** Kênh đích (mkt_channels.id), mỗi kênh một publication. */
  channelIds: z.array(z.string()),
  score: kaneScoreSchema.nullable(),
  /** Kịch bản bản cuối (markdown) và link thành phẩm. */
  script: z.string(),
  assetUrl: z.string().nullable(),
  /** Việc Video Studio dựng video của bài này (studio_jobs.id). */
  studioJobId: z.string().nullable(),
  contentId: z.string().nullable(),
  agentTaskId: z.string().nullable(),
  botName: z.string().nullable(),
  /** Đường dẫn mở thẳng luồng chat GenBot của việc sản xuất (/genbot?bot=…&thread=…). */
  chatUrl: z.string().nullable(),
  /** Câu bot đang chờ chủ trả lời (vd "Chờ Tony gửi nhật ký ngày 1–7"). */
  waitingFor: z.string().nullable(),
  scheduledAt: z.string().nullable(),
  publishedAt: z.string().nullable(),
  tier: z.enum(KANE_TIERS).nullable(),
  /** Lượt xem / mức nền kênh sau 7 ngày. */
  ratio: z.number().nullable(),
  publications: z.array(kanePublicationSchema),
  events: z.array(kaneJobEventSchema),
  intent: z.object({ eov: z.enum(KANE_EOVS).nullable(), angle: z.enum(KANE_ANGLES).nullable(), lastDab: z.string(), hypothesis: z.string() }),
  /** Lần duyệt còn hiệu lực: ai duyệt, lúc nào, mã băm của kịch bản + thành phẩm + caption từng kênh lúc duyệt. Sửa sau duyệt thì null và việc về Chờ duyệt. */
  approval: z.object({ hash: z.string(), by: z.string(), at: z.string(), auto: z.boolean() }).nullable(),
  /** Gói bối cảnh đã đóng băng lúc giao (job_bundle_get). null với việc cũ. */
  bundleAt: z.string().nullable(),
  /** Người phụ trách (theo kênh đầu tiên). */
  ownerId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type KaneJob = z.infer<typeof kaneJobSchema>;

/** POST /api/kane/jobs/dispatch — giao các ý tưởng đã chọn cho GenBot. */
export const kaneDispatchSchema = z.object({
  ideaIds: z.array(z.number().int()).min(1).max(20),
  /** bots.id của bot biên kịch (vai noi-dung). Bỏ trống = bot mặc định trong cài đặt Kane. */
  botId: z.string().max(100).optional(),
  steps: z.object({ write: z.boolean().default(true), review: z.boolean().default(true), video: z.boolean().default(true) }),
  videoMode: z.enum(KANE_VIDEO_MODES).default('studio'),
  after: z.enum(KANE_AFTER).default('review'),
  /** Bỏ qua khi có channelIds (nền tảng suy từ kênh). Chỉ còn cho việc cũ. */
  platforms: z.array(z.enum(KANE_PLATFORMS)).max(5).default([]),
  /** Bắt buộc: brand và các kênh đích thuộc brand đó. */
  brandId: z.string().min(1, 'Chọn thương hiệu').max(100),
  channelIds: z.array(z.string().min(1).max(200)).min(1, 'Chọn ít nhất một kênh').max(20),
});
export type KaneDispatch = z.infer<typeof kaneDispatchSchema>;

/** PATCH /api/kane/jobs/:id — chủ thao tác trên bảng. */
/** stage chỉ nhận các bước chuyển hợp lệ (server kiểm): review→approved (như nút Duyệt), approved→review (bỏ duyệt), *→discarded, published→ranked kèm tier. */
export const kaneJobPatchSchema = z.object({
  stage: z.enum(KANE_STAGES).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  script: z.string().max(50000).optional(),
  platforms: z.array(z.enum(KANE_PLATFORMS)).max(5).optional(),
  channelIds: z.array(z.string().min(1).max(200)).min(1).max(20).optional(),
  scheduledAt: z.string().max(40).nullable().optional(),
  tier: z.enum(KANE_TIERS).nullable().optional(),
  ratio: z.number().min(0).nullable().optional(),
});

/** POST /api/kane/jobs/bulk-approve và /bulk-discard */
export const kaneBulkSchema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(100) });

/** PUT /api/kane/jobs/:id/publications/:platform — lưu URL đã đăng (dán tay hoặc bot). */
/** PUT /api/kane/jobs/:id/channels/:channelId — một lần đăng của một kênh. (Route cũ .../publications/:platform vẫn nhận, khớp kênh duy nhất của nền tảng đó.) */
export const kanePublicationInputSchema = z.object({
  hook: z.string().max(500).optional(),
  caption: z.string().max(5000).optional(),
  slotAt: z.string().max(40).nullable().optional(),
  status: z.enum(['pending', 'posted', 'failed', 'skipped']).optional(),
  url: z.string().trim().max(1000).nullable().optional(),
  account: z.string().trim().max(200).nullable().optional(),
  postedAt: z.string().max(40).nullable().optional(),
  error: z.string().max(500).nullable().optional(),
  metrics: z.object({ h24: z.number().nullable().optional(), h72: z.number().nullable().optional(), d7: z.number().nullable().optional() }).optional(),
});
export type KanePublicationInput = z.infer<typeof kanePublicationInputSchema>;

/** Bot báo tiến độ qua MCP kane_job_update. */
export const kaneJobBotUpdateSchema = z.object({
  id: z.string(),
  step: z.enum(KANE_STEPS).optional(),
  stepState: z.enum(KANE_STEP_STATES).optional(),
  script: z.string().max(50000).optional(),
  score: kaneScoreSchema.optional(),
  assetUrl: z.string().max(1000).optional(),
  contentId: z.string().max(100).optional(),
  waitingFor: z.string().max(300).nullable().optional(),
  /** true khi bot làm xong mọi bước được giao → server chuyển stage theo after/ngưỡng. */
  finished: z.boolean().optional(),
  note: z.string().max(500).optional(),
});
export type KaneJobBotUpdate = z.infer<typeof kaneJobBotUpdateSchema>;

// ── Cài đặt ────────────────────────────────────────────────────────────────
export const kaneSettingsSchema = z.object({
  /** Công tắc trên bảng Sản xuất: cho phép chế độ tự đăng. Tắt thì mọi việc về Chờ duyệt. */
  autoPublish: z.boolean().default(false),
  autoMinScore: z.number().int().min(0).max(100).default(80),
  reviewMinScore: z.number().int().min(0).max(100).default(70),
  maxRewrites: z.number().int().min(0).max(5).default(2),
  publishTime: z.string().regex(/^\d{2}:\d{2}$/).default('19:00'),
  /** Giờ Bot Chiến lược đề xuất ý tưởng mỗi ngày; null = tắt. */
  ideasTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().default('06:20'),
  ideasPerDay: z.number().int().min(1).max(30).default(12),
  /** bots.id cho từng vai; null = dùng bot vai noi-dung. */
  bots: z.object({
    writer: z.string().nullable().default(null),
    reviewer: z.string().nullable().default(null),
    strategist: z.string().nullable().default(null),
    publisher: z.string().nullable().default(null),
  }).default({ writer: null, reviewer: null, strategist: null, publisher: null }),
});
export type KaneSettings = z.infer<typeof kaneSettingsSchema>;

/** Skill Kane theo format/loại nội dung, dùng khi format chưa ghi skill. */
export const KANE_WRITING_SKILLS = [
  'mkt-kane-reels-jenga-tension', 'mkt-kane-reels-untold-stories', 'mkt-kane-reels-visual-metaphor', 'mkt-kane-reels-is-it-worth-it',
  'mkt-kane-reels-paste-this-tag-listicle', 'mkt-kane-youtube-jenga-longform', 'mkt-kane-youtube-30-day-challenge',
  'mkt-kane-fb-post-golden-triangle', 'mkt-kane-fb-post-communication-algorithm',
] as const;
export const KANE_REVIEW_SKILLS = ['mkt-kane-anti-pattern-auditor', 'mkt-kane-triple-f-boost', 'mkt-kane-cta-non-autocratic-rewriter', 'mkt-kane-gold-comparison-reviewer'] as const;
export const KANE_RESEARCH_SKILLS = ['mkt-kane-gsb-research-builder', 'mkt-kane-viral-format-identifier', 'mkt-kane-cross-industry-viral-scout', 'mkt-kane-eov-reverse-engineer', 'mkt-kane-generalist-repackager'] as const;
/** Thư mục Brain (kho chinh) chứa bộ skill Kane; cong-thuc/ chỉ chủ sửa, bot chỉ đọc. */
export const KANE_BRAIN_DIR = `${BRAIN_PATHS.formulas}/kane`;

/** GET /api/kane/board */
export const kaneBoardSchema = z.object({ jobs: z.array(kaneJobSchema), settings: kaneSettingsSchema });
export type KaneBoard = z.infer<typeof kaneBoardSchema>;


// ── Gói bối cảnh (job_bundle_get) ────────────────────────────────────────
/** Đóng băng lúc giao việc: bot đọc bằng mã việc, không tự chọn brand. Lớp ưu tiên: brand > kênh > bài học > format > đề bài. */
export interface KaneBundle {
  jobId: string;
  frozenAt: string;
  hash: string;
  brand: {
    id: string; name: string; positioning: string; audience: string; voice: string; speaking: string; rules: string; cta: string;
    pillars: string[]; colors: string[]; font: string; style: Record<string, unknown>;
  } | null;
  channels: import('./channels.js').ChannelBrief[];
  lessons: {
    /** Bài học đã kiểm chứng áp dụng (kênh → brand → chung), mỗi dòng ghi phạm vi. */
    verified: string[];
    /** Công thức thắng từ audit nội dung của các kênh đích. */
    recipes: string[];
    hypotheses: string[];
  };
  format: { id: string; name: string; status: string; beats: Array<{ at: string; label: string; note: string }>; skill: string; gold: Array<{ title: string; url: string; views: number | null }> } | null;
  task: {
    title: string; summary: string; media: string; eov: string | null; angle: string | null; lastDab: string; hypothesis: string;
    sourceVideo: { title: string; url: string; channelName: string } | null;
  };
  warnings: string[];
}

// ── Lịch theo kênh (GET /api/kane/calendar?from&to&brandId&ownerId) ─────
export type KaneCalendarItemStatus = 'posted' | 'scheduled' | 'review' | 'failed' | 'open';
export interface KaneCalendarItem {
  at: string;
  status: KaneCalendarItemStatus;
  title: string;
  jobId: string | null;
  url: string | null;
  /** kane: việc sản xuất · synced: bài đồng bộ từ nền tảng/Rocket · slot: khung trống. */
  source: 'kane' | 'synced' | 'slot';
}
export interface KaneCalendarChannel {
  channelId: string; name: string; platform: string; brandId: string | null; brandName: string | null; ownerId: string | null;
  slots: number; filled: number; items: KaneCalendarItem[];
}
export interface KaneCalendar { from: string; to: string; channels: KaneCalendarChannel[]; openSlots: number; approvedUnscheduled: number }

// ── Tăng trưởng & học (GET /api/kane/growth?brandId&channelId&days) ─────
export interface KaneWinner {
  jobId: string | null; title: string; channelId: string; channelName: string; platform: string; url: string | null;
  views: number; ratio: number; milestone: 'h24' | 'h72' | 'd7'; postedAt: string | null;
  formatName: string | null; hook: string;
  /** Kênh cùng brand/chủ đề gợi ý để nhân bài. */
  remixChannelIds: string[];
}
export interface KaneLeaderRow {
  channelId: string; name: string; platform: string; brandId: string | null; brandName: string | null;
  views7d: number | null; baseline: number | null; lift: number | null; winRate: number | null; postsPlanned: number; postsDone: number;
}
export interface KaneGrowth { winners: KaneWinner[]; leaderboard: KaneLeaderRow[] }
/** POST /api/kane/jobs/:id/remix — tạo ý tưởng làm lại cho các kênh khác. */
export const kaneRemixSchema = z.object({ channelIds: z.array(z.string().min(1).max(200)).min(1).max(20), note: z.string().max(500).default('') });
