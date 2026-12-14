import { z } from 'zod';

// Video Studio: thư viện mẫu (LumReels, vendor/lumreels) → chủ chọn mẫu, nhập nội dung → AIOS giao việc cho bot GenBot
// → bot dựng bằng MCP "lumreels" (stdio) và báo tiến độ qua MCP "aios" (studio_job_get / studio_job_update).
// Hai loại mẫu:
//   motion: 143 mẫu video chữ/đồ hoạ (AI viết cảnh HTML rồi render MP4), mã "001"…"144" hoặc "tac-gia.goi/slug".
//   edit:   14 kiểu edit video tự quay (cắt ngập ngừng, phụ đề, zoom, đồ hoạ), mã "sach-gon", "review-san-pham"…
//   ghost:  Talking Head Editor (mã gốc ghost-editor, MIT, ở vendor/ghost-editor): 19 kiểu + 7 preset edit clip nói chuyện thành reel 9:16. Bot GenBot
//           làm theo skill "ghost-editor" (~/.claude/skills/ghost-editor trỏ về vendor), không có bộ dựng chạy nền.
//   flow:   77 mẫu quy trình Google Flow (chép từ Freedom OS: AI FLOW PRO, kho mẫu, mẫu Freedom; dữ liệu ở data/flow-templates,
//           không có trong git). Mỗi mẫu là một đồ thị node (ảnh tư liệu → ảnh AI → video). Bot GenBot chạy từng node bằng MCP "flow".
//   viral:  389 "ULTRA MASTER PROMPT" video viral ngắn (mục Prompt Video Shot của bộ mã Kho Chatbot; dữ liệu ở data/viral-prompts,
//           không có trong git, nhập bằng `npm run viral:prompts`). Bot đóng vai master prompt: 10 ý tưởng → chủ chọn → prompt ảnh/video
//           + tiêu đề/caption → ảnh, video bằng MCP "flow" → ghép MP4.
//   higgsfield: Mẫu sản xuất video/ảnh điện ảnh qua kết nối OAuth MCP "higgsfield" (higgsfield__* trên MCP Hub của AIOS).
//   topview:    Mẫu sản xuất video Avatar UGC / quảng cáo sản phẩm qua kết nối OAuth MCP "topview" (topview__* trên MCP Hub của AIOS).

export const STUDIO_KINDS = ['motion', 'edit', 'ghost', 'flow', 'viral', 'higgsfield', 'topview'] as const;
export const studioKindSchema = z.enum(STUDIO_KINDS);
export type StudioKind = z.infer<typeof studioKindSchema>;

/** Nhóm mẫu: 4 nhóm của LumReels cho motion, 'edit' cho kiểu edit. */
export const FLOW_TEMPLATE_CATEGORIES = ['viral', 'kol', 'fashion', 'motion', 'review', 'story', 'lifestyle', 'explainer', 'tech'] as const;
export type FlowTemplateCategory = (typeof FLOW_TEMPLATE_CATEGORIES)[number];
/** Chủ đề mẫu Viral Shorts (theo chủ đề của cửa hàng Kho Chatbot). */
export const VIRAL_TEMPLATE_CATEGORIES = ['animals', 'fantasy', 'comedy', 'sports', 'art', 'asmr', 'nature', 'family', 'diy', 'emotion', 'history', 'food', 'mixed'] as const;
export type ViralTemplateCategory = (typeof VIRAL_TEMPLATE_CATEGORIES)[number];
export const STUDIO_CATEGORIES = [
  'faceless', 'ads', 'multi-style', 'viet-nam', 'edit', 'ghost', 'ghost-preset',
  'flow-viral', 'flow-kol', 'flow-fashion', 'flow-motion', 'flow-review', 'flow-story', 'flow-lifestyle', 'flow-explainer', 'flow-tech',
  'viral-animals', 'viral-fantasy', 'viral-comedy', 'viral-sports', 'viral-art', 'viral-asmr', 'viral-nature', 'viral-family', 'viral-diy',
  'viral-emotion', 'viral-history', 'viral-food', 'viral-mixed',
  'higgsfield', 'topview',
] as const;
export type StudioCategory = (typeof STUDIO_CATEGORIES)[number];
export const STUDIO_CATEGORY_LABELS: Record<StudioCategory, string> = {
  faceless: 'Không người dẫn',
  ads: 'Quảng cáo',
  'multi-style': 'Đa phong cách',
  'viet-nam': 'Việt Nam',
  edit: 'Edit video tự quay',
  ghost: 'Talking Head Editor · kiểu',
  'ghost-preset': 'Talking Head Editor · preset nhanh',
  'flow-viral': 'Google Flow · Viral',
  'flow-kol': 'Google Flow · AI KOL',
  'flow-fashion': 'Google Flow · Thời trang',
  'flow-motion': 'Google Flow · Motion control',
  'flow-review': 'Google Flow · Review sản phẩm',
  'flow-story': 'Google Flow · Kể chuyện',
  'flow-lifestyle': 'Google Flow · Đời sống',
  'flow-explainer': 'Google Flow · Giải thích',
  'flow-tech': 'Google Flow · Công nghệ',
  'viral-animals': 'Viral · Động vật & thú cưng',
  'viral-fantasy': 'Viral · Giả tưởng & viễn tưởng',
  'viral-comedy': 'Viral · Hài hước & giải trí',
  'viral-sports': 'Viral · Thể thao & hành động',
  'viral-art': 'Viral · Nghệ thuật & hoạt hình',
  'viral-asmr': 'Viral · ASMR & thoả mãn',
  'viral-nature': 'Viral · Thiên nhiên & hoang dã',
  'viral-family': 'Viral · Trẻ em & gia đình',
  'viral-diy': 'Viral · DIY & thủ công',
  'viral-emotion': 'Viral · Cảm xúc & truyền cảm hứng',
  'viral-history': 'Viral · Lịch sử & hoài niệm',
  'viral-food': 'Viral · Ẩm thực & nấu ăn',
  'viral-mixed': 'Viral · Tổng hợp',
  higgsfield: 'Higgsfield AI',
  topview: 'TopView AI',
};

/** Ngôn ngữ lời nói trong clip (Talking Head Editor chép lời bằng Whisper theo ngôn ngữ này). */
export const STUDIO_LANGS = ['vi', 'en', 'ru'] as const;
export const studioLangSchema = z.enum(STUDIO_LANGS);
export type StudioLang = z.infer<typeof studioLangSchema>;

export const STUDIO_RATIOS = ['9:16', '16:9', '4:3', '3:4'] as const;
export const studioRatioSchema = z.enum(STUDIO_RATIOS);
export type StudioRatio = z.infer<typeof studioRatioSchema>;

/** Ai viết cảnh (chỉ motion): bot GenBot tự viết HTML (agent) hay để LumReels tự viết bằng Claude Code trên máy (auto). */
export const STUDIO_WRITERS = ['agent', 'auto'] as const;
export const studioWriterSchema = z.enum(STUDIO_WRITERS);
export type StudioWriter = z.infer<typeof studioWriterSchema>;

export const studioTemplateRefSchema = z.string().regex(/^[\w.-]{1,120}(\/[\w-]{1,80})?$/, 'Mã mẫu không hợp lệ');

/** Một ảnh/clip/chữ chủ đưa vào mẫu Flow (gắn với một node tư liệu của đồ thị). */
export interface StudioTemplateInput {
  key: string;
  nodeKey: string;
  label: string;
  kind: 'image' | 'video' | 'link' | 'text';
  hint: string;
  required: boolean;
}

/** Phần riêng của mẫu Flow (hiện trên thẻ và form). */
export interface StudioFlowInfo {
  /** Mã hiện trên thẻ: QT1, GENIE1, KOL1… */
  code: string;
  /** Số bước AI (node ảnh/video/agent/khung). */
  steps: number;
  outputS: number;
  aspect: '9:16' | '16:9';
  inputs: StudioTemplateInput[];
  /** Mẫu chạy bằng skill của Freedom OS (không có đồ thị node): tên skill. */
  skill: string | null;
  /** Lý do mẫu chưa chạy trọn bằng Flow (vd node Motion Control cần fal.ai); null = chạy được. */
  blocker: string | null;
}

/** Model video mà master prompt viết cho (bot chuyển sang model của Flow khi tạo video). */
export const VIRAL_ENGINES = ['seedance', 'kling', 'veo', 'sora', 'grok', 'hailuo', 'other'] as const;
export type ViralEngine = (typeof VIRAL_ENGINES)[number];

/** Phần riêng của mẫu Viral Shorts (hiện trên thẻ và form). */
export interface StudioViralInfo {
  /** Mã hiện trên thẻ: VP2, VP145… */
  code: string;
  engine: ViralEngine;
  aspect: '9:16' | '16:9';
  /** Dòng đầu của master prompt (tên gốc tiếng Anh). */
  headline: string;
  /** Độ dài master prompt (ký tự). */
  chars: number;
  /** Master prompt mở đầu bằng bước "10 ý tưởng". */
  ideas: boolean;
}

/** Cách chọn ý tưởng của việc Viral Shorts: bot gửi danh sách chờ chủ chọn (ask) hay tự chọn ý tưởng mạnh nhất (auto). */
export const VIRAL_IDEA_PICKS = ['ask', 'auto'] as const;
export const viralIdeaPickSchema = z.enum(VIRAL_IDEA_PICKS);
export type ViralIdeaPick = z.infer<typeof viralIdeaPickSchema>;

/** Một mẫu trong thư viện (đã gộp motion + edit). */
export interface StudioTemplate {
  kind: StudioKind;
  /** Mã truyền cho LumReels (motion: templateId; edit: style). */
  ref: string;
  name: string;
  blurb: string;
  category: StudioCategory;
  /** Ngành/thể loại hợp ("tài chính cá nhân"). Rỗng với edit. */
  genre: string;
  technique: string[];
  /** 1 dễ … 5 khó (3D + shader); null với edit. */
  difficulty: number | null;
  /** Mẫu gốc có lời đọc. */
  narration: boolean;
  /** Ảnh xem trước qua AIOS: /api/studio/thumb?kind=<kind>&ref=<ref> (ref đã encodeURIComponent). */
  thumbUrl: string;
  /**
   * Video xem trước của mẫu (MP4 9:16, câm khi rê chuột). Mẫu motion gốc: /api/studio/preview?… khi đã tải về máy
   * (npm run studio:demos), không thì link thẳng site LumReels. null = mẫu không có video demo (edit, Talking Head Editor, gói).
   */
  previewUrl: string | null;
  /** Bot nhận việc dùng gì để dựng mẫu này: skill/MCP + công cụ + file mẫu (vd "ghost-editor › recipes/clean-os"). */
  skill: string;
  /** Có guidance (motion) / đã cài đủ phần edit (edit). */
  ready: boolean;
  /** Chỉ có ở mẫu Flow. */
  flow?: StudioFlowInfo;
  /** Chỉ có ở mẫu Viral Shorts. */
  viral?: StudioViralInfo;
}

/** Một ô nội dung lấy từ §3 "Ô nội dung" của guidance. */
export interface StudioSlot {
  name: string;
  required: boolean;
  /** Giới hạn: "≤ 14 ký tự, in hoa"… */
  limit: string;
  /** Ví dụ chỉ để hiểu định dạng (không chép vào video). */
  example: string;
}

export interface StudioTemplateDetail {
  template: StudioTemplate;
  /** Toàn bộ guidance (motion) hoặc mô tả kiểu edit, markdown. */
  guidance: string;
  /** §1 "Một câu". */
  summary: string;
  /** §2 "Hợp với nội dung nào": các gạch đầu dòng. */
  fits: string[];
  slots: StudioSlot[];
  /** Thời lượng mẫu gốc (giây), null nếu không có. */
  durationS: number | null;
}

export const studioAudioSchema = z.object({
  /** auto | none | chill | upbeat | tense | playful | epic | retro-8bit | piano | news */
  music: z.string().trim().max(40).default('auto'),
  /** auto | none | tên giọng (vd "Hoàng", "Hải Đăng") */
  voice: z.string().trim().max(60).default('auto'),
  sfx: z.boolean().default(true),
});
export type StudioAudio = z.infer<typeof studioAudioSchema>;

/** Yêu cầu tạo việc từ màn Studio (một hoặc nhiều mẫu cùng loại, cùng nội dung). */
export const studioJobCreateSchema = z.object({
  kind: studioKindSchema,
  /** 1–12 mẫu cùng kind: mỗi mẫu một video. */
  templateRefs: z.array(studioTemplateRefSchema).min(1, 'Chọn ít nhất một mẫu').max(12, 'Tối đa 12 mẫu một lần'),
  title: z.string().trim().min(1, 'Nhập tên video').max(200),
  /** Nội dung thô hoặc kịch bản đã chia ô. Với edit: yêu cầu thêm cho bản edit (có thể trống). */
  content: z.string().trim().max(20000).default(''),
  durationS: z.number().int().min(3).max(600).default(30),
  ratio: studioRatioSchema.default('9:16'),
  audio: studioAudioSchema.default({ music: 'auto', voice: 'auto', sfx: true }),
  writer: studioWriterSchema.default('agent'),
  /** Bối cảnh thương hiệu (Marketing › Thương hiệu & nhân vật). */
  folderId: z.string().trim().max(64).optional(),
  brandId: z.string().trim().max(64).optional(),
  personaId: z.string().trim().max(64).optional(),
  /** edit/ghost: đường dẫn clip đã tải lên (từ POST /api/studio/uploads). */
  sourcePath: z.string().trim().max(1000).optional(),
  /** ghost: ngôn ngữ lời nói trong clip. */
  lang: studioLangSchema.default('vi'),
  /** Nguồn ý tưởng (vd {kind:"dream-idea", ref:"12"}). */
  source: z.object({ kind: z.string().trim().max(40), ref: z.string().trim().max(300).optional() }).optional(),
  /** Lời dặn thêm cho bot. */
  note: z.string().trim().max(2000).default(''),
  /** flow: đầu vào của mẫu, khoá = input.key, giá trị = đường dẫn file đã tải lên (ảnh/clip) hoặc chữ/link. */
  inputs: z.record(z.string().regex(/^[\w-]{1,60}$/), z.string().trim().max(4000)).default({}),
  /** viral: chủ chọn ý tưởng (ask) hay bot tự chọn (auto). Ngôn ngữ lời/chữ trong video dùng `lang`. */
  ideaPick: viralIdeaPickSchema.default('ask'),
}).superRefine((v, ctx) => {
  if (v.kind === 'motion' && v.content.length < 10) ctx.addIssue({ code: 'custom', path: ['content'], message: 'Nhập nội dung video (ít nhất 10 ký tự)' });
  if (v.kind === 'edit' && !v.sourcePath) ctx.addIssue({ code: 'custom', path: ['sourcePath'], message: 'Tải lên clip cần edit' });
  if (v.kind === 'ghost' && !v.sourcePath && v.content.length < 10) ctx.addIssue({ code: 'custom', path: ['sourcePath'], message: 'Tải lên clip cần edit (hoặc nhập kịch bản với kiểu không cần clip)' });
  if (v.kind === 'flow' && v.templateRefs.length > 1) ctx.addIssue({ code: 'custom', path: ['templateRefs'], message: 'Mẫu Flow: mỗi lần một mẫu (mỗi mẫu có đầu vào riêng)' });
});
export type StudioJobCreate = z.infer<typeof studioJobCreateSchema>;

/**
 * queued: đã lưu, chưa giao được (chưa chọn bot / gửi lỗi) · sent: bot đã nhận · working: bot đang dựng (có job LumReels)
 * · review: bot chờ chủ duyệt (xem thử/lời) · done: có MP4 · error: hỏng · cancelled: chủ huỷ.
 */
export const STUDIO_JOB_STATUSES = ['queued', 'sent', 'working', 'review', 'done', 'error', 'cancelled'] as const;
export const studioJobStatusSchema = z.enum(STUDIO_JOB_STATUSES);
export type StudioJobStatus = z.infer<typeof studioJobStatusSchema>;
export const STUDIO_JOB_STATUS_LABELS: Record<StudioJobStatus, string> = {
  queued: 'Chưa giao',
  sent: 'Bot đã nhận',
  working: 'Đang dựng',
  review: 'Chờ anh duyệt',
  done: 'Xong',
  error: 'Lỗi',
  cancelled: 'Đã huỷ',
};

export interface StudioJob {
  id: string;
  /** Các video tạo cùng một lần (nhiều mẫu) có chung batchId và chung một luồng GenBot. */
  batchId: string;
  kind: StudioKind;
  templateRef: string;
  templateName: string;
  title: string;
  content: string;
  durationS: number;
  ratio: StudioRatio;
  audio: StudioAudio;
  writer: StudioWriter;
  folderId: string | null;
  brandId: string | null;
  personaId: string | null;
  sourcePath: string | null;
  lang: StudioLang;
  /** ghost: thư mục dự án reel trên máy (bot làm việc ở đây). null với motion/edit. */
  projectDir: string | null;
  /** flow: đầu vào chủ đã đưa (khoá input → đường dẫn file hoặc chữ). */
  inputs: Record<string, string>;
  /** viral: chủ chọn ý tưởng hay bot tự chọn. */
  ideaPick: ViralIdeaPick;
  /** viral: các ý tưởng bot đề xuất (studio_job_update ideas), theo thứ tự 1…n. */
  ideas: string[];
  /** viral: số thứ tự (1…n) ý tưởng chủ đã chọn; null = chưa chọn. */
  pickedIdea: number | null;
  source: { kind: string; ref?: string } | null;
  note: string;
  status: StudioJobStatus;
  /** Việc giao bot (agent_tasks.id) + thông tin để mở chat. */
  taskId: string | null;
  botName: string | null;
  genbotBotId: string | null;
  thread: string | null;
  /** id job LumReels (motion) hoặc id bản edit (edit). */
  engineJobId: string | null;
  /** Trạng thái thô bên LumReels (generating, previewing, rendering…). */
  engineStatus: string | null;
  /** URL qua AIOS khi đã có: /api/studio/jobs/<id>/video, /preview. */
  videoUrl: string | null;
  previewUrl: string | null;
  /** Đường dẫn MP4 trên máy (để bot/chủ mở). */
  outputPath: string | null;
  /** Ghi chú mới nhất của bot. */
  botNote: string;
  error: string | null;
  /** mkt_content.id khi bot đã ghi vào Kho nội dung. */
  contentId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Bot GenBot nhận việc cho từng loại mẫu. */
export interface StudioBot {
  kind: StudioKind;
  botId: string | null;
  genbotBotId: string | null;
  botName: string | null;
  /** "Acts as me" đã bật (cần để bot dùng công cụ MCP khi nhận việc qua Bot API); null = không đọc được. */
  actsAsOwner: boolean | null;
}

export const studioBotSetSchema = z.object({ kind: studioKindSchema, botId: z.string().min(1).max(80).nullable() });

export interface StudioEngineCheck { id: string; ok: boolean | 'off'; label: string; detail: string }

/** Tình trạng bộ dựng LumReels + liên kết MCP "lumreels" trong GenBot. */
export interface StudioEngineStatus {
  running: boolean;
  url: string;
  /** AIOS tự bật tiến trình (false = đang dùng tiến trình có sẵn hoặc chưa bật). */
  managed: boolean;
  version: string | null;
  upstreamCommit: string | null;
  checks: StudioEngineCheck[];
  /** Phần Edit video tự quay đã cài đủ chưa (Python + whisper). */
  editReady: boolean;
  editNote: string | null;
  /** Giọng đọc VieNeu trên máy (LUMREELS_VIENEU_URL). */
  vieneuUrl: string | null;
  genbotMcp: { registered: boolean; enabled: boolean | null; error: string | null };
  error: string | null;
}

export interface StudioAudioOptions {
  music: { id: string; name: string; desc?: string }[];
  voices: { id: string; name: string; engine?: string; lang?: string; style?: string }[];
}

export const studioRewriteSchema = z.object({
  templateRef: studioTemplateRefSchema,
  content: z.string().trim().min(10).max(4000),
  durationS: z.number().int().min(3).max(600).default(30),
});
export interface StudioRewriteResult { script: string; notes: string }

export const studioReviseSchema = z.object({ message: z.string().trim().min(1, 'Nhập yêu cầu sửa').max(4000) });

export interface StudioUpload { path: string; name: string; sizeBytes: number }

/** Chủ chọn một ý tưởng của việc Viral Shorts (số thứ tự 1…n), có thể dặn thêm. */
export const studioPickIdeaSchema = z.object({
  index: z.number().int().min(1).max(20),
  note: z.string().trim().max(1000).default(''),
});
export type StudioPickIdea = z.infer<typeof studioPickIdeaSchema>;

/** Video Studio › Settings: thư viện mẫu Viral Shorts trên máy. */
export interface ViralPromptsStatus { dir: string; templates: number; withCover: number; importedAt: string | null; source: string | null }

/** Video Studio › Settings: thư viện mẫu Flow trên máy. */
export interface FlowTemplatesStatus { dir: string; templates: number; withMedia: number; files: string[] }

/** Cập nhật từ bot qua MCP studio_job_update. */
export const studioJobUpdateSchema = z.object({
  status: studioJobStatusSchema.exclude(['queued', 'cancelled']).optional(),
  engineJobId: z.string().regex(/^[\w-]{1,80}$/).optional(),
  outputPath: z.string().trim().max(1000).optional(),
  note: z.string().trim().max(4000).optional(),
  error: z.string().trim().max(2000).optional(),
  contentId: z.string().trim().max(40).optional(),
  /** viral: danh sách ý tưởng (mỗi ý một dòng ngắn: tên + hook) để chủ chọn ở tab Việc đang làm. */
  ideas: z.array(z.string().trim().min(1).max(600)).min(1).max(20).optional(),
});
export type StudioJobUpdate = z.infer<typeof studioJobUpdateSchema>;

/** Talking Head Editor: tình trạng cài đặt trên máy. */
export interface GhostCheck { id: string; ok: boolean | 'opt'; label: string; detail: string }
export interface GhostStatus {
  /** vendor/ghost-editor có mặt. */
  installed: boolean;
  dir: string;
  upstreamCommit: string | null;
  /** ~/.claude/skills/ghost-editor trỏ về vendor (GenBot đọc skill ở đây). */
  skill: { path: string; linked: boolean; note: string | null };
  /** Skill đã bật trên bot Talking Head Editor bên GenBot; null = không đọc được / chưa chọn bot. */
  botSkillEnabled: boolean | null;
  /** Kết quả doctor.sh lần gần nhất (null = chưa chạy). */
  doctor: { at: string; missing: number; checks: GhostCheck[]; raw: string } | null;
}
