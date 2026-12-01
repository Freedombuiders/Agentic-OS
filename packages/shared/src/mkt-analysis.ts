import { z } from 'zod';

export const mktAnalysisScopeSchema = z.enum(['upcoming', 'recent', 'all', 'post']);
export type MktAnalysisScope = z.infer<typeof mktAnalysisScopeSchema>;

export const mktAnalysisRunSchema = z.object({
  scope: mktAnalysisScopeSchema,
  postId: z.string().max(300).optional(),
  /** Số bài tối đa một lượt (mặc định không giới hạn với upcoming, 20 với recent/all khi gọi từ lịch nền). */
  limit: z.number().int().min(1).max(200).optional(),
});
export type MktAnalysisRun = z.infer<typeof mktAnalysisRunSchema>;

export const mktAnalysisStatusSchema = z.object({
  running: z.boolean(),
  lastRunAt: z.string().nullable(),
  lastError: z.string().nullable(),
  analyzed: z.number(),
  pending: z.number(),
  upcoming: z.object({ total: z.number(), dat: z.number(), canSua: z.number(), chuaKiem: z.number() }),
});
export type MktAnalysisStatus = z.infer<typeof mktAnalysisStatusSchema>;

export const mktAnalysisBucketSchema = z.object({ key: z.string(), label: z.string(), count: z.number() });
export type MktAnalysisBucket = z.infer<typeof mktAnalysisBucketSchema>;

export const mktAnalysisSummarySchema = z.object({
  total: z.number(),
  hookTypes: z.array(mktAnalysisBucketSchema),
  formulas: z.array(mktAnalysisBucketSchema),
  pillars: z.array(mktAnalysisBucketSchema),
});
export type MktAnalysisSummary = z.infer<typeof mktAnalysisSummarySchema>;
