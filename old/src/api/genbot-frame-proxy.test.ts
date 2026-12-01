// Loopback frame proxy for embedding the local GenBot UI inside AIOS-Lite (/bots).
import http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import {
  defaultFrameAncestors,
  externalGenbotFrameUrl,
  rewriteFrameHeaders,
  startGenbotFrameProxy,
  type GenbotFrameProxyHandle,
} from './genbot-frame-proxy.js';

describe('genbot-frame-proxy helpers', () => {
  it('strips X-Frame-Options and narrows CSP frame-ancestors while preserving other directives', () => {
    const out = rewriteFrameHeaders(
      {
        'x-frame-options': 'DENY',
        'content-security-policy': "default-src 'self'; frame-ancestors 'none'; img-src * data:",
        'content-type': 'text/html',
      },
      "'self' http://127.0.0.1:5173",
    );
    expect(out['x-frame-options']).toBeUndefined();
    expect(out['content-security-policy']).toBe(
      "default-src 'self'; img-src * data:; frame-ancestors 'self' http://127.0.0.1:5173",
    );
    expect(out['content-type']).toBe('text/html');
  });

  it('adds frame-ancestors when upstream had no CSP header', () => {
    const out = rewriteFrameHeaders({ 'content-type': 'text/plain' }, "'self' http://127.0.0.1:4380");
    expect(out['content-security-policy']).toBe("frame-ancestors 'self' http://127.0.0.1:4380");
  });

  it('computes default frame-ancestors from local ports and AIOS_ALLOWED_ORIGINS', () => {
    const val = defaultFrameAncestors({
      apiPort: 4380,
      webPort: 5173,
      env: { AIOS_ALLOWED_ORIGINS: 'https://os.example.com/path, javascript:alert(1)' },
    });
    expect(val).toContain("'self'");
    expect(val).toContain('http://127.0.0.1:5173');
    expect(val).toContain('http://127.0.0.1:4380');
    expect(val).toContain('https://os.example.com');
    expect(val).not.toContain('javascript:');
  });

  it('validates optional AIOS_GENBOT_FRAME_URL (https or loopback http only)', () => {
    expect(externalGenbotFrameUrl({})).toBeNull();
    expect(externalGenbotFrameUrl({ AIOS_GENBOT_FRAME_URL: 'https://bot.freedombuilders.vn/' })).toBe('https://bot.freedombuilders.vn/');
    expect(externalGenbotFrameUrl({ AIOS_GENBOT_FRAME_URL: 'http://127.0.0.1:8798' })).toBe('http://127.0.0.1:8798/');
    expect(externalGenbotFrameUrl({ AIOS_GENBOT_FRAME_URL: 'http://evil.example' })).toBeNull();
    expect(externalGenbotFrameUrl({ AIOS_GENBOT_FRAME_URL: 'javascript:alert(1)' })).toBeNull();
  });
});

describe('startGenbotFrameProxy', () => {
  let proxy: GenbotFrameProxyHandle | null = null;
  let upstream: http.Server | null = null;

  afterEach(async () => {
    await proxy?.close();
    proxy = null;
    if (upstream) {
      await new Promise<void>((done) => upstream!.close(() => done()));
      upstream = null;
    }
  });

  it('proxies HTTP to the local upstream, removes X-Frame-Options, and narrows frame-ancestors', async () => {
    upstream = http.createServer((_req, res) => {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'x-frame-options': 'DENY',
        'content-security-policy': "default-src 'self'; frame-ancestors 'none'",
      });
      res.end('<h1>GenBot UI</h1>');
    });
    await new Promise<void>((done) => upstream!.listen(0, '127.0.0.1', () => done()));
    const upPort = (upstream.address() as { port: number }).port;

    proxy = await startGenbotFrameProxy({
      port: 0,
      targetUrl: `http://127.0.0.1:${upPort}`,
      ancestors: "'self' http://127.0.0.1:5173",
    });

    const res = await fetch(`${proxy.url}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('<h1>GenBot UI</h1>');
    expect(res.headers.get('x-frame-options')).toBeNull();
    expect(res.headers.get('content-security-policy')).toBe("default-src 'self'; frame-ancestors 'self' http://127.0.0.1:5173");
  });

  it('returns 502 with frame-ancestors when upstream GenBot is not running', async () => {
    // Grab an unused port then immediately close it so connection is refused cleanly.
    const probe = http.createServer();
    await new Promise<void>((done) => probe.listen(0, '127.0.0.1', () => done()));
    const deadPort = (probe.address() as { port: number }).port;
    await new Promise<void>((done) => probe.close(() => done()));

    proxy = await startGenbotFrameProxy({
      port: 0,
      targetUrl: `http://127.0.0.1:${deadPort}`,
      ancestors: "'self' http://127.0.0.1:5173",
    });

    const res = await fetch(`${proxy.url}/`);
    expect(res.status).toBe(502);
    expect(res.headers.get('content-security-policy')).toContain('http://127.0.0.1:5173');
  });
});
