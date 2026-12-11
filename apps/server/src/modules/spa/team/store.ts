// Lenxy SMP — store đội ngũ & phân quyền: route và middleware actor gọi qua đây, không gọi repo trực tiếp.
//   legacyTeamStore: bọc repo.ts (SQLite đồng bộ). Production dùng bản này đến ngày cắt chuyển.
//   pgTeamStore:     bản Postgres (pg.ts), cùng hợp đồng — tsc buộc khớp chữ ký qua PgImpl.
// Riêng tạo/sửa nhân viên có mật khẩu: đi qua team/login.ts (passcode AIOS ở SQLite, không chung transaction).
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import * as repo from './repo.js';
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

export type TeamOps = Pick<typeof repo, (typeof TEAM_OPS)[number]>;
export type SpaTeamStore = StoreOf<TeamOps>;

export const legacyTeamStore = (db: Database.Database): SpaTeamStore => bindLegacy(pickFns(repo, TEAM_OPS), db);
export const pgTeamStore = (pg: SpaPg): SpaTeamStore => bindPg<TeamOps>(teamPgImpl, pg);
