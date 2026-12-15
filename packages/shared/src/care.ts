// Kiểu dùng chung cho tính năng care (server + web).
import { z } from 'zod';

export const CareStatusSchema = z.enum(['reply', 'waiting', 'done']);
export type CareStatus = z.infer<typeof CareStatusSchema>;
// Bot của nick/hội thoại: 'on' = bot tự trả lời, 'draft' = bot tự soạn nháp chờ người duyệt (không gửi),
// 'off' = tắt (chỉ nhận tin, không trả lời).
export const CareAiModeSchema = z.enum(['off', 'draft', 'on']);
export type CareAiMode = z.infer<typeof CareAiModeSchema>;
export const CareSenderSchema = z.enum(['customer', 'self', 'operator', 'agent']);
export type CareSender = z.infer<typeof CareSenderSchema>;

/** Ảnh sản phẩm bot gửi kèm (ảnh bìa trong mục Sản phẩm). url dùng để xem trong app. */
export const CareBotImageSchema = z.object({ slug: z.string(), name: z.string(), url: z.string() });
export type CareBotImage = z.infer<typeof CareBotImageSchema>;

export const CareDraftSchema = z.object({
  id: z.number().int(),
  conversationId: z.number().int(),
  text: z.string(),
  revision: z.number().int(),
  source: z.enum(['bot', 'manual-request']),
  createdAt: z.string(),
  images: z.array(CareBotImageSchema), // ảnh sản phẩm bot muốn gửi kèm; duyệt thì gửi chữ rồi tới ảnh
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

/** Thẻ hội thoại (Pancake đồng bộ về hoặc tạo trong AIOS). */
export const CareTagSchema = z.object({
  id: z.number().int(),
  accountId: z.string(),
  name: z.string(),
  color: z.string().nullable(),
  description: z.string(),
  source: z.enum(['pancake', 'local']),
  archived: z.boolean(),
});
export type CareTag = z.infer<typeof CareTagSchema>;
export const CareThreadTagSchema = z.object({ id: z.number().int(), name: z.string(), color: z.string().nullable() });
export type CareThreadTag = z.infer<typeof CareThreadTagSchema>;
export const CareThreadTagsBodySchema = z.object({ tagIds: z.array(z.number().int()).max(50) });
export const CareTagCreateSchema = z.object({ accountId: z.string().min(1), name: z.string().trim().min(1).max(60), color: z.string().trim().max(30).nullable().optional() });

/** Mẫu trả lời nhanh. parts: các khối tin (Pancake cho một mẫu nhiều khối, mỗi khối có thể kèm ảnh/tệp). */
export const CareQuickReplySchema = z.object({
  id: z.number().int(),
  accountId: z.string().nullable(), // null = dùng cho mọi nick
  source: z.enum(['pancake', 'local']),
  shortcut: z.string(),
  topic: z.string(),
  topicColor: z.string().nullable(),
  text: z.string(),
  parts: z.array(z.object({
    text: z.string(),
    images: z.array(z.object({ url: z.string(), name: z.string().nullable() })),
    files: z.array(z.object({ url: z.string(), name: z.string().nullable() })),
  })),
});
export type CareQuickReply = z.infer<typeof CareQuickReplySchema>;
export const CareQuickReplyCreateSchema = z.object({
  accountId: z.string().min(1).nullable(),
  shortcut: z.string().trim().max(40).default(''),
  topic: z.string().trim().max(60).default(''),
  text: z.string().trim().min(1).max(4000),
});

/** Phần riêng của hội thoại Pancake. */
export const CarePancakeMetaSchema = z.object({
  conversationId: z.string(),
  assignees: z.array(z.object({ id: z.string(), name: z.string() })),
  unreadOnPancake: z.number().int(),
  lastSentBy: z.string().nullable(), // tên người/hệ thống gửi tin cuối trên Pancake (vd "POS", tên nhân viên)
  hasPhone: z.boolean(),
  postId: z.string().nullable(),
  adIds: z.array(z.string()),
});
export type CarePancakeMeta = z.infer<typeof CarePancakeMetaSchema>;

export const CareThreadSchema = z.object({
  id: z.number().int(), // id hội thoại (care_conversations.id)
  accountId: z.string(),
  kind: z.enum(['dm', 'group']),
  name: z.string(),
  avatar: z.string().nullable(),
  phone: z.string().nullable(),
  memberCount: z.number().int().nullable(), // chỉ nhóm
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
  memberAvatars: z.array(z.string()), // nhóm: tối đa 4 ảnh thành viên để ghép ảnh nhóm; chat 1-1: []
  tags: z.array(CareThreadTagSchema),
  pancake: CarePancakeMetaSchema.nullable(), // chỉ hội thoại của page Pancake
});
export type CareThread = z.infer<typeof CareThreadSchema>;

export const CareQuoteSchema = z.object({
  messageId: z.number().int().nullable(), // id tin gốc trong app (null nếu tin gốc không có ở đây)
  senderName: z.string(),
  fromMe: z.boolean(),
  text: z.string(), // nội dung rút gọn của tin gốc ("[Ảnh]", "[Sticker]"… nếu không phải chữ)
});
export const CareReactionSchema = z.object({ emoji: z.string(), count: z.number().int(), mine: z.boolean() });
export const CareMediaSchema = z.object({
  url: z.string().nullable(), // ảnh gốc / link tải tệp / ảnh sticker
  thumb: z.string().nullable(),
  name: z.string().nullable(), // tên tệp
  size: z.number().int().nullable(), // byte
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
});
export type CareMedia = z.infer<typeof CareMediaSchema>;

export const CareLinkSchema = z.object({
  url: z.string(), // đích bấm mở (https://...)
  title: z.string().nullable(), // tiêu đề trang / video (mediaTitle của Zalo)
  desc: z.string().nullable(), // mô tả ngắn
  thumb: z.string().nullable(), // ảnh xem trước (Zalo CDN hoặc YouTube)
  domain: z.string().nullable(), // tên miền hiển thị (vd www.youtube.com)
  youtubeId: z.string().nullable(), // mã video YouTube 11 ký tự nếu là link video YouTube
  youtubeStart: z.number().int().nullable(), // giây bắt đầu (?t=166s / ?start=166)
});
export type CareLink = z.infer<typeof CareLinkSchema>;

export const CareMessageSchema = z.object({
  id: z.number().int(),
  sender: CareSenderSchema,
  kind: z.string(),
  text: z.string(),
  sentAt: z.string(),
  senderName: z.string(), // chỉ có ở tin khách trong nhóm; còn lại là ''
  senderAvatar: z.string().nullable(), // ảnh người gửi (chỉ tin khách trong nhóm, có thể null)
  quote: CareQuoteSchema.nullable(), // tin này trả lời (trích dẫn) tin nào
  reactions: z.array(CareReactionSchema), // cảm xúc trên tin, gộp theo emoji
  recalled: z.boolean(), // đã thu hồi (hiện "Tin nhắn đã được thu hồi")
  media: CareMediaSchema.nullable(), // ảnh/tệp/sticker/video xem được trong app
  link: CareLinkSchema.nullable(), // thẻ xem trước liên kết / video YouTube
  urgency: z.number().int().min(0).max(2), // 0 thường, 1 quan trọng, 2 khẩn cấp
  canReact: z.boolean(), // có đủ id Zalo để thả cảm xúc / trả lời
  canRecall: z.boolean(), // tin của mình, còn trong hạn thu hồi
});
export type CareMessage = z.infer<typeof CareMessageSchema>;

/** Cảm xúc Zalo hỗ trợ ở app (mã = emoji hiển thị). */
export const CARE_REACTIONS = ['👍', '❤️', '😆', '😮', '😭', '😡'] as const;
export const CareReactionEmojiSchema = z.enum(CARE_REACTIONS);
export type CareReactionEmoji = z.infer<typeof CareReactionEmojiSchema>;

export const CareStickerSchema = z.object({ id: z.number().int(), cateId: z.number().int(), type: z.number().int(), url: z.string().nullable() });
export type CareStickerItem = z.infer<typeof CareStickerSchema>;

export const CareMemberSchema = z.object({ uid: z.string(), name: z.string(), avatar: z.string().nullable() });
export type CareMember = z.infer<typeof CareMemberSchema>;

export const CareReactBodySchema = z.object({ emoji: CareReactionEmojiSchema.nullable() }); // null = bỏ cảm xúc của mình
export const CareStickerSendBodySchema = z.object({ id: z.number().int(), cateId: z.number().int(), type: z.number().int(), requestId: z.string().min(8).max(80) });
export type CareStickerSendBody = z.infer<typeof CareStickerSendBodySchema>;

export const CareThreadDetailSchema = z.object({
  thread: CareThreadSchema,
  messages: z.array(CareMessageSchema),
  draft: CareDraftSchema.nullable(),
});
export type CareThreadDetail = z.infer<typeof CareThreadDetailSchema>;

export const CareMentionSchema = z.object({ uid: z.string().min(1), pos: z.number().int().min(0), len: z.number().int().min(1) }); // uid '-1' = @All
export const CareSendBodySchema = z.object({
  text: z.string().trim().min(1).max(2000),
  requestId: z.string().min(8).max(80),
  replyToId: z.number().int().optional(), // trả lời (trích dẫn) tin này
  mentions: z.array(CareMentionSchema).max(50).optional(), // chỉ dùng trong nhóm
  urgency: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
});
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
  images: z.array(z.string().min(1).max(200)).max(5).optional(), // slug ảnh giữ lại để gửi kèm (bỏ = gửi tất cả ảnh của nháp; [] = không gửi ảnh)
});
export type CareDraftApproveBody = z.infer<typeof CareDraftApproveBodySchema>;

export const CareActionSchema = z.enum(['sent', 'draft', 'skip', 'handoff', 'error', 'other']);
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

/** Màn Giả lập: đóng vai khách, xem bot trả lời thế nào (không đụng Zalo, không lưu gì). */
export const CareSimulateBodySchema = z.object({
  botId: z.string().min(1).max(100).nullable(), // null = bot CSKH mặc định
  agentId: z.string().min(1).max(100).optional(), // có: giả lập bằng agent ngoài (Vercel AI SDK…) thay cho GenBot
  accountId: z.string().min(1).max(100).optional(), // page/nick đang giả lập (agent cần biết trực page nào)
  kind: z.enum(['dm', 'group']),
  messages: z
    .array(z.object({ sender: z.enum(['customer', 'shop']), text: z.string().max(2000), name: z.string().max(60).optional(), mentionsMe: z.boolean().optional() }))
    .min(1)
    .max(60),
});
export type CareSimulateBody = z.infer<typeof CareSimulateBodySchema>;
export type CareSimulateResult = {
  stage: 'filter' | 'bot' | 'error'; // filter = bộ lọc chặn trước khi gọi bot (không tốn lượt bot)
  action: 'reply' | 'handoff' | 'skip' | 'error';
  text: string | null;
  reason: string;
  botName: string | null;
  model?: string;
  images: CareBotImage[]; // ảnh sản phẩm bot muốn gửi kèm (chỉ khi action = reply)
};

export const CareAssignBulkSchema = z.object({ ids: z.array(z.number().int()).min(1).max(500), botId: z.string().min(1).max(100).nullable() });
export type CareAssignBulk = z.infer<typeof CareAssignBulkSchema>;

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

// ---------- Định tuyến theo page: Vercel AI SDK / GenBot (migration 0008, docs/CARE-AGENT-API.md) ----------
/** genbot: bot GenBot của AIOS trả lời như cũ. sdk: giao cho agent ngoài (Vercel AI SDK…), ca khó chuyển GenBot. */
export const CareEngineSchema = z.enum(['genbot', 'sdk']);
export type CareEngine = z.infer<typeof CareEngineSchema>;
export const CareRouteSchema = z.object({
  engine: CareEngineSchema,
  agentId: z.string().max(40).nullable(),
  /** Bot GenBot nhận ca khó; null = bot chat cá nhân của nick. */
  escalateBotId: z.string().max(80).nullable(),
  /** Tin khách chứa từ khoá: chuyển thẳng GenBot, không qua agent SDK. */
  escalateKeywords: z.array(z.string().trim().min(1).max(60)).max(50),
  posShopId: z.string().max(40).nullable(),
  posAccess: z.enum(['products', 'extended']).optional(),
});
export type CareRoute = z.infer<typeof CareRouteSchema>;

/** Nhóm hàng bot không tự chăm: gặp là im lặng, chuyển sale (agent chặn bằng mã, không dựa vào mô hình). */
export const CareRestrictedGroupSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(80),
  categories: z.array(z.string().trim().min(1).max(80)).max(200),
  productKeywords: z.array(z.string().trim().min(1).max(60)).max(500),
  messageKeywords: z.array(z.string().trim().min(1).max(60)).max(500),
});
export type CareRestrictedGroup = z.infer<typeof CareRestrictedGroupSchema>;

/** Hồ sơ agent ngoài sửa trên AIOS. configured=false: agent đang dùng bộ mặc định đóng gói kèm agent. */
export const CareAgentProfileSchema = z.object({
  configured: z.boolean(),
  instructions: z.string(),
  restricted: z.array(CareRestrictedGroupSchema),
  updatedAt: z.string().nullable(),
});
export type CareAgentProfile = z.infer<typeof CareAgentProfileSchema>;
export const CareAgentProfileUpdateSchema = z.object({
  instructions: z.string().max(30_000).optional(),
  restricted: z.array(CareRestrictedGroupSchema).max(20).optional(),
});
export type CareAgentProfileUpdate = z.infer<typeof CareAgentProfileUpdateSchema>;

/** Một lượt chạy AI của agent ngoài (lịch sử để kiểm lại). Danh sách không kèm input/steps; xem chi tiết mới có. */
export const CareAgentRunStepSchema = z.object({
  tool: z.string(),
  input: z.unknown().optional(),
  output: z.unknown().optional(),
});
export const CareAgentRunSchema = z.object({
  id: z.number().int(),
  kind: z.enum(['live', 'simulate']),
  conversationId: z.number().int().nullable(),
  accountId: z.string().nullable(),
  customerName: z.string().nullable(),
  action: z.string(),
  outcome: z.string(),
  model: z.string(),
  reason: z.string(),
  replyText: z.string().nullable(),
  blocked: z.object({ label: z.string(), via: z.string(), match: z.string() }).nullable(),
  template: z.object({ shortcut: z.string(), id: z.number().nullable(), images: z.number() }).nullable(),
  usage: z.object({ inputTokens: z.number().optional(), outputTokens: z.number().optional() }).nullable(),
  durationMs: z.number(),
  error: z.string().nullable(),
  createdAt: z.string(),
  input: z.array(z.object({ from: z.string(), text: z.string() })).optional(),
  steps: z.array(CareAgentRunStepSchema).optional(),
});
export type CareAgentRun = z.infer<typeof CareAgentRunSchema>;
/** Agent ghi một lượt (POST /api/hooks/agent/runs). */
export const CareAgentRunLogSchema = z.object({
  kind: z.enum(['live', 'simulate']).default('live'),
  conversationId: z.number().int().nullable().optional(),
  accountId: z.string().max(100).nullable().optional(),
  action: z.string().max(40),
  outcome: z.string().max(80).default(''),
  model: z.string().max(120).default(''),
  reason: z.string().max(2000).default(''),
  replyText: z.string().max(4000).nullable().optional(),
  blocked: z.object({ label: z.string().max(200), via: z.string().max(40), match: z.string().max(200) }).nullable().optional(),
  template: z.object({ shortcut: z.string().max(60), id: z.number().nullable(), images: z.number() }).nullable().optional(),
  input: z.array(z.object({ from: z.string().max(20), text: z.string().max(4000) })).max(60).default([]),
  steps: z.array(CareAgentRunStepSchema).max(40).default([]),
  usage: z.object({ inputTokens: z.number().optional(), outputTokens: z.number().optional() }).nullable().optional(),
  durationMs: z.number().int().min(0).default(0),
  error: z.string().max(2000).nullable().optional(),
});
export type CareAgentRunLog = z.infer<typeof CareAgentRunLogSchema>;

export const CareAgentDocSchema = z.object({ id: z.number().int(), title: z.string(), body: z.string(), position: z.number().int(), updatedAt: z.string() });
export type CareAgentDoc = z.infer<typeof CareAgentDocSchema>;
export const CareAgentDocCreateSchema = z.object({ title: z.string().trim().min(1).max(120), body: z.string().max(300_000).default('') });
export const CareAgentDocUpdateSchema = z.object({ title: z.string().trim().min(1).max(120).optional(), body: z.string().max(300_000).optional(), position: z.number().int().min(0).max(100_000).optional() });

export const CareAgentSchema = z.object({
  id: z.string(),
  emailConnectionId: z.string().nullable(),
  name: z.string(),
  webhookUrl: z.string().nullable(),
  keyLast4: z.string(),
  enabled: z.boolean(),
  lastCalledAt: z.string().nullable(),
  lastError: z.string().nullable(),
  createdAt: z.string(),
  /** Các nick/page đang giao cho agent này. */
  accountIds: z.array(z.string()),
  /** Chạy bằng agent có sẵn của AIOS (apps/care-agent, Vercel AI SDK): không cần tự code hay dán khoá. */
  builtin: z.boolean().default(false),
});
export type CareAgent = z.infer<typeof CareAgentSchema>;
/** Đích đã xác định theo hội thoại. Agent không tự chọn tài khoản gửi. */
export interface CareEmailTarget { connectionId: string; messageId: number; to: string }
const WebhookUrl = z.string().trim().max(500).regex(/^https?:\/\//, 'Webhook phải là http(s)://');
export const CareAgentCreateSchema = z.object({ instructions: z.string().trim().max(30_000).optional(), name: z.string().trim().min(1).max(60), webhookUrl: WebhookUrl.nullable().optional(), builtin: z.boolean().optional() });
export const CareAgentUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(), webhookUrl: WebhookUrl.nullable().optional(), enabled: z.boolean().optional(),
  emailConnectionId: z.string().min(1).max(80).nullable().optional(),
});
/** Tạo agent / đổi khoá: khoá chỉ trả về một lần. */
export const CareAgentWithKeySchema = z.object({ agent: CareAgentSchema, key: z.string() });

export const PosShopSchema = z.object({
  shopId: z.string(),
  name: z.string(),
  authMode: z.enum(['user', 'api_key']),
  keyLast4: z.string().nullable(),
  lastError: z.string().nullable(),
  checkedAt: z.string().nullable(),
  accountIds: z.array(z.string()),
});
export type PosShop = z.infer<typeof PosShopSchema>;
/** Không có apiKey: dùng token tài khoản Pancake đã lưu (đọc đơn, sản phẩm được). */
export const PosShopCreateSchema = z.object({ shopId: z.string().trim().regex(/^\d{3,20}$/, 'Mã shop là dãy số'), apiKey: z.string().trim().min(10).max(200).optional() });
