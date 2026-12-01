// Kiểu dùng chung cho tính năng care (server + web).
import { z } from 'zod';

export const CareStatusSchema = z.enum(['reply', 'waiting', 'done']);
export type CareStatus = z.infer<typeof CareStatusSchema>;
export const CareAiModeSchema = z.enum(['observe', 'draft']);
export type CareAiMode = z.infer<typeof CareAiModeSchema>;
export const CareSenderSchema = z.enum(['customer', 'self', 'operator', 'agent']);
export type CareSender = z.infer<typeof CareSenderSchema>;

export const CareDraftSchema = z.object({
  id: z.number().int(),
  conversationId: z.number().int(),
  text: z.string(),
  revision: z.number().int(),
  source: z.enum(['bot', 'manual-request']),
  createdAt: z.string(),
});
export type CareDraft = z.infer<typeof CareDraftSchema>;

export const CareAssignSourceSchema = z.enum(['conversation', 'nick-dm', 'nick-group', 'default']);
export type CareAssignSource = z.infer<typeof CareAssignSourceSchema>;
export const CareEffectiveSchema = z.object({
  botId: z.string().nullable(), // null = bot CSKH mặc định (chưa có bot hợp lệ thì botName cũng null)
  botName: z.string().nullable(),
  botSource: CareAssignSourceSchema,
  mode: CareAiModeSchema,
  modeSource: CareAssignSourceSchema,
});
export type CareEffective = z.infer<typeof CareEffectiveSchema>;

export const CareThreadSchema = z.object({
  id: z.number().int(), // id hội thoại (care_conversations.id)
  accountId: z.string(),
  kind: z.enum(['dm', 'group']),
  name: z.string(),
  avatar: z.string().nullable(),
  phone: z.string().nullable(),
  preview: z.string(),
  lastMessageAt: z.string().nullable(),
  unread: z.number().int(),
  status: CareStatusSchema,
  aiMode: CareAiModeSchema, // chế độ đang áp (đã tính ghi đè + thiết lập nick)
  botId: z.string().nullable(), // bot ghép riêng cho hội thoại (null = theo nick)
  aiModeOverride: CareAiModeSchema.nullable(), // chế độ ghép riêng (null = theo nick)
  effective: CareEffectiveSchema,
  needsHuman: z.boolean(),
  optedOut: z.boolean(),
  hasDraft: z.boolean(),
  note: z.string(),
});
export type CareThread = z.infer<typeof CareThreadSchema>;

export const CareMessageSchema = z.object({
  id: z.number().int(),
  sender: CareSenderSchema,
  kind: z.string(),
  text: z.string(),
  sentAt: z.string(),
});
export type CareMessage = z.infer<typeof CareMessageSchema>;

export const CareThreadDetailSchema = z.object({
  thread: CareThreadSchema,
  messages: z.array(CareMessageSchema),
  draft: CareDraftSchema.nullable(),
});
export type CareThreadDetail = z.infer<typeof CareThreadDetailSchema>;

export const CareSendBodySchema = z.object({ text: z.string().trim().min(1).max(2000), requestId: z.string().min(8).max(80) });
export type CareSendBody = z.infer<typeof CareSendBodySchema>;

export const CareThreadPatchSchema = z.object({
  aiMode: CareAiModeSchema.nullable().optional(),
  botId: z.string().min(1).max(100).nullable().optional(),
  status: CareStatusSchema.optional(),
  note: z.string().max(2000).optional(),
  needsHuman: z.boolean().optional(),
  optedOut: z.boolean().optional(),
});
export type CareThreadPatch = z.infer<typeof CareThreadPatchSchema>;

export const CareDraftApproveBodySchema = z.object({
  text: z.string().trim().min(1).max(2000).optional(),
  requestId: z.string().min(8).max(80),
  expectedRevision: z.number().int().optional(),
});
export type CareDraftApproveBody = z.infer<typeof CareDraftApproveBodySchema>;

export const CareActionSchema = z.enum(['draft', 'skip', 'handoff', 'error', 'other']);
export type CareAction = z.infer<typeof CareActionSchema>;
export const CareActivitySchema = z.object({
  id: z.number().int(),
  conversationId: z.number().int().nullable(),
  kind: z.string(),
  reason: z.string(),
  at: z.string(),
  action: CareActionSchema,
  account: z.string().nullable(), // tên nick Zalo
  thread: z.string().nullable(), // tên khách/nhóm
  botName: z.string().nullable(),
  botSource: z.string().nullable(), // hội thoại / nick (chat cá nhân) / nick (chat nhóm) / mặc định
});
export type CareActivity = z.infer<typeof CareActivitySchema>;

export const CareOverviewSchema = z.object({
  botMissing: z.boolean(),
  botMessage: z.string().nullable(),
  needReply: z.number().int(),
});
export type CareOverview = z.infer<typeof CareOverviewSchema>;

export const CareAssignmentSchema = z.object({
  dm: z.object({ botId: z.string().nullable(), mode: CareAiModeSchema }),
  group: z.object({ botId: z.string().nullable(), mode: CareAiModeSchema, dailyCap: z.number().int().min(1).max(500) }),
});
export type CareAssignment = z.infer<typeof CareAssignmentSchema>;

/** Quy tắc bot CSKH chỉnh được (bảng settings, khoá care.rules.*). Quy tắc chống khoá nick Zalo là cố định, không nằm ở đây. */
export const CareRulesSchema = z.object({
  quietEnabled: z.boolean(), // bật giờ nghỉ: trong giờ nghỉ bot không soạn nháp
  quietStartHour: z.number().int().min(0).max(23),
  quietEndHour: z.number().int().min(0).max(23),
  humanPauseMinutes: z.number().int().min(0).max(1440), // nhường người thật sau khi họ trả lời
  maxRepliesPerConversationDay: z.number().int().min(1).max(500),
  turnDebounceSeconds: z.number().min(0).max(120), // gom tin khách trước khi gọi bot
  handoffKeywords: z.array(z.string().trim().min(1).max(60)).max(50), // tin khách chứa từ khoá: không soạn nháp, đánh dấu Cần bạn
});
export type CareRules = z.infer<typeof CareRulesSchema>;
export const DEFAULT_CARE_RULES: CareRules = {
  quietEnabled: false,
  quietStartHour: 22,
  quietEndHour: 7,
  humanPauseMinutes: 30,
  maxRepliesPerConversationDay: 30,
  turnDebounceSeconds: 3,
  handoffKeywords: ['gặp nhân viên', 'gặp người thật', 'khiếu nại'],
};
