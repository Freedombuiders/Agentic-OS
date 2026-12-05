// Client Composio REST v3.1. Không log khoá hay dữ liệu.
import { createHash } from 'node:crypto';
export type ComposioErrorKind = 'auth' | 'network' | 'rate' | 'http' | 'parse' | 'tool';
export class ComposioError extends Error {
  constructor(message: string, readonly kind: ComposioErrorKind) { super(message); }
}

export const COMPOSIO_BASE = 'https://backend.composio.dev/api/v3.1';

export interface RawAccount {
  id: string; toolkit?: { slug?: string }; status?: string; alias?: string | null; word_id?: string | null; created_at?: string | null; user_id?: string | null;
}
export interface RawAuthConfig { id: string; toolkit?: { slug?: string }; is_composio_managed?: boolean; status?: string }
export interface ComposioClient {
  listConnectedAccounts(toolkits?: string[]): Promise<RawAccount[]>;
  listAuthConfigs(toolkit: string): Promise<RawAuthConfig[]>;
  createManagedAuthConfig(toolkit: string): Promise<string>;
  createConnectLink(o: { authConfigId: string; userId: string; callbackUrl: string }): Promise<{ redirectUrl: string; connectedAccountId: string }>;
  getConnectedAccount(id: string): Promise<RawAccount>;
  deleteConnectedAccount(id: string): Promise<void>;
  /** timeoutMs: lệnh chạy lâu (vd đăng Reel chờ Instagram xử lý video) cần chờ lâu hơn mặc định 30 giây. */
  execute(slug: string, args: Record<string, unknown>, opts: { connectedAccountId: string; userId?: string; timeoutMs?: number }): Promise<unknown>;
  /**
   * Đưa file lên kho file của Composio để truyền vào tham số kiểu file của một tool (vd video_file của INSTAGRAM_POST_IG_USER_MEDIA).
   * Hai bước như SDK của Composio: xin URL tải lên (/files/upload/request) rồi PUT nội dung. Trả đúng object tool cần: {name, mimetype, s3key}.
   */
  uploadFile(o: { toolkit: string; tool: string; name: string; mimetype: string; bytes: Uint8Array; timeoutMs?: number }): Promise<{ name: string; mimetype: string; s3key: string }>;
  /** Gọi thẳng API của nền tảng bằng kết nối đã nối (vd Graph API của Meta). `data` là JSON nền tảng trả về, `status` là mã HTTP của nền tảng. */
  proxy(o: { connectedAccountId: string; endpoint: string; method: 'GET' | 'POST' | 'DELETE'; userId?: string }): Promise<{ status: number; data: unknown }>;
}
export interface ComposioOpts { apiKey: string; fetch?: typeof fetch; timeoutMs?: number; baseUrl?: string }

const AUTH_MSG = 'API key Composio không hợp lệ hoặc đã bị thu hồi.';
const NET_MSG = 'Không kết nối được Composio.';

export function createComposio(opts: ComposioOpts): ComposioClient {
  const f = opts.fetch ?? fetch;
  const timeout = opts.timeoutMs ?? 30_000;
  const base = (opts.baseUrl ?? COMPOSIO_BASE).replace(/\/+$/, '');
  const authHeader = opts.apiKey.startsWith('uak_') ? 'x-user-api-key' : 'x-api-key';

  async function call(path: string, init: RequestInit = {}, ms = timeout): Promise<any> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    let res: Response;
    try {
      res = await f(`${base}${path}`, {
        ...init, signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', [authHeader]: opts.apiKey },
      });
    } catch { throw new ComposioError(NET_MSG, 'network'); } finally { clearTimeout(timer); }
    if (res.status === 401 || res.status === 403) throw new ComposioError(AUTH_MSG, 'auth');
    if (res.status === 429) throw new ComposioError('Composio báo quá nhiều yêu cầu, thử lại sau ít phút.', 'rate');
    let text: string;
    try { text = await res.text(); } catch { throw new ComposioError(NET_MSG, 'network'); }
    if (!res.ok) {
      // Kèm thông điệp lỗi của Composio (đã cắt ngắn) để biết sai ở đâu; không chứa khoá.
      let detail = '';
      try { const j = JSON.parse(text); detail = String(j?.error?.message ?? j?.message ?? j?.error ?? '').trim(); } catch { /* bỏ */ }
      throw new ComposioError(`Composio trả lỗi (${res.status})${detail ? `: ${detail.slice(0, 300)}` : '.'}`, 'http');
    }
    if (!text.trim()) return {};
    try { return JSON.parse(text); } catch { throw new ComposioError('Composio trả dữ liệu không đọc được.', 'parse'); }
  }

  return {
    async listConnectedAccounts(toolkits) {
      const out: RawAccount[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 20; page++) {
        const q = new URLSearchParams({ limit: '100' });
        if (toolkits?.length) q.set('toolkit_slugs', toolkits.join(','));
        if (cursor) q.set('cursor', cursor);
        const r = await call(`/connected_accounts?${q}`);
        if (!r || !Array.isArray(r.items)) throw new ComposioError('Composio trả dữ liệu không đọc được.', 'parse');
        out.push(...r.items);
        cursor = r.next_cursor || undefined;
        if (!cursor) break;
      }
      return out;
    },
    async listAuthConfigs(toolkit) {
      const q = new URLSearchParams({ toolkit_slug: toolkit, limit: '100' });
      const r = await call(`/auth_configs?${q}`);
      if (!r || !Array.isArray(r.items)) throw new ComposioError('Composio trả dữ liệu không đọc được.', 'parse');
      // Lọc lại phía mình: không chắc API lọc theo toolkit_slug.
      return (r.items as RawAuthConfig[]).filter((c) => (c.toolkit?.slug ?? toolkit).toLowerCase() === toolkit);
    },
    async createManagedAuthConfig(toolkit) {
      const r = await call('/auth_configs', { method: 'POST', body: JSON.stringify({ toolkit: { slug: toolkit }, auth_config: { type: 'use_composio_managed_auth' } }) });
      const id = r?.auth_config?.id;
      if (typeof id !== 'string' || !id) throw new ComposioError('Composio trả dữ liệu không đọc được.', 'parse');
      return id;
    },
    async createConnectLink(o) {
      const r = await call('/connected_accounts/link', { method: 'POST', body: JSON.stringify({ auth_config_id: o.authConfigId, user_id: o.userId, callback_url: o.callbackUrl }) });
      if (typeof r?.redirect_url !== 'string' || typeof r?.connected_account_id !== 'string') throw new ComposioError('Composio trả dữ liệu không đọc được.', 'parse');
      return { redirectUrl: r.redirect_url, connectedAccountId: r.connected_account_id };
    },
    async getConnectedAccount(id) {
      const r = await call(`/connected_accounts/${encodeURIComponent(id)}`);
      if (!r || typeof r.id !== 'string') throw new ComposioError('Composio trả dữ liệu không đọc được.', 'parse');
      return r;
    },
    async deleteConnectedAccount(id) {
      await call(`/connected_accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async execute(slug, args, o) {
      const body: Record<string, unknown> = { connected_account_id: o.connectedAccountId, arguments: args };
      if (o.userId) body.user_id = o.userId;
      const r = await call(`/tools/execute/${encodeURIComponent(slug)}`, { method: 'POST', body: JSON.stringify(body) }, o.timeoutMs ?? timeout);
      if (!r || typeof r !== 'object') throw new ComposioError('Composio trả dữ liệu không đọc được.', 'parse');
      if (r.successful === false) throw new ComposioError(String(r.error ?? 'Tool báo lỗi.').slice(0, 300), 'tool');
      return r.data;
    },
    async uploadFile(o) {
      const md5 = createHash('md5').update(o.bytes).digest('hex');
      const r = await call('/files/upload/request', {
        method: 'POST', body: JSON.stringify({ toolkit_slug: o.toolkit, tool_slug: o.tool, filename: o.name, mimetype: o.mimetype, md5 }),
      });
      const key = r?.key;
      const url = r?.new_presigned_url ?? r?.newPresignedUrl ?? r?.presigned_url;
      if (typeof key !== 'string' || !key || typeof url !== 'string' || !/^https:\/\//.test(url)) throw new ComposioError('Composio không cấp được chỗ tải file lên.', 'parse');
      // URL đã ký sẵn: không gửi khoá Composio sang kho file.
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? 10 * 60_000);
      let res: Response;
      try {
        res = await f(url, { method: 'PUT', body: o.bytes as unknown as BodyInit, signal: ctl.signal, headers: { 'Content-Type': o.mimetype, 'Content-Length': String(o.bytes.byteLength) } });
      } catch { throw new ComposioError('Tải file lên Composio bị ngắt (mạng chậm hoặc file quá lớn).', 'network'); } finally { clearTimeout(timer); }
      if (!res.ok) throw new ComposioError(`Tải file lên Composio lỗi (${res.status}).`, 'http');
      return { name: o.name, mimetype: o.mimetype, s3key: key };
    },
    async proxy(o) {
      const body: Record<string, unknown> = { connected_account_id: o.connectedAccountId, endpoint: o.endpoint, method: o.method };
      if (o.userId) body.user_id = o.userId;
      const r = await call('/tools/execute/proxy', { method: 'POST', body: JSON.stringify(body) });
      if (!r || typeof r !== 'object') throw new ComposioError('Composio trả dữ liệu không đọc được.', 'parse');
      return { status: typeof r.status === 'number' ? r.status : 200, data: r.data ?? null };
    },
  };
}
