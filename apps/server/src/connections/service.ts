// Dịch vụ Kết nối: tạo/kiểm/đăng nhập OAuth, và "hub" phục vụ tool của mọi kết nối qua MCP aios (docs/KET-NOI.md).
import {
  CONNECTION_PERM_LABELS, TOOL_CLASS_LABELS, actionClass, bearerValue, hubToolName, nameFromUrl, permAllows,
  type Connection, type ConnectionCreateInput, type ConnectionSaveResult, type ConnectionsOverview, type ConnectionTool,
  type ConnectionUpdateInput, type ConnectionCall, type ConnectorAuthType, type ConnectorTemplate, type ProbeResult, type ToolClass,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { linkStatus } from '../mcp/genbot-link.js';
import { CATALOG, findConnector, matchCatalogUrl } from './catalog.js';
import { checkEmail, dispatchEmail, emailTool } from './email.js';
import {
  McpHttpError, type BeginSignInInput, type CallToolResult, type ListToolsResult, type McpClientPool, type McpTarget, type NetDeps, type OAuthBlob, type PendingAuth,
  type ProbeFn, type RemoteTool,
} from './net-types.js';
import { classOf, ConnectionStore, type Row, type Secrets } from './store.js';

export class ConnectionsError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 500 | 502 = 400) { super(message); }
}

export interface OAuthDeps {
  beginSignIn(input: BeginSignInInput, deps: NetDeps): Promise<{ authorizeUrl: string; pending: PendingAuth }>;
  finishSignIn(pending: PendingAuth, code: string, deps: NetDeps): Promise<OAuthBlob>;
  refreshToken(blob: OAuthBlob, deps: NetDeps): Promise<OAuthBlob>;
  needsRefresh(blob: OAuthBlob, now: number): boolean;
}

export interface Deps {
  pool?: McpClientPool;
  probe?: ProbeFn;
  oauth?: OAuthDeps;
  cipher?: Cipher;
  /** epoch ms */
  now?: () => number;
}

export interface HubToolDef { name: string; description: string; inputSchema: Record<string, unknown> }
export interface HubResult { content: unknown[]; isError: boolean }

const PENDING_TTL = 10 * 60_000;
const MAX_TEXT = 60_000;
const RANK: Record<ToolClass, number> = { read: 0, write: 1, danger: 2 };

export function loopbackBase(raw: string | undefined): string {
  const fallback = `http://127.0.0.1:${process.env.AIOS_PORT || 4580}`;
  if (!raw) return fallback;
  try {
    const u = new URL(raw);
    if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return u.origin;
  } catch { /* rơi xuống mặc định */ }
  return fallback;
}

/** Rút gọn lỗi mạng thành câu tiếng Việt ngắn (theo classify_error của Javis). */
export function classifyError(e: unknown, ctx: { authType?: ConnectorAuthType; command?: string | null } = {}): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (e instanceof McpHttpError) {
    if (e.status === 401 || e.status === 403) {
      if (ctx.authType === 'oauth') return 'Hết phiên đăng nhập. Bấm Đăng nhập lại.';
      if (ctx.authType === 'apikey') return 'Key bị từ chối (401/403). Kiểm tra lại key hoặc quyền của key.';
      return 'Máy chủ từ chối truy cập (401/403). Có thể cần API key hoặc đăng nhập.';
    }
    if (e.status === 404) return 'Không tìm thấy máy chủ (404). Kiểm tra lại link.';
    if (e.status === 429) return 'Dịch vụ giới hạn tốc độ (429). Thử lại sau ít phút.';
    if (e.status >= 500) return `Dịch vụ đang lỗi (${e.status}). Thử lại sau.`;
    return `Máy chủ trả lỗi ${e.status}.`;
  }
  if (/timeout|timed out|abort/i.test(msg)) return 'Hết thời gian chờ: dịch vụ không trả lời.';
  if (/ENOTFOUND|getaddrinfo/i.test(msg)) return 'Không tìm thấy tên miền. Kiểm tra lại link hoặc mạng.';
  if (/ECONNREFUSED|fetch failed|ECONNRESET/i.test(msg)) return 'Không kết nối được tới máy chủ.';
  if (/ENOENT|not found|command not found/i.test(msg) && ctx.command) return `Không chạy được lệnh "${ctx.command}". Kiểm tra đã cài Node.js (npx) chưa.`;
  return msg.replace(/\s+/g, ' ').slice(0, 200) || 'Lỗi không rõ.';
}

/** Hành động bên trong tool cổng (vd GMAIL_FETCH_EMAILS): xét theo động từ, không theo danh từ (xem actionClass). */
function innerClass(slug: string): ToolClass {
  return actionClass(slug);
}

const isAuthErr = (e: unknown) => e instanceof McpHttpError && (e.status === 401 || e.status === 403);

interface Pending { id: string; pending: PendingAuth; at: number }

export class ConnectionsService {
  readonly store: ConnectionsStoreLike;
  private cipher: Cipher | null;
  private now: () => number;
  private _pool: McpClientPool | null;
  private pendings = new Map<string, Pending>();

  constructor(readonly ctx: ServerContext, private deps: Deps = {}) {
    this.cipher = deps.cipher ?? null;
    this.now = deps.now ?? Date.now;
    this._pool = deps.pool ?? null;
    this.store = new ConnectionStore(ctx.db, () => (this.cipher ??= createCipher()), () => new Date(this.now()));
  }

  // ---------- phụ thuộc mạng (nạp lười để test chạy bằng bản giả) ----------
  private async pool(): Promise<McpClientPool> {
    return (this._pool ??= (await import('./mcp-client.js')).createMcpPool());
  }
  private async probeFn(): Promise<ProbeFn> {
    return this.deps.probe ?? (await import('./probe.js')).probeMcp;
  }
  private async oauthApi(): Promise<OAuthDeps> {
    if (this.deps.oauth) return this.deps.oauth;
    const m = await import('./oauth.js');
    return { beginSignIn: m.beginSignIn, finishSignIn: m.finishSignIn, refreshToken: m.refreshToken, needsRefresh: m.needsRefresh };
  }
  private async closePool(id: string): Promise<void> {
    try { await this._pool?.close(id); } catch { /* bỏ qua */ }
  }
  async closeAll(): Promise<void> {
    try { await this._pool?.closeAll(); } catch { /* bỏ qua */ }
  }

  // ---------- đọc ----------
  catalog(): ConnectorTemplate[] { return CATALOG; }

  overview(): ConnectionsOverview {
    let linked: boolean | null = null;
    try { linked = linkStatus(this.ctx).registered; } catch { /* chưa biết */ }
    return { connections: this.store.rows().map((r) => this.store.toConnection(r)), genbotLinked: linked };
  }

  list(): Connection[] { return this.store.rows().map((r) => this.store.toConnection(r)); }
  get(id: string): Connection { return this.store.toConnection(this.need(id)); }

  private need(id: string): Row {
    const r = this.store.row(id);
    if (!r) throw new ConnectionsError('Không thấy kết nối này.', 404);
    return r;
  }

  async probe(url: string, key?: string): Promise<ProbeResult> {
    if (!/^https?:\/\//i.test(url.trim())) throw new ConnectionsError('Link phải bắt đầu bằng http:// hoặc https://.');
    return (await this.probeFn())(url.trim(), key || undefined);
  }

  tools(id: string): ConnectionTool[] {
    const r = this.need(id);
    const tpl = findConnector(r.connector_id);
    const blocked = new Set(this.parseBlocked(r));
    return this.store.tools(r).map((t) => ({
      name: t.name, hubName: hubToolName(r.slug, t.name), title: t.title ?? t.annotations?.title, description: t.description,
      cls: classOf(tpl, t), allowed: this.store.isListed(r, t), blocked: blocked.has(t.name),
    }));
  }
  calls(id: string): ConnectionCall[] {
    this.need(id);
    return this.store.calls(id, 100);
  }
  private parseBlocked(r: Row): string[] {
    try { return JSON.parse(r.blocked_json) as string[]; } catch { return []; }
  }

  // ---------- dựng đích gọi ----------
  private targetOf(key: string, p: { tpl?: ConnectorTemplate; transport: 'http' | 'stdio'; url?: string | null; command?: string | null; args?: string[]; secrets: Secrets; accessToken?: string }): McpTarget {
    if (p.transport === 'stdio') {
      const env: Record<string, string> = {};
      for (const f of p.tpl?.auth.fields ?? []) {
        const v = p.secrets.fields[f.key];
        if (f.env && v) env[f.env] = v;
      }
      Object.assign(env, p.secrets.env);
      return { key, transport: 'stdio', command: p.command ?? '', args: p.args ?? [], env };
    }
    const headers: Record<string, string> = {};
    for (const f of p.tpl?.auth.fields ?? []) {
      const v = p.secrets.fields[f.key]?.trim();
      if (!f.header || !v) continue;
      const i = f.header.indexOf(':');
      if (i <= 0) continue;
      const val = f.header.slice(i + 1).trim().replaceAll(`{${f.key}}`, v);
      headers[f.header.slice(0, i).trim()] = val.replace(/^Bearer\s+Bearer\s+/i, 'Bearer ');
    }
    Object.assign(headers, p.secrets.headers);
    if (p.secrets.apiKey) headers.Authorization = bearerValue(p.secrets.apiKey);
    if (p.accessToken) headers.Authorization = `Bearer ${p.accessToken}`;
    return { key, transport: 'http', url: p.url ?? '', headers };
  }

  private rowTarget(r: Row): McpTarget {
    if (r.transport === 'email') throw new ConnectionsError('Email không phải máy chủ MCP.');
    return this.targetOf(r.id, {
      tpl: findConnector(r.connector_id), transport: r.transport, url: r.url, command: r.command, args: JSON.parse(r.args_json) as string[],
      secrets: this.store.secrets(r), accessToken: r.auth_type === 'oauth' ? this.store.oauth(r)?.accessToken : undefined,
    });
  }

  /** Làm mới token OAuth nếu sắp hết hạn. Lỗi thì giữ nguyên (lần gọi sẽ báo). */
  private async ensureFresh(r: Row): Promise<Row> {
    if (r.auth_type !== 'oauth') return r;
    const blob = this.store.oauth(r);
    if (!blob) return r;
    const api = await this.oauthApi();
    if (!api.needsRefresh(blob, this.now())) return r;
    return (await this.refresh(r, blob)) ?? r;
  }

  private async refresh(r: Row, blob: OAuthBlob | null = this.store.oauth(r)): Promise<Row | null> {
    if (!blob?.refreshToken) return null;
    try {
      const nb = await (await this.oauthApi()).refreshToken(blob, {});
      const nr = this.store.patch(r.id, { oauth_enc: this.store.encryptOAuth(nb), expires_at: nb.expiresAt ? new Date(nb.expiresAt).toISOString() : null });
      await this.closePool(r.id);
      return nr;
    } catch (e) {
      this.ctx.log(`connections: làm mới token ${r.slug} lỗi: ${classifyError(e)}`);
      return null;
    }
  }

  /** Chạy fn với đích hiện tại; gặp 401/403 trên OAuth thì làm mới token một lần rồi thử lại. */
  private async withAuth<T>(r0: Row, fn: (t: McpTarget) => Promise<T>): Promise<T> {
    const r = await this.ensureFresh(r0);
    try {
      return await fn(this.rowTarget(r));
    } catch (e) {
      if (isAuthErr(e) && r.auth_type === 'oauth') {
        const nr = await this.refresh(this.store.row(r.id) ?? r);
        if (nr) return fn(this.rowTarget(nr));
      }
      throw e;
    }
  }

  /** Mẫu có checkTool: gọi thử tool chỉ đọc đó; trả lỗi (isError) thì coi như key sai. */
  private async checkKey(tpl: ConnectorTemplate | undefined, call: (name: string) => Promise<CallToolResult>): Promise<void> {
    if (!tpl?.checkTool) return;
    const res = await call(tpl.checkTool);
    if (!res.isError) return;
    const text = (res.content ?? [])
      .map((c) => (c && typeof c === 'object' && 'text' in c ? String((c as { text: unknown }).text) : ''))
      .join(' ').replace(/\s+/g, ' ').trim().slice(0, 160);
    throw new Error(`Key bị từ chối${text ? `: ${text}` : ''}. Kiểm tra lại key.`);
  }

  // ---------- tạo ----------
  async create(input: ConnectionCreateInput): Promise<ConnectionSaveResult> {
    const tpl = input.connectorId
      ? findConnector(input.connectorId)
      : !input.command && !input.apiKey && !Object.keys(input.headers ?? {}).length ? matchCatalogUrl(input.url) : undefined;
    if (input.connectorId && !tpl) throw new ConnectionsError('Không có dịch vụ này trong danh mục.');

    const transport = tpl ? tpl.transport : (input.transport ?? (input.command ? 'stdio' : 'http'));
    const url = (tpl ? tpl.url : input.url?.trim()) ?? '';
    const command = (tpl ? tpl.command : input.command?.trim()) ?? '';
    const args = (tpl ? tpl.args : input.args) ?? [];
    if (transport === 'http' && !/^https?:\/\/\S+$/i.test(url)) throw new ConnectionsError('Cần link máy chủ MCP bắt đầu bằng http:// hoặc https://.');
    if (transport === 'stdio' && !command) throw new ConnectionsError('Cần lệnh để chạy máy chủ (vd npx).');

    const secrets: Secrets = { fields: {}, headers: input.headers ?? {}, env: input.env ?? {}, ...(input.apiKey ? { apiKey: input.apiKey } : {}) };
    if (tpl) {
      for (const f of tpl.auth.fields ?? []) {
        const raw = input.fields?.[f.key] ?? '';
        if (!raw.trim() && !f.optional) throw new ConnectionsError(`Thiếu "${f.label}".`);
        if (raw.trim()) secrets.fields[f.key] = f.key === 'password' ? raw : raw.trim();
      }
    }

    // Rocket AI đã nối ở Marketing: dùng lại token đó, chủ không phải dán lại.
    if (tpl?.id === 'rocket' && !secrets.fields.token) {
      const t = this.marketingRocketToken();
      if (!t) throw new ConnectionsError('Chưa có token Rocket AI: dán token, hoặc nối Rocket ở Marketing › Kết nối dịch vụ trước.');
      secrets.fields.token = t;
    }
    if (tpl?.id === 'shopify' && !secrets.fields.access_token && !(secrets.fields.client_id && secrets.fields.client_secret)) {
      throw new ConnectionsError('Nhập Admin API Access Token hoặc cả Client ID và Client Secret của Shopify.');
    }

    let authType: ConnectorAuthType = tpl ? tpl.auth.type : 'none';
    let probedName = '';
    if (!tpl && transport === 'http') {
      if (Object.keys(secrets.headers).length || secrets.apiKey) authType = 'apikey';
      else {
        const p = await (await this.probeFn())(url);
        probedName = p.name;
        if (p.kind === 'oauth') authType = 'oauth';
        else if (p.kind === 'key') throw new ConnectionsError('Máy chủ cần API key: dán key vào ô API key.');
      }
    }

    const name = input.name?.trim() || tpl?.name || probedName || nameFromUrl(url) || (command ? command : '') || 'Kết nối';
    const perm = input.perm ?? tpl?.defaultPerm ?? 'readonly';
    const id = this.store.newId();
    const base = {
      id, connector_id: tpl?.id ?? null, name, account_label: null as string | null, slug: this.store.uniqueSlug(name), transport,
      url: transport === 'http' ? url : null, command: transport === 'stdio' ? command : null, args_json: JSON.stringify(args),
      auth_type: authType, secret_enc: this.store.encryptSecrets(secrets), oauth_enc: null as string | null, perm,
      enabled: 1, is_default: tpl && !this.store.hasConnector(tpl.id) ? 1 : 0, blocked_json: '[]',
      expires_at: null as string | null, tools_json: '[]',
    };

    if (authType === 'oauth') {
      const { authorizeUrl, pending } = await this.startPending(url, perm, tpl, loopbackBase(input.redirectBase), null);
      const row = this.store.insert({ ...base, status: 'needs_signin', last_error: null, checked_at: null });
      this.pendings.set(pending.state, { id, pending, at: this.now() });
      return { connection: this.store.toConnection(row), signInUrl: authorizeUrl, message: `Mở trang đăng nhập ${name} để hoàn tất kết nối.` };
    }

    // Kiểm ngay; lỗi thì không lưu.
    let res: ListToolsResult & { message?: string };
    try {
      if (transport === 'email') {
        res = await checkEmail(base.connector_id, secrets.fields);
      } else {
        const target = this.targetOf(id, { tpl, transport, url, command, args, secrets });
        res = await (await this.pool()).listTools(target);
        await this.checkKey(tpl, (name) => this.pool().then((pl) => pl.callTool(target, name, {})));
      }
    } catch (e) {
      await this.closePool(id);
      throw new ConnectionsError(classifyError(e, { authType, command }));
    }
    const row = this.store.insert({
      ...base, status: 'ok', last_error: null, checked_at: new Date(this.now()).toISOString(), tools_json: JSON.stringify(res.tools),
      account_label: res.serverName && res.serverName.toLowerCase() !== name.toLowerCase() ? res.serverName : null,
    });
    return { connection: this.store.toConnection(row), signInUrl: null, message: res.message ?? `Đã nối ${name}: ${res.tools.length} công cụ.` };
  }

  /** Token Rocket AI mà Marketing đã lưu (bảng settings, mã hoá cùng khoá). null nếu chưa có. */
  private marketingRocketToken(): string | null {
    const enc = (this.ctx.db.prepare("SELECT value FROM settings WHERE key = 'marketing.rocket.token'").get() as { value: string } | undefined)?.value;
    if (!enc) return null;
    try { return (this.cipher ??= createCipher()).decrypt(enc); } catch { return null; }
  }

  // ---------- OAuth ----------
  private async startPending(url: string, perm: Row['perm'], tpl: ConnectorTemplate | undefined, base: string, existing: OAuthBlob | null) {
    try {
      return await (await this.oauthApi()).beginSignIn({ url, redirectUri: `${base}/api/connections/oauth/callback`, perm, existing, scopes: tpl?.auth.scopes }, {});
    } catch (e) {
      throw new ConnectionsError(`Không mở được trang đăng nhập: ${classifyError(e)}`);
    }
  }

  async beginSignIn(id: string, redirectBase?: string): Promise<{ url: string }> {
    const r = this.need(id);
    if (r.auth_type !== 'oauth' || !r.url) throw new ConnectionsError('Kết nối này không dùng đăng nhập OAuth.');
    const { authorizeUrl, pending } = await this.startPending(r.url, r.perm, findConnector(r.connector_id), loopbackBase(redirectBase), this.store.oauth(r));
    this.pendings.set(pending.state, { id, pending, at: this.now() });
    return { url: authorizeUrl };
  }

  async finishOAuth(state: string, code: string, error?: string): Promise<{ id: string; ok: boolean; message: string }> {
    for (const [k, v] of this.pendings) if (this.now() - v.at > PENDING_TTL) this.pendings.delete(k);
    const p = this.pendings.get(state);
    if (!p) return { id: '', ok: false, message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Mở lại từ AIOS › Kết nối.' };
    this.pendings.delete(state);
    const r = this.store.row(p.id);
    if (!r) return { id: p.id, ok: false, message: 'Kết nối đã bị xoá.' };
    if (error) return { id: p.id, ok: false, message: `Dịch vụ không cho đăng nhập: ${error.slice(0, 200)}` };
    if (!code) return { id: p.id, ok: false, message: 'Thiếu mã đăng nhập từ dịch vụ.' };
    try {
      const blob = await (await this.oauthApi()).finishSignIn(p.pending, code, {});
      this.store.patch(p.id, { oauth_enc: this.store.encryptOAuth(blob), expires_at: blob.expiresAt ? new Date(blob.expiresAt).toISOString() : null });
      await this.closePool(p.id);
    } catch (e) {
      const msg = classifyError(e);
      this.store.patch(p.id, { status: 'needs_signin', last_error: msg });
      return { id: p.id, ok: false, message: `Đăng nhập chưa xong: ${msg}` };
    }
    const t = await this.test(p.id);
    return { id: p.id, ok: t.connection.status === 'ok', message: t.message };
  }

  // ---------- kiểm tra ----------
  async test(id: string): Promise<{ connection: Connection; message: string }> {
    const r = this.need(id);
    const at = new Date(this.now()).toISOString();
    try {
      let res: ListToolsResult & { message?: string };
      if (r.transport === 'email') {
        res = await checkEmail(r.connector_id, this.store.secrets(r).fields);
      } else {
        const pool = await this.pool();
        res = await this.withAuth(r, (t) => pool.listTools(t));
        await this.checkKey(findConnector(r.connector_id), (name) => this.withAuth(r, (t) => pool.callTool(t, name, {})));
      }
      const cur = this.store.row(id)!;
      const label = res.serverName && res.serverName.toLowerCase() !== cur.name.toLowerCase() ? res.serverName : cur.account_label;
      const nr = this.store.patch(id, { status: 'ok', last_error: null, checked_at: at, tools_json: JSON.stringify(res.tools), account_label: label });
      return { connection: this.store.toConnection(nr), message: res.message ?? `Đang chạy: ${res.tools.length} công cụ.` };
    } catch (e) {
      const cur = this.store.row(id) ?? r;
      const msg = classifyError(e, { authType: cur.auth_type, command: cur.command });
      const status = isAuthErr(e) && cur.auth_type === 'oauth' ? 'needs_signin' : 'error';
      const nr = this.store.patch(id, { status, last_error: msg, checked_at: at });
      await this.closePool(id);
      return { connection: this.store.toConnection(nr), message: msg };
    }
  }

  // ---------- sửa / xoá ----------
  async update(id: string, input: ConnectionUpdateInput): Promise<Connection> {
    const r = this.need(id);
    const tpl = findConnector(r.connector_id);
    const p: Partial<Row> = {};
    let retest = false;
    if (input.name !== undefined) p.name = input.name;
    if (input.perm !== undefined) p.perm = input.perm;
    if (input.blockedTools !== undefined) p.blocked_json = JSON.stringify([...new Set(input.blockedTools)]);
    if (input.enabled !== undefined) {
      p.enabled = input.enabled ? 1 : 0;
      if (!input.enabled) await this.closePool(id);
      else retest = true;
    }
    if (!tpl) {
      if (input.url !== undefined && r.transport === 'http') {
        if (!/^https?:\/\/\S+$/i.test(input.url)) throw new ConnectionsError('Link phải bắt đầu bằng http:// hoặc https://.');
        p.url = input.url;
        retest = true;
      }
      if (input.command !== undefined && r.transport === 'stdio') { p.command = input.command; retest = true; }
      if (input.args !== undefined) { p.args_json = JSON.stringify(input.args); retest = true; }
    }
    if (input.fields || input.headers || input.env || input.apiKey !== undefined) {
      const s = this.store.secrets(r);
      if (r.connector_id === 'smtp' && input.fields?.host?.trim() && input.fields.host.trim() !== s.fields.host && !input.fields.password?.trim()) {
        throw new ConnectionsError('Khi đổi máy chủ SMTP, cần nhập lại mật khẩu.');
      }
      for (const [k, v] of Object.entries(input.fields ?? {})) {
        if (!tpl?.auth.fields?.some((f) => f.key === k)) continue;
        if (v.trim()) s.fields[k] = k === 'password' ? v : v.trim();
      }
      if (!tpl && input.apiKey !== undefined && r.transport === 'http') {
        const k = input.apiKey.trim();
        if (k) {
          s.apiKey = k;
          if (r.auth_type === 'none') p.auth_type = 'apikey';
        } else {
          delete s.apiKey;
        }
      }
      if (input.headers) {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(input.headers)) {
          const trimmed = v.trim();
          if (trimmed) next[k] = trimmed;
          else if (s.headers[k]) next[k] = s.headers[k]!;
        }
        s.headers = next;
        if (!tpl && r.transport === 'http' && Object.keys(next).length > 0 && r.auth_type === 'none') p.auth_type = 'apikey';
      }
      if (input.env) {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(input.env)) {
          const trimmed = v.trim();
          if (trimmed) next[k] = trimmed;
          else if (s.env[k]) next[k] = s.env[k]!;
        }
        s.env = next;
      }
      if (!tpl && r.transport === 'http' && r.auth_type === 'apikey' && !s.apiKey && !Object.keys(s.headers).length) {
        p.auth_type = 'none';
      }
      p.secret_enc = this.store.encryptSecrets(s);
      retest = true;
      if (r.transport === 'email') {
        try {
          const result = await checkEmail(r.connector_id, s.fields);
          p.account_label = result.serverName;
          p.checked_at = new Date(this.now()).toISOString();
          p.status = 'ok';
          p.last_error = null;
          retest = false;
        } catch (e) {
          throw new ConnectionsError(classifyError(e));
        }
      }
    }
    this.store.patch(id, p);
    if (input.isDefault === true) this.store.setDefault(id);
    if (retest) await this.closePool(id);
    if (retest && (input.enabled ?? !!r.enabled)) return (await this.test(id)).connection;
    return this.store.toConnection(this.store.row(id)!);
  }

  async remove(id: string): Promise<void> {
    this.need(id);
    await this.closePool(id);
    for (const [k, v] of this.pendings) if (v.id === id) this.pendings.delete(k);
    this.store.remove(id);
  }

  // ---------- hub ----------
  /** hubName → (kết nối, tool) cho mọi tool đã lưu của kết nối bật. Trùng tên thì giữ cái đầu. */
  private index(): Map<string, { r: Row; t: RemoteTool }> {
    const m = new Map<string, { r: Row; t: RemoteTool }>();
    for (const r of this.store.rows()) {
      if (!r.enabled) continue;
      for (const t of this.store.tools(r)) {
        const n = hubToolName(r.slug, t.name);
        if (!m.has(n)) m.set(n, { r, t });
      }
    }
    return m;
  }

  hubToolList(): HubToolDef[] {
    const out: HubToolDef[] = [];
    for (const [name, { r, t }] of this.index()) {
      if (!this.store.isListed(r, t)) continue;
      const who = r.account_label ? `${r.name} · ${r.account_label}` : r.name;
      out.push({ name, description: `[${who}] ${t.description ?? t.title ?? t.name}`.slice(0, 1000), inputSchema: t.inputSchema ?? { type: 'object' } });
    }
    return out;
  }

  /** Nhóm của một lần gọi: tool "cổng" (argRules) lấy nhóm nặng nhất trong các hành động bên trong. */
  private callClass(r: Row, t: RemoteTool, args: unknown): ToolClass {
    const tpl = findConnector(r.connector_id);
    const rule = tpl?.argRules?.find((x) => x.tool === t.name);
    if (rule) {
      const items = (args as Record<string, unknown> | null)?.[rule.items];
      if (Array.isArray(items) && items.length) {
        let worst: ToolClass = 'read';
        for (const it of items) {
          const k = (it as Record<string, unknown> | null)?.[rule.key];
          const c: ToolClass = typeof k === 'string' && k ? innerClass(k) : 'danger';
          if (RANK[c] > RANK[worst]) worst = c;
        }
        return worst;
      }
    }
    return classOf(tpl, t);
  }

  /** null = không phải tool của hub (để giao thức báo "không có công cụ"). */
  async callHubTool(hubName: string, args: unknown, by: string): Promise<HubResult | null> {
    const hit = this.index().get(hubName);
    if (!hit) return null;
    return this.call(hit.r, hit.t, args, by);
  }

  canSendEmail(id: string): boolean {
    const r = this.store.row(id);
    return !!r && r.transport === 'email' && !!r.enabled && this.store.isListed(r, emailTool);
  }

  /** Agent SDK và nút gửi thử chỉ được gọi đúng kết nối email theo ID, không chuyển tiếp tên tool tuỳ ý. */
  async sendEmail(id: string, args: unknown, by: string) {
    const r = this.need(id);
    if (r.transport !== 'email') throw new ConnectionsError('Không phải kết nối email.');
    const result = await this.call(r, emailTool, args, by);
    if (result.isError) throw new ConnectionsError(firstText(result.content) ?? 'Lỗi gửi email.', 502);
    return { ok: true, duplicate: result.structuredContent?.duplicate === true };
  }

  private async call(r: Row, t: RemoteTool, args: unknown, by: string): Promise<HubResult & { structuredContent?: Awaited<ReturnType<typeof dispatchEmail>> }> {
    const text = (s: string, isError = true): HubResult => ({ content: [{ type: 'text', text: s }], isError });
    const cls = this.callClass(r, t, args);
    const blocked = !r.enabled || !this.store.isListed(r, t);
    if (blocked || !permAllows(r.perm, cls)) {
      this.store.logCall({ connectionId: r.id, tool: t.name, cls, allowed: false, ok: false, error: 'Bị chặn', ms: 0, by });
      return text(`Bị chặn: kết nối "${r.name}" đang ở mức ${CONNECTION_PERM_LABELS[r.perm].label}, công cụ "${t.name}" thuộc nhóm ${TOOL_CLASS_LABELS[cls]}. Chủ đổi quyền ở AIOS › Kết nối.`);
    }
    const started = this.now();
    try {
      let shaped;
      if (r.transport === 'email') {
        const sent = await dispatchEmail(this.ctx.db, r, this.store.secrets(r).fields, args, by, started);
        shaped = { ...text(JSON.stringify(sent), false), structuredContent: sent };
      } else {
        const pool = await this.pool();
        shaped = shapeResult(await this.withAuth(r, (tg) => pool.callTool(tg, t.name, args ?? {})));
      }
      this.store.logCall({ connectionId: r.id, tool: t.name, cls, allowed: true, ok: !shaped.isError, error: shaped.isError ? firstText(shaped.content) : null, ms: this.now() - started, by });
      return shaped;
    } catch (e) {
      const cur = this.store.row(r.id) ?? r;
      const msg = classifyError(e, { authType: cur.auth_type, command: cur.command });
      if (isAuthErr(e) && cur.auth_type === 'oauth') this.store.patch(r.id, { status: 'needs_signin', last_error: msg });
      this.store.logCall({ connectionId: r.id, tool: t.name, cls, allowed: true, ok: false, error: msg, ms: this.now() - started, by });
      return text(`Lỗi khi gọi "${t.name}" của "${r.name}": ${msg}`);
    }
  }

  /** Kiểm sức khoẻ định kỳ: lần lượt từng kết nối bật. Không ném lỗi. */
  async sweep(): Promise<void> {
    for (const r of this.store.rows()) {
      if (!r.enabled) continue;
      if (r.auth_type === 'oauth' && !r.oauth_enc) continue; // đang chờ đăng nhập lần đầu
      try { await this.test(r.id); } catch (e) { this.ctx.log(`connections: sweep ${r.slug} lỗi: ${classifyError(e)}`); }
    }
  }
}

type ConnectionsStoreLike = ConnectionStore;

const firstText = (content: unknown[]): string | null => {
  const c = content.find((x) => (x as { type?: string })?.type === 'text') as { text?: string } | undefined;
  return c?.text?.slice(0, 300) ?? null;
};

/** Rút gọn kết quả: JSON in gọn, tổng chữ tối đa 60.000 ký tự. */
export function shapeResult(res: CallToolResult): HubResult {
  let items = Array.isArray(res.content) ? [...res.content] : [];
  if (!items.length && res.structuredContent !== undefined) items = [{ type: 'text', text: JSON.stringify(res.structuredContent) }];
  const out: unknown[] = [];
  let total = 0;
  let cut = false;
  for (const it of items) {
    const o = it as { type?: string; text?: string };
    if (o?.type !== 'text' || typeof o.text !== 'string') { out.push(it); continue; }
    let s = o.text;
    const tr = s.trim();
    if (tr.startsWith('{') || tr.startsWith('[')) {
      try { s = JSON.stringify(JSON.parse(tr)); } catch { /* giữ nguyên */ }
    }
    const before = total;
    total += s.length;
    if (cut) continue;
    if (total > MAX_TEXT) {
      out.push({ ...o, text: s.slice(0, Math.max(0, MAX_TEXT - before)) });
      cut = true;
    } else out.push({ ...o, text: s });
  }
  if (cut) out.push({ type: 'text', text: `…(đã cắt, kết quả dài ${total} ký tự)` });
  return { content: out, isError: res.isError === true };
}

const services = new WeakMap<ServerContext, ConnectionsService>();
export function getConnectionsService(ctx: ServerContext, deps?: Deps): ConnectionsService {
  let s = services.get(ctx);
  if (!s) { s = new ConnectionsService(ctx, deps); services.set(ctx, s); }
  return s;
}
