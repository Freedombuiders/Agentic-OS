// Bộ test hợp đồng cho SpaAppointmentStore: CÙNG một bộ chạy trên SQLite cũ (legacy) và Postgres (PGlite).
// Postgres thật nhiều kết nối (hai lịch cùng KTV cùng giờ tạo đồng thời) chỉ chạy khi đặt SPA_TEST_PG_URL.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { SpaAppointmentListQuerySchema, SpaSlotQuerySchema, type SpaAppointment, type SpaAppointmentInput } from '@aios/shared';
import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../db/testkit.js';
import type { SpaPg } from '../db/pg.js';
import { SPA_BACKENDS, seedStaff, type SpaTestBackend } from '../testkit.js';
import { SpaApptError, type SpaActor } from './repo.js';
import { spaAppointmentRoutes } from './routes.js';
import { pgAppointmentStore } from './store.js';

const ACTOR: SpaActor = { id: 'st_test', staffId: 'st_test', ip: '127.0.0.1' };
const DAY = '2030-06-10';
const at = (hhmm: string, day = DAY) => `${day}T${hhmm}:00+07:00`;

async function expectApptError(p: Promise<unknown>, code: string, status: number): Promise<SpaApptError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(SpaApptError);
    expect((e as SpaApptError).code).toBe(code);
    expect((e as SpaApptError).status).toBe(status);
    return e as SpaApptError;
  }
  throw new Error(`Mong đợi lỗi ${code}`);
}

async function seed(b: SpaTestBackend): Promise<void> {
  await seedStaff(b);
  await seedStaff(b, 'st_a', 'NV-00101', 'An');
  await seedStaff(b, 'st_b', 'NV-00102', 'Bình');
  await b.insert('spa_service', { id: 'sv_goi', code: 'DV-00001', name: 'Gội dưỡng sinh', price: 200_000, sale_price: 150_000, duration_min: 30 });
  await b.insert('spa_service', { id: 'sv_massage', code: 'DV-00002', name: 'Massage cổ vai gáy', price: 400_000, duration_min: 60 });
  await b.insert('spa_customer', { id: 'cus_1', code: 'KH-00001', full_name: 'Trần Thị Hoa', phone: '0912000001' });
}

const input = (over: Partial<SpaAppointmentInput> = {}): SpaAppointmentInput => ({
  kind: 'cham_soc',
  start_at: `${DAY}T09:00`,
  service_ids: ['sv_goi', 'sv_massage'],
  staff_ids: ['st_a'],
  customer_id: 'cus_1',
  ...over,
});

/** Phần DTO so được giữa hai backend (bỏ id/mã ngẫu nhiên và mốc tạo/sửa). */
const shape = (a: SpaAppointment) => ({
  ...a,
  id: '-',
  code: a.code.length,
  repeat_group_id: a.repeat_group_id ? '+' : null,
  created_at: '-',
  updated_at: '-',
  reminded_at: a.reminded_at ? '+' : null,
  services: [...a.services].sort((x, y) => x.service_id.localeCompare(y.service_id)),
});

const results: Record<string, unknown> = {};

describe.each(SPA_BACKENDS)('SpaAppointmentStore — %s', (name, make) => {
  let b: SpaTestBackend;
  beforeEach(async () => {
    b = await make();
    await seed(b);
  });
  afterEach(async () => {
    await b.close();
  });
  const store = () => b.stores.appointments;

  it('tạo lịch: end_at = start + Σ thời lượng, đọc lại đủ dịch vụ/KTV/khách, audit trong cùng transaction', async () => {
    const r = await store().createAppointment(input({ remind_sms: true, note: 'Khách quen' }), ACTOR);
    const a = r.appointment;
    expect(r.repeats).toEqual([]);
    expect(r.skipped).toEqual([]);
    expect(a.code).toBe('LH-1');
    expect(a).toMatchObject({
      start_at: at('09:00'), end_at: at('10:30'), duration_min: 90, status: 'chua_xac_nhan', source: 'nhan_vien',
      customer_name: 'Trần Thị Hoa', customer_code: 'KH-00001', remind_sms: 1, repeat_index: 0, created_by: 'st_test', note: 'Khách quen',
    });
    expect(a.staff).toEqual([{ staff_id: 'st_a', staff_name: 'An', staff_code: 'NV-00101' }]);
    expect(a.services.map((s) => s.service_id).sort()).toEqual(['sv_goi', 'sv_massage']);
    expect(a.services.find((s) => s.service_id === 'sv_massage')).toMatchObject({ service_name: 'Massage cổ vai gáy', duration_min: 60, price: 400_000 });
    expect(await store().getAppointment(a.id)).toEqual(a);
    expect(await b.rows('spa_audit_log', { entity_id: a.id, action: 'create' })).toHaveLength(1);
    results[`create:${name}`] = shape(a);

    await expectApptError(store().createAppointment(input({ service_ids: ['khong-co'] }), ACTOR), 'not_found', 404);
    await expectApptError(store().getAppointment('khong-co'), 'not_found', 404);
  });

  it('mã lịch tuần tự LH-<số> từ spa_seq: lịch lặp lấy số liên tiếp, lịch trùng giờ bị từ chối không ăn số', async () => {
    // Mã cũ 4 ký tự ngẫu nhiên vẫn nằm cạnh mã mới, không đụng nhau.
    await b.insert('spa_appointment', { id: 'ap_old', code: 'AB2C', kind: 'cham_soc', start_at: at('20:00'), end_at: at('20:30'), status: 'xac_nhan' });
    const r = await store().createAppointment(input({ repeat_rule: 'FREQ=WEEKLY;INTERVAL=1', service_ids: ['sv_goi'] }), ACTOR);
    expect([r.appointment, ...r.repeats].map((a) => a.code)).toEqual(Array.from({ length: 12 }, (_, i) => `LH-${i + 1}`));
    await expectApptError(store().createAppointment(input(), ACTOR), 'staff_busy', 409);
    expect((await store().createAppointment(input({ staff_ids: ['st_b'] }), ACTOR)).appointment.code).toBe('LH-13');
    expect(await b.one('spa_seq', { name: 'appointment' })).toMatchObject({ next: 14 });
  });

  it('trùng giờ KTV → 409 staff_busy kèm clashes; nối đuôi và KTV khác thì được', async () => {
    const first = (await store().createAppointment(input(), ACTOR)).appointment; // 09:00–10:30
    const e = await expectApptError(store().createAppointment(input({ start_at: `${DAY}T10:00`, service_ids: ['sv_goi'] }), ACTOR), 'staff_busy', 409);
    expect(e.extra?.clashes).toEqual([
      { appointment_id: first.id, code: first.code, staff_id: 'st_a', staff_name: 'An', start_at: at('09:00'), end_at: at('10:30'), customer_name: 'Trần Thị Hoa' },
    ]);
    const tail = await store().createAppointment(input({ start_at: `${DAY}T10:30`, service_ids: ['sv_goi'] }), ACTOR);
    expect(tail.appointment.end_at).toBe(at('11:00'));
    await store().createAppointment(input({ start_at: `${DAY}T10:00`, staff_ids: ['st_b'] }), ACTOR);
    expect(await b.rows('spa_appointment')).toHaveLength(3);
  });

  it('lịch lặp: sinh đủ kỳ, kỳ trùng giờ KTV bị bỏ và nêu trong skipped', async () => {
    // Tuần thứ 3 (index 2) KTV An đã bận.
    await store().createAppointment(input({ start_at: '2030-06-24T09:30', service_ids: ['sv_goi'] }), ACTOR);
    const r = await store().createAppointment(input({ repeat_rule: 'FREQ=WEEKLY;INTERVAL=1', service_ids: ['sv_massage'] }), ACTOR);
    expect(r.repeats).toHaveLength(10);
    expect(r.skipped).toEqual([{ start_at: at('09:00', '2030-06-24'), reason: 'staff_busy' }]);
    expect(r.appointment.repeat_group_id).toBe(r.appointment.id);
    expect(r.repeats[0]).toMatchObject({ start_at: at('09:00', '2030-06-17'), repeat_index: 1, repeat_group_id: r.appointment.id });
    expect(r.repeats.at(-1)).toMatchObject({ start_at: at('09:00', '2030-08-26'), repeat_index: 11 });
    expect(await b.rows('spa_audit_log', { action: 'create_repeat' })).toHaveLength(10);
  });

  it('sửa lịch: dời giờ tính lại end_at, đổi dịch vụ/KTV, sửa vào giờ bận → 409', async () => {
    const a = (await store().createAppointment(input(), ACTOR)).appointment;
    const other = (await store().createAppointment(input({ start_at: `${DAY}T14:00`, staff_ids: ['st_b'], service_ids: ['sv_goi'] }), ACTOR)).appointment;

    const moved = await store().updateAppointment(a.id, { start_at: `${DAY}T11:00`, service_ids: ['sv_goi'], note: 'Đổi giờ' }, ACTOR);
    expect(moved).toMatchObject({ start_at: at('11:00'), end_at: at('11:30'), duration_min: 30, note: 'Đổi giờ' });
    expect(moved.services.map((s) => s.service_id)).toEqual(['sv_goi']);

    await expectApptError(store().updateAppointment(a.id, { start_at: `${DAY}T14:00`, staff_ids: ['st_b'] }, ACTOR), 'staff_busy', 409);
    const swapped = await store().updateAppointment(a.id, { staff_ids: ['st_b'] }, ACTOR);
    expect(swapped.staff.map((s) => s.staff_id)).toEqual(['st_b']);
    expect(await b.rows('spa_audit_log', { entity_id: a.id, action: 'update' })).toHaveLength(2);
    // Sửa chính nó (cùng giờ) không tính là trùng với bản thân.
    await store().updateAppointment(other.id, { note: 'x' }, ACTOR);
  });

  it('trạng thái: máy trạng thái, huỷ trả giờ cho KTV, lịch huỷ không sửa được', async () => {
    const a = (await store().createAppointment(input(), ACTOR)).appointment;
    await expectApptError(store().setStatus(a.id, 'da_den', ACTOR), 'conflict', 409);
    expect((await store().setStatus(a.id, 'xac_nhan', ACTOR)).status).toBe('xac_nhan');
    expect((await store().setStatus(a.id, 'huy', ACTOR)).status).toBe('huy');
    await expectApptError(store().updateAppointment(a.id, { note: 'x' }, ACTOR), 'conflict', 409);
    // Lịch huỷ không còn chiếm giờ.
    await store().createAppointment(input(), ACTOR);
    expect(await b.rows('spa_audit_log', { entity_id: a.id, action: 'status:huy' })).toHaveLength(1);
  });

  it('gán KTV: lịch online chưa ai nhận rời dải chưa nhận; gán vào giờ bận → 409', async () => {
    await store().createAppointment(input(), ACTOR); // An bận 09:00–10:30
    const online = (await store().createAppointment(input({ staff_ids: [], source: 'online', start_at: `${DAY}T09:30`, service_ids: ['sv_goi'] }), ACTOR)).appointment;
    expect(online.status).toBe('dat_online');
    const board0 = await store().board(DAY);
    expect(board0.unassigned.map((x) => x.id)).toEqual([online.id]);

    await expectApptError(store().assignStaff(online.id, ['st_a'], ACTOR), 'staff_busy', 409);
    const got = await store().assignStaff(online.id, ['st_b'], ACTOR);
    expect(got.status).toBe('chua_xac_nhan');
    expect(got.staff.map((s) => s.staff_id)).toEqual(['st_b']);
  });

  it('nhắc hẹn: bật SMS, ghi lần gửi', async () => {
    const a = (await store().createAppointment(input(), ACTOR)).appointment;
    expect(a.remind_sms).toBe(0);
    const r1 = await store().remind(a.id, { remind_sms: true }, ACTOR);
    expect(r1).toMatchObject({ remind_sms: 1, reminded_at: null });
    const r2 = await store().remind(a.id, { sent: true }, ACTOR);
    expect(r2.remind_sms).toBe(1);
    expect(r2.reminded_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);
    expect(await b.rows('spa_audit_log', { entity_id: a.id, action: 'remind' })).toHaveLength(2);
  });

  it('khung giờ trống: chặn khung chồng lịch bận, exclude_id bỏ qua chính lịch đang sửa', async () => {
    const a = (await store().createAppointment(input({ start_at: `${DAY}T10:00`, service_ids: ['sv_massage'] }), ACTOR)).appointment; // 10:00–11:00
    const q = (over: Record<string, unknown> = {}) => SpaSlotQuerySchema.parse({ service_ids: 'sv_massage', date: DAY, staff_id: 'st_a', ...over });
    const r = await store().slots(q());
    expect(r).toMatchObject({ date: DAY, duration_min: 60, slot_min: 30 });
    expect(r.staff).toHaveLength(1);
    const free = (hhmm: string) => r.staff[0]!.slots.find((s) => s.start_at === at(hhmm))?.free;
    expect([free('08:00'), free('09:00'), free('09:30'), free('10:00'), free('10:30'), free('11:00')]).toEqual([true, true, false, false, false, true]);
    expect(r.staff[0]!.slots.at(-1)).toMatchObject({ start_at: at('19:00'), end_at: at('20:00') });
    expect(r.staff[0]!.free_count).toBe(r.staff[0]!.slots.length - 3);
    const ex = await store().slots(q({ exclude_id: a.id }));
    expect(ex.staff[0]!.free_count).toBe(ex.staff[0]!.slots.length);
    const all = await store().slots(SpaSlotQuerySchema.parse({ service_ids: 'sv_goi', date: DAY }));
    expect(all.staff.map((s) => s.staff_id).sort()).toEqual(['st_a', 'st_b', 'st_test']);
    results[`slots:${name}`] = r;
  });

  it('danh sách + màn lịch: lọc theo khoảng, trạng thái, KTV, từ khoá; cột KTV và quyền own_only', async () => {
    const a1 = (await store().createAppointment(input(), ACTOR)).appointment;
    const a2 = (await store().createAppointment(input({ start_at: `${DAY}T13:00`, staff_ids: ['st_b'], customer_id: undefined, walkin_name: 'Khách lẻ', walkin_phone: '0988777666' }), ACTOR)).appointment;
    await store().createAppointment(input({ start_at: '2030-06-11T09:00' }), ACTOR);
    const lq = (q: Record<string, unknown> = {}) => SpaAppointmentListQuerySchema.parse(q);

    expect((await store().listAppointments(lq())).total).toBe(3);
    const day = await store().listAppointments(lq({ from: DAY, to: DAY }));
    expect(day.items.map((x) => x.id)).toEqual([a1.id, a2.id]);
    expect(day.missing_duration).toEqual({ count: 0, names: [] });
    expect((await store().listAppointments(lq({ to: DAY, sort: 'start_desc' }))).items.map((x) => x.id)).toEqual([a2.id, a1.id]);
    expect((await store().listAppointments(lq({ staff_id: 'st_b' }))).items.map((x) => x.id)).toEqual([a2.id]);
    expect((await store().listAppointments(lq({ q: 'hoa' }))).total).toBe(2);
    expect((await store().listAppointments(lq({ q: '0988' }))).items.map((x) => x.id)).toEqual([a2.id]);
    expect((await store().listAppointments(lq({ q: a2.code.toLowerCase() }))).items.map((x) => x.id)).toEqual([a2.id]);
    expect((await store().listAppointments(lq({ status: 'xac_nhan' }))).total).toBe(0);
    const p2 = await store().listAppointments(lq({ size: 2, page: 2 }));
    expect(p2).toMatchObject({ total: 3, page: 2, size: 2 });
    expect(p2.items).toHaveLength(1);

    const bd = await store().board(DAY);
    expect(bd).toMatchObject({ date: DAY, total: 2, by_status: { chua_xac_nhan: 2 }, scoped_to_self: false, slot_min: 30, open_min: 450, close_min: 900 });
    expect(bd.columns.find((c) => c.staff_id === 'st_a')!.items.map((x) => x.id)).toEqual([a1.id]);
    expect(bd.columns.find((c) => c.staff_id === 'st_b')!.items.map((x) => x.id)).toEqual([a2.id]);

    const own: SpaActor = { id: 'st_b', staffId: 'st_b', perms: ['scope.appointment.own_only'] };
    expect((await store().board(DAY, own)).columns.map((c) => c.staff_id)).toEqual(['st_b']);
    expect((await store().listAppointments(lq({ staff_id: 'st_a' }), own)).items.map((x) => x.id)).toEqual([a2.id]);
    await expectApptError(store().getAppointment(a1.id, own), 'not_found', 404);
    results[`board:${name}`] = { ...bd, columns: bd.columns.map((c) => ({ ...c, items: c.items.map(shape) })), unassigned: bd.unassigned.map(shape) };
  });

  it('tạo đơn từ lịch: đơn + dòng cùng transaction, lịch thành "đã đến"; tạo lần hai / xoá lịch có đơn → 409', async () => {
    const a = (await store().createAppointment(input({ status: 'xac_nhan' }), ACTOR)).appointment;
    const r = await store().createOrderFromAppointment(a.id, ACTOR);
    expect(r.order).toMatchObject({ code: 'ĐH-1', total: 550_000, status: 'cho_thanh_toan' });
    expect(r.appointment).toMatchObject({ status: 'da_den', order_id: r.order.id, order_code: 'ĐH-1' });
    const order = await b.one('spa_order', { id: r.order.id });
    expect(order).toMatchObject({ customer_id: 'cus_1', kind: 'ban', subtotal: 550_000, total: 550_000, paid: 0, debt: 550_000, created_by: 'st_test' });
    const lines = await b.rows('spa_order_line', { order_id: r.order.id });
    expect(lines.map((l) => [l.service_id, l.kind, l.unit_price, l.amount, l.staff_id]).sort()).toEqual([
      ['sv_goi', 'dich_vu', 150_000, 150_000, 'st_a'],
      ['sv_massage', 'dich_vu', 400_000, 400_000, 'st_a'],
    ]);
    expect(await b.rows('spa_audit_log', { entity_id: r.order.id, action: 'create_from_appointment' })).toHaveLength(1);

    await expectApptError(store().createOrderFromAppointment(a.id, ACTOR), 'conflict', 409);
    await expectApptError(store().removeAppointment(a.id, ACTOR), 'conflict', 409);

    const c = (await store().createAppointment(input({ start_at: `${DAY}T15:00` }), ACTOR)).appointment;
    await store().setStatus(c.id, 'huy', ACTOR);
    await expectApptError(store().createOrderFromAppointment(c.id, ACTOR), 'conflict', 409);
    await store().removeAppointment(c.id, ACTOR);
    expect(await b.one('spa_appointment', { id: c.id })).toBeUndefined();
    expect(await b.rows('spa_appointment_staff', { appointment_id: c.id })).toEqual([]);
    expect(await b.rows('spa_audit_log', { entity_id: c.id, action: 'delete' })).toHaveLength(1);
  });

  it('route: 201 khi tạo, 409 staff_busy đúng thân lỗi, 404 khi không có', async () => {
    const perms = ['appointment.list', 'appointment.create', 'appointment.edit', 'appointment.delete', 'appointment.remind', 'order.create'];
    const app = b.app((a) => a.route('/', spaAppointmentRoutes(b.ctx, b.stores)), perms);
    const post = (body: unknown) => app.request('/appointments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const r1 = await post(input());
    expect(r1.status).toBe(201);
    const r2 = await post(input({ start_at: `${DAY}T09:15` }));
    expect(r2.status).toBe(409);
    const body = (await r2.json()) as { error: { code: string; clashes: unknown[] } };
    expect(body.error.code).toBe('staff_busy');
    expect(body.error.clashes).toHaveLength(1);
    expect((await app.request('/appointments/khong-co')).status).toBe(404);
    const board = await app.request(`/appointments/board?date=${DAY}`);
    expect(((await board.json()) as { total: number }).total).toBe(1);
    // KTV không tồn tại: cả hai backend chặn bằng khoá ngoại → 422.
    const r3 = await post(input({ start_at: `${DAY}T18:00`, staff_ids: ['khong-co'] }));
    expect(r3.status).toBe(422);
  });
});

describe('SpaAppointmentStore — hai backend trả cùng DTO', () => {
  it('tạo lịch, khung giờ trống, màn lịch giống nhau', () => {
    const [l, p] = SPA_BACKENDS.map(([n]) => n);
    for (const k of ['create', 'slots', 'board']) {
      expect(results[`${k}:${p}`], k).toEqual(results[`${k}:${l}`]);
    }
  });
});

describe.skipIf(!SPA_TEST_PG_URL)('SpaAppointmentStore — Postgres thật, đồng thời', () => {
  let db: SpaPg;
  let dispose: () => Promise<void>;
  beforeEach(async () => {
    ({ db, dispose } = await createRealPgSpaDb(6));
    for (const [id, code, name] of [['st_test', 'NV-09001', 'Test'], ['st_a', 'NV-00101', 'An'], ['st_b', 'NV-00102', 'Bình']]) {
      await sql`INSERT INTO spa_staff (id, code, full_name, phone, email, joined_at) VALUES (${id}, ${code}, ${name}, '0900000000', ${`${id}@x.vn`}, '2026-01-01')`.execute(db);
    }
    await sql`INSERT INTO spa_service (id, code, name, price, duration_min) VALUES ('sv_goi', 'DV-00001', 'Gội', 100000, 60)`.execute(db);
  });
  afterEach(async () => {
    await dispose();
  });

  it('hai lịch cùng KTV cùng giờ tạo đồng thời: đúng một lịch thành công, lịch kia 409 staff_busy', async () => {
    const store = pgAppointmentStore(db);
    for (let round = 0; round < 5; round++) {
      const start = `2030-07-0${round + 1}T10:00`;
      const res = await Promise.allSettled(
        [0, 1, 2].map(() => store.createAppointment({ kind: 'cham_soc', start_at: start, service_ids: ['sv_goi'], staff_ids: ['st_a'] }, ACTOR)),
      );
      expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      for (const r of res.filter((x): x is PromiseRejectedResult => x.status === 'rejected')) {
        expect(r.reason).toBeInstanceOf(SpaApptError);
        expect((r.reason as SpaApptError).code).toBe('staff_busy');
      }
    }
    const n = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_appointment`.execute(db);
    expect(n.rows[0]!.n).toBe(5);
  });

  it('gán cùng KTV cho hai lịch chồng giờ đồng thời / dời giờ đồng thời: chỉ một thành công', async () => {
    const store = pgAppointmentStore(db);
    const mk = async (staff: string[]) =>
      (await store.createAppointment({ kind: 'cham_soc', start_at: '2030-07-10T10:00', service_ids: ['sv_goi'], staff_ids: staff, source: 'online' }, ACTOR)).appointment;
    const [u1, u2] = [await mk([]), await mk([])];
    const res = await Promise.allSettled([store.assignStaff(u1.id, ['st_b'], ACTOR), store.assignStaff(u2.id, ['st_b'], ACTOR)]);
    expect(res.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);

    const x1 = (await store.createAppointment({ kind: 'cham_soc', start_at: '2030-07-11T08:00', service_ids: ['sv_goi'], staff_ids: ['st_a'] }, ACTOR)).appointment;
    const x2 = (await store.createAppointment({ kind: 'cham_soc', start_at: '2030-07-11T12:00', service_ids: ['sv_goi'], staff_ids: ['st_a'] }, ACTOR)).appointment;
    const mv = await Promise.allSettled([
      store.updateAppointment(x1.id, { start_at: '2030-07-11T15:00' }, ACTOR),
      store.updateAppointment(x2.id, { start_at: '2030-07-11T15:30' }, ACTOR),
    ]);
    expect(mv.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('tạo lịch đồng thời nhiều kết nối: mã LH- không trùng, liên tiếp', async () => {
    const store = pgAppointmentStore(db);
    const res = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        store.createAppointment({ kind: 'cham_soc', start_at: `2030-08-${String(i + 1).padStart(2, '0')}T10:00`, service_ids: ['sv_goi'], staff_ids: ['st_a'] }, ACTOR),
      ),
    );
    const codes = res.map((r) => r.appointment.code).sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)));
    expect(codes).toEqual(Array.from({ length: 12 }, (_, i) => `LH-${i + 1}`));
  });

  it('bấm "Tạo đơn" hai lần cùng lúc: chỉ ra một đơn', async () => {
    const store = pgAppointmentStore(db);
    const a = (await store.createAppointment({ kind: 'cham_soc', start_at: '2030-07-12T10:00', service_ids: ['sv_goi'], staff_ids: ['st_a'] }, ACTOR)).appointment;
    const res = await Promise.allSettled([store.createOrderFromAppointment(a.id, ACTOR), store.createOrderFromAppointment(a.id, ACTOR)]);
    expect(res.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const n = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_order`.execute(db);
    expect(n.rows[0]!.n).toBe(1);
  });
});
