import { COMPOSIO_CONNECT_TOOLKITS, COMPOSIO_TOOLKITS, COMPOSIO_TRY_SLUGS, type ComposioAccount, type ComposioConnection, type ComposioConnectResult, type ComposioConnectStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { randomBytes } from 'node:crypto';
import { ComposioError, createComposio, type ComposioClient } from './client.js';

export class ComposioServiceError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 500 | 502 = 400) { super(message); }
}

export interface Deps { fetch?: typeof fetch; cipher?: Cipher; now?: () => Date }

const K_KEY = 'composio.api_key';
const K_LAST4 = 'composio.last4';
const K_CHECKED = 'composio.checked_at';
const K_ERROR = 'composio.last_error';
const K_USER = 'composio.user_id';
const MAX_BYTES = 200_000;

export class ComposioService {
  private cipher: Cipher | null;
  private now: () => Date;
  constructor(readonly ctx: ServerContext, private deps: Deps = {}) {
    this.cipher = deps.cipher ?? null;
    this.now = deps.now ?? (() => new Date());
  }
  private cph(): Cipher { return (this.cipher ??= createCipher()); }
  private get(k: string): string | null {
    return (this.ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as { value: string } | undefined)?.value ?? null;
  }
  private set(k: string, v: string | null) {
    if (v === null) this.ctx.db.prepare('DELETE FROM settings WHERE key = ?').run(k);
    else this.ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
  }

  client(): ComposioClient | null {
    const c = this.get(K_KEY);
    if (!c) return null;
    try { return createComposio({ apiKey: this.cph().decrypt(c), fetch: this.deps.fetch }); } catch { return null; }
  }

  getConnection(): ComposioConnection {
    const c = this.get(K_KEY);
    return { connected: !!c, keyLast4: c ? this.get(K_LAST4) : null, lastCheckedAt: this.get(K_CHECKED), lastError: this.get(K_ERROR) };
  }

  async saveKey(key: string): Promise<ComposioConnection> {
    let enc: string;
    try { enc = this.cph().encrypt(key); } catch (e) { throw new ComposioServiceError((e as Error).message, 500); }
    try {
      await createComposio({ apiKey: key, fetch: this.deps.fetch }).listConnectedAccounts();
    } catch (e) {
      if (e instanceof ComposioError) throw new ComposioServiceError(e.message, 400);
      throw new ComposioServiceError('Không kiểm tra được API key Composio.', 400);
    }
    this.set(K_KEY, enc);
    this.set(K_LAST4, key.slice(-4));
    this.set(K_CHECKED, this.now().toISOString());
    this.set(K_ERROR, null);
    return this.getConnection();
  }

  deleteKey(): ComposioConnection {
    for (const k of [K_KEY, K_LAST4, K_CHECKED, K_ERROR]) this.set(k, null);
    return this.getConnection();
  }

  /** user_id ổn định cho mọi kết nối của app này. */
  userId(): string {
    let u = this.get(K_USER);
    if (!u) { u = `founder-os-${randomBytes(6).toString('hex')}`; this.set(K_USER, u); }
    return u;
  }

  private pending = new Map<string, { toolkit: string; startedAt: number }>();

  async startConnect(toolkit: string, origin: string): Promise<ComposioConnectResult> {
    if (!(COMPOSIO_CONNECT_TOOLKITS as readonly string[]).includes(toolkit)) throw new ComposioServiceError('Nền tảng này chưa nối được bằng Composio.', 400);
    let host: URL;
    try { host = new URL(origin); } catch { throw new ComposioServiceError('Địa chỉ không hợp lệ.', 400); }
    if (host.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(host.hostname)) throw new ComposioServiceError('Chỉ nối được khi mở app ở 127.0.0.1 hoặc localhost.', 400);
    const client = this.need();
    const stored = this.get(K_KEY);
    if (stored) { try { if (this.cph().decrypt(stored).startsWith('uak_')) throw new ComposioServiceError('Nối tài khoản cần API key dự án (bắt đầu bằng ak_), không dùng key người dùng uak_.', 400); } catch (e) { if (e instanceof ComposioServiceError) throw e; } }
    try {
      const ck = `composio.auth_config.${toolkit}`;
      let authConfigId = this.get(ck);
      if (!authConfigId) {
        const found = (await client.listAuthConfigs(toolkit)).find((c) => c.is_composio_managed !== false && (c.status ?? 'ENABLED') !== 'DISABLED');
        authConfigId = found?.id ?? (await client.createManagedAuthConfig(toolkit));
        this.set(ck, authConfigId);
      }
      const link = await client.createConnectLink({ authConfigId, userId: this.userId(), callbackUrl: `${host.origin}/api/composio/callback` });
      this.pending.set(link.connectedAccountId, { toolkit, startedAt: this.now().getTime() });
      return link;
    } catch (e) { return this.fail(e); }
  }

  async connectStatus(id: string): Promise<ComposioConnectStatus> {
    try {
      const a = await this.need().getConnectedAccount(id);
      return { id, toolkit: this.pending.get(id)?.toolkit ?? (a.toolkit?.slug ? String(a.toolkit.slug).toLowerCase() : null), status: String(a.status ?? 'UNKNOWN').toUpperCase() };
    } catch (e) { return this.fail(e); }
  }

  async disconnect(id: string): Promise<void> {
    try { await this.need().deleteConnectedAccount(id); this.pending.delete(id); } catch (e) { return this.fail(e); }
  }

  private need(): ComposioClient {
    const c = this.client();
    if (!c) throw new ComposioServiceError('Chưa nhập API key Composio.', 400);
    return c;
  }
  private fail(e: unknown): never {
    if (e instanceof ComposioError) {
      if (e.kind === 'auth') this.set(K_ERROR, e.message);
      throw new ComposioServiceError(e.message, e.kind === 'tool' ? 400 : 502);
    }
    throw e;
  }

  async accounts(): Promise<ComposioAccount[]> {
    try {
      const raw = await this.need().listConnectedAccounts();
      this.set(K_CHECKED, this.now().toISOString());
      this.set(K_ERROR, null);
      const rank = (t: string) => { const i = (COMPOSIO_TOOLKITS as readonly string[]).indexOf(t); return i < 0 ? 99 : i; };
      return raw.map((a) => ({
        id: String(a.id), toolkit: String(a.toolkit?.slug ?? 'unknown').toLowerCase(), status: String(a.status ?? 'UNKNOWN'),
        label: a.alias || a.word_id || null, createdAt: a.created_at ?? null,
      })).sort((x, y) => rank(x.toolkit) - rank(y.toolkit) || x.toolkit.localeCompare(y.toolkit));
    } catch (e) { return this.fail(e); }
  }

  /** user_id mà tài khoản được nối dưới đó (tài khoản nối ngoài app có user_id khác). Nhớ trong bộ nhớ. */
  private acctUser = new Map<string, string>();
  async accountUserId(client: ComposioClient, connectedAccountId: string): Promise<string | undefined> {
    const hit = this.acctUser.get(connectedAccountId);
    if (hit) return hit;
    let found: string | undefined;
    try {
      const a = await client.getConnectedAccount(connectedAccountId);
      if (typeof a.user_id === 'string' && a.user_id) found = a.user_id;
    } catch (e) {
      // Khoá hỏng thì báo ngay; lỗi khác (không đọc được tài khoản) thì thử với user_id của app.
      if (e instanceof ComposioError && e.kind === 'auth') throw e;
    }
    if (found) this.acctUser.set(connectedAccountId, found);
    return found ?? this.get(K_USER) ?? undefined;
  }

  /** Thăm dò: chỉ tool đọc trong danh sách cho phép. Trả `data` (cắt ở ~200 KB). */
  async tryTool(slug: string, connectedAccountId: string, args: Record<string, unknown>): Promise<{ data: unknown; truncated: boolean }> {
    if (!(COMPOSIO_TRY_SLUGS as readonly string[]).includes(slug)) throw new ComposioServiceError('Tool này không nằm trong danh sách đọc số đo được phép.', 400);
    try {
      const client = this.need();
      const data = await client.execute(slug, args, { connectedAccountId, userId: await this.accountUserId(client, connectedAccountId) });
      const s = JSON.stringify(data ?? null);
      if (s.length > MAX_BYTES) return { data: { preview: s.slice(0, MAX_BYTES) }, truncated: true };
      return { data: data ?? null, truncated: false };
    } catch (e) { return this.fail(e); }
  }
}

const services = new WeakMap<ServerContext, ComposioService>();
export function getComposioService(ctx: ServerContext, deps?: Deps): ComposioService {
  let s = services.get(ctx);
  if (!s) { s = new ComposioService(ctx, deps); services.set(ctx, s); }
  return s;
}
