// Bộ dựng LumReels (vendor/lumreels): AIOS bật nó như tiến trình con, hoặc dùng lại tiến trình đã chạy sẵn trên cổng.
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { StudioEngineCheck, StudioEngineStatus } from '@aios/shared';
import { ROOT } from '../env.js';
import { genbotMcpStatus } from './genbot-mcp.js';

export interface EngineConfig {
  dir: string;
  port: number;
  dataDir: string;
  fetch?: typeof fetch;
  /** Test: không bật tiến trình thật. */
  noSpawn?: boolean;
}

const BACKOFF = [2000, 5000, 15000, 30000, 60000];

let cfg: EngineConfig = { dir: path.join(ROOT, 'vendor', 'lumreels'), port: 4400, dataDir: path.join(ROOT, 'data') };
let child: ChildProcess | null = null;
let managed = false;
let stopped = true;
let restarts = 0;
let timer: NodeJS.Timeout | null = null;
let lastError: string | null = null;

export const lumreelsDir = (): string => cfg.dir;
export const lumreelsHome = (): string => path.join(cfg.dataDir, 'lumreels');
export const engineUrl = (): string => `http://127.0.0.1:${cfg.port}`;
/** Địa chỉ giọng VieNeu truyền cho LumReels; chuỗi rỗng trong env = không dùng. */
export function vieneuUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const v = env.AIOS_VIENEU_URL ?? 'http://127.0.0.1:8000';
  return v.trim() || null;
}

export function configureEngine(patch: Partial<EngineConfig>): void {
  cfg = { ...cfg, ...patch };
}
export function initEngineConfig(dataDir: string): void {
  cfg = { ...cfg, dataDir, port: Number(process.env.AIOS_LUMREELS_PORT) || 4400 };
}

export async function engineFetch(p: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  return (cfg.fetch ?? fetch)(`${engineUrl()}${p}`, { ...init, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
}

/** GET JSON từ bộ dựng; null khi lỗi. */
export async function engineJson<T = unknown>(p: string, timeoutMs = 8000): Promise<T | null> {
  try {
    const res = await engineFetch(p, {}, timeoutMs);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function alive(): Promise<boolean> {
  try {
    return (await engineFetch('/api/config', {}, 2500)).status === 200;
  } catch {
    return false;
  }
}

function spawnChild(): void {
  const home = lumreelsHome();
  fs.mkdirSync(home, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(cfg.port), LUMREELS_HOME: home, LUMREELS_SKIP_UPDATE: '1' };
  const vu = vieneuUrl();
  if (vu) env.LUMREELS_VIENEU_URL = vu;
  else delete env.LUMREELS_VIENEU_URL;
  const log = fs.openSync(path.join(home, 'server.log'), 'a');
  const c = spawn(process.execPath, ['server/server.mjs'], { cwd: cfg.dir, env, stdio: ['ignore', log, log] });
  fs.closeSync(log);
  child = c;
  managed = true;
  c.on('error', (e) => {
    lastError = `Không bật được bộ dựng: ${e.message}`;
  });
  c.on('exit', (code, sig) => {
    if (child === c) child = null;
    if (stopped) return;
    lastError = `Bộ dựng dừng bất ngờ (mã ${code ?? sig}). Đang bật lại…`;
    const wait = BACKOFF[Math.min(restarts, BACKOFF.length - 1)]!;
    restarts += 1;
    timer = setTimeout(() => {
      timer = null;
      if (!stopped) void startEngine();
    }, wait);
    timer.unref();
  });
  // chạy ổn 2 phút thì xoá bộ đếm lùi
  const ok = setTimeout(() => {
    if (child === c) {
      restarts = 0;
      lastError = null;
    }
  }, 120_000);
  ok.unref();
}

/** Bật bộ dựng (không ném). Có tiến trình sẵn trên cổng thì dùng lại, không bật thêm. */
export async function startEngine(): Promise<void> {
  stopped = false;
  if (child) return;
  try {
    if (await alive()) {
      managed = false;
      lastError = null;
      return;
    }
    if (!fs.existsSync(path.join(cfg.dir, 'node_modules'))) {
      lastError = 'Chưa cài bộ dựng: chạy npm install trong vendor/lumreels';
      return;
    }
    if (cfg.noSpawn) return;
    lastError = null;
    spawnChild();
  } catch (e) {
    lastError = `Không bật được bộ dựng: ${e instanceof Error ? e.message : String(e)}`;
  }
}

export function stopEngine(): void {
  stopped = true;
  if (timer) clearTimeout(timer);
  timer = null;
  if (child) {
    try {
      child.kill('SIGTERM');
    } catch {
      /* đã thoát */
    }
    child = null;
  }
}

/** Tắt rồi bật lại (chỉ tiến trình do AIOS bật mới tắt được). */
export async function restartEngine(): Promise<void> {
  const mine = child;
  stopEngine();
  if (mine) await new Promise((r) => setTimeout(r, 800));
  restarts = 0;
  await startEngine();
}

function readText(f: string): string | null {
  try {
    return fs.readFileSync(f, 'utf8').trim() || null;
  } catch {
    return null;
  }
}

function checksOf(doctor: unknown): StudioEngineCheck[] {
  const items = (doctor as { items?: Array<Record<string, unknown>> } | null)?.items;
  if (!Array.isArray(items)) return [];
  return items.map((i) => {
    const st = String(i.status ?? '');
    const ok: boolean | 'off' = st === 'ok' ? true : st === 'off' ? 'off' : false;
    const fix = i.fix && typeof i.fix === 'object' ? (i.fix as { hint?: unknown; text?: unknown }) : null;
    const detail = [i.value, i.reason, i.hint, fix?.hint, fix?.text].find((x) => typeof x === 'string' && x) as string | undefined;
    return { id: String(i.id ?? ''), ok, label: LABELS[String(i.id)] ?? String(i.id ?? ''), detail: detail ?? '' };
  });
}
const LABELS: Record<string, string> = {
  node: 'Node.js', ffmpeg: 'ffmpeg (ghép video)', chrome: 'Chrome (chụp cảnh)', disk: 'Ổ đĩa trống', ai: 'AI viết cảnh', apikey: 'Khoá Anthropic (tuỳ chọn)',
};

export async function engineStatus(): Promise<StudioEngineStatus> {
  const up = await alive();
  let version: string | null = null;
  try {
    version = (JSON.parse(fs.readFileSync(path.join(cfg.dir, 'package.json'), 'utf8')) as { version?: string }).version ?? null;
  } catch {
    /* thiếu package.json */
  }
  const [doctor, edit] = up
    ? await Promise.all([engineJson('/api/doctor', 6000), engineJson<{ ready?: boolean; note?: string }>('/api/edit-options', 6000)])
    : [null, null];
  return {
    running: up,
    url: engineUrl(),
    managed: managed && !!child,
    version,
    upstreamCommit: readText(path.join(cfg.dir, 'UPSTREAM_COMMIT')),
    checks: checksOf(doctor),
    editReady: !!edit?.ready,
    editNote: edit?.note ?? null,
    vieneuUrl: vieneuUrl(),
    genbotMcp: genbotMcpStatus(),
    error: up ? null : (lastError ?? 'Bộ dựng chưa chạy.'),
  };
}
