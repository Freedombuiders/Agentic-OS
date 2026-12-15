// Giữ cho GenBot luôn có mặt để khung nhúng hiện ngay khi mở AIOS.
// Nếu app GenBot desktop (hoặc một GenBot server khác) đã chạy thì dùng luôn nó, không làm gì thêm.
// Nếu chưa có thì AIOS bật bản server headless có sẵn trong app (`genbot serve`), chạy bằng Node của chính app
// (ELECTRON_RUN_AS_NODE, vì module native của GenBot build cho Electron). Dữ liệu dùng chung ~/.genbot với app desktop,
// nên bot, bộ nhớ và khoá Bot API giống hệt.
// Mặc định GenBot chạy tách khỏi AIOS: AIOS tải lại code hay tắt thì GenBot vẫn sống, bot đang làm dở không bị ngắt;
// lần sau AIOS thấy nó đang chạy và dùng luôn. AIOS_GENBOT_KEEP_RUNNING=0 thì AIOS tắt đúng tiến trình nó đã bật khi dừng.
import { spawn as nodeSpawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Feature, ServerContext } from '../context.js';
import { ROOT } from '../env.js';
import { detectGenbotUi } from './ui.js';

const MAC_APP = '/Applications/GenBot.app';
/** Nơi bộ cài GenBot cho Windows (NSIS, theo người dùng) đặt app. */
export const winAppDir = (env: NodeJS.ProcessEnv = process.env): string | null =>
  env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Programs', 'genbot') : null;

/** Danh sách thư mục cài GenBot phổ biến trên Windows (cả per-user lẫn cài bằng quyền Admin vào Program Files). */
function winAppDirs(env: NodeJS.ProcessEnv = process.env): string[] {
  const dirs: string[] = [];
  if (env.LOCALAPPDATA) {
    dirs.push(path.join(env.LOCALAPPDATA, 'Programs', 'genbot'));
    dirs.push(path.join(env.LOCALAPPDATA, 'Programs', 'GenBot'));
  }
  if (env.ProgramFiles) {
    dirs.push(path.join(env.ProgramFiles, 'GenBot'));
    dirs.push(path.join(env.ProgramFiles, 'genbot'));
  }
  return dirs;
}
const BACKOFF_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

export interface GenbotLauncher {
  exec: string;
  script: string;
  env: Record<string, string>;
}

function desktopLauncher(exec: string, script: string): GenbotLauncher {
  // Khi chạy Electron như Node, GenBot cần đường dẫn Resources để tìm Claude SDK trong duckdb/node_modules.
  const resources = path.dirname(path.dirname(script));
  return { exec, script, env: { ELECTRON_RUN_AS_NODE: '1', OMB_RESOURCES_PATH: resources } };
}

/** Tìm bản server của GenBot. AIOS_GENBOT_SERVER_JS (bản build từ source, + AIOS_GENBOT_NODE) được ưu tiên; không có thì lấy trong
 * GenBot.app (macOS) hoặc %LOCALAPPDATA%\Programs\genbot (Windows). */
export function findLauncher(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): GenbotLauncher | null {
  const script = env.AIOS_GENBOT_SERVER_JS?.trim();
  if (script) {
    if (!fs.existsSync(script)) return null;
    // Bản build từ source GenBot chạy bằng Node thường; AIOS_GENBOT_NODE đổi được trình chạy.
    const node = env.AIOS_GENBOT_NODE?.trim();
    return { exec: node || process.execPath, script, env: {} };
  }
  const appBin = path.join(MAC_APP, 'Contents/MacOS/GenBot');
  const appScript = path.join(MAC_APP, 'Contents/Resources/server/openmausbot.js');
  if (platform === 'darwin' && fs.existsSync(appBin) && fs.existsSync(appScript)) {
    return desktopLauncher(appBin, appScript);
  }
  if (platform === 'win32') {
    for (const win of winAppDirs(env)) {
      const exe = path.join(win, 'GenBot.exe');
      const js = path.join(win, 'resources', 'server', 'openmausbot.js');
      if (fs.existsSync(exe) && fs.existsSync(js)) return desktopLauncher(exe, js);
    }
  }
  return null;
}

export type GenbotServerState =
  | { kind: 'external' } // app desktop hoặc server khác đang chạy
  | { kind: 'starting' }
  | { kind: 'running'; pid: number }
  | { kind: 'disabled'; reason: string }
  | { kind: 'missing'; reason: string }
  | { kind: 'crashed'; reason: string; retryInMs: number }
  | { kind: 'idle' };

let state: GenbotServerState = { kind: 'idle' };
export const genbotServerState = (): GenbotServerState => state;

export interface SupervisorDeps {
  detect?: () => Promise<string | null>;
  launcher?: () => GenbotLauncher | null;
  spawn?: typeof nodeSpawn;
  /** GenBot sống tiếp khi AIOS dừng (mặc định: có, trừ AIOS_GENBOT_KEEP_RUNNING=0). */
  keepRunning?: boolean;
  /** Tệp ghi log của GenBot khi chạy tách (mặc định data/genbot-server.log). */
  logFile?: string;
  /** Có tiến trình còn sống đang giữ thư mục dữ liệu không (mặc định: đọc tệp lease của GenBot). */
  dataDirHeld?: (dataDir: string) => boolean;
}

const LEASE_FILE = 'openmausbot-server.lease';

/** GenBot cho mỗi thư mục dữ liệu một tiến trình: bật thêm khi lease còn chủ sống thì server mới chỉ báo lỗi rồi thoát. */
export function leaseHolderAlive(dataDir: string): boolean {
  try {
    const { pid } = JSON.parse(fs.readFileSync(path.join(dataDir, LEASE_FILE), 'utf8')) as { pid?: unknown };
    if (!Number.isSafeInteger(pid) || (pid as number) <= 0) return false;
    process.kill(pid as number, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export function createGenbotSupervisor(deps: SupervisorDeps = {}): Feature {
  const detect = deps.detect ?? (() => detectGenbotUi());
  const launcher = deps.launcher ?? (() => findLauncher());
  const spawn = deps.spawn ?? nodeSpawn;
  const keepRunning = () => deps.keepRunning ?? process.env.AIOS_GENBOT_KEEP_RUNNING !== '0';
  const logFile = () => deps.logFile ?? path.join(ROOT, 'data', 'genbot-server.log');
  const dataDirHeld = deps.dataDirHeld ?? leaseHolderAlive;
  let child: ChildProcess | null = null;
  let timer: NodeJS.Timeout | null = null;
  let attempt = 0;
  let stopping = false;
  let log: (m: string) => void = () => {};

  const port = () => Number(process.env.AIOS_GENBOT_SERVER_PORT) || 8799;
  const webhookPort = () => Number(process.env.AIOS_GENBOT_WEBHOOK_PORT) || 8800;
  const defaultDataDir = path.join(os.homedir(), '.genbot');
  const dataDir = () => {
    const raw = process.env.AIOS_GENBOT_DATA_DIR?.trim();
    if (!raw) return defaultDataDir;
    return path.isAbsolute(raw) ? raw : path.resolve(ROOT, raw);
  };

  const schedule = (ms: number) => {
    if (stopping) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void ensure(), ms);
  };

  async function ensure(): Promise<void> {
    if (stopping || child) return;
    // Lease còn chủ: app desktop vừa giành thư mục và server của nó chưa lên cổng, hoặc một GenBot khác đang mở.
    if ((await detect()) || dataDirHeld(dataDir())) {
      state = { kind: 'external' };
      attempt = 0;
      schedule(30_000); // kiểm lại định kỳ: app desktop tắt thì AIOS bật bản server
      return;
    }
    const l = launcher();
    if (!l) {
      state = { kind: 'missing', reason: 'Không tìm thấy GenBot trên máy này (cần cài app GenBot, hoặc đặt AIOS_GENBOT_SERVER_JS).' };
      schedule(60_000);
      return;
    }
    state = { kind: 'starting' };
    const dir = dataDir();
    fs.mkdirSync(dir, { recursive: true });
    const args = [l.script, 'serve', '--port', String(port()), '--data-dir', dir, '--label', 'MyAgenticOS', '--no-open', '--no-pair'];
    const genbotPublicUrl = process.env.AIOS_GENBOT_PUBLIC_URL?.trim().replace(/\/+$/, '');
    const aiosPublicUrl = process.env.AIOS_PUBLIC_URL?.trim().replace(/\/+$/, '');
    if (genbotPublicUrl && /^https?:\/\//i.test(genbotPublicUrl)) {
      args.push('--public-url', genbotPublicUrl);
    }
    if (aiosPublicUrl && /^https?:\/\//i.test(aiosPublicUrl)) {
      args.push('--embed-origin', aiosPublicUrl, '--sso-redirect', `${aiosPublicUrl}/api/auth/callback`);
    }
    log(`GenBot chưa chạy: AIOS bật GenBot server headless ở cổng ${port()} (dữ liệu ${dir}).`);
    const detached = keepRunning();
    let tail = '';
    let out: number | null = null;
    let proc: ChildProcess;
    try {
      if (detached) {
        // Chạy tách: log ra tệp (không dùng pipe, vì pipe đứt khi AIOS tắt sẽ làm GenBot chết theo).
        fs.mkdirSync(path.dirname(logFile()), { recursive: true });
        out = fs.openSync(logFile(), 'a');
      }
      const yieldToDesktop = path.resolve(dir) === path.resolve(defaultDataDir) ? '1' : '0';
      proc = spawn(l.exec, args, {
        // Chỉ nhường app GenBot desktop khi dùng chung ~/.genbot; khi chạy data-dir riêng thì sống độc lập.
        env: { ...process.env, ...l.env, OMB_WEBHOOK_PORT: String(webhookPort()), OMB_YIELD_TO_DESKTOP: yieldToDesktop },
        stdio: detached ? ['ignore', out!, out!] : ['ignore', 'pipe', 'pipe'],
        detached,
        windowsHide: true, // Windows: không bật cửa sổ console cho server chạy nền
      });
    } catch (e) {
      // Lỗi lúc bật (vd EBADF ngay khi AIOS vừa tải lại) không được làm sập AIOS: báo lỗi và thử lại sau.
      const retryInMs = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]!;
      attempt += 1;
      state = { kind: 'crashed', reason: `Không bật được GenBot server (${(e as NodeJS.ErrnoException).code ?? (e as Error).message}).`, retryInMs };
      log(`${state.reason} Thử lại sau ${Math.round(retryInMs / 1000)} giây.`);
      schedule(retryInMs);
      return;
    } finally {
      if (out !== null) fs.closeSync(out);
    }
    if (detached) proc.unref();
    child = proc;
    const keep = (b: Buffer) => {
      tail = (tail + b.toString()).slice(-2000);
    };
    proc.stdout?.on('data', keep);
    proc.stderr?.on('data', keep);
    proc.on('spawn', () => {
      state = { kind: 'running', pid: proc.pid ?? 0 };
    });
    proc.on('error', (err) => {
      tail += `\n${err.message}`;
    });
    proc.on('exit', (code, signal) => {
      child = null;
      if (stopping) return;
      const retryInMs = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]!;
      attempt += 1;
      const lastLine = (tail || (detached ? lastLogLine(logFile()) : '')).trim().split('\n').filter(Boolean).pop() ?? '';
      state = { kind: 'crashed', reason: `GenBot server dừng (${signal ?? code}). ${lastLine}`.trim(), retryInMs };
      log(`${state.reason} Thử lại sau ${Math.round(retryInMs / 1000)} giây.`);
      schedule(retryInMs);
    });
    // Chạy ổn 2 phút thì xoá đếm lần lỗi.
    setTimeout(() => {
      if (child === proc) attempt = 0;
    }, 120_000).unref();
  }

  return {
    name: 'genbot',
    start(ctx: ServerContext) {
      log = ctx.log;
      stopping = false;
      if (process.env.AIOS_GENBOT_AUTOSTART === '0') {
        state = { kind: 'disabled', reason: 'Đã tắt tự bật GenBot (AIOS_GENBOT_AUTOSTART=0).' };
        return;
      }
      void ensure();
    },
    async stop() {
      stopping = true;
      if (timer) clearTimeout(timer);
      const proc = child;
      if (!proc || proc.exitCode !== null) return;
      if (keepRunning()) {
        // GenBot chạy tách: để nó sống tiếp, lần sau AIOS dùng lại. Chỉ bỏ theo dõi tiến trình.
        proc.removeAllListeners('exit');
        child = null;
        return;
      }
      await new Promise<void>((done) => {
        const kill = setTimeout(() => proc.kill('SIGKILL'), 5_000);
        proc.once('exit', () => {
          clearTimeout(kill);
          done();
        });
        proc.kill('SIGTERM');
      });
    },
  };
}

function lastLogLine(file: string): string {
  try {
    const fd = fs.openSync(file, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const len = Math.min(size, 2000);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      return buf.toString();
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

export const genbotFeature = createGenbotSupervisor();
