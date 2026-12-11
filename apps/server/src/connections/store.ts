// Lưu kết nối: ánh xạ dòng DB ↔ Connection, mã hoá bí mật/token, nhật ký gọi.
import { randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import { classifyTool, permAllows, slugifyConnection, hubToolName, type Connection, type ConnectionCall, type ConnectionPerm, type ConnectionStatus, type ConnectorAuthType, type ToolAnnotations, type ToolClass, type ConnectorTemplate } from '@aios/shared';
import type { Cipher } from '../crypto.js';
import { findConnector } from './catalog.js';
import type { OAuthBlob, RemoteTool } from './net-types.js';
import { sql } from 'kysely';
import { corePgOf } from '../pg/core.js';
import { tableOf } from '../pg/cached-table.js';

export interface Secrets {
  fields: Record<string, string>;
  headers: Record<string, string>;
  env: Record<string, string>;
  /** Custom: một API key dán vào ô duy nhất → Authorization: Bearer. */
  apiKey?: string;
}

export interface Row {
  id: string;
  connector_id: string | null;
  name: string;
  account_label: string | null;
  slug: string;
  transport: 'http' | 'stdio';
  url: string | null;
  command: string | null;
  args_json: string;
  auth_type: ConnectorAuthType;
  secret_enc: string | null;
  oauth_enc: string | null;
  perm: ConnectionPerm;
  enabled: number;
  is_default: number;
  blocked_json: string;
  status: ConnectionStatus;
  last_error: string | null;
  checked_at: string | null;
  tools_json: string;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export const CALL_KEEP = 2000;

const parse = <T>(s: string | null | undefined, d: T): T => {
  try { return s ? (JSON.parse(s) as T) : d; } catch { return d; }
};

/** Phân loại một tool theo mẫu (toolMeta) + chú thích đã lưu + tên. */
export function classOf(tpl: ConnectorTemplate | undefined, tool: { name: string; annotations?: ToolAnnotations }): ToolClass {
  return classifyTool(tool.name, tool.annotations ?? null, tpl?.toolMeta ?? null);
}

export const hasArgRule = (tpl: ConnectorTemplate | undefined, tool: string) => !!tpl?.argRules?.some((r) => r.tool === tool);

export class ConnectionStore {
  constructor(private db: Database.Database, private cipher: () => Cipher, private now: () => Date) {}

  /** Bảng connections trên Postgres, đọc từ bộ nhớ (pg/cached-table.ts). */
  private get t() {
    return tableOf<Row & Record<string, unknown>>(this.db, 'connections', 'id');
  }

  rows(): Row[] {
    return this.t.all().sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1));
  }
  row(id: string): Row | undefined {
    return this.t.get(id);
  }

  tools(r: Row): RemoteTool[] {
    return parse<RemoteTool[]>(r.tools_json, []);
  }

  /** Tool được liệt kê cho bot: quyền cho nhóm tĩnh của nó (hoặc có argRule), và không bị chặn tay. */
  isListed(r: Row, t: RemoteTool): boolean {
    const tpl = findConnector(r.connector_id);
    if (parse<string[]>(r.blocked_json, []).includes(t.name)) return false;
    return hasArgRule(tpl, t.name) || permAllows(r.perm, classOf(tpl, t));
  }

  toConnection(r: Row): Connection {
    const tools = this.tools(r);
    const sec = this.secrets(r);
    const saved = [...Object.entries(sec.fields).filter(([, v]) => v).map(([k]) => k), ...(sec.apiKey ? ['apiKey'] : []), ...Object.keys(sec.headers).map((k) => `header:${k}`), ...Object.keys(sec.env).map((k) => `env:${k}`)];
    return {
      id: r.id, connectorId: r.connector_id, name: r.name, accountLabel: r.account_label, slug: r.slug, transport: r.transport,
      url: r.url, command: r.command, args: parse<string[]>(r.args_json, []), authType: r.auth_type, perm: r.perm,
      enabled: !!r.enabled, isDefault: !!r.is_default, blockedTools: parse<string[]>(r.blocked_json, []),
      status: r.enabled ? r.status : 'disabled', lastError: r.last_error, checkedAt: r.checked_at,
      toolCount: tools.length, allowedCount: tools.filter((t) => this.isListed(r, t)).length,
      expiresAt: r.expires_at, savedFields: saved, createdAt: r.created_at, updatedAt: r.updated_at,
    };
  }

  secrets(r: Row): Secrets {
    if (!r.secret_enc) return { fields: {}, headers: {}, env: {} };
    try {
      const s = JSON.parse(this.cipher().decrypt(r.secret_enc)) as Partial<Secrets>;
      return { fields: s.fields ?? {}, headers: s.headers ?? {}, env: s.env ?? {}, ...(s.apiKey ? { apiKey: s.apiKey } : {}) };
    } catch {
      return { fields: {}, headers: {}, env: {} };
    }
  }
  encryptSecrets(s: Secrets): string | null {
    const empty = !Object.keys(s.fields).length && !Object.keys(s.headers).length && !Object.keys(s.env).length && !s.apiKey;
    return empty ? null : this.cipher().encrypt(JSON.stringify(s));
  }
  oauth(r: Row): OAuthBlob | null {
    if (!r.oauth_enc) return null;
    try { return JSON.parse(this.cipher().decrypt(r.oauth_enc)) as OAuthBlob; } catch { return null; }
  }
  encryptOAuth(b: OAuthBlob): string {
    return this.cipher().encrypt(JSON.stringify(b));
  }

  /** Slug duy nhất: notion, notion_2, notion_3… (giữ trong 24 ký tự). */
  uniqueSlug(name: string, exceptId?: string): string {
    const base = slugifyConnection(name);
    const taken = new Set(this.rows().filter((x) => x.id !== (exceptId ?? '')).map((x) => x.slug));
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
      const suf = `_${n}`;
      const s = `${base.slice(0, 24 - suf.length)}${suf}`;
      if (!taken.has(s)) return s;
    }
  }

  newId(): string {
    return `cn_${randomBytes(6).toString('hex')}`;
  }

  insert(r: Omit<Row, 'created_at' | 'updated_at'>): Row {
    const at = this.now().toISOString();
    if (this.rows().some((x) => x.slug === r.slug)) throw new Error(`Trùng slug kết nối: ${r.slug}`);
    void this.t.insert({ ...r, created_at: at, updated_at: at });
    return this.row(r.id)!;
  }

  /** Cập nhật vài cột; tự đặt updated_at. */
  patch(id: string, p: Partial<Omit<Row, 'id' | 'created_at'>>): Row {
    void this.t.patch(id, { ...p, updated_at: this.now().toISOString() });
    return this.row(id)!;
  }

  remove(id: string): void {
    void this.t.remove(id);
    void corePgOf(this.db).then((pg) => pg.deleteFrom('connection_calls').where('connection_id', '=', id).execute()).catch(() => {});
  }

  /** Đặt một kết nối làm mặc định của mẫu, bỏ cờ ở các kết nối cùng mẫu. */
  setDefault(id: string): void {
    const r = this.row(id);
    if (!r?.connector_id) return;
    for (const x of this.rows()) if (x.connector_id === r.connector_id && x.id !== id && x.is_default) void this.t.patch(x.id, { is_default: 0 });
    void this.t.patch(id, { is_default: 1 });
  }
  hasConnector(connectorId: string): boolean {
    return this.rows().some((x) => x.connector_id === connectorId);
  }

  /** Nhật ký gọi tool: ghi thẳng Postgres theo hàng đợi (giữ thứ tự), không chờ; lỗi chỉ ghi log. Giữ CALL_KEEP dòng mới nhất. */
  logCall(c: { connectionId: string; tool: string; cls: ToolClass; allowed: boolean; ok: boolean; error?: string | null; ms: number; by: string }): Promise<void> {
    const at = this.now().toISOString();
    const write = async () => {
      const pg = await corePgOf(this.db);
      await pg
        .insertInto('connection_calls')
        .values({ connection_id: c.connectionId, tool: c.tool, cls: c.cls, allowed: c.allowed ? 1 : 0, ok: c.ok ? 1 : 0, error: c.error?.slice(0, 500) ?? null, ms: Math.round(c.ms), by: c.by, at })
        .execute();
      await sql`DELETE FROM connection_calls WHERE connection_id = ${c.connectionId} AND id <= COALESCE((SELECT id FROM connection_calls WHERE connection_id = ${c.connectionId} ORDER BY id DESC LIMIT 1 OFFSET ${CALL_KEEP}), 0)`.execute(pg);
    };
    const p = this.logQueue.then(write);
    this.logQueue = p.catch((e) => {
      console.error(`[connections] ghi nhật ký gọi tool hỏng: ${e instanceof Error ? e.message : String(e)}`);
    });
    return p;
  }

  private logQueue: Promise<void> = Promise.resolve();

  async calls(id: string, limit = 100): Promise<ConnectionCall[]> {
    await this.logQueue;
    const pg = await corePgOf(this.db);
    const rows = await pg.selectFrom('connection_calls').selectAll().where('connection_id', '=', id).orderBy('id', 'desc').limit(limit).execute();
    return rows.map((x) => ({ id: x.id, connectionId: x.connection_id, tool: x.tool, cls: x.cls as ToolClass, allowed: !!x.allowed, ok: !!x.ok, error: x.error, ms: x.ms, by: x.by, at: x.at }));
  }
}

export { hubToolName };
