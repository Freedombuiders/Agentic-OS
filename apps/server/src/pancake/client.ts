// Gọi API của Pancake (pages.fm). Tài liệu: https://developer.pancake.biz/ (bản máy đọc: /openapi/openapi.yaml).
// Hai kiểu token, đều đi trong query (không có header Authorization):
// - Token page (`page_access_token`): Public API pages.fm/api/public_api/v1|v2. Đủ đọc + ghi (gửi tin, gắn thẻ, gán người).
// - Token tài khoản (`access_token`, PANCAKE_USER_ACCESS_TOKEN): API pages.fm/api/v1 mà web Pancake dùng. Đọc được mọi page
//   tài khoản có quyền, kể cả page không phải admin (không lấy được token page). Một số đường không có trong tài liệu chính thức.
// - Giới hạn 5 lần/giây cho mỗi page: mọi lần gọi của một page đi qua một hàng, cách nhau MIN_GAP_MS; gặp 429 thì chờ rồi thử lại.
// - Lỗi thường trả HTTP 200 kèm `success: false`: phải đọc thân phản hồi.

export const PANCAKE_V1 = 'https://pages.fm/api/public_api/v1';
export const PANCAKE_V2 = 'https://pages.fm/api/public_api/v2';
/** API của web Pancake, dùng với token tài khoản. */
export const PANCAKE_USER_API = 'https://pages.fm/api/v1';

export type PancakeAuthMode = 'page' | 'user';
export interface PancakeAuth { mode: PancakeAuthMode; token: string }
const asAuth = (a: PancakeAuth | string): PancakeAuth => (typeof a === 'string' ? { mode: 'page', token: a } : a);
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
  /** Id thẻ (số; âm = thẻ hệ thống của Pancake). Public API có thể trả object thẻ. */
  tags?: (number | string | { id?: number | string } | null)[] | null;
  assignee_ids?: string[] | null;
  seen?: boolean;
  /** Chỉ API của web có. */
  unread_count?: number;
  has_phone?: boolean;
  post_id?: string | null;
  ad_ids?: string[] | null;
  last_sent_by?: { id?: string; name?: string; admin_id?: string | null; admin_name?: string | null; is_automated?: boolean; ai_generated?: boolean } | null;
  last_customer_interactive_at?: string | null;
  from_psid?: string | null;
}
export interface PancakeTag { id: number | string; text?: string; color?: string | null; description?: string | null; is_deactive?: boolean | null }
export interface PancakeQuickReplyPart { message?: string | null; photos?: { id?: string; url?: string; name?: string }[]; files?: { id?: string; url?: string; name?: string; content_id?: string }[] }
export interface PancakeQuickReply { id: string; shortcut?: string | null; topic_id?: string | null; type_id?: string | null; messages?: PancakeQuickReplyPart[] }
export interface PancakeQuickReplyTopic { id: string; text?: string; color?: string | null }
export interface PancakePageMeta { tags: PancakeTag[]; quickReplies: PancakeQuickReply[]; topics: PancakeQuickReplyTopic[] }
export interface PancakeUser { id: string; name?: string; fb_id?: string | null; role_in_page?: string | null; status?: string | null; status_in_page?: string | null }
export interface PancakeUserPage { id: string; name: string; platform: string; role: string | null; activated: boolean }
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
  private async call<T>(pageId: string, authIn: PancakeAuth | string, base: string, path: string, init: { method?: string; query?: Record<string, string | number | undefined>; json?: unknown; form?: FormData } = {}): Promise<T> {
    const auth = asAuth(authIn);
    // Token tài khoản luôn đi API của web, dù đường gọi viết cho Public API.
    const root = auth.mode === 'user' ? PANCAKE_USER_API : base;
    const url = new URL(pageId ? `${root}/pages/${encodeURIComponent(pageId)}${path}` : `${root}${path}`);
    for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
    url.searchParams.set(auth.mode === 'user' ? 'access_token' : 'page_access_token', auth.token);
    const body = init.form ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined);
    const headers: Record<string, string> = init.json !== undefined ? { 'content-type': 'application/json' } : {};
    for (let attempt = 0; ; attempt++) {
      const res = await this.queue(pageId || '_user').run(() => this.fetchFn(url.toString(), { method: init.method ?? 'GET', headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) }));
      if (res.status === 429 && attempt < MAX_429_RETRY) {
        await this.sleep(1000 * 2 ** attempt);
        continue;
      }
      const text = await res.text();
      let data: any = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* không phải JSON */ }
      // Đường không tồn tại ở API này: Pancake trả trang HTML 200.
      if (res.ok && text && data === null) throw new PancakeError('Pancake không hỗ trợ thao tác này với loại token đang dùng.', 404, 'unsupported');
      if (res.status === 401 || res.status === 403) throw new PancakeError(auth.mode === 'user' ? 'Pancake từ chối token tài khoản (sai hoặc đã hết hạn).' : 'Pancake từ chối token của page (sai, đã bị tạo lại hoặc đã xoá).', res.status, 'unauthorized');
      if (!res.ok) throw new PancakeError(`Pancake trả lỗi HTTP ${res.status}${data?.message ? `: ${String(data.message)}` : ''}.`, res.status, data?.message_code ?? null);
      if (data && data.success === false) {
        const code = data.message_code ?? (data.error_code != null ? String(data.error_code) : null);
        throw new PancakeError(`Pancake báo lỗi: ${String(data.message ?? code ?? 'không rõ')}.`, res.status, code);
      }
      return data as T;
    }
  }

  /**
   * Một trang hội thoại tin nhắn, mới cập nhật trước. cursor lấy từ lần gọi trước (null = trang đầu).
   * Token page: 60 cái/lần, con trỏ = id hội thoại cuối. Token tài khoản: con trỏ = số hội thoại đã lấy (current_count).
   */
  async conversationsPage(pageId: string, authIn: PancakeAuth | string, cursor: string | null = null, q: { since?: number; until?: number } = {}): Promise<{ conversations: PancakeConversation[]; next: string | null }> {
    const auth = asAuth(authIn);
    if (auth.mode === 'user') {
      const offset = cursor ? Number(cursor) : 0;
      const r = await this.call<{ conversations?: PancakeConversation[] }>(pageId, auth, PANCAKE_USER_API, '/conversations', { query: { type: 'INBOX', current_count: offset || undefined } });
      const list = r?.conversations ?? [];
      return { conversations: list, next: list.length ? String(offset + list.length) : null };
    }
    const r = await this.call<{ conversations?: PancakeConversation[] }>(pageId, auth, PANCAKE_V2, '/conversations', {
      query: { type: 'INBOX', order_by: 'updated_at', last_conversation_id: cursor ?? undefined, since: q.since, until: q.until ?? (q.since !== undefined ? Math.floor(Date.now() / 1000) + 60 : undefined) },
    });
    const list = r?.conversations ?? [];
    return { conversations: list, next: list.length >= 60 ? list[list.length - 1]!.id : null };
  }

  /** 60 hội thoại mới cập nhật nhất (cũ hơn: truyền lastConversationId của trang trước). Giữ cho mã cũ; mã mới dùng conversationsPage. */
  async conversations(pageId: string, auth: PancakeAuth | string, q: { lastConversationId?: string; since?: number; until?: number } = {}): Promise<PancakeConversation[]> {
    return (await this.conversationsPage(pageId, auth, q.lastConversationId ?? null, q)).conversations;
  }

  /**
   * 30 tin của hội thoại (mới đến cũ). currentCount: lấy 30 tin trước vị trí này.
   * Token tài khoản bắt buộc customerId (id khách Pancake = conversation.customers[0].id), thiếu thì Pancake báo "Thiếu mã khách hàng".
   */
  async messages(pageId: string, auth: PancakeAuth | string, conversationId: string, currentCount?: number, customerId?: string | null): Promise<PancakeMessages> {
    const r = await this.call<PancakeMessages>(pageId, auth, PANCAKE_V1, `/conversations/${encodeURIComponent(conversationId)}/messages`, { query: { current_count: currentCount, customer_id: customerId ?? undefined } });
    return { messages: r?.messages ?? [], conv_from: r?.conv_from ?? null, can_inbox: r?.can_inbox };
  }

  /**
   * Gửi tin chữ, hoặc các nội dung đã tải lên (content_ids). Hai thứ không đi chung một lần gọi.
   * Token tài khoản: gọi cùng đường trên API của web (Pancake không công bố; xem docs/PANCAKE.md).
   */
  async send(pageId: string, auth: PancakeAuth | string, conversationId: string, body: { message: string } | { content_ids: string[] }, replyMessageId?: string): Promise<{ id: string | null }> {
    const r = await this.call<{ id?: string }>(pageId, auth, PANCAKE_V1, `/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST', json: { action: 'reply_inbox', ...body, ...(replyMessageId ? { reply_message_id: replyMessageId } : {}) },
    });
    return { id: r?.id ? String(r.id) : null };
  }

  /** Tải một tệp lên page để lấy content_id. Ảnh tối đa 500 KB, tệp khác 15 MB (giới hạn của Pancake). */
  async upload(pageId: string, auth: PancakeAuth | string, data: Buffer, filename: string): Promise<string> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(data)]), filename);
    const r = await this.call<{ id?: string }>(pageId, auth, PANCAKE_V1, asAuth(auth).mode === 'user' ? '/contents' : '/upload_contents', { method: 'POST', form }); // token tài khoản: API web tải ở /contents (/upload_contents chỉ có ở Public API, trả 404)
    if (!r?.id) throw new PancakeError('Pancake không trả mã nội dung sau khi tải tệp lên.', 200, 'no_content_id');
    return String(r.id);
  }

  /**
   * Thẻ hội thoại, mẫu trả lời nhanh và chủ đề mẫu của page.
   * Token page: ba đường /tags, /quick_replies, /quick_reply_topics. Token tài khoản: một lần /settings
   * (settings.tags, settings.quick_replies, settings.quick_reply_types).
   */
  async pageMeta(pageId: string, authIn: PancakeAuth | string): Promise<PancakePageMeta> {
    const auth = asAuth(authIn);
    if (auth.mode === 'user') {
      const r = await this.call<{ settings?: { tags?: PancakeTag[]; quick_replies?: PancakeQuickReply[]; quick_reply_types?: PancakeQuickReplyTopic[] } }>(pageId, auth, PANCAKE_USER_API, '/settings');
      const st = r?.settings ?? {};
      return {
        tags: st.tags ?? [],
        quickReplies: (st.quick_replies ?? []).map((q) => ({ ...q, topic_id: q.topic_id ?? q.type_id ?? null })),
        topics: st.quick_reply_types ?? [],
      };
    }
    const tags = await this.call<{ tags?: PancakeTag[] }>(pageId, auth, PANCAKE_V1, '/tags');
    const qr = await this.call<{ quick_replies?: PancakeQuickReply[] }>(pageId, auth, PANCAKE_V1, '/quick_replies');
    const topics = await this.call<{ quick_reply_topics?: PancakeQuickReplyTopic[] }>(pageId, auth, PANCAKE_V1, '/quick_reply_topics');
    return { tags: tags?.tags ?? [], quickReplies: qr?.quick_replies ?? [], topics: topics?.quick_reply_topics ?? [] };
  }

  /** Nhân viên của page (cả hai loại token). */
  async users(pageId: string, auth: PancakeAuth | string): Promise<PancakeUser[]> {
    const r = await this.call<{ users?: PancakeUser[] }>(pageId, auth, PANCAKE_V1, '/users');
    return r?.users ?? [];
  }

  /** Gắn / gỡ một thẻ. Trả danh sách id thẻ sau khi đổi (nếu Pancake trả). */
  async setTag(pageId: string, auth: PancakeAuth | string, conversationId: string, tagId: string, action: 'add' | 'remove'): Promise<number[] | null> {
    const r = await this.call<{ data?: number[] }>(pageId, auth, PANCAKE_V1, `/conversations/${encodeURIComponent(conversationId)}/tags`, { method: 'POST', json: { action, tag_id: tagId } });
    return Array.isArray(r?.data) ? r.data : null;
  }

  /** Gán hội thoại cho các nhân viên (thay danh sách cũ). */
  async assign(pageId: string, auth: PancakeAuth | string, conversationId: string, assigneeIds: string[]): Promise<void> {
    await this.call(pageId, auth, PANCAKE_V1, `/conversations/${encodeURIComponent(conversationId)}/assign`, { method: 'POST', json: { assignee_ids: assigneeIds } });
  }

  /** Đánh dấu đã đọc trên Pancake. */
  async markRead(pageId: string, auth: PancakeAuth | string, conversationId: string): Promise<void> {
    await this.call(pageId, auth, PANCAKE_V1, `/conversations/${encodeURIComponent(conversationId)}/read`, { method: 'POST' });
  }

  /** Các page tài khoản có quyền (chỉ token tài khoản). */
  async userPages(userToken: string): Promise<PancakeUserPage[]> {
    type P = { id?: string; name?: string; platform?: string; role_in_page?: string | null };
    const r = await this.call<{ categorized?: { activated?: P[]; inactivated?: P[] }; pages?: P[] | { activated?: P[]; inactivated?: P[] } }>('', { mode: 'user', token: userToken }, PANCAKE_USER_API, '/pages');
    const groups = r?.categorized ?? (Array.isArray(r?.pages) ? { activated: r.pages } : r?.pages) ?? {};
    const out: PancakeUserPage[] = [];
    for (const [list, activated] of [[groups.activated ?? [], true], [groups.inactivated ?? [], false]] as const) {
      for (const p of list) if (p.id) out.push({ id: String(p.id), name: p.name ?? String(p.id), platform: p.platform ?? platformOf(String(p.id)), role: p.role_in_page ?? null, activated });
    }
    return out;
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
