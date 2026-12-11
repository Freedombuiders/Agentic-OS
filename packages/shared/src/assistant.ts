// [BW] AI Chat bên phải (thanh Jarvis): người dùng chat với một bot trong đội, server chuyển lời qua Bot API của GenBot.
import { z } from 'zod';

/** Bot nhận chat được (đã liên kết khoá Bot API, không tạm dừng). */
export interface AssistantBot {
  id: string;
  name: string;
  title: string | null;
}

/** Một trang Bluewind mà bot được phép đưa người dùng tới (trình duyệt gửi theo vai trò của người đó). */
export const assistantPageSchema = z.object({
  path: z.string().regex(/^\/[\w\-/.?=&%]*$/).max(200),
  label: z.string().trim().min(1).max(80),
});
export type AssistantPage = z.infer<typeof assistantPageSchema>;

export const assistantSendSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  /** Bỏ trống = mở cuộc chat mới. */
  threadId: z.string().regex(/^ac_[a-f0-9]{12}$/).optional(),
  /** Bot cho cuộc chat mới (bots.id). Bỏ trống = bot mặc định. */
  botId: z.string().regex(/^[\w-]{1,128}$/).optional(),
  /** Trang đang mở, để bot hiểu "trang này". */
  page: z.object({ path: z.string().max(300), title: z.string().max(120) }).optional(),
  /** Danh sách trang được mở (chỉ gửi kèm khi mở cuộc chat mới). */
  pages: z.array(assistantPageSchema).max(200).optional(),
});
export type AssistantSend = z.infer<typeof assistantSendSchema>;

export interface AssistantThread {
  id: string;
  botId: string;
  botName: string;
  title: string;
  updatedAt: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  /** ms */
  at: number;
}

export interface AssistantThreadView {
  thread: AssistantThread;
  messages: AssistantMessage[];
  /** Bot còn đang làm (chưa trả lời xong tin cuối). */
  working: boolean;
}

/** Bot viết dòng này để Bluewind tự chuyển người dùng tới trang. */
export const ASSISTANT_OPEN_RE = /\[\[mo:(\/[^\]\s]*)\]\]/g;
