import { z } from 'zod';

const n = z.number().nullable();

export const channelKpiSchema = z.object({
  key: z.enum(['followers', 'reach', 'er', 'interactions', 'shareRate', 'commentsPerPost']),
  label: z.string(),
  value: n,
  unit: z.enum(['count', 'pct', 'permille']),
  delta: n,
  deltaUnit: z.enum(['pct', 'pt', 'count']),
  extra: n,
  spark: z.array(z.number()),
});
export type ChannelKpi = z.infer<typeof channelKpiSchema>;

export const pillarVerdictSchema = z.enum(['thang', 'hua-hen', 'tot', 'giu', 'sua', 'cat']);
export type PillarVerdict = z.infer<typeof pillarVerdictSchema>;

export const channelPillarSchema = z.object({
  pillar: z.number(), label: z.string(), posts: z.number(), postShare: z.number(), interactionShare: z.number(),
  index: n, erMedian: n, commentsPerPost: n, sharesPerPost: n, verdict: pillarVerdictSchema,
});
export const channelFormatSchema = z.object({
  format: z.enum(['reel', 'video', 'photo', 'text', 'link', 'album']), posts: z.number(), erMedian: n, lowSample: z.boolean(),
});
export const channelHeatSchema = z.object({ weekday: z.number(), slot: z.number(), erMedian: n, posts: z.number() });
export const channelBucketSchema = z.object({ hookType: z.string(), label: z.string(), posts: z.number(), erMedian: n, viewsMedian: n });
export const channelPostCardSchema = z.object({
  postId: z.string(), title: z.string(), thumbnailUrl: z.string().nullable(), publishedAt: z.string().nullable(),
  er: n, views: n, reach: n, reactions: n, comments: n, shares: n, grade: z.enum(['A', 'B', 'C']).nullable(),
});

export const analystResultSchema = z.object({
  summary: z.array(z.string().min(1)).min(1).max(6),
  actions: z.array(z.string().min(1)).min(1).max(5),
});
export type AnalystResult = z.infer<typeof analystResultSchema>;
export const channelInsightSchema = z.object({ channelId: z.string(), days: z.number(), createdAt: z.string() }).merge(analystResultSchema);
export type ChannelInsight = z.infer<typeof channelInsightSchema>;
export const channelAnalystRunSchema = z.object({ channelId: z.string().min(1), days: z.union([z.literal(7), z.literal(28), z.literal(90)]).default(28) });

export const channelDashboardSchema = z.object({
  page: z.object({ id: z.string(), channelId: z.string(), name: z.string(), avatarUrl: z.string().nullable(), followers: n }),
  days: z.number(),
  posts: z.number(),
  kpis: z.array(channelKpiSchema),
  /** Ý nghĩa của reachDaily: 'reach' (tiếp cận) hoặc 'views' (lượt xem, YouTube). */
  dailyMetric: z.enum(['reach', 'views']).optional(),
  reachDaily: z.array(z.object({ day: z.string(), reach: n })),
  followsDaily: z.array(z.object({ day: z.string(), newFollows: n, followers: n })),
  /** Kỳ trước, căn theo chỉ số ngày với cửa sổ hiện tại. */
  reachDailyPrev: z.array(z.object({ day: z.string(), reach: n })),
  followsDailyPrev: z.array(z.object({ day: z.string(), newFollows: n, followers: n })),
  /** Bài nổi nhất mỗi ngày (kỳ này và kỳ trước) để hiện trong tooltip biểu đồ. */
  dayPosts: z.array(z.object({ day: z.string(), postId: z.string(), title: z.string(), thumbnailUrl: z.string().nullable(), value: z.number() })),
  /** 8 bài mới nhất, giá trị lúc 2 ngày tuổi. */
  recent: z.array(z.object({
    postId: z.string(), title: z.string(), thumbnailUrl: z.string().nullable(), permalink: z.string().nullable(), publishedAt: z.string(),
    ageHours: z.number(), value48h: n, current: n, isNewest: z.boolean(),
  })),
  funnel: z.array(z.object({ key: z.enum(['views', 'reach', 'engaged', 'actions']), label: z.string(), value: n })),
  mix: z.array(z.object({ key: z.enum(['reaction', 'comment', 'share', 'click']), value: n })),
  pillars: z.array(channelPillarSchema),
  winner: channelPillarSchema.nullable(),
  formats: z.array(channelFormatSchema),
  heat: z.array(channelHeatSchema),
  hooks: z.array(channelBucketSchema),
  formulas: z.array(channelBucketSchema),
  top: z.array(channelPostCardSchema),
  bottom: z.array(channelPostCardSchema),
  upcoming: z.array(z.object({ postId: z.string(), title: z.string(), scheduledAt: z.string().nullable(), format: z.string(), verdict: z.string() })),
  insight: channelInsightSchema.nullable(),
  lastSnapshotAt: z.string().nullable(),
  coverage: z.object({ measuredPosts: z.number(), totalPosts: z.number(), note: z.string() }),
});
export type ChannelDashboard = z.infer<typeof channelDashboardSchema>;

export const channelPostRowSchema = z.object({
  postId: z.string(), title: z.string(), format: z.string(), pillar: z.number().nullable(), hookType: z.string().nullable(), formula: z.string().nullable(),
  publishedAt: z.string().nullable(), views: n, reach: n, er: n, index: n, reactions: n, comments: n, shares: n, clicks: n,
  avgWatchS: n, views3s: n, grade: z.enum(['A', 'B', 'C']).nullable(),
});
export type ChannelPostRow = z.infer<typeof channelPostRowSchema>;
export const channelPostsSchema = z.object({ rows: z.array(channelPostRowSchema), kpis: z.array(channelKpiSchema) });
export type ChannelPosts = z.infer<typeof channelPostsSchema>;

const pt = z.object({ milestone: z.string(), views: n, reach: n });
export const channelCurveSchema = z.object({
  curve: z.array(pt), medianCurve: z.array(pt),
  stats: z.object({ views3s: n, avgWatchS: n, lengthS: n, follows: n, clicks: n, comments: n, shares: n }),
});
export type ChannelCurve = z.infer<typeof channelCurveSchema>;
