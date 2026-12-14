// Kiểu dùng chung cho tính năng zalo (server + web).
import { z } from 'zod';

export const ZaloConnectionSchema = z.enum(['connecting', 'connected', 'disconnected', 'need-login']);
export type ZaloConnection = z.infer<typeof ZaloConnectionSchema>;

export const ZaloAccountSchema = z.object({
  id: z.string(),
  label: z.string(),
  displayName: z.string().nullable(), // tên thật trên Zalo
  avatar: z.string().nullable(),
  phone: z.string().nullable(),
  unread: z.number().int(), // tổng tin chưa đọc của nick
  needReply: z.number().int(), // số hội thoại đang chờ trả lời
  connection: ZaloConnectionSchema,
  sendEnabled: z.boolean(),
  lockedReason: z.string().nullable(),
  warmupWeek: z.number().int(), // 0 = hết nuôi nick
  sentToday: z.number().int(),
  dailyCap: z.number().int(),
  quietNow: z.boolean(),
  lastError: z.string().nullable(),
  /** 'zalo' = nick Zalo cá nhân (zca-js); 'pancake' = một page Pancake (Facebook, Instagram, Zalo OA…). */
  channel: z.enum(['zalo', 'pancake']).default('zalo'),
  /** Kênh gốc của page Pancake (facebook, instagram, zalo_oa, zalo, tiktok…); null với nick Zalo. */
  platform: z.string().nullable().default(null),
});
export type ZaloAccount = z.infer<typeof ZaloAccountSchema>;

export const ZaloLoginPhaseSchema = z.enum(['starting', 'waiting', 'scanned', 'ok', 'expired', 'declined', 'error', 'cancelled']);
export type ZaloLoginPhase = z.infer<typeof ZaloLoginPhaseSchema>;

export const ZaloLoginSessionSchema = z.object({
  id: z.string(),
  phase: ZaloLoginPhaseSchema,
  /** Ảnh QR base64 (không có tiền tố data:). */
  qrImage: z.string().nullable(),
  displayName: z.string().nullable(),
  accountId: z.string().nullable(),
  error: z.string().nullable(),
});
export type ZaloLoginSession = z.infer<typeof ZaloLoginSessionSchema>;

export const ZaloSendCodeSchema = z.enum(['NOT_CONNECTED', 'SEND_OFF', 'LOCKED', 'LIMIT', 'RATE', 'QUIET', 'OPTOUT', 'REJECTED', 'ERROR']);
export type ZaloSendCode = z.infer<typeof ZaloSendCodeSchema>;

export const ZaloSettingsPatchSchema = z.object({ sendEnabled: z.boolean().optional(), label: z.string().trim().min(1).max(60).optional() });
export type ZaloSettingsPatch = z.infer<typeof ZaloSettingsPatchSchema>;

// ---------- Pancake ----------

export const PancakePageSchema = z.object({
  accountId: z.string(),
  pageId: z.string(),
  platform: z.string(),
  label: z.string(),
  /** URL dán vào Pancake › Cài đặt › Công cụ › Webhook. null khi chưa có địa chỉ công khai. */
  webhookUrl: z.string().nullable(),
  /** Đường dẫn webhook (để tự ghép khi chưa đặt địa chỉ công khai). */
  webhookPath: z.string(),
  backfillState: z.enum(['pending', 'running', 'done', 'error']),
  lastWebhookAt: z.string().nullable(),
  lastSweepAt: z.string().nullable(),
  connectStatus: z.string().nullable(),
  lastError: z.string().nullable(),
  /** 'page' = token page (Public API, gửi + gắn thẻ đầy đủ); 'user' = token tài khoản (đọc mọi page có quyền). */
  authMode: z.enum(['page', 'user']),
  pageName: z.string().nullable(),
  roleInPage: z.string().nullable(),
  /** Lần cuối đọc thẻ / mẫu trả lời nhanh / nhân viên. */
  metaSyncedAt: z.string().nullable(),
  metaError: z.string().nullable(),
  tagCount: z.number().int(),
  quickReplyCount: z.number().int(),
  /** Chỉ đọc (tắt gửi): không gửi tin, không gắn thẻ, không đánh dấu đã đọc trên Pancake. */
  readOnly: z.boolean(),
});
export type PancakePage = z.infer<typeof PancakePageSchema>;

/** Một page mà token tài khoản Pancake thấy được. */
export const PancakeUserPageSchema = z.object({
  id: z.string(),
  name: z.string(),
  platform: z.string(),
  role: z.string().nullable(),
  activated: z.boolean(),
  added: z.boolean(),
});
export type PancakeUserPage = z.infer<typeof PancakeUserPageSchema>;

export const PancakeUserConnectSchema = z.object({
  /** Bỏ trống = dùng PANCAKE_USER_ACCESS_TOKEN trong .env của máy chủ. */
  token: z.string().trim().max(2000).optional(),
  pageIds: z.array(z.string().trim().min(3).max(120)).min(1).max(100),
  /** Chỉ đọc: kéo dữ liệu về, không gửi tin, không gắn thẻ, không đánh dấu đã đọc trên Pancake. */
  readOnly: z.boolean().optional(),
});
export type PancakeUserConnect = z.infer<typeof PancakeUserConnectSchema>;

export const PancakePageCreateSchema = z.object({
  pageId: z.string().trim().min(3).max(120).regex(/^[A-Za-z0-9_:.-]+$/, 'Mã page không hợp lệ.'),
  token: z.string().trim().min(10).max(500),
  label: z.string().trim().max(60).optional(),
});
export type PancakePageCreate = z.infer<typeof PancakePageCreateSchema>;

/** Token tài khoản Pancake: lưu trong AIOS (mã hoá) hoặc đọc từ .env. Không bao giờ trả token. */
export const PancakeUserTokenStatusSchema = z.object({ source: z.enum(['saved', 'env']).nullable(), last4: z.string().nullable() });
export type PancakeUserTokenStatus = z.infer<typeof PancakeUserTokenStatusSchema>;
export const PancakeUserTokenSaveSchema = z.object({ token: z.string().trim().min(20).max(2000) });
