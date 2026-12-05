// Ngách: nhóm nghiên cứu Dream 100 dùng chung cho nhiều brand (docs/NICHES.md).
// Nghiên cứu (kênh đối thủ, video bùng nổ, phân tích, hook) thuộc ngách. Ý tưởng, kịch bản, bài đăng thuộc brand.
// Brand chọn ngách theo dõi trong hồ sơ Brain (brand.nicheIds), giống cách brand giữ kênh (brand.channelIds).
import { z } from 'zod';

export const nicheIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/, 'Mã ngách chỉ gồm chữ thường, số và "-"');

export const nicheInputSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên ngách').max(80),
  description: z.string().trim().max(1000).default(''),
  /** Người phụ trách danh sách Dream 100 của ngách (tên hoặc email). Người khác chỉ đề xuất. */
  owner: z.string().trim().max(120).default(''),
  /** Hai brand cùng ngách lấy cùng một video gốc trong khoảng này thì AIOS cảnh báo và đòi góc khác. 0 = không giãn cách. */
  spacingDays: z.number().int().min(0).max(90).default(7),
});
export type NicheInput = z.infer<typeof nicheInputSchema>;
export const nichePatchSchema = nicheInputSchema.partial();

export interface Niche extends NicheInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface NicheSummary extends Niche {
  channelCount: number;
  videoCount: number;
  /** Brand đang theo dõi ngách này (đọc từ hồ sơ Brain). */
  brands: Array<{ id: string; name: string }>;
}

/** Một brand khác đã lấy cùng video gốc làm ý tưởng. */
export interface IdeaUse {
  brandId: string;
  brandName: string;
  ideaId: number;
  status: string;
  angle: string | null;
  daysAgo: number;
  /** Trong khoảng giãn cách của ngách: brand này phải chọn góc khác và lệch lịch. */
  conflict: boolean;
}
