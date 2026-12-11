// Lenxy SMP — tạo/sửa nhân viên KÈM tài khoản đăng nhập bằng mã của AIOS (auth_passcodes, Postgres lõi).
// Bảng spa_* và auth_passcodes cùng CSDL nhưng khác store/transaction, nên vẫn giữ thứ tự + bù trừ dưới đây.
//
// Ranh giới (docs/lenxy-smp/11-backend-postgres-s3.md mục 2): passcode AIOS luôn ở SQLite (ctx.db); hồ sơ nhân viên
// ở store spa. Khi spa chạy SQLite cũ, cả hai cùng một CSDL → giữ nguyên MỘT transaction như trước (repo.ts).
// Khi spa chạy Postgres thì KHÔNG thể chung transaction, nên làm theo thứ tự cố định, mỗi bước có cách khôi phục:
//
// Tạo nhân viên (createStaffWithLogin):
//   1. Kiểm mật khẩu ở SQLite (độ dài, đăng nhập mã đang bật, chưa ai dùng) — KHÔNG ghi gì.
//   2. Transaction Postgres: hồ sơ + chức vụ + ghi chú + audit "create", user_id = NULL. Commit.
//      Hỏng ở đây → chưa có gì để dọn.
//   3. SQLite: tạo passcode → `passcode:<id>`.
//      Hỏng (vd. mật khẩu vừa bị người khác lấy) → bù trừ: xoá hồ sơ vừa tạo ở Postgres (discardNewStaff,
//      audit "create_undo") rồi ném lại lỗi gốc. Người dùng thấy đúng lỗi như bản SQLite, không còn hồ sơ treo.
//   4. Postgres: gắn user_id (audit "login_set").
//      Hỏng → xoá passcode vừa tạo ở SQLite + xoá hồ sơ ở Postgres, ném lại lỗi.
//   Bù trừ mà cũng hỏng (Postgres mất kết nối giữa chừng) → ghi log "[spa/team] cần dọn tay" kèm id; hồ sơ còn lại
//   không có user_id nên KHÔNG đăng nhập được bằng mã — an toàn, chỉ thừa một hồ sơ để xoá/sửa tay.
//
// Sửa nhân viên (updateStaffWithLogin):
//   1. Kiểm mật khẩu mới (nếu có) ở SQLite — không ghi.
//   2. Nếu bản vá KHOÁ đăng nhập (status = blocked / can_login = false): tắt passcode ở SQLite TRƯỚC (thà khoá sớm
//      còn hơn để lọt quyền). Transaction Postgres hỏng thì bật lại như cũ.
//   3. Transaction Postgres: phần hồ sơ (repo pg). Commit.
//   4. SQLite: đổi mật khẩu hoặc đồng bộ tên/vai trò/bật-tắt; mật khẩu mới chưa có passcode thì gắn user_id ở Postgres.
//      Hỏng → hồ sơ ĐÃ lưu, trả lỗi 409 "login_sync_failed" (hoặc lỗi mật khẩu gốc) để người dùng bấm lưu lại:
//      lưu lại là an toàn (idempotent), bước 4 chạy lại từ đầu.
//
// Gọi các hàm này NGOÀI mọi inSpaTx: "sau commit" chỉ đúng khi store tự mở transaction của nó.
import type { SpaStaffDetail, SpaStaffInputParsed } from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { deletePasscode } from '../../../auth/passcode.js';
import { corePgOf, type CorePg } from '../../../pg/core.js';
import type { SpaStores } from '../stores.js';
import { passcodeIdOf, SpaTeamError } from './repo.js';
import { checkStaffPassword, syncLogin, writeStaffPassword } from './password.js';

/** Thao tác trên passcode AIOS (Postgres lõi). Tách ra để test giả lập bước thứ hai hỏng. */
export interface StaffPasscodePort {
  /** Kiểm mật khẩu, trả mã băm. Ném SpaTeamError (bad_password / password_unavailable / password_taken). */
  check(currentUserId: string | null, password: string): Promise<string>;
  /** Ghi mã đã băm: sửa passcode hiện có hoặc tạo mới. */
  write(staff: { full_name: string; user_id: string | null }, hash: string, role: 'admin' | 'member'): Promise<{ userId: string; created: boolean }>;
  /** Đồng bộ tên/vai trò/bật-tắt của passcode (không có passcode thì bỏ qua). */
  sync(userId: string | null, patch: { name?: string; role?: 'admin' | 'member'; enabled?: boolean }): Promise<void>;
  /** Bù trừ: xoá passcode (và phiên của nó). */
  remove(userId: string): Promise<void>;
}

export function pgPasscodePort(pg: CorePg): StaffPasscodePort {
  return {
    check: (cur, pw) => checkStaffPassword(pg, cur, pw),
    write: (staff, hash, role) => writeStaffPassword(pg, staff, hash, role),
    sync: (userId, patch) => syncLogin(pg, userId, patch),
    remove: async (userId) => {
      const id = passcodeIdOf(userId);
      if (id !== null) await deletePasscode(pg, id);
    },
  };
}

const portOf = async (ctx: ServerContext): Promise<StaffPasscodePort> => pgPasscodePort(await corePgOf(ctx.db));

/** Spa trên SQLite đã bỏ: tạo/sửa nhân viên chỉ chạy với store Postgres. */
function requirePg(stores: SpaStores): void {
  if (stores.backend === 'legacy') throw new Error('Dữ liệu spa trên SQLite không còn được hỗ trợ. Đặt SPA_DB_BACKEND=postgres.');
}

async function undoCreate(ctx: ServerContext, stores: SpaStores, staffId: string, actorId: string, ip?: string): Promise<void> {
  try {
    if (!(await stores.team.discardNewStaff(staffId, actorId, ip))) {
      ctx.log(`[spa/team] cần dọn tay: không xoá được hồ sơ nhân viên ${staffId} sau khi cấp mật khẩu hỏng.`);
    }
  } catch (e) {
    ctx.log(`[spa/team] cần dọn tay: hồ sơ nhân viên ${staffId} (chưa có đăng nhập) — ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function createStaffWithLogin(
  ctx: ServerContext,
  stores: SpaStores,
  input: SpaStaffInputParsed,
  actorId: string,
  ip?: string,
  port?: StaffPasscodePort,
): Promise<SpaStaffDetail> {
  requirePg(stores);
  port ??= await portOf(ctx);
  const hash = input.can_login !== false ? await port.check(null, input.password) : null;
  const created = await stores.team.createStaff(input, actorId, ip);
  if (!hash) return created;

  let login: { userId: string; created: boolean };
  try {
    const st = await stores.team.staffLoginState(created.id);
    login = await port.write({ full_name: created.full_name, user_id: null }, hash, st?.aios_role ?? 'member');
  } catch (e) {
    await undoCreate(ctx, stores, created.id, actorId, ip);
    throw e;
  }
  try {
    await stores.team.setStaffUserId(created.id, login.userId, actorId, ip);
  } catch (e) {
    try {
      await port.remove(login.userId);
    } catch (e2) {
      ctx.log(`[spa/team] cần dọn tay: passcode ${login.userId} không gắn với nhân viên nào — ${e2 instanceof Error ? e2.message : String(e2)}`);
    }
    await undoCreate(ctx, stores, created.id, actorId, ip);
    throw e;
  }
  return stores.team.getStaff(created.id);
}

export async function updateStaffWithLogin(
  ctx: ServerContext,
  stores: SpaStores,
  id: string,
  patch: Record<string, unknown>,
  actorId: string,
  ip?: string,
  port?: StaffPasscodePort,
): Promise<SpaStaffDetail> {
  requirePg(stores);
  port ??= await portOf(ctx);

  const before = await stores.team.staffLoginState(id);
  if (!before) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  const password = typeof patch.password === 'string' && patch.password ? patch.password : null;
  const hash = password ? await port.check(before.user_id, password) : null;

  const disabling = patch.status === 'blocked' || patch.can_login === false;
  if (disabling && before.user_id) await port.sync(before.user_id, { enabled: false });
  try {
    await stores.team.updateStaff(id, patch, actorId, ip);
  } catch (e) {
    if (disabling && before.user_id) {
      try {
        await port.sync(before.user_id, { enabled: before.enabled });
      } catch {
        /* để nguyên trạng thái tắt: an toàn hơn; lưu lại lần nữa sẽ đồng bộ */
      }
    }
    throw e;
  }

  try {
    const after = (await stores.team.staffLoginState(id))!;
    if (hash) {
      const w = await port.write({ full_name: after.full_name, user_id: after.user_id }, hash, after.aios_role);
      if (w.userId !== after.user_id) {
        try {
          await stores.team.setStaffUserId(id, w.userId, actorId, ip);
        } catch (e) {
          if (w.created) await port.remove(w.userId);
          throw e;
        }
      }
      // Khác bản SQLite: mật khẩu mới của người đang bị khoá cũng bị tắt ngay (bản cũ để passcode mới ở trạng thái bật).
      await port.sync(w.userId, { enabled: after.enabled });
    } else {
      await port.sync(after.user_id, { name: after.full_name, role: after.aios_role, enabled: after.enabled });
    }
  } catch (e) {
    if (e instanceof SpaTeamError) {
      throw new SpaTeamError(`Đã lưu hồ sơ nhưng chưa đổi được mật khẩu: ${e.message}`, e.status, e.code, e.field);
    }
    ctx.log(`[spa/team] đồng bộ đăng nhập của ${id} hỏng: ${e instanceof Error ? e.message : String(e)}`);
    throw new SpaTeamError(
      'Đã lưu hồ sơ nhưng chưa đồng bộ được tài khoản đăng nhập. Bấm lưu lại để thử lần nữa.',
      409,
      'login_sync_failed',
    );
  }
  return stores.team.getStaff(id);
}
