// Test helpers for src/mobile: a pair-ticket signer standing in for the cloud's ES256 key, a fake cloud (GET /me,
// POST /machines, signed PUT /machines/:id/tunnel, JWKS) and fake cloudflared binaries. Nothing reaches the network.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createCipher } from '../core/crypto.js';
import { migrateCore, openDb, type DB } from '../core/db.js';
import type { AttentionItem } from '../core/types.js';
import { tunnelSigningMessage } from './keys.js';
import { PAIR_TICKET_ISSUER, PAIR_TICKET_TYP, type Jwk } from './tickets.js';

export const MACHINE_ID = 'mac_test';
export const USER_ID = 'usr_lan';
export const T0 = Date.UTC(2026, 10, 27, 9, 0, 0);

export function memDb(): DB {
  const db = openDb(':memory:');
  migrateCore(db);
  return db;
}

export const testCipher = () => createCipher('test-encryption-key');

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

export function ticketSigner(kid = 'p2026') {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pub = publicKey.export({ format: 'jwk' });
  const jwk: Jwk = { kty: 'EC', crv: 'P-256', x: pub.x!, y: pub.y!, kid, alg: 'ES256', use: 'sig' };
  return {
    kid,
    jwk,
    /** Signs a ticket; claims default to a valid one for MACHINE_ID / USER_ID at `now`. */
    sign(over: Record<string, unknown> = {}, opts: { now?: number; header?: Record<string, unknown>; key?: crypto.KeyObject } = {}): string {
      const nowSec = Math.floor((opts.now ?? T0) / 1000);
      const header = { alg: 'ES256', typ: PAIR_TICKET_TYP, kid, ...opts.header };
      const claims = { iss: PAIR_TICKET_ISSUER, sub: USER_ID, aud: MACHINE_ID, iat: nowSec, nbf: nowSec - 30, exp: nowSec + 300, jti: crypto.randomBytes(12).toString('base64url'), ...over };
      const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
      const sig = crypto.sign('sha256', Buffer.from(input), { key: opts.key ?? privateKey, dsaEncoding: 'ieee-p1363' });
      return `${input}.${b64url(sig)}`;
    },
  };
}

export function fakeAttention(items: AttentionItem[] = []) {
  const raised: (Omit<AttentionItem, 'createdAt'>)[] = [];
  return {
    items,
    raised,
    list: () => items,
    raise(item: Omit<AttentionItem, 'createdAt'>) {
      raised.push(item);
      return item;
    },
  };
}

export interface FakeCloudCall {
  method: string;
  path: string;
  auth: string | null;
  body: any;
}

/** A fake agenticos-cloud speaking the machine routes. Checks tunnel signatures like the real one. */
export function fakeCloud(opts: { userId?: string; email?: string; jwks?: Jwk[] } = {}) {
  const base = 'https://cloud.test';
  const calls: FakeCloudCall[] = [];
  const state = { userId: opts.userId ?? USER_ID, email: opts.email ?? 'lan@example.com', jwks: opts.jwks ?? [], publicKey: '', tunnelUrl: null as string | null, failTunnel: false, meStatus: 200 };
  let seq = 0;
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const fetchImpl = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input);
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = new Headers(init.headers);
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ method, path: url.pathname, auth: headers.get('authorization'), body });
    if (url.origin !== base) throw new TypeError('fetch failed');
    if (url.pathname === '/.well-known/jwks.json') return json(200, { keys: state.jwks });
    if (headers.get('authorization') !== 'Bearer machine-session') return json(401, { error: { code: 'unauthorized', message: 'Cần đăng nhập.' } });
    if (method === 'GET' && url.pathname === '/me') {
      if (state.meStatus !== 200) return json(state.meStatus, { error: { code: 'x', message: 'lỗi' } });
      return json(200, { user: { id: state.userId, email: state.email }, sessions: [] });
    }
    if (method === 'POST' && url.pathname === '/machines') {
      state.publicKey = body.publicKey;
      return json(201, { id: `${MACHINE_ID}${seq++ ? `_${seq}` : ''}`, label: body.label, tunnelUrl: null, online: false, lastSeenAt: null, createdAt: new Date(T0).toISOString() });
    }
    const m = /^\/machines\/([^/]+)\/tunnel$/.exec(url.pathname);
    if (method === 'PUT' && m) {
      if (state.failTunnel) return json(500, { error: { code: 'internal', message: 'lỗi' } });
      const key = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(state.publicKey, 'base64').toString('base64url') }, format: 'jwk' });
      const ok = crypto.verify(null, tunnelSigningMessage(decodeURIComponent(m[1]!), body.tunnelUrl, body.ts), key, Buffer.from(body.signature, 'base64'));
      if (!ok) return json(401, { error: { code: 'bad_signature', message: 'Chữ ký của máy không đúng.' } });
      state.tunnelUrl = body.tunnelUrl;
      return json(200, { id: m[1], label: 'x', tunnelUrl: body.tunnelUrl, online: true, lastSeenAt: null, createdAt: new Date(T0).toISOString() });
    }
    return json(404, { error: { code: 'not_found', message: 'Không có đường này.' } });
  };
  return { base, calls, state, fetchImpl, credentials: () => ({ cloudUrl: base, token: 'machine-session' }) };
}

/**
 * Writes an executable fake `cloudflared` (a Node script) into a fresh temp dir. `body` is the script after the
 * shebang; it may use `log(text)` (to stderr, as cloudflared does) and `ARGS_FILE` / `STATE_FILE` in the same dir.
 */
export function fakeCloudflared(body: string): { bin: string; dir: string; argsFile: string; stateFile: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-cloudflared-'));
  const bin = path.join(dir, 'cloudflared');
  const argsFile = path.join(dir, 'args.json');
  const stateFile = path.join(dir, 'state.txt');
  const script = [
    `#!${process.execPath}`,
    `const fs = require('node:fs');`,
    `const ARGS_FILE = ${JSON.stringify(argsFile)};`,
    `const STATE_FILE = ${JSON.stringify(stateFile)};`,
    `const log = (t) => process.stderr.write(t + '\\n');`,
    `fs.writeFileSync(ARGS_FILE, JSON.stringify({ argv: process.argv.slice(2), env: Object.keys(process.env) }));`,
    `process.on('SIGTERM', () => process.exit(0));`,
    body,
  ].join('\n');
  fs.writeFileSync(bin, script, { mode: 0o755 });
  return { bin, dir, argsFile, stateFile };
}

/** cloudflared's real banner, around a given address. */
export const banner = (url: string) => [
  'INF Requesting new quick Tunnel on trycloudflare.com...',
  'INF +--------------------------------------------------------------------------------------------+',
  'INF |  Your quick Tunnel has been created! Visit it at (it may take some time to be reachable):  |',
  `INF |  ${url}                                                    |`,
  'INF +--------------------------------------------------------------------------------------------+',
].join('\n');
