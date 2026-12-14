import { z } from 'zod';

// Việc giao cho bot GenBot từ một màn hình AIOS (vd Dream 100 › "Clone video này").
// AIOS gửi lời giao việc qua Bot API, lưu lại luồng GenBot để màn hình mở thẳng ô chat với đúng bot,
// và tự đánh dấu xong khi bot ghi nội dung vào Kho nội dung (mkt_content.source trỏ về đối tượng gốc).

export const AGENT_TASK_KINDS = ['dream-clone', 'studio-video', 'studio-setup', 'kane-produce', 'kane-review', 'kane-publish', 'kane-ideas', 'kane-formats', 'jarvis', 'ke-toan', 'thumbnail', 'bmc', 'ads-review', 'storyboard', 'bluewind', 'spa-bot', 'ugc-video', 'ugc-hunt'] as const;
export const agentTaskKindSchema = z.enum(AGENT_TASK_KINDS);
export type AgentTaskKind = z.infer<typeof agentTaskKindSchema>;

/** queued: đã ghi sổ, chờ gửi (giới hạn tốc độ GenBot) · sent: GenBot đã nhận, đang làm · needs_approval: bot chờ chủ duyệt trong GenBot · done: xong · error: gửi lỗi hoặc quá hạn. */
export const AGENT_TASK_STATUSES = ['queued', 'sent', 'needs_approval', 'done', 'error'] as const;
export const agentTaskStatusSchema = z.enum(AGENT_TASK_STATUSES);
export type AgentTaskStatus = z.infer<typeof agentTaskStatusSchema>;

export interface AgentTask {
  id: string;
  kind: AgentTaskKind;
  /** Đối tượng gốc: với dream-clone là id video Dream 100 (vd "youtube:abc123"). */
  subjectId: string;
  /** id hàng bảng bots của AIOS. */
  botId: string;
  /** id bot bên GenBot (dùng cho đường dẫn chat). */
  genbotBotId: string;
  botName: string;
  /** Luồng GenBot; null khi gửi lỗi. */
  thread: string | null;
  status: AgentTaskStatus;
  /** Ghi chú thêm của chủ khi giao. */
  note: string;
  error: string | null;
  /** id nội dung trong Kho nội dung khi bot đã ghi (status done). */
  contentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export const dreamCloneRequestSchema = z.object({
  /** Yêu cầu thêm của chủ (giọng, độ dài, điểm cần đổi…). */
  note: z.string().trim().max(2000).default(''),
});
export type DreamCloneRequest = z.infer<typeof dreamCloneRequestSchema>;

/** Bot làm việc "Clone video" của Dream 100 (id hàng bảng bots), tách khỏi bot AI phân tích. */
export interface DreamCloneBot {
  botId: string | null;
  /** id GenBot + tên khi đã chọn. */
  genbotBotId: string | null;
  botName: string | null;
  /** Bot đã bật "Acts as me" (cần để dùng công cụ, trình duyệt, skill khi nhận việc qua Bot API). */
  actsAsOwner: boolean | null;
}

/** Số liệu tổng của mọi việc đã giao (Hub, Runs). */
export interface AgentTaskStats {
  queued: number;
  running: number;
  needsApproval: number;
  failed: number;
  doneToday: number;
  total: number;
  /** Mọi thứ đang chờ người (việc bot chờ duyệt + bài Kane chờ duyệt + nháp Zalo + thay đổi quảng cáo + video Studio chờ duyệt). Dùng cho số trên menu Review. */
  reviewTotal: number;
}
