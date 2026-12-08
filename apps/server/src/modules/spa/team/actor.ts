// Ai đang gọi /api/spa — nối phiên đăng nhập AIOS với một hàng spa_staff và nạp sẵn bộ quyền.
//
// HỢP ĐỒNG với các lát cắt khác (đừng đổi tên trường, mọi nơi đang đọc theo đây):
//   c.get('actor').staffId  → id nhân viên, dùng cho audit() và mọi cột staff_id / created_by
//   c.get('actor').id       → bản sao của staffId, giữ cho mã cũ đọc `actor.id`
//   c.get('actor').perms    → Set<string> khoá quyền, requirePerm() gọi .has(key)
//
// FAIL-CLOSED: không dựng được actor thì KHÔNG set gì cả, để perm.ts trả 401.
// Không có đường tắt nào theo header: ai gửi được header thì ai cũng giả danh được.
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type Database from 'better-sqlite3';
import type { ServerContext } from '../../../context.js';
import { findSession } from '../../../auth/store.js';

/** Tên cookie phiên của AIOS (auth/index.ts). Chép lại để không kéo vòng phụ thuộc vào createAuth. */
const SESSION_COOKIE = 'aios_session';

export interface SpaActor {
  /** id nhân viên (spa_staff.id). */
  id: string;
  /** Cùng giá trị với id — tên mà các lát cắt khác đọc. */
  staffId: string;
  code: string;
  fullName: string;
  branchId: string | null;
  roleIds: string[];
  /** Khoá quyền đã gộp từ mọi nhóm quyền của người này. */
  perms: Set<string>;
  /** Thuộc ít nhất một nhóm kind = 'quan_tri'. */
  isAdmin: boolean;
  /** Địa chỉ gửi yêu cầu, để repo ghi thẳng vào spa_audit_log.ip. */
  ip?: string;
}

/** Nạp quyền của một nhân viên: hợp của mọi nhóm quyền đang gán. */
export function permsOfStaff(db: Database.Database, staffId: string): Set<string> {
  const rows = db
    .prepare(
      `SELECT DISTINCT rp.perm_key AS k
         FROM spa_staff_role sr
         JOIN spa_role r ON r.id = sr.role_id AND r.status = 'active'
         JOIN spa_role_permission rp ON rp.role_id = sr.role_id
        WHERE sr.staff_id = ?`,
    )
    .all(staffId) as { k: string }[];
  return new Set(rows.map((r) => r.k));
}

/** Dựng actor từ một hàng spa_staff. Nhân viên bị khoá hoặc không được đăng nhập → null. */
export function actorForStaff(db: Database.Database, staffId: string): SpaActor | null {
  const s = db
    .prepare('SELECT id, code, full_name, branch_id, status, can_login FROM spa_staff WHERE id = ?')
    .get(staffId) as
    | { id: string; code: string; full_name: string; branch_id: string | null; status: string; can_login: number }
    | undefined;
  if (!s || s.status !== 'active' || s.can_login !== 1) return null;
  const roleIds = (db.prepare('SELECT role_id FROM spa_staff_role WHERE staff_id = ?').all(s.id) as { role_id: string }[]).map((r) => r.role_id);
  const isAdmin =
    roleIds.length > 0 &&
    ((db
      .prepare(`SELECT COUNT(*) AS n FROM spa_role WHERE kind = 'quan_tri' AND id IN (${roleIds.map(() => '?').join(',')})`)
      .get(...roleIds) as { n: number }).n > 0);
  return {
    id: s.id,
    staffId: s.id,
    code: s.code,
    fullName: s.full_name,
    branchId: s.branch_id,
    roleIds,
    perms: permsOfStaff(db, s.id),
    isAdmin,
  };
}

/**
 * Tìm nhân viên ứng với phiên đăng nhập AIOS, theo thứ tự:
 *   1. Phiên đăng nhập bằng mã → spa_staff.user_id = 'passcode:<id>' (cách cấp mật khẩu ở repo.ts).
 *   2. Email của phiên (GB-SSO) → spa_staff.email.
 *   3. AIOS_SPA_ACTOR_STAFF trong .env → mã hoặc id nhân viên; chỉ dùng khi chạy một mình trên máy.
 * Không khớp được thì trả null và người gọi sẽ nhận 401.
 */
export function resolveSpaActor(db: Database.Database, c: Context, env: NodeJS.ProcessEnv = process.env): SpaActor | null {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const passcodeId = findSession(db, token, Date.now())?.passcode_id ?? null;
    if (passcodeId !== null) {
      const s = db.prepare('SELECT id FROM spa_staff WHERE user_id = ?').get(`passcode:${passcodeId}`) as { id: string } | undefined;
      if (s) return actorForStaff(db, s.id);
    }
  }
  const p = c.get('principal') as { email?: string | null } | undefined;
  if (p?.email) {
    const s = db.prepare('SELECT id FROM spa_staff WHERE lower(email) = lower(?)').get(p.email) as { id: string } | undefined;
    if (s) return actorForStaff(db, s.id);
  }
  const fallback = env.AIOS_SPA_ACTOR_STAFF?.trim();
  if (fallback) {
    const s = db.prepare('SELECT id FROM spa_staff WHERE id = ? OR code = ?').get(fallback, fallback) as { id: string } | undefined;
    if (s) return actorForStaff(db, s.id);
  }
  return null;
}

/**
 * Middleware gắn actor cho mọi route /api/spa. Mount TRƯỚC các lát cắt:
 *   app.use('*', spaActorMiddleware(ctx))  trong modules/spa/routes.ts
 * Không dựng được actor thì không set gì — requirePerm() chịu trách nhiệm trả 401.
 */
export function spaActorMiddleware(ctx: ServerContext): MiddlewareHandler {
  return async (c, next) => {
    const actor = resolveSpaActor(ctx.db, c);
    if (actor) {
      actor.ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? c.req.header('x-real-ip') ?? undefined;
      c.set('actor', actor);
    }
    await next();
  };
}
