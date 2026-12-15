// Lưu kết nối: ánh xạ dòng DB ↔ Connection, mã hoá bí mật/token, nhật ký gọi.
import { randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import { classifyTool, permAllows, slugifyConnection, hubToolName, type Connection, type ConnectionCall, type ConnectionPerm, type ConnectionStatus, type ConnectorAuthType, type ToolAnnotations, type ToolClass, type ConnectorTemplate } from '@aios/shared';
import type { Cipher } from '../crypto.js';
import { findConnector } from './catalog.js';
import type { OAuthBlob, RemoteTool } from './net-types.js';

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
  transport: ConnectorTemplate['transport'];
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

  rows(): Row[] {
    return this.db.prepare('SELECT * FROM connections ORDER BY created_at, id').all() as Row[];
  }
  row(id: string): Row | undefined {
    return this.db.prepare('SELECT * FROM connections WHERE id = ?').get(id) as Row | undefined;
  }

  tools(r: Row): RemoteTool[] {
    return parse<RemoteTool[]>(r.tools_json, []);
  }

  /** Tool được liệt kê cho bot: quyền cho nhóm tĩnh của nó (hoặc có argRule), và không bị chặn tay. */
  isListed(r: Row, t: RemoteTool): boolean {
    if (r.transport === 'email' && r.status !== 'ok') return false;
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
    const taken = new Set((this.db.prepare('SELECT slug FROM connections WHERE id != ?').all(exceptId ?? '') as { slug: string }[]).map((x) => x.slug));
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
    const full = { ...r, created_at: at, updated_at: at };
    const cols = Object.keys(full);
    this.db.prepare(`INSERT INTO connections (${cols.join(',')}) VALUES (${cols.map((c) => `@${c}`).join(',')})`).run(full);
    return this.row(r.id)!;
  }

  /** Cập nhật vài cột; tự đặt updated_at. */
  patch(id: string, p: Partial<Omit<Row, 'id' | 'created_at'>>): Row {
    const set = { ...p, updated_at: this.now().toISOString() };
    const cols = Object.keys(set);
    this.db.prepare(`UPDATE connections SET ${cols.map((c) => `${c} = @${c}`).join(', ')} WHERE id = @id`).run({ ...set, id });
    return this.row(id)!;
  }

  remove(id: string): void {
    this.db.prepare('DELETE FROM connection_calls WHERE connection_id = ?').run(id);
    this.db.prepare('DELETE FROM connections WHERE id = ?').run(id);
  }

  /** Đặt một kết nối làm mặc định của mẫu, bỏ cờ ở các kết nối cùng mẫu. */
  setDefault(id: string): void {
    const r = this.row(id);
    if (!r?.connector_id) return;
    this.db.prepare('UPDATE connections SET is_default = 0 WHERE connector_id = ?').run(r.connector_id);
    this.db.prepare('UPDATE connections SET is_default = 1 WHERE id = ?').run(id);
  }
  hasConnector(connectorId: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM connections WHERE connector_id = ?').get(connectorId);
  }

  logCall(c: { connectionId: string; tool: string; cls: ToolClass; allowed: boolean; ok: boolean; error?: string | null; ms: number; by: string }): void {
    this.db.prepare('INSERT INTO connection_calls (connection_id, tool, cls, allowed, ok, error, ms, by, at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(c.connectionId, c.tool, c.cls, c.allowed ? 1 : 0, c.ok ? 1 : 0, c.error?.slice(0, 500) ?? null, Math.round(c.ms), c.by, this.now().toISOString());
    this.db.prepare('DELETE FROM connection_calls WHERE connection_id = ? AND id <= COALESCE((SELECT id FROM connection_calls WHERE connection_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?), 0)')
      .run(c.connectionId, c.connectionId, CALL_KEEP);
  }

  calls(id: string, limit = 100): ConnectionCall[] {
    const rows = this.db.prepare('SELECT * FROM connection_calls WHERE connection_id = ? ORDER BY id DESC LIMIT ?').all(id, limit) as Array<{ id: number; connection_id: string; tool: string; cls: ToolClass; allowed: number; ok: number; error: string | null; ms: number; by: string; at: string }>;
    return rows.map((x) => ({ id: x.id, connectionId: x.connection_id, tool: x.tool, cls: x.cls, allowed: !!x.allowed, ok: !!x.ok, error: x.error, ms: x.ms, by: x.by, at: x.at }));
  }
}

export { hubToolName };
