import { z } from 'zod';

// AI Thumbnail Studio: theo skill mkt-thumbnail-youtube (công thức Kallaway, Kho kiến thức › skills/).
// Chủ nhập tiêu đề + vòng mong muốn + chọn khuôn (6 khuôn Kallaway và/hoặc thumbnail Dream 100) → giao bot GenBot "thumbnail".
// Bot viết cảnh theo khuôn rồi gọi MCP thumbnail_generate; AIOS chạy Codex image_gen (gói ChatGPT) với
// ảnh 1 = chân dung đã duyệt, ảnh 2 = ô khuôn, lưu PNG gốc + JPG 1280×720 vào Thư viện.

export const THUMBNAIL_ASPECTS = ['16:9', '9:16', '1:1'] as const;
export const thumbnailAspectSchema = z.enum(THUMBNAIL_ASPECTS);
export type ThumbnailAspect = z.infer<typeof thumbnailAspectSchema>;

/** sent: đã giao bot · working: bot đang tạo ảnh · done: có ít nhất một ảnh · error: giao lỗi. */
export const THUMBNAIL_JOB_STATUSES = ['sent', 'working', 'done', 'error'] as const;
export type ThumbnailJobStatus = (typeof THUMBNAIL_JOB_STATUSES)[number];

export const THUMBNAIL_IMAGE_STATUSES = ['running', 'done', 'error'] as const;
export type ThumbnailImageStatus = (typeof THUMBNAIL_IMAGE_STATUSES)[number];

export interface ThumbnailImage {
  id: string;
  jobId: string;
  status: ThumbnailImageStatus;
  /** Prompt bot gửi Codex. */
  prompt: string;
  aspect: ThumbnailAspect;
  /** Đường dẫn web tới ảnh (status done), vd /api/thumbnails/images/<id>/file. */
  url: string | null;
  /** Đường dẫn file trên máy (cho bot dùng tiếp). */
  path: string | null;
  /** JPG 1280×720 dưới 2 MB để đăng (16:9), null khi chưa có. */
  jpgUrl: string | null;
  /** Khuôn đã dùng: "k01".."k06", "source" (thumbnail Dream 100) hoặc null. */
  template: string | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface ThumbnailJob {
  id: string;
  /** id video Dream 100 làm mẫu; null khi tạo không cần mẫu. */
  sourceVideoId: string | null;
  sourceTitle: string | null;
  /** URL ảnh mẫu gốc (để hiện trên web). */
  sourceThumb: string | null;
  prompt: string;
  brief: ThumbnailBrief;
  useFace: boolean;
  aspect: ThumbnailAspect;
  status: ThumbnailJobStatus;
  /** id việc trong agent_tasks (mở Runs / chat). */
  taskId: string | null;
  genbotBotId: string | null;
  botName: string | null;
  thread: string | null;
  error: string | null;
  /** Ảnh tham chiếu chủ đã kéo thả vào. */
  references: ThumbnailReference[];
  images: ThumbnailImage[];
  createdAt: string;
  updatedAt: string;
}

/** Ảnh chủ tải lên (chưa gắn vào việc nào). */
export interface ThumbnailUpload {
  /** Mã tải lên, dạng up_<12 hex>. */
  id: string;
  name: string;
  sizeBytes: number;
  url: string;
}

/** Ảnh tham chiếu của một việc. */
export interface ThumbnailReference {
  name: string;
  /** Dùng ảnh này để làm gì (logo, sản phẩm, bối cảnh, mặt khác…). */
  note: string;
  url: string;
}

export const THUMBNAIL_UPLOAD_MAX_BYTES = 15 * 1024 * 1024;
export const THUMBNAIL_MAX_REFERENCES = 4;
export const thumbnailReferenceInputSchema = z.object({
  uploadId: z.string().regex(/^up_[0-9a-f]{12}$/),
  note: z.string().trim().max(200).default(''),
});

/** Khuôn Kallaway trong skill (references/khuon-kallaway/kallaway-mau-NN.png). */
export const THUMBNAIL_TEMPLATE_IDS = ['k01', 'k02', 'k03', 'k04', 'k05', 'k06'] as const;
export const thumbnailTemplateIdSchema = z.enum(THUMBNAIL_TEMPLATE_IDS);
export type ThumbnailTemplateId = z.infer<typeof thumbnailTemplateIdSchema>;

export interface ThumbnailTemplate {
  id: ThumbnailTemplateId;
  /** Tên khuôn gốc (vd "It's Not Luck"). */
  name: string;
  /** Hợp với nội dung nào (từ prompts/khuon-mau.md). */
  fits: string;
  /** Chữ của bản Tony đã duyệt (v02). */
  exampleText: string;
  imageUrl: string;
  exampleUrl: string | null;
}

/** Vòng mong muốn và phần đóng gói (Kallaway): bỏ trống thì bot tự viết từ tiêu đề / mô tả. */
const opt = (max: number) => z.string().trim().max(max).default('');
export const thumbnailBriefSchema = z.object({
  /** Tiêu đề video (ảnh và tiêu đề phải bổ sung nhau, chữ trên ảnh không lặp tiêu đề). */
  title: opt(200),
  /** Nỗi đau đang chặn mong muốn của người xem. */
  pain: opt(400),
  /** Lời giải video hứa. */
  solution: opt(400),
  /** Niềm tin sai video đập đi. */
  falseBelief: opt(400),
  /** Chữ muốn có trên ảnh (2–5 từ); trống = bot đề xuất. */
  text: opt(80),
  /** Câu mở đầu / 30 giây đầu video (lời hứa phải khớp). */
  hook: opt(1500),
});
export type ThumbnailBrief = z.infer<typeof thumbnailBriefSchema>;

export const thumbnailJobCreateSchema = z.object({
  sourceVideoId: z.string().trim().min(1).max(300).nullable().default(null),
  /** Mô tả thêm: nội dung video, ý muốn riêng. */
  prompt: z.string().trim().max(2000).default(''),
  brief: thumbnailBriefSchema.default({ title: '', pain: '', solution: '', falseBelief: '', text: '', hook: '' }),
  /** Khuôn Kallaway chọn sẵn; trống = bot tự chọn theo vòng mong muốn. */
  templates: z.array(thumbnailTemplateIdSchema).max(6).default([]),
  /** Ảnh tham chiếu đã tải lên qua POST /api/thumbnails/uploads. */
  references: z.array(thumbnailReferenceInputSchema).max(4).default([]),
  useFace: z.boolean().default(true),
  aspect: thumbnailAspectSchema.default('16:9'),
  /** Số bản (skill: 4–6 bản, mỗi bản một khuôn). */
  variants: z.number().int().min(1).max(6).default(4),
}).refine((v) => v.prompt.length > 0 || v.brief.title.length > 0, { message: 'Nhập tiêu đề video hoặc mô tả video', path: ['brief', 'title'] });
export type ThumbnailJobCreate = z.infer<typeof thumbnailJobCreateSchema>;

export const thumbnailFollowUpSchema = z.object({ message: z.string().trim().min(1).max(4000) });

export interface ThumbnailBot {
  /** id hàng bảng bots của AIOS. */
  botId: string | null;
  genbotBotId: string | null;
  botName: string | null;
  /** "Acts as me" bên GenBot (cần để bot dùng được MCP aios). null = chưa rõ. */
  actsAsOwner: boolean | null;
}

export interface ThumbnailStatus {
  bot: ThumbnailBot;
  /** Codex đã đăng nhập (auth.json) hoặc có OPENAI_API_KEY. */
  codexReady: boolean;
  /** Ảnh khuôn mặt mặc định lấy từ nhân vật của brand (Brain › marketing/ho-so.md). */
  faceRefs: number;
  /** Tên nhân vật dùng làm khuôn mặt, null khi chưa có. */
  faceName: string | null;
  /** Tìm thấy skill mkt-thumbnail-youtube trong Kho kiến thức. */
  skillReady: boolean;
}
