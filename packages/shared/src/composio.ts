import { z } from 'zod';

export const COMPOSIO_TOOLKITS = ['facebook', 'instagram', 'youtube', 'tiktok', 'linkedin', 'google_analytics'] as const;

/** Chỉ các tool đọc số đo; mọi tool khác bị từ chối. */
export const COMPOSIO_TRY_SLUGS = [
  'FACEBOOK_GET_PAGE_POSTS', 'FACEBOOK_GET_POST_INSIGHTS', 'FACEBOOK_GET_PAGE_INSIGHTS', 'FACEBOOK_LIST_PAGE_REELS', 'FACEBOOK_LIST_MANAGED_PAGES',
  'INSTAGRAM_GET_IG_USER_MEDIA', 'INSTAGRAM_GET_IG_MEDIA_INSIGHTS', 'INSTAGRAM_GET_USER_INSIGHTS',
  'YOUTUBE_LIST_CHANNEL_VIDEOS', 'YOUTUBE_GET_VIDEO_DETAILS_BATCH', 'YOUTUBE_QUERY_ANALYTICS',
  'TIKTOK_LIST_VIDEOS', 'TIKTOK_QUERY_VIDEOS', 'TIKTOK_GET_USER_STATS',
  'GOOGLE_ANALYTICS_RUN_REPORT', 'GOOGLE_ANALYTICS_GET_METADATA',
] as const;

export const composioConnectionSchema = z.object({
  connected: z.boolean(),
  keyLast4: z.string().nullable(),
  lastCheckedAt: z.string().nullable(),
  lastError: z.string().nullable(),
});
export type ComposioConnection = z.infer<typeof composioConnectionSchema>;

export const composioSaveKeySchema = z.object({
  apiKey: z.string().trim().min(8, 'Dán API key Composio').max(500),
});
export type ComposioSaveKey = z.infer<typeof composioSaveKeySchema>;

export const composioAccountSchema = z.object({
  id: z.string(),
  toolkit: z.string(),
  status: z.string(),
  label: z.string().nullable(),
  createdAt: z.string().nullable(),
});
export type ComposioAccount = z.infer<typeof composioAccountSchema>;

export const composioTrySchema = z.object({
  slug: z.string().trim().min(1),
  connectedAccountId: z.string().trim().min(1),
  arguments: z.record(z.string(), z.unknown()).default({}),
});
export type ComposioTry = z.infer<typeof composioTrySchema>;

/** Nền tảng nối được bằng auth do Composio quản lý (TikTok thì không). LinkedIn: để bot đăng bài (MCP linkedin_post). */
export const COMPOSIO_CONNECT_TOOLKITS = ['facebook', 'instagram', 'youtube', 'linkedin', 'google_analytics'] as const;
export type ComposioConnectToolkit = (typeof COMPOSIO_CONNECT_TOOLKITS)[number];

export const composioConnectSchema = z.object({ toolkit: z.string().trim().min(1) });
export type ComposioConnectRequest = z.infer<typeof composioConnectSchema>;

export const composioConnectResultSchema = z.object({ redirectUrl: z.string(), connectedAccountId: z.string() });
export type ComposioConnectResult = z.infer<typeof composioConnectResultSchema>;

export const composioConnectStatusSchema = z.object({ id: z.string(), toolkit: z.string().nullable(), status: z.string() });
export type ComposioConnectStatus = z.infer<typeof composioConnectStatusSchema>;
