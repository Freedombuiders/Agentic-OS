// AIOS ghép đôi với GenBot như một thiết bị (Settings → Devices bên GenBot). GenBot chỉ cho tạo bot, sửa SOUL và cài đặt
// khi lệnh đến từ app desktop hoặc thiết bị đã ghép đôi; lệnh có token phiên ("omb_sess_…") được tính là thiết bị đã ghép.
// Chủ tạo mã ghép đôi trong app GenBot, AIOS đổi mã lấy token (POST /api/auth/pair), lưu mã hoá ở settings
// và gửi kèm "Authorization: Bearer" ở mọi lệnh gọi giao diện GenBot. Không bao giờ trả token ra ngoài.
import crypto from 'node:crypto';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { settingsOf } from '../pg/settings.js';
import { detectGenbotUi } from './ui.js';

const KEY = 'genbot.device_token';
const LABEL_KEY = 'genbot.device_label';
let token: string | null = null;
let loaded = false;

export interface GenbotDeviceStatus {
  paired: boolean;
  label: string | null;
  /** Đang chờ chủ bấm Allow trong app GenBot: mã để đối chiếu. */
  pending: { code: string; expiresAt: number } | null;
  error: string | null;
}
let pending: { id: string; code: string; verifier: string; expiresAt: number } | null = null;
let lastError: string | null = null;

export class GenbotPairError extends Error {
  constructor(message: string, readonly status: 400 | 502 | 503 = 400) { super(message); }
}

/** Nạp token đã lưu (gọi một lần lúc dựng routes). */
export function loadGenbotDevice(ctx: ServerContext, cipher: Cipher = createCipher()): void {
  loaded = true;
  const enc = settingsOf(ctx.db).get(KEY);
  if (!enc) { token = null; return; }
  try { token = cipher.decrypt(enc); } catch { token = null; }
}

/** Header gửi kèm lệnh gọi giao diện GenBot (rỗng khi chưa ghép đôi). */
export function genbotAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

export function genbotDeviceStatus(ctx: ServerContext): GenbotDeviceStatus {
  if (!loaded) loadGenbotDevice(ctx);
  if (pending && Date.now() > pending.expiresAt) { pending = null; lastError = 'Hết 10 phút mà chưa bấm Allow. Thử lại.'; }
  return { paired: !!token, label: token ? (settingsOf(ctx.db).get(LABEL_KEY) || 'AIOS') : null, pending: pending ? { code: pending.code, expiresAt: pending.expiresAt } : null, error: lastError };
}

/** Đổi mã ghép đôi (tạo ở GenBot › Settings › Devices) lấy token phiên. */
export async function pairGenbot(ctx: ServerContext, code: string, deps: { fetch?: typeof fetch; ui?: string | null; cipher?: Cipher } = {}): Promise<GenbotDeviceStatus> {
  const ui = (deps.ui !== undefined ? deps.ui : await detectGenbotUi())?.replace(/\/+$/, '');
  if (!ui) throw new GenbotPairError('Chưa thấy GenBot đang chạy. Mở app GenBot rồi thử lại.', 503);
  const label = 'AIOS (Founder OS)';
  let res: Response;
  try {
    res = await (deps.fetch ?? fetch)(`${ui}/api/auth/pair`, {
      method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim(), label }), signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new GenbotPairError('Không kết nối được GenBot.', 503);
  }
  const body = (await res.json().catch(() => null)) as { token?: unknown; error?: unknown } | null;
  if (res.status !== 200 || typeof body?.token !== 'string') {
    const why = typeof body?.error === 'string' ? body.error : `HTTP ${res.status}`;
    throw new GenbotPairError(`GenBot không nhận mã ghép đôi (${why}). Mã chỉ dùng một lần và có hạn: tạo mã mới ở GenBot › Settings › Devices.`);
  }
  await saveToken(ctx, body.token, label, deps.cipher);
  return genbotDeviceStatus(ctx);
}

async function saveToken(ctx: ServerContext, t: string, label: string, cipher?: Cipher): Promise<void> {
  token = t;
  loaded = true;
  const s = settingsOf(ctx.db);
  await s.set(KEY, (cipher ?? createCipher()).encrypt(t));
  await s.set(LABEL_KEY, label);
}

/** Xin GenBot cho AIOS đăng nhập như "openmausbot login": app GenBot hiện thẻ kèm mã, chủ đối chiếu rồi bấm Allow.
 *  AIOS tự hỏi lại tới khi được cho phép (tối đa 10 phút). */
export async function startGenbotLogin(ctx: ServerContext, deps: { fetch?: typeof fetch; ui?: string | null; cipher?: Cipher; sleep?: (ms: number) => Promise<void> } = {}): Promise<GenbotDeviceStatus> {
  const ui = (deps.ui !== undefined ? deps.ui : await detectGenbotUi())?.replace(/\/+$/, '');
  if (!ui) throw new GenbotPairError('Chưa thấy GenBot đang chạy. Mở app GenBot rồi thử lại.', 503);
  const f = deps.fetch ?? fetch;
  const label = 'AIOS (Founder OS)';
  const verifier = crypto.randomBytes(32).toString('base64url');
  const verifierHash = crypto.createHash('sha256').update(verifier).digest('base64url');
  let res: Response;
  try {
    res = await f(`${ui}/api/auth/cli-login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label, scope: 'admin', verifierHash }), signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new GenbotPairError('Không kết nối được GenBot.', 503);
  }
  const b = (await res.json().catch(() => null)) as { id?: unknown; code?: unknown; expiresAt?: unknown; intervalMs?: unknown; error?: unknown } | null;
  if (res.status !== 201 || typeof b?.id !== 'string') {
    throw new GenbotPairError(`GenBot không mở được bước đăng nhập (${typeof b?.error === 'string' ? b.error : `HTTP ${res.status}`}).`, 502);
  }
  const id = b.id;
  pending = { id, code: String(b.code ?? ''), verifier, expiresAt: Number(b.expiresAt) || Date.now() + 10 * 60_000 };
  lastError = null;
  const every = Math.min(5000, Math.max(500, Number(b.intervalMs) || 1000));
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const mine = pending;
  void (async () => {
    while (pending === mine && Date.now() < mine.expiresAt) {
      await sleep(every);
      if (pending !== mine) return;
      try {
        const p = await f(`${ui}/api/auth/cli-login/${encodeURIComponent(id)}`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ verifier }), signal: AbortSignal.timeout(10_000) });
        if (p.status === 202) continue;
        const body = (await p.json().catch(() => null)) as { token?: unknown; state?: unknown; error?: unknown } | null;
        if (p.status === 200 && typeof body?.token === 'string') { await saveToken(ctx, body.token, label, deps.cipher); pending = null; return; }
        lastError = body?.state === 'denied' ? 'Đăng nhập bị từ chối trong GenBot.' : `Đăng nhập không xong (${typeof body?.error === 'string' ? body.error : `HTTP ${p.status}`}).`;
        pending = null;
        return;
      } catch {
        /* GenBot tạm không trả lời: hỏi lại */
      }
    }
  })();
  return genbotDeviceStatus(ctx);
}

export async function unpairGenbot(ctx: ServerContext): Promise<GenbotDeviceStatus> {
  token = null;
  pending = null;
  lastError = null;
  loaded = true;
  const s = settingsOf(ctx.db);
  await s.set(KEY, null);
  await s.set(LABEL_KEY, null);
  return genbotDeviceStatus(ctx);
}

/** Chỉ cho test. */
export function _setGenbotTokenForTests(t: string | null): void { token = t; loaded = true; }
