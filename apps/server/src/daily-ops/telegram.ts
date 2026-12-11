// Gọi Telegram Bot API (https://core.telegram.org/bots/api) bằng fetch. Chỉ dùng các phương thức Daily Ops cần.
// Long-poll getUpdates: máy chỉ kết nối RA ngoài, không cần domain hay mở cổng, chạy được ngay trên máy cá nhân.

export interface TgUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}
export interface TgMessage {
  message_id: number;
  from?: TgUser;
  chat: { id: number; type: string; title?: string };
  text?: string;
  date: number;
}
export interface TgCallback {
  id: string;
  from: TgUser;
  message?: TgMessage;
  data?: string;
}
export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: TgCallback;
}

export interface InlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}
export type InlineKeyboard = InlineButton[][];
export interface ReplyMarkup {
  inline_keyboard?: InlineKeyboard;
  keyboard?: { text: string }[][];
  resize_keyboard?: boolean;
  is_persistent?: boolean;
  remove_keyboard?: boolean;
}

/** Phần bot dùng để gửi tin. Bản thật gọi Telegram; test thay bằng bản giả ghi lại tin. */
export interface TgSender {
  send(chatId: string, text: string, markup?: ReplyMarkup): Promise<number | null>;
  edit(chatId: string, messageId: number, text: string, markup?: ReplyMarkup): Promise<void>;
  answer(callbackId: string, text?: string): Promise<void>;
}

export class TelegramError extends Error {
  constructor(message: string, readonly code: number | null = null) {
    super(message);
  }
}

type FetchFn = typeof fetch;

export class TelegramApi implements TgSender {
  constructor(private readonly token: string, private readonly fetchFn: FetchFn = fetch) {}

  private async call<T>(method: string, body: Record<string, unknown>, timeoutMs = 15_000, signal?: AbortSignal): Promise<T> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort);
    try {
      const res = await this.fetchFn(`https://api.telegram.org/bot${this.token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      const j = (await res.json().catch(() => null)) as { ok: boolean; result?: T; description?: string; error_code?: number } | null;
      if (!j?.ok) throw new TelegramError(j?.description ?? `Telegram HTTP ${res.status}`, j?.error_code ?? res.status);
      return j.result as T;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  getMe() {
    return this.call<TgUser>('getMe', {});
  }

  getUpdates(offset: number, timeoutSec: number, signal?: AbortSignal) {
    return this.call<TgUpdate[]>('getUpdates', { offset, timeout: timeoutSec, allowed_updates: ['message', 'callback_query'] }, (timeoutSec + 10) * 1000, signal);
  }

  async send(chatId: string, text: string, markup?: ReplyMarkup): Promise<number | null> {
    const r = await this.call<TgMessage>('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(markup ? { reply_markup: markup } : {}) });
    return r.message_id ?? null;
  }

  async edit(chatId: string, messageId: number, text: string, markup?: ReplyMarkup): Promise<void> {
    try {
      await this.call('editMessageText', { chat_id: chatId, message_id: messageId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(markup ? { reply_markup: markup } : {}) });
    } catch (e) {
      // Bấm lại đúng trạng thái cũ: Telegram báo "message is not modified", bỏ qua.
      if (e instanceof TelegramError && /not modified/i.test(e.message)) return;
      throw e;
    }
  }

  async answer(callbackId: string, text?: string): Promise<void> {
    await this.call('answerCallbackQuery', { callback_query_id: callbackId, ...(text ? { text } : {}) }).catch(() => {});
  }
}

/** Tin dài quá 4096 ký tự thì cắt theo dòng. */
export function splitMessage(text: string, max = 3800): string[] {
  if (text.length <= max) return [text];
  const out: string[] = [];
  let cur = '';
  for (const line of text.split('\n')) {
    if (cur.length + line.length + 1 > max && cur) {
      out.push(cur);
      cur = '';
    }
    cur += (cur ? '\n' : '') + line;
  }
  if (cur) out.push(cur);
  return out;
}
