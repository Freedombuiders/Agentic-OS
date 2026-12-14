import { z } from 'zod';

export const VIDEO_TEMPLATE_CATEGORIES = [
  'ugc-fashion',
  'ugc-product',
  'pov-dialogue',
  'split-explainer',
  'lifestyle-review',
  'other',
] as const;
export type VideoTemplateCategory = (typeof VIDEO_TEMPLATE_CATEGORIES)[number];

export const VIDEO_TEMPLATE_STATUSES = ['pending', 'analyzing', 'ready', 'failed'] as const;
export type VideoTemplateStatus = (typeof VIDEO_TEMPLATE_STATUSES)[number];

export const videoTemplateNarrativeStepSchema = z.object({
  time: z.string().default(''),
  shots: z.string().default(''),
  job: z.string().default(''),
  whatItSays: z.string().default(''),
});
export type VideoTemplateNarrativeStep = z.infer<typeof videoTemplateNarrativeStepSchema>;

export const videoTemplateShotSchema = z.object({
  index: z.number().int().min(1),
  time: z.string().default(''),
  durationSec: z.number().nonnegative().default(0),
  job: z.string().default(''),
  picture: z.string().default(''),
  camera: z.string().default(''),
  lighting: z.string().default(''),
  overlays: z.string().default(''),
  madeWith: z.string().default(''),
  material: z.string().default(''),
  audio: z.string().default(''),
  remakePrompt: z.string().default(''),
  frameFile: z.string().optional(),
});
export type VideoTemplateShot = z.infer<typeof videoTemplateShotSchema>;

export const videoTemplateRemakeRecipeSchema = z.object({
  blocks: z.number().int().min(1).max(30).default(3),
  blockSeconds: z.number().min(2).max(60).default(8),
  voiceLock: z.string().default(''),
  requiredMaterials: z.array(z.string()).default([]),
  pitfalls: z.array(z.string()).default([]),
  keyframePrompts: z.array(z.string()).default([]),
  videoPrompts: z.array(z.string()).default([]),
});
export type VideoTemplateRemakeRecipe = z.infer<typeof videoTemplateRemakeRecipeSchema>;

export const videoTemplateSampleSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  character: z.string().optional(),
  product: z.string().optional(),
  lang: z.string().optional(),
  finalVideoPath: z.string().optional(),
  nosubVideoPath: z.string().optional(),
  qcImagePath: z.string().optional(),
  createdAt: z.string().optional(),
  note: z.string().optional(),
});
export type VideoTemplateSample = z.infer<typeof videoTemplateSampleSchema>;

export const videoTemplateCreateSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,79}$/).optional(),
  title: z.string().trim().min(1, 'Nhập tên template').max(140),
  category: z.enum(VIDEO_TEMPLATE_CATEGORIES).default('ugc-product'),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  sourceUrl: z.string().trim().max(500).optional(),
  sourcePlatform: z.string().trim().max(40).default('tiktok'),
  localSourcePath: z.string().trim().max(600).optional(),
  contactSheetSourcePath: z.string().trim().max(600).optional(),
  durationSec: z.number().nonnegative().optional(),
  aspectRatio: z.string().trim().max(20).default('9:16'),
  language: z.string().trim().max(20).default('en'),
  analyzer: z.string().trim().max(60).default('rea-video'),
  analysisStatus: z.enum(VIDEO_TEMPLATE_STATUSES).optional(),
  formulaSummary: z.string().max(4000).default(''),
  visualDescription: z.string().max(12000).default(''),
  audioDescription: z.string().max(12000).default(''),
  narrative: z.array(videoTemplateNarrativeStepSchema).default([]),
  shots: z.array(videoTemplateShotSchema).default([]),
  remakeRecipe: videoTemplateRemakeRecipeSchema.optional(),
  videoMd: z.string().max(80000).default(''),
  reportMd: z.string().max(80000).default(''),
  samples: z.array(videoTemplateSampleSchema).default([]),
  autoAnalyze: z.boolean().default(false),
});
export type VideoTemplateCreateInput = z.infer<typeof videoTemplateCreateSchema>;

export const videoTemplateUpdateSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  category: z.enum(VIDEO_TEMPLATE_CATEGORIES).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  sourceUrl: z.string().trim().max(500).nullable().optional(),
  sourcePlatform: z.string().trim().max(40).optional(),
  durationSec: z.number().nonnegative().nullable().optional(),
  aspectRatio: z.string().trim().max(20).optional(),
  language: z.string().trim().max(20).optional(),
  analysisStatus: z.enum(VIDEO_TEMPLATE_STATUSES).optional(),
  analyzer: z.string().trim().max(60).optional(),
  formulaSummary: z.string().max(4000).optional(),
  visualDescription: z.string().max(12000).optional(),
  audioDescription: z.string().max(12000).optional(),
  narrative: z.array(videoTemplateNarrativeStepSchema).optional(),
  shots: z.array(videoTemplateShotSchema).optional(),
  remakeRecipe: videoTemplateRemakeRecipeSchema.optional(),
  videoMd: z.string().max(80000).optional(),
  reportMd: z.string().max(80000).optional(),
  samples: z.array(videoTemplateSampleSchema).optional(),
  error: z.string().max(1000).nullable().optional(),
});
export type VideoTemplateUpdateInput = z.infer<typeof videoTemplateUpdateSchema>;

export interface VideoTemplate {
  id: string;
  slug: string;
  title: string;
  category: VideoTemplateCategory;
  tags: string[];
  sourceUrl: string | null;
  sourcePlatform: string;
  sourceVideoPath: string | null;
  contactSheetPath: string | null;
  durationSec: number | null;
  aspectRatio: string;
  language: string;
  analysisStatus: VideoTemplateStatus;
  analyzer: string;
  formulaSummary: string;
  visualDescription: string;
  audioDescription: string;
  narrative: VideoTemplateNarrativeStep[];
  shots: VideoTemplateShot[];
  remakeRecipe: VideoTemplateRemakeRecipe;
  videoMd: string;
  reportMd: string;
  samples: VideoTemplateSample[];
  templateDir: string;
  hasSourceVideo: boolean;
  hasContactSheet: boolean;
  sourceVideoUrl: string | null;
  contactSheetUrl: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}
