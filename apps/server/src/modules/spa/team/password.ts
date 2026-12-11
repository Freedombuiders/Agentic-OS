// Mật khẩu nhân viên spa = một dòng auth_passcodes (Postgres lõi, pg/core.ts) — đúng cơ chế đăng nhập bằng mã của AIOS:
// chỉ lưu HMAC-SHA256(khoá suy từ AIOS_ENCRYPTION_KEY, mật khẩu). spa_staff.user_id giữ `passcode:<id>`.
//
// Tách hai bước để team/login.ts điều phối: kiểm trước (không ghi), ghi sau.
import { checkCode, getPasscode, insertPasscode, readPasscodeConfig, updatePasscode } from '../../../auth/passcode.js';
import type { CorePg } from '../../../pg/core.js';
import { passcodeIdOf, SpaTeamError } from './repo.js';

/** Kiểm mật khẩu, trả mã băm. Ném SpaTeamError (bad_password / password_unavailable / password_taken). */
export async function checkStaffPassword(pg: CorePg, currentUserId: string | null, password: string): Promise<string> {
  const cfg = readPasscodeConfig(process.env);
  const bad = checkCode(password);
  if (bad) throw new SpaTeamError(bad, 422, 'bad_password', 'password');
  if (!cfg.available) {
    throw new SpaTeamError(`Chưa cấp được mật khẩu: ${cfg.reason ?? 'đăng nhập bằng mã đang tắt.'}`, 409, 'password_unavailable', 'password');
  }
  const hash = cfg.hash(password);
  const taken = await pg.selectFrom('auth_passcodes').select('id').where('code_hash', '=', hash).executeTakeFirst();
  if (taken && taken.id !== passcodeIdOf(currentUserId)) {
    throw new SpaTeamError('Mật khẩu này đã có người dùng, chọn mật khẩu khác.', 409, 'password_taken', 'password');
  }
  return hash;
}

/** Ghi mã đã băm: sửa passcode hiện có của nhân viên, chưa có thì tạo mới (`created` = true). */
export async function writeStaffPassword(
  pg: CorePg,
  staff: { full_name: string; user_id: string | null },
  hash: string,
  role: 'admin' | 'member',
): Promise<{ userId: string; created: boolean }> {
  const t = Date.now();
  const current = passcodeIdOf(staff.user_id);
  if (current !== null && (await getPasscode(pg, current))) {
    await updatePasscode(pg, current, { name: staff.full_name, role, codeHash: hash }, t);
    return { userId: `passcode:${current}`, created: false };
  }
  const row = await insertPasscode(pg, { name: staff.full_name, role, codeHash: hash }, t);
  return { userId: `passcode:${row.id}`, created: true };
}

/** Đồng bộ tên/vai trò/bật-tắt của tài khoản đăng nhập sau khi sửa hồ sơ (không có passcode thì bỏ qua). */
export async function syncLogin(pg: CorePg, userId: string | null, patch: { name?: string; role?: 'admin' | 'member'; enabled?: boolean }): Promise<void> {
  const id = passcodeIdOf(userId);
  if (id === null || !(await getPasscode(pg, id))) return;
  await updatePasscode(pg, id, patch, Date.now());
}
