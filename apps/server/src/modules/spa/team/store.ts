// Lenxy SMP — store đội ngũ & phân quyền: route và middleware actor gọi qua đây, không gọi repo trực tiếp.
//   pgTeamStore: bọc các hàm Postgres ở pg.ts.
// Riêng tạo/sửa nhân viên có mật khẩu: đi qua team/login.ts (passcode AIOS khác store, không chung transaction).
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { teamPgImpl } from './pg.js';

export const TEAM_OPS = [
  // nhân viên
  'listStaff',
  'getStaff',
  'createStaff',
  'updateStaff',
  'addNote',
  'staffCommissions',
  'payCommissions',
  'auditSensitiveUse',
  // nhóm quyền, cây quyền
  'listRoles',
  'getRole',
  'createRole',
  'updateRole',
  'permissionTree',
  'rolePermissions',
  'setRolePermissions',
  // dựng actor
  'permsOfStaff',
  'actorForStaff',
  'staffIdByUserId',
  'staffIdByEmail',
  'staffIdByRef',
  // đăng nhập tài khoản + mật khẩu (auth/routes.ts)
  'staffUserIdByLogin',
  'ensureOwnerStaff',
  // tài khoản đăng nhập (team/login.ts)
  'staffLoginState',
  'setStaffUserId',
  'discardNewStaff',
  // đăng nhập Google (auth/better-auth.ts)
  'googleEligibleStaff',
  'googleLinkedStaff',
  'gateGoogleSession',
  'unlinkGoogle',
] as const;

export type TeamOps = typeof teamPgImpl;
export type SpaTeamStore = StoreOf<TeamOps>;

export const pgTeamStore = (pg: SpaPg): SpaTeamStore => bindPg(teamPgImpl, pg);
