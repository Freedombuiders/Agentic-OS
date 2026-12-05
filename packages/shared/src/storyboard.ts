// Storyboard Video (/storyboard-video): video nhiều cảnh bằng Google Flow, mỗi cảnh minh hoạ đúng cụm từ đang nói.
// Luồng: Brief → Script (bot viết theo cụm từ) → Storyboard (Codex vẽ mỗi clip 1 tờ nhiều khung, chủ duyệt) →
// Generate & review (Flow Omni 1.2 Flash, tờ storyboard là ảnh tham chiếu thứ 3, tự kiểm) → Edit & publish.
// Bài học gốc: tập 01 Sơn Toàn Cầu (04/12/2026), docs/STORYBOARD-VIDEO.md.
import { z } from 'zod';

/** Flow nói ~3,8 âm tiết/giây và không bỏ chỗ trống: quá trần là mất chữ cuối clip (C1 tập 01 mất 5 âm tiết). */
export const STORYBOARD_SYLLABLES_PER_SEC = 3.8;
/** Độ dài một clip Omni 1.2 Flash (Length 3–15 s). */
export const STORYBOARD_CLIP_MIN_SEC = 3;
export const STORYBOARD_CLIP_MAX_SEC = 15;
/** Flow nhận tối đa 3 ảnh tham chiếu: 2 nhân vật + tờ storyboard. */
export const STORYBOARD_MAX_CAST_PER_CLIP = 2;

export const STORYBOARD_STEPS = ['brief', 'script', 'storyboard', 'generate', 'edit', 'done'] as const;
export type StoryboardStep = (typeof STORYBOARD_STEPS)[number];

export const STORYBOARD_LENGTHS = ['2x15', '3x15+7', '4x15'] as const;
export type StoryboardLength = (typeof STORYBOARD_LENGTHS)[number];
/** Độ dài từng clip theo lựa chọn ở Brief. */
export const STORYBOARD_LENGTH_CLIPS: Record<StoryboardLength, number[]> = { '2x15': [15, 15], '3x15+7': [15, 15, 15, 7], '4x15': [15, 15, 15, 15] };

const id = z.string().trim().regex(/^[A-Za-z0-9_-]{1,40}$/, 'Mã chỉ gồm chữ, số, - và _');

export const storyboardLocationSchema = z.object({
  id,
  /** Tên ngắn viết hoa dùng trong prompt, vd "OLD ROOM". */
  name: z.string().trim().min(1).max(40),
  /** Tả bối cảnh bằng tiếng Anh, chép nguyên văn vào prompt. */
  description: z.string().trim().min(1).max(800),
});
export type StoryboardLocation = z.infer<typeof storyboardLocationSchema>;

export const storyboardCastSchema = z.object({
  /** Khoá ngắn dùng ở shot.who, vd "Oanh". */
  key: id,
  /** Tên hiển thị trong prompt, vd "Chị Oanh". */
  name: z.string().trim().min(1).max(60),
  /** Nhân vật trong Thư viện nhân vật (cast_characters.id), nếu có. */
  castId: z.string().max(60).nullable().default(null),
  /** Nhân vật Flow có giọng đã lưu, vd "asset:Chị Oanh". Rỗng = dùng ảnh. */
  flowAsset: z.string().max(80).default(''),
  /** Ảnh tham chiếu tuyệt đối (để Codex vẽ storyboard; Flow dùng khi không có flowAsset). */
  image: z.string().max(1000).nullable().default(null),
  /** Ngoại hình tiếng Anh. */
  look: z.string().max(1500).default(''),
  /** Trang phục trong video này (tiếng Anh). */
  outfit: z.string().max(600).default(''),
  /** Mô tả giọng tiếng Anh, vào prompt dạng "VOICE of <name>: …". */
  voice: z.string().max(600).default(''),
});
export type StoryboardCast = z.infer<typeof storyboardCastSchema>;

export const storyboardShotSchema = z.object({
  /** Ai đang nói trong cảnh (cast.key). */
  who: id,
  /** Đúng cụm lời được nói trong cảnh (tiếng Việt). Mốc giây tính theo âm tiết. */
  say: z.string().trim().min(1).max(400),
  /** Cỡ cảnh tiếng Anh, vd "close-up", "medium two-shot". */
  frame: z.string().trim().min(1).max(80),
  /** locations[].id */
  where: id,
  /** Hành động tiếng Anh: một việc rõ có đầu có cuối. */
  action: z.string().trim().min(1).max(600),
  /** Cảnh minh hoạ không mặt (cutaway); tiếng người nói vẫn tiếp. */
  insert: z.boolean().default(false),
  /** Cách chuyển sang cảnh SAU. */
  cut: z.enum(['hard', 'whip']).default('hard'),
});
export type StoryboardShot = z.infer<typeof storyboardShotSchema>;

export const storyboardOverlaySchema = z.object({
  /** Giây trong clip (theo storyboard; khi dựng sẽ bám cú cắt thật gần nhất). */
  at: z.number().min(0).max(STORYBOARD_CLIP_MAX_SEC),
  /** Chữ vàng trên khung, xuống dòng bằng \n. */
  text: z.string().trim().min(1).max(80),
});
export type StoryboardOverlay = z.infer<typeof storyboardOverlaySchema>;

export const storyboardClipSchema = z.object({
  id: z.string().regex(/^C\d{1,2}$/),
  duration: z.number().int().min(STORYBOARD_CLIP_MIN_SEC).max(STORYBOARD_CLIP_MAX_SEC),
  title: z.string().trim().max(80).default(''),
  shots: z.array(storyboardShotSchema).min(1).max(10),
  overlays: z.array(storyboardOverlaySchema).max(6).default([]),
});
export type StoryboardClip = z.infer<typeof storyboardClipSchema>;

export const storyboardDocSchema = z.object({
  /** Câu tả phong cách đặt đầu mọi prompt clip (tiếng Anh). Rỗng = mặc định. */
  style: z.string().max(600).default(''),
  locations: z.array(storyboardLocationSchema).min(1).max(8),
  cast: z.array(storyboardCastSchema).min(1).max(6),
  clips: z.array(storyboardClipSchema).min(1).max(8),
});
export type StoryboardDoc = z.infer<typeof storyboardDocSchema>;

export const storyboardBriefSchema = z.object({
  title: z.string().trim().min(1, 'Đặt tên video').max(120),
  /** Brand trong Marketing (slug), vd "son-toan-cau". */
  brand: z.string().trim().max(60).default(''),
  topic: z.string().trim().max(500).default(''),
  pillar: z.string().trim().max(120).default(''),
  length: z.enum(STORYBOARD_LENGTHS).default('3x15+7'),
  /** Nhân vật trong Thư viện nhân vật. */
  castIds: z.array(z.string().max(60)).max(STORYBOARD_MAX_CAST_PER_CLIP + 2).default([]),
  /** Video mẫu (Dream 100 hoặc link). */
  modelVideo: z
    .object({ id: z.string().max(80).nullable().default(null), title: z.string().max(300).default(''), url: z.string().max(1000).default(''), file: z.string().max(1000).nullable().default(null) })
    .nullable()
    .default(null),
  /** Bối cảnh, sản phẩm, ghi chú thêm (tiếng Việt). */
  notes: z.string().trim().max(2000).default(''),
  /** Việc mẫu để bot học theo (mặc định: việc mẫu đầu tiên). */
  templateJobId: z.string().max(40).nullable().default(null),
});
export type StoryboardBrief = z.infer<typeof storyboardBriefSchema>;

/** Sửa sau khi kiểm clip, áp lúc dựng (không tốn credit). Giây tính trên clip gốc. */
export const storyboardFixesSchema = z.object({
  /** Dừng clip ngay sau chữ này (Flow hết giờ, chữ sau bị cụt). */
  endAfter: z.string().trim().max(40).nullable().default(null),
  /** Che một đoạn (vd 0–0,8 s Flow vẽ lại tờ storyboard) bằng hình lấy từ giây takeFrom, phóng zoom. */
  cover: z.object({ from: z.number().min(0), to: z.number().min(0), takeFrom: z.number().min(0), zoom: z.number().min(1).max(2).default(1.2) }).nullable().default(null),
  /** Phóng phần trên khung (giữ tỉ lệ keep 0.5–0.99) để đẩy ô chữ lạ ở đáy ra ngoài. */
  crops: z.array(z.object({ from: z.number().min(0), to: z.number().min(0), keep: z.number().min(0.5).max(0.99) })).max(6).default([]),
});
export type StoryboardFixes = z.infer<typeof storyboardFixesSchema>;

export const STORYBOARD_SHEET_STATUSES = ['none', 'drawing', 'done', 'error'] as const;
export type StoryboardSheetStatus = (typeof STORYBOARD_SHEET_STATUSES)[number];
export const STORYBOARD_GEN_STATUSES = ['none', 'queued', 'running', 'done', 'failed'] as const;
export type StoryboardGenStatus = (typeof STORYBOARD_GEN_STATUSES)[number];

export interface StoryboardIssue {
  /** missing_words | slow_pace | gap | cut_drift | visual (bot ghi) */
  kind: string;
  text: string;
  from?: number;
  to?: number;
  /** Gợi ý sửa một chạm. */
  fix?: Partial<StoryboardFixes>;
}

export interface StoryboardCheck {
  cuts: number[];
  plannedCuts: number[];
  heard: string;
  expected: string;
  syllables: number;
  /** âm tiết/giây đo được */
  rate: number;
  startsAt: number;
  gaps: number[];
  /** Ảnh giữa mỗi cảnh (url xem qua API). */
  frames: string[];
  firstFrame: string | null;
  issues: StoryboardIssue[];
  checkedAt: string;
}

export interface StoryboardClipState {
  clipId: string;
  sheetStatus: StoryboardSheetStatus;
  sheetUrl: string | null;
  sheetPath: string | null;
  sheetError: string | null;
  approvedAt: string | null;
  genStatus: StoryboardGenStatus;
  flowJobId: string | null;
  videoUrl: string | null;
  videoPath: string | null;
  credits: number | null;
  genError: string | null;
  check: StoryboardCheck | null;
  /** Bot nhận xét sau khi xem khung (ok | fix | redo) */
  verdict: 'ok' | 'fix' | 'redo' | null;
  botNote: string;
  fixes: StoryboardFixes;
  updatedAt: string;
}

/** Mốc giây từng cảnh + đồng hồ âm tiết của một clip. */
export interface StoryboardClipTiming {
  clipId: string;
  syllables: number;
  cap: number;
  over: boolean;
  shots: Array<{ start: number; end: number; syllables: number }>;
}

export interface StoryboardJob {
  id: string;
  title: string;
  brief: StoryboardBrief;
  step: StoryboardStep;
  doc: StoryboardDoc | null;
  timings: StoryboardClipTiming[];
  clips: StoryboardClipState[];
  /** Việc mẫu (bot học theo), không giao bot. */
  isTemplate: boolean;
  scriptApprovedAt: string | null;
  storyboardApprovedAt: string | null;
  /** Phim đã dựng (chưa phụ đề) và bản có phụ đề. */
  finalUrl: string | null;
  finalPath: string | null;
  captionedUrl: string | null;
  captionedPath: string | null;
  captionsText: string;
  /** Việc GenBot (agent_tasks) để mở ô chat với bot. */
  taskId: string | null;
  thread: string | null;
  botName: string | null;
  estimatedCredits: number;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoryboardJobSummary {
  id: string; title: string; step: StoryboardStep; isTemplate: boolean; clips: number; thumbUrl: string | null; updatedAt: string;
}

export interface StoryboardStatus {
  bot: { botId: string | null; genbotBotId: string | null; botName: string | null; actsAsOwner: boolean | null };
  flowReady: boolean;
  credits: number | null;
  codexReady: boolean;
  /** ~/.venvs/media có whisper (kiểm clip, dựng). */
  pythonReady: boolean;
}

export const storyboardFollowUpSchema = z.object({ message: z.string().trim().min(1).max(4000) });
export const storyboardRedrawSchema = z.object({ note: z.string().trim().max(600).optional() });
export const storyboardCaptionsSchema = z.object({
  text: z.string().trim().min(1).max(5000),
  style: z.enum(['bold', 'highlight', 'reveal', 'clean', 'boxed']).default('bold'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

/* ---------- Đồng hồ âm tiết + mốc giây (dùng chung server, web) ---------- */

/** Số âm tiết tiếng Việt = số cụm chữ (mỗi tiếng một từ viết rời) + số. */
export function countSyllables(text: string): number {
  return (text.match(/[\p{L}\p{M}]+|\d+/gu) ?? []).length;
}

/** Trần âm tiết của một clip: 15 s → 57 (C2 tập 01 nói đủ 57), 7 s → 26. */
export function syllableCap(duration: number): number {
  return Math.floor(duration * STORYBOARD_SYLLABLES_PER_SEC);
}

/** Chia giây của clip cho từng cảnh theo tỉ lệ âm tiết (lời phủ kín clip, không chỗ trống). */
export function timeClip(clip: Pick<StoryboardClip, 'id' | 'duration' | 'shots'>): StoryboardClipTiming {
  const counts = clip.shots.map((s) => Math.max(1, countSyllables(s.say)));
  const total = counts.reduce((a, b) => a + b, 0);
  let t = 0;
  const shots = counts.map((n, i) => {
    const end = i === counts.length - 1 ? clip.duration : Math.round((t + (clip.duration * n) / total) * 10) / 10;
    const r = { start: t, end, syllables: n };
    t = end;
    return r;
  });
  const cap = syllableCap(clip.duration);
  return { clipId: clip.id, syllables: total, cap, over: total > cap, shots };
}

/** Credit Omni 1.2 Flash 720p: 3/giây tới 10 s, sau đó 6/giây (15 s = 60, 7 s = 21). */
export function omniCredits(duration: number): number {
  return duration <= 10 ? duration * 3 : 30 + (duration - 10) * 6;
}
