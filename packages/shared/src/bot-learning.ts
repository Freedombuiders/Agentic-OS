import { z } from 'zod';
import { memoryTypeSchema, type MemoryType } from './memory.js';

// Vòng lặp tự học gọn cho GenBot:
// 1) Ghi nhận phản hồi khi chủ sửa nháp AI hoặc từ chối duyệt (Care, Ads, Content…).
// 2) Quét sức khỏe Brain OS (file quá dài, conflict đồng bộ, nháp tồn) + đếm lượt gọi kết nối MCP (gợi ý tắt MCP thừa).
// 3) Gom đề xuất cập nhật Bộ nhớ / SOP Brain OS / tắt MCP thừa — chủ duyệt 1 chạm mới áp dụng.

export const BOT_FEEDBACK_AREAS = ['care', 'ads', 'content', 'other'] as const;
export const botFeedbackAreaSchema = z.enum(BOT_FEEDBACK_AREAS);
export type BotFeedbackArea = z.infer<typeof botFeedbackAreaSchema>;

export const BOT_FEEDBACK_ACTIONS = ['edited', 'discarded', 'rejected'] as const;
export const botFeedbackActionSchema = z.enum(BOT_FEEDBACK_ACTIONS);
export type BotFeedbackAction = z.infer<typeof botFeedbackActionSchema>;

export const BOT_FEEDBACK_STATUSES = ['open', 'processed', 'dismissed'] as const;
export const botFeedbackStatusSchema = z.enum(BOT_FEEDBACK_STATUSES);
export type BotFeedbackStatus = z.infer<typeof botFeedbackStatusSchema>;

export interface BotFeedbackEvent {
  id: number;
  area: BotFeedbackArea;
  action: BotFeedbackAction;
  botId: string | null;
  sourceRef: string | null;
  contextSummary: string | null;
  originalText: string;
  finalText: string | null;
  reason: string | null;
  status: BotFeedbackStatus;
  createdAt: string;
}

export const BOT_LEARNING_PROPOSAL_KINDS = ['brain_note', 'memory', 'mcp_retire', 'brain_hygiene'] as const;
export const botLearningProposalKindSchema = z.enum(BOT_LEARNING_PROPOSAL_KINDS);
export type BotLearningProposalKind = z.infer<typeof botLearningProposalKindSchema>;

export const BOT_LEARNING_PROPOSAL_STATUSES = ['open', 'applied', 'dismissed'] as const;
export const botLearningProposalStatusSchema = z.enum(BOT_LEARNING_PROPOSAL_STATUSES);
export type BotLearningProposalStatus = z.infer<typeof botLearningProposalStatusSchema>;

export interface BotLearningProposal {
  id: number;
  kind: BotLearningProposalKind;
  title: string;
  summary: string;
  targetFolder: string | null;
  targetPath: string | null;
  targetConnectionId: string | null;
  memoryType: MemoryType | null;
  proposedContent: string | null;
  evidenceFeedbackIds: number[];
  proposedBy: string;
  status: BotLearningProposalStatus;
  error: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export const botLearningProposalCreateSchema = z.object({
  kind: botLearningProposalKindSchema,
  title: z.string().trim().min(3, 'Nhập tiêu đề đề xuất').max(180),
  summary: z.string().trim().min(3, 'Nhập tóm tắt lý do').max(2000),
  targetFolder: z.string().trim().max(80).optional(),
  targetPath: z.string().trim().max(400).optional(),
  targetConnectionId: z.string().trim().max(80).optional(),
  memoryType: memoryTypeSchema.optional(),
  proposedContent: z.string().trim().max(40_000).optional(),
  evidenceFeedbackIds: z.array(z.number().int().positive()).max(100).optional(),
  dedupeKey: z.string().trim().max(200).optional(),
  proposedBy: z.string().trim().max(80).optional(),
});
export type BotLearningProposalCreateInput = z.infer<typeof botLearningProposalCreateSchema>;

export interface McpConnectionUsageItem {
  id: string;
  name: string;
  slug: string;
  enabled: boolean;
  status: string;
  allowedTools: number;
  totalTools: number;
  callsInWindow: number;
  lastCallAt: string | null;
  ageDays: number;
  suggestRetire: boolean;
}

export type BrainHygieneIssueKind = 'long_note' | 'sync_conflict' | 'inbox_backlog' | 'long_soul';

export interface BrainHygieneIssue {
  kind: BrainHygieneIssueKind;
  severity: 'warn' | 'info';
  folderId: string | null;
  path: string | null;
  botId: string | null;
  botName: string | null;
  label: string;
  detail: string;
  metric: number;
}

export interface BotLearningHealthReport {
  scannedAt: string;
  windowDays: number;
  connections: McpConnectionUsageItem[];
  unusedConnections: McpConnectionUsageItem[];
  hygieneIssues: BrainHygieneIssue[];
  hasFindings: boolean;
}

export interface BotLearningStats {
  openFeedbacks: number;
  editedCareDrafts: number;
  discardedCareDrafts: number;
  rejectedApprovals: number;
  openProposals: number;
  unusedConnections: number;
  hygieneIssues: number;
}

export interface BotLearningOverview {
  stats: BotLearningStats;
  feedbacks: BotFeedbackEvent[];
  proposals: BotLearningProposal[];
  health: BotLearningHealthReport;
}
