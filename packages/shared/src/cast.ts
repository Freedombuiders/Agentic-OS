// Thư viện nhân vật (Video Studio › Characters): nhân vật dùng lại giữa các video AI, tạo và lưu trong Founder OS.
// Mỗi nhân vật = ảnh tham chiếu (tải lên hoặc Codex vẽ từ look) + mô tả ngoại hình + giọng (giọng gốc Flow + mô tả cách
// nói). Bot dùng thẳng: ảnh làm reference, mô tả giọng chép vào prompt. Không tạo nhân vật trên Google Flow (chủ chốt 04/12).
import { z } from 'zod';
import { FLOW_BASE_VOICES } from './flow.js';

const BASE_NAMES = FLOW_BASE_VOICES.map((v) => v.name) as [string, ...string[]];

export const castInputSchema = z.object({
  name: z.string().trim().min(1, 'Đặt tên nhân vật').max(60),
  /** Vai trong video, vd "con gái", "bố doanh nhân", "khách hàng". */
  role: z.string().trim().max(80).default(''),
  /** Ngoại hình bằng tiếng Anh (khuôn mặt, tóc, dáng, đồ gốc). Prompt Flow chép nguyên văn để giữ mặt. */
  look: z.string().trim().max(1500).default(''),
  /** Tính cách, cách cư xử (tiếng Việt được). */
  personality: z.string().trim().max(500).default(''),
  /** Giọng gốc của Flow; rỗng = nhân vật không nói. */
  voiceBase: z.union([z.enum(BASE_NAMES, 'Chọn một giọng gốc của Flow'), z.literal('')]).default(''),
  /** Mô tả giọng bằng tiếng Anh, đặt sau phần tả cảnh dạng "VOICE: …" và dùng làm "Customize performance" trên Flow. */
  voiceStyle: z.string().trim().max(600).default(''),
  /** Câu nghe thử giọng trên Flow (tối đa 120 ký tự). */
  voiceSample: z.string().trim().max(120).default(''),
  notes: z.string().trim().max(1000).default(''),
  /** Dự án Google Flow riêng của nhân vật (1 nhân vật ↔ 1 project Flow để giữ gọn tài sản & nhân vật Flow). */
  flowProjectId: z.string().trim().max(120).default(''),
  flowProjectUrl: z.string().trim().max(400).default(''),
  flowProjectTitle: z.string().trim().max(120).default(''),
  /** Tên nhân vật đã đăng ký trong project Flow riêng (dùng dạng asset:<tên> khi cần giữ giọng/mặt native trên Flow). */
  flowCharacterName: z.string().trim().max(80).default(''),
});
export type CastInput = z.infer<typeof castInputSchema>;
export const castPatchSchema = castInputSchema.partial();
export type CastPatch = z.infer<typeof castPatchSchema>;

export interface CastCharacter extends CastInput {
  id: string;
  /** Có ảnh tham chiếu không; ảnh xem qua GET /api/cast/:id/image. */
  hasImage: boolean;
  /** Đường dẫn ảnh trên máy (cho bot/flow-mcp đọc thẳng). */
  imagePath: string | null;
  /** Bộ ảnh theo vai (mọi trạng thái, mới nhất trước). */
  images: CastImage[];
  /** Đã có ảnh approved cho đủ CAST_REQUIRED_ROLES. */
  packComplete: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Vẽ chân dung bằng Codex: gợi ý thêm (tuỳ chọn) ngoài look. */
export const castPortraitSchema = z.object({ note: z.string().trim().max(500).optional() });

/** Tạo/đồng bộ dự án Google Flow riêng + đăng ký nhân vật & giọng lên project đó. */
export const castFlowSyncSchema = z.object({
  /** true = tạo project Flow mới ngay cả khi đã có project cũ. */
  createProject: z.boolean().default(false),
  projectTitle: z.string().trim().max(120).optional(),
  /** true (mặc định) = đăng ký luôn nhân vật (ảnh + giọng) vào project Flow vừa mở. */
  registerCharacter: z.boolean().default(true),
});
export type CastFlowSyncInput = z.infer<typeof castFlowSyncSchema>;

// ── Bộ ảnh nhân vật (Identity Pack) ─────────────────────────────────────────────────────────────────────────────
// Mỗi nhân vật có nhiều ảnh theo vai (góc nhìn). Chỉ ảnh "approved" được dùng làm tham chiếu khi tạo ảnh/video.
// Ảnh front đã duyệt là ảnh chuẩn: imagePath của nhân vật luôn trỏ vào nó. Tài liệu: docs/KE-HOACH-NHAN-VAT-DONG-NHAT.md.

export const CAST_IMAGE_ROLES = ['front', 'three_quarter', 'profile', 'full_body', 'smile', 'neutral', 'outfit'] as const;
export type CastImageRole = (typeof CAST_IMAGE_ROLES)[number];
/** Đủ 4 vai này mới là "đủ bộ". */
export const CAST_REQUIRED_ROLES: CastImageRole[] = ['front', 'three_quarter', 'profile', 'full_body'];

/** Model tạo ảnh. Chỉ hai model (anh Hoàng chốt 14/12/2026): ChatGPT image_gen (Codex) và Nano Banana 3 (Google Flow). */
export const CAST_IMAGE_ENGINES = ['chatgpt', 'nano-banana-3'] as const;
export type CastImageEngine = (typeof CAST_IMAGE_ENGINES)[number];
export const CAST_IMAGE_SOURCES = ['upload', 'legacy', ...CAST_IMAGE_ENGINES] as const;
export type CastImageSource = (typeof CAST_IMAGE_SOURCES)[number];

/** generating → draft (chờ duyệt) → approved | rejected; failed khi tạo lỗi. */
export const CAST_IMAGE_STATUSES = ['generating', 'draft', 'approved', 'rejected', 'failed'] as const;
export type CastImageStatus = (typeof CAST_IMAGE_STATUSES)[number];

export interface CastImage {
  id: string;
  castId: string;
  role: CastImageRole | 'studio';
  /** Tên bộ đồ khi role = outfit. */
  outfit: string;
  source: CastImageSource;
  status: CastImageStatus;
  /** Điểm giống ảnh chuẩn (0–10) do ChatGPT chấm; null = chưa chấm. */
  score: number | null;
  /** Nhận xét khi chấm, hoặc lời lỗi khi tạo hỏng. */
  note: string;
  /** Đường dẫn trên máy; null khi chưa có file (đang tạo / lỗi). */
  path: string | null;
  createdAt: string;
}

export const CAST_STUDIO_RATIOS = ['3:4', '9:16', '1:1', '16:9'] as const;
const studioPhotoSchema = z.object({
  roles: z.tuple([z.literal('studio')]),
  engine: z.enum(CAST_IMAGE_ENGINES).optional(),
  prompt: z.string().trim().max(2500),
  aspect: z.enum(CAST_STUDIO_RATIOS),
  count: z.number().int().min(1).max(4),
  composition: z.string().max(1024).optional(),
});

export const castGenerateSchema = z.object({
  roles: z.array(z.enum(CAST_IMAGE_ROLES)).min(1).max(7),
  engine: z.enum(CAST_IMAGE_ENGINES).optional(),
  /** Bắt buộc khi có role outfit: tả bộ đồ bằng tiếng Anh. */
  outfit: z.string().trim().max(200).optional(),
  note: z.string().trim().max(500).optional(),
}).or(studioPhotoSchema);
export type CastGenerateInput = z.infer<typeof castGenerateSchema>;

export const castImageStatusSchema = z.object({ status: z.enum(['approved', 'rejected', 'draft']) });

/** Ngưỡng điểm giống mặc định (0–10). Chỉnh ở settings `cast.judge_threshold` sau khi có dữ liệu thật. */
export const CAST_JUDGE_DEFAULT_THRESHOLD = 7;

// ── Thư viện bối cảnh ──────────────────────────────────────────────────────────────────────────────────────────

export const STUDIO_LOCATION_RATIOS = ['9:16', '16:9'] as const;

export const studioLocationInputSchema = z.object({
  name: z.string().trim().min(1, 'Đặt tên bối cảnh').max(60),
  /** Tả nơi chốn bằng tiếng Anh: đồ vật, bố cục, 3–4 chi tiết dễ nhận. */
  description: z.string().trim().max(1200).default(''),
  /** Ánh sáng (tiếng Anh), giữ nguyên ở mọi cảnh, vd "warm window light from the left, late afternoon". */
  lighting: z.string().trim().max(300).default(''),
  /** Bảng màu (tiếng Anh). */
  palette: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(600).default(''),
});
export type StudioLocationInput = z.infer<typeof studioLocationInputSchema>;
export const studioLocationPatchSchema = studioLocationInputSchema.partial();

export interface StudioLocation extends StudioLocationInput {
  id: string;
  /** Ảnh cảnh rộng không người theo tỉ lệ; null = chưa có. */
  images: { ratio: (typeof STUDIO_LOCATION_RATIOS)[number]; path: string; status: 'draft' | 'approved' }[];
  /** Đang tạo ảnh (tỉ lệ nào). */
  generating: string[];
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export const studioLocationGenerateSchema = z.object({
  ratios: z.array(z.enum(STUDIO_LOCATION_RATIOS)).min(1).max(2).default(['9:16']),
  engine: z.enum(CAST_IMAGE_ENGINES).optional(),
});
