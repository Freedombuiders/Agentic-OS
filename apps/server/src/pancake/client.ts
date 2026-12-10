// Gọi Public API của Pancake (pages.fm). Tài liệu: https://developer.pancake.biz/ (bản máy đọc: /openapi/openapi.yaml).
// - Token của page đi trong query `page_access_token`, không có header Authorization.
// - Giới hạn 5 lần/giây cho mỗi page: mọi lần gọi của một page đi qua một hàng, cách nhau MIN_GAP_MS; gặp 429 thì chờ rồi thử lại.
// - Lỗi thường trả HTTP 200 kèm `success: false`: phải đọc thân phản hồi.

export const PANCAKE_V1 = 'https://pages.fm/api/public_api/v1';
export const PANCAKE_V2 = 'https://pages.fm/api/public_api/v2';
/** Ảnh đại diện khách: URL công khai, chuyển hướng 301 sang CDN nên dùng thẳng làm src. */
export const avatarUrl = (pageId: string, psid: string) => `https://pages.fm/api/v1/pages/${encodeURIComponent(pageId)}/avatar/${encodeURIComponent(psid)}`;

/** Dưới 5 lần/giây một chút, chừa chỗ cho Pancake đếm lệch. */
export const MIN_GAP_MS = 230;
const MAX_429_RETRY = 4;
const TIMEOUT_MS = 20_000;

export class PancakeError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null = null) { super(message); }
}

export interface PancakeConversation {
  id: string;
  type?: string;
  page_id?: string;
  snippet?: string | null;
  updated_at?: string;
  inserted_at?: string;
  from?: { id?: string; name?: string } | null;
  customers?: { id?: string; fb_id?: string; name?: string }[];
  recent_phone_numbers?: { phone_number?: string }[];
}
export interface PancakeAttachment { type?: string; url?: string | null; id?: string; title?: string | null; message?: string | null; mime_type?: string | null; video_data?: { url?: string } | null; name?: string | null; size?: number | null }
export interface PancakeMessage {
  id: string;
  conversation_id?: string;
  message?: string | null;
  original_message?: string | null;
  type?: string;
  inserted_at?: string;
  from?: { id?: string; name?: string; uid?: string | null; admin_id?: string | null; admin_name?: string | null; ai_generated?: boolean; is_automated?: boolean } | null;
  attachments?: PancakeAttachment[] | null;
  is_removed?: boolean;
}
export interface PancakeMessages {
  messages: PancakeMessage[];
  conv_from?: { id?: string; name?: string } | null;
  can_inbox?: boolean;
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Một hàng gọi cho mỗi page: chạy lần lượt, cách nhau tối thiểu MIN_GAP_MS. */
class PageQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private last = 0;
  constructor(private readonly sleep: (ms: number) => Promise<void>, private readonly gap: number) {}
  run<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.tail.then(async () => {
      const wait = this.last + this.gap - Date.now();
      if (wait > 0) await this.sleep(wait);
      try { return await fn(); } finally { this.last = Date.now(); }
    });
    this.tail = p.catch(() => undefined);
    return p;
  }
}

export interface PancakeClientOpts { fetch?: FetchLike; sleep?: (ms: number) => Promise<void>; gapMs?: number }

export class PancakeClient {
  private readonly queues = new Map<string, PageQueue>();
  private readonly fetchFn: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly gap: number;

  constructor(opts: PancakeClientOpts = {}) {
    this.fetchFn = opts.fetch ?? ((u, i) => fetch(u, i));
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); }));
    this.gap = opts.gapMs ?? MIN_GAP_MS;
  }

  private queue(pageId: string): PageQueue {
    let q = this.queues.get(pageId);
    if (!q) { q = new PageQueue(this.sleep, this.gap); this.queues.set(pageId, q); }
    return q;
  }

  /** Gọi một API của page. Không bao giờ ghi token vào log hay thông báo lỗi. */
  private async call<T>(pageId: string, token: string, base: string, path: string, init: { method?: string; query?: Record<string, string | number | undefined>; json?: unknown; form?: FormData } = {}): Promise<T> {
    const url = new URL(`${base}/pages/${encodeURIComponent(pageId)}${path}`);
    for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
    url.searchParams.set('page_access_token', token);
    const body = init.form ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined);
    const headers: Record<string, string> = init.json !== undefined ? { 'content-type': 'application/json' } : {};
    for (let attempt = 0; ; attempt++) {
      const res = await this.queue(pageId).run(() => this.fetchFn(url.toString(), { method: init.method ?? 'GET', headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) }));
      if (res.status === 429 && attempt < MAX_429_RETRY) {
        await this.sleep(1000 * 2 ** attempt);
        continue;
      }
      const text = await res.text();
      let data: any = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* không phải JSON */ }
      if (res.status === 401 || res.status === 403) throw new PancakeError('Pancake từ chối token của page (sai, đã bị tạo lại hoặc đã xoá).', res.status, 'unauthorized');
      if (!res.ok) throw new PancakeError(`Pancake trả lỗi HTTP ${res.status}${data?.message ? `: ${String(data.message)}` : ''}.`, res.status, data?.message_code ?? null);
      if (data && data.success === false) {
        const code = data.message_code ?? (data.error_code != null ? String(data.error_code) : null);
        throw new PancakeError(`Pancake báo lỗi: ${String(data.message ?? code ?? 'không rõ')}.`, res.status, code);
      }
      return data as T;
    }
  }

  /** 60 hội thoại mới cập nhật nhất (cũ hơn: truyền lastConversationId của trang trước). */
  async conversations(pageId: string, token: string, q: { lastConversationId?: string; since?: number; until?: number } = {}): Promise<PancakeConversation[]> {
    const r = await this.call<{ conversations?: PancakeConversation[] }>(pageId, token, PANCAKE_V2, '/conversations', {
      query: { type: 'INBOX', order_by: 'updated_at', last_conversation_id: q.lastConversationId, since: q.since, until: q.until },
    });
    return r?.conversations ?? [];
  }

  /** 30 tin của hội thoại (mới đến cũ). currentCount: lấy 30 tin trước vị trí này. */
  async messages(pageId: string, token: string, conversationId: string, currentCount?: number): Promise<PancakeMessages> {
    const r = await this.call<PancakeMessages>(pageId, token, PANCAKE_V1, `/conversations/${encodeURIComponent(conversationId)}/messages`, { query: { current_count: currentCount } });
    return { messages: r?.messages ?? [], conv_from: r?.conv_from ?? null, can_inbox: r?.can_inbox };
  }

  /** Gửi tin chữ, hoặc các nội dung đã tải lên (content_ids). Hai thứ không đi chung một lần gọi. */
  async send(pageId: string, token: string, conversationId: string, body: { message: string } | { content_ids: string[] }, replyMessageId?: string): Promise<{ id: string | null }> {
    const r = await this.call<{ id?: string }>(pageId, token, PANCAKE_V1, `/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST', json: { action: 'reply_inbox', ...body, ...(replyMessageId ? { reply_message_id: replyMessageId } : {}) },
    });
    return { id: r?.id ? String(r.id) : null };
  }

  /** Tải một tệp lên page để lấy content_id. Ảnh tối đa 500 KB, tệp khác 15 MB (giới hạn của Pancake). */
  async upload(pageId: string, token: string, data: Buffer, filename: string): Promise<string> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(data)]), filename);
    const r = await this.call<{ id?: string }>(pageId, token, PANCAKE_V1, '/upload_contents', { method: 'POST', form });
    if (!r?.id) throw new PancakeError('Pancake không trả mã nội dung sau khi tải tệp lên.', 200, 'no_content_id');
    return String(r.id);
  }
}

/** Kênh gốc của page, suy từ tiền tố page_id (bảng ở schema Page của tài liệu Pancake). Không tiền tố = Facebook. */
const PREFIXES: [string, string][] = [
  ['igo_', 'instagram'], ['th_', 'threads'], ['waba_', 'whatsapp'], ['wa_', 'whatsapp'], ['pzl_', 'zalo'], ['zl_', 'zalo_oa'],
  ['tlb_', 'telegram'], ['tl_', 'telegram'], ['ln_', 'line'], ['yt_', 'youtube'], ['web_', 'webchat'], ['ttm_', 'tiktok'],
  ['tts_', 'tiktok_shop'], ['tt_', 'tiktok'], ['spo_', 'shopee'], ['lzd_', 'lazada'], ['tk_', 'tokopedia'], ['ml_', 'mercado_libre'],
  ['ab_', 'airbnb'], ['bk_', 'booking'], ['ggl_', 'google'], ['em_', 'email'],
];
export function platformOf(pageId: string): string {
  for (const [p, name] of PREFIXES) if (pageId.startsWith(p)) return name;
  return 'facebook';
}

/** Số content_ids tối đa mỗi lần gửi theo kênh (tài liệu InboxMessage). */
export function maxContentIds(platform: string): number {
  if (platform === 'facebook' || platform === 'zalo') return 30;
  if (platform === 'instagram' || platform === 'telegram' || platform === 'webchat' || platform === 'booking' || platform === 'mercado_libre') return 10;
  return 1;
}

/** Thời gian Pancake (UTC, không có múi giờ, có thể 6 chữ số thập phân) -> ms. */
export function parsePancakeTime(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s.trim());
  if (!m) { const t = Date.parse(s); return Number.isNaN(t) ? null : t; }
  const frac = m[2] ? m[2].slice(0, 4) : '';
  const t = Date.parse(`${m[1]}${frac}${m[3] ?? 'Z'}`);
  return Number.isNaN(t) ? null : t;
}
