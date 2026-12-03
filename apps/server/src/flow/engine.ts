// Tiến trình chủ flow-mcp (vendor/flow-mcp): giữ cửa sổ Chrome Flow + hàng đợi việc, phục vụ API nội bộ 127.0.0.1:8787.
// AIOS bật nó để việc đang tạo không mất khi GenBot tắt phiên MCP (các phiên MCP của bot chỉ là "client" chuyển việc sang đây).
// Đã có tiến trình flow-mcp khác giữ cổng (Claude Desktop, npm run studio) thì dùng lại.
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FlowStatus } from '@aios/shared';
import { ROOT } from '../env.js';
import { flowMcpStatus } from './genbot-mcp.js';

export interface FlowConfig {
  dir: string;
  port: number;
  /** Thư mục nhà của flow-mcp (hồ sơ Chrome đã đăng nhập, token). */
  home: string;
  outputDir: string;
  logDir: string;
  fetch?: typeof fetch;
  /** Test: không bật tiến trình thật. */
  noSpawn?: boolean;
}

const BACKOFF = [2000, 5000, 15000, 30000, 60000];

let cfg: FlowConfig = {
  dir: path.join(ROOT, 'vendor', 'flow-mcp'),
  port: 8787,
  home: path.join(os.homedir(), '.flow-mcp'),
  outputDir: path.join(ROOT, 'data', 'flow', 'out'),
  logDir: path.join(ROOT, 'data', 'flow'),
};
let child: ChildProcess | null = null;
let stopped = true;
let restarts = 0;
let timer: NodeJS.Timeout | null = null;
let lastError: string | null = null;

export const flowDir = (): string => cfg.dir;
export const flowUrl = (): string => `http://127.0.0.1:${cfg.port}`;
export const flowOutputDir = (): string => cfg.outputDir;
export const flowDist = (): string => path.join(cfg.dir, 'dist');
export const flowInstalled = (): boolean => fs.existsSync(path.join(flowDist(), 'index.js'));

/** Biến môi trường dùng chung cho tiến trình chủ và phiên MCP của bot: cùng cổng, cùng nhà, cùng thư mục kết quả. */
export function flowEnv(): Record<string, string> {
  return { FLOW_MCP_PORT: String(cfg.port), FLOW_MCP_HOME: cfg.home, FLOW_MCP_OUTPUT: cfg.outputDir };
}

export function configureFlow(patch: Partial<FlowConfig>): void {
  cfg = { ...cfg, ...patch };
}
export function initFlowConfig(dataDir: string, env: NodeJS.ProcessEnv = process.env): void {
  cfg = {
    ...cfg,
    port: Number(env.AIOS_FLOW_PORT) || 8787,
    home: env.FLOW_MCP_HOME?.trim() || path.join(os.homedir(), '.flow-mcp'),
    outputDir: env.AIOS_FLOW_OUTPUT?.trim() || path.join(dataDir, 'flow', 'out'),
    logDir: path.join(dataDir, 'flow'),
  };
}

const tokenFile = () => path.join(cfg.home, 'token');
const pidFile = () => path.join(cfg.logDir, 'flow-mcp.pid');
function token(): string {
  try {
    return fs.readFileSync(tokenFile(), 'utf8').trim();
  } catch {
    throw new FlowError('Chưa có mã truy cập của flow-mcp (~/.flow-mcp/token). Đợi tiến trình Flow bật xong rồi thử lại.', 502);
  }
}

export class FlowError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 502 | 503 = 400) {
    super(message);
  }
}

/** Gọi API nội bộ flow-mcp (đã kèm token). */
export async function flowFetch(p: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('x-flow-token', token());
  return (cfg.fetch ?? fetch)(`${flowUrl()}${p}`, { ...init, headers, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
}

/** Gọi một hàm của flow-mcp, ném FlowError với lời lỗi của flow-mcp. */
export async function flowCall<T = unknown>(method: string, args: unknown = {}, timeoutMs = 60_000): Promise<T> {
  let res: Response;
  try {
    res = await flowFetch(`/api/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args ?? {}) }, timeoutMs);
  } catch (e) {
    if (e instanceof FlowError) throw e;
    const timeout = e instanceof Error && e.name === 'TimeoutError';
    throw new FlowError(timeout ? 'Flow trả lời quá lâu. Việc có thể vẫn đang chạy, xem lại sau ít phút.' : 'Không kết nối được tiến trình Flow. Xem Cài đặt › Google Flow.', 502);
  }
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw new FlowError(body?.error ?? `Flow trả lỗi ${res.status}`, res.status === 401 ? 502 : 400);
  return body as T;
}

async function alive(): Promise<boolean> {
  try {
    const res = await (cfg.fetch ?? fetch)(`${flowUrl()}/api/health`, { redirect: 'manual', signal: AbortSignal.timeout(2500) });
    return res.ok && ((await res.json()) as { name?: string }).name === 'flow-mcp';
  } catch {
    return false;
  }
}

// Giống `npm run studio` nhưng không mở trình duyệt: chỉ dựng LocalCore + API nội bộ. Không giành được cổng thì thoát 0.
const OWNER_JS = `
const d = process.env.AIOS_FLOW_DIST_URL;
const { LocalCore } = await import(d + '/core.js');
const { startServer } = await import(d + '/server.js');
const role = await startServer(new LocalCore());
if (role !== 'owner') { console.error('flow-mcp: cổng đã có tiến trình khác giữ (' + role + ')'); process.exit(role === 'client' ? 0 : 3); }
console.error('flow-mcp: tiến trình chủ đã sẵn sàng');
`;

function spawnChild(): void {
  fs.mkdirSync(cfg.logDir, { recursive: true });
  fs.mkdirSync(cfg.outputDir, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...process.env, ...flowEnv(), AIOS_FLOW_DIST_URL: pathToFileURL(flowDist()).href };
  const log = fs.openSync(path.join(cfg.logDir, 'flow-mcp.log'), 'a');
  // Tách khỏi AIOS (detached): AIOS nạp lại / tắt thì tiến trình Flow vẫn chạy, việc đang tạo không bị cắt giữa chừng
  // (cắt giữa chừng có thể làm Flow trừ credit hai lần). Lần bật sau AIOS dùng lại nó; chỉ "Khởi động lại" mới tắt.
  const c = spawn(process.execPath, ['--input-type=module', '-e', OWNER_JS], { cwd: cfg.dir, env, stdio: ['ignore', log, log], detached: true });
  fs.closeSync(log);
  c.unref();
  if (c.pid) fs.writeFileSync(pidFile(), String(c.pid));
  child = c;
  c.on('error', (e) => {
    lastError = `Không bật được tiến trình Flow: ${e.message}`;
  });
  c.on('exit', (code, sig) => {
    if (child === c) child = null;
    if (stopped) return;
    if (code === 0) return; // tiến trình flow-mcp khác đang giữ cổng: dùng lại nó
    lastError = code === 3 ? `Cổng ${cfg.port} đang bị chương trình khác dùng. Đặt AIOS_FLOW_PORT sang cổng trống.` : `Tiến trình Flow dừng bất ngờ (mã ${code ?? sig}). Đang bật lại…`;
    const wait = BACKOFF[Math.min(restarts, BACKOFF.length - 1)]!;
    restarts += 1;
    timer = setTimeout(() => {
      timer = null;
      if (!stopped) void startFlow();
    }, wait);
    timer.unref();
  });
  const ok = setTimeout(() => {
    if (child === c) {
      restarts = 0;
      lastError = null;
    }
  }, 120_000);
  ok.unref();
}

/** Bật tiến trình chủ (không ném). Có flow-mcp sẵn trên cổng thì dùng lại. */
export async function startFlow(): Promise<void> {
  stopped = false;
  if (child) return;
  try {
    if (await alive()) {
      lastError = null;
      return;
    }
    if (!flowInstalled()) {
      lastError = 'Chưa cài flow-mcp: chạy npm install && npm run build trong vendor/flow-mcp.';
      return;
    }
    if (cfg.noSpawn) return;
    lastError = null;
    spawnChild();
  } catch (e) {
    lastError = `Không bật được tiến trình Flow: ${e instanceof Error ? e.message : String(e)}`;
  }
}

/** AIOS tắt: ngừng theo dõi nhưng để tiến trình Flow chạy tiếp (xem spawnChild). */
export function stopFlow(): void {
  stopped = true;
  if (timer) clearTimeout(timer);
  timer = null;
  child = null;
}

/** pid của tiến trình Flow do AIOS bật (kể cả từ lần chạy trước), nếu nó còn sống. */
function ownPid(): number | null {
  try {
    const pid = Number(fs.readFileSync(pidFile(), 'utf8').trim());
    if (!pid) return null;
    process.kill(pid, 0);
    return pid;
  } catch {
    return null;
  }
}

/** Tắt rồi bật lại. Chỉ tắt tiến trình do AIOS bật; flow-mcp của chương trình khác (Claude Desktop…) thì để yên. */
export async function restartFlow(): Promise<void> {
  const pid = child?.pid ?? ownPid();
  stopFlow();
  if (pid) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      /* đã thoát */
    }
    fs.rmSync(pidFile(), { force: true });
    await new Promise((r) => setTimeout(r, 1000));
  }
  restarts = 0;
  await startFlow();
}

function readText(f: string): string | null {
  try {
    return fs.readFileSync(f, 'utf8').trim() || null;
  } catch {
    return null;
  }
}

export async function flowStatus(): Promise<FlowStatus> {
  const up = await alive();
  let version: string | null = null;
  try {
    version = (JSON.parse(fs.readFileSync(path.join(cfg.dir, 'package.json'), 'utf8')) as { version?: string }).version ?? null;
  } catch {
    /* chưa có vendor/flow-mcp */
  }
  return {
    installed: flowInstalled(),
    running: up,
    managed: !!child || (up && ownPid() !== null),
    url: flowUrl(),
    version,
    upstreamCommit: readText(path.join(cfg.dir, 'UPSTREAM_COMMIT')),
    outputDir: cfg.outputDir,
    genbotMcp: flowMcpStatus(),
    error: up ? null : (lastError ?? 'Tiến trình Flow chưa chạy.'),
  };
}
