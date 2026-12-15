import { spawn as nodeSpawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ServerContext } from '../context.js';
import { createGenbotSupervisor, findLauncher, genbotServerState, leaseHolderAlive } from './supervisor.js';

const ctx = { log: () => {} } as unknown as ServerContext;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('GenBot supervisor', () => {
  it('không bật gì khi GenBot đã chạy sẵn (app desktop)', async () => {
    let launched = false;
    const sup = createGenbotSupervisor({ detect: async () => 'http://127.0.0.1:8799', launcher: () => { launched = true; return null; } });
    sup.start(ctx);
    await wait(20);
    expect(genbotServerState().kind).toBe('external');
    expect(launched).toBe(false);
    await sup.stop();
  });

  it('báo thiếu khi không tìm thấy GenBot', async () => {
    const sup = createGenbotSupervisor({ detect: async () => null, dataDirHeld: () => false, launcher: () => null });
    sup.start(ctx);
    await wait(20);
    expect(genbotServerState().kind).toBe('missing');
    await sup.stop();
  });

  const fakeServer = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-sup-'));
    const script = path.join(dir, 'fake.js');
    fs.writeFileSync(script, 'setInterval(() => {}, 1000); process.on("SIGTERM", () => process.exit(0));');
    return { dir, script };
  };

  it('bật server khi chưa có, tắt đúng tiến trình mình bật (AIOS_GENBOT_KEEP_RUNNING=0)', async () => {
    const { script } = fakeServer();
    const sup = createGenbotSupervisor({ detect: async () => null, dataDirHeld: () => false, launcher: () => ({ exec: process.execPath, script, env: {} }), keepRunning: false });
    sup.start(ctx);
    await wait(300);
    const st = genbotServerState();
    expect(st.kind).toBe('running');
    const pid = st.kind === 'running' ? st.pid : 0;
    await sup.stop();
    expect(() => process.kill(pid, 0)).toThrow();
  });

  it('mặc định để GenBot sống tiếp khi AIOS dừng, log ra tệp', async () => {
    const { dir, script } = fakeServer();
    const logFile = path.join(dir, 'genbot.log');
    const sup = createGenbotSupervisor({ detect: async () => null, dataDirHeld: () => false, launcher: () => ({ exec: process.execPath, script, env: {} }), keepRunning: true, logFile });
    sup.start(ctx);
    await wait(300);
    const st = genbotServerState();
    expect(st.kind).toBe('running');
    const pid = st.kind === 'running' ? st.pid : 0;
    await sup.stop();
    expect(() => process.kill(pid, 0)).not.toThrow();
    expect(fs.existsSync(logFile)).toBe(true);
    process.kill(pid, 'SIGTERM');
  });

  it('lỗi lúc bật (vd EBADF) không làm sập AIOS, chỉ báo và thử lại', async () => {
    const spawn = (() => {
      throw Object.assign(new Error('spawn EBADF'), { code: 'EBADF' });
    }) as unknown as typeof import('node:child_process').spawn;
    const { dir, script } = fakeServer();
    const sup = createGenbotSupervisor({ detect: async () => null, dataDirHeld: () => false, launcher: () => ({ exec: process.execPath, script, env: {} }), spawn, logFile: path.join(dir, 'g.log') });
    sup.start(ctx);
    await wait(50);
    const st = genbotServerState();
    expect(st.kind).toBe('crashed');
    expect(st.kind === 'crashed' ? st.reason : '').toContain('EBADF');
    await sup.stop();
  });

  it('không bật server khi thư mục dữ liệu đang có tiến trình sống giữ lease', async () => {
    let launched = false;
    const sup = createGenbotSupervisor({ detect: async () => null, dataDirHeld: () => true, launcher: () => { launched = true; return null; } });
    sup.start(ctx);
    await wait(20);
    expect(genbotServerState().kind).toBe('external');
    expect(launched).toBe(false);
    await sup.stop();
  });

  it('server AIOS bật được đánh dấu nhường cho app desktop', async () => {
    const { script } = fakeServer();
    let env: NodeJS.ProcessEnv | undefined;
    const spawn = ((cmd: string, args: string[], opts: { env?: NodeJS.ProcessEnv }) => {
      env = opts.env;
      return nodeSpawn(cmd, args, opts as never);
    }) as unknown as typeof nodeSpawn;
    const sup = createGenbotSupervisor({ detect: async () => null, dataDirHeld: () => false, launcher: () => ({ exec: process.execPath, script, env: {} }), spawn, keepRunning: false });
    sup.start(ctx);
    await wait(300);
    expect(env?.OMB_YIELD_TO_DESKTOP).toBe('1');
    await sup.stop();
  });

  it('tự truyền --public-url, --embed-origin và --sso-redirect khi đặt domain Cloudflare trong env', async () => {
    const { script } = fakeServer();
    const prevPub = process.env.AIOS_PUBLIC_URL;
    const prevGb = process.env.AIOS_GENBOT_PUBLIC_URL;
    process.env.AIOS_PUBLIC_URL = 'https://os.congty.vn/';
    process.env.AIOS_GENBOT_PUBLIC_URL = 'https://bot.congty.vn/';
    let capturedArgs: string[] = [];
    const spawn = ((cmd: string, args: string[], opts: { env?: NodeJS.ProcessEnv }) => {
      capturedArgs = args;
      return nodeSpawn(cmd, args, opts as never);
    }) as unknown as typeof nodeSpawn;
    try {
      const sup = createGenbotSupervisor({ detect: async () => null, dataDirHeld: () => false, launcher: () => ({ exec: process.execPath, script, env: {} }), spawn, keepRunning: false });
      sup.start(ctx);
      await wait(300);
      expect(capturedArgs).toContain('--public-url');
      expect(capturedArgs).toContain('https://bot.congty.vn');
      expect(capturedArgs).toContain('--embed-origin');
      expect(capturedArgs).toContain('https://os.congty.vn');
      expect(capturedArgs).toContain('--sso-redirect');
      expect(capturedArgs).toContain('https://os.congty.vn/api/auth/callback');
      await sup.stop();
    } finally {
      if (prevPub === undefined) delete process.env.AIOS_PUBLIC_URL;
      else process.env.AIOS_PUBLIC_URL = prevPub;
      if (prevGb === undefined) delete process.env.AIOS_GENBOT_PUBLIC_URL;
      else process.env.AIOS_GENBOT_PUBLIC_URL = prevGb;
    }
  });

  it('truyền đường dẫn Resources cho GenBot trên macOS để nạp Claude SDK', () => {
    const contents = path.join('/Applications/GenBot.app', 'Contents');
    const exec = path.join(contents, 'MacOS/GenBot');
    const script = path.join(contents, 'Resources/server/openmausbot.js');
    const exists = vi.spyOn(fs, 'existsSync').mockImplementation((file) => file === exec || file === script);
    try {
      expect(findLauncher({}, 'darwin')).toEqual({
        exec, script, env: { ELECTRON_RUN_AS_NODE: '1', OMB_RESOURCES_PATH: path.join(contents, 'Resources') },
      });
    } finally {
      exists.mockRestore();
    }
  });

  it('findLauncher trên Windows: lấy GenBot.exe và server trong %LOCALAPPDATA%\\Programs\\genbot', () => {
    const local = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-win-'));
    const app = path.join(local, 'Programs', 'genbot');
    expect(findLauncher({ LOCALAPPDATA: local }, 'win32')).toBeNull();
    fs.mkdirSync(path.join(app, 'resources', 'server'), { recursive: true });
    fs.writeFileSync(path.join(app, 'GenBot.exe'), '');
    fs.writeFileSync(path.join(app, 'resources', 'server', 'openmausbot.js'), '');
    expect(findLauncher({ LOCALAPPDATA: local }, 'win32')).toEqual({
      exec: path.join(app, 'GenBot.exe'),
      script: path.join(app, 'resources', 'server', 'openmausbot.js'),
      env: { ELECTRON_RUN_AS_NODE: '1', OMB_RESOURCES_PATH: path.join(app, 'resources') },
    });
    expect(findLauncher({ LOCALAPPDATA: local }, 'linux')).toBeNull();
    fs.rmSync(local, { recursive: true, force: true });
  });

  it('leaseHolderAlive: chỉ đúng khi lease ghi pid của một tiến trình còn sống', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-lease-'));
    expect(leaseHolderAlive(dir)).toBe(false);
    fs.writeFileSync(path.join(dir, 'openmausbot-server.lease'), JSON.stringify({ pid: process.pid }));
    expect(leaseHolderAlive(dir)).toBe(true);
    const gone = spawnSync(process.execPath, ['-e', '']).pid;
    fs.writeFileSync(path.join(dir, 'openmausbot-server.lease'), JSON.stringify({ pid: gone }));
    expect(leaseHolderAlive(dir)).toBe(false);
    fs.writeFileSync(path.join(dir, 'openmausbot-server.lease'), '{not json');
    expect(leaseHolderAlive(dir)).toBe(false);
  });
});
