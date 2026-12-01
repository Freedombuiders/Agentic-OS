import { z } from 'zod';

export const MKT_COMMENT_MODES = ['review', 'auto'] as const;
export const mktCommentModeSchema = z.enum(MKT_COMMENT_MODES);
export type MktCommentMode = z.infer<typeof mktCommentModeSchema>;

export const mktCommentTemplateSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(80),
  keywords: z.array(z.string().trim().min(1).max(80)).max(50),
  matchMode: z.enum(['contains', 'exact']).default('contains'),
  /** Các câu trả lời, xoay vòng theo số lần dùng. {ten} = tên người bình luận. */
  variants: z.array(z.string().trim().min(1).max(1000)).max(10),
  enabled: z.boolean().default(true),
  uses: z.number().int().min(0).default(0),
});
export type MktCommentTemplate = z.infer<typeof mktCommentTemplateSchema>;

/** Phần quy tắc mà hàm thuần runPipeline dùng; màn "Thử quy tắc" và bộ chạy thật dùng chung. */
export const mktCommentRulesSchema = z.object({
  spamKeywords: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
  /** Bình luận có liên kết coi như spam. */
  linksAreSpam: z.boolean().default(true),
  complaintKeywords: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
  templates: z.array(mktCommentTemplateSchema).max(50).default([]),
  /** Bot chỉ trả lời khi bình luận từ ngần này chữ... */
  minWords: z.number().int().min(1).max(200).default(6),
  /** ...hoặc có dấu hỏi. */
  questionMark: z.boolean().default(true),
  /** null = không dùng bot, chỉ mẫu. Giá trị là bots.id. */
  botId: z.string().nullable().default(null),
  maxPerHour: z.number().int().min(1).max(200).default(10),
  maxPerUserPerPost: z.number().int().min(1).max(10).default(1),
});
export type MktCommentRules = z.infer<typeof mktCommentRulesSchema>;

export interface MktCommentSettings extends MktCommentRules {
  channelId: string;
  channelName: string;
  enabled: boolean;
  mode: MktCommentMode;
  enabledSince: string | null;
  hasInbox: boolean;
}

export const mktPatchCommentSettingsSchema = mktCommentRulesSchema.partial().extend({
  enabled: z.boolean().optional(),
  mode: mktCommentModeSchema.optional(),
  /** Bắt buộc true khi chuyển sang 'auto' (đã qua hộp xác nhận). */
  confirmAuto: z.boolean().optional(),
});
export type MktPatchCommentSettings = z.infer<typeof mktPatchCommentSettingsSchema>;

export const MKT_COMMENT_STATUSES = ['new', 'draft', 'needs_review', 'skipped', 'sending', 'sent', 'failed', 'discarded'] as const;
export type MktCommentStatus = (typeof MKT_COMMENT_STATUSES)[number];
export type MktCommentStep = 'spam' | 'complaint' | 'template' | 'agent' | 'skip';

export interface MktComment {
  id: string;
  channelId: string;
  channelName: string;
  postId: string;
  authorName: string;
  text: string;
  createdAt: string;
  status: MktCommentStatus;
  step: MktCommentStep | null;
  reason: string | null;
  ruleLabel: string | null;
  replyText: string | null;
  error: string | null;
  decidedAt: string | null;
  sentAt: string | null;
}

export const mktCommentApproveSchema = z.object({ text: z.string().trim().min(1, 'Nhập nội dung trả lời').max(1000).optional() });
export const mktCommentTestSchema = z.object({
  channelId: z.string().min(1),
  text: z.string().max(2000),
  authorName: z.string().max(120).default(''),
  /** Quy tắc đang sửa chưa lưu; bỏ trống thì dùng quy tắc đã lưu. */
  rules: mktCommentRulesSchema.optional(),
});
export interface MktCommentTestResult {
  step: MktCommentStep;
  words: number;
  head: string;
  body: string;
}

/** JSON bot phải trả; kiểm bằng zod ở server. */
export const mktBotReplySchema = z.object({
  reply: z.string().trim().max(1000).default(''),
  skip: z.boolean().default(false),
});
export type MktBotReply = z.infer<typeof mktBotReplySchema>;
