// Bộ test hợp đồng cho SpaFinanceStore: CÙNG một bộ chạy trên SQLite cũ (legacy) và Postgres (PGlite).
// Dữ liệu mẫu dùng thời điểm có múi giờ +07:00 giữa ngày, nên "ngày" của bản SQLite (cắt chuỗi) và của bản Postgres
// (ngày nghiệp vụ giờ Việt Nam) trùng nhau.
import type { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeLegacyBackend, makePgliteBackend, seedStaff, SPA_BACKENDS, type SpaTestBackend } from '../testkit.js';
import type { SpaActor } from '../order/repo.js';
import { SpaFinanceError } from './repo.js';
import { spaFinanceRoutes } from './routes.js';
import type { SpaFinanceStore } from './store.js';

type Row = Record<string, unknown>;

const ACTOR: SpaActor = { staffId: 'st_test' };
const D1 = '2026-11-10T12:00:00+07:00';
const D2 = '2026-11-20T12:00:00+07:00';
const OLD = '2026-10-05T12:00:00+07:00';
const FROM = '2026-11-01';
const TO = '2026-11-30';

async function expectFinanceError(p: Promise<unknown>, status: number): Promise<void> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(SpaFinanceError);
    expect((e as SpaFinanceError).status).toBe(status);
    return;
  }
  throw new Error(`Mong đợi SpaFinanceError ${status}`);
}

/** Bán + thu + hoàn + hoa hồng + thẻ trong tháng 11, một đơn cũ tháng 10 — đủ để mọi báo cáo có số. */
async function seedBusiness(b: SpaTestBackend): Promise<void> {
  await seedStaff(b, 'st_ktv', 'NV-09002', 'KTV Lan');
  await b.insert('spa_customer', { id: 'cu1', code: 'KH-90001', full_name: 'Chị Hoa', phone: '0912345678', created_at: D1 });
  await b.insert('spa_service', { id: 'sv1', code: 'DV-90001', name: 'Gội dưỡng sinh', price: 300_000, duration_min: 45 });
  await b.insert('spa_package', { id: 'pk1', code: 'GOI-90001', name: 'Gói 10 buổi', face_value: 3_000_000, sale_price: 2_500_000 });
  await b.insert('spa_package_service', { package_id: 'pk1', service_id: 'sv1', sessions: 10, unit_price: 250_000 });
  await b.insert('spa_commission_rule', { id: 'cr1', target: 'service', target_id: 'sv1', role: 'ktv', basis: 'phan_tram', amount: 0, rate: 10 });
  const o = b.stores.orders;
  // Đơn 1: dịch vụ 2 × 300.000 + sản phẩm 400.000, thu 700.000 → nợ 300.000.
  const a = await o.createOrder(
    {
      customer_id: 'cu1',
      ordered_at: D1,
      lines: [
        { kind: 'dich_vu', service_id: 'sv1', qty: 2, staff_id: 'st_ktv' },
        { kind: 'san_pham', name_snapshot: 'Serum', unit_price: 400_000 },
      ],
      payments: [{ method: 'tien_mat', amount: 700_000, paid_at: D1 }],
    },
    ACTOR,
  );
  // Đơn 2: khách lẻ, sản phẩm 500.000, thu chuyển khoản đủ rồi hoàn 100.000.
  const c = await o.createOrder(
    { walkin: { name: 'Khách lẻ' }, ordered_at: D2, lines: [{ kind: 'san_pham', name_snapshot: 'Dầu gội', unit_price: 250_000, qty: 2 }], payments: [{ method: 'chuyen_khoan', amount: 500_000, paid_at: D2 }] },
    ACTOR,
  );
  await o.refundOrder(String(c.order.id), { amount: 100_000, method: 'tien_mat', reason: 'Trả một chai', paid_at: D2 }, ACTOR);
  // Đơn 3: gói liệu trình cho khách, ghi nợ (thu 1.000.000 / 2.500.000) → phát hành thẻ.
  await o.createOrder(
    { customer_id: 'cu1', ordered_at: D2, lines: [{ kind: 'goi_lieu_trinh', package_id: 'pk1' }], payments: [{ method: 'the_atm', amount: 1_000_000, paid_at: D2 }] },
    ACTOR,
  );
  // Đơn cũ tháng 10, còn nợ toàn bộ.
  await o.createOrder({ walkin: { name: 'Khách cũ' }, ordered_at: OLD, lines: [{ kind: 'san_pham', name_snapshot: 'Mặt nạ', unit_price: 90_000 }] }, ACTOR);
  void a;
}

describe.each(SPA_BACKENDS)('SpaFinanceStore — %s', (_name, make) => {
  let b: SpaTestBackend;
  let f: SpaFinanceStore;
  beforeEach(async () => {
    b = await make();
    f = b.stores.finance;
    await seedStaff(b);
  });
  afterEach(async () => {
    await b.close();
  });

  it('phiếu thu/chi tay: mã PT-/PC- chung bộ đếm với phiếu bán hàng; kiểm loại thu chi', async () => {
    const t = await f.createCash({ kind: 'thu', amount: 200_000, method: 'tien_mat', reason: 'Thu khác', entry_at: D1 }, 'st_test', '10.0.0.1');
    expect([t.code, t.kind, t.amount, t.created_by, t.created_by_name, t.category_id]).toEqual(['PT-000001', 'thu', 200_000, 'st_test', 'Nhân viên test', null]);
    const { order } = await b.stores.orders.createOrder(
      { walkin: { name: 'A' }, ordered_at: D1, lines: [{ kind: 'san_pham', name_snapshot: 'Serum', unit_price: 300_000 }], payments: [{ method: 'tien_mat', amount: 300_000, paid_at: D1 }] },
      ACTOR,
    );
    await b.stores.orders.refundOrder(String(order.id), { amount: 50_000, reason: 'Bớt' }, ACTOR);
    const c = await f.createCash({ kind: 'chi', category_id: 'cc_rent', amount: 5_000_000, method: 'chuyen_khoan', reason: 'Tiền nhà', entry_at: D1 }, 'st_test');
    expect([c.code, c.category_name]).toEqual(['PC-000002', 'Mặt bằng']);
    expect(await f.getCash(c.id)).toEqual(c);
    await expectFinanceError(f.createCash({ kind: 'thu', category_id: 'cc_rent', amount: 1, method: 'tien_mat' }, 'st_test'), 400);
    await expectFinanceError(f.createCash({ kind: 'thu', category_id: 'khong_co', amount: 1, method: 'tien_mat' }, 'st_test'), 404);
    await expectFinanceError(f.createCash({ kind: 'thu', amount: 0, method: 'tien_mat' }, 'st_test'), 400);
    await expectFinanceError(f.getCash('khong_co'), 404);
    // Không có actor: lấy nhân viên đầu tiên đang hoạt động.
    expect((await f.createCash({ kind: 'thu', amount: 1, method: 'tien_mat', entry_at: D1 }, null)).created_by).toBe('st_test');
    const audit = await b.rows('spa_audit_log', { entity: 'spa_cash_entry', entity_id: t.id });
    expect(audit.map((a) => [a.action, a.actor_id, a.ip])).toEqual([['create', 'st_test', '10.0.0.1']]);
  });

  it('sổ quỹ: lọc, đầu kỳ / cuối kỳ, theo phương thức', async () => {
    await f.createCash({ kind: 'thu', amount: 1_000_000, method: 'tien_mat', reason: 'Vốn góp', entry_at: OLD }, 'st_test');
    await f.createCash({ kind: 'thu', amount: 200_000, method: 'momo', reason: 'Tiền tip khách', partner_name: 'Anh Nam', entry_at: D1 }, 'st_test');
    await f.createCash({ kind: 'chi', amount: 300_000, method: 'tien_mat', reason: 'Mua nước', entry_at: D2 }, 'st_test');
    const l = await f.listCash({ from: FROM, to: TO });
    expect(l.period).toEqual({ from: FROM, to: TO });
    expect(l.items.map((e) => e.code)).toEqual(['PC-000001', 'PT-000002']);
    expect(l.total).toBe(2);
    expect(l.flow).toEqual({ opening: 1_000_000, in: 200_000, out: 300_000, closing: 900_000 });
    expect(l.by_method).toEqual({ momo: 200_000, tien_mat: -300_000 });
    expect(l.expense_count).toBe(1);
    expect(l.categories.map((c) => c.id)).toEqual(['cc_sales', 'cc_salary', 'cc_rent', 'cc_supplies', 'cc_marketing', 'cc_other']);
    expect((await f.listCash({ from: FROM, to: TO, kind: 'chi' })).items.map((e) => e.code)).toEqual(['PC-000001']);
    expect((await f.listCash({ from: FROM, to: TO, method: 'momo' })).total).toBe(1);
    expect((await f.listCash({ from: FROM, to: TO, q: 'TIP' })).total).toBe(1);
    expect((await f.listCash({ from: FROM, to: TO, q: 'anh nam' })).total).toBe(1);
    expect((await f.listCash({ from: FROM, to: TO, limit: 1, offset: 1 })).items.map((e) => e.code)).toEqual(['PT-000002']);
    expect(await f.listCategories()).toHaveLength(6);
  });

  it('báo cáo doanh thu: thực thu từ phiếu thu, công nợ, lợi nhuận null khi chưa có phiếu chi', async () => {
    await seedBusiness(b);
    const r = await f.revenueReport(FROM, TO);
    // Thực thu đơn: 700.000 + 500.000 − 100.000 + 1.000.000 = 2.100.000 trên 3 đơn.
    // Nợ: đơn 1 còn 300.000, đơn 2 sau hoàn còn 100.000, đơn gói 1.500.000.
    expect(r.orders).toEqual({ count: 3, paid: 2_100_000, debt: 300_000 + 100_000 + 1_500_000, deposit: 0, fee_ecom: 0 });
    expect(r.by_method).toMatchObject({ tien_mat: 600_000, chuyen_khoan: 500_000, the_atm: 1_000_000 });
    // Thẻ ghi nợ → paid = 0, nợ thẻ = 2.500.000.
    expect(r.cards).toEqual({ count: 0, paid: 0, debt: 2_500_000 });
    expect(r.cash).toEqual({ in: 2_200_000, out: 100_000 });
    expect(r.summary).toMatchObject({ in: 2_100_000, out: 100_000, profit: 2_000_000, expense_count: 1 });
    expect(r.by_month).toHaveLength(12);
    expect(r.by_month.at(-1)).toEqual({ month: '2026-11', gross: 600_000 + 400_000 + 500_000 + 2_500_000, paid: 2_100_000 });
    expect(r.by_month.at(-2)).toEqual({ month: '2026-10', gross: 90_000, paid: 0 });
    expect(await f.monthlySeries(TO)).toEqual(r.by_month);

    const empty = await f.revenueReport('2026-01-01', '2026-01-31');
    expect([empty.summary.profit, typeof empty.summary.profit_note]).toEqual([null, 'string']);
  });

  it('công nợ, dịch vụ, sản phẩm, hoa hồng, khách hàng, thẻ', async () => {
    await seedBusiness(b);
    const d = await f.debtReport(FROM, TO);
    expect(d.total).toEqual({ count: 3, debt: 1_900_000 });
    expect(d.items.map((i) => [i.order_code, i.customer_name, i.debt])).toEqual([
      ['ĐH-3', 'Chị Hoa', 1_500_000],
      ['ĐH-1', 'Chị Hoa', 300_000],
      ['ĐH-2', null, 100_000],
    ]);
    expect(d.aging.reduce((n, a) => n + a.debt, 0)).toBe(1_900_000);
    expect((await f.debtReport('2026-10-01', '2026-10-31')).items.map((i) => [i.order_code, i.customer_name])).toEqual([['ĐH-4', null]]);

    expect(await f.serviceReport(FROM, TO)).toEqual({
      period: { from: FROM, to: TO },
      total: { qty: 2, revenue: 600_000 },
      items: [{ service_id: 'sv1', name: 'Gội dưỡng sinh', qty: 2, revenue: 600_000 }],
    });
    const p = await f.productReport(FROM, TO);
    expect(p.items).toEqual([
      { product_id: null, name: 'Dầu gội', qty: 2, revenue: 500_000 },
      { product_id: null, name: 'Serum', qty: 1, revenue: 400_000 },
    ]);
    expect(p.total).toEqual({ qty: 3, revenue: 900_000 });

    const k = await f.commissionReport(FROM, TO);
    expect(k.items).toEqual([{ staff_id: 'st_ktv', staff_name: 'KTV Lan', role: 'ktv', count: 1, revenue: 600_000, amount: 60_000, paid: 0 }]);
    expect(k.total).toEqual({ amount: 60_000, paid: 0, unpaid: 60_000 });
    expect((await f.commissionReport(FROM, TO, 'st_test')).items).toEqual([]);

    const cu = await f.customerReport(FROM, TO);
    expect(cu.items).toEqual([
      { customer_id: 'cu1', name: 'Chị Hoa', phone: '0912345678', orders: 2, paid: 1_700_000, debt: 1_800_000, last_order_at: D2 },
    ]);
    expect(cu.total).toEqual({ customers: 1, new_customers: 1, paid: 1_700_000 });

    const src = await f.sourceReport(FROM, TO);
    expect(src.items.map((i) => i.source_id)).toEqual(['cs_facebook', 'cs_zalo_oa', 'cs_google', 'cs_referral', 'cs_walkin', null]);
    expect(src.items.at(-1)).toEqual({ source_id: null, name: 'Chưa ghi nguồn', new_customers: 1, buyers: 1, orders: 2, paid: 1_700_000 });

    const cards = await f.cardReport('2026-01-01', '2099-12-31');
    expect(cards.items.map((i) => [i.customer_name, i.value, i.paid, i.sessions_total, i.sessions_used, i.status])).toEqual([
      ['Chị Hoa', 2_500_000, 0, 10, 0, 'active'],
    ]);
    expect(cards.total).toMatchObject({ count: 1, value: 2_500_000, debt: 2_500_000, sessions_left: 10, liability: 0 });
  });

  describe('HTTP + Idempotency-Key', () => {
    let app: Hono;
    beforeEach(() => {
      app = b.app((a) => a.route('/', spaFinanceRoutes(b.ctx, b.stores)), ['cash.list', 'cash.create', 'report.revenue', 'report.debt']);
    });
    const post = (body: unknown, key?: string) =>
      app.request('/cash', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
        body: JSON.stringify(body),
      });

    it('phiếu thu tay gửi lại cùng khoá: chỉ một phiếu, trả lại nguyên phiếu cũ', async () => {
      const body = { kind: 'thu', amount: 150_000, method: 'tien_mat', reason: 'Bán vé', entry_at: D1 };
      const r1 = await post(body, 'k-cash');
      const r2 = await post(body, 'k-cash');
      expect([r1.status, r2.status]).toEqual([201, 200]);
      expect(await r2.json()).toEqual(await r1.json());
      expect(await b.rows('spa_cash_entry')).toHaveLength(1);
      const other = await post({ ...body, amount: 1 }, 'k-cash');
      expect(other.status).toBe(422);
      expect((await post(body)).status).toBe(201);
      expect(await b.rows('spa_cash_entry')).toHaveLength(2);
    });

    it('lỗi nghiệp vụ thu chi → { code: finance }, đọc báo cáo qua HTTP', async () => {
      const bad = await post({ kind: 'thu', category_id: 'cc_rent', amount: 10, method: 'tien_mat' });
      expect(bad.status).toBe(400);
      expect(((await bad.json()) as { error: { code: string } }).error.code).toBe('finance');
      const list = (await (await app.request(`/cash?from=${FROM}&to=${TO}`)).json()) as { total: number };
      expect(list.total).toBe(0);
      expect((await app.request(`/reports/revenue?from=${FROM}&to=${TO}`)).status).toBe(200);
      expect((await app.request(`/reports/debt?from=${FROM}&to=${TO}`)).status).toBe(200);
    });
  });
});

describe('SpaFinanceStore — báo cáo hai backend giống nhau', () => {
  it('cùng dữ liệu ra cùng số', async () => {
    const out: unknown[] = [];
    for (const make of [makeLegacyBackend, makePgliteBackend]) {
      const b = await make();
      await seedStaff(b);
      await seedBusiness(b);
      const f = b.stores.finance;
      await f.createCash({ kind: 'chi', category_id: 'cc_supplies', amount: 77_000, method: 'tien_mat', reason: 'Khăn', entry_at: D1 }, 'st_test');
      const strip = (r: Row) => {
        const { id: _i, created_at: _c, payment_id: pid, ...rest } = r;
        return { ...rest, payment_id: pid === null ? null : 'id' };
      };
      out.push({
        revenue: await f.revenueReport(FROM, TO),
        debt: { ...(await f.debtReport(FROM, TO)), items: (await f.debtReport(FROM, TO)).items.map((i) => ({ ...i, order_id: 'id' })) },
        service: await f.serviceReport(FROM, TO),
        product: await f.productReport(FROM, TO),
        commission: await f.commissionReport(FROM, TO),
        customer: await f.customerReport(FROM, TO),
        source: await f.sourceReport(FROM, TO),
        cash: { ...(await f.listCash({ from: FROM, to: TO })), items: (await f.listCash({ from: FROM, to: TO })).items.map((e) => strip(e as unknown as Row)) },
        cards: (await f.cardReport(FROM, TO)).total,
      });
      await b.close();
    }
    expect(out[1]).toEqual(out[0]);
  });
});
