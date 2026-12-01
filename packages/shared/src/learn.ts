// Kiểu dùng chung cho Học từ bài đăng (module learn). Server và web import cùng hằng số và schema.
import { z } from 'zod';

export const LEARN_MILESTONES = ['1h', '6h', '24h', '3d', '7d', '28d'] as const;
export const learnMilestoneSchema = z.enum(LEARN_MILESTONES);
export const LEARN_MILESTONE_LABELS: Record<string, string> = { '1h': '1 giờ', '6h': '6 giờ', '24h': '24 giờ', '3d': '3 ngày', '7d': '7 ngày', '28d': '28 ngày' };

export const LEARN_STATES = ['gia-thuyet', 'dang-thu', 'da-kiem-chung', 'bi-bac-bo'] as const;
export const learnStateSchema = z.enum(LEARN_STATES);
export type LearnState = z.infer<typeof learnStateSchema>;
export const LEARN_AREAS = ['noi-dung', 'cham-khach', 'quang-cao'] as const;
export const learnAreaSchema = z.enum(LEARN_AREAS);
export type LearnArea = z.infer<typeof learnAreaSchema>;

export const learnConfigSchema = z.object({
  /** id thư mục Kho kiến thức; rỗng = module không làm gì */
  folder: z.string().trim().max(64).optional(),
  moc: learnMilestoneSchema.optional(),
  trialPosts: z.number().int().min(2).max(50).optional(),
});
export type LearnConfigInput = z.infer<typeof learnConfigSchema>;

export const learnNewLessonSchema = z.object({
  title: z.string().trim().min(3, 'Viết tiêu đề bài học').max(160),
  area: learnAreaSchema.default('noi-dung'),
  text: z.string().trim().max(4000).default(''),
  evidence: z.array(z.string().max(300)).max(20).optional(),
});
export type LearnNewLessonInput = z.input<typeof learnNewLessonSchema>;

export const learnScoreDraftSchema = z.object({
  text: z.string().max(20000).default(''),
  format: z.string().max(30).optional(),
  scheduledAt: z.number().nullable().optional(),
  hasVideo: z.boolean().optional(),
  videoLengthS: z.number().nullable().optional(),
  hook: z.boolean().optional(),
});
export type LearnScoreDraftInput = z.input<typeof learnScoreDraftSchema>;

export type LearnFolderState = 'ok' | 'no-folder' | 'folder-missing';

export interface LearnStatus {
  state: LearnFolderState;
  folder: string;
  folderName: string | null;
  moc: string;
  trialPosts: number;
  notes: number;
  lessons: number;
  lastSyncAt: number | null;
  running: boolean;
  folders: Array<{ id: string; name: string }>;
}

export interface LearnCell { n: number; posts: number; medianEr: number | null; lowSample: boolean; notTried: boolean; unmeasured: boolean }
export interface LearnGroup extends LearnCell { key: string; label: string }
export interface LearnAxis { key: string; label: string }
export interface LearnPostRow {
  path: string; title: string; formatLabel: string; pillar: string; hookLabel: string; length: string | null;
  publishedAt: string | null; reach: number | null; er: number | null; measured: string[];
}
export interface LearnStats {
  moc: string; days: number; platform: string;
  totals: { posts: number; measured: number };
  matrix: { rows: LearnAxis[]; cols: LearnAxis[]; cells: LearnCell[][] };
  byHook: LearnGroup[];
  byLength: LearnGroup[];
  posts: LearnPostRow[];
}
export interface LearnContentLab { status: LearnFolderState; moc: string; stats: LearnStats | null }

export interface LearnLesson {
  path: string; title: string; summary: string; state: LearnState; stateLabel: string; area: LearnArea | null; areaLabel: string;
  evidence: Array<{ link: string; path: string | null; title: string | null; live: boolean; er: number | null }>;
  liveEvidence: number; ruleText: string[]; ownerVerified: boolean; proposedBy: string | null; changedAt: string | null;
  trial: null | { posts: number; measured: number; threshold: number; medianEr: number | null; channelMedian: number | null; label: string; verdict: string };
}
export interface LearnProposal {
  id: number; kind: 'new' | 'transition'; path: string; title: string; from: LearnState | null; to: LearnState | null;
  reason: string; proposedBy: string; createdAt: number; draft: { title: string; area: LearnArea; text: string } | null;
}
export interface LearnWeekRow { year: number; week: number; path: string; from: string; to: string; medianEr: number | null; posts: number | null; newLessons: number | null; approved: boolean }
export interface LearnWeek { year: number; week: number; path: string; from: string; to: string; body: string; plan: Array<{ viec: string; ly_do: string }>; approved: boolean }

export interface LearnRuleCheck { rule: string; ok: boolean | null; text: string }
export interface LearnScoreResult {
  matched: number; checkable: number;
  lessons: Array<{ path: string; title: string; checks: LearnRuleCheck[]; result: 'khop' | 'chua-khop' | 'chua-ro' }>;
  unchecked: Array<{ path: string; title: string }>;
  hook: { moDau: string | null; label: string | null; source: 'cache' | 'bot' | 'none'; note: string | null };
  needsHook: boolean;
}
