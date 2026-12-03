// Đăng nhập bằng mã (passcode): cách thứ hai bên cạnh GenBot, cho người muốn gõ một mã ngắn (vd 123456).
// - Quản trị tạo mỗi người một mã (tên + vai trò). Chỉ lưu HMAC-SHA256 của mã, khoá suy từ AIOS_ENCRYPTION_KEY.
// - Mã ngắn dễ dò, nên giới hạn nhập sai: theo từng nơi gửi và theo toàn máy (xem PasscodeLimiter).
// - Tắt hẳn bằng AIOS_PASSCODE_LOGIN=0. Thiếu AIOS_ENCRYPTION_KEY thì không dùng được.
import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type { Role } from './types.js';

export const CODE_MIN = 6;
export const CODE_MAX = 64;
export const NAME_MAX = 80;

/** Cửa sổ đếm lần nhập sai. */
export const FAIL_WINDOW_MS = 15 * 60_000;
/** Một nơi gửi (IP) sai ngần này lần trong cửa sổ thì phải chờ. */
export const FAIL_PER_CLIENT = 5;
/** Cả máy sai ngần này lần trong cửa sổ (mọi IP cộng lại) thì tạm khoá đăng nhập bằng mã. Đăng nhập GenBot vẫn chạy. */
export const FAIL_GLOBAL = 20;

export interface PasscodeConfig {
  available: boolean;
  /** Lý do không dùng được (hiện cho quản trị); null khi dùng được. */
  reason: string | null;
  hash: (code: string) => string;
}

export function readPasscodeConfig(env: NodeJS.ProcessEnv): PasscodeConfig {
  const secret = env.AIOS_ENCRYPTION_KEY?.trim();
  const off = (env.AIOS_PASSCODE_LOGIN ?? '').trim() === '0';
  const key = secret ? crypto.createHash('sha256').update(`aios-passcode:${secret}`).digest() : null;
  const hash = (code: string): string => {
    if (!key) throw new Error('Thiếu AIOS_ENCRYPTION_KEY.');
    return crypto.createHmac('sha256', key).update(code).digest('hex');
  };
  if (off) return { available: false, reason: 'Đăng nhập bằng mã đang tắt (AIOS_PASSCODE_LOGIN=0 trong .env).', hash };
  if (!key) return { available: false, reason: 'Chưa có AIOS_ENCRYPTION_KEY trong .env nên chưa dùng được đăng nhập bằng mã.', hash };
  return { available: true, reason: null, hash };
}

/** Chuẩn hoá mã người dùng gõ: bỏ khoảng trắng hai đầu. */
export const normalizeCode = (raw: unknown): string => (typeof raw === 'string' ? raw.trim() : '');

export function checkCode(code: string): string | null {
  if (code.length < CODE_MIN) return `Mã phải có ít nhất ${CODE_MIN} ký tự.`;
  if (code.length > CODE_MAX) return `Mã dài tối đa ${CODE_MAX} ký tự.`;
  return null;
}

// ---- Lưu trữ ----

export interface PasscodeRow {
  id: number;
  name: string;
  role: Role;
  code_hash: string;
  enabled: number;
  created_at: number;
  updated_at: number;
  last_used_at: number | null;
}

export interface PasscodeView {
  id: number;
  name: string;
  role: Role;
  enabled: boolean;
  createdAt: number;
  lastUsedAt: number | null;
  sessions: number;
}

export function toView(db: Database.Database, r: PasscodeRow, now: number): PasscodeView {
  const n = db.prepare("SELECT COUNT(*) AS n FROM auth_sessions WHERE method = 'passcode' AND passcode_id = ? AND expires_at > ?").get(r.id, now) as { n: number };
  return { id: r.id, name: r.name, role: r.role, enabled: r.enabled === 1, createdAt: r.created_at, lastUsedAt: r.last_used_at, sessions: n.n };
}

export const listPasscodes = (db: Database.Database): PasscodeRow[] => db.prepare('SELECT * FROM auth_passcodes ORDER BY created_at DESC, id DESC').all() as PasscodeRow[];

export const getPasscode = (db: Database.Database, id: number): PasscodeRow | null =>
  (db.prepare('SELECT * FROM auth_passcodes WHERE id = ?').get(id) as PasscodeRow | undefined) ?? null;

export const findEnabledByHash = (db: Database.Database, codeHash: string): PasscodeRow | null =>
  (db.prepare('SELECT * FROM auth_passcodes WHERE code_hash = ? AND enabled = 1').get(codeHash) as PasscodeRow | undefined) ?? null;

export const countEnabled = (db: Database.Database): number => (db.prepare('SELECT COUNT(*) AS n FROM auth_passcodes WHERE enabled = 1').get() as { n: number }).n;

export function codeTaken(db: Database.Database, codeHash: string, exceptId?: number): boolean {
  const r = db.prepare('SELECT id FROM auth_passcodes WHERE code_hash = ?').get(codeHash) as { id: number } | undefined;
  return !!r && r.id !== exceptId;
}

export function insertPasscode(db: Database.Database, p: { name: string; role: Role; codeHash: string }, now: number): PasscodeRow {
  const id = db
    .prepare('INSERT INTO auth_passcodes (name, role, code_hash, enabled, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)')
    .run(p.name, p.role, p.codeHash, now, now).lastInsertRowid;
  return getPasscode(db, Number(id))!;
}

/** Sửa mã; đồng bộ phiên đang mở: tắt hoặc đổi mã → đăng xuất người đó; đổi tên/vai trò → phiên cập nhật ngay. */
export function updatePasscode(
  db: Database.Database,
  id: number,
  patch: { name?: string; role?: Role; enabled?: boolean; codeHash?: string },
  now: number,
): PasscodeRow | null {
  const cur = getPasscode(db, id);
  if (!cur) return null;
  const next = {
    name: patch.name ?? cur.name,
    role: patch.role ?? cur.role,
    enabled: patch.enabled === undefined ? cur.enabled : patch.enabled ? 1 : 0,
    code_hash: patch.codeHash ?? cur.code_hash,
  };
  db.transaction(() => {
    db.prepare('UPDATE auth_passcodes SET name = ?, role = ?, enabled = ?, code_hash = ?, updated_at = ? WHERE id = ?').run(next.name, next.role, next.enabled, next.code_hash, now, id);
    if (next.enabled === 0 || next.code_hash !== cur.code_hash) endPasscodeSessions(db, id);
    else db.prepare("UPDATE auth_sessions SET name = ?, role = ?, checked_at = ? WHERE method = 'passcode' AND passcode_id = ?").run(next.name, next.role, now, id);
  })();
  return getPasscode(db, id);
}

export function deletePasscode(db: Database.Database, id: number): boolean {
  return db.transaction(() => {
    endPasscodeSessions(db, id);
    return db.prepare('DELETE FROM auth_passcodes WHERE id = ?').run(id).changes > 0;
  })();
}

export function endPasscodeSessions(db: Database.Database, id: number): void {
  db.prepare("DELETE FROM auth_sessions WHERE method = 'passcode' AND passcode_id = ?").run(id);
}

export function touchPasscode(db: Database.Database, id: number, now: number): void {
  db.prepare('UPDATE auth_passcodes SET last_used_at = ? WHERE id = ?').run(now, id);
}

// ---- Giới hạn nhập sai (trong bộ nhớ; khởi động lại server thì đếm lại) ----

export class PasscodeLimiter {
  private perClient = new Map<string, number[]>();
  private global: number[] = [];

  private prune(list: number[], now: number): number[] {
    return list.filter((t) => now - t < FAIL_WINDOW_MS);
  }

  /** Số ms còn phải chờ trước khi được thử tiếp (0 = thử được). */
  wait(client: string, now: number): number {
    this.global = this.prune(this.global, now);
    const mine = this.prune(this.perClient.get(client) ?? [], now);
    if (mine.length) this.perClient.set(client, mine);
    else this.perClient.delete(client);
    let w = 0;
    if (mine.length >= FAIL_PER_CLIENT) w = Math.max(w, mine[mine.length - FAIL_PER_CLIENT]! + FAIL_WINDOW_MS - now);
    if (this.global.length >= FAIL_GLOBAL) w = Math.max(w, this.global[this.global.length - FAIL_GLOBAL]! + FAIL_WINDOW_MS - now);
    return w;
  }

  fail(client: string, now: number): void {
    const mine = this.perClient.get(client) ?? [];
    mine.push(now);
    this.perClient.set(client, mine);
    this.global.push(now);
    // Không để Map phình to khi bị dò từ rất nhiều IP.
    if (this.perClient.size > 5000) {
      for (const [k, v] of this.perClient) if (!this.prune(v, now).length) this.perClient.delete(k);
    }
  }

  /** Đúng mã: xoá lần sai của nơi gửi này (lần sai chung của cả máy vẫn giữ tới hết cửa sổ). */
  success(client: string): void {
    this.perClient.delete(client);
  }
}
