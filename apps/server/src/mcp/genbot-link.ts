// Đăng ký MCP "aios" vào GenBot (Apps › MCP servers, dùng chung cho mọi bot) để chủ không phải chép URL hay khoá.
// GenBot chỉ trả tên header (không trả giá trị), nên AIOS nhớ băm khoá đã gửi để biết khi nào phải gửi lại.
// Server mới thêm luôn bị GenBot để tắt; AIOS bật ngay sau khi thêm. Server có sẵn mà chủ đã tắt thì để nguyên.
import type { McpLinkStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { detectGenbotUi } from '../genbot/ui.js';
import { autoRegister, getSetting, K_REG_HASH, mcpToken, mcpUrl, setSetting, tokenHash } from './settings.js';
import { TOOLS } from './tools.js';

export const SERVER_NAME = 'aios';

export interface LinkDeps {
  fetch?: typeof fetch;
  /** Địa chỉ UI GenBot; undefined = tự dò, null = không chạy. */
  ui?: string | null;
  url?: string;
}

interface RemoteServer { name: string; url?: string; headerKeys?: string[]; enabled?: boolean }

let last: { registered: boolean; enabled: boolean | null; error: string | null; genbotRunning: boolean } = { registered: false, enabled: null, error: null, genbotRunning: false };

async function call(deps: LinkDeps, url: string, init: RequestInit = {}): Promise<{ status: number; data: unknown }> {
  const res = await (deps.fetch ?? fetch)(url, {
    ...init,
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
    headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* không phải JSON */
  }
  return { status: res.status, data };
}

const errOf = (what: string, r: { status: number; data: unknown }) => {
  const said = r.data && typeof r.data === 'object' && typeof (r.data as { error?: unknown }).error === 'string' ? `: ${(r.data as { error: string }).error.slice(0, 200)}` : '';
  return `GenBot trả lỗi ${r.status} khi ${what}${said}`;
};

function toolSummary() {
  return TOOLS.map((t) => ({ name: t.name, description: t.description.split('. ')[0]!.slice(0, 160) }));
}

export function linkStatus(ctx: ServerContext, deps: LinkDeps = {}): McpLinkStatus {
  return { url: deps.url ?? mcpUrl(), ...last, autoRegister: autoRegister(ctx), tools: toolSummary() };
}

/** Kiểm và (nếu cần) thêm/sửa server "aios" trong GenBot. Không ném; lỗi nằm trong status.error. Không ghi khoá ra log. */
export async function ensureRegistered(ctx: ServerContext, deps: LinkDeps = {}): Promise<McpLinkStatus> {
  const url = deps.url ?? mcpUrl();
  try {
    const ui = (deps.ui !== undefined ? deps.ui : await detectGenbotUi())?.replace(/\/+$/, '') ?? null;
    if (!ui) {
      last = { registered: false, enabled: null, error: 'Chưa thấy GenBot đang chạy trên máy này.', genbotRunning: false };
      return linkStatus(ctx, deps);
    }
    const token = mcpToken(ctx);
    const hash = tokenHash(token);
    const list = await call(deps, `${ui}/api/mcp/servers`);
    if (list.status !== 200) throw new Error(errOf('đọc danh sách MCP server', list));
    const servers = (list.data as { servers?: RemoteServer[] } | null)?.servers ?? [];
    const cur = servers.find((s) => s.name === SERVER_NAME);
    const entry = { type: 'http', url, headers: { Authorization: `Bearer ${token}` } };
    let enabled = cur?.enabled ?? null;
    if (!cur) {
      const add = await call(deps, `${ui}/api/mcp/servers`, { method: 'POST', body: JSON.stringify({ name: SERVER_NAME, ...entry }) });
      if (add.status >= 300) throw new Error(errOf('thêm MCP server "aios"', add));
      const on = await call(deps, `${ui}/api/mcp/servers/${SERVER_NAME}`, { method: 'PATCH', body: JSON.stringify({ enabled: true }) });
      if (on.status >= 300) throw new Error(errOf('bật MCP server "aios"', on));
      enabled = true;
      setSetting(ctx, K_REG_HASH, hash);
    } else if (cur.url !== url || getSetting(ctx, K_REG_HASH) !== hash || !(cur.headerKeys ?? []).some((k) => k.toLowerCase() === 'authorization')) {
      const put = await call(deps, `${ui}/api/mcp/servers/${SERVER_NAME}`, { method: 'PUT', body: JSON.stringify(entry) });
      if (put.status >= 300) throw new Error(errOf('sửa MCP server "aios"', put));
      setSetting(ctx, K_REG_HASH, hash);
    }
    last = {
      registered: true,
      enabled,
      error: enabled === false ? 'MCP "aios" đang bị tắt trong GenBot › Apps › MCP servers. Bật lại để bot dùng được.' : null,
      genbotRunning: true,
    };
  } catch (e) {
    const m = e instanceof Error ? (e.name === 'TimeoutError' ? 'Hết thời gian chờ GenBot.' : e.message) : String(e);
    last = { registered: false, enabled: null, error: m.includes('fetch failed') ? 'Không kết nối được GenBot.' : m, genbotRunning: last.genbotRunning };
  }
  return linkStatus(ctx, deps);
}

/** Test helper. */
export function resetLinkState(): void {
  last = { registered: false, enabled: null, error: null, genbotRunning: false };
}
