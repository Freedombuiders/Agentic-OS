// Kiểu dùng chung cho tính năng dream (server + web). Agent của tính năng này sở hữu file.
import { z } from 'zod';

export const DREAM_PLATFORMS = ['youtube', 'tiktok', 'instagram', 'facebook', 'douyin', 'linkedin'] as const;
export const dreamPlatformSchema = z.enum(DREAM_PLATFORMS);
export type DreamPlatform = z.infer<typeof dreamPlatformSchema>;
/** Nền tảng quét được ở bản này (nguồn miễn phí). Facebook, LinkedIn qua module scrapers. */
export const DREAM_SCANNABLE: readonly DreamPlatform[] = ['youtube', 'tiktok', 'instagram', 'facebook', 'linkedin'];
export const DREAM_MAX_CHANNELS = 100;

export const dreamChannelSchema = z.object({
  id: z.string(),
  platform: dreamPlatformSchema,
  handle: z.string(),
  name: z.string(),
  url: z.string(),
  enabled: z.boolean(),
  scannable: z.boolean(),
  videoCount: z.number(),
  medianViews: z.number().nullable(),
  medianBucket: z.string().nullable(),
  lastScanAt: z.string().nullable(),
  lastError: z.string().nullable(),
  createdAt: z.string(),
});
export type DreamChannel = z.infer<typeof dreamChannelSchema>;

export const addChannelRequestSchema = z.object({
  input: z.string().min(1).max(500),
  /** Chỉ dùng khi dán @handle trần: mặc định YouTube. */
  platform: dreamPlatformSchema.optional(),
});
export type AddChannelRequest = z.infer<typeof addChannelRequestSchema>;

export const patchChannelRequestSchema = z.object({ enabled: z.boolean() });

export const dreamVideoSchema = z.object({
  id: z.string(),
  channelId: z.string(),
  channelName: z.string(),
  platform: dreamPlatformSchema,
  title: z.string(),
  url: z.string(),
  thumbnail: z.string().nullable(),
  postedAt: z.string().nullable(),
  views: z.number().nullable(),
  likes: z.number().nullable(),
  comments: z.number().nullable(),
  capturedAt: z.string(),
  /** Hệ số vượt trội = lượt xem / trung vị cùng độ tuổi của chính kênh. */
  ratio: z.number().nullable(),
  median: z.number().nullable(),
  ageBucket: z.string().nullable(),
  outlier: z.boolean(),
});
export type DreamVideo = z.infer<typeof dreamVideoSchema>;

export const DREAM_VIDEO_FORMATS = ['vertical', 'horizontal'] as const;
export const dreamVideoFormatSchema = z.enum(DREAM_VIDEO_FORMATS);
export type DreamVideoFormat = z.infer<typeof dreamVideoFormatSchema>;

export const DREAM_VIDEO_SORTS = ['ratio', 'views', 'newest', 'likes'] as const;
export const dreamVideoSortSchema = z.enum(DREAM_VIDEO_SORTS);
export type DreamVideoSort = z.infer<typeof dreamVideoSortSchema>;

export interface DreamVideosQuery {
  outliersOnly?: boolean;
  platform?: string;
  channel?: string;
  format?: DreamVideoFormat;
  minRatio?: number;
  minViews?: number;
  days?: number;
  postedFrom?: string;
  postedTo?: string;
  q?: string;
  sort?: DreamVideoSort;
  limit?: number;
}

export const scanStatusSchema = z.enum(['running', 'ok', 'partial', 'error']);
export const scanRunSchema = z.object({
  id: z.number(),
  trigger: z.enum(['manual', 'auto']),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  status: scanStatusSchema,
  channelsTotal: z.number(),
  channelsDone: z.number(),
  channelsOk: z.number(),
  videosSeen: z.number(),
  errors: z.array(z.object({ channelId: z.string(), name: z.string(), error: z.string() })),
});
export type ScanRun = z.infer<typeof scanRunSchema>;

export const scheduleSchema = z.object({
  enabled: z.boolean(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});
export type DreamSchedule = z.infer<typeof scheduleSchema>;
export const DEFAULT_SCHEDULE: DreamSchedule = { enabled: false, time: '06:30' };

// ===================== Dream 100 mở rộng (006_dream_studio) =====================

/** Cỡ kênh theo số người theo dõi. */
export const DREAM_CHANNEL_SIZES = {
  small: { label: 'Nhỏ (dưới 250N)', min: 0, max: 250_000 },
  medium: { label: 'Vừa (250N–1Tr)', min: 250_000, max: 1_000_000 },
  large: { label: 'Lớn (1Tr–5Tr)', min: 1_000_000, max: 5_000_000 },
  huge: { label: 'Rất lớn (trên 5Tr)', min: 5_000_000, max: Number.MAX_SAFE_INTEGER },
} as const;
export type DreamChannelSize = keyof typeof DREAM_CHANNEL_SIZES;

/** Thêm trên DreamChannel (server trả kèm). */
export const dreamChannelExtraSchema = z.object({
  followers: z.number().nullable(),
  group: z.string().nullable(),
  /** Ngách của kênh (bảng niches). null = chưa xếp ngách. */
  nicheId: z.string().nullable(),
});
export type DreamChannelExtra = z.infer<typeof dreamChannelExtraSchema>;
export type DreamChannelFull = DreamChannel & DreamChannelExtra;

/** Dán nhiều link một lúc (mỗi dòng hoặc cách nhau bằng dấu cách/phẩy). */
export const bulkAddChannelsRequestSchema = z.object({
  text: z.string().min(1).max(20_000),
  platform: dreamPlatformSchema.optional(),
  group: z.string().trim().max(60).optional(),
  nicheId: z.string().max(60).optional(),
});
export const bulkAddResultSchema = z.object({
  added: z.array(z.object({ input: z.string(), channelId: z.string(), name: z.string() })),
  failed: z.array(z.object({ input: z.string(), error: z.string() })),
});
export type BulkAddResult = z.infer<typeof bulkAddResultSchema>;

export const patchChannelFullRequestSchema = z.object({
  enabled: z.boolean().optional(),
  group: z.string().trim().max(60).nullable().optional(),
  nicheId: z.string().max(60).nullable().optional(),
});

/** Loại nội dung của một mục Dream 100: video hoặc bài viết (chữ, ảnh, album). */
export const DREAM_CONTENT_KINDS = ['video', 'post'] as const;
export type DreamContentKind = (typeof DREAM_CONTENT_KINDS)[number];
/** Nền tảng mà mọi bài lấy về đều là video (YouTube, TikTok, Douyin; Facebook chỉ giữ video). */
const VIDEO_ONLY_PLATFORMS: readonly string[] = ['youtube', 'tiktok', 'douyin', 'facebook'];
/** Đoán loại: ưu tiên cờ isVideo lúc cào; bản cũ (null) thì nhìn thời lượng rồi nền tảng. */
export function contentKindOf(platform: string | null | undefined, isVideo: boolean | number | null | undefined, durationS?: number | null): DreamContentKind {
  if (isVideo !== null && isVideo !== undefined) return isVideo ? 'video' : 'post';
  if (durationS && durationS > 0) return 'video';
  return VIDEO_ONLY_PLATFORMS.includes(platform ?? '') ? 'video' : 'post';
}

export const DREAM_ANALYSIS_STATUSES = ['queued', 'running', 'done', 'error'] as const;
export type DreamAnalysisStatus = (typeof DREAM_ANALYSIS_STATUSES)[number];

/** Thêm trên DreamVideo (server trả kèm). engagement là phần trăm: (thích + bình luận + chia sẻ) / lượt xem × 100. */
export const dreamVideoExtraSchema = z.object({
  shares: z.number().nullable(),
  engagement: z.number().nullable(),
  manual: z.boolean(),
  analysisStatus: z.enum(DREAM_ANALYSIS_STATUSES).nullable(),
  channelHandle: z.string(),
  followers: z.number().nullable(),
  /** Video hay bài viết: quyết định cách phân tích và cách clone. */
  kind: z.enum(DREAM_CONTENT_KINDS),
});
export type DreamVideoFull = DreamVideo & z.infer<typeof dreamVideoExtraSchema>;

export const DREAM_VIDEO_SORTS_FULL = ['ratio', 'views', 'newest', 'likes', 'engagement'] as const;
export type DreamVideoSortFull = (typeof DREAM_VIDEO_SORTS_FULL)[number];

/** Bộ lọc tab Video (cột trái). Mọi trường đều tuỳ chọn. Dùng cả cho bộ lọc đã lưu. */
/** Một hoặc nhiều nền tảng, cách nhau dấu phẩy ("youtube,facebook"). */
export const dreamPlatformListSchema = z.string().max(120).refine(
  (v) => v.split(',').every((p) => (DREAM_PLATFORMS as readonly string[]).includes(p.trim())) && v.trim() !== '',
  'Nền tảng không hợp lệ.',
);

/** Ngày dạng YYYY-MM-DD để lọc khoảng ngày đăng video. */
export const dreamIsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải dạng YYYY-MM-DD.');

export const dreamVideoFilterSchema = z.object({
  channels: z.array(z.string()).max(100).optional(),
  group: z.string().max(60).optional(),
  /** Mã ngách; "none" = kênh chưa xếp ngách. */
  nicheId: z.string().max(60).optional(),
  /** Nhiều ngách (vd mọi ngách brand đang theo dõi). Dùng khi không có nicheId. */
  nicheIds: z.array(z.string().max(60)).max(10).optional(),
  platform: dreamPlatformListSchema.optional(),
  format: dreamVideoFormatSchema.optional(),
  q: z.string().max(200).optional(),
  minRatio: z.number().min(0).optional(),
  maxRatio: z.number().min(0).optional(),
  minViews: z.number().min(0).optional(),
  maxViews: z.number().min(0).optional(),
  minEngagement: z.number().min(0).optional(),
  maxEngagement: z.number().min(0).optional(),
  days: z.number().min(0).optional(),
  postedFrom: dreamIsoDateSchema.optional(),
  postedTo: dreamIsoDateSchema.optional(),
  /** all | analyzed | unanalyzed */
  analyzed: z.enum(['all', 'analyzed', 'unanalyzed']).optional(),
  sort: z.enum(DREAM_VIDEO_SORTS_FULL).optional(),
  limit: z.number().int().min(1).max(500).optional(),
});
export type DreamVideoFilter = z.infer<typeof dreamVideoFilterSchema>;

export const dreamSavedFilterSchema = z.object({
  id: z.number(),
  name: z.string(),
  filter: dreamVideoFilterSchema,
  createdAt: z.string(),
});
export type DreamSavedFilter = z.infer<typeof dreamSavedFilterSchema>;
export const saveFilterRequestSchema = z.object({ name: z.string().trim().min(1).max(60), filter: dreamVideoFilterSchema });

export const addVideoRequestSchema = z.object({ url: z.string().trim().min(8).max(500), analyze: z.boolean().optional() });

/** Kết quả GenBot trả về cho một video (kiểm bằng zod trước khi lưu). */
export const dreamAnalysisResultSchema = z.object({
  summary: z.string().min(1).max(2000),
  /** Vì sao ý tưởng này thắng. */
  ideaAnalysis: z.string().max(3000),
  hook: z.object({
    category: z.string().max(80),
    formula: z.string().max(400),
    spoken: z.string().max(600),
    text: z.string().max(400),
    visual: z.string().max(600),
  }),
  storyFormat: z.object({ name: z.string().max(80), beats: z.array(z.string().max(300)).max(12), notes: z.string().max(1500) }),
  visualLayout: z.object({ style: z.string().max(120), notes: z.string().max(1500) }),
  positioning: z.object({ uniqueAngle: z.string().max(600), audience: z.string().max(300) }),
  /** 3–5 góc khai thác khác để làm lại ý tưởng. */
  angles: z.array(z.string().max(300)).max(8),
  /** Tiêu đề ngắn cho ý tưởng (đưa vào Ý tưởng). */
  ideaTitle: z.string().max(160),
});
export type DreamAnalysisResult = z.infer<typeof dreamAnalysisResultSchema>;

export const dreamAnalysisSchema = z.object({
  videoId: z.string(),
  status: z.enum(DREAM_ANALYSIS_STATUSES),
  trigger: z.enum(['manual', 'auto']),
  step: z.string().nullable(),
  error: z.string().nullable(),
  transcript: z.string().nullable(),
  transcriptSource: z.enum(['subtitles', 'whisper', 'none']).nullable(),
  cuts: z.object({ cuts: z.array(z.number()), avgShotS: z.number().nullable(), durationS: z.number().nullable() }).nullable(),
  ocrText: z.string().nullable(),
  result: dreamAnalysisResultSchema.nullable(),
  botName: z.string().nullable(),
  queuedAt: z.string(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
});
export type DreamAnalysis = z.infer<typeof dreamAnalysisSchema>;

export const dreamHookSchema = z.object({
  id: z.number(),
  videoId: z.string().nullable(),
  category: z.string(),
  formula: z.string(),
  example: z.string(),
  sourceHandle: z.string().nullable(),
  sourceViews: z.number().nullable(),
  thumbnail: z.string().nullable(),
  createdAt: z.string(),
});
export type DreamHook = z.infer<typeof dreamHookSchema>;
export const saveHookRequestSchema = z.object({
  videoId: z.string().optional(),
  category: z.string().trim().min(1).max(80),
  formula: z.string().trim().min(1).max(400),
  example: z.string().trim().max(600).default(''),
});

export const DREAM_IDEA_STATUSES = ['inbox', 'shortlist', 'discarded'] as const;
export type DreamIdeaStatus = (typeof DREAM_IDEA_STATUSES)[number];
export const dreamIdeaSchema = z.object({
  id: z.number(),
  videoId: z.string().nullable(),
  title: z.string(),
  summary: z.string(),
  angles: z.array(z.string()),
  notes: z.string(),
  status: z.enum(DREAM_IDEA_STATUSES),
  source: z.enum(['manual', 'auto']),
  /** Số đo video nguồn để hiện nhãn. */
  video: z
    .object({ title: z.string(), url: z.string(), thumbnail: z.string().nullable(), channelName: z.string(), ratio: z.number().nullable(), views: z.number().nullable(), engagement: z.number().nullable(), postedAt: z.string().nullable() })
    .nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DreamIdea = z.infer<typeof dreamIdeaSchema>;
export const createIdeaRequestSchema = z.object({ videoId: z.string().optional(), title: z.string().trim().max(160).optional(), summary: z.string().max(2000).optional() });
export const patchIdeaRequestSchema = z.object({
  status: z.enum(DREAM_IDEA_STATUSES).optional(),
  notes: z.string().max(5000).optional(),
  title: z.string().trim().min(1).max(160).optional(),
});

export const dreamRuleSchema = z.object({
  id: z.number(),
  name: z.string(),
  channelId: z.string().nullable(),
  minRatio: z.number(),
  minViews: z.number(),
  minEngagement: z.number(),
  maxAgeDays: z.number(),
  dailyLimit: z.number(),
  active: z.boolean(),
  /** Số video quy tắc này đã đưa đi phân tích hôm nay. */
  usedToday: z.number(),
  createdAt: z.string(),
});
export type DreamRule = z.infer<typeof dreamRuleSchema>;
export const ruleInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  channelId: z.string().nullable().default(null),
  minRatio: z.number().min(0).max(1000).default(3),
  minViews: z.number().int().min(0).default(1000),
  minEngagement: z.number().min(0).max(100).default(0),
  maxAgeDays: z.number().int().min(1).max(365).default(30),
  dailyLimit: z.number().int().min(1).max(50).default(5),
  active: z.boolean().default(true),
});
export type DreamRuleInput = z.infer<typeof ruleInputSchema>;

export const DREAM_SCRIPT_STEPS = ['topic', 'research', 'hook', 'script'] as const;
export type DreamScriptStep = (typeof DREAM_SCRIPT_STEPS)[number];
export const dreamScriptHookSchema = z.object({
  text: z.string(),
  /** Mẫu hook trong kho làm nguồn cảm hứng (nếu có). */
  hookId: z.number().nullable(),
  inspiredBy: z.string().nullable(),
  views: z.number().nullable(),
  thumbnail: z.string().nullable(),
});
export type DreamScriptHook = z.infer<typeof dreamScriptHookSchema>;
export const dreamScriptSchema = z.object({
  id: z.number(),
  ideaId: z.number().nullable(),
  title: z.string(),
  step: z.enum(DREAM_SCRIPT_STEPS),
  topic: z.string(),
  research: z.string(),
  hooks: z.array(dreamScriptHookSchema),
  chosenHook: z.string(),
  body: z.string(),
  /** Ý tưởng nguồn để hiện ở bước Chủ đề. */
  idea: z.object({ title: z.string(), summary: z.string(), thumbnail: z.string().nullable() }).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DreamScript = z.infer<typeof dreamScriptSchema>;
export const createScriptRequestSchema = z.object({ ideaId: z.number().int().optional(), title: z.string().trim().max(160).optional(), body: z.string().max(20_000).optional() });
export const patchScriptRequestSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  step: z.enum(DREAM_SCRIPT_STEPS).optional(),
  topic: z.string().max(5000).optional(),
  research: z.string().max(20_000).optional(),
  chosenHook: z.string().max(1000).optional(),
  body: z.string().max(20_000).optional(),
});
/** Sinh hook: dùng mẫu trong kho (hookIds) hoặc để server tự chọn mẫu tốt nhất. */
export const generateHooksRequestSchema = z.object({ hookIds: z.array(z.number().int()).max(12).optional(), count: z.number().int().min(1).max(12).default(6) });
/** Viết kịch bản: lần đầu (instruction rỗng) hoặc sửa theo yêu cầu; rewrite=true viết lại từ đầu. */
export const writeScriptRequestSchema = z.object({ instruction: z.string().max(2000).default(''), rewrite: z.boolean().default(false) });

export const dreamPersonaSchema = z.object({
  /** Mô tả giọng, cách xưng hô, ngách, khán giả của chủ kênh. */
  voice: z.string().max(4000),
  /** Độ dài kịch bản mong muốn (giây). */
  targetSeconds: z.number().int().min(10).max(1800),
  language: z.string().max(40),
});
export type DreamPersona = z.infer<typeof dreamPersonaSchema>;
export const DEFAULT_PERSONA: DreamPersona = { voice: '', targetSeconds: 60, language: 'tiếng Việt' };

// ---- Đề xuất clone: rule của chủ lọc video Dream 100 → danh sách chờ clone (docs/DREAM-CLONE.md) ----

/** Kênh mới: lần quét đầu chỉ lấy video đăng trong N ngày gần nhất. */
export const DREAM_FIRST_SCAN_DAYS = 90;

export const DREAM_CLONE_PICK_STATUSES = ['suggested', 'cloned', 'dismissed'] as const;
export const dreamClonePickStatusSchema = z.enum(DREAM_CLONE_PICK_STATUSES);
export type DreamClonePickStatus = z.infer<typeof dreamClonePickStatusSchema>;

export const cloneRuleInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  /** [] = mọi kênh đang theo dõi. */
  channelIds: z.array(z.string().max(200)).max(100).default([]),
  /** [] = mọi nền tảng. */
  platforms: z.array(dreamPlatformSchema).max(10).default([]),
  minLikes: z.number().int().min(0).default(0),
  minComments: z.number().int().min(0).default(0),
  /** Chỉ áp cho nền tảng có lượt xem (Instagram, LinkedIn, Douyin không có: bỏ qua ngưỡng này). */
  minViews: z.number().int().min(0).default(0),
  /** Hệ số vượt trội so với trung vị của chính kênh; 0 = không xét. */
  minRatio: z.number().min(0).max(1000).default(0),
  /** Bỏ video quá mới (số còn đang lên). */
  minAgeHours: z.number().int().min(0).max(720).default(48),
  maxAgeDays: z.number().int().min(1).max(365).default(DREAM_FIRST_SCAN_DAYS),
  /** Chỉ lấy video (bỏ bài ảnh/chữ). */
  videoOnly: z.boolean().default(true),
  /** Caption/tiêu đề chứa ít nhất một từ (cách nhau dấu phẩy); trống = không xét. */
  keywords: z.string().max(300).default(''),
  /** Bỏ video có caption/tiêu đề chứa một trong các từ này. */
  excludeKeywords: z.string().max(300).default(''),
  active: z.boolean().default(true),
});
export type DreamCloneRuleInput = z.infer<typeof cloneRuleInputSchema>;

export const dreamCloneRuleSchema = cloneRuleInputSchema.extend({
  id: z.number(),
  /** Số video rule này đang đề xuất (chờ chủ duyệt). */
  pending: z.number(),
  createdAt: z.string(),
});
export type DreamCloneRule = z.infer<typeof dreamCloneRuleSchema>;

export interface DreamClonePick {
  video: DreamVideoFull;
  status: DreamClonePickStatus;
  ruleId: number | null;
  ruleName: string | null;
  createdAt: string;
  decidedAt: string | null;
  taskId: string | null;
}

export const clonePicksQuerySchema = z.object({
  status: dreamClonePickStatusSchema.default('suggested'),
  channels: z.array(z.string().max(200)).max(100).optional(),
  ruleId: z.number().int().optional(),
  limit: z.number().int().min(1).max(500).default(200),
});
export type DreamClonePicksQuery = z.input<typeof clonePicksQuerySchema>;

export const clonePicksActionSchema = z.object({
  ids: z.array(z.string().max(200)).min(1).max(100),
  /** dismiss: bỏ qua; restore: đưa lại vào đề xuất; add: tự thêm video vào danh sách; clone: giao bot clone. */
  action: z.enum(['dismiss', 'restore', 'add', 'clone']),
  note: z.string().max(2000).default(''),
});
export type DreamClonePicksAction = z.input<typeof clonePicksActionSchema>;

export interface DreamClonePicksResult {
  changed: number;
  failed: { id: string; error: string }[];
}
