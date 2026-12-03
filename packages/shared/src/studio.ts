import { z } from 'zod';

// Video Studio: thư viện mẫu (LumReels, vendor/lumreels) → chủ chọn mẫu, nhập nội dung → AIOS giao việc cho bot GenBot
// → bot dựng bằng MCP "lumreels" (stdio) và báo tiến độ qua MCP "aios" (studio_job_get / studio_job_update).
// Hai loại mẫu:
//   motion: 143 mẫu video chữ/đồ hoạ (AI viết cảnh HTML rồi render MP4), mã "001"…"144" hoặc "tac-gia.goi/slug".
//   edit:   14 kiểu edit video tự quay (cắt ngập ngừng, phụ đề, zoom, đồ hoạ), mã "sach-gon", "review-san-pham"…
//   ghost:  Talking Head Editor (mã gốc ghost-editor, MIT, ở vendor/ghost-editor): 19 kiểu + 7 preset edit clip nói chuyện thành reel 9:16. Bot GenBot
//           làm theo skill "ghost-editor" (~/.claude/skills/ghost-editor trỏ về vendor), không có bộ dựng chạy nền.

export const STUDIO_KINDS = ['motion', 'edit', 'ghost'] as const;
export const studioKindSchema = z.enum(STUDIO_KINDS);
export type StudioKind = z.infer<typeof studioKindSchema>;

/** Nhóm mẫu: 4 nhóm của LumReels cho motion, 'edit' cho kiểu edit. */
export const STUDIO_CATEGORIES = ['faceless', 'ads', 'multi-style', 'viet-nam', 'edit', 'ghost', 'ghost-preset'] as const;
export type StudioCategory = (typeof STUDIO_CATEGORIES)[number];
export const STUDIO_CATEGORY_LABELS: Record<StudioCategory, string> = {
  faceless: 'Không người dẫn',
  ads: 'Quảng cáo',
  'multi-style': 'Đa phong cách',
  'viet-nam': 'Việt Nam',
  edit: 'Edit video tự quay',
  ghost: 'Talking Head Editor · kiểu',
  'ghost-preset': 'Talking Head Editor · preset nhanh',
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
  content: z.string().trim().max(4000).default(''),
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
}).superRefine((v, ctx) => {
  if (v.kind === 'motion' && v.content.length < 10) ctx.addIssue({ code: 'custom', path: ['content'], message: 'Nhập nội dung video (ít nhất 10 ký tự)' });
  if (v.kind === 'edit' && !v.sourcePath) ctx.addIssue({ code: 'custom', path: ['sourcePath'], message: 'Tải lên clip cần edit' });
  if (v.kind === 'ghost' && !v.sourcePath && v.content.length < 10) ctx.addIssue({ code: 'custom', path: ['sourcePath'], message: 'Tải lên clip cần edit (hoặc nhập kịch bản với kiểu không cần clip)' });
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

/** Cập nhật từ bot qua MCP studio_job_update. */
export const studioJobUpdateSchema = z.object({
  status: studioJobStatusSchema.exclude(['queued', 'cancelled']).optional(),
  engineJobId: z.string().regex(/^[\w-]{1,80}$/).optional(),
  outputPath: z.string().trim().max(1000).optional(),
  note: z.string().trim().max(4000).optional(),
  error: z.string().trim().max(2000).optional(),
  contentId: z.string().trim().max(40).optional(),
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
