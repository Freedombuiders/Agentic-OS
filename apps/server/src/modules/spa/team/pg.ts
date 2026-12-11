// Lenxy SMP — đội ngũ & phân quyền, bản Postgres (Kysely). CÙNG hợp đồng với repo.ts (SQLite):
// cùng tên hàm, cùng tham số (thay db bằng x: SpaExec), cùng DTO, cùng lỗi SpaTeamError.
// Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 4–5.
//
// Khác biệt có chủ ý so với repo.ts:
//   - createStaff / updateStaff KHÔNG đụng mật khẩu: bảng auth_passcodes ở SQLite của AIOS, không thể chung
//     transaction với Postgres. Phần đó do team/login.ts làm SAU khi transaction Postgres commit (có bù trừ).
//     Route luôn đi qua team/login.ts, không gọi thẳng hai hàm này.
//   - Cờ boolean (can_login, bookable, sensitive) đổi về 0/1 trong DTO để giống SQLite.
//   - Ngày (birthday, id_issued_at, joined_at) là cột date: chuỗi sai khuôn YYYY-MM-DD bị từ chối 422 thay vì
//     lưu nguyên văn như SQLite. joined_at bỏ trống = hôm nay (giờ VN), dạng "YYYY-MM-DD".
import { randomUUID } from 'node:crypto';
import { sql, type RawBuilder } from 'kysely';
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
import type { PgImpl } from '../db/bind.js';
import { isoVn, parseYmd, SPA_TZ, toIsoVn, ymd } from '../db/codec.js';
import { nextCodePg, type SpaExec } from '../db/pg.js';
import { auditPg } from '../db/shared-pg.js';
import { staffCode } from '../ids.js';
import type { SpaActor } from './actor.js';
import {
  GROUP_LABEL,
  OWNER_USER_ID,
  SpaTeamError,
  googleUsable,
  type GoogleGateResult,
  type GoogleStaffState,
  type StaffListResult,
  type StaffLoginState,
} from './repo.js';
import type { TeamOps } from './store.js';

type Row = Record<string, unknown>;
type StaffRoleRow = { id: string; name: string; kind: 'quan_tri' | 'nhan_vien' | 'khach_hang' };

const STAFF_TEXT_COLS = [
  'nickname', 'gender', 'id_number', 'id_issued_by', 'address', 'province', 'branch_id',
] as const;
const STAFF_DATE_COLS = ['birthday', 'id_issued_at'] as const;

/** Hôm nay theo giờ VN, "YYYY-MM-DD". */
const todayVn = (): string => toIsoVn(new Date()).slice(0, 10);

/** Cột của spa_staff trả ra đúng hình dạng SQLite (cờ 0/1, ngày "YYYY-MM-DD", thời điểm ISO +07:00). */
const STAFF_COLS_SQL: RawBuilder<unknown> = sql`s.id, s.code, s.user_id, s.full_name, s.nickname, s.phone, s.email,
  ${ymd('s.birthday')} AS birthday, s.gender, s.id_number, ${ymd('s.id_issued_at')} AS id_issued_at, s.id_issued_by,
  s.address, s.province, s.branch_id, s.hourly_rate, s.shift_rate,
  (CASE WHEN s.can_login THEN 1 ELSE 0 END)::int AS can_login,
  (CASE WHEN s.bookable THEN 1 ELSE 0 END)::int AS bookable,
  s.status, ${ymd('s.joined_at')} AS joined_at, s.legacy_id, ${isoVn('s.created_at')} AS created_at`;

/** Ngày lịch người dùng nhập; rỗng → null; sai khuôn → 422 (cột date của Postgres không nhận chuỗi tự do). */
function dateOrNull(v: unknown, field: string): string | null {
  if (v === null || v === undefined) return null;
  const r = parseYmd(String(v));
  if (!r.ok) throw new SpaTeamError('Ngày không hợp lệ (cần dạng YYYY-MM-DD).', 422, 'bad_date', field);
  return r.value;
}

async function rolesOfMany(x: SpaExec, staffIds: string[]): Promise<Map<string, StaffRoleRow[]>> {
  const out = new Map<string, StaffRoleRow[]>();
  if (!staffIds.length) return out;
  const rows = (
    await sql<StaffRoleRow & { staff_id: string }>`
      SELECT sr.staff_id, r.id, r.name, r.kind FROM spa_staff_role sr
      JOIN spa_role r ON r.id = sr.role_id
      WHERE sr.staff_id IN (${sql.join(staffIds)}) ORDER BY r.sort`.execute(x)
  ).rows;
  for (const r of rows) {
    const list = out.get(r.staff_id) ?? [];
    list.push({ id: r.id, name: r.name, kind: r.kind });
    out.set(r.staff_id, list);
  }
  return out;
}

async function toStaffMany(x: SpaExec, rows: Row[]): Promise<SpaStaff[]> {
  const ids = rows.map((r) => r.id as string);
  const roles = await rolesOfMany(x, ids);
  const logins = new Map<string, string>();
  if (ids.length) {
    const l = await x.selectFrom('spa_staff_login').select(['staff_id', 'email']).where('staff_id', 'in', ids).execute();
    for (const r of l) logins.set(r.staff_id, r.email);
  }
  return rows.map((r) => ({
    ...(r as unknown as SpaStaff),
    roles: roles.get(r.id as string) ?? [],
    has_login: !!r.user_id,
    google_email: logins.get(r.id as string) ?? null,
  }));
}

async function staffRow(x: SpaExec, id: string, lock = false): Promise<Row | undefined> {
  return (
    await sql<Row>`SELECT ${STAFF_COLS_SQL}, b.name AS branch_name FROM spa_staff s
      LEFT JOIN spa_branch b ON b.id = s.branch_id WHERE s.id = ${id} ${lock ? sql`FOR UPDATE OF s` : sql``}`.execute(x)
  ).rows[0];
}

async function checkRoleIds(x: SpaExec, ids: string[]): Promise<void> {
  const uniq = [...new Set(ids)];
  if (!uniq.length) throw new SpaTeamError('Chưa chọn chức vụ cho nhân viên.', 422, 'missing_role', 'role_ids');
  const found = await x.selectFrom('spa_role').select(['id', 'kind', 'status']).where('id', 'in', uniq).execute();
  if (found.length !== uniq.length) throw new SpaTeamError('Có chức vụ không tồn tại.', 422, 'bad_role', 'role_ids');
  if (found.some((r) => r.kind === 'khach_hang')) {
    throw new SpaTeamError('Nhóm khách hàng không dùng làm chức vụ nhân viên.', 422, 'bad_role', 'role_ids');
  }
}

async function aiosRole(x: SpaExec, roleIds: string[]): Promise<'admin' | 'member'> {
  if (!roleIds.length) return 'member';
  const r = await x
    .selectFrom('spa_role')
    .select((eb) => eb.fn.countAll<number>().as('n'))
    .where('kind', '=', 'quan_tri')
    .where('id', 'in', roleIds)
    .executeTakeFirstOrThrow();
  return Number(r.n) > 0 ? 'admin' : 'member';
}

async function roleIdsOf(x: SpaExec, staffId: string): Promise<string[]> {
  return (await x.selectFrom('spa_staff_role').select('role_id').where('staff_id', '=', staffId).execute()).map((r) => r.role_id);
}

async function assertUnique(x: SpaExec, phone: string, email: string, exceptId?: string): Promise<void> {
  const dupPhone = await x.selectFrom('spa_staff').select('id').where('phone', '=', phone).where('id', '<>', exceptId ?? '').executeTakeFirst();
  if (dupPhone) throw new SpaTeamError('Số điện thoại này đã có nhân viên dùng.', 409, 'conflict', 'phone');
  const dupMail = await x
    .selectFrom('spa_staff')
    .select('id')
    .where(sql<boolean>`lower(email) = lower(${email})`)
    .where('id', '<>', exceptId ?? '')
    .executeTakeFirst();
  if (dupMail) throw new SpaTeamError('Email này đã có nhân viên dùng.', 409, 'conflict', 'email');
}

/**
 * Hai request tạo/sửa nhân viên cùng lúc với cùng số điện thoại/email: bảng không có UNIQUE trên phone/email
 * (dữ liệu cũ có trùng), nên khoá tư vấn theo giá trị trước khi kiểm-rồi-ghi. Khoá tự nhả khi transaction xong.
 */
async function lockContact(x: SpaExec, phone: string, email: string): Promise<void> {
  const keys = [`spa_staff.phone:${phone}`, `spa_staff.email:${email.toLowerCase()}`].sort();
  for (const k of keys) await sql`SELECT pg_advisory_xact_lock(hashtext(${k}))`.execute(x);
}

// ---------- quyền nhạy cảm ----------

async function auditSensitiveUse(
  x: SpaExec,
  perm: string,
  entity: string,
  entityId: string,
  actorId: string,
  detail?: unknown,
  ip?: string,
): Promise<void> {
  const p = await x.selectFrom('spa_permission').select('sensitive').where('key', '=', perm).executeTakeFirst();
  if (!p?.sensitive) return;
  await auditPg(x, { entity, entityId, action: `perm:${perm}`, after: detail ?? { perm }, actorId, ip });
}

// ---------- nhân viên ----------

async function listStaff(
  x: SpaExec,
  q: { q?: string; role_id?: string; branch_id?: string; status?: string; can_login?: boolean; page: number; size: number },
): Promise<StaffListResult> {
  const where: RawBuilder<unknown>[] = [];
  if (q.q) {
    // SQLite LIKE không phân biệt hoa thường với chữ ASCII → ILIKE.
    const like = `%${q.q.trim()}%`;
    where.push(
      sql`(s.full_name ILIKE ${like} OR s.code ILIKE ${like} OR s.phone ILIKE ${like} OR s.email ILIKE ${like} OR COALESCE(s.nickname, '') ILIKE ${like})`,
    );
  }
  if (q.role_id) where.push(sql`EXISTS (SELECT 1 FROM spa_staff_role sr WHERE sr.staff_id = s.id AND sr.role_id = ${q.role_id})`);
  if (q.branch_id) where.push(sql`s.branch_id = ${q.branch_id}`);
  if (q.status) where.push(sql`s.status = ${q.status}`);
  if (q.can_login !== undefined) where.push(sql`s.can_login = ${q.can_login}`);
  const cond = where.length ? sql`WHERE ${sql.join(where, sql` AND `)}` : sql``;
  const total = (await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_staff s ${cond}`.execute(x)).rows[0]!.n;
  const rows = (
    await sql<Row>`SELECT ${STAFF_COLS_SQL}, b.name AS branch_name FROM spa_staff s
      LEFT JOIN spa_branch b ON b.id = s.branch_id ${cond}
      ORDER BY s.status = 'blocked', s.code
      LIMIT ${q.size} OFFSET ${(q.page - 1) * q.size}`.execute(x)
  ).rows;
  const coverage = (
    await sql<{ id: string; name: string; kind: string; staff_count: number }>`
      SELECT r.id, r.name, r.kind,
             (SELECT COUNT(*) FROM spa_staff_role sr JOIN spa_staff s2 ON s2.id = sr.staff_id
               WHERE sr.role_id = r.id AND s2.status = 'active') AS staff_count
        FROM spa_role r WHERE r.kind <> 'khach_hang' ORDER BY r.sort`.execute(x)
  ).rows;
  return { items: await toStaffMany(x, rows), total: Number(total), page: q.page, size: q.size, role_coverage: coverage };
}

async function getStaff(x: SpaExec, id: string): Promise<SpaStaffDetail> {
  const r = await staffRow(x, id);
  if (!r) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  const notes = (
    await sql<SpaStaffNote>`SELECT id, staff_id, body, created_by, ${isoVn('created_at')} AS created_at
      FROM spa_staff_note WHERE staff_id = ${id} ORDER BY created_at DESC LIMIT 50`.execute(x)
  ).rows;
  const [staff] = await toStaffMany(x, [r]);
  return { ...staff!, notes };
}

async function addNote(x: SpaExec, staffId: string, body: string, actorId: string): Promise<SpaStaffNote> {
  const row = { id: randomUUID(), staff_id: staffId, body: body.trim(), created_by: actorId };
  const at = new Date();
  await x.insertInto('spa_staff_note').values({ ...row, created_at: at.toISOString() }).execute();
  return { ...row, created_at: toIsoVn(at) };
}

/** Phần spa của việc tạo nhân viên. Mật khẩu: team/login.ts (sau commit). */
async function createStaff(x: SpaExec, input: SpaStaffInputParsed, actorId: string, ip?: string): Promise<SpaStaffDetail> {
  await checkRoleIds(x, input.role_ids);
  const phone = spaNormPhone(input.phone);
  const email = input.email.trim();
  await lockContact(x, phone, email);
  await assertUnique(x, phone, email);
  const id = randomUUID();
  const code = await nextCodePg(x, 'staff', staffCode);
  const rec = input as Record<string, unknown>;
  await x
    .insertInto('spa_staff')
    .values({
      id,
      code,
      user_id: null,
      full_name: input.full_name,
      phone,
      email,
      ...Object.fromEntries(STAFF_TEXT_COLS.map((k) => [k, (rec[k] as string | undefined) ?? null])),
      birthday: dateOrNull(input.birthday, 'birthday'),
      id_issued_at: dateOrNull(input.id_issued_at, 'id_issued_at'),
      hourly_rate: input.hourly_rate ?? null,
      shift_rate: input.shift_rate ?? null,
      can_login: input.can_login !== false,
      bookable: input.bookable !== false,
      status: input.status ?? 'active',
      joined_at: input.joined_at ? (dateOrNull(input.joined_at, 'joined_at') ?? todayVn()) : todayVn(),
    })
    .execute();
  for (const rid of [...new Set(input.role_ids)]) await x.insertInto('spa_staff_role').values({ staff_id: id, role_id: rid }).execute();
  if (input.note) await addNote(x, id, input.note, actorId);
  await auditPg(x, {
    entity: 'spa_staff',
    entityId: id,
    action: 'create',
    // Không bao giờ ghi mật khẩu vào nhật ký.
    after: { code, full_name: input.full_name, phone, email, role_ids: input.role_ids, can_login: input.can_login !== false },
    actorId,
    ip,
  });
  return getStaff(x, id);
}

/** Phần spa của việc sửa nhân viên. Đổi mật khẩu / đồng bộ tài khoản đăng nhập: team/login.ts. */
async function updateStaff(x: SpaExec, id: string, patch: Record<string, unknown>, actorId: string, ip?: string): Promise<SpaStaffDetail> {
  const before = await staffRow(x, id, true);
  if (!before) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  const roleIds = Array.isArray(patch.role_ids) ? [...new Set(patch.role_ids as string[])] : null;
  if (roleIds) await checkRoleIds(x, roleIds);
  const phone = patch.phone === undefined ? (before.phone as string) : spaNormPhone(String(patch.phone));
  const email = patch.email === undefined ? (before.email as string) : String(patch.email).trim();
  await lockContact(x, phone, email);
  await assertUnique(x, phone, email, id);

  const set: Record<string, unknown> = {};
  if (patch.full_name !== undefined) set.full_name = String(patch.full_name).trim();
  if (patch.phone !== undefined) set.phone = phone;
  if (patch.email !== undefined) set.email = email;
  for (const col of STAFF_TEXT_COLS) if (patch[col] !== undefined) set[col] = patch[col] ?? null;
  for (const col of STAFF_DATE_COLS) if (patch[col] !== undefined) set[col] = dateOrNull(patch[col], col);
  for (const col of ['hourly_rate', 'shift_rate'] as const) if (patch[col] !== undefined) set[col] = patch[col] ?? null;
  if (patch.can_login !== undefined) set.can_login = !!patch.can_login;
  if (patch.bookable !== undefined) set.bookable = !!patch.bookable;
  if (patch.status !== undefined) set.status = String(patch.status);
  if (patch.joined_at !== undefined && patch.joined_at) set.joined_at = dateOrNull(patch.joined_at, 'joined_at');

  if (Object.keys(set).length) await x.updateTable('spa_staff').set(set).where('id', '=', id).execute();
  if (roleIds) {
    await x.deleteFrom('spa_staff_role').where('staff_id', '=', id).execute();
    for (const rid of roleIds) await x.insertInto('spa_staff_role').values({ staff_id: id, role_id: rid }).execute();
  }
  if (patch.note) await addNote(x, id, String(patch.note), actorId);
  const effRoles = roleIds ?? (await roleIdsOf(x, id));
  const after = (await staffRow(x, id))!;
  delete after.branch_name;
  delete before.branch_name;
  await auditPg(x, {
    entity: 'spa_staff',
    entityId: id,
    action: 'update',
    before: { ...before, user_id: undefined },
    after: { ...after, user_id: undefined, role_ids: effRoles, password_changed: !!patch.password },
    actorId,
    ip,
  });
  return getStaff(x, id);
}

// ---------- hoa hồng của nhân viên ----------

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** Mốc đầu kỳ: ngày → 00:00 giờ VN; chuỗi ISO → dùng thẳng. */
const fromBound = (v: string): RawBuilder<unknown> =>
  YMD.test(v) ? sql`((${v}::date)::timestamp AT TIME ZONE ${sql.lit(SPA_TZ)})` : sql`${v}::timestamptz`;

async function staffCommissions(x: SpaExec, staffId: string, q: SpaStaffCommissionQueryParsed): Promise<SpaStaffCommissionResult> {
  const s = await x.selectFrom('spa_staff').select(['id', 'code', 'full_name']).where('id', '=', staffId).executeTakeFirst();
  if (!s) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  const period = { from: q.from ?? null, to: q.to ?? null };
  const where: RawBuilder<unknown>[] = [sql`c.staff_id = ${staffId}`];
  if (q.from) where.push(sql`o.ordered_at >= ${fromBound(q.from)}`);
  if (q.to) {
    // Khoảng nửa mở [from, to + 1 ngày) theo giờ VN.
    where.push(
      YMD.test(q.to)
        ? sql`o.ordered_at < (((${q.to}::date) + 1)::timestamp AT TIME ZONE ${sql.lit(SPA_TZ)})`
        : sql`o.ordered_at <= ${q.to}::timestamptz`,
    );
  }
  if (q.state === 'paid') where.push(sql`c.paid_at IS NOT NULL`);
  if (q.state === 'unpaid') where.push(sql`c.paid_at IS NULL`);
  const from = sql`FROM spa_commission c
      JOIN spa_order o ON o.id = c.order_id
      LEFT JOIN spa_order_line l ON l.id = c.line_id
      LEFT JOIN spa_customer cus ON cus.id = o.customer_id
      WHERE ${sql.join(where, sql` AND `)} AND o.status <> 'huy'`;
  const agg = (
    await sql<{ count: number; revenue: number; amount: number; paid: number; unpaid: number }>`
      SELECT COUNT(*) AS count, COALESCE(SUM(c.revenue), 0) AS revenue, COALESCE(SUM(c.amount), 0) AS amount,
             COALESCE(SUM(CASE WHEN c.paid_at IS NOT NULL THEN c.amount ELSE 0 END), 0) AS paid,
             COALESCE(SUM(CASE WHEN c.paid_at IS NULL THEN c.amount ELSE 0 END), 0) AS unpaid
      ${from}`.execute(x)
  ).rows[0]!;
  const items = (
    await sql<SpaStaffCommissionRow>`
      SELECT c.id, c.order_id, o.code AS order_code, c.line_id, l.name_snapshot AS line_name, cus.full_name AS customer_name,
             c.role, c.basis, c.rate, c.revenue, c.amount, ${isoVn('c.paid_at')} AS paid_at, ${isoVn('o.ordered_at')} AS ordered_at
      ${from}
      ORDER BY o.ordered_at DESC LIMIT ${q.size} OFFSET ${(q.page - 1) * q.size}`.execute(x)
  ).rows;
  const total = {
    count: Number(agg.count),
    revenue: Number(agg.revenue),
    amount: Number(agg.amount),
    paid: Number(agg.paid),
    unpaid: Number(agg.unpaid),
  };
  return { staff: s, period, total, items, page: q.page, size: q.size, partial: false };
}

/** Chốt trả hoa hồng. Khoá các dòng hoa hồng trước khi đọc trạng thái để hai lần chốt cùng lúc không trả trùng. */
async function payCommissions(
  x: SpaExec,
  staffId: string,
  input: { commission_ids: string[]; paid_at?: string; note?: string },
  actorId: string,
  ip?: string,
): Promise<{ paid: number; amount: number; paid_at: string }> {
  const s = await x.selectFrom('spa_staff').select('id').where('id', '=', staffId).executeTakeFirst();
  if (!s) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  const ids = [...new Set(input.commission_ids)];
  const at = input.paid_at || new Date().toISOString();
  const rows = await x
    .selectFrom('spa_commission')
    .select(['id', 'amount', 'paid_at'])
    .where('staff_id', '=', staffId)
    .where('id', 'in', ids)
    .orderBy('id')
    .forUpdate()
    .execute();
  if (rows.length !== ids.length) throw new SpaTeamError('Có dòng hoa hồng không thuộc nhân viên này.', 422, 'bad_commission');
  const todo = rows.filter((r) => !r.paid_at);
  if (todo.length) {
    await x
      .updateTable('spa_commission')
      .set({ paid_at: at })
      .where('id', 'in', todo.map((r) => r.id))
      .where('paid_at', 'is', null)
      .execute();
  }
  const amount = todo.reduce((a, r) => a + Number(r.amount), 0);
  await auditPg(x, {
    entity: 'spa_staff',
    entityId: staffId,
    action: 'commission_pay',
    before: { already_paid: rows.filter((r) => r.paid_at).map((r) => r.id) },
    after: { ids: todo.map((r) => r.id), amount, paid_at: at, note: input.note ?? null },
    actorId,
    ip,
  });
  return { paid: todo.length, amount, paid_at: at };
}

// ---------- nhóm quyền ----------

async function listRoles(x: SpaExec): Promise<SpaRole[]> {
  return (
    await sql<SpaRole>`SELECT r.id, r.name, r.kind, r.status, r.sort,
        (SELECT COUNT(*) FROM spa_role_permission rp WHERE rp.role_id = r.id) AS perm_count,
        (SELECT COUNT(*) FROM spa_staff_role sr WHERE sr.role_id = r.id) AS staff_count
      FROM spa_role r ORDER BY r.sort, r.name`.execute(x)
  ).rows;
}

async function getRole(x: SpaExec, id: string): Promise<SpaRole> {
  const r = (await listRoles(x)).find((v) => v.id === id);
  if (!r) throw new SpaTeamError('Không tìm thấy nhóm quyền.', 404, 'not_found');
  return r;
}

async function createRole(
  x: SpaExec,
  input: { name: string; kind: string; status?: string; sort?: number },
  actorId: string,
  ip?: string,
): Promise<SpaRole> {
  const id = `role_${randomUUID().slice(0, 8)}`;
  const sort =
    input.sort ?? Number((await sql<{ n: number }>`SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM spa_role`.execute(x)).rows[0]!.n);
  await x.insertInto('spa_role').values({ id, name: input.name.trim(), kind: input.kind, status: input.status ?? 'active', sort }).execute();
  await auditPg(x, { entity: 'spa_role', entityId: id, action: 'create', after: { name: input.name, kind: input.kind }, actorId, ip });
  return getRole(x, id);
}

async function updateRole(x: SpaExec, id: string, patch: Record<string, unknown>, actorId: string, ip?: string): Promise<SpaRole> {
  const before = await x.selectFrom('spa_role').selectAll().where('id', '=', id).forUpdate().executeTakeFirst();
  if (!before) throw new SpaTeamError('Không tìm thấy nhóm quyền.', 404, 'not_found');
  const set: Record<string, unknown> = {};
  if (patch.name !== undefined) set.name = String(patch.name).trim();
  if (patch.kind !== undefined) set.kind = String(patch.kind);
  if (patch.status !== undefined) set.status = String(patch.status);
  if (patch.sort !== undefined) set.sort = Number(patch.sort);
  if (!Object.keys(set).length) return getRole(x, id);
  await x.updateTable('spa_role').set(set).where('id', '=', id).execute();
  const after = await x.selectFrom('spa_role').selectAll().where('id', '=', id).executeTakeFirst();
  await auditPg(x, { entity: 'spa_role', entityId: id, action: 'update', before, after, actorId, ip });
  return getRole(x, id);
}

// ---------- cây quyền ----------

async function permissionTree(x: SpaExec): Promise<SpaPermissionTree> {
  const perms = (
    await sql<SpaPermission>`SELECT key, group_key, label, (CASE WHEN sensitive THEN 1 ELSE 0 END)::int AS sensitive, sort
      FROM spa_permission ORDER BY sort, key`.execute(x)
  ).rows;
  const groups: SpaPermGroup[] = [];
  for (const p of perms) {
    let g = groups.find((v) => v.key === p.group_key);
    if (!g) {
      const meta = GROUP_LABEL[p.group_key] ?? { label: p.group_key, hint: '' };
      g = { key: p.group_key, label: meta.label, hint: meta.hint, items: [], sensitive_count: 0 };
      groups.push(g);
    }
    g.items.push(p);
    if (p.sensitive === 1) g.sensitive_count += 1;
  }
  const matrix: Record<string, string[]> = {};
  // Không ORDER BY ở bản SQLite (thứ tự chèn); ở đây sắp theo thứ tự quyền để ổn định giữa các lần gọi.
  const rp = (
    await sql<{ role_id: string; perm_key: string }>`SELECT rp.role_id, rp.perm_key FROM spa_role_permission rp
      JOIN spa_permission p ON p.key = rp.perm_key ORDER BY rp.role_id, p.sort, p.key`.execute(x)
  ).rows;
  for (const r of rp) (matrix[r.role_id] ??= []).push(r.perm_key);
  return { groups, total: perms.length, sensitive: perms.filter((p) => p.sensitive === 1), roles: await listRoles(x), matrix };
}

async function rolePermissions(x: SpaExec, roleId: string): Promise<string[]> {
  await getRole(x, roleId);
  return (await x.selectFrom('spa_role_permission').select('perm_key').where('role_id', '=', roleId).execute()).map((r) => r.perm_key);
}

/** PUT /roles/:id/permissions — khoá hàng nhóm quyền để hai lần lưu cùng lúc không trộn danh sách. */
async function setRolePermissions(x: SpaExec, roleId: string, keys: string[], actorId: string, ip?: string): Promise<SpaRolePermissionsResult> {
  const locked = await x.selectFrom('spa_role').select(['id', 'name']).where('id', '=', roleId).forUpdate().executeTakeFirst();
  if (!locked) throw new SpaTeamError('Không tìm thấy nhóm quyền.', 404, 'not_found');
  const want = [...new Set(keys)];
  if (want.length) {
    const known = await x.selectFrom('spa_permission').select('key').where('key', 'in', want).execute();
    if (known.length !== want.length) {
      const miss = want.filter((k) => !known.some((v) => v.key === k));
      throw new SpaTeamError(`Khoá quyền không có thật: ${miss.join(', ')}`, 422, 'bad_perm', 'keys');
    }
  }
  const current = await rolePermissions(x, roleId);
  const added = want.filter((k) => !current.includes(k));
  const removed = current.filter((k) => !want.includes(k));
  const affected = Number(
    (
      await x
        .selectFrom('spa_staff_role')
        .select((eb) => eb.fn.countAll<number>().as('n'))
        .where('role_id', '=', roleId)
        .executeTakeFirstOrThrow()
    ).n,
  );
  if (added.length || removed.length) {
    await x.deleteFrom('spa_role_permission').where('role_id', '=', roleId).execute();
    if (want.length) await x.insertInto('spa_role_permission').values(want.map((k) => ({ role_id: roleId, perm_key: k }))).execute();
    await auditPg(x, {
      entity: 'spa_role',
      entityId: roleId,
      action: 'grant',
      before: { keys: current },
      after: { keys: want, added, removed, affected_staff: affected, role_name: locked.name },
      actorId,
      ip,
    });
  }
  return { role: await getRole(x, roleId), keys: want, added, removed, affected_staff: affected };
}

// ---------- dựng actor ----------

async function permsOfStaff(x: SpaExec, staffId: string): Promise<Set<string>> {
  const rows = (
    await sql<{ k: string }>`SELECT DISTINCT rp.perm_key AS k
        FROM spa_staff_role sr
        JOIN spa_role r ON r.id = sr.role_id AND r.status = 'active'
        JOIN spa_role_permission rp ON rp.role_id = sr.role_id
       WHERE sr.staff_id = ${staffId}`.execute(x)
  ).rows;
  return new Set(rows.map((r) => r.k));
}

async function actorForStaff(x: SpaExec, staffId: string): Promise<SpaActor | null> {
  const s = await x
    .selectFrom('spa_staff')
    .select(['id', 'code', 'full_name', 'branch_id', 'status', 'can_login'])
    .where('id', '=', staffId)
    .executeTakeFirst();
  // Cột boolean: so thẳng, không `=== 1` như SQLite.
  if (!s || s.status !== 'active' || !s.can_login) return null;
  const roleIds = await roleIdsOf(x, s.id);
  return {
    id: s.id,
    staffId: s.id,
    code: s.code,
    fullName: s.full_name,
    branchId: s.branch_id,
    roleIds,
    perms: await permsOfStaff(x, s.id),
    isAdmin: (await aiosRole(x, roleIds)) === 'admin',
  };
}

async function staffIdByUserId(x: SpaExec, userId: string): Promise<string | null> {
  return (await x.selectFrom('spa_staff').select('id').where('user_id', '=', userId).executeTakeFirst())?.id ?? null;
}

async function staffIdByEmail(x: SpaExec, email: string): Promise<string | null> {
  return (await x.selectFrom('spa_staff').select('id').where(sql<boolean>`lower(email) = lower(${email})`).executeTakeFirst())?.id ?? null;
}

async function staffIdByRef(x: SpaExec, ref: string): Promise<string | null> {
  return (await x.selectFrom('spa_staff').select('id').where((eb) => eb.or([eb('id', '=', ref), eb('code', '=', ref)])).executeTakeFirst())?.id ?? null;
}

/** Như repo.staffUserIdByLogin: mã NV / SĐT / email → user_id `passcode:<id>` của đúng một nhân viên dùng được. */
async function staffUserIdByLogin(x: SpaExec, login: string): Promise<string | null> {
  const v = login.trim();
  if (!v) return null;
  const n = spaNormPhone(v);
  const phone = /^0\d{8,10}$/.test(n) ? n : '';
  const rows = (
    await sql<{ id: string; user_id: string }>`SELECT id, user_id FROM spa_staff
      WHERE status = 'active' AND can_login AND user_id LIKE 'passcode:%'
        AND (lower(code) = lower(${v}) OR (${phone} <> '' AND phone = ${phone}) OR (email <> '' AND lower(email) = lower(${v})))`.execute(x)
  ).rows;
  return rows.length === 1 ? rows[0]!.user_id : null;
}

/** Hồ sơ "Chủ máy". Khoá tư vấn để hai request đầu tiên cùng lúc không tạo hai hồ sơ. */
async function ensureOwnerStaff(x: SpaExec): Promise<string> {
  const found = await staffIdByUserId(x, OWNER_USER_ID);
  if (found) return found;
  await sql`SELECT pg_advisory_xact_lock(hashtext('spa_staff.owner'))`.execute(x);
  const again = await staffIdByUserId(x, OWNER_USER_ID);
  if (again) return again;
  const id = randomUUID();
  const code = await nextCodePg(x, 'staff', staffCode);
  await x
    .insertInto('spa_staff')
    .values({ id, code, user_id: OWNER_USER_ID, full_name: 'Chủ máy', phone: '', email: '', joined_at: todayVn(), bookable: false })
    .execute();
  await x.insertInto('spa_staff_role').values({ staff_id: id, role_id: 'role_admin' }).execute();
  await auditPg(x, { entity: 'spa_staff', entityId: id, action: 'create', after: { code, user_id: OWNER_USER_ID, role: 'role_admin' }, actorId: id });
  return id;
}

// ---------- tài khoản đăng nhập ----------

async function staffLoginState(x: SpaExec, staffId: string): Promise<StaffLoginState | null> {
  const s = await x
    .selectFrom('spa_staff')
    .select(['id', 'full_name', 'user_id', 'can_login', 'status'])
    .where('id', '=', staffId)
    .executeTakeFirst();
  if (!s) return null;
  return {
    id: s.id,
    full_name: s.full_name,
    user_id: s.user_id ?? null,
    enabled: !!s.can_login && s.status === 'active',
    aios_role: await aiosRole(x, await roleIdsOf(x, staffId)),
  };
}

async function setStaffUserId(x: SpaExec, staffId: string, userId: string | null, actorId: string, ip?: string): Promise<void> {
  const r = await x.updateTable('spa_staff').set({ user_id: userId }).where('id', '=', staffId).executeTakeFirst();
  if (Number(r.numUpdatedRows) !== 1) throw new SpaTeamError('Không tìm thấy nhân viên.', 404, 'not_found');
  await auditPg(x, { entity: 'spa_staff', entityId: staffId, action: 'login_set', after: { has_login: !!userId }, actorId, ip });
}

async function discardNewStaff(x: SpaExec, staffId: string, actorId: string, ip?: string): Promise<boolean> {
  const r = await x.deleteFrom('spa_staff').where('id', '=', staffId).where('user_id', 'is', null).executeTakeFirst();
  if (Number(r.numDeletedRows) !== 1) return false;
  await auditPg(x, { entity: 'spa_staff', entityId: staffId, action: 'create_undo', after: { reason: 'login_failed' }, actorId, ip });
  return true;
}

// ---------- đăng nhập Google ----------

const asState = (r: { id: string; status: string; can_login: boolean }): GoogleStaffState => ({
  id: r.id,
  status: r.status,
  can_login: r.can_login ? 1 : 0,
});

async function googleEligibleStaff(x: SpaExec, email: string): Promise<GoogleStaffState | null> {
  const rows = (
    await sql<{ id: string; status: string; can_login: boolean }>`SELECT s.id, s.status, s.can_login FROM spa_staff s
      WHERE lower(s.email) = lower(${email}) AND s.email <> ''
        AND NOT EXISTS (SELECT 1 FROM spa_staff_login l WHERE l.staff_id = s.id)`.execute(x)
  ).rows.map(asState);
  const ok = rows.filter(googleUsable);
  return ok.length === 1 ? ok[0]! : null;
}

async function googleLinkedStaff(x: SpaExec, baUserId: string): Promise<GoogleStaffState | null> {
  const r = (
    await sql<{ id: string; status: string; can_login: boolean }>`SELECT s.id, s.status, s.can_login
      FROM spa_staff_login l JOIN spa_staff s ON s.id = l.staff_id WHERE l.ba_user_id = ${baUserId}`.execute(x)
  ).rows[0];
  return r ? asState(r) : null;
}

async function gateGoogleSession(x: SpaExec, baUserId: string, ip?: string | null): Promise<GoogleGateResult> {
  const u = await x.selectFrom('ba_user').select(['id', 'email', 'emailVerified']).where('id', '=', baUserId).executeTakeFirst();
  if (!u) return { ok: false, code: 'not_staff', message: 'Không tìm thấy tài khoản.' };
  // Các phiên đầu tiên của CÙNG một tài khoản Google chạy nối tiếp. Không khoá thì có kẽ hở: phiên B thấy "chưa liên kết",
  // phiên A commit liên kết, B tìm "nhân viên chưa liên kết theo email" → hết → trả not_staff dù đăng nhập hợp lệ.
  await sql`SELECT pg_advisory_xact_lock(hashtext(${`spa_google_gate:${u.id}`}))`.execute(x);
  let staff = await googleLinkedStaff(x, u.id);
  if (!staff) {
    if (!u.emailVerified) return { ok: false, code: 'email_unverified', message: 'Email Google chưa được xác minh.' };
    const found = await googleEligibleStaff(x, u.email);
    if (!found) return { ok: false, code: 'not_staff', message: 'Email này không thuộc nhân viên nào được phép đăng nhập.' };
    // Hai tài khoản Google khác nhau cùng nhắm một nhân viên: hàng thứ hai bỏ qua rồi đọc lại liên kết đã có.
    const ins = await x
      .insertInto('spa_staff_login')
      .values({ staff_id: found.id, ba_user_id: u.id, provider: 'google', email: u.email })
      .onConflict((oc) => oc.doNothing())
      .returning('staff_id')
      .executeTakeFirst();
    if (ins) {
      await auditPg(x, { entity: 'spa_staff', entityId: found.id, action: 'login_link', after: { provider: 'google', email: u.email }, actorId: found.id, ip: ip ?? undefined });
      staff = found;
    } else {
      staff = await googleLinkedStaff(x, u.id);
      if (!staff) return { ok: false, code: 'not_staff', message: 'Email này không thuộc nhân viên nào được phép đăng nhập.' };
    }
  }
  if (!googleUsable(staff)) return { ok: false, code: 'staff_blocked', message: 'Nhân viên đã bị khoá hoặc không được phép đăng nhập.' };
  await sql`UPDATE spa_staff_login SET last_login_at = now() WHERE staff_id = ${staff.id}`.execute(x);
  return { ok: true, staffId: staff.id };
}

async function unlinkGoogle(x: SpaExec, staffId: string, actorId: string, ip?: string): Promise<boolean> {
  const row = await x.selectFrom('spa_staff_login').select(['ba_user_id', 'email']).where('staff_id', '=', staffId).forUpdate().executeTakeFirst();
  if (!row) return false;
  await x.deleteFrom('ba_session').where('userId', '=', row.ba_user_id).execute();
  await x.deleteFrom('spa_staff_login').where('staff_id', '=', staffId).execute();
  await x.deleteFrom('ba_user').where('id', '=', row.ba_user_id).execute();
  await auditPg(x, { entity: 'spa_staff', entityId: staffId, action: 'login_unlink', before: { provider: 'google', email: row.email }, actorId, ip });
  return true;
}

export const teamPgImpl: PgImpl<TeamOps> = {
  listStaff,
  getStaff,
  createStaff,
  updateStaff,
  addNote,
  staffCommissions,
  payCommissions,
  auditSensitiveUse,
  listRoles,
  getRole,
  createRole,
  updateRole,
  permissionTree,
  rolePermissions,
  setRolePermissions,
  permsOfStaff,
  actorForStaff,
  staffIdByUserId,
  staffIdByEmail,
  staffIdByRef,
  staffUserIdByLogin,
  ensureOwnerStaff,
  staffLoginState,
  setStaffUserId,
  discardNewStaff,
  googleEligibleStaff,
  googleLinkedStaff,
  gateGoogleSession,
  unlinkGoogle,
};
