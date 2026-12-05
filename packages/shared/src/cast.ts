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
  createdAt: string;
  updatedAt: string;
}

/** Vẽ chân dung bằng Codex: gợi ý thêm (tuỳ chọn) ngoài look. */
export const castPortraitSchema = z.object({ note: z.string().trim().max(500).optional() });
