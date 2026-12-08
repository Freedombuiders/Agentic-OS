// Bộ test hợp đồng cho SpaOrderStore: CÙNG một bộ chạy trên SQLite cũ (legacy) và Postgres (PGlite).
// Đây là lát cắt tiền: mỗi con số dưới đây tính tay theo 04-business-rules.md, không lấy ngược từ kết quả hàm.
// Cuối file: tranh chấp đồng thời trên Postgres thật (chỉ chạy khi đặt SPA_TEST_PG_URL).
import type { Hono } from 'hono';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../db/testkit.js';
import type { SpaPg } from '../db/pg.js';
import { pgIdempotency } from '../db/idempotency.js';
import { makeLegacyBackend, makePgliteBackend, seedStaff, SPA_BACKENDS, type SpaTestBackend } from '../testkit.js';
import { SpaOrderError } from './money.js';
import type { SpaActor } from './repo.js';
import { spaOrderRoutes } from './routes.js';
import { pgOrderStore, type SpaOrderStore } from './store.js';
import { pgFinanceStore } from '../finance/store.js';
import { pgCardStore } from '../card/store.js';

type Row = Record<string, unknown>;

const ACTOR: SpaActor = { staffId: 'st_test', ip: '127.0.0.1' };
/** Thời điểm có múi giờ: SQLite giữ nguyên văn, Postgres trả lại cùng khuôn +07:00. */
const AT = '2026-11-15T12:00:00+07:00';
const AT2 = '2026-11-16T12:00:00+07:00';

const ALL_PERMS = [
  'order.list', 'order.view', 'order.print', 'order.create', 'order.edit', 'order.pay', 'order.payment.delete',
  'order.refund', 'order.cancel', 'order.commission.view', 'order.commission.edit',
];

const product = (name: string, unit_price: number, qty = 1, discount = 0) => ({ kind: 'san_pham', name_snapshot: name, unit_price, qty, discount });
const walkin = (lines: unknown[], extra: Row = {}) => ({ walkin: { name: 'Khách lẻ', phone: '0911000111' }, lines, ordered_at: AT, ...extra });

async function expectOrderError(p: Promise<unknown>, code: string, status: number): Promise<void> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(SpaOrderError);
    expect({ code: (e as SpaOrderError).code, status: (e as SpaOrderError).status }).toEqual({ code, status });
    return;
  }
  throw new Error(`Mong đợi lỗi ${code}`);
}

/** Ghi đè cột của một hàng (giả lập ai đó sửa thẳng DB) — chạy được trên cả hai backend. */
async function tamper(b: SpaTestBackend, table: string, set: Row, where: Row): Promise<void> {
  if (b.pg) {
    const s = sql.join(Object.entries(set).map(([k, v]) => sql`${sql.ref(k)} = ${v}`));
    const w = sql.join(Object.entries(where).map(([k, v]) => sql`${sql.ref(k)} = ${v}`), sql` AND `);
    await sql`UPDATE ${sql.table(table)} SET ${s} WHERE ${w}`.execute(b.pg);
    return;
  }
  const sk = Object.keys(set);
  const wk = Object.keys(where);
  b.sqlite
    .prepare(`UPDATE ${table} SET ${sk.map((k) => `"${k}" = ?`).join(', ')} WHERE ${wk.map((k) => `"${k}" = ?`).join(' AND ')}`)
    .run(...([...sk.map((k) => set[k]), ...wk.map((k) => where[k])] as never[]));
}

async function seedCatalog(b: SpaTestBackend): Promise<void> {
  await seedStaff(b, 'st_ktv', 'NV-09002', 'KTV Lan');
  await b.insert('spa_customer', { id: 'cu1', code: 'KH-90001', full_name: 'Chị Hoa', phone: '0912345678' });
  await b.insert('spa_service', { id: 'sv1', code: 'DV-90001', name: 'Gội dưỡng sinh', price: 300_000, sale_price: 250_000, duration_min: 45 });
  await b.insert('spa_package', { id: 'pk1', code: 'GOI-90001', name: 'Gói 10 buổi gội', face_value: 3_000_000, sale_price: 2_500_000 });
  await b.insert('spa_package_service', { package_id: 'pk1', service_id: 'sv1', sessions: 10, unit_price: 250_000 });
  await b.insert('spa_commission_rule', { id: 'cr1', target: 'service', target_id: 'sv1', role: 'ktv', basis: 'phan_tram', amount: 0, rate: 10 });
  await b.insert('spa_commission_rule', { id: 'cr2', target: 'service', target_id: 'sv1', role: 'tu_van', basis: 'tien_tour', amount: 20_000, rate: 0 });
}

/** Bỏ các trường khác nhau tự nhiên giữa hai lần chạy (id ngẫu nhiên, giờ máy) để so DTO hai backend. */
function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object') {
    const out: Row = {};
    for (const [k, x] of Object.entries(v as Row)) {
      if (['id', 'order_id', 'line_id', 'created_at', 'updated_at', 'cancelled_at', 'reverses_payment_id', 'cardIds'].includes(k)) {
        out[k] = x === null ? null : typeof x;
        continue;
      }
      if (k === 'paid_at' && typeof x === 'string') {
        out[k] = 'string';
        continue;
      }
      out[k] = stable(x);
    }
    return out;
  }
  return v;
}

describe.each(SPA_BACKENDS)('SpaOrderStore — %s', (_name, make) => {
  let b: SpaTestBackend;
  let s: SpaOrderStore;
  beforeEach(async () => {
    b = await make();
    s = b.stores.orders;
    await seedStaff(b);
  });
  afterEach(async () => {
    await b.close();
  });

  it('tạo đơn: server tự tính tiền theo đúng thứ tự giảm dòng → giảm đơn → phụ thu → VAT', async () => {
    const out = await s.createOrder(
      walkin([product('Dầu gội detox', 450_000, 2), product('Serum', 1_200_000, 1, 200_000)], {
        discount_percent: 10,
        service_charge_percent: 5,
        vat_percent: 8,
      }),
      ACTOR,
    );
    const o = out.order;
    // 900.000 + 1.000.000 = 1.900.000; giảm 10% = 190.000; phụ thu 5% của 1.710.000 = 85.500; VAT 8% của 1.795.500 = 143.640.
    expect([o.subtotal, o.discount, o.service_charge, o.vat, o.total, o.paid, o.debt]).toEqual([
      1_900_000, 190_000, 85_500, 143_640, 1_939_140, 0, 1_939_140,
    ]);
    expect(o.status).toBe('cho_thanh_toan');
    expect(o.code).toBe('ĐH-1');
    expect(o.customer_name).toBe('Khách lẻ');
    expect(o.created_by_name).toBe('Nhân viên test');
    expect((o.lines as Row[]).map((l) => l.amount)).toEqual([900_000, 1_000_000]);
    expect(out.cards).toEqual({ outcome: 'none', cardIds: [] });
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  it('tạo đơn: lỗi nghiệp vụ giữ đúng mã', async () => {
    await expectOrderError(s.createOrder({ walkin: { name: 'A' }, lines: [] }, ACTOR), 'bad_request', 400);
    await expectOrderError(s.createOrder({ lines: [product('Serum', 100_000)] }, ACTOR), 'bad_request', 400);
    await expectOrderError(s.createOrder(walkin([{ kind: 'xyz' }]), ACTOR), 'bad_request', 400);
    await expectOrderError(s.createOrder(walkin([{ kind: 'dich_vu', service_id: 'khong_co' }]), ACTOR), 'not_found', 404);
    await expectOrderError(s.createOrder(walkin([product('Serum', 100_000)], { expect: { total: 99_999 } }), ACTOR), 'amount_mismatch', 422);
    // Thu thừa ngay lúc tạo đơn.
    await expectOrderError(
      s.createOrder(walkin([product('Serum', 100_000)], { payments: [{ method: 'tien_mat', amount: 150_000 }] }), ACTOR),
      'overpay',
      422,
    );
    await expectOrderError(s.createOrder(walkin([product('Serum', 100_000)], { payments: [{ method: 'bitcoin', amount: 1 }] }), ACTOR), 'bad_request', 400);
    // Không lệnh hỏng nào để lại dấu vết.
    expect(await b.rows('spa_order')).toEqual([]);
    expect(await b.rows('spa_payment')).toEqual([]);
  });

  it('ảnh chụp giá từ danh mục: sale_price > 0 thì ưu tiên', async () => {
    await seedCatalog(b);
    const { order } = await s.createOrder({ customer_id: 'cu1', ordered_at: AT, lines: [{ kind: 'dich_vu', service_id: 'sv1', qty: 2 }] }, ACTOR);
    const l = (order.lines as Row[])[0]!;
    expect([l.name_snapshot, l.unit_price, l.amount]).toEqual(['Gội dưỡng sinh', 250_000, 500_000]);
    expect([order.customer_name, order.customer_phone]).toEqual(['Chị Hoa', '0912345678']);
  });

  it('thu tiền: ghi_no → da_thanh_toan; thu thừa bị chặn; đơn huỷ không thu được', async () => {
    const { order } = await s.createOrder(walkin([product('Gói chăm sóc', 5_000_000)]), ACTOR);
    const id = String(order.id);
    const a = await s.addPayment(id, { method: 'tien_mat', amount: 2_000_000, paid_at: AT }, ACTOR);
    expect([a.paid, a.debt, a.status]).toEqual([2_000_000, 3_000_000, 'ghi_no']);
    await expectOrderError(s.addPayment(id, { method: 'tien_mat', amount: 3_000_001 }, ACTOR), 'overpay', 422);
    await expectOrderError(s.addPayment(id, { method: 'tien_mat', amount: 0 }, ACTOR), 'bad_request', 400);
    await expectOrderError(s.addPayment('khong_co', { method: 'tien_mat', amount: 1 }, ACTOR), 'not_found', 404);
    const full = await s.addPayment(id, { method: 'chuyen_khoan', amount: 3_000_000, paid_at: AT2 }, ACTOR);
    expect([full.paid, full.debt, full.status]).toEqual([5_000_000, 0, 'da_thanh_toan']);
    expect((full.payments as Row[]).map((p) => [p.code, p.amount, p.method])).toEqual([
      ['#0000001', 2_000_000, 'tien_mat'],
      ['#0000002', 3_000_000, 'chuyen_khoan'],
    ]);
    // Mỗi phiếu thu sinh đúng một phiếu quỹ PT-, cùng bộ đếm với phiếu thu tay.
    const cash = await b.rows('spa_cash_entry', {}, 'code');
    expect(cash.map((r) => [r.code, r.kind, Number(r.amount), r.category_id, r.reason])).toEqual([
      ['PT-000001', 'thu', 2_000_000, 'cc_sales', 'Bán hàng'],
      ['PT-000002', 'thu', 3_000_000, 'cc_sales', 'Bán hàng'],
    ]);

    const other = (await s.createOrder(walkin([product('Serum', 100_000)]), ACTOR)).order;
    await s.cancelOrder(String(other.id), 'Khách không lấy', ACTOR);
    await expectOrderError(s.addPayment(String(other.id), { method: 'tien_mat', amount: 1 }, ACTOR), 'conflict', 409);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  it('hoàn tiền: không vượt số đã thu, ra phiếu chi PC-, đơn về ghi nợ', async () => {
    const { order } = await s.createOrder(
      walkin([product('Liệu trình', 3_000_000)], { payments: [{ method: 'tien_mat', amount: 3_000_000, paid_at: AT }] }),
      ACTOR,
    );
    const id = String(order.id);
    expect(order.status).toBe('da_thanh_toan');
    await expectOrderError(s.refundOrder(id, { amount: 3_000_001, reason: 'quá' }, ACTOR), 'bad_request', 422);
    await expectOrderError(s.refundOrder(id, { amount: 100 }, ACTOR), 'bad_request', 400);
    const r = await s.refundOrder(id, { amount: 1_000_000, method: 'tien_mat', reason: 'Khách đổi ý', paid_at: AT2 }, ACTOR);
    expect([r.paid, r.debt, r.status]).toEqual([2_000_000, 1_000_000, 'ghi_no']);
    const neg = (r.payments as Row[]).find((p) => Number(p.amount) < 0)!;
    expect(neg.note).toBe('Hoàn tiền: Khách đổi ý');
    const cash = await b.rows('spa_cash_entry', {}, 'code');
    expect(cash.map((e) => [e.code, e.kind, Number(e.amount), e.reason])).toEqual([
      ['PC-000001', 'chi', 1_000_000, 'Hoàn tiền bán hàng'],
      ['PT-000001', 'thu', 3_000_000, 'Bán hàng'],
    ]);
    // Hoàn tiếp đúng phần còn lại được, hoàn thêm một đồng thì không.
    await s.refundOrder(id, { amount: 2_000_000, reason: 'Hoàn hết' }, ACTOR);
    await expectOrderError(s.refundOrder(id, { amount: 1, reason: 'thêm' }, ACTOR), 'bad_request', 422);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  it('đối ứng phiếu thu: phiếu gốc giữ nguyên, chỉ đối ứng một lần, không đối ứng phiếu đối ứng', async () => {
    const { order } = await s.createOrder(walkin([product('Liệu trình', 3_000_000)]), ACTOR);
    const id = String(order.id);
    const paid = await s.addPayment(id, { method: 'tien_mat', amount: 3_000_000, paid_at: AT }, ACTOR);
    const pay = (paid.payments as Row[])[0]!;
    await expectOrderError(s.reversePayment(id, String(pay.id), '  ', ACTOR), 'bad_request', 400);
    await expectOrderError(s.reversePayment(id, 'khong_co', 'x', ACTOR), 'not_found', 404);

    const after = await s.reversePayment(id, String(pay.id), 'Ghi nhầm phương thức', ACTOR);
    const pays = after.payments as Row[];
    expect(pays).toHaveLength(2);
    const rev = pays.find((p) => p.reverses_payment_id === pay.id)!;
    expect([rev.amount, rev.method, rev.note]).toEqual([-3_000_000, 'tien_mat', `Đối ứng phiếu ${pay.code}: Ghi nhầm phương thức`]);
    expect([after.paid, after.status]).toEqual([0, 'cho_thanh_toan']);

    await expectOrderError(s.reversePayment(id, String(pay.id), 'lần nữa', ACTOR), 'conflict', 409);
    await expectOrderError(s.reversePayment(id, String(rev.id), 'đối ứng của đối ứng', ACTOR), 'conflict', 409);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  it('huỷ đơn: có dấu vết, bỏ hoa hồng chưa chi; đơn đã thanh toán phải hoàn trước', async () => {
    const { order } = await s.createOrder(
      walkin([product('Serum', 500_000)], { payments: [{ method: 'tien_mat', amount: 500_000, paid_at: AT }] }),
      ACTOR,
    );
    const id = String(order.id);
    await expectOrderError(s.cancelOrder(id, 'thử', ACTOR), 'conflict', 409);
    await s.refundOrder(id, { amount: 500_000, reason: 'Trả hàng' }, ACTOR);
    await expectOrderError(s.cancelOrder(id, '', ACTOR), 'bad_request', 400);
    const c = await s.cancelOrder(id, ' Khách không tới ', ACTOR);
    expect([c.status, c.cancel_reason, typeof c.cancelled_at]).toEqual(['huy', 'Khách không tới', 'string']);
    expect((c.lines as unknown[]).length).toBe(1);
    await expectOrderError(s.cancelOrder(id, 'lần hai', ACTOR), 'conflict', 409);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
    expect((await s.orderAudit(id)).map((a) => a.action).sort()).toEqual(['cancel', 'create', 'create', 'create', 'refund']);
  });

  it('sửa đơn: chưa thu thì đổi dòng được; thu rồi thì khoá phần tiền, phần khác vẫn sửa', async () => {
    const { order } = await s.createOrder(walkin([product('Serum', 1_000_000)]), ACTOR);
    const id = String(order.id);
    const u = await s.updateOrder(id, { lines: [product('Serum', 2_000_000), product('Dầu gội', 300_000, 2)], discount_amount: 100_000 }, ACTOR);
    expect([u.subtotal, u.discount, u.total]).toEqual([2_600_000, 100_000, 2_500_000]);
    expect((u.lines as Row[]).map((l) => [l.name_snapshot, l.sort])).toEqual([['Serum', 0], ['Dầu gội', 1]]);
    await s.addPayment(id, { method: 'tien_mat', amount: 1_000_000, paid_at: AT }, ACTOR);
    await expectOrderError(s.updateOrder(id, { lines: [product('Serum', 1)] }, ACTOR), 'order_locked', 409);
    await expectOrderError(s.updateOrder(id, { vat_percent: 8 }, ACTOR), 'order_locked', 409);
    const noted = await s.updateOrder(id, { note: 'Khách hẹn quay lại', room_bed: 'P2-G1' }, ACTOR);
    expect([noted.note, noted.room_bed, noted.total]).toEqual(['Khách hẹn quay lại', 'P2-G1', 2_500_000]);
    const audit = await b.rows('spa_audit_log', { entity: 'spa_order', entity_id: id, action: 'update' });
    expect(audit).toHaveLength(2);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  it('hoa hồng: sinh khi đơn sang ghi_no/da_thanh_toan, sửa tay có audit, đã chi thì cần quyền', async () => {
    await seedCatalog(b);
    const { order, commissions } = await s.createOrder(
      { customer_id: 'cu1', ordered_at: AT, consultant_staff_id: 'st_test', lines: [{ kind: 'dich_vu', service_id: 'sv1', qty: 2, staff_id: 'st_ktv' }] },
      ACTOR,
    );
    expect(commissions).toBe(0); // chưa thu đồng nào → chưa sinh
    const id = String(order.id);
    await s.addPayment(id, { method: 'tien_mat', amount: 200_000, paid_at: AT }, ACTOR);
    const list = await s.listCommissions(id);
    // KTV 10% của 500.000 = 50.000; tư vấn tiền tour 20.000 × 2 = 40.000.
    expect(list.map((c) => [c.role, c.staff_id, c.amount, c.revenue, c.line_name, c.staff_name])).toEqual([
      ['ktv', 'st_ktv', 50_000, 500_000, 'Gội dưỡng sinh', 'KTV Lan'],
      ['tu_van', 'st_test', 40_000, 500_000, 'Gội dưỡng sinh', 'Nhân viên test'],
    ]);
    const ktv = list.find((c) => c.role === 'ktv')!;
    const edited = await s.updateCommissions(id, [{ id: ktv.id, amount: 55_000, note: 'Thưởng thêm' }], ACTOR, false);
    expect(edited.find((c) => c.id === ktv.id)).toMatchObject({ amount: 55_000, note: 'Thưởng thêm' });
    expect(await b.rows('spa_audit_log', { entity: 'spa_commission', entity_id: String(ktv.id) })).toHaveLength(1);

    await tamper(b, 'spa_commission', { paid_at: AT2 }, { id: String(ktv.id) });
    await expectOrderError(s.updateCommissions(id, [{ id: ktv.id, amount: 1 }], ACTOR, false), 'forbidden', 403);
    await expectOrderError(s.updateCommissions(id, [{ id: 'khong_co', amount: 1 }], ACTOR, true), 'not_found', 404);
    await expectOrderError(s.updateCommissions(id, [], ACTOR, true), 'bad_request', 400);
    // Thu tiếp: dòng đã chi giữ nguyên, dòng chưa chi sinh lại.
    await s.addPayment(id, { method: 'tien_mat', amount: 300_000, paid_at: AT }, ACTOR);
    const again = await s.listCommissions(id);
    expect(again.map((c) => [c.role, c.amount, c.paid_at === null])).toEqual([['ktv', 55_000, false]]);
    expect(await s.generateCommissions(id)).toBe(0);
  });

  it('bán gói liệu trình cho khách: phát hành thẻ qua lát cắt thẻ trong cùng transaction', async () => {
    await seedCatalog(b);
    const out = await s.createOrder(
      { customer_id: 'cu1', ordered_at: AT, lines: [{ kind: 'goi_lieu_trinh', package_id: 'pk1' }], payments: [{ method: 'chuyen_khoan', amount: 2_500_000, paid_at: AT }] },
      ACTOR,
    );
    expect(out.cards.outcome).toBe('issued');
    expect(out.cards.cardIds).toHaveLength(1);
    const card = await b.one('spa_card', { id: out.cards.cardIds[0]! });
    expect([card?.order_id, Number(card?.value), Number(card?.paid)]).toEqual([out.order.id, 2_500_000, 2_500_000]);
    // Gói mà không có khách → lát cắt thẻ từ chối, cả đơn cuộn lại.
    await expect(s.createOrder(walkin([{ kind: 'goi_lieu_trinh', package_id: 'pk1' }]), ACTOR)).rejects.toThrow();
    expect(await b.rows('spa_order')).toHaveLength(1);
  });

  it('đọc: danh sách lọc + dải công nợ, ảnh chụp khách, in hoá đơn, nhật ký', async () => {
    await seedCatalog(b);
    const a = (await s.createOrder({ customer_id: 'cu1', ordered_at: AT, lines: [product('Serum', 1_000_000)] }, ACTOR)).order;
    await s.addPayment(String(a.id), { method: 'tien_mat', amount: 400_000, paid_at: AT }, ACTOR);
    const c = (await s.createOrder(walkin([product('Dầu gội', 200_000)], { ordered_at: AT2, payments: [{ method: 'tien_mat', amount: 200_000, paid_at: AT2 }] }), ACTOR)).order;

    const all = await s.listOrders({});
    expect([all.total, (all.items as Row[]).map((o) => o.code)]).toEqual([2, ['ĐH-2', 'ĐH-1']]);
    const debt = await s.listOrders({ has_debt: '1', sort: 'debt' });
    expect((debt.items as Row[]).map((o) => [o.code, o.debt, (o.payments as unknown[]).length])).toEqual([['ĐH-1', 600_000, 0]]);
    expect((debt.debt_buckets as Row[]).reduce((n, x) => n + Number(x.debt), 0)).toBe(600_000);
    expect((await s.listOrders({ q: 'ĐH-2' })).total).toBe(1);
    // Ngữ nghĩa LIKE của SQLite: chỉ gập hoa thường chữ ASCII — "đh" không khớp "ĐH", "khÁch" không khớp "Khách".
    expect((await s.listOrders({ q: 'đh-2' })).total).toBe(0);
    expect((await s.listOrders({ q: 'KHách lẻ' })).total).toBe(1);
    expect((await s.listOrders({ q: '0911000' })).total).toBe(1);
    expect((await s.listOrders({ status: 'da_thanh_toan' })).total).toBe(1);
    expect((await s.listOrders({ customer_id: 'cu1' })).total).toBe(1);
    // Khoảng thời gian như màn Đơn hàng gửi: from = ngày, to = ngày + "T23:59:59".
    expect((await s.listOrders({ from: '2026-11-16', to: '2026-11-16T23:59:59+07:00' })).total).toBe(1);
    expect((await s.listOrders({ from: '2026-11-15T00:00:00+07:00', to: '2026-11-15T23:59:59+07:00' })).total).toBe(1);
    expect((await s.listOrders({ page: 2, size: 1 })).items).toHaveLength(1);

    expect(await s.customerSnapshot('cu1')).toMatchObject({ customer_id: 'cu1', orders: 1, debt: 600_000, spend: 1_000_000, last_at: AT });
    expect(await s.customerSnapshot('khong_co')).toMatchObject({ orders: 0, debt: 0, spend: 0, last_at: null });

    const html = await s.printOrder(String(c.id));
    expect(html).toContain('Hoá đơn ĐH-2');
    expect(html).toContain('200.000đ');
    await expectOrderError(s.getOrder('khong_co'), 'not_found', 404);

    const log = await s.orderAudit(String(a.id));
    expect(log.map((r) => [r.entity, r.action]).sort()).toEqual([
      ['spa_order', 'create'],
      ['spa_order', 'pay'],
      ['spa_payment', 'create'],
    ]);
    expect(await s.activeStaffId('st_test')).toBe('st_test');
    expect(await s.activeStaffId('khong_co')).toBeNull();
  });

  it('bất biến: dữ liệu sạch thì rỗng; sửa thẳng tổng đơn / xoá dấu vết huỷ thì bắt được', async () => {
    const { order } = await s.createOrder(walkin([product('Serum', 1_000_000)]), ACTOR);
    const id = String(order.id);
    const rep = await s.spaCheckInvariants();
    expect(rep).toEqual({ violations: [], skipped: [] });
    await tamper(b, 'spa_order', { total: 1_000_001 }, { id });
    expect((await s.spaCheckInvariants()).violations.map((v) => v.rule)).toEqual([1, 2]);
    await tamper(b, 'spa_order', { total: 1_000_000, paid: 5 }, { id });
    expect((await s.spaCheckInvariants()).violations.map((v) => v.rule)).toEqual([2]);
    await tamper(b, 'spa_order', { paid: 0 }, { id });
    await s.cancelOrder(id, 'Huỷ', ACTOR);
    await tamper(b, 'spa_order', { cancel_reason: null }, { id });
    expect((await s.spaCheckInvariants()).violations.map((v) => v.rule)).toEqual([5]);
    // recalc sửa lại được phần tiền (không đụng dấu vết huỷ).
    await tamper(b, 'spa_order', { cancel_reason: 'Huỷ', total: 7 }, { id });
    await s.recalcOrder(id);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  // ------------------------------------------------------------ ví trả trước (mục 6.2)

  /** Khách cu1 + một ví MEMBER 5.000.000 (bán qua lát cắt thẻ). */
  async function walletFor(customer = 'cu1'): Promise<string> {
    if (!(await b.one('spa_customer', { id: customer })))
      await b.insert('spa_customer', { id: customer, code: `KH-${customer}`, full_name: `Khách ${customer}`, phone: `0912${customer.padStart(6, '0')}` });
    return (await b.stores.cards.sellPrepaidCard({ customer_id: customer, value_id: 'ppv_member' } as never, 'st_test')).id;
  }
  const walletOf = async (id: string) => {
    const c = await b.stores.cards.getPrepaidCard(id);
    const txns = await b.stores.cards.prepaidTxns(id);
    return { balance: c.balance, status: c.status, txns: txns.map((t) => [t.amount, t.balance_after]) };
  };
  const forCustomer = (lines: unknown[], extra: Row = {}) => ({ customer_id: 'cu1', lines, ordered_at: AT, ...extra });

  it('ví: thu tk_tra_truoc trừ ví cùng transaction; thiếu/sai thẻ → 422 rõ mã, không ghi gì', async () => {
    const wallet = await walletFor();
    const other = await walletFor('cu2');
    const id = String((await s.createOrder(forCustomer([product('Liệu trình', 10_000_000)]), ACTOR)).order.id);

    await expectOrderError(s.addPayment(id, { method: 'tk_tra_truoc', amount: 1_000_000 }, ACTOR), 'prepaid_card_required', 422);
    await expectOrderError(s.addPayment(id, { method: 'tk_tra_truoc', amount: 1_000_000, prepaid_card_id: 'khong_co' }, ACTOR), 'prepaid_card_invalid', 422);
    await expectOrderError(s.addPayment(id, { method: 'tk_tra_truoc', amount: 1_000_000, prepaid_card_id: other }, ACTOR), 'prepaid_card_invalid', 422);
    await expectOrderError(s.addPayment(id, { method: 'tien_mat', amount: 1_000_000, prepaid_card_id: wallet }, ACTOR), 'bad_request', 400);
    await expectOrderError(s.addPayment(id, { method: 'tk_tra_truoc', amount: 6_000_000, prepaid_card_id: wallet }, ACTOR), 'prepaid_insufficient', 422);
    expect(await b.rows('spa_payment')).toEqual([]);
    expect((await walletOf(wallet)).txns).toEqual([[5_000_000, 5_000_000]]);

    const o = await s.addPayment(id, { method: 'tk_tra_truoc', amount: 2_000_000, prepaid_card_id: wallet, paid_at: AT }, ACTOR);
    const pay = (o.payments as Row[])[0]!;
    expect([pay.method, pay.amount, pay.prepaid_card_id]).toEqual(['tk_tra_truoc', 2_000_000, wallet]);
    expect([o.paid, o.debt]).toEqual([2_000_000, 8_000_000]);
    expect(await walletOf(wallet)).toEqual({ balance: 3_000_000, status: 'active', txns: [[5_000_000, 5_000_000], [-2_000_000, 3_000_000]] });
    const txn = (await b.rows('spa_prepaid_txn', { card_id: wallet }, 'created_at')).find((t) => Number(t.amount) < 0)!;
    expect([txn.order_id, txn.note]).toEqual([id, `Trả đơn — phiếu ${String(pay.code)}`]);
    // Trả bằng ví không sinh phiếu quỹ (tiền đã vào quỹ lúc bán thẻ) — tránh đếm tiền hai lần.
    expect(await b.rows('spa_cash_entry', { payment_id: String(pay.id) })).toEqual([]);

    // Tiêu hết ví → used_up; thêm một đồng → 422 prepaid_card_inactive.
    await s.addPayment(id, { method: 'tk_tra_truoc', amount: 3_000_000, prepaid_card_id: wallet }, ACTOR);
    expect((await walletOf(wallet)).status).toBe('used_up');
    await expectOrderError(s.addPayment(id, { method: 'tk_tra_truoc', amount: 1, prepaid_card_id: wallet }, ACTOR), 'prepaid_card_inactive', 422);

    // Thẻ quá hạn → 422 prepaid_card_inactive.
    const old = await walletFor();
    await tamper(b, 'spa_prepaid_card', { expires_at: '2026-01-01T00:00:00Z' }, { id: old });
    await expectOrderError(s.addPayment(id, { method: 'tk_tra_truoc', amount: 1, prepaid_card_id: old }, ACTOR), 'prepaid_card_inactive', 422);

    // Đơn khách lẻ không trả bằng ví.
    const w = String((await s.createOrder(walkin([product('Serum', 100_000)]), ACTOR)).order.id);
    await expectOrderError(s.addPayment(w, { method: 'tk_tra_truoc', amount: 100_000, prepaid_card_id: other }, ACTOR), 'prepaid_card_invalid', 422);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  it('ví: thu lúc tạo đơn trừ ví; lỗi ví cuộn lại cả đơn', async () => {
    const wallet = await walletFor();
    await expectOrderError(
      s.createOrder(forCustomer([product('Serum', 6_000_000)], { payments: [{ method: 'tk_tra_truoc', amount: 6_000_000, prepaid_card_id: wallet }] }), ACTOR),
      'prepaid_insufficient',
      422,
    );
    await expectOrderError(s.createOrder(forCustomer([product('Serum', 100)], { payments: [{ method: 'tk_tra_truoc', amount: 100 }] }), ACTOR), 'prepaid_card_required', 422);
    expect(await b.rows('spa_order')).toEqual([]);
    const { order } = await s.createOrder(
      forCustomer([product('Serum', 1_500_000)], { payments: [{ method: 'tk_tra_truoc', amount: 1_500_000, prepaid_card_id: wallet }] }),
      ACTOR,
    );
    expect(order.status).toBe('da_thanh_toan');
    expect((await walletOf(wallet)).balance).toBe(3_500_000);
  });

  it('ví: đối ứng phiếu ví cộng lại ví; hoàn về ví có giới hạn; phiếu cũ không gắn ví thì không chạm ví', async () => {
    const wallet = await walletFor();
    const id = String((await s.createOrder(forCustomer([product('Liệu trình', 10_000_000)]), ACTOR)).order.id);
    await s.addPayment(id, { method: 'tk_tra_truoc', amount: 5_000_000, prepaid_card_id: wallet }, ACTOR);
    expect((await walletOf(wallet)).status).toBe('used_up');
    const pid = String(((await s.getOrder(id)).payments as Row[])[0]!.id);

    const rev = await s.reversePayment(id, pid, 'Nhầm ví', ACTOR);
    const back = (rev.payments as Row[]).find((p) => p.reverses_payment_id === pid)!;
    expect([back.amount, back.prepaid_card_id]).toEqual([-5_000_000, wallet]);
    expect(await walletOf(wallet)).toEqual({
      balance: 5_000_000,
      status: 'active',
      txns: [[5_000_000, 5_000_000], [-5_000_000, 0], [5_000_000, 5_000_000]],
    });

    // Hoàn về ví: không vượt số đơn này đã trả bằng chính ví đó; phải chỉ ví.
    await s.addPayment(id, { method: 'tk_tra_truoc', amount: 2_000_000, prepaid_card_id: wallet }, ACTOR);
    await s.addPayment(id, { method: 'tien_mat', amount: 3_000_000 }, ACTOR);
    await expectOrderError(s.refundOrder(id, { method: 'tk_tra_truoc', amount: 2_000_001, reason: 'Trả', prepaid_card_id: wallet }, ACTOR), 'prepaid_refund_exceeds', 422);
    await expectOrderError(s.refundOrder(id, { method: 'tk_tra_truoc', amount: 1, reason: 'Trả' }, ACTOR), 'prepaid_card_required', 422);
    const r = await s.refundOrder(id, { method: 'tk_tra_truoc', amount: 500_000, reason: 'Trả bớt', prepaid_card_id: wallet }, ACTOR);
    expect(r.paid).toBe(4_500_000);
    expect((await walletOf(wallet)).balance).toBe(3_500_000);
    // Đối ứng phiếu hoàn về ví = trừ ví lại.
    const refundPay = (r.payments as Row[]).find((p) => Number(p.amount) === -500_000)!;
    await s.reversePayment(id, String(refundPay.id), 'Hoàn nhầm', ACTOR);
    expect((await walletOf(wallet)).balance).toBe(3_000_000);

    // Phiếu tk_tra_truoc nhập từ MySpa (prepaid_card_id NULL, ví chưa từng bị trừ): đối ứng không chạm ví.
    await b.insert('spa_payment', {
      id: 'p_legacy', code: '#LEGACY1', order_id: id, method: 'tk_tra_truoc', amount: 100_000, paid_at: AT, created_by: 'st_test',
    });
    await s.reversePayment(id, 'p_legacy', 'Dọn dữ liệu cũ', ACTOR);
    expect((await walletOf(wallet)).balance).toBe(3_000_000);
    expect((await b.one('spa_payment', { reverses_payment_id: 'p_legacy' }))!.prepaid_card_id).toBeNull();
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  // ------------------------------------------------------------ hoàn tiền vượt ngưỡng (mục 6.3)

  it('hoàn vượt ngưỡng: không có quyền duyệt → 403 refund_approval_required kèm ngưỡng; có quyền → audit ghi người duyệt', async () => {
    const prev = process.env.SPA_REFUND_APPROVAL_THRESHOLD;
    delete process.env.SPA_REFUND_APPROVAL_THRESHOLD;
    try {
      const { order } = await s.createOrder(walkin([product('Gói', 12_000_000)], { payments: [{ method: 'tien_mat', amount: 12_000_000 }] }), ACTOR);
      const id = String(order.id);
      // Mặc định 5.000.000: đúng ngưỡng thì không cần duyệt, hơn một đồng thì cần.
      await s.refundOrder(id, { amount: 5_000_000, reason: 'Đúng ngưỡng' }, ACTOR);
      try {
        await s.refundOrder(id, { amount: 5_000_001, reason: 'Vượt' }, ACTOR);
        throw new Error('phải lỗi');
      } catch (e) {
        expect(e).toBeInstanceOf(SpaOrderError);
        const err = e as SpaOrderError;
        expect([err.code, err.status, err.details]).toEqual(['refund_approval_required', 403, { threshold: 5_000_000 }]);
      }
      expect((await b.rows('spa_payment')).length).toBe(2);

      process.env.SPA_REFUND_APPROVAL_THRESHOLD = '1000000';
      await expectOrderError(s.refundOrder(id, { amount: 1_000_001, reason: 'Vượt' }, ACTOR), 'refund_approval_required', 403);
      const ok = await s.refundOrder(id, { amount: 7_000_000, reason: 'Đã duyệt' }, ACTOR, true);
      expect(ok.paid).toBe(0);
      const logs = (await b.rows('spa_audit_log', { entity: 'spa_order', entity_id: id, action: 'refund' })).map((r) =>
        typeof r.after_json === 'string' ? JSON.parse(r.after_json) : r.after_json,
      ) as Row[];
      expect(logs.map((a) => a.approval)).toEqual(
        expect.arrayContaining([
          { threshold: 5_000_000, over_threshold: false, approved_by: null },
          { threshold: 1_000_000, over_threshold: true, approved_by: 'st_test' },
        ]),
      );

      // 0 = mọi khoản hoàn đều cần duyệt.
      process.env.SPA_REFUND_APPROVAL_THRESHOLD = '0';
      const o2 = String((await s.createOrder(walkin([product('Serum', 100)], { payments: [{ method: 'tien_mat', amount: 100 }] }), ACTOR)).order.id);
      await expectOrderError(s.refundOrder(o2, { amount: 1, reason: 'Nhỏ' }, ACTOR), 'refund_approval_required', 403);
    } finally {
      if (prev === undefined) delete process.env.SPA_REFUND_APPROVAL_THRESHOLD;
      else process.env.SPA_REFUND_APPROVAL_THRESHOLD = prev;
    }
  });

  it('hoàn vượt ngưỡng qua HTTP: thiếu order.refund.approve → 403 kèm threshold; có quyền → 200', async () => {
    const prev = process.env.SPA_REFUND_APPROVAL_THRESHOLD;
    process.env.SPA_REFUND_APPROVAL_THRESHOLD = '1000000';
    try {
      const call = (perms: string[], path: string, body: unknown) =>
        b.app((a) => a.route('/', spaOrderRoutes(b.ctx, b.stores)), perms).request(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
      const o = ((await (await call(ALL_PERMS, '/orders', walkin([product('Gói', 3_000_000)], { payments: [{ method: 'tien_mat', amount: 3_000_000 }] }))).json()) as { order: Row }).order;
      const denied = await call(ALL_PERMS, `/orders/${o.id}/refund`, { amount: 2_000_000, reason: 'Trả' });
      expect(denied.status).toBe(403);
      expect(((await denied.json()) as { error: Row }).error).toMatchObject({ code: 'refund_approval_required', threshold: 1_000_000, field: 'amount' });
      const ok = await call([...ALL_PERMS, 'order.refund.approve'], `/orders/${o.id}/refund`, { amount: 2_000_000, reason: 'Trả' });
      expect(ok.status).toBe(200);
      expect(((await ok.json()) as Row).paid).toBe(1_000_000);
    } finally {
      if (prev === undefined) delete process.env.SPA_REFUND_APPROVAL_THRESHOLD;
      else process.env.SPA_REFUND_APPROVAL_THRESHOLD = prev;
    }
  });

  describe('HTTP + Idempotency-Key', () => {
    let app: Hono;
    beforeEach(() => {
      app = b.app((a) => a.route('/', spaOrderRoutes(b.ctx, b.stores)), ALL_PERMS);
    });
    const send = (path: string, method: string, body?: unknown, key?: string) =>
      app.request(path, {
        method,
        headers: { 'content-type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });

    it('cùng khoá gửi lại: trả nguyên kết quả cũ, chỉ một phiếu thu; khác nội dung → 422', async () => {
      const created = await send('/orders', 'POST', walkin([product('Serum', 1_000_000)]), 'k-create');
      expect(created.status).toBe(201);
      const replay = await send('/orders', 'POST', walkin([product('Serum', 1_000_000)]), 'k-create');
      expect(replay.status).toBe(200);
      const o = ((await created.json()) as { order: Row }).order;
      expect(((await replay.json()) as { order: Row }).order.id).toBe(o.id);
      expect(await b.rows('spa_order')).toHaveLength(1);

      const pay = { method: 'tien_mat', amount: 300_000, paid_at: AT };
      const r1 = await send(`/orders/${o.id}/payments`, 'POST', pay, 'k-pay');
      const r2 = await send(`/orders/${o.id}/payments`, 'POST', pay, 'k-pay');
      expect([r1.status, r2.status]).toEqual([201, 201]);
      expect(await r2.json()).toEqual(await r1.json());
      expect(await b.rows('spa_payment')).toHaveLength(1);
      const bad = await send(`/orders/${o.id}/payments`, 'POST', { ...pay, amount: 1 }, 'k-pay');
      expect(bad.status).toBe(422);
      expect(((await bad.json()) as { error: { code: string } }).error.code).toBe('idempotency_mismatch');
      // Cùng khoá cho lệnh khác (scope khác) không đụng nhau.
      const ref = await send(`/orders/${o.id}/refund`, 'POST', { amount: 100_000, reason: 'Trả bớt' }, 'k-pay');
      expect(ref.status).toBe(200);
      expect(await b.rows('spa_payment')).toHaveLength(2);
    });

    it('lỗi nghiệp vụ hỏng thì khoá không bị giữ: gửi lại cùng khoá sau khi sửa vẫn chạy', async () => {
      const o = ((await (await send('/orders', 'POST', walkin([product('Serum', 100_000)]))).json()) as { order: Row }).order;
      const over = await send(`/orders/${o.id}/payments`, 'POST', { method: 'tien_mat', amount: 200_000 }, 'k1');
      expect(over.status).toBe(422);
      expect(((await over.json()) as { error: { code: string } }).error.code).toBe('overpay');
      expect((await send(`/orders/${o.id}/payments`, 'POST', { method: 'tien_mat', amount: 200_000 }, 'k1')).status).toBe(422);
      expect(await b.rows('spa_idempotency')).toEqual([]);
    });

    it('đọc qua HTTP: danh sách, snapshot, in, đối ứng qua DELETE, hoa hồng', async () => {
      const o = ((await (await send('/orders', 'POST', walkin([product('Serum', 100_000)], { payments: [{ method: 'tien_mat', amount: 100_000 }] }))).json()) as { order: Row }).order;
      expect(((await (await send('/orders', 'GET')).json()) as { total: number }).total).toBe(1);
      expect((await send('/orders/customer-snapshot', 'GET')).status).toBe(400);
      expect((await send(`/orders/${o.id}/print`, 'GET')).headers.get('content-type')).toContain('text/html');
      const pid = (o.payments as Row[])[0]!.id;
      const del = await send(`/orders/${o.id}/payments/${pid}`, 'DELETE', { reason: 'Nhầm' }, 'k-rev');
      expect(del.status).toBe(200);
      const again = await send(`/orders/${o.id}/payments/${pid}`, 'DELETE', { reason: 'Nhầm' }, 'k-rev-2');
      expect(again.status).toBe(409);
      expect(((await (await send(`/orders/${o.id}/commissions`, 'GET')).json()) as { items: unknown[] }).items).toEqual([]);
      expect((await send(`/orders/khong_co`, 'GET')).status).toBe(404);
    });

    it('không có nhân viên đang hoạt động → 401', async () => {
      const anon = b.app((a) => a.route('/', spaOrderRoutes(b.ctx, b.stores)), ALL_PERMS, 'st_khong_co');
      const r = await anon.request('/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(walkin([product('A', 1)])) });
      expect(r.status).toBe(401);
    });
  });
});

describe('SpaOrderStore — DTO hai backend giống nhau', () => {
  it('cùng một chuỗi thao tác ra cùng DTO (trừ id/giờ máy)', async () => {
    const out: unknown[] = [];
    for (const make of [makeLegacyBackend, makePgliteBackend]) {
      const b = await make();
      await seedStaff(b);
      await seedCatalog(b);
      const s = b.stores.orders;
      const { order } = await s.createOrder(
        { customer_id: 'cu1', ordered_at: AT, discount_percent: 5, vat_percent: 8, lines: [{ kind: 'dich_vu', service_id: 'sv1', qty: 1, staff_id: 'st_ktv' }, product('Serum', 333_333)] },
        ACTOR,
      );
      const id = String(order.id);
      await s.addPayment(id, { method: 'tien_mat', amount: 300_000, paid_at: AT }, ACTOR);
      const pays = (await s.getOrder(id)).payments as Row[];
      await s.reversePayment(id, String(pays[0]!.id), 'Nhầm', ACTOR);
      await s.addPayment(id, { method: 'chuyen_khoan', amount: 500_000, paid_at: AT2 }, ACTOR);
      out.push(
        stable({
          order: await s.getOrder(id),
          list: await s.listOrders({ has_debt: true }),
          commissions: await s.listCommissions(id),
          snapshot: await s.customerSnapshot('cu1'),
          inv: await s.spaCheckInvariants(),
        }),
      );
      await b.close();
    }
    expect(out[1]).toEqual(out[0]);
  });
});

// ---------------------------------------------------------------- Postgres thật, nhiều kết nối

describe.skipIf(!SPA_TEST_PG_URL)('SpaOrderStore — Postgres thật, đồng thời', () => {
  let db: SpaPg;
  let dispose: () => Promise<void>;
  let s: SpaOrderStore;
  beforeEach(async () => {
    ({ db, dispose } = await createRealPgSpaDb(8));
    s = pgOrderStore(db);
    await sql`INSERT INTO spa_staff (id, code, full_name, phone, email, joined_at)
              VALUES ('st_test', 'NV-09001', 'Nhân viên test', '0900000000', 'st@lenxy.test', '2026-01-01')`.execute(db);
  });
  afterEach(async () => {
    await dispose();
  });

  const settle = async <T>(ps: Promise<T>[]) => {
    const rs = await Promise.allSettled(ps);
    return { ok: rs.filter((r) => r.status === 'fulfilled').length, errs: rs.flatMap((r) => (r.status === 'rejected' ? [r.reason as unknown] : [])) };
  };

  it('nhiều lần thu đồng thời không vượt nợ', async () => {
    const { order } = await s.createOrder(walkin([product('Gói', 1_000_000)]), ACTOR);
    const id = String(order.id);
    // 6 lần thu 300.000 cho đơn 1.000.000: chỉ đúng 3 lần lọt, 3 lần còn lại bị chặn overpay.
    const r = await settle(Array.from({ length: 6 }, () => s.addPayment(id, { method: 'tien_mat', amount: 300_000 }, ACTOR)));
    expect(r.ok).toBe(3);
    expect(r.errs.every((e) => e instanceof SpaOrderError && e.code === 'overpay')).toBe(true);
    const o = await s.getOrder(id);
    expect([o.paid, o.debt]).toEqual([900_000, 100_000]);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  it('nhiều lần hoàn đồng thời không vượt số đã thu', async () => {
    const { order } = await s.createOrder(walkin([product('Gói', 1_000_000)], { payments: [{ method: 'tien_mat', amount: 1_000_000 }] }), ACTOR);
    const id = String(order.id);
    const r = await settle(Array.from({ length: 5 }, () => s.refundOrder(id, { amount: 400_000, reason: 'Hoàn' }, ACTOR)));
    expect(r.ok).toBe(2);
    expect(r.errs.every((e) => e instanceof SpaOrderError && e.status === 422)).toBe(true);
    const o = await s.getOrder(id);
    expect(o.paid).toBe(200_000);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  it('đối ứng cùng một phiếu đồng thời: chỉ một lần thành công, còn lại 409', async () => {
    const { order } = await s.createOrder(walkin([product('Gói', 1_000_000)], { payments: [{ method: 'tien_mat', amount: 1_000_000 }] }), ACTOR);
    const id = String(order.id);
    const pid = String((order.payments as Row[])[0]!.id);
    const r = await settle(Array.from({ length: 5 }, () => s.reversePayment(id, pid, 'Nhầm', ACTOR)));
    expect(r.ok).toBe(1);
    expect(r.errs.every((e) => e instanceof SpaOrderError && e.status === 409)).toBe(true);
    const rows = (await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_payment WHERE reverses_payment_id = ${pid}`.execute(db)).rows;
    expect(rows[0]!.n).toBe(1);
  });

  it('UNIQUE spa_payment_reverses_uq là lưới cuối: chèn thẳng phiếu đối ứng thứ hai bị DB chặn', async () => {
    const { order } = await s.createOrder(walkin([product('Gói', 1_000)], { payments: [{ method: 'tien_mat', amount: 1_000 }] }), ACTOR);
    const pid = String((order.payments as Row[])[0]!.id);
    await s.reversePayment(String(order.id), pid, 'Nhầm', ACTOR);
    await expect(
      sql`INSERT INTO spa_payment (id, code, order_id, method, amount, paid_at, created_by, reverses_payment_id)
          VALUES ('p_x', '#9999999', ${String(order.id)}, 'tien_mat', -1000, now(), 'st_test', ${pid})`.execute(db),
    ).rejects.toMatchObject({ code: '23505', constraint: 'spa_payment_reverses_uq' });
  });

  it('idempotency: cùng khoá gửi đồng thời chỉ chạy nghiệp vụ một lần', async () => {
    const idem = pgIdempotency(db);
    const { order } = await s.createOrder(walkin([product('Gói', 1_000_000)]), ACTOR);
    const id = String(order.id);
    const body = { method: 'tien_mat', amount: 100_000 };
    const req = { scope: `order.pay:${id}`, key: 'k-same', actorId: 'st_test', payload: body };
    const r = await Promise.allSettled(Array.from({ length: 5 }, () => idem.run(req, () => s.addPayment(id, body, ACTOR))));
    const ok = r.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []));
    // Request đầu chạy; các request chờ ở unique index rồi nhận lại kết quả (replay) — không ai thu lần hai.
    expect(ok.length).toBe(5);
    expect(ok.filter((x) => !x.replay)).toHaveLength(1);
    const paid = (await s.getOrder(id)).paid;
    expect(paid).toBe(100_000);
    const n = (await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_payment WHERE order_id = ${id}`.execute(db)).rows[0]!.n;
    expect(n).toBe(1);
  });

  it('ví: nhiều đơn trả bằng cùng một ví đồng thời — số dư không âm, phiếu thu khớp sổ ví', async () => {
    await sql`INSERT INTO spa_customer (id, code, full_name, phone) VALUES ('cu1', 'KH-1', 'Chị Hoa', '0912345678')`.execute(db);
    const cards = pgCardStore(db);
    const wallet = (await cards.sellPrepaidCard({ customer_id: 'cu1', value_id: 'ppv_member' } as never, 'st_test')).id;
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push(String((await s.createOrder({ customer_id: 'cu1', lines: [product('Gói', 2_000_000)] }, ACTOR)).order.id));
    const r = await settle(ids.map((id) => s.addPayment(id, { method: 'tk_tra_truoc', amount: 2_000_000, prepaid_card_id: wallet }, ACTOR)));
    expect(r.ok).toBe(2);
    expect(r.errs.every((e) => e instanceof SpaOrderError && e.code === 'prepaid_insufficient')).toBe(true);
    const card = await cards.getPrepaidCard(wallet);
    expect(card.balance).toBe(1_000_000);
    const pays = (await sql<{ s: number }>`SELECT COALESCE(SUM(amount), 0)::bigint AS s FROM spa_payment WHERE prepaid_card_id = ${wallet}`.execute(db)).rows[0]!.s;
    const txns = (await sql<{ s: number }>`SELECT COALESCE(SUM(amount), 0)::bigint AS s FROM spa_prepaid_txn WHERE card_id = ${wallet} AND amount < 0`.execute(db)).rows[0]!.s;
    expect([Number(pays), Number(txns)]).toEqual([4_000_000, -4_000_000]);
  });

  it('ví: đối ứng và thu bằng ví đồng thời trên cùng đơn — sổ ví khớp phiếu thu', async () => {
    await sql`INSERT INTO spa_customer (id, code, full_name, phone) VALUES ('cu1', 'KH-1', 'Chị Hoa', '0912345678')`.execute(db);
    const cards = pgCardStore(db);
    const wallet = (await cards.sellPrepaidCard({ customer_id: 'cu1', value_id: 'ppv_member' } as never, 'st_test')).id;
    const { order } = await s.createOrder({ customer_id: 'cu1', lines: [product('Gói', 10_000_000)] }, ACTOR);
    const id = String(order.id);
    const first = await s.addPayment(id, { method: 'tk_tra_truoc', amount: 3_000_000, prepaid_card_id: wallet }, ACTOR);
    const pid = String((first.payments as Row[])[0]!.id);
    await settle([
      s.reversePayment(id, pid, 'Nhầm', ACTOR),
      s.reversePayment(id, pid, 'Nhầm', ACTOR),
      s.addPayment(id, { method: 'tk_tra_truoc', amount: 2_000_000, prepaid_card_id: wallet }, ACTOR),
      s.addPayment(id, { method: 'tk_tra_truoc', amount: 2_000_000, prepaid_card_id: wallet }, ACTOR),
    ]);
    const card = await cards.getPrepaidCard(wallet);
    const net = (await sql<{ s: number }>`SELECT COALESCE(SUM(amount), 0)::bigint AS s FROM spa_payment WHERE prepaid_card_id = ${wallet}`.execute(db)).rows[0]!.s;
    expect(card.balance).toBe(5_000_000 - Number(net));
    expect(card.balance).toBeGreaterThanOrEqual(0);
    expect((await s.spaCheckInvariants()).violations).toEqual([]);
  });

  it('phiếu quỹ: bán hàng và phiếu thu tay đồng thời không đụng mã PT-', async () => {
    const fin = pgFinanceStore(db);
    const { order } = await s.createOrder(walkin([product('Gói', 10_000_000)]), ACTOR);
    const id = String(order.id);
    await Promise.all([
      ...Array.from({ length: 4 }, () => s.addPayment(id, { method: 'tien_mat', amount: 100_000 }, ACTOR)),
      ...Array.from({ length: 4 }, () => fin.createCash({ kind: 'thu', amount: 50_000, method: 'tien_mat', reason: 'Thu khác' }, 'st_test')),
    ]);
    const codes = (await sql<{ code: string }>`SELECT code FROM spa_cash_entry ORDER BY code`.execute(db)).rows.map((r) => r.code);
    expect(codes).toEqual(Array.from({ length: 8 }, (_, i) => `PT-${String(i + 1).padStart(6, '0')}`));
  });
});
