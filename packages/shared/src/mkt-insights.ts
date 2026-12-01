import { z } from 'zod';

export const mktInsightsStatusSchema = z.object({
  running: z.boolean(),
  lastRunAt: z.string().nullable(),
  lastOkAt: z.string().nullable(),
  lastError: z.string().nullable(),
  pages: z.array(z.object({ channelId: z.string(), name: z.string(), connected: z.boolean() })),
  measured: z.number(),
  thumbs: z.number(),
});
export type MktInsightsStatus = z.infer<typeof mktInsightsStatusSchema>;

export const mktInsightsSnapshotSchema = z.object({
  capturedAt: z.string(),
  ageHours: z.number().nullable(),
  milestone: z.string().nullable(),
  views: z.number().nullable(),
  reach: z.number().nullable(),
  reactions: z.number().nullable(),
  comments: z.number().nullable(),
  shares: z.number().nullable(),
});
export type MktInsightsSnapshot = z.infer<typeof mktInsightsSnapshotSchema>;

export const mktInsightsHistorySchema = z.object({ postId: z.string(), snapshots: z.array(mktInsightsSnapshotSchema) });
export type MktInsightsHistory = z.infer<typeof mktInsightsHistorySchema>;

/** Kết quả một lần chạy đồng bộ. */
export const mktInsightsRunSummarySchema = z.object({
  pagesMapped: z.number(), postsMatched: z.number(), thumbsDownloaded: z.number(),
  postsMeasured: z.number(), errors: z.number(), unreachable: z.array(z.string()),
  stoppedReason: z.string().nullable(),
});
export type MktInsightsRunSummary = z.infer<typeof mktInsightsRunSummarySchema>;
