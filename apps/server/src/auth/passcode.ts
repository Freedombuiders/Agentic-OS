// Đăng nhập bằng mã (passcode): cách thứ hai bên cạnh GenBot, cho người muốn gõ một mã ngắn (vd 123456).
// - Quản trị tạo mỗi người một mã (tên + vai trò). Chỉ lưu HMAC-SHA256 của mã, khoá suy từ AIOS_ENCRYPTION_KEY.
// - Mã ngắn dễ dò, nên giới hạn nhập sai: theo từng nơi gửi và theo toàn máy (xem PasscodeLimiter).
// - Tắt hẳn bằng AIOS_PASSCODE_LOGIN=0. Thiếu AIOS_ENCRYPTION_KEY thì không dùng được.
import crypto from 'node:crypto';
import type { CorePg } from '../pg/core.js';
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

/** Hàng auth_passcodes như bản SQLite cũ: enabled là 0/1. */
type PgPasscode = Omit<PasscodeRow, 'enabled' | 'role'> & { enabled: boolean; role: string };
const toRow = (r: PgPasscode): PasscodeRow => ({ ...r, role: r.role as Role, enabled: r.enabled ? 1 : 0 });

export async function toView(pg: CorePg, r: PasscodeRow, now: number): Promise<PasscodeView> {
  const n = await pg
    .selectFrom('auth_sessions')
    .select((eb) => eb.fn.countAll<number>().as('n'))
    .where('method', '=', 'passcode')
    .where('passcode_id', '=', r.id)
    .where('expires_at', '>', now)
    .executeTakeFirstOrThrow();
  return { id: r.id, name: r.name, role: r.role, enabled: r.enabled === 1, createdAt: r.created_at, lastUsedAt: r.last_used_at, sessions: Number(n.n) };
}

export const listPasscodes = async (pg: CorePg): Promise<PasscodeRow[]> =>
  (await pg.selectFrom('auth_passcodes').selectAll().orderBy('created_at', 'desc').orderBy('id', 'desc').execute()).map(toRow);

export const getPasscode = async (pg: CorePg, id: number): Promise<PasscodeRow | null> => {
  const r = await pg.selectFrom('auth_passcodes').selectAll().where('id', '=', id).executeTakeFirst();
  return r ? toRow(r) : null;
};

export const findEnabledByHash = async (pg: CorePg, codeHash: string): Promise<PasscodeRow | null> => {
  const r = await pg.selectFrom('auth_passcodes').selectAll().where('code_hash', '=', codeHash).where('enabled', '=', true).executeTakeFirst();
  return r ? toRow(r) : null;
};

export const countEnabled = async (pg: CorePg): Promise<number> =>
  Number((await pg.selectFrom('auth_passcodes').select((eb) => eb.fn.countAll<number>().as('n')).where('enabled', '=', true).executeTakeFirstOrThrow()).n);

export async function codeTaken(pg: CorePg, codeHash: string, exceptId?: number): Promise<boolean> {
  const r = await pg.selectFrom('auth_passcodes').select('id').where('code_hash', '=', codeHash).executeTakeFirst();
  return !!r && r.id !== exceptId;
}

export async function insertPasscode(pg: CorePg, p: { name: string; role: Role; codeHash: string }, now: number): Promise<PasscodeRow> {
  const r = await pg
    .insertInto('auth_passcodes')
    .values({ name: p.name, role: p.role, code_hash: p.codeHash, enabled: true, created_at: now, updated_at: now })
    .returningAll()
    .executeTakeFirstOrThrow();
  return toRow(r);
}

/** Sửa mã; đồng bộ phiên đang mở: tắt hoặc đổi mã → đăng xuất người đó; đổi tên/vai trò → phiên cập nhật ngay. */
export async function updatePasscode(
  pg: CorePg,
  id: number,
  patch: { name?: string; role?: Role; enabled?: boolean; codeHash?: string },
  now: number,
): Promise<PasscodeRow | null> {
  return pg.transaction().execute(async (trx) => {
    const cur = await trx.selectFrom('auth_passcodes').selectAll().where('id', '=', id).forUpdate().executeTakeFirst();
    if (!cur) return null;
    const next = {
      name: patch.name ?? cur.name,
      role: patch.role ?? cur.role,
      enabled: patch.enabled === undefined ? cur.enabled : patch.enabled,
      code_hash: patch.codeHash ?? cur.code_hash,
    };
    const row = await trx.updateTable('auth_passcodes').set({ ...next, updated_at: now }).where('id', '=', id).returningAll().executeTakeFirstOrThrow();
    if (!next.enabled || next.code_hash !== cur.code_hash) await endPasscodeSessions(trx, id);
    else {
      await trx
        .updateTable('auth_sessions')
        .set({ name: next.name, role: next.role, checked_at: now })
        .where('method', '=', 'passcode')
        .where('passcode_id', '=', id)
        .execute();
    }
    return toRow(row);
  });
}

export async function deletePasscode(pg: CorePg, id: number): Promise<boolean> {
  return pg.transaction().execute(async (trx) => {
    await endPasscodeSessions(trx, id);
    const r = await trx.deleteFrom('auth_passcodes').where('id', '=', id).executeTakeFirst();
    return Number(r.numDeletedRows) > 0;
  });
}

export async function endPasscodeSessions(pg: CorePg, id: number): Promise<void> {
  await pg.deleteFrom('auth_sessions').where('method', '=', 'passcode').where('passcode_id', '=', id).execute();
}

export async function touchPasscode(pg: CorePg, id: number, now: number): Promise<void> {
  await pg.updateTable('auth_passcodes').set({ last_used_at: now }).where('id', '=', id).execute();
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
