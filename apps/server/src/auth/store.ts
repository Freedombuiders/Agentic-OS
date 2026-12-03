// Phiên AIOS (bảng auth_sessions) và trạng thái chờ callback (auth_pending). Chỉ lưu sha256 của token cookie.
import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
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

export function createSession(db: Database.Database, s: NewSession, now: number): string {
  const token = randomToken();
  db.prepare(
    `INSERT INTO auth_sessions (token_hash, kind, email, name, role, sso_handle, created_at, last_seen_at, expires_at, checked_at, ip, user_agent, method, passcode_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    sha256(token), s.kind, s.email, s.name, s.role, s.handle, now, now, now + SESSION_TTL_MS, now, s.ip, s.userAgent?.slice(0, 300) ?? null,
    s.method ?? 'sso', s.passcodeId ?? null,
  );
  // Dọn phiên đã hết hạn.
  db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').run(now);
  return token;
}

/** Tìm phiên theo token cookie; hết hạn thì xoá và trả null. Gia hạn trượt 30 ngày khi còn dùng. */
export function findSession(db: Database.Database, token: string, now: number): SessionRow | null {
  if (!token || token.length > 200) return null;
  const row = db.prepare('SELECT * FROM auth_sessions WHERE token_hash = ?').get(sha256(token)) as SessionRow | undefined;
  if (!row) return null;
  if (row.expires_at <= now) {
    deleteSessionById(db, row.id);
    return null;
  }
  if (now - row.last_seen_at > TOUCH_EVERY_MS) {
    db.prepare('UPDATE auth_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?').run(now, now + SESSION_TTL_MS, row.id);
    row.last_seen_at = now;
    row.expires_at = now + SESSION_TTL_MS;
  }
  return row;
}

export function updateIdentity(db: Database.Database, id: number, who: { kind: 'owner' | 'person'; email: string | null; name: string | null; role: Role }, now: number): void {
  db.prepare('UPDATE auth_sessions SET kind = ?, email = ?, name = ?, role = ?, checked_at = ? WHERE id = ?').run(who.kind, who.email, who.name, who.role, now, id);
}

export function deleteSessionById(db: Database.Database, id: number): void {
  db.prepare('DELETE FROM auth_sessions WHERE id = ?').run(id);
}

export interface PendingRow {
  state: string;
  verifier: string;
  next: string;
  redirect_uri: string;
  genbot_base: string;
  created_at: number;
}

export function createPending(db: Database.Database, p: Omit<PendingRow, 'created_at'>, now: number): void {
  db.prepare('DELETE FROM auth_pending WHERE created_at < ?').run(now - PENDING_TTL_MS);
  db.prepare('INSERT INTO auth_pending (state, verifier, next, redirect_uri, genbot_base, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    p.state, p.verifier, p.next, p.redirect_uri, p.genbot_base, now,
  );
}

/** Đọc rồi xoá ngay (dùng một lần). Hết hạn thì coi như không có. */
export function takePending(db: Database.Database, state: string, now: number): PendingRow | null {
  const row = db.prepare('SELECT * FROM auth_pending WHERE state = ?').get(state) as PendingRow | undefined;
  if (!row) return null;
  db.prepare('DELETE FROM auth_pending WHERE state = ?').run(state);
  return now - row.created_at > PENDING_TTL_MS ? null : row;
}
