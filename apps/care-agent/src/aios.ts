// Gọi cổng agent của AIOS (/api/hooks/agent/*, Bearer khoá agent). Tài liệu: docs/CARE-AGENT-API.md.
// Đọc dữ liệu đã đồng bộ về AIOS (hội thoại, mẫu trả lời nhanh) trước; công cụ MCP pos_* là đường đọc Pancake POS trực tiếp.
import crypto from 'node:crypto';
import type { CareEmailTarget, EmailMessage } from '@aios/shared';
import type { RestrictedGroup } from './policy.js';

export interface AiosThread {
  email?: CareEmailTarget | null;
  id: number; accountId: string; accountLabel: string; channel: string; kind: string;
  customer: { name: string | null; phone: string | null };
  status: string; needsHuman: boolean; note: string;
  posAccess?: 'products' | 'extended' | null;
  builtinBot: { mode: 'on' | 'draft' | 'off'; botName: string | null };
  handledBy: string; escalation: unknown;
  messages: { id: number; from: 'customer' | 'staff' | 'bot'; kind: string; text: string; imageNote?: string | null; sentAt: string }[];
}
export interface AiosProfile { instructions: string; restricted: RestrictedGroup[]; docs: { id: number; title: string; body: string }[]; updatedAt: string | null }
export interface RunLog {
  kind: 'live' | 'simulate'; conversationId?: number | null; accountId?: string | null;
  action: string; outcome: string; model: string; reason: string; replyText?: string | null;
  blocked?: { label: string; via: string; match: string } | null; template?: { shortcut: string; id: number | null; images: number } | null;
  input: { from: string; text: string }[]; steps: { tool: string; input?: unknown; output?: unknown }[];
  usage?: { inputTokens?: number; outputTokens?: number } | null; durationMs: number; error?: string | null;
}
export interface AiosQuickReply { id: number; shortcut: string; topic: string; text: string; parts: { text: string; images: { url: string; name: string | null }[] }[] }

export class Aios {
  constructor(private readonly base: string, private readonly key: string, private readonly fetchFn: typeof fetch = fetch) {}

  private async call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const res = await this.fetchFn(`${this.base.replace(/\/+$/, '')}/api/hooks/agent${path}`, {
      method: init.method ?? 'GET',
      headers: { authorization: `Bearer ${this.key}`, 'content-type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(30_000),
    });
    const j = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new AiosError(j.error ?? `AIOS trả HTTP ${res.status} cho ${path}`, res.status, j);
    return j;
  }

  thread(id: number, limit = 30) { return this.call<AiosThread>(`/threads/${id}?limit=${limit}`); }
  /** Ghi lịch sử một lượt chạy AI (xem ở AIOS › Hồ sơ agent › Lịch sử chạy). */
  logRun(v: RunLog) { return this.call<{ ok: boolean; id?: number }>('/runs', { method: 'POST', body: v }); }
  /** Hồ sơ agent sửa trên AIOS; null = chưa có (dùng bộ mặc định). */
  profile() { return this.call<{ profile: AiosProfile | null }>('/profile').then((r) => r.profile); }
  /** Sản phẩm ở kho POS gắn với page. */
  products(accountId: string, q: string, limit = 8) { return this.call<{ items: { name: string; [k: string]: unknown }[] }>(`/products?account=${encodeURIComponent(accountId)}&q=${encodeURIComponent(q)}&limit=${limit}`); }
  quickReplies(accountId: string) { return this.call<{ quickReplies: AiosQuickReply[] }>(`/quick-replies?account=${encodeURIComponent(accountId)}`).then((r) => r.quickReplies); }
  send(id: number, text: string) { return this.call<{ ok: boolean }>(`/threads/${id}/messages`, { method: 'POST', body: { text, requestId: crypto.randomUUID() } }); }
  sendEmail(id: number, target: CareEmailTarget, mail: Pick<EmailMessage, 'subject' | 'text'>) {
    return this.call<{ ok: boolean; duplicate: boolean }>(`/threads/${id}/email`, { method: 'POST', body: { ...mail, ...target } });
  }
  draft(id: number, text: string, reason: string, quickReplyId?: number) { return this.call<{ ok: boolean; draftId: number }>(`/threads/${id}/drafts`, { method: 'POST', body: { text, reason, ...(quickReplyId ? { quickReplyId } : {}) } }); }
  /** Gửi nguyên mẫu (chữ, có thể đã sửa, rồi ảnh của mẫu). */
  sendTemplate(id: number, quickReplyId: number, text: string) { return this.call<{ ok: boolean; images: number }>(`/threads/${id}/quick-reply`, { method: 'POST', body: { quickReplyId, text, requestId: crypto.randomUUID() } }); }
  toHuman(id: number, reason: string) { return this.call<AiosThread>(`/threads/${id}/escalate`, { method: 'POST', body: { to: 'human', reason: reason.slice(0, 300) } }); }

  /** Gọi một công cụ MCP chăm sóc (care_*, pos_*). Trả JSON công cụ trả về (đã parse nếu là chữ JSON). */
  async mcp(name: string, args: Record<string, unknown>): Promise<unknown> {
    const out = await this.call<{ result?: { content?: { type: string; text?: string }[]; isError?: boolean }; error?: { message: string } }>('/mcp', {
      method: 'POST', body: { jsonrpc: '2.0', id: crypto.randomUUID(), method: 'tools/call', params: { name, arguments: args } },
    });
    if (out.error) throw new Error(out.error.message);
    const text = out.result?.content?.find((c) => c.type === 'text')?.text ?? '';
    try { return JSON.parse(text); } catch { return text; }
  }
}

export class AiosError extends Error {
  constructor(message: string, readonly status: number, readonly body: unknown) { super(message); }
}
