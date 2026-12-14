// Phiên AIOS (bảng auth_sessions) và trạng thái chờ callback (auth_pending) trên Postgres lõi. Chỉ lưu sha256 của token cookie.
import crypto from 'node:crypto';
import type { CorePg } from '../pg/core.js';
import type { Role } from './types.js';

export const SESSION_TTL_MS = 30 * 24 * 3_600_000;
export const PENDING_TTL_MS = 10 * 60_000;
/** Chỉ ghi lại last_seen/expires khi đã quá ngần này, tránh ghi DB ở mỗi request. */
const TOUCH_EVERY_MS = 60_000;

export const sha256 = (s: string): string => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32): string => crypto.randomBytes(bytes).toString('base64url');

export interface SessionRow {
  id: number;
  token_hash: string;
  kind: 'owner' | 'person';
  email: string | null;
  name: string | null;
  role: Role;
  sso_handle: string;
  created_at: number;
  last_seen_at: number;
  expires_at: number;
  checked_at: number;
  ip: string | null;
  user_agent: string | null;
  /** sso = đăng nhập bằng GenBot; passcode = bằng mã (sso_handle = ''). */
  method: 'sso' | 'passcode';
  passcode_id: number | null;
}

export interface NewSession {
  kind: 'owner' | 'person';
  email: string | null;
  name: string | null;
  role: Role;
  handle: string;
  ip: string | null;
  userAgent: string | null;
  /** Mặc định sso. */
  method?: 'sso' | 'passcode';
  passcodeId?: number | null;
}

export async function createSession(pg: CorePg, s: NewSession, now: number): Promise<string> {
  const token = randomToken();
  await pg
    .insertInto('auth_sessions')
    .values({
      token_hash: sha256(token),
      kind: s.kind,
      email: s.email,
      name: s.name,
      role: s.role,
      sso_handle: s.handle,
      created_at: now,
      last_seen_at: now,
      expires_at: now + SESSION_TTL_MS,
      checked_at: now,
      ip: s.ip,
      user_agent: s.userAgent?.slice(0, 300) ?? null,
      method: s.method ?? 'sso',
      passcode_id: s.passcodeId ?? null,
    })
    .execute();
  // Dọn phiên đã hết hạn.
  await pg.deleteFrom('auth_sessions').where('expires_at', '<', now).execute();
  return token;
}

/** Tìm phiên theo token cookie; hết hạn thì xoá và trả null. Gia hạn trượt 30 ngày khi còn dùng. */
export async function findSession(pg: CorePg, token: string, now: number): Promise<SessionRow | null> {
  if (!token || token.length > 200) return null;
  const row = (await pg.selectFrom('auth_sessions').selectAll().where('token_hash', '=', sha256(token)).executeTakeFirst()) as SessionRow | undefined;
  if (!row) return null;
  if (row.expires_at <= now) {
    await deleteSessionById(pg, row.id);
    return null;
  }
  if (now - row.last_seen_at > TOUCH_EVERY_MS) {
    await pg.updateTable('auth_sessions').set({ last_seen_at: now, expires_at: now + SESSION_TTL_MS }).where('id', '=', row.id).execute();
    row.last_seen_at = now;
    row.expires_at = now + SESSION_TTL_MS;
  }
  return row;
}

export async function updateIdentity(
  pg: CorePg,
  id: number,
  who: { kind: 'owner' | 'person'; email: string | null; name: string | null; role: Role },
  now: number,
): Promise<void> {
  await pg.updateTable('auth_sessions').set({ kind: who.kind, email: who.email, name: who.name, role: who.role, checked_at: now }).where('id', '=', id).execute();
}

export async function deleteSessionById(pg: CorePg, id: number): Promise<void> {
  await pg.deleteFrom('auth_sessions').where('id', '=', id).execute();
}

export interface PendingRow {
  state: string;
  verifier: string;
  next: string;
  redirect_uri: string;
  genbot_base: string;
  created_at: number;
}

export async function createPending(pg: CorePg, p: Omit<PendingRow, 'created_at'>, now: number): Promise<void> {
  await pg.deleteFrom('auth_pending').where('created_at', '<', now - PENDING_TTL_MS).execute();
  await pg.insertInto('auth_pending').values({ ...p, created_at: now }).execute();
}

/** Đọc rồi xoá ngay (dùng một lần, nguyên tử: DELETE … RETURNING). Hết hạn thì coi như không có. */
export async function takePending(pg: CorePg, state: string, now: number): Promise<PendingRow | null> {
  const row = await pg.deleteFrom('auth_pending').where('state', '=', state).returningAll().executeTakeFirst();
  if (!row) return null;
  return now - row.created_at > PENDING_TTL_MS ? null : row;
}
