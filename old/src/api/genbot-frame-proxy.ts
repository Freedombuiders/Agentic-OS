// Local loopback frame proxy for the GenBot desktop UI (default :8798 -> :8799).
// GenBot answers X-Frame-Options: DENY / frame-ancestors 'none' so random sites cannot embed it.
// This proxy binds only to 127.0.0.1 and narrows frame-ancestors strictly to the AIOS-Lite origins,
// forwarding HTTP and WebSocket upgrades transparently so GenBot runs embedded inside /bots.
import http from 'node:http';
import net from 'node:net';
import { genbotLocalUiUrl } from './routes/genbot.js';

export const GENBOT_FRAME_PROXY_DEFAULT_PORT = 8798;

export interface GenbotFrameProxyHandle {
  url: string;
  port: number;
  owned: boolean;
  setTarget(targetUrl: string): void;
  close(): Promise<void>;
}

const LOOPBACK_HOST_RE = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i;

/**
 * Optional explicit URL for the embedded GenBot iframe (e.g. https://bot.example.com when hosted
 * behind a tunnel/reverse proxy that already sets frame-ancestors). Accepts https:// or loopback http://.
 */
export function externalGenbotFrameUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = (env.AIOS_GENBOT_FRAME_URL ?? '').trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:') return u.toString();
    if (u.protocol === 'http:' && LOOPBACK_HOST_RE.test(u.hostname)) return u.toString();
  } catch {
    /* ignore invalid URL */
  }
  return null;
}

export function frameProxyPort(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AIOS_GENBOT_FRAME_PROXY_PORT || GENBOT_FRAME_PROXY_DEFAULT_PORT);
  return Number.isInteger(n) && n >= 0 && n <= 65535 ? n : GENBOT_FRAME_PROXY_DEFAULT_PORT;
}

/** Allowed frame-ancestors value: only AIOS-Lite's own local origins plus any explicitly configured origins. */
export function defaultFrameAncestors(opts: { apiPort?: number; webPort?: number; env?: NodeJS.ProcessEnv } = {}): string {
  const env = opts.env ?? process.env;
  const custom = (env.AIOS_GENBOT_FRAME_ANCESTORS ?? '').trim();
  if (custom) return custom.replace(/[;\r\n]+/g, ' ').trim();
  const apiPort = opts.apiPort ?? (Number(env.AIOS_PORT) || 4380);
  const webPort = opts.webPort ?? (Number(env.AIOS_WEB_PORT) || 5173);
  const items = new Set<string>([
    "'self'",
    `http://127.0.0.1:${webPort}`,
    `http://localhost:${webPort}`,
    `http://127.0.0.1:${apiPort}`,
    `http://localhost:${apiPort}`,
  ]);
  for (const raw of (env.AIOS_ALLOWED_ORIGINS ?? '').split(',')) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const u = new URL(trimmed);
      if (u.protocol === 'http:' || u.protocol === 'https:') items.add(u.origin);
    } catch {
      /* ignore invalid entry */
    }
  }
  return [...items].join(' ');
}

/** Strips X-Frame-Options and replaces/appends frame-ancestors in Content-Security-Policy. */
export function rewriteFrameHeaders(
  headers: http.IncomingHttpHeaders,
  ancestors: string,
): http.OutgoingHttpHeaders {
  const out: http.OutgoingHttpHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === 'x-frame-options') continue;
    out[k] = v;
  }
  const directive = `frame-ancestors ${ancestors}`;
  const rawCsp = out['content-security-policy'];
  const cspText = Array.isArray(rawCsp) ? rawCsp.join('; ') : typeof rawCsp === 'string' ? rawCsp : '';
  const parts = cspText
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p && !/^frame-ancestors\b/i.test(p));
  parts.push(directive);
  out['content-security-policy'] = parts.join('; ');
  return out;
}

function parseLoopbackTarget(rawUrl: string): { host: string; port: number } {
  const u = new URL(rawUrl);
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const port = Number(u.port) || 8799;
  return { host, port };
}

export interface StartGenbotFrameProxyOptions {
  port?: number;
  targetUrl?: string;
  ancestors?: string;
  apiPort?: number;
  env?: NodeJS.ProcessEnv;
  log?: { info(obj: unknown, msg: string): void; warn(obj: unknown, msg: string): void };
}

export async function startGenbotFrameProxy(opts: StartGenbotFrameProxyOptions = {}): Promise<GenbotFrameProxyHandle> {
  const env = opts.env ?? process.env;
  const listenPort = opts.port ?? frameProxyPort(env);
  let target = parseLoopbackTarget(opts.targetUrl ?? genbotLocalUiUrl(env));
  const ancestors = opts.ancestors ?? defaultFrameAncestors({ apiPort: opts.apiPort, env });

  const setTarget = (nextUrl: string) => {
    try {
      const u = new URL(nextUrl);
      if (u.protocol === 'http:' && LOOPBACK_HOST_RE.test(u.hostname)) {
        target = parseLoopbackTarget(u.origin);
      }
    } catch {
      /* keep current target */
    }
  };

  const server = http.createServer((req, res) => {
    const upstream = http.request(
      {
        host: target.host,
        port: target.port,
        method: req.method,
        path: req.url,
        headers: req.headers,
      },
      (up) => {
        res.writeHead(up.statusCode ?? 502, up.statusMessage, rewriteFrameHeaders(up.headers, ancestors));
        up.pipe(res);
      },
    );
    upstream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(502, {
          'content-type': 'text/plain; charset=utf-8',
          'content-security-policy': `frame-ancestors ${ancestors}`,
        });
      }
      res.end('GenBot chưa chạy trên máy này.');
    });
    res.on('close', () => {
      if (!res.writableEnded) upstream.destroy();
    });
    req.on('error', () => upstream.destroy());
    req.pipe(upstream);
  });

  server.on('upgrade', (req, socket, head) => {
    const up = net.connect(target.port, target.host, () => {
      const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
      }
      up.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (head.length > 0) up.write(head);
      up.pipe(socket);
      socket.pipe(up);
    });
    const close = () => {
      up.destroy();
      socket.destroy();
    };
    up.on('error', close);
    socket.on('error', close);
  });

  return new Promise<GenbotFrameProxyHandle>((resolve, reject) => {
    server.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && listenPort > 0) {
        opts.log?.warn({ port: listenPort }, 'Cổng proxy nhúng GenBot đang được dùng; giữ nguyên dịch vụ hiện có');
        resolve({
          url: `http://127.0.0.1:${listenPort}`,
          port: listenPort,
          owned: false,
          setTarget,
          close: async () => undefined,
        });
        return;
      }
      reject(err);
    });
    server.listen(listenPort, '127.0.0.1', () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : listenPort;
      const url = `http://127.0.0.1:${boundPort}`;
      opts.log?.info({ port: boundPort, target: `http://${target.host}:${target.port}` }, 'GenBot frame proxy đang chạy');
      resolve({
        url,
        port: boundPort,
        owned: true,
        setTarget,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}
