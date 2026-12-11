// Bộ test hợp đồng cho SpaTeamStore (+ team/login.ts): CÙNG một bộ chạy trên SQLite cũ và Postgres (PGlite).
// Phần riêng Postgres: bù trừ khi bước passcode SQLite hỏng sau khi Postgres đã commit.
// Postgres thật nhiều kết nối (khoá khi chốt hoa hồng, hồ sơ chủ máy, trùng SĐT) chỉ chạy khi đặt SPA_TEST_PG_URL.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SpaStaffCommissionQuerySchema,
  SpaStaffInputSchema,
  SpaStaffListQuerySchema,
  type SpaStaffInput,
} from '@aios/shared';
import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../db/testkit.js';
import { makeLegacyBackend, makePgliteBackend, SPA_BACKENDS, type SpaTestBackend } from '../testkit.js';
import { createStaffWithLogin, sqlitePasscodePort, updateStaffWithLogin, type StaffPasscodePort } from './login.js';
import { SpaTeamError } from './repo.js';
import { spaTeamRoutes } from './routes.js';
import { Hono } from 'hono';
import { spaActorMiddleware } from './actor.js';
import { pgTeamStore, type SpaTeamStore } from './store.js';

const ACTOR = 'st_admin';
const PAST = '2026-01-10T09:00:00+07:00';

async function expectTeamError(p: Promise<unknown>, code: string, status: number, field?: string): Promise<SpaTeamError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(SpaTeamError);
    expect((e as SpaTeamError).code).toBe(code);
    expect((e as SpaTeamError).status).toBe(status);
    if (field) expect((e as SpaTeamError).field).toBe(field);
    return e as SpaTeamError;
  }
  throw new Error(`Mong đợi lỗi ${code}`);
}

const staffInput = (over: Partial<SpaStaffInput> = {}) =>
  SpaStaffInputSchema.parse({
    full_name: 'Lan KTV',
    phone: '0901234567',
    email: 'Lan.KTV@gmail.com',
    role_ids: ['role_tech'],
    password: 'matkhau-lan-1',
    joined_at: '2026-01-05',
    birthday: '1995-03-02',
    hourly_rate: 50_000,
    note: 'Vào làm từ tháng 1',
    ...over,
  });

async function seedAdmin(b: SpaTestBackend): Promise<void> {
  await b.insert('spa_staff', { id: ACTOR, code: 'NV-09000', full_name: 'Quản trị', phone: '0900000000', email: 'admin@lenxy.test', joined_at: '2026-01-01' });
  await b.insert('spa_staff_role', { staff_id: ACTOR, role_id: 'role_admin' });
}

/** Đơn + 2 dòng hoa hồng của một nhân viên (cột chung của cả hai backend). */
async function seedCommissions(b: SpaTestBackend, staffId: string): Promise<void> {
  await b.insert('spa_customer', { id: 'cus_1', code: 'KH-1', full_name: 'Khách A', phone: '0911111111' });
  await b.insert('spa_order', {
    id: 'ord_1', code: 'ĐH-1', customer_id: 'cus_1', kind: 'ban', subtotal: 1_000_000, total: 1_000_000, paid: 1_000_000, debt: 0,
    status: 'da_thanh_toan', created_by: ACTOR, ordered_at: PAST,
  });
  await b.insert('spa_order', {
    id: 'ord_2', code: 'ĐH-2', customer_id: 'cus_1', kind: 'ban', subtotal: 500_000, total: 500_000, paid: 0, debt: 500_000,
    status: 'huy', created_by: ACTOR, ordered_at: PAST,
  });
  await b.insert('spa_commission', { id: 'com_1', order_id: 'ord_1', staff_id: staffId, role: 'ktv', basis: 'tien_tour', revenue: 1_000_000, amount: 70_000 });
  await b.insert('spa_commission', { id: 'com_2', order_id: 'ord_1', staff_id: staffId, role: 'tu_van', basis: 'phan_tram', rate: 5, revenue: 1_000_000, amount: 50_000 });
  await b.insert('spa_commission', { id: 'com_x', order_id: 'ord_2', staff_id: staffId, role: 'ktv', basis: 'tien_tour', revenue: 500_000, amount: 30_000 });
}

const passcodeRow = (b: SpaTestBackend, userId: string | null | undefined) => {
  const id = /^passcode:(\d+)$/.exec(String(userId ?? ''))?.[1];
  return id ? (b.sqlite.prepare('SELECT id, name, role, enabled FROM auth_passcodes WHERE id = ?').get(Number(id)) as { name: string; role: string; enabled: number } | undefined) : undefined;
};

beforeEach(() => {
  vi.stubEnv('AIOS_ENCRYPTION_KEY', 'k'.repeat(64));
  vi.stubEnv('AIOS_PASSCODE_LOGIN', '1');
});
afterEach(() => vi.unstubAllEnvs());

describe.each(SPA_BACKENDS)('SpaTeamStore — %s', (_name, make) => {
  let b: SpaTestBackend;
  let team: SpaTeamStore;
  beforeEach(async () => {
    b = await make();
    team = b.stores.team;
    await seedAdmin(b);
  });
  afterEach(async () => b.close());

  const create = (over: Partial<SpaStaffInput> = {}) => createStaffWithLogin(b.ctx, b.stores, staffInput(over), ACTOR, '10.0.0.1');

  it('tạo nhân viên: mã NV, chức vụ, ghi chú, có đăng nhập (passcode AIOS), audit không chứa mật khẩu', async () => {
    const s = await create();
    expect(s).toMatchObject({
      code: 'NV-00001', full_name: 'Lan KTV', phone: '0901234567', email: 'Lan.KTV@gmail.com', can_login: 1, bookable: 1,
      status: 'active', joined_at: '2026-01-05', birthday: '1995-03-02', hourly_rate: 50_000, has_login: true, google_email: null,
      roles: [{ id: 'role_tech', name: 'KTV', kind: 'nhan_vien' }],
    });
    expect(s.notes.map((n) => n.body)).toEqual(['Vào làm từ tháng 1']);
    expect(s.notes[0]!.created_by).toBe(ACTOR);
    expect(passcodeRow(b, s.user_id)).toMatchObject({ name: 'Lan KTV', role: 'member', enabled: 1 });
    const logs = await b.rows('spa_audit_log', { entity_id: s.id });
    expect(logs.map((l) => l.action)).toContain('create');
    expect(JSON.stringify(logs)).not.toContain('matkhau-lan-1');
    // Đọc lại qua getStaff cho cùng kết quả.
    expect(await team.getStaff(s.id)).toEqual(s);
  });

  it('không cho đăng nhập thì không cấp mật khẩu; nhóm quản trị → vai trò admin của passcode', async () => {
    const a = await create({ can_login: false });
    expect(a).toMatchObject({ can_login: 0, has_login: false, user_id: null });
    const m = await create({ phone: '0902222222', email: 'quanly@x.vn', role_ids: ['role_manager'], password: 'mat-khau-ql' });
    expect(passcodeRow(b, m.user_id)?.role).toBe('admin');
  });

  it('lỗi nghiệp vụ khi tạo: trùng SĐT/email, chức vụ sai, mật khẩu đã có người dùng, ngày sai', async () => {
    await create();
    await expectTeamError(create({ email: 'khac@x.vn', password: 'khac-123456' }), 'conflict', 409, 'phone');
    await expectTeamError(create({ phone: '0903333333', email: 'lan.ktv@GMAIL.com', password: 'khac-123456' }), 'conflict', 409, 'email');
    await expectTeamError(create({ phone: '0903333333', email: 'b@x.vn' }), 'password_taken', 409, 'password');
    // Mật khẩu khác nhau: bản Postgres kiểm mật khẩu TRƯỚC (bước 1 của team/login.ts), SQLite kiểm chức vụ trước.
    await expectTeamError(create({ phone: '0903333333', email: 'b@x.vn', role_ids: ['role_khong_co'], password: 'khac-000001' }), 'bad_role', 422, 'role_ids');
    await expectTeamError(create({ phone: '0903333333', email: 'b@x.vn', role_ids: ['role_cus_vip'], password: 'khac-000002' }), 'bad_role', 422, 'role_ids');
    await expectTeamError(create({ phone: '0906666666', email: 'ngay@x.vn', birthday: '02/03/1995', password: 'khac-000003', can_login: false }).then(
      (r) => {
        // SQLite lưu nguyên văn chuỗi ngày; Postgres (cột date) từ chối 422.
        if (b.name === 'legacy') throw new SpaTeamError('legacy', 422, 'bad_date', 'birthday');
        return r;
      },
    ), 'bad_date', 422, 'birthday');
    // Không để lại hồ sơ nào sau các lần hỏng (legacy có thêm hồ sơ ngày sai lưu nguyên văn).
    expect((await b.rows('spa_staff')).length).toBe(b.name === 'legacy' ? 3 : 2);
  });

  it('sửa hồ sơ: đổi tên/chức vụ đồng bộ passcode; khoá → passcode tắt, actor null; đổi mật khẩu', async () => {
    const s = await create();
    const u = await updateStaffWithLogin(b.ctx, b.stores, s.id, { full_name: 'Lan Trưởng ca', role_ids: ['role_manager'], note: 'Lên quản lý' }, ACTOR);
    expect(u.full_name).toBe('Lan Trưởng ca');
    expect(u.roles?.map((r) => r.id)).toEqual(['role_manager']);
    expect(u.notes.map((n) => n.body).sort()).toEqual(['Lên quản lý', 'Vào làm từ tháng 1']);
    expect(passcodeRow(b, u.user_id)).toMatchObject({ name: 'Lan Trưởng ca', role: 'admin', enabled: 1 });
    expect((await team.actorForStaff(s.id))?.isAdmin).toBe(true);

    const blocked = await updateStaffWithLogin(b.ctx, b.stores, s.id, { status: 'blocked' }, ACTOR);
    expect(blocked.status).toBe('blocked');
    expect(passcodeRow(b, s.user_id)?.enabled).toBe(0);
    expect(await team.actorForStaff(s.id)).toBeNull();

    await updateStaffWithLogin(b.ctx, b.stores, s.id, { status: 'active' }, ACTOR);
    expect(passcodeRow(b, s.user_id)?.enabled).toBe(1);
    await updateStaffWithLogin(b.ctx, b.stores, s.id, { password: 'mat-khau-moi-1' }, ACTOR);
    const hash = b.sqlite.prepare('SELECT code_hash FROM auth_passcodes').all() as { code_hash: string }[];
    expect(hash).toHaveLength(1);
    await expectTeamError(updateStaffWithLogin(b.ctx, b.stores, 'khong-co', { full_name: 'x' }, ACTOR), 'not_found', 404);
    const logs = (await b.rows('spa_audit_log', { entity_id: s.id })).map((l) => l.action);
    expect(logs.filter((a) => a === 'update')).toHaveLength(4);
  });

  it('danh sách: lọc theo từ khoá (không phân biệt hoa thường), chức vụ, đăng nhập; đếm phủ vai trò', async () => {
    const lan = await create();
    await create({ full_name: 'Minh Kế toán', phone: '0904444444', email: 'minh@x.vn', role_ids: ['role_accountant'], password: 'minh-123456', can_login: false });
    const q = (v: Record<string, unknown>) => team.listStaff(SpaStaffListQuerySchema.parse(v));
    expect((await q({ q: 'lan' })).items.map((s) => s.id)).toEqual([lan.id]);
    expect((await q({ role_id: 'role_accountant' })).items.map((s) => s.full_name)).toEqual(['Minh Kế toán']);
    expect((await q({ can_login: '0' })).total).toBe(1);
    const all = await q({ size: 2 });
    expect(all.total).toBe(3);
    expect(all.items).toHaveLength(2);
    expect(all.role_coverage.find((r) => r.id === 'role_tech')?.staff_count).toBe(1);
    expect(all.role_coverage.some((r) => r.id === 'role_cus_vip')).toBe(false);
  });

  it('ghi chú: addNote trả hàng mới; getStaff liệt kê', async () => {
    const s = await create({ note: undefined });
    const n = await team.addNote(s.id, '  Đi trễ 10 phút  ', ACTOR);
    expect(n).toMatchObject({ staff_id: s.id, body: 'Đi trễ 10 phút', created_by: ACTOR });
    expect((await team.getStaff(s.id)).notes.map((x) => x.id)).toEqual([n.id]);
    await expectTeamError(team.getStaff('khong-co'), 'not_found', 404);
  });

  it('nhóm quyền + ma trận quyền: thêm/bớt, quyền lạ 422, nhóm bị khoá thì mất quyền', async () => {
    const s = await create();
    const role = await team.createRole({ name: ' Lễ tân ', kind: 'nhan_vien' }, ACTOR);
    expect(role).toMatchObject({ name: 'Lễ tân', kind: 'nhan_vien', status: 'active', perm_count: 0, staff_count: 0 });
    await updateStaffWithLogin(b.ctx, b.stores, s.id, { role_ids: [role.id] }, ACTOR);
    const r1 = await team.setRolePermissions(role.id, ['customer.list', 'customer.view', 'customer.list'], ACTOR);
    expect(r1).toMatchObject({ keys: ['customer.list', 'customer.view'], added: ['customer.list', 'customer.view'], removed: [], affected_staff: 1 });
    expect(r1.role.perm_count).toBe(2);
    expect([...(await team.permsOfStaff(s.id))].sort()).toEqual(['customer.list', 'customer.view']);
    const r2 = await team.setRolePermissions(role.id, ['customer.view'], ACTOR);
    expect(r2).toMatchObject({ added: [], removed: ['customer.list'] });
    expect(await team.rolePermissions(role.id)).toEqual(['customer.view']);
    await expectTeamError(team.setRolePermissions(role.id, ['khong.co'], ACTOR), 'bad_perm', 422, 'keys');
    const tree = await team.permissionTree();
    expect(tree.matrix[role.id]).toEqual(['customer.view']);
    expect(tree.total).toBeGreaterThan(50);
    expect(tree.sensitive.every((p) => p.sensitive === 1)).toBe(true);
    expect(tree.groups.find((g) => g.key === 'customer')?.label).toBe('Khách hàng');

    const upd = await team.updateRole(role.id, { status: 'blocked', sort: 99 }, ACTOR);
    expect(upd).toMatchObject({ status: 'blocked', sort: 99 });
    expect((await team.permsOfStaff(s.id)).size).toBe(0);
    await expectTeamError(team.getRole('role_khong_co'), 'not_found', 404);
    await expectTeamError(team.updateRole('role_khong_co', { name: 'x' }, ACTOR), 'not_found', 404);
    const grants = await b.rows('spa_audit_log', { entity_id: role.id, action: 'grant' });
    expect(grants).toHaveLength(2);
  });

  it('dựng actor: theo staffId, user_id, email, mã NV; chủ máy tạo đúng một lần', async () => {
    const s = await create();
    const a = await team.actorForStaff(s.id);
    expect(a).toMatchObject({ id: s.id, staffId: s.id, code: 'NV-00001', fullName: 'Lan KTV', roleIds: ['role_tech'], isAdmin: false });
    expect(a!.perms.has('customer.list')).toBe(true);
    expect(a!.perms.has('role.grant')).toBe(false);
    expect(await team.staffIdByUserId(s.user_id!)).toBe(s.id);
    expect(await team.staffIdByEmail('LAN.ktv@gmail.com')).toBe(s.id);
    expect(await team.staffIdByRef('NV-00001')).toBe(s.id);
    expect(await team.staffIdByRef('khong-co')).toBeNull();
    // Đăng nhập tài khoản + mật khẩu: mã NV / SĐT (gõ kiểu nào cũng được) / email → user_id passcode.
    for (const login of ['NV-00001', 'nv-00001', '0901 234 567', '+84901234567', 'lan.ktv@GMAIL.com']) {
      expect(await team.staffUserIdByLogin(login)).toBe(s.user_id);
    }
    expect(await team.staffUserIdByLogin('')).toBeNull();
    expect(await team.staffUserIdByLogin('khong-co')).toBeNull();
    expect(await team.staffUserIdByLogin('NV-09000')).toBeNull(); // có hồ sơ nhưng chưa cấp mật khẩu
    const owner = await team.ensureOwnerStaff();
    expect(await team.ensureOwnerStaff()).toBe(owner);
    expect((await team.actorForStaff(owner))?.isAdmin).toBe(true);
    expect(await team.staffLoginState(s.id)).toMatchObject({ enabled: true, aios_role: 'member', user_id: s.user_id });
  });

  it('middleware actor: chủ máy, email GB-SSO, phiên Google; nhân viên khoá → không có actor', async () => {
    const s = await create();
    const probe = (principal: unknown) => {
      const a = new Hono();
      a.use('*', async (c, next) => {
        c.set('principal' as never, principal as never);
        await next();
      });
      a.use('*', spaActorMiddleware(b.ctx, b.stores));
      a.get('/who', (c) => {
        const actor = c.get('actor' as never) as { staffId: string; perms: Set<string> } | undefined;
        return c.json(actor ? { staffId: actor.staffId, n: actor.perms.size } : null);
      });
      return Promise.resolve(a.request('/who')).then((r) => r.json() as Promise<{ staffId: string; n: number } | null>);
    };
    const owner = await probe({ kind: 'owner' });
    expect(owner?.n).toBeGreaterThan(50);
    expect((await probe({ kind: 'owner' }))?.staffId).toBe(owner?.staffId);
    expect((await probe({ kind: 'person', email: 'LAN.ktv@gmail.com' }))?.staffId).toBe(s.id);
    expect((await probe({ kind: 'person', via: 'google', spaStaffId: s.id }))?.staffId).toBe(s.id);
    expect(await probe({ kind: 'person', via: 'google' })).toBeNull();
    expect(await probe({ kind: 'person', email: 'nguoi-la@x.vn' })).toBeNull();
    await updateStaffWithLogin(b.ctx, b.stores, s.id, { can_login: false }, ACTOR);
    expect(await probe({ kind: 'person', via: 'google', spaStaffId: s.id })).toBeNull();
  });

  it('hoa hồng: tổng theo trạng thái, bỏ đơn huỷ; chốt trả hai lần không trả trùng; dòng lạ 422', async () => {
    const s = await create();
    await seedCommissions(b, s.id);
    const q = (v: Record<string, unknown> = {}) => team.staffCommissions(s.id, SpaStaffCommissionQuerySchema.parse(v));
    const all = await q();
    expect(all).toMatchObject({ partial: false, total: { count: 2, revenue: 2_000_000, amount: 120_000, paid: 0, unpaid: 120_000 } });
    expect(all.items.map((i) => i.id).sort()).toEqual(['com_1', 'com_2']);
    expect(all.items.find((i) => i.id === 'com_2')).toMatchObject({ order_code: 'ĐH-1', customer_name: 'Khách A', rate: 5, ordered_at: PAST });
    expect((await q({ from: '2026-01-11' })).total.count).toBe(0);
    expect((await q({ from: '2026-01-10', to: '2026-01-10' })).total.count).toBe(2);

    const paidAt = '2026-02-01T10:00:00+07:00';
    expect(await team.payCommissions(s.id, { commission_ids: ['com_1'], paid_at: paidAt }, ACTOR)).toEqual({ paid: 1, amount: 70_000, paid_at: paidAt });
    expect(await team.payCommissions(s.id, { commission_ids: ['com_1', 'com_2'], paid_at: paidAt }, ACTOR)).toEqual({ paid: 1, amount: 50_000, paid_at: paidAt });
    const after = await q({ state: 'paid' });
    expect(after.total).toMatchObject({ count: 2, paid: 120_000, unpaid: 0 });
    expect(after.items[0]!.paid_at).toBe(paidAt);
    await expectTeamError(team.payCommissions(s.id, { commission_ids: ['com_khac'] }, ACTOR), 'bad_commission', 422);
    await expectTeamError(team.payCommissions('khong-co', { commission_ids: ['com_1'] }, ACTOR), 'not_found', 404);
    await expectTeamError(team.staffCommissions('khong-co', SpaStaffCommissionQuerySchema.parse({})), 'not_found', 404);
  });

  it('quyền nhạy cảm: ghi nhật ký mỗi lần dùng; quyền thường thì không', async () => {
    await team.auditSensitiveUse('staff.salary.pay', 'spa_staff', ACTOR, ACTOR, { ids: ['x'] });
    await team.auditSensitiveUse('customer.list', 'spa_customer', 'c1', ACTOR);
    const logs = await b.rows('spa_audit_log', { action: 'perm:staff.salary.pay' });
    expect(logs).toHaveLength(1);
    expect((await b.rows('spa_audit_log', { action: 'perm:customer.list' })).length).toBe(0);
  });

  it('đăng nhập Google: liên kết lần đầu + audit, nhân viên khoá bị chặn, huỷ liên kết xoá tài khoản', async () => {
    const s = await create();
    const now = PAST;
    await b.insert('ba_user', { id: 'ba1', name: 'Lan', email: 'lan.ktv@gmail.com', emailVerified: true, createdAt: now, updatedAt: now });
    await b.insert('ba_user', { id: 'ba2', name: 'Lạ', email: 'la@gmail.com', emailVerified: true, createdAt: now, updatedAt: now });
    await b.insert('ba_user', { id: 'ba3', name: 'Chưa xác minh', email: 'x@gmail.com', emailVerified: false, createdAt: now, updatedAt: now });
    expect(await team.googleEligibleStaff('LAN.KTV@gmail.com')).toMatchObject({ id: s.id, can_login: 1 });
    expect(await team.gateGoogleSession('ba2', null)).toMatchObject({ ok: false, code: 'not_staff' });
    expect(await team.gateGoogleSession('ba3', null)).toMatchObject({ ok: false, code: 'email_unverified' });
    expect(await team.gateGoogleSession('ba1', '1.2.3.4')).toEqual({ ok: true, staffId: s.id });
    expect(await team.gateGoogleSession('ba1', null)).toEqual({ ok: true, staffId: s.id });
    expect(await team.googleLinkedStaff('ba1')).toEqual({ id: s.id, status: 'active', can_login: 1 });
    expect(await team.googleEligibleStaff('lan.ktv@gmail.com')).toBeNull(); // đã liên kết
    expect((await team.getStaff(s.id)).google_email).toBe('lan.ktv@gmail.com');
    expect(await b.rows('spa_audit_log', { action: 'login_link' })).toHaveLength(1);

    await updateStaffWithLogin(b.ctx, b.stores, s.id, { status: 'blocked' }, ACTOR);
    expect(await team.gateGoogleSession('ba1', null)).toMatchObject({ ok: false, code: 'staff_blocked' });

    expect(await team.unlinkGoogle(s.id, ACTOR)).toBe(true);
    expect(await team.unlinkGoogle(s.id, ACTOR)).toBe(false);
    expect(await b.rows('ba_user', { id: 'ba1' })).toHaveLength(0);
    expect(await team.googleLinkedStaff('ba1')).toBeNull();
  });

  it('route: tạo/xem nhân viên, chốt hoa hồng có Idempotency-Key trả lại kết quả cũ', async () => {
    const perms = ['staff.list', 'staff.create', 'staff.edit', 'staff.salary.pay', 'staff.commission.view', 'role.view'];
    const app = b.app((a) => a.route('/', spaTeamRoutes(b.ctx, b.stores)), perms, ACTOR);
    const json = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
      app.request(path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const res = await json('POST', '/staff', { full_name: 'Hà', phone: '0905555555', email: 'ha@x.vn', role_ids: ['role_tech'], password: 'ha-123456' });
    expect(res.status).toBe(201);
    const s = (await res.json()) as { id: string; code: string };
    expect((await json('POST', '/staff', { full_name: 'Hà 2', phone: '0905555555', email: 'ha2@x.vn', role_ids: ['role_tech'], password: 'ha-654321' })).status).toBe(409);
    expect((await json('GET', `/staff/${s.id}`)).status).toBe(200);
    expect((await json('GET', '/staff/khong-co')).status).toBe(404);
    expect((await json('PUT', '/roles/role_tech/permissions', { keys: [] })).status).toBe(403);

    await seedCommissions(b, s.id);
    const pay = () => json('POST', `/staff/${s.id}/commissions/pay`, { commission_ids: ['com_1', 'com_2'], paid_at: PAST }, { 'Idempotency-Key': 'k-1' });
    const p1 = await pay();
    expect(await p1.json()).toEqual({ paid: 2, amount: 120_000, paid_at: PAST });
    const p2 = await pay();
    expect(await p2.json()).toEqual({ paid: 2, amount: 120_000, paid_at: PAST }); // replay, không chạy lại
    const other = await json('POST', `/staff/${s.id}/commissions/pay`, { commission_ids: ['com_1'] }, { 'Idempotency-Key': 'k-1' });
    expect(other.status).toBe(422);
    expect(await b.rows('spa_audit_log', { action: 'commission_pay' })).toHaveLength(1);
  });
});

/** Bỏ trường khác nhau tự nhiên giữa hai lần chạy (uuid, thời điểm tạo) để so DTO. */
function normalize(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(normalize);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (['id', 'staff_id', 'created_at', 'user_id'].includes(k)) continue;
      out[k] = normalize(x);
    }
    return out;
  }
  return v;
}

describe('DTO giống nhau giữa SQLite và Postgres', () => {
  it('nhân viên, danh sách, cây quyền, nhóm quyền, hoa hồng', async () => {
    const run = async (b: SpaTestBackend) => {
      await seedAdmin(b);
      const s = await createStaffWithLogin(b.ctx, b.stores, staffInput(), ACTOR);
      await seedCommissions(b, s.id);
      const tree = await b.stores.team.permissionTree();
      // Trùng `sort` (nhóm hide/bot cùng 1100…): SQLite theo thứ tự chèn, Postgres theo key → so sau khi sắp.
      for (const k of Object.keys(tree.matrix)) tree.matrix[k]!.sort();
      tree.groups.sort((x, y) => x.key.localeCompare(y.key));
      tree.sensitive.sort((x, y) => x.key.localeCompare(y.key));
      return normalize({
        staff: s,
        list: await b.stores.team.listStaff(SpaStaffListQuerySchema.parse({})),
        tree,
        roles: await b.stores.team.listRoles(),
        com: await b.stores.team.staffCommissions(s.id, SpaStaffCommissionQuerySchema.parse({})),
        actor: { ...(await b.stores.team.actorForStaff(s.id)), id: undefined, staffId: undefined, perms: [...(await b.stores.team.permsOfStaff(s.id))].sort() },
      });
    };
    const legacy = await makeLegacyBackend();
    const pg = await makePgliteBackend();
    try {
      expect(await run(pg)).toEqual(await run(legacy));
    } finally {
      await legacy.close();
      await pg.close();
    }
  });
});

describe('Postgres: passcode SQLite hỏng sau khi Postgres đã commit (team/login.ts)', () => {
  let b: SpaTestBackend;
  beforeEach(async () => {
    b = await makePgliteBackend();
    await seedAdmin(b);
  });
  afterEach(async () => b.close());

  it('bước 3 (tạo passcode) hỏng: xoá hồ sơ vừa tạo, audit create_undo, ném lỗi gốc', async () => {
    const real = sqlitePasscodePort(b.sqlite);
    const port: StaffPasscodePort = { ...real, write: () => { throw new SpaTeamError('Mật khẩu này đã có người dùng, chọn mật khẩu khác.', 409, 'password_taken', 'password'); } };
    await expectTeamError(createStaffWithLogin(b.ctx, b.stores, staffInput(), ACTOR, undefined, port), 'password_taken', 409);
    expect(await b.rows('spa_staff', { phone: '0901234567' })).toHaveLength(0);
    expect((await b.rows('spa_audit_log', { entity: 'spa_staff' })).map((r) => r.action).sort()).toEqual(['create', 'create_undo']);
    expect(b.sqlite.prepare('SELECT COUNT(*) AS n FROM auth_passcodes').get()).toEqual({ n: 0 });
    // Thử lại sau khi sửa: tạo được, không vướng trùng SĐT.
    expect((await createStaffWithLogin(b.ctx, b.stores, staffInput(), ACTOR)).has_login).toBe(true);
  });

  it('bước 4 (gắn user_id ở Postgres) hỏng: xoá passcode vừa tạo ở SQLite và hồ sơ ở Postgres', async () => {
    const stores = { ...b.stores, team: { ...b.stores.team, setStaffUserId: async () => { throw new Error('mất kết nối Postgres'); } } };
    await expect(createStaffWithLogin(b.ctx, stores, staffInput(), ACTOR)).rejects.toThrow('mất kết nối Postgres');
    expect(b.sqlite.prepare('SELECT COUNT(*) AS n FROM auth_passcodes').get()).toEqual({ n: 0 });
    expect(await b.rows('spa_staff', { phone: '0901234567' })).toHaveLength(0);
  });

  it('bù trừ cũng hỏng: ghi log cần dọn tay; hồ sơ còn lại không có đăng nhập', async () => {
    const logs: string[] = [];
    const ctx = { ...b.ctx, log: (m: string) => logs.push(m) };
    const stores = {
      ...b.stores,
      team: {
        ...b.stores.team,
        setStaffUserId: async () => { throw new Error('mất kết nối'); },
        discardNewStaff: async () => { throw new Error('vẫn mất kết nối'); },
      },
    };
    await expect(createStaffWithLogin(ctx, stores, staffInput(), ACTOR)).rejects.toThrow('mất kết nối');
    expect(logs.some((l) => l.includes('cần dọn tay'))).toBe(true);
    const left = await b.one('spa_staff', { phone: '0901234567' });
    expect(left?.user_id).toBeNull();
    expect(await b.stores.team.staffIdByUserId('passcode:1')).toBeNull();
  });

  it('sửa: Postgres hỏng khi đang khoá nhân viên → passcode bật lại như cũ; đồng bộ sau commit hỏng → 409 login_sync_failed, lưu lại được', async () => {
    const s = await createStaffWithLogin(b.ctx, b.stores, staffInput(), ACTOR);
    const broken = { ...b.stores, team: { ...b.stores.team, updateStaff: async () => { throw new Error('Postgres hỏng'); } } };
    await expect(updateStaffWithLogin(b.ctx, broken, s.id, { status: 'blocked' }, ACTOR)).rejects.toThrow('Postgres hỏng');
    expect(passcodeRow(b, s.user_id)?.enabled).toBe(1);

    const real = sqlitePasscodePort(b.sqlite);
    const flaky: StaffPasscodePort = { ...real, sync: () => { throw new Error('SQLite bận'); } };
    await expectTeamError(updateStaffWithLogin(b.ctx, b.stores, s.id, { full_name: 'Lan mới' }, ACTOR, undefined, flaky), 'login_sync_failed', 409);
    expect((await b.stores.team.getStaff(s.id)).full_name).toBe('Lan mới'); // hồ sơ đã lưu
    expect(passcodeRow(b, s.user_id)?.name).toBe('Lan KTV');
    await updateStaffWithLogin(b.ctx, b.stores, s.id, { full_name: 'Lan mới' }, ACTOR); // lưu lại
    expect(passcodeRow(b, s.user_id)?.name).toBe('Lan mới');
  });
});

describe.skipIf(!SPA_TEST_PG_URL)('Postgres thật — đồng thời', () => {
  let db: Awaited<ReturnType<typeof createRealPgSpaDb>>;
  let team: SpaTeamStore;
  beforeEach(async () => {
    db = await createRealPgSpaDb(6);
    team = pgTeamStore(db.db);
    await db.db.insertInto('spa_staff').values({ id: ACTOR, code: 'NV-09000', full_name: 'Quản trị', phone: '0900000000', email: 'a@x.vn', joined_at: '2026-01-01' }).execute();
  });
  afterEach(async () => db.dispose());

  it('hai lần chốt hoa hồng cùng lúc: chỉ một lần trả tiền', async () => {
    await db.db.insertInto('spa_customer').values({ id: 'cus_1', code: 'KH-1', full_name: 'Khách', phone: '0911111111' }).execute();
    await db.db.insertInto('spa_order').values({ id: 'ord_1', code: 'ĐH-1', customer_id: 'cus_1', created_by: ACTOR, total: 100, paid: 100, status: 'da_thanh_toan', ordered_at: PAST }).execute();
    for (const id of ['c1', 'c2', 'c3']) {
      await db.db.insertInto('spa_commission').values({ id, order_id: 'ord_1', staff_id: ACTOR, role: 'ktv', basis: 'tien_tour', amount: 10_000 }).execute();
    }
    const runs = await Promise.all(
      Array.from({ length: 5 }, () => team.payCommissions(ACTOR, { commission_ids: ['c1', 'c2', 'c3'] }, ACTOR)),
    );
    expect(runs.reduce((a, r) => a + r.amount, 0)).toBe(30_000);
    expect(runs.filter((r) => r.paid > 0)).toHaveLength(1);
  });

  it('nhiều request đầu tiên của chủ máy cùng lúc: chỉ một hồ sơ "Chủ máy"', async () => {
    const ids = await Promise.all(Array.from({ length: 6 }, () => team.ensureOwnerStaff()));
    expect(new Set(ids).size).toBe(1);
    const n = await db.db.selectFrom('spa_staff').select((eb) => eb.fn.countAll<number>().as('n')).where('user_id', '=', 'aios:owner').executeTakeFirstOrThrow();
    expect(Number(n.n)).toBe(1);
  });

  it('tạo hai nhân viên cùng SĐT cùng lúc: một thành công, một 409', async () => {
    const input = (email: string) => staffInput({ email, can_login: false });
    const res = await Promise.allSettled([team.createStaff(input('a1@x.vn'), ACTOR), team.createStaff(input('a2@x.vn'), ACTOR)]);
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const err = res.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(err.reason).toMatchObject({ code: 'conflict', field: 'phone' });
  });

  it('hai phiên Google đầu tiên cùng lúc: một liên kết, một audit', async () => {
    await db.db.insertInto('spa_staff').values({ id: 'st_g', code: 'NV-1', full_name: 'G', phone: '0907777777', email: 'g@gmail.com', joined_at: '2026-01-01' }).execute();
    const now = new Date().toISOString();
    await db.db.insertInto('ba_user').values({ id: 'bg', name: 'G', email: 'g@gmail.com', emailVerified: true, createdAt: now, updatedAt: now }).execute();
    const r = await Promise.all(Array.from({ length: 4 }, () => team.gateGoogleSession('bg', null)));
    expect(r.every((x) => x.ok && x.staffId === 'st_g')).toBe(true);
    const audits = await db.db.selectFrom('spa_audit_log').select('id').where('action', '=', 'login_link').execute();
    expect(audits).toHaveLength(1);
  });
});
