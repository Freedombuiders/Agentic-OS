// Máy khách MCP: HTTP (Streamable HTTP, JSON hoặc SSE) và stdio (tiến trình con). Pool giữ phiên theo khoá kết nối.
import { spawn as nodeSpawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {
  McpError,
  McpHttpError,
  type CallToolResult,
  type ListToolsResult,
  type McpClientPool,
  type McpTarget,
  type NetDeps,
  type RemoteTool,
} from './net-types.js';

const PROTOCOL_VERSION = '2025-06-18';
const CLIENT_INFO = { name: 'aios', version: '0.2.0' };
const LIST_MS = 20_000;
const LIST_STDIO_MS = 90_000; // npx lần đầu tải gói khá lâu
const CALL_MS = 60_000;
const MAX_PAGES = 50;

type Rpc = { jsonrpc: '2.0'; id?: number | string; result?: any; error?: { code?: number; message?: string } };

interface Conn {
  request(method: string, params: unknown, timeoutMs: number): Promise<any>;
  serverName(): string;
  close(): Promise<void>;
}

const timeoutMsg = (ms: number) => `Hết thời gian chờ máy chủ MCP (${Math.round(ms / 1000)}s).`;

function rpcResult(msg: Rpc): any {
  if (msg.error) throw new McpError(msg.error.message || 'Máy chủ MCP trả lỗi.', msg.error.code);
  return msg.result;
}

/** Đọc thân phản hồi (JSON hoặc SSE), trả thông điệp JSON-RPC có id khớp. */
async function readRpc(res: Response, id: number): Promise<Rpc> {
  const ct = res.headers.get('content-type') ?? '';
  if (!ct.includes('text/event-stream')) {
    const text = await res.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new McpError('Máy chủ MCP trả dữ liệu không phải JSON.');
    }
    const arr = Array.isArray(data) ? (data as Rpc[]) : [data as Rpc];
    const hit = arr.find((m) => m && m.id === id) ?? (arr.length === 1 && arr[0] && arr[0].id === undefined ? arr[0] : undefined);
    if (!hit) throw new McpError('Máy chủ MCP không trả lời đúng yêu cầu.');
    return hit;
  }
  if (!res.body) throw new McpError('Máy chủ MCP trả phản hồi rỗng.');
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let data: string[] = [];
  const flush = (): Rpc | null => {
    if (!data.length) return null;
    const payload = data.join('\n');
    data = [];
    try {
      const m = JSON.parse(payload) as Rpc;
      return m && m.id === id ? m : null;
    } catch {
      return null;
    }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (value) buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).replace(/\r$/, '');
        buf = buf.slice(nl + 1);
        if (line === '') {
          const m = flush();
          if (m) return m;
        } else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      }
      if (done) break;
    }
    if (buf.startsWith('data:')) data.push(buf.slice(5).replace(/^ /, ''));
    const m = flush();
    if (m) return m;
  } finally {
    reader.cancel().catch(() => {});
  }
  throw new McpError('Máy chủ MCP đóng kết nối mà không trả lời.');
}

// ---------- HTTP ----------

class HttpConn implements Conn {
  private sessionId?: string;
  private ready?: Promise<void>;
  private name = '';
  private nextId = 1;
  constructor(
    private t: McpTarget,
    private f: typeof fetch,
  ) {}

  serverName() {
    return this.name;
  }
  async close() {
    const sid = this.sessionId;
    this.sessionId = undefined;
    this.ready = undefined;
    if (sid && this.t.url) {
      // Báo máy chủ huỷ phiên, bỏ qua lỗi.
      this.f(this.t.url, { method: 'DELETE', headers: { ...this.t.headers, 'Mcp-Session-Id': sid }, signal: AbortSignal.timeout(3000) }).catch(() => {});
    }
  }

  private async post(body: unknown, withSession: boolean, signal: AbortSignal): Promise<Response> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...this.t.headers,
    };
    if (withSession) {
      headers['MCP-Protocol-Version'] = PROTOCOL_VERSION;
      if (this.sessionId) headers['Mcp-Session-Id'] = this.sessionId;
    }
    const res = await this.f(this.t.url!, { method: 'POST', headers, body: JSON.stringify(body), signal });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const auth = res.headers.get('www-authenticate') ?? undefined;
      const msg =
        res.status === 401 || res.status === 403
          ? `Máy chủ từ chối: cần đăng nhập hoặc key sai (${res.status}).`
          : `Máy chủ MCP trả lỗi ${res.status}${text ? `: ${text.slice(0, 200)}` : '.'}`;
      throw new McpHttpError(msg, res.status, auth);
    }
    return res;
  }

  private async init(signal: AbortSignal): Promise<void> {
    this.sessionId = undefined;
    const id = this.nextId++;
    const res = await this.post(
      { jsonrpc: '2.0', id, method: 'initialize', params: { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO } },
      false,
      signal,
    );
    this.sessionId = res.headers.get('mcp-session-id') ?? undefined;
    const r = rpcResult(await readRpc(res, id));
    this.name = r?.serverInfo?.title || r?.serverInfo?.name || '';
    const n = await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' }, true, signal);
    await n.body?.cancel().catch(() => {});
  }

  async request(method: string, params: unknown, timeoutMs: number): Promise<any> {
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      for (let attempt = 0; ; attempt++) {
        if (!this.ready) {
          this.ready = this.init(signal);
          this.ready.catch(() => {
            this.ready = undefined;
          });
        }
        await this.ready;
        try {
          const id = this.nextId++;
          const res = await this.post({ jsonrpc: '2.0', id, method, params }, true, signal);
          return rpcResult(await readRpc(res, id));
        } catch (e) {
          if (e instanceof McpHttpError && e.status === 404 && this.sessionId && attempt === 0) {
            this.sessionId = undefined;
            this.ready = undefined;
            continue;
          }
          throw e;
        }
      }
    } catch (e) {
      if (e instanceof McpError || e instanceof McpHttpError) throw e;
      if (signal.aborted || (e as Error)?.name === 'TimeoutError' || (e as Error)?.name === 'AbortError') throw new McpError(timeoutMsg(timeoutMs));
      throw new McpError(`Không kết nối được máy chủ MCP: ${(e as Error)?.message ?? e}`);
    }
  }
}

// ---------- stdio ----------

class StdioConn implements Conn {
  private proc?: ChildProcess;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private ready?: Promise<void>;
  private stderr = '';
  private name = '';
  private nextId = 1;
  private idle?: NodeJS.Timeout;
  private dead = false;
  constructor(
    private t: McpTarget,
    private spawnFn: typeof nodeSpawn,
    private idleMs: number,
  ) {}

  serverName() {
    return this.name;
  }

  private tail() {
    const s = this.stderr.trim();
    return s ? `\n${s}` : '';
  }

  private failAll(msg: string) {
    const err = new McpError(msg + this.tail());
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
  }

  private start() {
    const t = this.t;
    let p: ChildProcess;
    try {
      const mergedEnv = { ...process.env, ...t.env };
      if (process.platform !== 'win32') {
        const extra = [path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin'];
        const cur = (mergedEnv.PATH ?? '').split(path.delimiter).filter(Boolean);
        for (const d of extra) if (!cur.includes(d)) cur.push(d);
        mergedEnv.PATH = cur.join(path.delimiter);
      }
      p = this.spawnFn(t.command!, t.args ?? [], { env: mergedEnv, shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      throw new McpError(`Không chạy được lệnh "${t.command}": ${(e as Error).message}`);
    }
    this.proc = p;
    let buf = '';
    p.stdout!.setEncoding('utf8');
    p.stdout!.on('data', (chunk: string) => {
      buf += chunk;
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        let m: Rpc;
        try {
          m = JSON.parse(line) as Rpc;
        } catch {
          continue; // dòng log lẫn vào stdout
        }
        if (typeof m.id === 'number' && this.pending.has(m.id)) {
          const w = this.pending.get(m.id)!;
          this.pending.delete(m.id);
          try {
            w.resolve(rpcResult(m));
          } catch (e) {
            w.reject(e as Error);
          }
        }
      }
    });
    p.stderr!.setEncoding('utf8');
    p.stderr!.on('data', (c: string) => {
      this.stderr = (this.stderr + c).slice(-2048);
    });
    p.stdin!.on('error', () => {});
    p.on('error', (e) => {
      this.dead = true;
      this.failAll(`Không chạy được "${t.command}": ${e.message}`);
    });
    p.on('exit', (code, sig) => {
      this.dead = true;
      this.failAll(`Tiến trình MCP đã dừng (${sig ?? `mã ${code}`}).`);
    });
  }

  private send(msg: unknown) {
    this.proc?.stdin?.write(JSON.stringify(msg) + '\n');
  }

  private rpc(method: string, params: unknown, timeoutMs: number): Promise<any> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new McpError(timeoutMsg(timeoutMs) + this.tail()));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      this.send({ jsonrpc: '2.0', id, method, params });
    });
  }

  private touch() {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => void this.close(), this.idleMs);
    this.idle.unref?.();
  }

  /** Đã chết thì pool phải tạo lại. */
  isDead() {
    return this.dead;
  }

  async request(method: string, params: unknown, timeoutMs: number): Promise<any> {
    this.touch();
    if (!this.ready) {
      this.start();
      this.ready = (async () => {
        const r = await this.rpc('initialize', { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO }, timeoutMs);
        this.name = r?.serverInfo?.title || r?.serverInfo?.name || '';
        this.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      })();
    }
    try {
      await this.ready;
      return await this.rpc(method, params, timeoutMs);
    } catch (e) {
      // Hết giờ khi khởi tạo thì bỏ tiến trình, lần sau chạy lại.
      if (!this.dead && e instanceof McpError && /Hết thời gian/.test(e.message)) await this.close();
      throw e;
    }
  }

  async close() {
    clearTimeout(this.idle);
    this.dead = true;
    this.pending.forEach((p) => p.reject(new McpError('Kết nối MCP đã đóng.')));
    this.pending.clear();
    const p = this.proc;
    this.proc = undefined;
    if (p && p.exitCode === null) p.kill();
  }
}

// ---------- pool ----------

const sig = (t: McpTarget) =>
  createHash('sha256')
    .update(JSON.stringify([t.transport, t.url, t.headers, t.command, t.args, t.env]))
    .digest('hex');

export function createMcpPool(deps: NetDeps & { spawn?: typeof nodeSpawn; idleMs?: number } = {}): McpClientPool {
  const f = deps.fetch ?? fetch;
  const spawnFn = deps.spawn ?? nodeSpawn;
  const idleMs = deps.idleMs ?? 10 * 60_000;
  const conns = new Map<string, { sig: string; conn: Conn }>();

  async function get(t: McpTarget): Promise<Conn> {
    const s = sig(t);
    const cur = conns.get(t.key);
    if (cur && cur.sig === s && !(cur.conn instanceof StdioConn && cur.conn.isDead())) return cur.conn;
    if (cur) await cur.conn.close();
    if (t.transport === 'http' && !t.url) throw new McpError('Kết nối thiếu địa chỉ MCP.');
    if (t.transport === 'stdio' && !t.command) throw new McpError('Kết nối thiếu lệnh chạy MCP.');
    const conn = t.transport === 'http' ? new HttpConn(t, f) : new StdioConn(t, spawnFn, idleMs);
    conns.set(t.key, { sig: s, conn });
    return conn;
  }

  return {
    async listTools(t, opts) {
      const conn = await get(t);
      const ms = opts?.timeoutMs ?? (t.transport === 'stdio' ? LIST_STDIO_MS : LIST_MS);
      const tools: RemoteTool[] = [];
      let cursor: string | undefined;
      for (let i = 0; i < MAX_PAGES; i++) {
        const r = await conn.request('tools/list', cursor ? { cursor } : {}, ms);
        for (const x of (r?.tools ?? []) as any[]) {
          if (!x || typeof x.name !== 'string') continue;
          tools.push({
            name: x.name,
            title: x.title,
            description: x.description,
            inputSchema: x.inputSchema ?? { type: 'object' },
            annotations: x.annotations,
          });
        }
        cursor = r?.nextCursor || undefined;
        if (!cursor) break;
      }
      return { serverName: conn.serverName(), tools } satisfies ListToolsResult;
    },
    async callTool(t, name, args, opts) {
      const conn = await get(t);
      const r = await conn.request('tools/call', { name, arguments: args ?? {} }, opts?.timeoutMs ?? CALL_MS);
      return {
        content: Array.isArray(r?.content) ? r.content : [],
        structuredContent: r?.structuredContent,
        isError: r?.isError === true ? true : undefined,
      } satisfies CallToolResult;
    },
    async close(key) {
      const cur = conns.get(key);
      conns.delete(key);
      if (cur) await cur.conn.close();
    },
    async closeAll() {
      const all = [...conns.values()];
      conns.clear();
      await Promise.all(all.map((c) => c.conn.close()));
    },
  };
}
