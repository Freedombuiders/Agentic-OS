#!/usr/bin/env node
// Standalone loopback frame proxy for GenBot (optional: AIOS-Lite starts its own proxy automatically,
// use this script when exposing GenBot via a dedicated tunnel/domain such as https://bot.example.com).
import http from 'node:http';
import net from 'node:net';

const LISTEN = Number(process.env.AIOS_GENBOT_FRAME_PROXY_PORT || 8798);
const TARGET_HOST = process.env.AIOS_GENBOT_HOST || '127.0.0.1';
const TARGET_PORT = Number(process.env.AIOS_GENBOT_PORT || 8799);
const ANCESTORS =
  process.env.AIOS_GENBOT_FRAME_ANCESTORS ||
  "'self' http://127.0.0.1:5173 http://localhost:5173 http://127.0.0.1:4380 http://localhost:4380";

function rewriteHeaders(headers) {
  const out = { ...headers };
  delete out['x-frame-options'];
  const raw = out['content-security-policy'];
  const text = Array.isArray(raw) ? raw.join('; ') : typeof raw === 'string' ? raw : '';
  const parts = text
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p && !/^frame-ancestors\b/i.test(p));
  parts.push(`frame-ancestors ${ANCESTORS}`);
  out['content-security-policy'] = parts.join('; ');
  return out;
}

const server = http.createServer((req, res) => {
  const upReq = http.request(
    { host: TARGET_HOST, port: TARGET_PORT, method: req.method, path: req.url, headers: req.headers },
    (upRes) => {
      res.writeHead(upRes.statusCode || 502, upRes.statusMessage, rewriteHeaders(upRes.headers));
      upRes.pipe(res);
    },
  );
  upReq.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('GenBot unavailable');
  });
  req.pipe(upReq);
});

server.on('upgrade', (req, socket, head) => {
  const up = net.connect(TARGET_PORT, TARGET_HOST, () => {
    const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    }
    up.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head?.length) up.write(head);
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

server.listen(LISTEN, '127.0.0.1', () => {
  console.log(`GenBot frame proxy http://127.0.0.1:${LISTEN} -> http://${TARGET_HOST}:${TARGET_PORT}`);
});
