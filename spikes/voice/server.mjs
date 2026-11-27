#!/usr/bin/env node
// Local server for the T26 voice spike browser page. Not part of the app.
//
//   node server.mjs            # http://localhost:8787  (keys from env or repo-root .env)
//   node server.mjs --mock     # fake provider, no key, to check the page works
//
// The real API key stays here; the browser only receives a short-lived key.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import {
  MODELS, SPIKE_DIR, loadKeys, loadSentences, scoreTurn, runTool,
  emptyUsage, addUsage, usageFromOpenAI, usageFromGemini, costUSD,
} from './lib/config.mjs';
import { mintSession } from './lib/mint.mjs';

const port = Number(process.env.PORT || 8787);
const mock = process.argv.includes('--mock');
let mockUrl = null;
if (mock) {
  const { startMock } = await import('./mock-provider.mjs');
  mockUrl = `ws://127.0.0.1:${(await startMock(0)).port}`;
}

const sentences = loadSentences();
const byId = Object.fromEntries(sentences.map((s) => [s.id, s]));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };

const readBody = (req) => new Promise((res, rej) => {
  let b = '';
  req.on('data', (c) => { b += c; if (b.length > 5e6) req.destroy(); });
  req.on('end', () => { try { res(b ? JSON.parse(b) : {}); } catch (e) { rej(e); } });
});
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && url.pathname === '/api/info') {
      const k = loadKeys();
      return json(res, 200, {
        mock,
        models: Object.fromEntries(Object.entries(MODELS).map(([id, m]) => [id, { provider: m.provider, hasKey: mock || !!k[m.provider] }])),
        sentences,
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/session') {
      const b = await readBody(req);
      const minted = await mintSession(b.model, { mock: mockUrl, forWebRTC: b.transport === 'webrtc', vad: b.vad, echo: b.echo });
      return json(res, 200, minted);
    }
    if (req.method === 'POST' && url.pathname === '/api/tool') {
      const b = await readBody(req);
      return json(res, 200, runTool(b.name, b.args || {}));
    }
    if (req.method === 'POST' && url.pathname === '/api/score') {
      // { model, id, reply, toolCalls, rawUsage: [] } -> { score, usage, costUSD }
      const b = await readBody(req);
      const prov = MODELS[b.model]?.provider;
      const usage = (b.rawUsage || []).reduce((u, r) => addUsage(u, prov === 'openai' ? usageFromOpenAI(r) : usageFromGemini(r)), emptyUsage());
      const s = byId[b.id];
      return json(res, 200, { score: s ? scoreTurn(s, { reply: b.reply || '', toolCalls: b.toolCalls || [] }) : null, usage, costUSD: prov ? costUSD(b.model, usage) : 0 });
    }
    if (req.method === 'POST' && url.pathname === '/api/results') {
      const b = await readBody(req);
      mkdirSync(join(SPIKE_DIR, 'results'), { recursive: true });
      const f = join(SPIKE_DIR, 'results', `${new Date().toISOString().slice(0, 19).replace(/:/g, '')}-browser-${b.model}${mock ? '-mock' : ''}.json`);
      writeFileSync(f, JSON.stringify(b, null, 2));
      return json(res, 200, { saved: f });
    }
    if (req.method === 'GET') {
      const p = url.pathname === '/' ? '/index.html' : url.pathname;
      if (p.includes('..')) return json(res, 400, { error: 'bad path' });
      const body = readFileSync(join(SPIKE_DIR, 'public', p));
      res.writeHead(200, { 'Content-Type': types[extname(p)] || 'application/octet-stream' });
      return res.end(body);
    }
    json(res, 404, { error: 'not found' });
  } catch (e) {
    json(res, e.code === 'ENOENT' ? 404 : 500, { error: e.message, code: e.code });
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`voice spike: http://localhost:${port}${mock ? '  (MOCK provider, numbers are fake)' : ''}`);
});
