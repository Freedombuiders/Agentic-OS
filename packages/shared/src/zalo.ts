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
