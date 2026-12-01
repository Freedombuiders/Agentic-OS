// Client Rocket AI: MCP qua HTTP (JSON-RPC không cần initialize) + REST cùng token. Không log token hay nội dung.
export class RocketError extends Error {
  constructor(message: string, readonly kind: 'auth' | 'network' | 'tool' | 'http' | 'parse' = 'tool') {
    super(message);
  }
}

export interface RocketClient {
  callTool<T = unknown>(name: string, args?: Record<string, unknown>): Promise<T>;
  rest<T = unknown>(path: string): Promise<T>;
}

export interface RocketOpts {
  url: string;
  token: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

const AUTH_MSG = 'Token Rocket AI không hợp lệ hoặc đã hết hạn.';
const NET_MSG = 'Không kết nối được Rocket AI.';

export function restBase(url: string): string {
  return url.replace(/\/+$/, '').replace(/\/api\/mcp$/, '/api/v1');
}

/** Body là JSON hoặc SSE (`data: {...}`): trả về object JSON-RPC cuối cùng đọc được. */
export function parseRpcBody(text: string): any {
  const t = text.trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    try { return JSON.parse(t); } catch { /* thử SSE */ }
  }
  let found: any;
  for (const line of t.split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue;
    try {
      const o = JSON.parse(line.slice(5).trim());
      if (o && (o.result !== undefined || o.error !== undefined)) found = o;
    } catch { /* bỏ dòng hỏng */ }
  }
  if (found === undefined) throw new RocketError('Rocket AI trả dữ liệu không đọc được.', 'parse');
  return found;
}

export function createRocket(opts: RocketOpts): RocketClient {
  const f = opts.fetch ?? fetch;
  const timeout = opts.timeoutMs ?? 20_000;
  let id = 0;

  async function http(url: string, init: RequestInit): Promise<string> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    let res: Response;
    try {
      res = await f(url, { ...init, signal: ctl.signal, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${opts.token}` } });
    } catch {
      throw new RocketError(NET_MSG, 'network');
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 401 || res.status === 403) throw new RocketError(AUTH_MSG, 'auth');
    let text: string;
    try { text = await res.text(); } catch { throw new RocketError(NET_MSG, 'network'); }
    if (!res.ok) throw new RocketError(`Rocket AI trả lỗi (${res.status}).`, 'http');
    return text;
  }

  return {
    async callTool<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
      const text = await http(opts.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } }),
      });
      const rpc = parseRpcBody(text);
      if (rpc.error) {
        const code = Number(rpc.error.code);
        if (code === 401 || code === 403) throw new RocketError(AUTH_MSG, 'auth');
        throw new RocketError(String(rpc.error.message ?? 'Rocket AI báo lỗi.').trim().slice(0, 300), 'tool');
      }
      const content = rpc.result?.content;
      const first = Array.isArray(content) ? String(content[0]?.text ?? '') : '';
      if (rpc.result?.isError) throw new RocketError(first.trim().slice(0, 300) || 'Rocket AI báo lỗi.', 'tool');
      try { return JSON.parse(first) as T; } catch { throw new RocketError('Rocket AI trả dữ liệu không đọc được.', 'parse'); }
    },
    async rest<T>(path: string): Promise<T> {
      const text = await http(`${restBase(opts.url)}${path.startsWith('/') ? path : `/${path}`}`, { method: 'GET', headers: { Accept: 'application/json' } });
      try { return JSON.parse(text) as T; } catch { throw new RocketError('Rocket AI trả dữ liệu không đọc được.', 'parse'); }
    },
  };
}
