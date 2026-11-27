/**
 * Machines (T23): where the owner's computers are, so the phone can find them.
 *
 *   POST   /machines                  machine session: register (public key)
 *   PUT    /machines/:id/tunnel       machine session + signature of the machine's key: current tunnel address
 *   GET    /machines                  any session: my machines
 *   GET    /machines/:id              any session: one machine (the phone re-reads the address after a network failure)
 *   DELETE /machines/:id              any session: forget a machine
 *   POST   /machines/:id/pair-ticket  mobile session: a one-time ticket the machine trades for a device token
 *
 * The cloud only learns the tunnel address. Phone and machine talk to each other directly afterwards.
 */
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type {
  ApiMachine, MachineListResponse, OkResponse, PairTicketResponse,
} from '../../../packages/api-types/src/index';
import type { AppEnv } from '../app-types';
import { MAX_MACHINES_PER_USER, TUNNEL_TS_SKEW_MS, machineJson, type MachineRow } from '../db/machines';
import { auditStmt } from '../db/users';
import { requireSession } from '../http/auth';
import { ApiError, badRequest, conflict, forbidden, notFound, readJson, tooManyRequests } from '../http/errors';
import { hit } from '../http/rate-limit';
import { parseMachinePublicKey, tunnelSigningMessage, verifyTunnelSignature } from '../keys/machine-signature';
import { pairingConfigured, signPairTicket } from '../keys/pair-tickets';
import { newId } from '../lib/encoding';

export const machineRoutes = new Hono<AppEnv>();

machineRoutes.use('*', requireSession);

/** Tickets a user may ask for per hour, all machines together. */
const PAIR_TICKETS_PER_HOUR = 30;

function requireKind(c: Context<AppEnv>, kind: 'machine' | 'mobile', message: string) {
  if (c.var.auth.session.kind !== kind) throw forbidden(message);
}

async function ownMachine(c: Context<AppEnv>): Promise<MachineRow> {
  // Someone else's machine is "not found", so ids cannot be probed.
  const row = await c.env.db.prepare('SELECT * FROM machines WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), c.var.auth.user.id).first<MachineRow>();
  if (!row) throw notFound('Không tìm thấy máy này.');
  return row;
}

/**
 * A tunnel address: https origin only (no credentials, path, query or fragment). `wrangler dev` with DEV_MODE
 * also takes http on loopback, to try the whole chain on one computer without a tunnel.
 */
export function normaliseTunnelUrl(raw: string, devMode: boolean): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const loopback = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
  if (url.protocol !== 'https:' && !(devMode && loopback && url.protocol === 'http:')) return null;
  if (url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) return null;
  return url.origin;
}

const label = z.string().trim().min(1).max(80);

machineRoutes.post('/', async (c) => {
  requireKind(c, 'machine', 'Chỉ máy tính (phiên loại machine) mới đăng ký được máy.');
  const body = await readJson(c, z.object({ label, publicKey: z.string().max(100) }));
  if (!parseMachinePublicKey(body.publicKey)) throw badRequest('Khoá công khai của máy phải là 32 byte Ed25519 dạng base64.');
  const user = c.var.auth.user;
  const now = c.env.now();
  const db = c.env.db;

  // The same key registered again (feature switched off and on) is the same machine: keep its id.
  const existing = await db.prepare('SELECT * FROM machines WHERE user_id = ? AND public_key = ?').bind(user.id, body.publicKey.trim()).first<MachineRow>();
  if (existing) {
    await db.prepare('UPDATE machines SET label = ? WHERE id = ?').bind(body.label, existing.id).run();
    return c.json(machineJson({ ...existing, label: body.label }, now) satisfies ApiMachine);
  }
  const count = await db.prepare('SELECT COUNT(*) AS n FROM machines WHERE user_id = ?').bind(user.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_MACHINES_PER_USER) throw conflict(`Mỗi tài khoản có tối đa ${MAX_MACHINES_PER_USER} máy. Xoá bớt máy cũ trước.`);

  const row: MachineRow = {
    id: newId('mac', (n) => c.env.randomBytes(n)),
    user_id: user.id,
    label: body.label,
    public_key: body.publicKey.trim(),
    tunnel_url: null,
    tunnel_ts: null,
    last_seen_at: now,
    created_at: now,
  };
  await db.batch([
    db.prepare('INSERT INTO machines (id, user_id, label, public_key, tunnel_url, tunnel_ts, last_seen_at, created_at) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)')
      .bind(row.id, row.user_id, row.label, row.public_key, now, now),
    auditStmt(c.env, user.id, 'machine.register', row.id),
  ]);
  return c.json(machineJson(row, now) satisfies ApiMachine, 201);
});

machineRoutes.put('/:id/tunnel', async (c) => {
  requireKind(c, 'machine', 'Chỉ máy tính mới báo được địa chỉ đường hầm.');
  const body = await readJson(c, z.object({
    tunnelUrl: z.string().max(200).nullable(),
    ts: z.number().int().positive(),
    signature: z.string().max(200),
  }));
  const machine = await ownMachine(c);
  const now = c.env.now();
  const tunnelUrl = body.tunnelUrl === null ? null : normaliseTunnelUrl(body.tunnelUrl, c.env.config.devMode);
  if (body.tunnelUrl !== null && !tunnelUrl) throw badRequest('Địa chỉ đường hầm phải là https://tên-miền, không có đường dẫn hay tham số.');

  // The signature covers exactly what the machine sent (before normalising), its id and the time.
  const signed = await verifyTunnelSignature(machine.public_key, body.signature, tunnelSigningMessage(machine.id, body.tunnelUrl, body.ts));
  if (!signed) {
    c.env.log.warn('tunnel report with a bad signature', { machineId: machine.id });
    throw new ApiError(401, 'bad_signature', 'Chữ ký của máy không đúng.');
  }
  if (Math.abs(now - body.ts) > TUNNEL_TS_SKEW_MS) throw badRequest('Đồng hồ của máy lệch quá 5 phút so với cloud. Chỉnh giờ máy rồi thử lại.');
  if (machine.tunnel_ts !== null && body.ts <= machine.tunnel_ts) throw new ApiError(409, 'stale', 'Lần báo này cũ hơn lần báo trước.');

  // The condition on tunnel_ts makes two concurrent reports with the same ts count once.
  const res = await c.env.db.prepare(
    'UPDATE machines SET tunnel_url = ?, tunnel_ts = ?, last_seen_at = ? WHERE id = ? AND (tunnel_ts IS NULL OR tunnel_ts < ?)',
  ).bind(tunnelUrl, body.ts, now, machine.id, body.ts).run();
  if (!res.meta.changes) throw new ApiError(409, 'stale', 'Lần báo này cũ hơn lần báo trước.');
  return c.json(machineJson({ ...machine, tunnel_url: tunnelUrl, tunnel_ts: body.ts, last_seen_at: now }, now) satisfies ApiMachine);
});

machineRoutes.get('/', async (c) => {
  const now = c.env.now();
  const { results } = await c.env.db.prepare('SELECT * FROM machines WHERE user_id = ? ORDER BY created_at DESC')
    .bind(c.var.auth.user.id).all<MachineRow>();
  return c.json({ items: results.map((m) => machineJson(m, now)) } satisfies MachineListResponse);
});

machineRoutes.get('/:id', async (c) => c.json(machineJson(await ownMachine(c), c.env.now()) satisfies ApiMachine));

machineRoutes.delete('/:id', async (c) => {
  const machine = await ownMachine(c);
  const db = c.env.db;
  await db.batch([
    db.prepare('DELETE FROM machines WHERE id = ?').bind(machine.id),
    auditStmt(c.env, c.var.auth.user.id, 'machine.delete', machine.id),
  ]);
  return c.json({ ok: true } satisfies OkResponse);
});

machineRoutes.post('/:id/pair-ticket', async (c) => {
  requireKind(c, 'mobile', 'Chỉ app điện thoại (phiên loại mobile) mới xin được vé ghép máy.');
  const machine = await ownMachine(c);
  if (!pairingConfigured(c.env)) throw new ApiError(503, 'not_configured', 'Cloud chưa cấu hình khoá ký vé ghép máy.');
  if (!machine.tunnel_url) throw new ApiError(409, 'machine_offline', 'Máy này chưa bật kết nối điện thoại. Bật ở Cài đặt › Điện thoại trên máy tính.');
  const user = c.var.auth.user;
  const { count, resetAt } = await hit(c.env, `pair:${user.id}`, 3600);
  if (count > PAIR_TICKETS_PER_HOUR) {
    c.header('Retry-After', String(Math.max(1, Math.ceil((resetAt - c.env.now()) / 1000))));
    throw tooManyRequests('Bạn xin vé ghép máy quá nhiều lần, hãy thử lại sau.');
  }
  const { ticket, expiresAt } = await signPairTicket(c.env, user.id, machine.id);
  await auditStmt(c.env, user.id, 'machine.pair_ticket', machine.id).run();
  return c.json({ ticket, expiresAt: new Date(expiresAt).toISOString(), machine: machineJson(machine, c.env.now()) } satisfies PairTicketResponse);
});
