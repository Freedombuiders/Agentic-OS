// Đăng ký một MCP server stdio (chạy trên máy này) vào GenBot › Apps › MCP servers, tự sửa khi lệnh/biến môi trường đổi.
// Không ném lỗi: trả về trạng thái để màn hình Cài đặt hiển thị.
import crypto from 'node:crypto';
import type { ServerContext } from '../context.js';
import { detectGenbotUi } from './ui.js';

export interface StdioMcpEntry { type: 'stdio'; command: string; args: string[]; env?: Record<string, string> }
export interface McpRegisterDeps {
  fetch?: typeof fetch;
  /** Địa chỉ UI GenBot; undefined = tự dò, null = không chạy. */
  ui?: string | null;
}
export interface McpRegisterState { registered: boolean; enabled: boolean | null; error: string | null }

interface Remote { name: string; command?: string; args?: string[]; enabled?: boolean }

async function call(f: typeof fetch, url: string, init: RequestInit = {}) {
  const res = await f(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(8000), headers: init.body ? { 'Content-Type': 'application/json' } : undefined });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* không phải JSON */
  }
  return { status: res.status, data };
}
const errOf = (what: string, r: { status: number; data: unknown }) => {
  const e = (r.data as { error?: unknown } | null)?.error;
  return `GenBot trả lỗi ${r.status} khi ${what}${typeof e === 'string' ? `: ${e.slice(0, 200)}` : ''}`;
};

const hashKey = (name: string) => `genbot.mcp_hash.${name}`;
function getHash(ctx: ServerContext, name: string): string | null {
  return (ctx.db.prepare('SELECT value FROM settings WHERE key=?').get(hashKey(name)) as { value: string } | undefined)?.value ?? null;
}
function setHash(ctx: ServerContext, name: string, v: string): void {
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(hashKey(name), v);
}

export async function registerStdioMcp(ctx: ServerContext, name: string, entry: StdioMcpEntry, deps: McpRegisterDeps = {}): Promise<McpRegisterState> {
  const f = deps.fetch ?? fetch;
  try {
    const ui = (deps.ui !== undefined ? deps.ui : await detectGenbotUi())?.replace(/\/+$/, '') ?? null;
    if (!ui) return { registered: false, enabled: null, error: 'Chưa thấy GenBot đang chạy trên máy này.' };
    const hash = crypto.createHash('sha256').update(JSON.stringify(entry)).digest('hex').slice(0, 24);
    const list = await call(f, `${ui}/api/mcp/servers`);
    if (list.status !== 200) throw new Error(errOf('đọc danh sách MCP server', list));
    const cur = ((list.data as { servers?: Remote[] } | null)?.servers ?? []).find((s) => s.name === name);
    let enabled = cur?.enabled ?? null;
    if (!cur) {
      const add = await call(f, `${ui}/api/mcp/servers`, { method: 'POST', body: JSON.stringify({ name, ...entry }) });
      if (add.status >= 300) throw new Error(errOf(`thêm MCP server "${name}"`, add));
      const on = await call(f, `${ui}/api/mcp/servers/${name}`, { method: 'PATCH', body: JSON.stringify({ enabled: true }) });
      if (on.status >= 300) throw new Error(errOf(`bật MCP server "${name}"`, on));
      enabled = true;
      setHash(ctx, name, hash);
    } else {
      const differs = (cur.command !== undefined && cur.command !== entry.command) || (Array.isArray(cur.args) && cur.args.join('\n') !== entry.args.join('\n')) || getHash(ctx, name) !== hash;
      if (differs) {
        const put = await call(f, `${ui}/api/mcp/servers/${name}`, { method: 'PUT', body: JSON.stringify(entry) });
        if (put.status >= 300) throw new Error(errOf(`sửa MCP server "${name}"`, put));
        setHash(ctx, name, hash);
      }
    }
    return { registered: true, enabled, error: enabled === false ? `MCP "${name}" đang bị tắt trong GenBot › Apps › MCP servers. Bật lại để bot dùng được.` : null };
  } catch (e) {
    const m = e instanceof Error ? (e.name === 'TimeoutError' ? 'Hết thời gian chờ GenBot.' : e.message) : String(e);
    return { registered: false, enabled: null, error: m.includes('fetch failed') ? 'Không kết nối được GenBot.' : m };
  }
}
