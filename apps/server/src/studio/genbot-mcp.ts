// Đăng ký MCP "lumreels" (stdio, chạy trên máy này) vào GenBot để bot gọi create_video, render_job… Không ném lỗi.
import path from 'node:path';
import crypto from 'node:crypto';
import type { ServerContext } from '../context.js';
import { detectGenbotUi } from '../genbot/ui.js';
import { lumreelsDir, lumreelsHome, vieneuUrl } from './engine.js';

export const MCP_NAME = 'lumreels';
const HASH_KEY = 'studio.mcp_hash';

export interface McpDeps {
  fetch?: typeof fetch;
  /** Địa chỉ UI GenBot; undefined = tự dò, null = không chạy. */
  ui?: string | null;
}

interface Remote { name: string; type?: string; command?: string; args?: string[]; enabled?: boolean }

let last: { registered: boolean; enabled: boolean | null; error: string | null } = { registered: false, enabled: null, error: null };
export const genbotMcpStatus = () => ({ ...last });
export function resetGenbotMcp(): void {
  last = { registered: false, enabled: null, error: null };
}

export function desiredEntry() {
  const env: Record<string, string> = { LUMREELS_HOME: lumreelsHome(), LUMREELS_SKIP_UPDATE: '1' };
  const vu = vieneuUrl();
  if (vu) env.LUMREELS_VIENEU_URL = vu;
  return { type: 'stdio', command: process.execPath, args: [path.join(lumreelsDir(), 'mcp', 'server.mjs')], env };
}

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

function getHash(ctx: ServerContext): string | null {
  return (ctx.db.prepare('SELECT value FROM settings WHERE key=?').get(HASH_KEY) as { value: string } | undefined)?.value ?? null;
}
function setHash(ctx: ServerContext, v: string): void {
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(HASH_KEY, v);
}

export async function ensureLumreelsMcp(ctx: ServerContext, deps: McpDeps = {}): Promise<{ registered: boolean; enabled: boolean | null; error: string | null }> {
  const f = deps.fetch ?? fetch;
  try {
    const ui = (deps.ui !== undefined ? deps.ui : await detectGenbotUi())?.replace(/\/+$/, '') ?? null;
    if (!ui) {
      last = { registered: false, enabled: null, error: 'Chưa thấy GenBot đang chạy trên máy này.' };
      return last;
    }
    const entry = desiredEntry();
    const hash = crypto.createHash('sha256').update(JSON.stringify(entry)).digest('hex').slice(0, 24);
    const list = await call(f, `${ui}/api/mcp/servers`);
    if (list.status !== 200) throw new Error(errOf('đọc danh sách MCP server', list));
    const cur = ((list.data as { servers?: Remote[] } | null)?.servers ?? []).find((s) => s.name === MCP_NAME);
    let enabled = cur?.enabled ?? null;
    if (!cur) {
      const add = await call(f, `${ui}/api/mcp/servers`, { method: 'POST', body: JSON.stringify({ name: MCP_NAME, ...entry }) });
      if (add.status >= 300) throw new Error(errOf('thêm MCP server "lumreels"', add));
      const on = await call(f, `${ui}/api/mcp/servers/${MCP_NAME}`, { method: 'PATCH', body: JSON.stringify({ enabled: true }) });
      if (on.status >= 300) throw new Error(errOf('bật MCP server "lumreels"', on));
      enabled = true;
      setHash(ctx, hash);
    } else {
      const differs = (cur.command !== undefined && cur.command !== entry.command) || (Array.isArray(cur.args) && cur.args.join('\n') !== entry.args.join('\n')) || getHash(ctx) !== hash;
      if (differs) {
        const put = await call(f, `${ui}/api/mcp/servers/${MCP_NAME}`, { method: 'PUT', body: JSON.stringify(entry) });
        if (put.status >= 300) throw new Error(errOf('sửa MCP server "lumreels"', put));
        setHash(ctx, hash);
      }
    }
    last = { registered: true, enabled, error: enabled === false ? 'MCP "lumreels" đang bị tắt trong GenBot › Apps › MCP servers. Bật lại để bot dựng được video.' : null };
  } catch (e) {
    const m = e instanceof Error ? (e.name === 'TimeoutError' ? 'Hết thời gian chờ GenBot.' : e.message) : String(e);
    last = { registered: false, enabled: null, error: m.includes('fetch failed') ? 'Không kết nối được GenBot.' : m };
  }
  return last;
}
