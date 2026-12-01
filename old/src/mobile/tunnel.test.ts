// The tunnel runner against fake `cloudflared` binaries (Node scripts). No real tunnel is ever started.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { banner, fakeCloudflared } from './test-mobile.js';
import { cloudflaredInstallHint, createTunnelRunner, type TunnelRunner, type TunnelStatus } from './tunnel.js';

const running: TunnelRunner[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((r) => r.stop(500)));
});

const until = async (cond: () => boolean, ms = 5000) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
};

function runner(bin: string, over: Partial<Parameters<typeof createTunnelRunner>[0]> = {}) {
  const urls: string[] = [];
  const states: TunnelStatus[] = [];
  const r = createTunnelRunner({
    binary: bin,
    targetUrl: 'http://127.0.0.1:4382',
    onUrl: (u) => urls.push(u),
    onStatus: (s) => states.push(s),
    backoff: { initialMs: 50, maxMs: 200, stableMs: 10_000 },
    ...over,
  });
  running.push(r);
  return { r, urls, states };
}

describe('tunnel runner', () => {
  it('starts cloudflared without a shell, with only the quick-tunnel arguments and a minimal environment, and reads the address', async () => {
    process.env.AIOS_TOKEN_FOR_TEST = 'should-not-leak';
    const fake = fakeCloudflared(`log(${JSON.stringify(banner('https://quiet-river-1234.trycloudflare.com'))}); setInterval(() => {}, 1000);`);
    const { r, urls } = runner(fake.bin);
    r.start();
    await until(() => urls.length === 1);
    delete process.env.AIOS_TOKEN_FOR_TEST;
    expect(urls).toEqual(['https://quiet-river-1234.trycloudflare.com']);
    expect(r.status()).toMatchObject({ state: 'running', url: 'https://quiet-river-1234.trycloudflare.com', error: null });
    const seen = JSON.parse(fs.readFileSync(fake.argsFile, 'utf8')) as { argv: string[]; env: string[] };
    expect(seen.argv).toEqual(['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:4382']);
    expect(seen.env).not.toContain('AIOS_TOKEN_FOR_TEST');
    expect(seen.env.filter((k) => k.startsWith('AIOS_'))).toEqual([]);
    await r.stop();
    expect(r.status()).toMatchObject({ state: 'off', url: null });
  });

  it('restarts when cloudflared dies, and reports the new address', async () => {
    // each run prints a different address, then exits after a moment
    const fake = fakeCloudflared(`
      let n = 0; try { n = Number(fs.readFileSync(STATE_FILE, 'utf8')); } catch {}
      fs.writeFileSync(STATE_FILE, String(n + 1));
      log(${JSON.stringify(banner('https://run-NUM.trycloudflare.com'))}.replace('NUM', String(n)));
      setTimeout(() => process.exit(1), n < 2 ? 100 : 60000);
    `);
    const { r, urls, states } = runner(fake.bin);
    r.start();
    await until(() => urls.length === 3);
    expect(urls).toEqual(['https://run-0.trycloudflare.com', 'https://run-1.trycloudflare.com', 'https://run-2.trycloudflare.com']);
    expect(states.some((s) => s.state === 'restarting')).toBe(true);
    expect(r.status().restarts).toBe(2);
  });

  it('restarts when no address shows up in time', async () => {
    const fake = fakeCloudflared(`
      let n = 0; try { n = Number(fs.readFileSync(STATE_FILE, 'utf8')); } catch {}
      fs.writeFileSync(STATE_FILE, String(n + 1));
      if (n > 0) log(${JSON.stringify(banner('https://late.trycloudflare.com'))});
      setInterval(() => {}, 1000);
    `);
    const { r, urls } = runner(fake.bin, { urlTimeoutMs: 150 });
    r.start();
    await until(() => urls.length === 1);
    expect(urls).toEqual(['https://late.trycloudflare.com']);
  });

  it('a missing binary says how to install it, and does not retry or download anything', async () => {
    const missing = path.join(os.tmpdir(), 'no-such-dir-aios', 'cloudflared');
    const { r, states } = runner(missing);
    r.start();
    await until(() => r.status().state === 'missing');
    expect(r.status().error).toBe(cloudflaredInstallHint());
    expect(r.status().error).toMatch(/cloudflared/);
    await new Promise((res) => setTimeout(res, 200));
    expect(states.filter((s) => s.state === 'restarting')).toHaveLength(0);
  });

  it('install hints per platform', () => {
    expect(cloudflaredInstallHint('darwin')).toContain('brew install cloudflared');
    expect(cloudflaredInstallHint('win32')).toContain('winget install --id Cloudflare.cloudflared');
    expect(cloudflaredInstallHint('linux')).toContain('developers.cloudflare.com');
  });

  it('stop() ends a cloudflared that ignores SIGTERM', async () => {
    const fake = fakeCloudflared(`process.removeAllListeners('SIGTERM'); process.on('SIGTERM', () => {}); log(${JSON.stringify(banner('https://stubborn.trycloudflare.com'))}); setInterval(() => {}, 1000);`);
    const { r, urls } = runner(fake.bin);
    r.start();
    await until(() => urls.length === 1);
    const t = Date.now();
    await r.stop(200);
    expect(Date.now() - t).toBeLessThan(3000);
    expect(r.status().state).toBe('off');
  });
});
