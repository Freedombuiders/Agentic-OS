// Giữ cho GenBot luôn có mặt để khung nhúng hiện ngay khi mở AIOS.
// Nếu app GenBot desktop (hoặc một GenBot server khác) đã chạy thì dùng luôn nó, không làm gì thêm.
// Nếu chưa có thì AIOS bật bản server headless có sẵn trong app (`genbot serve`), chạy bằng Node của chính app
// (ELECTRON_RUN_AS_NODE, vì module native của GenBot build cho Electron). Dữ liệu dùng chung ~/.genbot với app desktop,
// nên bot, bộ nhớ và khoá Bot API giống hệt. AIOS chỉ tắt đúng tiến trình nó đã bật.
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Feature, ServerContext } from '../context.js';
import { detectGenbotUi } from './ui.js';

const MAC_APP = '/Applications/GenBot.app';
const BACKOFF_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

export interface GenbotLauncher {
  exec: string;
  script: string;
  env: Record<string, string>;
}

/** Tìm bản server của GenBot. AIOS_GENBOT_SERVER_JS (bản build từ source, + AIOS_GENBOT_NODE) được ưu tiên; không có thì lấy trong GenBot.app. */
export function findLauncher(env: NodeJS.ProcessEnv = process.env): GenbotLauncher | null {
  const script = env.AIOS_GENBOT_SERVER_JS?.trim();
  if (script) {
    if (!fs.existsSync(script)) return null;
    // Bản build từ source GenBot chạy bằng Node thường; AIOS_GENBOT_NODE đổi được trình chạy.
    const node = env.AIOS_GENBOT_NODE?.trim();
    return { exec: node || process.execPath, script, env: {} };
  }
  const appBin = path.join(MAC_APP, 'Contents/MacOS/GenBot');
  const appScript = path.join(MAC_APP, 'Contents/Resources/server/openmausbot.js');
  if (process.platform === 'darwin' && fs.existsSync(appBin) && fs.existsSync(appScript)) {
    return { exec: appBin, script: appScript, env: { ELECTRON_RUN_AS_NODE: '1' } };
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

export function createGenbotSupervisor(deps: { detect?: () => Promise<string | null>; launcher?: () => GenbotLauncher | null } = {}): Feature {
  const detect = deps.detect ?? (() => detectGenbotUi());
  const launcher = deps.launcher ?? (() => findLauncher());
  let child: ChildProcess | null = null;
  let timer: NodeJS.Timeout | null = null;
  let attempt = 0;
  let stopping = false;
  let log: (m: string) => void = () => {};

  const port = () => Number(process.env.AIOS_GENBOT_SERVER_PORT) || 8799;
  const webhookPort = () => Number(process.env.AIOS_GENBOT_WEBHOOK_PORT) || 8800;
  const dataDir = () => process.env.AIOS_GENBOT_DATA_DIR?.trim() || path.join(os.homedir(), '.genbot');

  const schedule = (ms: number) => {
    if (stopping) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void ensure(), ms);
  };

  async function ensure(): Promise<void> {
    if (stopping || child) return;
    if (await detect()) {
      state = { kind: 'external' };
      attempt = 0;
      schedule(30_000); // kiểm lại định kỳ: app desktop tắt thì AIOS bật bản server
      return;
    }
    const l = launcher();
    if (!l) {
      state = { kind: 'missing', reason: 'Không tìm thấy GenBot trên máy này (cần /Applications/GenBot.app hoặc đặt AIOS_GENBOT_SERVER_JS).' };
      schedule(60_000);
      return;
    }
    state = { kind: 'starting' };
    const args = [l.script, 'serve', '--port', String(port()), '--data-dir', dataDir(), '--label', 'AIOS', '--no-open', '--no-pair'];
    log(`GenBot chưa chạy: AIOS bật GenBot server headless ở cổng ${port()} (dữ liệu ${dataDir()}).`);
    const proc = spawn(l.exec, args, {
      env: { ...process.env, ...l.env, OMB_WEBHOOK_PORT: String(webhookPort()) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child = proc;
    let tail = '';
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
      const lastLine = tail.trim().split('\n').filter(Boolean).pop() ?? '';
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

export const genbotFeature = createGenbotSupervisor();
