// Phòng Bluewind (department GenBot "bluewind"): content tự động cho thương hiệu giày nữ Bluewind (bluewind.vn;
// bán trên Shopee + Facebook). Công thức video lấy từ playbook "Bluewind German Trainer" (Freedom OS, 03/12/2026):
// khoá sản phẩm bằng ảnh thật + khối PRODUCT LOCK, 5 cảnh x ~10 s, nối bằng keyframe, cắt 9,5 s, concat mã hoá lại, QC trên file final.
// Tài liệu: docs/BLUEWIND.md. Nguồn chuẩn của kiểu dữ liệu, luật thương hiệu và 10 concept.
import { z } from 'zod';

/** Tên department (GenBot section) của phòng. */
export const BW_SECTION = 'bluewind';
export const BW_SECTION_LABEL = 'Bluewind';

// ---------------------------------------------------------------- Nội dung & luật thương hiệu

export const BW_PILLARS = [
  { id: 'ton-dang', label: 'Tôn dáng', hint: 'Chứng minh hiệu ứng tôn dáng bằng hình: before/after, so sánh, góc toàn thân.' },
  { id: 'phoi-do', label: 'Phối đồ', hint: 'Một đôi nhiều outfit: váy, jeans, quần suông, đi làm, đi chơi, du lịch.' },
  { id: 'em-ca-ngay', label: 'Êm cả ngày', hint: 'Wear-test, đi làm 8 giờ, đi bộ, du lịch, phản hồi thực tế.' },
  { id: 'fit-size', label: 'Fit & Size', hint: 'Cách chọn size, form từng model, Fit Guarantee ở mức thực tế.' },
  { id: 'transformation', label: 'Transformation', hint: 'Cùng một bộ đồ trước/sau khi đổi giày, reaction, makeover.' },
] as const;
export type BwPillarId = (typeof BW_PILLARS)[number]['id'];
export const bwPillarIdSchema = z.enum(BW_PILLARS.map((p) => p.id) as [BwPillarId, ...BwPillarId[]]);

export const BW_VOICE_MODES = ['direct', 'narration'] as const;
export type BwVoiceMode = (typeof BW_VOICE_MODES)[number];
export const bwVoiceModeSchema = z.enum(BW_VOICE_MODES);
export const BW_VOICE_MODE_LABEL: Record<BwVoiceMode, string> = {
  direct: 'Nhân vật nói trực tiếp trước ống kính (giọng sinh cùng video)',
  narration: 'Thuyết minh daily, giọng nữ Bắc ấm, gần gũi, phủ lên hình',
};

export interface BwConcept {
  id: string;
  name: string;
  pillar: BwPillarId;
  /** Đánh vào nỗi băn khoăn nào của khách (3 giây đầu phải trả lời được). */
  angle: string;
  voice: BwVoiceMode;
  /** Gợi ý màu mặc định (id màu trong sản phẩm). */
  colorHint?: string;
}

/** 10 concept đã dùng cho German Trainer (K1–K10). Mỗi video chọn đúng 1 concept. */
export const BW_CONCEPTS: readonly BwConcept[] = [
  { id: 'K1', name: 'Review wear-test "1m55 đi làm 8 giờ"', pillar: 'em-ca-ngay', angle: 'Chứng minh êm cả ngày bằng 1 ngày làm việc thật', voice: 'direct', colorHint: 'be' },
  { id: 'K2', name: 'Kể chuyện "Suýt đi cao gót tới buổi thuyết trình"', pillar: 'ton-dang', angle: 'Cảm xúc tự tin: bỏ cao gót vẫn thanh lịch', voice: 'direct', colorHint: 'be' },
  { id: 'K3', name: 'Phối đồ "1 đôi, 3 outfit"', pillar: 'phoi-do', angle: 'Một đôi cân 3 phong cách, kéo bình luận chọn outfit', voice: 'narration', colorHint: 'be' },
  { id: 'K4', name: 'Unboxing "5 câu hỏi trước khi mua"', pillar: 'fit-size', angle: 'Giải quyết 5 băn khoăn: chất liệu, keo, đế, size, vệ sinh', voice: 'narration', colorHint: 'hong' },
  { id: 'K5', name: 'Vlog du lịch "10.000 bước ở Đà Lạt"', pillar: 'em-ca-ngay', angle: 'Đi bộ cả ngày khi du lịch vẫn ổn', voice: 'narration', colorHint: 'hong' },
  { id: 'K6', name: 'Trend POV / GRWM "Bạn 1m53…"', pillar: 'transformation', angle: 'Bắt trend biến hình, tệp khách thấp người', voice: 'direct', colorHint: 'hong' },
  { id: 'K7', name: 'Before/After "Đứng cạnh thước đo"', pillar: 'transformation', angle: 'Chứng minh tôn dáng bằng thước đo, không nói suông', voice: 'direct', colorHint: 'be' },
  { id: 'K8', name: 'Chăm sóc da lộn "Đi mưa thì sao?"', pillar: 'fit-size', angle: 'Nỗi lo da lộn khó giữ: hướng dẫn chăm sóc thật', voice: 'narration', colorHint: 'hong' },
  { id: 'K9', name: 'Quà tặng "Đôi giày đầu tiên đi làm"', pillar: 'fit-size', angle: 'Mua để tặng: cảm xúc + Fit Guarantee đổi size', voice: 'direct', colorHint: 'be' },
  { id: 'K10', name: 'Challenge "7 ngày, 7 outfit"', pillar: 'phoi-do', angle: 'Độ bền + độ dễ phối qua 7 ngày liên tiếp', voice: 'narration', colorHint: 'hong' },
];

/** Luật cứng của thương hiệu (playbook mục 1.1). Bộ kiểm lint.ts dựa vào đây; vi phạm mức "error" là làm lại. */
export interface BwBrandRule {
  id: string;
  severity: 'error' | 'warn';
  /** Mô tả luật cho người và bot đọc. */
  rule: string;
  /** Mẫu bắt (không phân biệt hoa thường, đã bỏ dấu khi so khớp). Rỗng = luật không bắt được bằng chữ (chỉ nhắc). */
  patterns: string[];
  fix: string;
}

export const BW_BRAND_RULES: readonly BwBrandRule[] = [
  { id: 'khong-do-de', severity: 'error', rule: 'Không bao giờ gọi sản phẩm là "giày độn đế". Độ cao đế chỉ là công cụ tạo hiệu ứng tôn dáng, không phải định vị.', patterns: ['don de', 'giay don'], fix: 'Dùng "đế khoảng 4 phân, tôn dáng khoảng 3 phân" hoặc "tôn dáng".' },
  { id: 'khong-fit-moi-chan', severity: 'error', rule: 'Không nói "fit mọi bàn chân", "vừa mọi chân".', patterns: ['moi ban chan', 'moi chan', 'ai di cung vua', 'vua van moi'], fix: 'Nói "chưa chắc size cứ nhắn shop tư vấn, hỗ trợ đổi size lần đầu".' },
  { id: 'khong-het-dau-chan', severity: 'error', rule: 'Không hứa "không đau chân", "không bao giờ đau/phồng/rộp".', patterns: ['khong dau chan', 'khong bao gio dau', 'het dau chan', 'khong phong chan', 'khong rop chan', 'khong dau'], fix: 'Nói đã trải nghiệm: "đi cả ngày chân mình vẫn ổn".' },
  { id: 'khong-em-nhat', severity: 'error', rule: 'Không nói "êm nhất", "tốt nhất", "số 1", "đỉnh nhất" (so sánh tuyệt đối).', patterns: ['em nhat', 'tot nhat', 'so 1', 'so mot', 'dinh nhat', 'hang dau', 'duy nhat'], fix: 'Bỏ so sánh tuyệt đối, kể bằng chứng cụ thể (lót EVA, đế cao su núm tròn).' },
  { id: 'khong-cong-nghe-doc-quyen', severity: 'error', rule: 'FitLift là hệ thiết kế/tiêu chuẩn nội bộ, không truyền thông như "công nghệ độc quyền", "chứng nhận", "bằng sáng chế".', patterns: ['cong nghe doc quyen', 'doc quyen', 'bang sang che', 'chung nhan', 'cong nghe fitlift'], fix: 'Gọi "hệ thiết kế FitLift của Bluewind".' },
  { id: 'khong-mac-cam', severity: 'error', rule: 'Không tạo mặc cảm về chiều cao, cân nặng, hình thể (không "lùn", "béo", "chân to", "chân thô").', patterns: ['lun tit', 'nguoi lun', 'chan to', 'chan thu', 'chan voi', 'xau chan', 'be hon nguoi'], fix: 'Thông điệp là tôn dáng để mặc đẹp và tự tin hơn.' },
  { id: 'khong-bao-hanh-doi', severity: 'error', rule: 'Bảo hành bong đế chưa được xác nhận: không hứa bảo hành với khách (chỉ nói khi sản phẩm đã xác nhận trong Product Lock).', patterns: ['bao hanh bong', 'bao hanh de', 'bao hanh tron doi', 'bao hanh 1 doi 1'], fix: 'Bỏ câu bảo hành, hoặc dùng đúng chính sách đã xác nhận trong khoá sản phẩm.' },
  { id: 'khong-bia-khuyen-mai', severity: 'error', rule: 'Không tự thêm khuyến mãi, quà tặng, freeship, "chỉ còn X đôi", mã giảm giá chưa có trong khoá sản phẩm.', patterns: ['freeship', 'free ship', 'mien phi van chuyen', 'qua tang', 'chi con', 'so luong co han', 'sale soc', 'giam soc', 'flash sale'], fix: 'Chỉ nói giá và size đã xác nhận; khuyến mãi do chủ cung cấp bằng văn bản.' },
  { id: 'chi-em-nhe-dep', severity: 'warn', rule: 'Không dùng "êm, nhẹ, đẹp" làm thông điệp chính đứng độc lập; đó chỉ là bằng chứng hỗ trợ cho promise "cao hơn, gọn chân hơn, êm cả ngày".', patterns: [], fix: 'Mở bằng nỗi băn khoăn (tôn dáng/tỷ lệ), dùng êm/nhẹ làm bằng chứng.' },
  { id: 'khong-keo-chan', severity: 'error', rule: 'Before/After phải cùng outfit, cùng góc máy, cùng tư thế, chỉ đổi giày. Không kéo chân, không chỉnh tỷ lệ cơ thể.', patterns: [], fix: 'Thêm khối "Do not stretch legs or alter body proportions" vào prompt (prompt_build tự thêm).' },
];

/** Khối cấm chữ trên hình, khoá tỷ lệ cơ thể và định dạng: chép nguyên văn vào mọi prompt Flow (prompt_build tự thêm). */
export const BW_PROMPT_FORMAT_EN =
  'Vertical 9:16, photorealistic, bright soft daylight, ivory-cream and pale pink tones, modern feminine look.';
export const BW_PROMPT_NO_TEXT_EN = 'No text, no captions, no subtitles, no extra logos, no watermark on screen.';
export const BW_PROMPT_BODY_LOCK_EN =
  'Do not stretch legs or alter body proportions; keep the same outfit, camera angle and pose for any before/after comparison.';
export const BW_PROMPT_FIRST_FRAME_EN =
  'Use the provided real product photo as the exact first frame and the only product reference. Preserve the shoe 100% identical: same color, suede texture, perforated star, BN logos, laces and gum outsole in every frame. Do not redesign the shoe.';
export const BW_VOICE_DIRECT_EN = 'The woman speaks directly to the camera in natural Northern Vietnamese, lip-sync accurate, saying exactly:';
export const BW_VOICE_NARRATION_EN =
  'The woman does not speak on camera. A warm Northern Vietnamese female daily-style narration voiceover, close and friendly like telling a friend, says exactly:';

/** Hằng số dựng (playbook bước 6–7). */
export const BW_CLIP_TRIM_SEC = 9.5;
export const BW_VIDEO_MIN_SEC = 40;
export const BW_VIDEO_MAX_SEC = 60;
export const BW_VIDEO_WIDTH = 720;
export const BW_VIDEO_HEIGHT = 1280;
export const BW_MAX_SCENES = 6;
export const BW_SPEED_MIN = 1;
export const BW_SPEED_MAX = 1.11;

// ---------------------------------------------------------------- Sản phẩm (Product Lock)

export const BW_PHOTO_ROLES = ['hero', 'profile', 'top', 'heel', 'sole', 'macro', 'collage', 'lifestyle', 'other'] as const;
export const bwPhotoRoleSchema = z.enum(BW_PHOTO_ROLES);
export type BwPhotoRole = z.infer<typeof bwPhotoRoleSchema>;

export const bwPhotoSchema = z.object({
  /** Tên file (basename) trong data/bluewind/photos/<productId>/. */
  file: z.string().min(1).max(120),
  label: z.string().trim().max(120).default(''),
  role: bwPhotoRoleSchema.default('other'),
});
export type BwPhoto = z.infer<typeof bwPhotoSchema>;

export const bwColorSchema = z.object({
  /** Slug màu, vd "be", "hong". */
  id: z.string().regex(/^[a-z0-9-]{1,30}$/),
  name: z.string().trim().min(1).max(40),
  descriptionVi: z.string().trim().max(300).default(''),
  /** Câu mô tả màu bằng tiếng Anh, thế vào {{COLORWAY}} của lockTemplateEn. */
  colorwayEn: z.string().trim().max(400).default(''),
  photos: z.array(bwPhotoSchema).max(30).default([]),
});
export type BwColor = z.infer<typeof bwColorSchema>;

export const BW_PRODUCT_STATUSES = ['draft', 'verified', 'retired'] as const;
export const bwProductStatusSchema = z.enum(BW_PRODUCT_STATUSES);

/** Chỗ hai nguồn nói khác nhau (vd site vs playbook). Chủ giải quyết rồi đánh dấu resolved. */
export const bwConflictSchema = z.object({
  field: z.string().trim().min(1).max(80),
  ours: z.string().trim().max(300).default(''),
  theirs: z.string().trim().max(300).default(''),
  note: z.string().trim().max(500).default(''),
  resolved: z.boolean().default(false),
});
export type BwConflict = z.infer<typeof bwConflictSchema>;

export const bwProductInputSchema = z.object({
  name: z.string().trim().min(1, 'Đặt tên sản phẩm').max(120),
  /** Slug duy nhất, vd "german-trainer". Bỏ trống thì suy từ name. */
  slug: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
  status: bwProductStatusSchema.default('draft'),
  priceVnd: z.number().int().min(0).max(100_000_000).nullable().default(null),
  sizeRange: z.string().trim().max(40).default(''),
  /** Tóm tắt sản phẩm (tiếng Việt) cho bot và người. */
  summaryVi: z.string().trim().max(1500).default(''),
  /** Khối khoá sản phẩm tiếng Anh, có chỗ {{COLORWAY}}. Chép nguyên văn vào prompt Flow, chỉ đổi màu. */
  lockTemplateEn: z.string().trim().max(3000).default(''),
  /** Số đo đế: luôn nói "khoảng". Chưa chốt chính thức thì để rỗng. */
  soleNoteVi: z.string().trim().max(300).default(''),
  materialsVi: z.string().trim().max(500).default(''),
  colors: z.array(bwColorSchema).max(40).default([]),
  /** Điều được nói (đã xác nhận). */
  allowedClaimsVi: z.array(z.string().trim().max(200)).max(40).default([]),
  /** Điều tuyệt đối không nói với sản phẩm này (ngoài BW_BRAND_RULES). */
  bannedClaimsVi: z.array(z.string().trim().max(200)).max(40).default([]),
  /** Giới hạn phải nói thật (vd da lộn kỵ nước). */
  limitsVi: z.array(z.string().trim().max(200)).max(40).default([]),
  /** Chính sách đã xác nhận; rỗng = chưa xác nhận, KHÔNG được hứa. */
  policy: z
    .object({
      sizeExchangeVi: z.string().trim().max(300).default(''),
      warrantyVi: z.string().trim().max(300).default(''),
      shippingVi: z.string().trim().max(300).default(''),
    })
    .default({ sizeExchangeVi: '', warrantyVi: '', shippingVi: '' }),
  sources: z.array(z.object({ label: z.string().trim().max(120), url: z.string().trim().max(300).default(''), note: z.string().trim().max(300).default('') })).max(20).default([]),
  conflicts: z.array(bwConflictSchema).max(40).default([]),
  notes: z.string().trim().max(2000).default(''),
});
export type BwProductInput = z.infer<typeof bwProductInputSchema>;
export const bwProductPatchSchema = bwProductInputSchema.partial();
export type BwProductPatch = z.infer<typeof bwProductPatchSchema>;

export interface BwProduct extends Omit<BwProductInput, 'slug'> {
  /** bwp_<12 hex> */
  id: string;
  slug: string;
  createdAt: string;
  updatedAt: string;
  /** Mỗi ảnh kèm đường dẫn tuyệt đối trên máy (bot/flow-mcp đọc thẳng) và url xem ở web. */
  photoPaths: Record<string, string>;
}

// ---------------------------------------------------------------- Video quảng cáo (công thức 8 bước)

export const BW_VIDEO_STATUSES = ['brief', 'script', 'clips', 'edit', 'qc', 'done', 'failed'] as const;
export type BwVideoStatus = (typeof BW_VIDEO_STATUSES)[number];
export const bwVideoStatusSchema = z.enum(BW_VIDEO_STATUSES);
export const BW_VIDEO_STATUS_LABEL: Record<BwVideoStatus, string> = {
  brief: 'Brief', script: 'Kịch bản', clips: 'Tạo clip', edit: 'Dựng', qc: 'QC', done: 'Xong', failed: 'Lỗi',
};

export const bwSceneSchema = z.object({
  /** Cảnh số 1..6. */
  n: z.number().int().min(1).max(6),
  /** Mốc giây trong video final (tính từ n khi chưa có). */
  startSec: z.number().min(0).max(120).optional(),
  durationSec: z.number().min(2).max(15).default(10),
  /** Lời thoại nguyên văn (tiếng Việt, 20–30 từ, chỉ dùng sự thật sản phẩm). */
  line: z.string().trim().max(400).default(''),
  /** Hành động và góc máy (viết thẳng cho prompt; tiếng Anh được dùng nguyên văn, tiếng Việt thì bot dịch trước khi prompt_build). */
  action: z.string().trim().max(1200).default(''),
  /** Ảnh thật làm khung đầu cảnh 1 (vai trò ảnh trong sản phẩm). Cảnh 2+ dùng keyframe cuối clip trước. */
  photoRole: bwPhotoRoleSchema.optional(),
  note: z.string().trim().max(400).default(''),
});
export type BwScene = z.infer<typeof bwSceneSchema>;

export const bwClipSchema = z.object({
  n: z.number().int().min(1).max(6),
  /** Đường dẫn tuyệt đối file clip thô (mp4) trên máy. */
  file: z.string().max(500).nullable().default(null),
  /** Khung hình trích ở cuối clip, làm tham chiếu cho clip sau. */
  keyframe: z.string().max(500).nullable().default(null),
  status: z.enum(['none', 'running', 'done', 'failed']).default('none'),
  flowTaskId: z.string().max(120).nullable().default(null),
  note: z.string().trim().max(400).default(''),
});
export type BwClip = z.infer<typeof bwClipSchema>;

export interface BwQcCheck { id: string; label: string; ok: boolean; detail: string }
export interface BwQcReport {
  file: string;
  durationSec: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string | null;
  hasAudio: boolean;
  meanDb: number | null;
  maxDb: number | null;
  /** Đoạn đứng hình ≥ 0,8 s (freezedetect). */
  freezes: { start: number; end: number; duration: number }[];
  /** Khung trích để bot xem (mốc đầu, giữa, cuối mỗi đoạn + các mốc nối). */
  frames: { atSec: number; file: string }[];
  checks: BwQcCheck[];
  ok: boolean;
  createdAt: string;
}

export const bwVideoInputSchema = z.object({
  title: z.string().trim().min(1, 'Đặt tên video').max(160),
  productId: z.string().regex(/^bwp_[0-9a-f]{12}$/),
  colorId: z.string().regex(/^[a-z0-9-]{1,30}$/),
  conceptId: z.string().max(20),
  voiceMode: bwVoiceModeSchema,
  /** Brief tự do: mục tiêu, thông điệp chốt, CTA, nền tảng. */
  brief: z.string().trim().max(2000).default(''),
});
export type BwVideoInput = z.infer<typeof bwVideoInputSchema>;

export const bwVideoPatchSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  brief: z.string().trim().max(2000).optional(),
  status: bwVideoStatusSchema.optional(),
  scenes: z.array(bwSceneSchema).max(BW_MAX_SCENES).optional(),
  clips: z.array(bwClipSchema).max(BW_MAX_SCENES).optional(),
  finalFile: z.string().max(500).nullable().optional(),
  captionedFile: z.string().max(500).nullable().optional(),
  note: z.string().trim().max(1000).optional(),
});
export type BwVideoPatch = z.infer<typeof bwVideoPatchSchema>;

export interface BwVideo extends BwVideoInput {
  /** bwv_<12 hex> */
  id: string;
  status: BwVideoStatus;
  scenes: BwScene[];
  clips: BwClip[];
  finalFile: string | null;
  captionedFile: string | null;
  qc: BwQcReport | null;
  /** Kết quả kiểm luật lần lưu kịch bản gần nhất. */
  lint: BwLintResult | null;
  note: string;
  taskId: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------- Bộ kiểm luật

export interface BwLintIssue {
  rule: string;
  severity: 'error' | 'warn';
  /** Đoạn chữ vi phạm (nguyên văn trong bản gốc). */
  match: string;
  message: string;
  fix: string;
}
export interface BwLintResult { ok: boolean; issues: BwLintIssue[]; checkedAt: string }

// ---------------------------------------------------------------- Đội bot (department)

export const BW_ROLES = ['truong-phong', 'kich-ban', 'video-flow', 'dung-qc', 'facebook', 'cskh', 'ads', 'shopee'] as const;
export type BwRole = (typeof BW_ROLES)[number];
export const bwRoleSchema = z.enum(BW_ROLES);

export const BW_ROLE_LABEL: Record<BwRole, string> = {
  'truong-phong': 'Trưởng phòng Bluewind',
  'kich-ban': 'Biên kịch',
  'video-flow': 'Tạo video (Flow)',
  'dung-qc': 'Dựng & QC',
  facebook: 'Facebook & Instagram',
  cskh: 'CSKH inbox & comment',
  ads: 'Quảng cáo Meta',
  shopee: 'Shopee',
};
/** Tên bot GenBot theo vai. */
export const BW_BOT_NAME: Record<BwRole, string> = {
  'truong-phong': 'bluewind-truong-phong',
  'kich-ban': 'bluewind-kich-ban',
  'video-flow': 'bluewind-video-flow',
  'dung-qc': 'bluewind-dung-qc',
  facebook: 'bluewind-facebook',
  cskh: 'bluewind-cskh',
  ads: 'bluewind-ads',
  shopee: 'bluewind-shopee',
};

export interface BwTeamMember {
  role: BwRole;
  label: string;
  botName: string;
  /** Mô tả ngắn vai làm gì. */
  duty: string;
  /** Bot đã có bên GenBot chưa. */
  genbotBotId: string | null;
  /** id hàng bảng bots của AIOS (đã liên kết Bot API), null nếu chưa. */
  botId: string | null;
  /** Đã nằm trong department "bluewind". */
  inSection: boolean;
  actsAsOwner: boolean | null;
  /** Vấn đề cần xử lý (rỗng khi ổn). */
  problem: string | null;
  lastTask: { id: string; status: string; note: string; createdAt: string } | null;
}
export interface BwTeamStatus {
  section: string;
  /** GenBot đang chạy và thấy được. */
  genbotUp: boolean;
  sectionExists: boolean;
  contextSet: boolean;
  members: BwTeamMember[];
  /** Bot nào cũng ổn. */
  ready: boolean;
  error: string | null;
}

export const bwAskSchema = z.object({
  role: bwRoleSchema,
  note: z.string().trim().max(1500).default(''),
  videoId: z.string().regex(/^bwv_[0-9a-f]{12}$/).optional(),
  productId: z.string().regex(/^bwp_[0-9a-f]{12}$/).optional(),
});
export type BwAsk = z.infer<typeof bwAskSchema>;

/** Bỏ dấu + hạ chữ thường để so khớp luật (đ → d). */
export function bwFold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}
