// Lenxy SMP — đội ngũ & phân quyền: toàn bộ truy vấn của lát cắt này.
// Bảng: spa_staff, spa_staff_role, spa_staff_note, spa_role, spa_permission, spa_role_permission.
// Quy ước: mọi hàm ghi nhiều bảng chạy trong một transaction và gọi audit() ở cuối.
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import {
  spaNormPhone,
  type SpaPermGroup,
  type SpaPermission,
  type SpaPermissionTree,
  type SpaRole,
  type SpaRolePermissionsResult,
  type SpaStaff,
  type SpaStaffCommissionQueryParsed,
  type SpaStaffCommissionResult,
  type SpaStaffCommissionRow,
  type SpaStaffDetail,
  type SpaStaffInputParsed,
  type SpaStaffNote,
} from '@aios/shared';
import { audit } from '../audit.js';
import { nextCode, staffCode } from '../ids.js';
import type { SpaActor } from './actor.js';
import { readPasscodeConfig, checkCode, insertPasscode, updatePasscode, getPasscode, type PasscodeRow } from '../../../auth/passcode.js';

type Db = Database.Database;
type Row = Record<string, unknown>;

/** Lỗi nghiệp vụ của lát cắt; routes đổi thành thân { error: { code, message, field } }. */
export class SpaTeamError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409 | 422 = 400,
    public code = 'bad_request',
    public field?: string,
  ) {
    super(message);
  }
}

const nowIso = (): string => new Date().toISOString();

/** Bảng của lát cắt khác (đơn hàng, hoa hồng) có thể chưa được migration tương ứng tạo. */
export function hasTable(db: Db, name: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

// ---------- quyền nhạy cảm ----------

/** Khoá quyền có cờ sensitive = 1 — nạp một lần cho mỗi kết nối, danh mục quyền chỉ đổi khi chạy migration. */
const sensitiveCache = new WeakMap<Db, Set<string>>();
export function sensitiveKeys(db: Db): Set<string> {
  let set = sensitiveCache.get(db);
  if (!set) {
    const rows = db.prepare('SELECT key FROM spa_permission WHERE sensitive = 1').all() as { key: string }[];
    set = new Set(rows.map((r) => r.key));
    sensitiveCache.set(db, set);
  }
  return set;
}

/**
 * Quyền nhạy cảm ghi nhật ký **mỗi lần dùng, kể cả khi chỉ đọc** (05-permissions.md mục 5).
 * Gọi ngay đầu handler, trước khi trả dữ liệu.
 */
export function auditSensitiveUse(
  db: Db,
  perm: string,
  entity: string,
  entityId: string,
  actorId: string,
  detail?: unknown,
  ip?: string,
): void {
  if (!sensitiveKeys(db).has(perm)) return;
  audit(db, { entity, entityId, action: `perm:${perm}`, after: detail ?? { perm }, actorId, ip });
}

// ---------- nhân viên ----------

const STAFF_COLS = [
  'nickname', 'birthday', 'gender', 'id_number', 'id_issued_at', 'id_issued_by',
  'address', 'province', 'branch_id', 'hourly_rate', 'shift_rate',
] as const;

type StaffRoleRow = { id: string; name: string; kind: 'quan_tri' | 'nhan_vien' | 'khach_hang' };

const rolesOf = (db: Db, staffId: string): StaffRoleRow[] =>
  db
    .prepare(
      `SELECT r.id, r.name, r.kind FROM spa_staff_role sr
       JOIN spa_role r ON r.id = sr.role_id
       WHERE sr.staff_id = ? ORDER BY r.sort`,
    )
    .all(staffId) as StaffRoleRow[];

function toStaff(db: Db, r: Row): SpaStaff {
  const userId = (r.user_id as string | null) ?? null;
  return {
    ...(r as unknown as SpaStaff),
    roles: rolesOf(db, r.id as string),
    has_login: !!userId,
    google_email:
      (db.prepare('SELECT email FROM spa_staff_login WHERE staff_id = ?').get(r.id as string) as { email: string } | undefined)?.email ?? null,
  };
}

/** Kiểm tra nhóm quyền có thật và đăng nhập được. Nhóm kind='khach_hang' chỉ phân hạng khách. */
function checkRoleIds(db: Db, ids: string[]): void {
  const uniq = [...new Set(ids)];
  if (!uniq.length) throw new SpaTeamError('Chưa chọn chức vụ cho nhân viên.', 422, 'missing_role', 'role_ids');
  const found = db
    .prepare(`SELECT id, kind, status FROM spa_role WHERE id IN (${uniq.map(() => '?').join(',')})`)
    .all(...uniq) as { id: string; kind: string; status: string }[];
  if (found.length !== uniq.length) throw new SpaTeamError('Có chức vụ không tồn tại.', 422, 'bad_role', 'role_ids');
  const customer = found.find((x) => x.kind === 'khach_hang');
  if (customer) throw new SpaTeamError('Nhóm khách hàng không dùng làm chức vụ nhân viên.', 422, 'bad_role', 'role_ids');
}

/** Vai trò AIOS của tài khoản đăng nhập: nhóm quản trị → admin, còn lại → member. */
function aiosRole(db: Db, roleIds: string[]): 'admin' | 'member' {
  if (!roleIds.length) return 'member';
  const n = db
    .prepare(`SELECT COUNT(*) AS n FROM spa_role WHERE kind = 'quan_tri' AND id IN (${roleIds.map(() => '?').join(',')})`)
    .get(...roleIds) as { n: number };
  return n.n > 0 ? 'admin' : 'member';
}

/**
 * Mật khẩu nhân viên dùng **đúng cơ chế đăng nhập bằng mã của AIOS** (apps/server/src/auth/passcode.ts):
 * chỉ lưu HMAC-SHA256(khoá suy từ AIOS_ENCRYPTION_KEY, mật khẩu) trong auth_passcodes.
 * spa_staff.user_id giữ `passcode:<id>` để biết nhân viên này ứng với tài khoản nào.
 *
 * Tách làm hai bước để bản Postgres dùng lại được (team/login.ts): kiểm trước (không ghi), ghi sau.
 * Bảng auth_passcodes LUÔN ở SQLite của AIOS (`db` ở đây phải là ctx.db, kể cả khi spa chạy Postgres).
 */
export function checkStaffPassword(db: Db, currentUserId: string | null, password: string): string {
  const cfg = readPasscodeConfig(process.env);
  const bad = checkCode(password);
  if (bad) throw new SpaTeamError(bad, 422, 'bad_password', 'password');
  if (!cfg.available) {
    throw new SpaTeamError(
      `Chưa cấp được mật khẩu: ${cfg.reason ?? 'đăng nhập bằng mã đang tắt.'}`,
      409,
      'password_unavailable',
      'password',
    );
  }
  const hash = cfg.hash(password);
  const taken = db.prepare('SELECT id FROM auth_passcodes WHERE code_hash = ?').get(hash) as { id: number } | undefined;
  const current = passcodeIdOf(currentUserId);
  if (taken && taken.id !== current) {
    throw new SpaTeamError('Mật khẩu này đã có người dùng, chọn mật khẩu khác.', 409, 'password_taken', 'password');
  }
  return hash;
}

/** Ghi mã đã băm: sửa passcode hiện có của nhân viên, chưa có thì tạo mới (`created` = true). */
export function writeStaffPassword(
  db: Db,
  staff: { full_name: string; user_id: string | null },
  hash: string,
  role: 'admin' | 'member',
): { userId: string; created: boolean } {
  const t = Date.now();
  const current = passcodeIdOf(staff.user_id);
  if (current !== null && getPasscode(db, current)) {
    updatePasscode(db, current, { name: staff.full_name, role, codeHash: hash }, t);
    return { userId: `passcode:${current}`, created: false };
  }
  const row: PasscodeRow = insertPasscode(db, { name: staff.full_name, role, codeHash: hash }, t);
  return { userId: `passcode:${row.id}`, created: true };
}

function setPassword(db: Db, staff: { id: string; full_name: string; user_id: string | null }, password: string, role: 'admin' | 'member'): string {
  const hash = checkStaffPassword(db, staff.user_id, password);
  return writeStaffPassword(db, staff, hash, role).userId;
}

export const passcodeIdOf = (userId: string | null | undefined): number | null => {
  const m = /^passcode:(\d+)$/.exec(String(userId ?? ''));
  return m ? Number(m[1]) : null;
};

/** Đồng bộ tên/vai trò/trạng thái của tài khoản đăng nhập sau khi sửa hồ sơ. */
export function syncLogin(db: Db, userId: string | null, patch: { name?: string; role?: 'admin' | 'member'; enabled?: boolean }): void {
  const id = passcodeIdOf(userId);
  if (id === null || !getPasscode(db, id)) return;
  updatePasscode(db, id, patch, Date.now());
}

export interface StaffListResult {
  items: SpaStaff[];
  total: number;
  page: number;
  size: number;
  /** Đếm theo vai trò để màn danh sách trả lời "vai trò nào đã có người". */
  role_coverage: { id: string; name: string; kind: string; staff_count: number }[];
}

export function listStaff(
  db: Db,
  q: { q?: string; role_id?: string; branch_id?: string; status?: string; can_login?: boolean; page: number; size: number },
): StaffListResult {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.q) {
    where.push('(s.full_name LIKE ? OR s.code LIKE ? OR s.phone LIKE ? OR s.email LIKE ? OR IFNULL(s.nickname, \'\') LIKE ?)');
    const like = `%${q.q.trim()}%`;
    args.push(like, like, like, like, like);
  }
  if (q.role_id) {
    where.push('EXISTS (SELECT 1 FROM spa_staff_role sr WHERE sr.staff_id = s.id AND sr.role_id = ?)');
    args.push(q.role_id);
  }
  if (q.branch_id) {
    where.push('s.branch_id = ?');
    args.push(q.branch_id);
  }
  if (q.status) {
    where.push('s.status = ?');
    args.push(q.status);
  }
  if (q.can_login !== undefined) {
    where.push('s.can_login = ?');
    args.push(q.can_login ? 1 : 0);
  }
  const sql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM spa_staff s${sql}`).get(...args) as { n: number }).n;
  const rows = db
    .prepare(
      `SELECT s.*, b.name AS branch_name FROM spa_staff s
       LEFT JOIN spa_branch b ON b.id = s.branch_id${sql}
       ORDER BY s.status = 'blocked', s.code
       LIMIT ? OFFSET ?`,
    )
    .all(...args, q.size, (q.page - 1) * q.size) as Row[];
  const coverage = db
    .prepare(
      `SELECT r.id, r.name, r.kind,
              (SELECT COUNT(*) FROM spa_staff_role sr JOIN spa_staff s2 ON s2.id = sr.staff_id
                WHERE sr.role_id = r.id AND s2.status = 'active') AS staff_count
         FROM spa_role r WHERE r.kind <> 'khach_hang' ORDER BY r.sort`,
    )
    .all() as { id: string; name: string; kind: string; staff_count: number }[];
  return { items: rows.map((r) => toStaff(db, r)), total, page: q.page, size: q.size, role_coverage: coverage };
}

export function getStaff(db: Db, id: string): SpaStaffDetail {
  const r = db
    .prepare('SELECT s.*, b.name AS branch_name FROM spa_staff s LEFT JOIN spa_branch b ON b.id = s.branch_id WHERE s.id = ?')
    .get(id) as Row | undefined;
  if (!r) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  const notes = db
    .prepare('SELECT * FROM spa_staff_note WHERE staff_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(id) as unknown as SpaStaffNote[];
  return { ...toStaff(db, r), notes };
}

function assertUnique(db: Db, phone: string, email: string, exceptId?: string): void {
  const dupPhone = db.prepare('SELECT id FROM spa_staff WHERE phone = ? AND id <> ?').get(phone, exceptId ?? '') as Row | undefined;
  if (dupPhone) throw new SpaTeamError('Số điện thoại này đã có nhân viên dùng.', 409, 'conflict', 'phone');
  const dupMail = db.prepare('SELECT id FROM spa_staff WHERE lower(email) = lower(?) AND id <> ?').get(email, exceptId ?? '') as Row | undefined;
  if (dupMail) throw new SpaTeamError('Email này đã có nhân viên dùng.', 409, 'conflict', 'email');
}

export function createStaff(db: Db, input: SpaStaffInputParsed, actorId: string, ip?: string): SpaStaffDetail {
  checkRoleIds(db, input.role_ids);
  const phone = spaNormPhone(input.phone);
  const email = input.email.trim();
  assertUnique(db, phone, email);
  const id = randomUUID();
  const run = db.transaction(() => {
    const code = nextCode(db, 'staff', staffCode);
    db.prepare(
      `INSERT INTO spa_staff (id, code, user_id, full_name, nickname, phone, email, birthday, gender,
         id_number, id_issued_at, id_issued_by, address, province, branch_id, hourly_rate, shift_rate,
         can_login, bookable, status, joined_at)
       VALUES (@id, @code, NULL, @full_name, @nickname, @phone, @email, @birthday, @gender,
         @id_number, @id_issued_at, @id_issued_by, @address, @province, @branch_id, @hourly_rate, @shift_rate,
         @can_login, @bookable, @status, @joined_at)`,
    ).run({
      id,
      code,
      full_name: input.full_name,
      phone,
      email,
      can_login: input.can_login === false ? 0 : 1,
      bookable: input.bookable === false ? 0 : 1,
      status: input.status ?? 'active',
      joined_at: input.joined_at || nowIso(),
      ...Object.fromEntries(STAFF_COLS.map((k) => [k, (input as Record<string, unknown>)[k] ?? null])),
    });
    for (const rid of [...new Set(input.role_ids)]) {
      db.prepare('INSERT INTO spa_staff_role (staff_id, role_id) VALUES (?, ?)').run(id, rid);
    }
    if (input.note) addNote(db, id, input.note, actorId);
    // Mật khẩu: chỉ khi người này được phép đăng nhập.
    if (input.can_login !== false) {
      const userId = setPassword(db, { id, full_name: input.full_name, user_id: null }, input.password, aiosRole(db, input.role_ids));
      db.prepare('UPDATE spa_staff SET user_id = ? WHERE id = ?').run(userId, id);
    }
    audit(db, {
      entity: 'spa_staff',
      entityId: id,
      action: 'create',
      // Không bao giờ ghi mật khẩu vào nhật ký.
      after: { code, full_name: input.full_name, phone, email, role_ids: input.role_ids, can_login: input.can_login !== false },
      actorId,
      ip,
    });
  });
  run();
  return getStaff(db, id);
}

export function updateStaff(db: Db, id: string, patch: Record<string, unknown>, actorId: string, ip?: string): SpaStaffDetail {
  const before = db.prepare('SELECT * FROM spa_staff WHERE id = ?').get(id) as Row | undefined;
  if (!before) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  const roleIds = Array.isArray(patch.role_ids) ? ([...new Set(patch.role_ids as string[])]) : null;
  if (roleIds) checkRoleIds(db, roleIds);
  const phone = patch.phone === undefined ? (before.phone as string) : spaNormPhone(String(patch.phone));
  const email = patch.email === undefined ? (before.email as string) : String(patch.email).trim();
  assertUnique(db, phone, email, id);

  const sets: string[] = [];
  const args: unknown[] = [];
  const put = (col: string, v: unknown) => {
    sets.push(`${col} = ?`);
    args.push(v);
  };
  if (patch.full_name !== undefined) put('full_name', String(patch.full_name).trim());
  if (patch.phone !== undefined) put('phone', phone);
  if (patch.email !== undefined) put('email', email);
  for (const col of STAFF_COLS) if (patch[col] !== undefined) put(col, patch[col] ?? null);
  if (patch.can_login !== undefined) put('can_login', patch.can_login ? 1 : 0);
  if (patch.bookable !== undefined) put('bookable', patch.bookable ? 1 : 0);
  if (patch.status !== undefined) put('status', String(patch.status));
  if (patch.joined_at !== undefined && patch.joined_at) put('joined_at', String(patch.joined_at));

  const run = db.transaction(() => {
    if (sets.length) db.prepare(`UPDATE spa_staff SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
    if (roleIds) {
      db.prepare('DELETE FROM spa_staff_role WHERE staff_id = ?').run(id);
      for (const rid of roleIds) db.prepare('INSERT INTO spa_staff_role (staff_id, role_id) VALUES (?, ?)').run(id, rid);
    }
    if (patch.note) addNote(db, id, String(patch.note), actorId);
    const after = db.prepare('SELECT * FROM spa_staff WHERE id = ?').get(id) as Row;
    const effRoles = roleIds ?? rolesOf(db, id).map((r) => r.id);
    if (typeof patch.password === 'string' && patch.password) {
      const userId = setPassword(
        db,
        { id, full_name: String(after.full_name), user_id: (after.user_id as string | null) ?? null },
        patch.password,
        aiosRole(db, effRoles),
      );
      db.prepare('UPDATE spa_staff SET user_id = ? WHERE id = ?').run(userId, id);
    } else {
      syncLogin(db, (after.user_id as string | null) ?? null, {
        name: String(after.full_name),
        role: aiosRole(db, effRoles),
        enabled: after.can_login === 1 && after.status === 'active',
      });
    }
    audit(db, {
      entity: 'spa_staff',
      entityId: id,
      action: 'update',
      before: { ...before, user_id: undefined },
      after: { ...(db.prepare('SELECT * FROM spa_staff WHERE id = ?').get(id) as Row), user_id: undefined, role_ids: effRoles, password_changed: !!patch.password },
      actorId,
      ip,
    });
  });
  run();
  return getStaff(db, id);
}

export function addNote(db: Db, staffId: string, body: string, actorId: string): SpaStaffNote {
  const row = { id: randomUUID(), staff_id: staffId, body: body.trim(), created_by: actorId, created_at: nowIso() };
  db.prepare('INSERT INTO spa_staff_note (id, staff_id, body, created_by, created_at) VALUES (@id, @staff_id, @body, @created_by, @created_at)').run(row);
  return row;
}

// ---------- hoa hồng của nhân viên ----------

export function staffCommissions(db: Db, staffId: string, q: SpaStaffCommissionQueryParsed): SpaStaffCommissionResult {
  const s = db.prepare('SELECT id, code, full_name FROM spa_staff WHERE id = ?').get(staffId) as
    | { id: string; code: string; full_name: string }
    | undefined;
  if (!s) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  const period = { from: q.from ?? null, to: q.to ?? null };
  const empty: SpaStaffCommissionResult = {
    staff: s,
    period,
    total: { count: 0, revenue: 0, amount: 0, paid: 0, unpaid: 0 },
    items: [],
    page: q.page,
    size: q.size,
    partial: true,
  };
  // Bảng hoa hồng thuộc lát cắt Bán hàng; chưa có thì trả rỗng kèm partial = true thay vì vỡ màn hình.
  if (!hasTable(db, 'spa_commission') || !hasTable(db, 'spa_order')) return empty;

  const where = ['c.staff_id = ?'];
  const args: unknown[] = [staffId];
  if (q.from) {
    where.push('o.ordered_at >= ?');
    args.push(q.from);
  }
  if (q.to) {
    where.push('o.ordered_at <= ?');
    args.push(`${q.to}T23:59:59+07:00`);
  }
  if (q.state === 'paid') where.push('c.paid_at IS NOT NULL');
  if (q.state === 'unpaid') where.push('c.paid_at IS NULL');
  const hasLine = hasTable(db, 'spa_order_line');
  const hasCustomer = hasTable(db, 'spa_customer');
  const from = `FROM spa_commission c
      JOIN spa_order o ON o.id = c.order_id
      ${hasLine ? 'LEFT JOIN spa_order_line l ON l.id = c.line_id' : ''}
      ${hasCustomer ? 'LEFT JOIN spa_customer cus ON cus.id = o.customer_id' : ''}
      WHERE ${where.join(' AND ')} AND o.status <> 'huy'`;
  const agg = db
    .prepare(
      `SELECT COUNT(*) AS count, IFNULL(SUM(c.revenue), 0) AS revenue, IFNULL(SUM(c.amount), 0) AS amount,
              IFNULL(SUM(CASE WHEN c.paid_at IS NOT NULL THEN c.amount ELSE 0 END), 0) AS paid,
              IFNULL(SUM(CASE WHEN c.paid_at IS NULL THEN c.amount ELSE 0 END), 0) AS unpaid
       ${from}`,
    )
    .get(...args) as { count: number; revenue: number; amount: number; paid: number; unpaid: number };
  const items = db
    .prepare(
      `SELECT c.id, c.order_id, o.code AS order_code, c.line_id,
              ${hasLine ? 'l.name_snapshot' : 'NULL'} AS line_name,
              ${hasCustomer ? 'cus.full_name' : 'NULL'} AS customer_name,
              c.role, c.basis, c.rate, c.revenue, c.amount, c.paid_at, o.ordered_at
       ${from}
       ORDER BY o.ordered_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, q.size, (q.page - 1) * q.size) as unknown as SpaStaffCommissionRow[];
  return { staff: s, period, total: agg, items, page: q.page, size: q.size, partial: false };
}

/** Chốt trả hoa hồng — quyền nhạy cảm `staff.salary.pay`, luôn ghi nhật ký. */
export function payCommissions(
  db: Db,
  staffId: string,
  input: { commission_ids: string[]; paid_at?: string; note?: string },
  actorId: string,
  ip?: string,
): { paid: number; amount: number; paid_at: string } {
  if (!hasTable(db, 'spa_commission')) {
    throw new SpaTeamError('Chưa có dữ liệu hoa hồng: lát cắt Bán hàng chưa chạy migration.', 409, 'not_ready');
  }
  const s = db.prepare('SELECT id FROM spa_staff WHERE id = ?').get(staffId);
  if (!s) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  const ids = [...new Set(input.commission_ids)];
  const at = input.paid_at || nowIso();
  const marks = ids.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT id, amount, paid_at FROM spa_commission WHERE staff_id = ? AND id IN (${marks})`)
    .all(staffId, ...ids) as { id: string; amount: number; paid_at: string | null }[];
  if (rows.length !== ids.length) throw new SpaTeamError('Có dòng hoa hồng không thuộc nhân viên này.', 422, 'bad_commission');
  const todo = rows.filter((r) => !r.paid_at);
  const run = db.transaction(() => {
    for (const r of todo) db.prepare('UPDATE spa_commission SET paid_at = ? WHERE id = ?').run(at, r.id);
    audit(db, {
      entity: 'spa_staff',
      entityId: staffId,
      action: 'commission_pay',
      before: { already_paid: rows.filter((r) => r.paid_at).map((r) => r.id) },
      after: { ids: todo.map((r) => r.id), amount: todo.reduce((a, r) => a + r.amount, 0), paid_at: at, note: input.note ?? null },
      actorId,
      ip,
    });
  });
  run();
  return { paid: todo.length, amount: todo.reduce((a, r) => a + r.amount, 0), paid_at: at };
}

// ---------- nhóm quyền ----------

export function listRoles(db: Db): SpaRole[] {
  return db
    .prepare(
      `SELECT r.id, r.name, r.kind, r.status, r.sort,
              (SELECT COUNT(*) FROM spa_role_permission rp WHERE rp.role_id = r.id) AS perm_count,
              (SELECT COUNT(*) FROM spa_staff_role sr WHERE sr.role_id = r.id) AS staff_count
         FROM spa_role r ORDER BY r.sort, r.name`,
    )
    .all() as unknown as SpaRole[];
}

export function getRole(db: Db, id: string): SpaRole {
  const r = listRoles(db).find((x) => x.id === id);
  if (!r) throw new SpaTeamError('Không tìm thấy nhóm quyền.', 404, 'not_found');
  return r;
}

export function createRole(db: Db, input: { name: string; kind: string; status?: string; sort?: number }, actorId: string, ip?: string): SpaRole {
  const id = `role_${randomUUID().slice(0, 8)}`;
  const sort =
    input.sort ?? ((db.prepare('SELECT IFNULL(MAX(sort), 0) + 1 AS n FROM spa_role').get() as { n: number }).n);
  db.transaction(() => {
    db.prepare('INSERT INTO spa_role (id, name, kind, status, sort) VALUES (?, ?, ?, ?, ?)').run(
      id,
      input.name.trim(),
      input.kind,
      input.status ?? 'active',
      sort,
    );
    audit(db, { entity: 'spa_role', entityId: id, action: 'create', after: { name: input.name, kind: input.kind }, actorId, ip });
  })();
  return getRole(db, id);
}

export function updateRole(db: Db, id: string, patch: Record<string, unknown>, actorId: string, ip?: string): SpaRole {
  const before = db.prepare('SELECT * FROM spa_role WHERE id = ?').get(id) as Row | undefined;
  if (!before) throw new SpaTeamError('Không tìm thấy nhóm quyền.', 404, 'not_found');
  const sets: string[] = [];
  const args: unknown[] = [];
  if (patch.name !== undefined) (sets.push('name = ?'), args.push(String(patch.name).trim()));
  if (patch.kind !== undefined) (sets.push('kind = ?'), args.push(String(patch.kind)));
  if (patch.status !== undefined) (sets.push('status = ?'), args.push(String(patch.status)));
  if (patch.sort !== undefined) (sets.push('sort = ?'), args.push(Number(patch.sort)));
  if (!sets.length) return getRole(db, id);
  db.transaction(() => {
    db.prepare(`UPDATE spa_role SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
    audit(db, { entity: 'spa_role', entityId: id, action: 'update', before, after: db.prepare('SELECT * FROM spa_role WHERE id = ?').get(id), actorId, ip });
  })();
  return getRole(db, id);
}

// ---------- cây quyền ----------

export const GROUP_LABEL: Record<string, { label: string; hint: string }> = {
  dashboard: { label: 'Tổng quan', hint: 'Màn đầu tiên sau khi đăng nhập và con số doanh thu trên đó.' },
  customer: { label: 'Khách hàng', hint: 'Hồ sơ khách, số điện thoại, chi tiêu, hồ sơ y tế.' },
  appointment: { label: 'Lịch hẹn', hint: 'Đặt lịch, đổi lịch, gán KTV, nhắc khách.' },
  order: { label: 'Bán hàng', hint: 'Lên đơn, thu tiền, giảm giá, hoàn tiền, hoa hồng của đơn.' },
  card: { label: 'Thẻ & liệu trình', hint: 'Phát hành thẻ, trừ buổi, gia hạn, combo đem bán.' },
  prepaid: { label: 'Thẻ trả trước', hint: 'Ví tiền của khách: mệnh giá, bán thẻ, lịch sử tiêu.' },
  catalog: { label: 'Dịch vụ & sản phẩm', hint: 'Giá, thời lượng, hoa hồng, định mức vật tư, giá vốn.' },
  stock: { label: 'Kho', hint: 'Tồn kho, phiếu nhập xuất, biến động tồn.' },
  team: { label: 'Đội ngũ & quyền', hint: 'Hồ sơ nhân viên, hoa hồng, lương, nhóm quyền.' },
  cash: { label: 'Thu chi', hint: 'Phiếu thu, phiếu chi ngoài bán hàng.' },
  report: { label: 'Báo cáo', hint: 'Doanh thu, công nợ, dịch vụ, hoa hồng và xuất Excel.' },
  system: { label: 'Hệ thống', hint: 'Thông tin phòng khám, cấu hình, khoá API, nhật ký thao tác.' },
  bot: { label: 'Đội bot AI', hint: 'Xem đội bot, giao việc cho bot, gán bot cho vai và bật lịch chạy.' },
  scope: { label: 'Giới hạn phạm vi dữ liệu', hint: 'Bật để THU HẸP dữ liệu người đó thấy (chỉ hôm nay, chỉ chi nhánh mình…).' },
  hide: { label: 'Ẩn trường trong dữ liệu trả về', hint: 'Bật để che giá trị trong dữ liệu trả về; server trả null kèm cờ.' },
};

export function permissionTree(db: Db): SpaPermissionTree {
  const perms = db.prepare('SELECT key, group_key, label, sensitive, sort FROM spa_permission ORDER BY sort').all() as unknown as SpaPermission[];
  const groups: SpaPermGroup[] = [];
  for (const p of perms) {
    let g = groups.find((x) => x.key === p.group_key);
    if (!g) {
      const meta = GROUP_LABEL[p.group_key] ?? { label: p.group_key, hint: '' };
      g = { key: p.group_key, label: meta.label, hint: meta.hint, items: [], sensitive_count: 0 };
      groups.push(g);
    }
    g.items.push(p);
    if (p.sensitive === 1) g.sensitive_count += 1;
  }
  const matrix: Record<string, string[]> = {};
  for (const r of db.prepare('SELECT role_id, perm_key FROM spa_role_permission').all() as { role_id: string; perm_key: string }[]) {
    (matrix[r.role_id] ??= []).push(r.perm_key);
  }
  return {
    groups,
    total: perms.length,
    sensitive: perms.filter((p) => p.sensitive === 1),
    roles: listRoles(db),
    matrix,
  };
}

export function rolePermissions(db: Db, roleId: string): string[] {
  getRole(db, roleId);
  return (db.prepare('SELECT perm_key FROM spa_role_permission WHERE role_id = ?').all(roleId) as { perm_key: string }[]).map((r) => r.perm_key);
}

/** PUT /roles/:id/permissions — ghi nhật ký kèm danh sách quyền thêm/bớt. */
export function setRolePermissions(db: Db, roleId: string, keys: string[], actorId: string, ip?: string): SpaRolePermissionsResult {
  const role = getRole(db, roleId);
  const want = [...new Set(keys)];
  if (want.length) {
    const known = db
      .prepare(`SELECT key FROM spa_permission WHERE key IN (${want.map(() => '?').join(',')})`)
      .all(...want) as { key: string }[];
    if (known.length !== want.length) {
      const miss = want.filter((k) => !known.some((x) => x.key === k));
      throw new SpaTeamError(`Khoá quyền không có thật: ${miss.join(', ')}`, 422, 'bad_perm', 'keys');
    }
  }
  const current = rolePermissions(db, roleId);
  const added = want.filter((k) => !current.includes(k));
  const removed = current.filter((k) => !want.includes(k));
  const affected = (db.prepare('SELECT COUNT(*) AS n FROM spa_staff_role WHERE role_id = ?').get(roleId) as { n: number }).n;
  if (added.length || removed.length) {
    db.transaction(() => {
      db.prepare('DELETE FROM spa_role_permission WHERE role_id = ?').run(roleId);
      const ins = db.prepare('INSERT INTO spa_role_permission (role_id, perm_key) VALUES (?, ?)');
      for (const k of want) ins.run(roleId, k);
      audit(db, {
        entity: 'spa_role',
        entityId: roleId,
        action: 'grant',
        before: { keys: current },
        after: { keys: want, added, removed, affected_staff: affected, role_name: role.name },
        actorId,
        ip,
      });
    })();
  }
  return { role: getRole(db, roleId), keys: want, added, removed, affected_staff: affected };
}

// ---------- dựng actor: tra nhân viên + quyền (phần XÁC THỰC ở team/actor.ts) ----------

/** Nạp quyền của một nhân viên: hợp của mọi nhóm quyền đang gán (nhóm bị khoá không tính). */
export function permsOfStaff(db: Db, staffId: string): Set<string> {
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
export function actorForStaff(db: Db, staffId: string): SpaActor | null {
  const s = db
    .prepare('SELECT id, code, full_name, branch_id, status, can_login FROM spa_staff WHERE id = ?')
    .get(staffId) as
    | { id: string; code: string; full_name: string; branch_id: string | null; status: string; can_login: number }
    | undefined;
  if (!s || s.status !== 'active' || s.can_login !== 1) return null;
  const roleIds = (db.prepare('SELECT role_id FROM spa_staff_role WHERE staff_id = ?').all(s.id) as { role_id: string }[]).map((r) => r.role_id);
  return {
    id: s.id,
    staffId: s.id,
    code: s.code,
    fullName: s.full_name,
    branchId: s.branch_id,
    roleIds,
    perms: permsOfStaff(db, s.id),
    isAdmin: aiosRole(db, roleIds) === 'admin',
  };
}

/** Nhân viên gắn với tài khoản đăng nhập (`passcode:<id>`, `aios:owner`). */
export function staffIdByUserId(db: Db, userId: string): string | null {
  return (db.prepare('SELECT id FROM spa_staff WHERE user_id = ?').get(userId) as { id: string } | undefined)?.id ?? null;
}

/** Nhân viên theo email (phiên GB-SSO), không phân biệt hoa thường. */
export function staffIdByEmail(db: Db, email: string): string | null {
  return (db.prepare('SELECT id FROM spa_staff WHERE lower(email) = lower(?)').get(email) as { id: string } | undefined)?.id ?? null;
}

/** Nhân viên theo id hoặc mã NV (AIOS_SPA_ACTOR_STAFF). */
export function staffIdByRef(db: Db, ref: string): string | null {
  return (db.prepare('SELECT id FROM spa_staff WHERE id = ? OR code = ?').get(ref, ref) as { id: string } | undefined)?.id ?? null;
}

/**
 * Đăng nhập tài khoản + mật khẩu: tìm nhân viên theo "tài khoản" = mã NV (không phân biệt hoa thường), số điện thoại
 * (chuẩn hoá như lúc lưu) hoặc email. Chỉ nhận nhân viên đang hoạt động, được đăng nhập, đã cấp mật khẩu
 * (user_id = `passcode:<id>`). Không khớp hoặc khớp nhiều hơn một người → null (người gọi báo sai chung chung).
 */
export function staffUserIdByLogin(db: Db, login: string): string | null {
  const v = login.trim();
  if (!v) return null;
  const phone = spaNormPhone(v);
  const rows = db
    .prepare(
      `SELECT id, user_id FROM spa_staff
        WHERE status = 'active' AND can_login = 1 AND user_id LIKE 'passcode:%'
          AND (lower(code) = lower(@v) OR (@phone <> '' AND phone = @phone) OR (email <> '' AND lower(email) = lower(@v)))`,
    )
    .all({ v, phone: /^0\d{8,10}$/.test(phone) ? phone : '' }) as { id: string; user_id: string }[];
  return rows.length === 1 ? rows[0]!.user_id : null;
}

/** spa_staff.user_id dành riêng cho chủ máy AIOS. */
export const OWNER_USER_ID = 'aios:owner';

/**
 * Tìm (hoặc tạo một lần) hồ sơ nhân viên của chủ máy, gắn nhóm Admin.
 * Hồ sơ này sửa được ở màn Đội ngũ như mọi nhân viên khác; nếu chủ khoá nó thì actorForStaff trả null → 401.
 */
export function ensureOwnerStaff(db: Db): string {
  const found = staffIdByUserId(db, OWNER_USER_ID);
  if (found) return found;
  const id = randomUUID();
  db.transaction(() => {
    const code = nextCode(db, 'staff', staffCode);
    db.prepare(
      `INSERT INTO spa_staff (id, code, user_id, full_name, phone, email, joined_at, bookable)
       VALUES (?, ?, ?, 'Chủ máy', '', '', date('now'), 0)`,
    ).run(id, code, OWNER_USER_ID);
    db.prepare("INSERT INTO spa_staff_role (staff_id, role_id) VALUES (?, 'role_admin')").run(id);
    audit(db, { entity: 'spa_staff', entityId: id, action: 'create', after: { code, user_id: OWNER_USER_ID, role: 'role_admin' }, actorId: id });
  })();
  return id;
}

// ---------- tài khoản đăng nhập của nhân viên (team/login.ts điều phối khi spa chạy Postgres) ----------

/** Những gì cần để đồng bộ passcode AIOS với hồ sơ: tên, vai trò AIOS, còn được đăng nhập không. */
export interface StaffLoginState {
  id: string;
  full_name: string;
  user_id: string | null;
  /** can_login = 1 VÀ status = 'active'. */
  enabled: boolean;
  aios_role: 'admin' | 'member';
}

export function staffLoginState(db: Db, staffId: string): StaffLoginState | null {
  const s = db.prepare('SELECT id, full_name, user_id, can_login, status FROM spa_staff WHERE id = ?').get(staffId) as
    | { id: string; full_name: string; user_id: string | null; can_login: number; status: string }
    | undefined;
  if (!s) return null;
  const roleIds = (db.prepare('SELECT role_id FROM spa_staff_role WHERE staff_id = ?').all(staffId) as { role_id: string }[]).map((r) => r.role_id);
  return { id: s.id, full_name: s.full_name, user_id: s.user_id ?? null, enabled: s.can_login === 1 && s.status === 'active', aios_role: aiosRole(db, roleIds) };
}

/** Gắn tài khoản đăng nhập (`passcode:<id>`) vào hồ sơ, ghi nhật ký (không bao giờ ghi mật khẩu). */
export function setStaffUserId(db: Db, staffId: string, userId: string | null, actorId: string, ip?: string): void {
  db.transaction(() => {
    const r = db.prepare('UPDATE spa_staff SET user_id = ? WHERE id = ?').run(userId, staffId);
    if (r.changes !== 1) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
    audit(db, { entity: 'spa_staff', entityId: staffId, action: 'login_set', after: { has_login: !!userId }, actorId, ip });
  })();
}

/**
 * Bù trừ khi tạo nhân viên hỏng ở bước cấp mật khẩu (chỉ dùng trên Postgres, xem team/login.ts):
 * xoá hồ sơ VỪA tạo (ghi chú, chức vụ xoá theo ON DELETE CASCADE) và ghi nhật ký "create_undo".
 * Chỉ xoá khi hồ sơ chưa có tài khoản đăng nhập — không bao giờ xoá nhầm một nhân viên đang dùng.
 */
export function discardNewStaff(db: Db, staffId: string, actorId: string, ip?: string): boolean {
  return db.transaction(() => {
    const r = db.prepare('DELETE FROM spa_staff WHERE id = ? AND user_id IS NULL').run(staffId);
    if (r.changes !== 1) return false;
    audit(db, { entity: 'spa_staff', entityId: staffId, action: 'create_undo', after: { reason: 'login_failed' }, actorId, ip });
    return true;
  })();
}

// ---------- đăng nhập Google (Better Auth, auth/better-auth.ts) ----------

/** Trạng thái tối thiểu của nhân viên để quyết định cho đăng nhập Google. can_login: 0/1 như cột SQLite. */
export interface GoogleStaffState {
  id: string;
  status: string;
  can_login: number;
}

export const googleUsable = (s: GoogleStaffState | undefined | null): s is GoogleStaffState => !!s && s.status === 'active' && s.can_login === 1;

/** Nhân viên được phép đăng nhập bằng email này mà chưa liên kết với tài khoản Google khác. */
export function googleEligibleStaff(db: Db, email: string): GoogleStaffState | null {
  const rows = db
    .prepare(
      `SELECT s.id, s.status, s.can_login FROM spa_staff s
        WHERE lower(s.email) = lower(?) AND s.email <> ''
          AND NOT EXISTS (SELECT 1 FROM spa_staff_login l WHERE l.staff_id = s.id)`,
    )
    .all(email) as GoogleStaffState[];
  const ok = rows.filter(googleUsable);
  // Hai nhân viên cùng email (dữ liệu di trú cũ) thì không đoán: từ chối.
  return ok.length === 1 ? ok[0]! : null;
}

/** Nhân viên đã liên kết với tài khoản Better Auth này (kể cả đang bị khoá; người gọi tự kiểm). */
export function googleLinkedStaff(db: Db, baUserId: string): GoogleStaffState | null {
  return (
    (db
      .prepare('SELECT s.id, s.status, s.can_login FROM spa_staff_login l JOIN spa_staff s ON s.id = l.staff_id WHERE l.ba_user_id = ?')
      .get(baUserId) as GoogleStaffState | undefined) ?? null
  );
}

export type GoogleGateResult =
  | { ok: true; staffId: string }
  | { ok: false; code: 'not_staff' | 'email_unverified' | 'staff_blocked'; message: string };

/**
 * Lúc tạo phiên Google: lấy (hoặc lần đầu ghi) liên kết nhân viên rồi kiểm nhân viên còn được đăng nhập.
 * Bảng ba_user nằm CÙNG nơi với spa (SQLite cũ hoặc Postgres) vì Better Auth dùng chung CSDL đó.
 */
export function gateGoogleSession(db: Db, baUserId: string, ip?: string | null): GoogleGateResult {
  const u = db.prepare('SELECT "id", "email", "emailVerified" FROM ba_user WHERE "id" = ?').get(baUserId) as
    | { id: string; email: string; emailVerified: number }
    | undefined;
  if (!u) return { ok: false, code: 'not_staff', message: 'Không tìm thấy tài khoản.' };
  let staff = googleLinkedStaff(db, u.id);
  if (!staff) {
    if (!u.emailVerified) return { ok: false, code: 'email_unverified', message: 'Email Google chưa được xác minh.' };
    const found = googleEligibleStaff(db, u.email);
    if (!found) return { ok: false, code: 'not_staff', message: 'Email này không thuộc nhân viên nào được phép đăng nhập.' };
    db.transaction(() => {
      db.prepare("INSERT INTO spa_staff_login (staff_id, ba_user_id, provider, email) VALUES (?, ?, 'google', ?)").run(found.id, u.id, u.email);
      audit(db, { entity: 'spa_staff', entityId: found.id, action: 'login_link', after: { provider: 'google', email: u.email }, actorId: found.id, ip: ip ?? undefined });
    })();
    staff = found;
  }
  if (!googleUsable(staff)) return { ok: false, code: 'staff_blocked', message: 'Nhân viên đã bị khoá hoặc không được phép đăng nhập.' };
  db.prepare("UPDATE spa_staff_login SET last_login_at = datetime('now') WHERE staff_id = ?").run(staff.id);
  return { ok: true, staffId: staff.id };
}

/** Huỷ liên kết Google của một nhân viên và đăng xuất mọi phiên của tài khoản đó. Trả false nếu chưa liên kết. */
export function unlinkGoogle(db: Db, staffId: string, actorId: string, ip?: string): boolean {
  const row = db.prepare('SELECT ba_user_id, email FROM spa_staff_login WHERE staff_id = ?').get(staffId) as
    | { ba_user_id: string; email: string }
    | undefined;
  if (!row) return false;
  db.transaction(() => {
    // Xoá ba_user kéo theo phiên, account và hàng liên kết (ON DELETE CASCADE).
    db.prepare('DELETE FROM ba_session WHERE "userId" = ?').run(row.ba_user_id);
    db.prepare('DELETE FROM spa_staff_login WHERE staff_id = ?').run(staffId);
    db.prepare('DELETE FROM ba_user WHERE "id" = ?').run(row.ba_user_id);
    audit(db, { entity: 'spa_staff', entityId: staffId, action: 'login_unlink', before: { provider: 'google', email: row.email }, actorId, ip });
  })();
  return true;
}
