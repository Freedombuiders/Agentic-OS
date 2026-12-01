import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ServerContext } from '../context.js';
import { createGenbotSupervisor, genbotServerState } from './supervisor.js';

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
    const sup = createGenbotSupervisor({ detect: async () => null, launcher: () => null });
    sup.start(ctx);
    await wait(20);
    expect(genbotServerState().kind).toBe('missing');
    await sup.stop();
  });

  it('bật server khi chưa có, tắt đúng tiến trình mình bật', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-sup-'));
    const script = path.join(dir, 'fake.js');
    fs.writeFileSync(script, 'setInterval(() => {}, 1000); process.on("SIGTERM", () => process.exit(0));');
    const sup = createGenbotSupervisor({ detect: async () => null, launcher: () => ({ exec: process.execPath, script, env: {} }) });
    sup.start(ctx);
    await wait(300);
    const st = genbotServerState();
    expect(st.kind).toBe('running');
    const pid = st.kind === 'running' ? st.pid : 0;
    await sup.stop();
    expect(() => process.kill(pid, 0)).toThrow();
  });
});
