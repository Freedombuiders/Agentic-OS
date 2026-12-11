// Ai đang gọi /api/spa — nối phiên đăng nhập AIOS với một hàng spa_staff và nạp sẵn bộ quyền.
//
// HỢP ĐỒNG với các lát cắt khác (đừng đổi tên trường, mọi nơi đang đọc theo đây):
//   c.get('actor').staffId  → id nhân viên, dùng cho audit() và mọi cột staff_id / created_by
//   c.get('actor').id       → bản sao của staffId, giữ cho mã cũ đọc `actor.id`
//   c.get('actor').perms    → Set<string> khoá quyền, requirePerm() gọi .has(key)
//
// Tách hai phần (docs/lenxy-smp/11-backend-postgres-s3.md mục 2):
//   - XÁC THỰC: phiên AIOS / passcode (bảng auth_* ở SQLite ctx.db), principal Google, AIOS_SPA_ACTOR_STAFF.
//     Luôn đọc SQLite, kể cả khi spa chạy Postgres.
//   - TRA NHÂN VIÊN + QUYỀN spa: qua `stores.team` (SQLite cũ hoặc Postgres).
//
// FAIL-CLOSED: không dựng được actor thì KHÔNG set gì cả, để perm.ts trả 401.
// Không có đường tắt nào theo header: ai gửi được header thì ai cũng giả danh được.
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type Database from 'better-sqlite3';
import type { ServerContext } from '../../../context.js';
import { findSession } from '../../../auth/store.js';
import { corePgOf } from '../../../pg/core.js';
import type { SpaStores } from '../stores.js';
import type { SpaTeamStore } from './store.js';

// Bản SQLite đồng bộ của các hàm tra nhân viên, giữ export ở đây cho mã cũ (migration/load, …).
export { actorForStaff, ensureOwnerStaff, OWNER_USER_ID, permsOfStaff } from './repo.js';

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

/**
 * Tìm nhân viên ứng với phiên đăng nhập AIOS, theo thứ tự:
 *   0. Phiên Google (Better Auth, auth/better-auth.ts) → principal.spaStaffId, đã tra qua spa_staff_login.
 *      Có phiên Google thì CHỈ dùng nhánh này, không rơi xuống nhánh khác.
 *   1. Phiên đăng nhập bằng mã → spa_staff.user_id = 'passcode:<id>' (cách cấp mật khẩu ở repo.ts).
 *   2. Chủ máy AIOS → hồ sơ "Chủ máy" (tạo một lần).
 *   3. Email của phiên (GB-SSO) → spa_staff.email.
 *   4. AIOS_SPA_ACTOR_STAFF trong .env → mã hoặc id nhân viên; chỉ dùng khi chạy một mình trên máy.
 * Không khớp được thì trả null và người gọi sẽ nhận 401.
 *
 * @param db   SQLite của AIOS (ctx.db) — chỉ để đọc phiên đăng nhập.
 * @param team Store đội ngũ — mọi truy vấn bảng spa_*.
 */
export async function resolveSpaActor(
  db: Database.Database,
  team: SpaTeamStore,
  c: Context,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SpaActor | null> {
  const p = c.get('principal') as { kind?: string; email?: string | null; via?: string; spaStaffId?: string } | undefined;
  if (p?.via === 'google') return p.spaStaffId ? team.actorForStaff(p.spaStaffId) : null;
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const passcodeId = (await findSession(await corePgOf(db), token, Date.now()))?.passcode_id ?? null;
    if (passcodeId !== null) {
      const id = await team.staffIdByUserId(`passcode:${passcodeId}`);
      if (id) return team.actorForStaff(id);
    }
  }
  // Chủ máy AIOS (đã qua lớp auth của AIOS) luôn là Admin của spa. Không có nhánh này thì một
  // cài đặt mới không có spa_staff nào, chủ máy bị 401 ở mọi màn, kể cả màn tạo nhân viên.
  if (p?.kind === 'owner') return team.actorForStaff(await team.ensureOwnerStaff());
  if (p?.email) {
    const id = await team.staffIdByEmail(p.email);
    if (id) return team.actorForStaff(id);
  }
  const fallback = env.AIOS_SPA_ACTOR_STAFF?.trim();
  if (fallback) {
    const id = await team.staffIdByRef(fallback);
    if (id) return team.actorForStaff(id);
  }
  return null;
}

/**
 * Middleware gắn actor cho mọi route /api/spa. Mount TRƯỚC các lát cắt:
 *   app.use('*', spaActorMiddleware(ctx, stores))  trong modules/spa/routes.ts
 * Không dựng được actor thì không set gì — requirePerm() chịu trách nhiệm trả 401.
 */
export function spaActorMiddleware(ctx: ServerContext, stores: SpaStores): MiddlewareHandler {
  return async (c, next) => {
    const actor = await resolveSpaActor(ctx.db, stores.team, c);
    if (actor) {
      actor.ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? c.req.header('x-real-ip') ?? undefined;
      c.set('actor', actor);
    }
    await next();
  };
}
