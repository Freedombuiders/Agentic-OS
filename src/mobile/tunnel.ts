// Runs `cloudflared tunnel --url http://127.0.0.1:<mobile port>` (a quick tunnel: no Cloudflare account, a new
// https://<random>.trycloudflare.com address on every start), reads the address from its output, and restarts it with
// a growing delay when it exits. The caller reports each new address to the cloud.
//
// The binary is started without a shell (child_process.spawn with shell: false: the same argv-only call execFile
// makes; execFile itself is not used because it buffers all output for the life of the process). It gets a minimal
// environment, so AIOS_TOKEN, AIOS_ENCRYPTION_KEY and API keys from .env never reach it. A missing binary is reported
// with install instructions; this code never downloads anything.
import { spawn, type ChildProcess } from 'node:child_process';
import os from 'node:os';

export type TunnelState = 'off' | 'starting' | 'running' | 'restarting' | 'missing' | 'error';

export interface TunnelStatus {
  state: TunnelState;
  url: string | null;
  /** Vietnamese, for the settings screen */
  error: string | null;
  restarts: number;
}

export type SpawnImpl = (command: string, args: readonly string[], options: { stdio: ['ignore', 'pipe', 'pipe']; shell: false; env: NodeJS.ProcessEnv; windowsHide: true }) => ChildProcess;

export interface TunnelOptions {
  /** path or name of the cloudflared binary (AIOS_CLOUDFLARED_PATH, default "cloudflared" on PATH) */
  binary: string;
  /** the local address the tunnel forwards to */
  targetUrl: string;
  onUrl: (url: string) => void;
  onStatus?: (status: TunnelStatus) => void;
  spawnImpl?: SpawnImpl;
  /** restart delay: starts at `initialMs`, doubles up to `maxMs`; back to `initialMs` after a run of `stableMs` */
  backoff?: { initialMs?: number; maxMs?: number; stableMs?: number };
  /** how long to wait for the address before restarting (default 60 s) */
  urlTimeoutMs?: number;
  now?: () => number;
}

const URL_RE = /https:\/\/[a-z0-9][a-z0-9-]{0,62}\.trycloudflare\.com\b/i;

/** How to install cloudflared on this OS. Shown as is; nothing is installed for the owner. */
export function cloudflaredInstallHint(platform: NodeJS.Platform = os.platform()): string {
  const page = 'https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/';
  if (platform === 'darwin') return `Chưa có cloudflared trên máy. Cài bằng Homebrew: brew install cloudflared (hoặc tải ở ${page}), rồi bật lại.`;
  if (platform === 'win32') return `Chưa có cloudflared trên máy. Cài bằng: winget install --id Cloudflare.cloudflared (hoặc tải ở ${page}), rồi bật lại.`;
  return `Chưa có cloudflared trên máy. Cài theo hướng dẫn cho bản Linux của bạn ở ${page}, rồi bật lại.`;
}

/** Only what cloudflared needs to run and find its config directory. */
export function tunnelEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const keep = ['PATH', 'HOME', 'USERPROFILE', 'SYSTEMROOT', 'TMPDIR', 'TEMP', 'TMP', 'LANG'];
  return Object.fromEntries(keep.filter((k) => env[k] !== undefined).map((k) => [k, env[k]]));
}

export function createTunnelRunner(opts: TunnelOptions) {
  const spawnImpl: SpawnImpl = opts.spawnImpl ?? ((cmd, args, o) => spawn(cmd, [...args], o));
  const now = opts.now ?? Date.now;
  const initialMs = opts.backoff?.initialMs ?? 1000;
  const maxMs = opts.backoff?.maxMs ?? 60_000;
  const stableMs = opts.backoff?.stableMs ?? 60_000;
  const urlTimeoutMs = opts.urlTimeoutMs ?? 60_000;

  let status: TunnelStatus = { state: 'off', url: null, error: null, restarts: 0 };
  let child: ChildProcess | null = null;
  let wanted = false;
  let delay = initialMs;
  let restartTimer: NodeJS.Timeout | null = null;
  let urlTimer: NodeJS.Timeout | null = null;
  let exited: Promise<void> = Promise.resolve();

  const set = (patch: Partial<TunnelStatus>) => {
    status = { ...status, ...patch };
    opts.onStatus?.(status);
  };

  const clearTimers = () => {
    if (restartTimer) clearTimeout(restartTimer);
    if (urlTimer) clearTimeout(urlTimer);
    restartTimer = urlTimer = null;
  };

  const scheduleRestart = (reason: string) => {
    if (!wanted) return;
    set({ state: 'restarting', url: null, error: reason, restarts: status.restarts + 1 });
    const wait = delay;
    delay = Math.min(maxMs, delay * 2);
    restartTimer = setTimeout(() => { restartTimer = null; launch(); }, wait);
    restartTimer.unref?.();
  };

  function launch() {
    if (!wanted) return;
    set({ state: status.restarts > 0 ? 'restarting' : 'starting', url: null });
    const startedAt = now();
    let proc: ChildProcess;
    try {
      proc = spawnImpl(opts.binary, ['tunnel', '--no-autoupdate', '--url', opts.targetUrl], {
        stdio: ['ignore', 'pipe', 'pipe'], shell: false, env: tunnelEnv(), windowsHide: true,
      });
    } catch (e) {
      handleSpawnError(e as NodeJS.ErrnoException);
      return;
    }
    child = proc;
    let done!: () => void;
    exited = new Promise<void>((r) => { done = r; });

    let buffer = '';
    const read = (chunk: Buffer | string) => {
      buffer = (buffer + chunk.toString()).slice(-8192);
      const m = URL_RE.exec(buffer);
      if (m && child === proc && status.url !== m[0]) {
        buffer = '';
        if (urlTimer) clearTimeout(urlTimer);
        urlTimer = null;
        set({ state: 'running', url: m[0], error: null });
        opts.onUrl(m[0]);
      }
    };
    proc.stdout?.on('data', read);
    proc.stderr?.on('data', read);

    urlTimer = setTimeout(() => {
      urlTimer = null;
      if (child === proc && status.state !== 'running') {
        set({ error: 'cloudflared chưa đưa ra địa chỉ đường hầm, đang chạy lại.' });
        proc.kill('SIGTERM');
      }
    }, urlTimeoutMs);
    urlTimer.unref?.();

    proc.once('error', (e: NodeJS.ErrnoException) => {
      if (child !== proc) return;
      child = null;
      done();
      handleSpawnError(e);
    });
    proc.once('exit', (code, signal) => {
      done();
      if (child !== proc) return;
      child = null;
      if (urlTimer) clearTimeout(urlTimer);
      urlTimer = null;
      if (now() - startedAt >= stableMs) delay = initialMs;
      scheduleRestart(`cloudflared đã dừng (${signal ?? `mã ${code}`}), đang chạy lại.`);
    });
  }

  function handleSpawnError(e: NodeJS.ErrnoException) {
    clearTimers();
    if (e.code === 'ENOENT') {
      // no restart: installing is the owner's call
      wanted = false;
      set({ state: 'missing', url: null, error: cloudflaredInstallHint() });
      return;
    }
    if (e.code === 'EACCES') {
      wanted = false;
      set({ state: 'error', url: null, error: `Không chạy được cloudflared (${opts.binary}): không có quyền chạy tệp này.` });
      return;
    }
    scheduleRestart(`Không chạy được cloudflared: ${e.code ?? e.message}.`);
  }

  return {
    status: (): TunnelStatus => status,

    start(): void {
      if (wanted) return;
      wanted = true;
      delay = initialMs;
      status = { state: 'starting', url: null, error: null, restarts: 0 };
      launch();
    },

    /** Stops cloudflared (TERM, then KILL after `graceMs`) and waits for it to exit. */
    async stop(graceMs = 5000): Promise<void> {
      wanted = false;
      clearTimers();
      const proc = child;
      child = null;
      if (proc && proc.exitCode === null && proc.signalCode === null) {
        const killer = setTimeout(() => proc.kill('SIGKILL'), graceMs);
        killer.unref?.();
        proc.kill('SIGTERM');
        await exited;
        clearTimeout(killer);
      }
      if (status.state !== 'missing') set({ state: 'off', url: null, error: null });
    },
  };
}

export type TunnelRunner = ReturnType<typeof createTunnelRunner>;
