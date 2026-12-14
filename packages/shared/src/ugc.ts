import { z } from 'zod';

// Xưởng UGC (Video Studio › Xưởng UGC): săn sản phẩm → chọn kiểu video → gọi @nhân vật/@bối cảnh/@sản phẩm → bot GenBot
// làm keyframe → chủ duyệt keyframe trên AIOS → bot dựng video → ghép, phụ đề. Tài liệu: docs/UGC.md.

export const UGC_STYLES = [
  { id: 'clone', icon: 'copy', scenes: 3, castMin: 1, castMax: 2, needsVideo: true, renders: ['first-frame', 'motion-copy'] },
  { id: 'mirror', icon: 'mirror', scenes: 1, castMin: 1, castMax: 1, needsVideo: false, renders: ['first-frame', 'motion-copy'] },
  { id: 'front-cam', icon: 'selfie', scenes: 3, castMin: 1, castMax: 1, needsVideo: false, renders: ['first-frame'] },
  { id: 'two-people', icon: 'users', scenes: 3, castMin: 2, castMax: 2, needsVideo: false, renders: ['first-frame'] },
  { id: 'expert', icon: 'split', scenes: 3, castMin: 1, castMax: 1, needsVideo: false, renders: ['first-frame'] },
  { id: 'motion-copy', icon: 'move', scenes: 1, castMin: 1, castMax: 1, needsVideo: true, renders: ['motion-copy'] },
] as const;
export type UgcStyleId = (typeof UGC_STYLES)[number]['id'];
export const UGC_STYLE_IDS = UGC_STYLES.map((s) => s.id) as [UgcStyleId, ...UgcStyleId[]];
export const ugcStyleOf = (id: string) => UGC_STYLES.find((s) => s.id === id);

/** first-frame: keyframe đã duyệt làm khung đầu clip Flow · motion-copy: chép chuyển động từ video mẫu lên keyframe. */
export const UGC_RENDERS = ['first-frame', 'motion-copy'] as const;
export type UgcRender = (typeof UGC_RENDERS)[number];

/** queued: chưa gửi được (chưa chọn bot…) · sent: bot đã nhận · working: đang làm · review: chờ chủ duyệt keyframe ·
 *  rendering: đã duyệt, bot đang dựng video · done · error · cancelled. */
export const UGC_JOB_STATUSES = ['queued', 'sent', 'working', 'review', 'rendering', 'done', 'error', 'cancelled'] as const;
export type UgcJobStatus = (typeof UGC_JOB_STATUSES)[number];

export const ugcJobCreateSchema = z.object({
  style: z.enum(UGC_STYLE_IDS),
  /** Lời giao việc của chủ, chứa các @ (nhân vật, bối cảnh, sản phẩm). */
  brief: z.string().trim().min(1, 'Gọi ít nhất một @nhân vật.').max(4000),
  sourceUrl: z.string().trim().url('Link video mẫu không hợp lệ.').max(500).optional(),
  productUrl: z.string().trim().max(500).optional(),
  lang: z.enum(['en', 'vi']).default('en'),
  render: z.enum(UGC_RENDERS).default('first-frame'),
  huntId: z.string().max(40).optional(),
  title: z.string().trim().max(200).optional(),
});
export type UgcJobCreate = z.infer<typeof ugcJobCreateSchema>;

export interface UgcKeyframeScore { character: string; score: number; pass: boolean; issues?: string[] }
export interface UgcKeyframe {
  scene: number;
  label: string;
  path: string;
  scores: UgcKeyframeScore[];
  /** pending: chờ duyệt · approved · redo: chủ yêu cầu vẽ lại. */
  status: 'pending' | 'approved' | 'redo';
  note: string | null;
}

/** Thứ chủ @ đã giải được lúc tạo việc (để giao diện hiện chip). */
export interface UgcRef { kind: string; kindLabel: string; id: string; name: string; mention: string; thumbUrl: string | null }

export interface UgcJob {
  id: string;
  style: UgcStyleId;
  title: string;
  status: UgcJobStatus;
  brief: string;
  sourceUrl: string | null;
  productUrl: string | null;
  lang: 'en' | 'vi';
  render: UgcRender;
  refs: UgcRef[];
  keyframes: UgcKeyframe[];
  botNote: string | null;
  outputPath: string | null;
  error: string | null;
  taskId: string | null;
  botName: string | null;
  thread: string | null;
  genbotBotId: string | null;
  huntId: string | null;
  projectDir: string;
  createdAt: string;
  updatedAt: string;
}

/** Bot báo tiến độ (công cụ ugc_job_update). */
export const ugcJobUpdateSchema = z.object({
  status: z.enum(['working', 'rendering', 'done', 'error']).optional(),
  note: z.string().max(4000).optional(),
  outputPath: z.string().max(1000).optional(),
  error: z.string().max(2000).optional(),
});
export type UgcJobUpdate = z.infer<typeof ugcJobUpdateSchema>;

/** Bot gửi keyframe chờ chủ duyệt (công cụ ugc_keyframes_submit). */
export const ugcKeyframesSubmitSchema = z.object({
  keyframes: z.array(z.object({
    scene: z.number().int().min(1).max(12),
    label: z.string().trim().min(1).max(120),
    file: z.string().min(1).max(1000),
    scores: z.array(z.object({
      character: z.string().max(80), score: z.number().min(0).max(10), pass: z.boolean(), issues: z.array(z.string().max(300)).max(8).optional(),
    })).max(4).default([]),
  })).min(1).max(12),
  note: z.string().max(2000).optional(),
});
export type UgcKeyframesSubmit = z.infer<typeof ugcKeyframesSubmitSchema>;

/** Chủ duyệt keyframe: không có redo = duyệt tất cả, dựng video; có redo = bot vẽ lại các cảnh đó. */
export const ugcApproveSchema = z.object({
  redo: z.array(z.object({ scene: z.number().int().min(1).max(12), note: z.string().trim().max(500).default('') })).max(12).default([]),
  note: z.string().trim().max(2000).default(''),
});
export type UgcApprove = z.infer<typeof ugcApproveSchema>;

// ─── Săn sản phẩm ────────────────────────────────────────────────────────────

export const UGC_HUNT_STATUSES = ['waiting', 'saved', 'skipped', 'used'] as const;
export type UgcHuntStatus = (typeof UGC_HUNT_STATUSES)[number];

export interface UgcHuntItem {
  id: string;
  source: 'kalodata' | 'manual' | 'bot';
  title: string;
  url: string | null;
  imageUrl: string | null;
  /** Giá, hoa hồng mỗi đơn, doanh thu 7 ngày: chuỗi đã định dạng theo tiền tệ ("$34"). */
  price: string | null;
  commission: string | null;
  revenue7d: string | null;
  creators: number | null;
  hasAds: boolean;
  note: string | null;
  status: UgcHuntStatus;
  createdAt: string;
  updatedAt: string;
}

export const ugcHuntItemInputSchema = z.object({
  title: z.string().trim().min(1).max(300),
  url: z.string().trim().max(1000).optional(),
  imageUrl: z.string().trim().max(1000).optional(),
  price: z.string().trim().max(40).optional(),
  commission: z.string().trim().max(40).optional(),
  revenue7d: z.string().trim().max(40).optional(),
  creators: z.number().int().min(0).max(10_000_000).optional(),
  hasAds: z.boolean().default(false),
  note: z.string().trim().max(1000).optional(),
});
export type UgcHuntItemInput = z.infer<typeof ugcHuntItemInputSchema>;

/** Bộ lọc săn sản phẩm (mặc định theo cách lọc Kalodata hay dùng: 7 ngày, doanh thu ≥ 50k, ≤ 300 creator…). */
export const ugcHuntRunSchema = z.object({
  market: z.string().trim().max(8).default('US'),
  category: z.string().trim().max(80).optional(),
  minRevenue7d: z.number().min(0).default(50_000),
  maxCreators: z.number().int().min(1).default(300),
  minGrowthPct: z.number().default(5),
  minUnits: z.number().int().min(0).default(100),
  minCommissionPct: z.number().min(0).max(100).default(15),
  minCommissionValue: z.number().min(0).default(15),
  count: z.number().int().min(1).max(50).default(15),
});
export type UgcHuntRun = z.infer<typeof ugcHuntRunSchema>;

export interface UgcSettings { botId: string | null; botName: string | null; fromStudio: boolean }
