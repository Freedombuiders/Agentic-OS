// Bộ test hợp đồng cho SpaCustomerStore: CÙNG một bộ chạy trên SQLite cũ (legacy) và Postgres (PGlite).
// Postgres thật nhiều kết nối (tranh chấp đồng thời) chỉ chạy khi đặt SPA_TEST_PG_URL.
import type { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SpaCustomerListQuerySchema, spaNormPhone, type SpaCustomer, type SpaCustomerListQuery } from '@aios/shared';
import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../db/testkit.js';
import { seedStaff, SPA_BACKENDS, type SpaTestBackend } from '../testkit.js';
import { SpaError } from './repo.js';
import { spaCustomerRoutes } from './routes.js';
import { pgCustomerStore } from './store.js';

const ACTOR = { actorId: 'st_test', ip: '127.0.0.1' };

async function expectSpaError(p: Promise<unknown>, code: string, status: number): Promise<SpaError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(SpaError);
    expect((e as SpaError).code).toBe(code);
    expect((e as SpaError).status).toBe(status);
    return e as SpaError;
  }
  throw new Error(`Mong đợi lỗi ${code}`);
}

const query = (q: SpaCustomerListQuery = {}) => SpaCustomerListQuerySchema.parse(q);

/** Thời điểm theo khuôn mà cả hai backend trả về giống hệt (SQLite giữ nguyên văn, Postgres định dạng +07:00). */
const PAST = '2026-01-10T09:00:00+07:00';
const FUTURE = '2099-01-10T09:00:00+07:00';

/** Đơn, phiếu thu, gói + thẻ + buổi, lịch hẹn, thẻ trả trước của một khách — cột chung của cả hai backend. */
async function seedActivity(b: SpaTestBackend, customerId: string, suffix = '1'): Promise<void> {
  await b.insert('spa_order', {
    id: `ord_${suffix}`, code: `ĐH-${suffix}`, customer_id: customerId, kind: 'ban', subtotal: 1_000_000, total: 1_000_000,
    paid: 400_000, debt: 600_000, status: 'ghi_no', created_by: 'st_test', ordered_at: PAST,
  });
  await b.insert('spa_payment', {
    id: `pay_${suffix}`, code: `#00000${suffix}`, order_id: `ord_${suffix}`, method: 'tien_mat', amount: 400_000, paid_at: PAST, created_by: 'st_test',
  });
  await b.insert('spa_service', { id: `sv_${suffix}`, code: `DV-9000${suffix}`, name: 'Gội đầu', price: 100_000, duration_min: 30 });
  await b.insert('spa_package', { id: `pk_${suffix}`, code: `GOI-${suffix}`, name: 'Gói 10 buổi', face_value: 2_000_000, sale_price: 2_000_000 });
  await b.insert('spa_card', {
    id: `card_${suffix}`, code: `THE-LT-${suffix}`, customer_id: customerId, package_id: `pk_${suffix}`, value: 2_000_000, paid: 2_000_000, status: 'active',
  });
  await b.insert('spa_card_item', { id: `ci_${suffix}`, card_id: `card_${suffix}`, service_id: `sv_${suffix}`, total: 10, used: 3 });
  await b.insert('spa_card_usage', { id: `cu_${suffix}`, card_item_id: `ci_${suffix}`, order_id: `ord_${suffix}`, staff_id: 'st_test', seq: 3, used_at: PAST });
  await b.insert('spa_appointment', {
    id: `ap_${suffix}`, code: `AP${suffix}`, customer_id: customerId, kind: 'cham_soc', start_at: FUTURE, end_at: FUTURE, status: 'xac_nhan',
  });
  await b.insert('spa_prepaid_card', {
    id: `pp_${suffix}`, code: `THE-TT-${suffix}`, customer_id: customerId, value_id: 'ppv_member', face_value: 5_000_000, paid: 5_000_000,
    balance: 1_500_000, status: 'active',
  });
}

describe.each(SPA_BACKENDS)('SpaCustomerStore — %s', (_name, make) => {
  let b: SpaTestBackend;
  beforeEach(async () => {
    b = await make();
    await seedStaff(b);
  });
  afterEach(async () => {
    await b.close();
  });
  const store = () => b.stores.customers;
  const auditRows = (entityId: string, action: string) => b.rows('spa_audit_log', { entity_id: entityId, action });

  it('tạo khách: cấp mã, chuẩn hoá số, đọc lại đúng, ghi audit cùng lúc', async () => {
    const created = await store().createCustomer(
      { full_name: '  Nguyễn Văn A ', phone: '+84 912 345 678', birthday: '1990-05-01', group_id: 'cg_vip', source_id: 'cs_zalo_oa', email: '' },
      ACTOR,
    );
    expect(created.code).toBe('KH-00001');
    expect(created.full_name).toBe('Nguyễn Văn A');
    expect(created.phone).toBe(spaNormPhone('+84 912 345 678'));
    expect(created.birthday).toBe('1990-05-01');
    expect(created.email ?? null).toBeNull();
    expect(created.group_name).toBe('Khách VIP');
    expect(created.source_name).toBe('Zalo OA');
    expect(created.deleted_at ?? null).toBeNull();

    expect(await store().getCustomer(created.id)).toEqual(created);
    const logs = await auditRows(created.id, 'create');
    expect(logs).toHaveLength(1);
    expect(logs[0]!.entity).toBe('spa_customer');
    expect(logs[0]!.actor_id).toBe('st_test');
  });

  it('nhãn: bỏ trùng không phân biệt hoa thường, cắt khoảng trắng, sắp theo tên', async () => {
    const c = await store().createCustomer({ full_name: 'B', phone: '0912000001', tags: ['VIP', 'vip', ' Mới ', ''] }, ACTOR);
    expect(c.tags?.map((t) => t.name)).toEqual(['Mới', 'VIP']);
    const c2 = await store().createCustomer({ full_name: 'C', phone: '0912000002', tags: ['VIP'] }, ACTOR);
    expect(c2.tags?.[0]?.id).toBe(c.tags?.find((t) => t.name === 'VIP')?.id);
  });

  it('trùng số điện thoại → 409 kèm hồ sơ đang giữ số, và không làm nhảy bộ đếm mã', async () => {
    const first = await store().createCustomer({ full_name: 'A', phone: '0912 345 678' }, ACTOR);
    const err = await expectSpaError(store().createCustomer({ full_name: 'A2', phone: '+84912345678' }, ACTOR), 'duplicate_phone', 409);
    expect((err.extra?.customer as SpaCustomer | undefined)?.code).toBe(first.code);
    expect((await store().createCustomer({ full_name: 'D', phone: '0912000003' }, ACTOR)).code).toBe('KH-00002');
  });

  it('số điện thoại sai → 422 phone; khách không tồn tại → 404', async () => {
    await expectSpaError(store().createCustomer({ full_name: 'X', phone: '123' }, ACTOR), 'invalid', 422);
    await expectSpaError(store().getCustomer('khong-co'), 'not_found', 404);
  });

  it('checkPhone: chuẩn hoá, báo trùng, bỏ qua chính mình', async () => {
    const c = await store().createCustomer({ full_name: 'A', phone: '0912345678' }, ACTOR);
    const r = await store().checkPhone('+84 912 345 678');
    expect(r.valid).toBe(true);
    expect(r.duplicate?.id).toBe(c.id);
    expect((await store().checkPhone('0912345678', c.id)).duplicate).toBeNull();
    expect((await store().checkPhone('12')).valid).toBe(false);
  });

  it('sửa: đổi tên + nhãn, audit update có before/after; trùng số → 409; không có → 404', async () => {
    const a = await store().createCustomer({ full_name: 'A', phone: '0912000001' }, ACTOR);
    const other = await store().createCustomer({ full_name: 'B', phone: '0912000002' }, ACTOR);
    const after = await store().updateCustomer(a.id, { full_name: 'A mới', tags: ['VIP'], note: 'ghi chú' }, ACTOR);
    expect(after.full_name).toBe('A mới');
    expect(after.note).toBe('ghi chú');
    expect(after.tags?.map((t) => t.name)).toEqual(['VIP']);
    expect(after.phone).toBe(a.phone);
    const logs = await auditRows(a.id, 'update');
    expect(logs).toHaveLength(1);
    expect(logs[0]!.before_json).toBeTruthy();

    const err = await expectSpaError(store().updateCustomer(a.id, { phone: other.phone }, ACTOR), 'duplicate_phone', 409);
    expect((err.extra?.customer as SpaCustomer).id).toBe(other.id);
    await expectSpaError(store().updateCustomer('khong-co', { full_name: 'X' }, ACTOR), 'not_found', 404);
    // Lỗi thì không có audit thừa.
    expect(await auditRows(a.id, 'update')).toHaveLength(1);
  });

  it('danh sách: tổng hợp đơn/thẻ, bộ lọc, tìm không dấu, phân trang', async () => {
    const a = await store().createCustomer({ full_name: 'Nguyễn Thị Hằng', phone: '0912000001', group_id: 'cg_vip' }, ACTOR);
    const c = await store().createCustomer({ full_name: 'Trần Văn Bình', phone: '0912000002' }, ACTOR);
    await seedActivity(b, a.id);

    const all = await store().listCustomers(query());
    expect(all.total).toBe(2);
    const ia = all.items.find((i) => i.id === a.id)!;
    expect(ia).toMatchObject({ debt: 600_000, total_spend: 1_000_000, visit_count: 1, active_card_count: 1, last_visit_at: PAST, todo: 'thu_no' });
    const ic = all.items.find((i) => i.id === c.id)!;
    expect(ic).toMatchObject({ debt: 0, total_spend: 0, visit_count: 0, active_card_count: 0, last_visit_at: null, todo: 'chua_toi_han' });

    expect((await store().listCustomers(query({ has_debt: '1' }))).items.map((i) => i.id)).toEqual([a.id]);
    expect((await store().listCustomers(query({ has_active_card: '1' }))).items.map((i) => i.id)).toEqual([a.id]);
    expect((await store().listCustomers(query({ group_id: 'cg_vip' }))).items.map((i) => i.id)).toEqual([a.id]);
    expect((await store().listCustomers(query({ q: 'hang' }))).items.map((i) => i.id)).toEqual([a.id]);
    expect((await store().listCustomers(query({ q: '000002' }))).items.map((i) => i.id)).toEqual([c.id]);
    // Lượt gặp cuối là đơn tháng 1/2026 → quá 30 ngày; khách mới tạo thì chưa.
    expect((await store().listCustomers(query({ no_visit_days: 30 }))).items.map((i) => i.id)).toEqual([a.id]);
    expect((await store().listCustomers(query({ new_days: 1 }))).total).toBe(2);
    expect((await store().listCustomers(query({ sort: 'spend' }))).items[0]!.id).toBe(a.id);
    expect((await store().listCustomers(query({ sort: 'name' }))).items.map((i) => i.id)).toEqual([a.id, c.id]);
    const p2 = await store().listCustomers(query({ sort: 'name', size: 1, page: 2 }));
    expect(p2).toMatchObject({ total: 2, page: 2, size: 1 });
    expect(p2.items.map((i) => i.id)).toEqual([c.id]);
  });

  it('hồ sơ 360: tiền, thẻ, buổi, lịch sắp tới, ví trả trước', async () => {
    const a = await store().createCustomer({ full_name: 'A', phone: '0912000001' }, ACTOR);
    await seedActivity(b, a.id);
    const o = await store().customerOverview(a.id);
    expect(o).toMatchObject({
      total_spend: 1_000_000, paid_total: 400_000, debt: 600_000, order_count: 1, visit_count: 1,
      first_visit_at: PAST, last_visit_at: PAST, avg_order_value: 1_000_000,
      session_total: 10, session_used: 3, prepaid_balance: 1_500_000, todo: 'thu_no', partial: false,
    });
    expect(o.active_cards).toEqual([
      { id: 'card_1', code: 'THE-LT-1', package_name: 'Gói 10 buổi', status: 'active', total_sessions: 10, used_sessions: 3, value: 2_000_000, paid: 2_000_000, expires_at: null },
    ]);
    expect(o.upcoming_appointments.map((x) => x.code)).toEqual(['AP1']);
    expect(o.days_since_visit).toBeGreaterThan(0);
    await expectSpaError(store().customerOverview('khong-co'), 'not_found', 404);
  });

  it('hành trình: gom đơn, phiếu thu, buổi, lịch, ảnh, ghi chú theo thời gian giảm dần', async () => {
    const a = await store().createCustomer({ full_name: 'A', phone: '0912000001', note: 'Da đầu nhạy cảm' }, ACTOR);
    await seedActivity(b, a.id);
    await store().addPhoto(a.id, { url: 'https://x/1.jpg', phase: 'sau', region: 'đỉnh', taken_at: '2026-02-01T10:00:00+07:00' }, 'st_test', ACTOR);
    const t = await store().customerTimeline(a.id);
    expect(t.total).toBe(6);
    expect(t.items.map((i) => i.kind).sort()).toEqual(['appointment', 'note', 'order', 'payment', 'photo', 'session']);
    expect(t.items[0]!.kind).toBe('appointment'); // năm 2099 đứng đầu
    expect(t.items.find((i) => i.kind === 'session')).toMatchObject({ title: 'Buổi 3 · Gội đầu', staff_name: 'Nhân viên test' });
    expect(t.items.find((i) => i.kind === 'payment')).toMatchObject({ title: 'Thu tiền #000001', amount: 400_000 });
    expect(t.items.find((i) => i.kind === 'photo')).toMatchObject({ title: 'Ảnh sau', detail: 'đỉnh', ref_id: 'https://x/1.jpg' });
    const p = await store().customerTimeline(a.id, { page: 2, size: 4 });
    expect(p).toMatchObject({ total: 6, page: 2, size: 4 });
    expect(p.items).toHaveLength(2);
  });

  it('hồ sơ y tế: rỗng khi chưa có, lưu + audit, ghi đè', async () => {
    const a = await store().createCustomer({ full_name: 'A', phone: '0912000001' }, ACTOR);
    const empty = await store().getMedical(a.id);
    expect(empty).toMatchObject({ customer_id: a.id, allergies: null, updated_at: '' });
    const saved = await store().saveMedical(a.id, { allergies: 'Penicillin', symptoms: '  ' }, ACTOR);
    expect(saved).toMatchObject({ allergies: 'Penicillin', symptoms: null });
    expect(saved.updated_at).not.toBe('');
    const again = await store().saveMedical(a.id, { conditions: 'Tiểu đường' }, ACTOR);
    expect(again).toMatchObject({ conditions: 'Tiểu đường', allergies: null });
    expect(await auditRows(a.id, 'update')).toHaveLength(2);
    await expectSpaError(store().getMedical('khong-co'), 'not_found', 404);
  });

  it('ảnh: thêm + audit, liệt kê mới nhất trước', async () => {
    const a = await store().createCustomer({ full_name: 'A', phone: '0912000001' }, ACTOR);
    const p1 = await store().addPhoto(a.id, { url: 'u1', phase: 'truoc', taken_at: '2026-01-01T08:00:00+07:00' }, 'st_test', ACTOR);
    const p2 = await store().addPhoto(a.id, { url: 'u2', taken_at: '2026-03-01T08:00:00+07:00' }, null, ACTOR);
    expect(p1).toMatchObject({ customer_id: a.id, url: 'u1', phase: 'truoc', region: null, card_usage_id: null, created_by: 'st_test' });
    expect(p2.phase ?? null).toBeNull();
    expect((await store().listPhotos(a.id)).map((p) => p.url)).toEqual(['u2', 'u1']);
    expect(await auditRows(p1.id, 'create')).toHaveLength(1);
    await expectSpaError(store().addPhoto('khong-co', { url: 'u' }, null, ACTOR), 'not_found', 404);
  });

  it('gộp hồ sơ: chuyển đơn/thẻ/lịch/ví/ảnh, gộp nhãn, lấp ô trống, xoá mềm, audit merge', async () => {
    const keep = await store().createCustomer({ full_name: 'Giữ', phone: '0912000001', tags: ['VIP'], note: 'cũ' }, ACTOR);
    const gone = await store().createCustomer(
      { full_name: 'Gộp', phone: '0912000002', email: 'g@x.vn', code2: 'OLD1', tags: ['Mới', 'vip'], note: 'trùng' },
      ACTOR,
    );
    await seedActivity(b, gone.id);
    await store().addPhoto(gone.id, { url: 'u1' }, null, ACTOR);
    await store().saveMedical(gone.id, { allergies: 'Phấn hoa' }, ACTOR);

    const res = await store().mergeCustomers(keep.id, gone.id, ACTOR);
    expect(res.moved).toEqual({ spa_order: 1, spa_appointment: 1, spa_card: 1, spa_prepaid_card: 1, spa_photo: 1 });
    expect(res.customer.email).toBe('g@x.vn');
    expect(res.customer.code2).toBe('OLD1');
    expect(res.customer.note).toBe('cũ\n— Gộp từ "Gộp" (0912000002): trùng');
    expect(res.customer.tags?.map((t) => t.name)).toEqual(['Mới', 'VIP']);
    expect(await store().getMedical(keep.id)).toMatchObject({ conditions: null, allergies: 'Phấn hoa' });
    await expectSpaError(store().getCustomer(gone.id), 'not_found', 404);
    expect((await store().getCustomer(gone.id, { withDeleted: true })).deleted_at).toBeTruthy();
    expect((await store().customerOverview(keep.id)).debt).toBe(600_000);
    expect(await auditRows(keep.id, 'merge')).toHaveLength(1);
    // Số của hồ sơ đã gộp được giải phóng.
    expect((await store().createCustomer({ full_name: 'Mới', phone: '0912000002' }, ACTOR)).code).toBe('KH-00003');

    await expectSpaError(store().mergeCustomers(keep.id, keep.id, ACTOR), 'invalid', 422);
    await expectSpaError(store().mergeCustomers(keep.id, gone.id, ACTOR), 'not_found', 404);
  });

  it('gộp hồ sơ khi hồ sơ giữ lại ĐÃ có hồ sơ y tế: ô đang có giữ nguyên, chỉ ô trống được lấp', async () => {
    const keep = await store().createCustomer({ full_name: 'Giữ', phone: '0912000001' }, ACTOR);
    const gone = await store().createCustomer({ full_name: 'Gộp', phone: '0912000002' }, ACTOR);
    await store().saveMedical(keep.id, { conditions: 'Tiểu đường', allergies: 'Penicillin', extra: 'Ghi chú giữ' }, ACTOR);
    await store().saveMedical(gone.id, { allergies: 'Phấn hoa', symptoms: 'Mất ngủ', current_need: 'Giảm đau vai', extra: 'Ghi chú gộp' }, ACTOR);

    await store().mergeCustomers(keep.id, gone.id, ACTOR);
    expect(await store().getMedical(keep.id)).toMatchObject({
      conditions: 'Tiểu đường', // có sẵn, bên gộp không có → giữ (trước đây thành NULL)
      allergies: 'Penicillin', // cả hai có → giữ bản của hồ sơ giữ lại
      extra: 'Ghi chú giữ',
      symptoms: 'Mất ngủ', // trống → lấp từ hồ sơ bị gộp
      current_need: 'Giảm đau vai',
      consult_guidance: null,
      consult_target: null,
    });
    expect(await b.rows('spa_medical_record', { customer_id: gone.id })).toHaveLength(0);

    // Bên gộp không có ô nào bổ sung được → hồ sơ y tế giữ lại không đổi.
    const third = await store().createCustomer({ full_name: 'Ba', phone: '0912000003' }, ACTOR);
    await store().saveMedical(third.id, { conditions: 'Huyết áp' }, ACTOR);
    const before = await store().getMedical(keep.id);
    await store().mergeCustomers(keep.id, third.id, ACTOR);
    expect(await store().getMedical(keep.id)).toEqual(before);
  });

  it('danh mục cho form: nhóm, nguồn, nhãn, nhân viên đang làm', async () => {
    await store().createCustomer({ full_name: 'A', phone: '0912000001', tags: ['b', 'A'] }, ACTOR);
    const m = await store().customerMeta();
    expect(m.groups.map((g) => g.id)).toEqual(['cg_lead', 'cg_return', 'cg_vip']);
    expect(m.sources).toHaveLength(5);
    expect(m.tags.map((t) => t.name)).toEqual(['A', 'b']);
    expect(m.staff).toEqual([{ id: 'st_test', full_name: 'Nhân viên test', code: 'NV-09001' }]);
    expect(m.revisit_days).toBe(90);
  });

  describe('HTTP /customers', () => {
    const app = (perms: string[] | null): Hono => b.app((a) => a.route('/', spaCustomerRoutes(b.ctx, b.stores)), perms);
    const send = (a: Hono, method: string, path: string, body: unknown) =>
      a.request(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

    it('tạo 201 rồi đọc lại, sửa, overview, timeline, y tế, ảnh, meta', async () => {
      const a = app(['customer.create', 'customer.view', 'customer.edit', 'customer.list', 'customer.medical.view', 'customer.medical.edit']);
      const res = await send(a, 'POST', '/customers', { full_name: 'Trần B', phone: '0987654321' });
      expect(res.status).toBe(201);
      const created = (await res.json()) as SpaCustomer;
      expect(((await (await a.request(`/customers/${created.id}`)).json()) as SpaCustomer).code).toBe(created.code);
      const patched = await send(a, 'PATCH', `/customers/${created.id}`, { full_name: 'Trần C' });
      expect(patched.status).toBe(200);
      expect(((await patched.json()) as SpaCustomer).full_name).toBe('Trần C');
      expect((await a.request(`/customers/${created.id}/overview`)).status).toBe(200);
      expect((await a.request(`/customers/${created.id}/timeline?size=5`)).status).toBe(200);
      expect((await send(a, 'PUT', `/customers/${created.id}/medical`, { allergies: 'x' })).status).toBe(200);
      expect((await send(a, 'POST', `/customers/${created.id}/photos`, { url: 'u' })).status).toBe(201);
      expect((await a.request('/customers?q=tran')).status).toBe(200);
      expect((await a.request('/customer-meta')).status).toBe(200);
      expect((await a.request('/customers/check-phone?phone=0987654321')).status).toBe(200);
    });

    it('trùng số → 409 duplicate_phone ở ô phone', async () => {
      const a = app(['customer.create']);
      await send(a, 'POST', '/customers', { full_name: 'A', phone: '0987654321' });
      const res = await send(a, 'POST', '/customers', { full_name: 'B', phone: '0987654321' });
      expect(res.status).toBe(409);
      const j = (await res.json()) as { error: { code: string; field?: string } };
      expect(j.error.code).toBe('duplicate_phone');
      expect(j.error.field).toBe('phone');
    });

    it('gộp qua HTTP: 200 và quyền customer.merge', async () => {
      const a = app(['customer.create', 'customer.merge']);
      const k = (await (await send(a, 'POST', '/customers', { full_name: 'A', phone: '0987654321' })).json()) as SpaCustomer;
      const g = (await (await send(a, 'POST', '/customers', { full_name: 'B', phone: '0987654322' })).json()) as SpaCustomer;
      expect((await send(app(['customer.create']), 'POST', '/customers/merge', { keep_id: k.id, merge_id: g.id })).status).toBe(403);
      expect((await send(a, 'POST', '/customers/merge', { keep_id: k.id, merge_id: g.id })).status).toBe(200);
    });

    it('chưa đăng nhập → 401; thiếu quyền → 403', async () => {
      expect((await send(app(null), 'POST', '/customers', { full_name: 'A', phone: '0987654321' })).status).toBe(401);
      expect((await send(app(['customer.view']), 'POST', '/customers', { full_name: 'A', phone: '0987654321' })).status).toBe(403);
    });
  });
});

describe.skipIf(!SPA_TEST_PG_URL)('SpaCustomerStore — Postgres thật, nhiều kết nối', () => {
  it('tạo đồng thời: mã không trùng, cùng số điện thoại chỉ một hồ sơ thắng', async () => {
    const { db, dispose } = await createRealPgSpaDb(6);
    try {
      const store = pgCustomerStore(db);
      const many = await Promise.all(
        Array.from({ length: 12 }, (_, i) => store.createCustomer({ full_name: `K${i}`, phone: `09120000${String(i).padStart(2, '0')}` }, ACTOR)),
      );
      const codes = many.map((c) => c.code).sort();
      expect(new Set(codes).size).toBe(12);
      expect(codes).toEqual(Array.from({ length: 12 }, (_, i) => `KH-${String(i + 1).padStart(5, '0')}`));

      const same = await Promise.allSettled(
        Array.from({ length: 6 }, (_, i) => store.createCustomer({ full_name: `Trùng ${i}`, phone: '0933333333' }, ACTOR)),
      );
      expect(same.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      for (const r of same.filter((r): r is PromiseRejectedResult => r.status === 'rejected')) {
        expect(r.reason).toBeInstanceOf(SpaError);
        expect((r.reason as SpaError).code).toBe('duplicate_phone');
      }
      // Người thua không làm nhảy bộ đếm: mã kế tiếp liền sau 12 + 1 hồ sơ thắng.
      expect((await store.createCustomer({ full_name: 'Sau', phone: '0944444444' }, ACTOR)).code).toBe('KH-00014');

      // Nhiều hồ sơ cùng đổi sang một số: đúng một lần sửa thắng, còn lại 409.
      const upd = await Promise.allSettled(many.slice(0, 5).map((c) => store.updateCustomer(c.id, { phone: '0955555555' }, ACTOR)));
      expect(upd.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      for (const r of upd.filter((r): r is PromiseRejectedResult => r.status === 'rejected')) {
        expect((r.reason as SpaError).code).toBe('duplicate_phone');
      }
    } finally {
      await dispose();
    }
  });

  it('gộp chéo đồng thời (A←B và B←A): đúng một lệnh thắng, không deadlock, không mất dữ liệu', async () => {
    const { db, dispose } = await createRealPgSpaDb(4);
    try {
      const store = pgCustomerStore(db);
      const a = await store.createCustomer({ full_name: 'A', phone: '0911111111', tags: ['x'] }, ACTOR);
      const c = await store.createCustomer({ full_name: 'B', phone: '0922222222', tags: ['y'] }, ACTOR);
      const r = await Promise.allSettled([store.mergeCustomers(a.id, c.id, ACTOR), store.mergeCustomers(c.id, a.id, ACTOR)]);
      const ok = r.filter((x) => x.status === 'fulfilled');
      expect(ok).toHaveLength(1);
      const bad = r.find((x): x is PromiseRejectedResult => x.status === 'rejected')!;
      expect((bad.reason as SpaError).code).toBe('not_found');
      const list = await store.listCustomers(SpaCustomerListQuerySchema.parse({}));
      expect(list.total).toBe(1);
      expect(list.items[0]!.tags!.map((t) => t.name)).toEqual(['x', 'y']);
    } finally {
      await dispose();
    }
  });
});
