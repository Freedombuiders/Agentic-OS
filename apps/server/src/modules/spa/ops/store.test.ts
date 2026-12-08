// Bộ test hợp đồng cho SpaOpsStore (truy vấn ĐỌC của agent/MCP): CÙNG một bộ dữ liệu nhỏ chạy trên SQLite cũ và
// Postgres (PGlite); mỗi op kiểm số liệu chính, rồi so DTO giữa hai backend. Mốc ngày tính tương đối từ hôm nay
// (giờ Việt Nam) vì các op dùng "bây giờ".
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOOLS } from '../../../mcp/tools.js';
import { SPA_BACKENDS, seedStaff, type SpaTestBackend } from '../testkit.js';
import { addDays, vnToday } from './common.js';
import { OPS_OPS } from './store.js';

const today = vnToday();
const at = (dayOffset: number, hhmm = '10:00') => `${addDays(today, dayOffset)}T${hhmm}:00+07:00`;
const D1 = addDays(today, 1);

async function seed(b: SpaTestBackend): Promise<void> {
  await seedStaff(b);
  await b.insert('spa_staff', { id: 'st_a', code: 'NV-00101', full_name: 'Nguyễn An', nickname: 'An', phone: '0900000001', email: 'a@x.vn', joined_at: '2026-01-01' });
  // Khách: cus_1 lâu không đến, cus_2 chưa đến lần nào, cus_3 mới đến (có nguồn Zalo OA).
  await b.insert('spa_customer', { id: 'cus_1', code: 'KH-00001', full_name: 'Hoa', phone: '0912000001', created_at: at(-200) });
  await b.insert('spa_customer', { id: 'cus_2', code: 'KH-00002', full_name: 'Lan', phone: '0912000002', created_at: at(-1) });
  await b.insert('spa_customer', { id: 'cus_3', code: 'KH-00003', full_name: 'Mai', phone: '0912000003', created_at: at(-2), source_id: 'cs_zalo_oa' });
  // Dịch vụ, gói, thẻ.
  await b.insert('spa_service', { id: 'sv_1', code: 'DV-00001', name: 'Massage cổ vai gáy', price: 300_000, duration_min: 60, description: 'Thư giãn' });
  await b.insert('spa_service', { id: 'sv_2', code: 'DV-00002', name: 'Gội thảo dược', price: 150_000, sale_price: 120_000, duration_min: 30, needs_duration: true });
  await b.insert('spa_package', { id: 'pk_1', code: 'GOI-1', name: 'Gói massage 10 buổi', face_value: 3_000_000, sale_price: 2_500_000, session_gap_days: 7 });
  await b.insert('spa_package_service', { package_id: 'pk_1', service_id: 'sv_1', sessions: 10, unit_price: 250_000 });
  await b.insert('spa_card', { id: 'card_1', code: 'THE-LT-1', customer_id: 'cus_1', package_id: 'pk_1', value: 2_500_000, paid: 2_000_000, status: 'active', created_at: at(-120) });
  await b.insert('spa_card_item', { id: 'ci_1', card_id: 'card_1', service_id: 'sv_1', total: 10, used: 2 });
  await b.insert('spa_card', { id: 'card_2', code: 'THE-LT-2', customer_id: 'cus_3', package_id: 'pk_1', value: 2_500_000, paid: 2_500_000, status: 'active', created_at: at(-30) });
  await b.insert('spa_card_item', { id: 'ci_2', card_id: 'card_2', service_id: 'sv_1', total: 10, used: 9 });
  // Đơn, dòng, phiếu thu, phiếu quỹ.
  await b.insert('spa_order', { id: 'ord_1', code: 'ĐH-1', customer_id: 'cus_1', kind: 'ban', subtotal: 500_000, total: 500_000, paid: 200_000, debt: 300_000, status: 'ghi_no', created_by: 'st_test', ordered_at: at(-100) });
  await b.insert('spa_order_line', { id: 'ol_1', order_id: 'ord_1', kind: 'dich_vu', service_id: 'sv_1', name_snapshot: 'Massage cổ vai gáy', unit_price: 500_000, amount: 500_000 });
  await b.insert('spa_order', { id: 'ord_2', code: 'ĐH-2', customer_id: 'cus_3', kind: 'ban', subtotal: 300_000, total: 300_000, paid: 300_000, debt: 0, status: 'da_thanh_toan', created_by: 'st_test', ordered_at: at(-3) });
  await b.insert('spa_order_line', { id: 'ol_2', order_id: 'ord_2', kind: 'dich_vu', service_id: 'sv_1', name_snapshot: 'Massage cổ vai gáy', unit_price: 300_000, amount: 300_000, staff_id: 'st_a' });
  await b.insert('spa_payment', { id: 'p1', code: '#0000001', order_id: 'ord_2', method: 'khac', amount: 300_000, paid_at: at(-2), created_by: 'st_test' });
  await b.insert('spa_payment', { id: 'p3', code: '#0000003', order_id: 'ord_1', method: 'tien_mat', amount: 200_000, paid_at: at(-1), created_by: 'st_test' });
  await b.insert('spa_cash_entry', { id: 'ce_1', code: 'PT-000001', kind: 'thu', amount: 50_000, method: 'tien_mat', created_by: 'st_test', entry_at: at(-1) });
  await b.insert('spa_cash_entry', { id: 'ce_2', code: 'PC-000001', kind: 'chi', amount: 20_000, method: 'tien_mat', created_by: 'st_test', entry_at: at(-1) });
  // Buổi đã trừ 3 ngày trước, chưa ghi KTV.
  await b.insert('spa_card_usage', { id: 'cu_1', card_item_id: 'ci_1', order_id: 'ord_2', seq: 2, used_at: at(-3) });
  // Lịch: ngày mai 1 lịch xác nhận + 1 lịch online chưa ai nhận; hôm qua khách đến chưa có đơn; 2 hôm trước còn "chưa xác nhận".
  await b.insert('spa_appointment', { id: 'a1', code: 'AA11', customer_id: 'cus_3', kind: 'lieu_trinh', start_at: at(1, '10:00'), end_at: at(1, '11:00'), status: 'xac_nhan', reminded_at: at(0, '08:00') });
  await b.insert('spa_appointment_service', { appointment_id: 'a1', service_id: 'sv_1' });
  await b.insert('spa_appointment_staff', { appointment_id: 'a1', staff_id: 'st_a' });
  await b.insert('spa_appointment', { id: 'a2', code: 'BB22', kind: 'cham_soc', start_at: at(1, '14:00'), end_at: at(1, '15:00'), status: 'dat_online', source: 'online', walkin_name: 'Khách lẻ', walkin_phone: '0988000000' });
  await b.insert('spa_appointment', { id: 'a3', code: 'CC33', customer_id: 'cus_2', kind: 'cham_soc', start_at: at(-1, '09:00'), end_at: at(-1, '10:00'), status: 'da_den' });
  await b.insert('spa_appointment', { id: 'a4', code: 'DD44', customer_id: 'cus_2', kind: 'cham_soc', start_at: at(-2, '09:00'), end_at: at(-2, '10:00'), status: 'chua_xac_nhan' });
  // Kho: tồn âm + định mức vật tư cho dịch vụ của lịch ngày mai.
  await b.insert('spa_product', { id: 'pr_1', code: 'SP-00001', name: 'Tinh dầu', kind: 'tieu_hao', price: 100_000, base_unit: 'ml' });
  await b.insert('spa_product', { id: 'pr_2', code: 'SP-00002', name: 'Khăn', kind: 'tieu_hao', price: 10_000, base_unit: 'cai' });
  await b.insert('spa_stock', { warehouse_id: 'wh_main', product_id: 'pr_1', qty: -2 });
  await b.insert('spa_stock', { warehouse_id: 'wh_main', product_id: 'pr_2', qty: 50 });
  await b.insert('spa_service_consumable', { service_id: 'sv_1', product_id: 'pr_1', qty: 15, unit: 'ml' });
  await b.insert('spa_service_consumable', { service_id: 'sv_1', product_id: 'pr_2', qty: 60, unit: 'cai' });
}

const results = new Map<string, Record<string, unknown>>();

describe.each(SPA_BACKENDS)('SpaOpsStore — %s', (name, make) => {
  let b: SpaTestBackend;
  const out: Record<string, unknown> = {};
  beforeAll(async () => {
    b = await make();
    await seed(b);
    results.set(name, out);
  });
  afterAll(async () => {
    await b.close();
  });
  const ops = () => b.stores.ops;

  it('khách cần chăm sóc: quá N ngày + chưa từng đến, kèm dịch vụ gần nhất, chi tiêu, nợ, thẻ', async () => {
    const r = await ops().spa_customers_needing_care({ days: 60 });
    expect(r.items.map((i) => i.customer_id)).toEqual(['cus_1', 'cus_2']);
    expect(r.items[0]).toMatchObject({ last_visit_at: at(-100), total_spend: 500_000, debt: 300_000, active_cards: 1, last_service: 'Massage cổ vai gáy' });
    expect(r.items[0]!.days_since_visit).toBeGreaterThanOrEqual(99);
    expect(r.items[1]).toMatchObject({ last_visit_at: null, total_spend: 0, debt: 0, active_cards: 0, last_service: null });
    expect(r).toMatchObject({ count: 2, partial: false, missing: [] });
    expect((await ops().spa_customers_needing_care({ days: 60, include_never: false })).items.map((i) => i.customer_id)).toEqual(['cus_1']);
    out.care = r;
  });

  it('thẻ còn buổi: mặc định bỏ thẻ đã có lịch sắp tới; unused_value theo tỉ lệ buổi còn', async () => {
    const r = await ops().spa_cards_with_remaining_sessions();
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({
      card_id: 'card_1', customer_name: 'Hoa', package_name: 'Gói massage 10 buổi', total_sessions: 10, used_sessions: 2, remaining: 8,
      value: 2_500_000, paid: 2_000_000, unused_value: 1_600_000, expires_at: null, next_appointment_at: null,
    });
    const all = await ops().spa_cards_with_remaining_sessions({ only_unscheduled: false });
    expect(all.items.map((i) => i.card_id)).toEqual(['card_1', 'card_2']);
    expect(all.items[1]!.next_appointment_at).toBe(at(1, '10:00'));
    expect((await ops().spa_cards_with_remaining_sessions({ only_unscheduled: false, min_remaining: 2 })).items.map((i) => i.card_id)).toEqual(['card_1']);
    out.cards = all;
  });

  it('công nợ đang mở: đơn còn nợ, tổng nợ, lọc theo tuổi nợ', async () => {
    const r = await ops().spa_open_debts();
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ order_id: 'ord_1', order_code: 'ĐH-1', customer_name: 'Hoa', phone: '0912000001', total: 500_000, paid: 200_000, debt: 300_000, status: 'ghi_no', ordered_at: at(-100) });
    expect(r.items[0]!.days_open).toBeGreaterThanOrEqual(99);
    expect(r.total_debt).toBe(300_000);
    expect((await ops().spa_open_debts({ older_than_days: 200 })).total_debt).toBe(0);
    out.debts = r;
  });

  it('doanh thu theo kỳ: đơn, thực thu theo phương thức, thu chi, theo tháng', async () => {
    const r = await ops().spa_revenue_summary({ from: addDays(today, -10), to: today });
    expect(r.orders).toEqual({ count: 1, total: 300_000, paid: 300_000, debt: 0 });
    expect(r.by_method).toEqual({ khac: 300_000, tien_mat: 200_000 });
    expect(r.cash).toEqual({ in: 50_000, out: 20_000 });
    expect(r.summary).toEqual({ in: 350_000, out: 20_000, profit: 330_000 });
    expect(r.by_month.reduce((n, m) => n + m.gross, 0)).toBe(800_000);
    expect(r).toMatchObject({ partial: false, missing: [] });
    out.revenue = r;
  });

  it('lịch trong ngày: khách, dịch vụ, KTV (tên gọi), đã nhắc, đếm trạng thái và phút bận', async () => {
    const r = await ops().spa_appointments_day({ date: D1 });
    expect(r.items.map((i) => i.code)).toEqual(['AA11', 'BB22']);
    expect(r.items[0]).toMatchObject({ customer_name: 'Mai', phone: '0912000003', services: 'Massage cổ vai gáy', staff: 'An', reminded: true, status_label: 'đã xác nhận' });
    expect(r.items[1]).toMatchObject({ customer_name: 'Khách lẻ', phone: '0988000000', services: null, staff: null, reminded: false });
    expect(r.by_status).toEqual({ xac_nhan: 1, dat_online: 1 });
    expect(r.by_staff).toEqual([
      { staff: 'An', appointments: 1, minutes: 60 },
      { staff: 'Chưa gán KTV', appointments: 1, minutes: 60 },
    ]);
    expect((await ops().spa_appointments_day({ date: D1, staff_id: 'st_a' })).count).toBe(1);
    out.day = r;
  });

  it('giờ trống: trừ khoảng bận của từng KTV nhận lịch', async () => {
    const r = await ops().spa_free_slots({ date: D1, open: '09:00', close: '18:00', min_minutes: 60 });
    expect(r.items.find((i) => i.staff_id === 'st_a')).toEqual({
      staff_id: 'st_a', staff: 'An', free_minutes: 480,
      slots: [{ from: '09:00', to: '10:00', minutes: 60 }, { from: '11:00', to: '18:00', minutes: 420 }],
    });
    expect(r.items.find((i) => i.staff_id === 'st_test')!.free_minutes).toBe(540);
    out.free = r;
  });

  it('chăm sóc sau buổi: mốc hỏi thăm, ngày nên làm buổi kế', async () => {
    const r = await ops().spa_aftercare_due();
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toEqual({
      customer_id: 'cus_1', card_code: 'THE-LT-1', customer_name: 'Hoa', phone: '0912000001', service: 'Massage cổ vai gáy',
      session_no: 2, sessions_total: 10, used_at: at(-3), days_since: 3, touchpoint: 'ngay-3',
      next_session_due: addDays(today, 4), next_appointment_at: null,
    });
    expect(r).toMatchObject({ partial: false, missing: [] });
    out.aftercare = r;
  });

  it('kho: tồn âm, tồn thấp, thiếu cho lịch sắp tới', async () => {
    const r = await ops().spa_low_stock({ threshold: 5, forecast_days: 7 });
    expect(r.items).toEqual([
      { product_id: 'pr_1', code: 'SP-00001', name: 'Tinh dầu', kind: 'tieu_hao', unit: 'ml', qty: -2, needed: 15, shortage: 17, negative: true },
      { product_id: 'pr_2', code: 'SP-00002', name: 'Khăn', kind: 'tieu_hao', unit: 'cai', qty: 50, needed: 60, shortage: 10, negative: false },
    ]);
    out.stock = r;
  });

  it('soát dữ liệu: đủ các loại lỗi, tỉ lệ phiếu thu có phương thức cụ thể', async () => {
    const r = await ops().spa_data_quality_issues();
    const by = Object.fromEntries(r.items.map((i) => [i.kind, i.samples]));
    expect(by).toEqual({
      'payment-khac': ['#0000001'],
      'service-duration': ['DV-00002 Gội thảo dược'],
      'arrived-no-order': ['CC33'],
      'online-unhandled': ['BB22'],
      'past-unconfirmed': ['DD44'],
      'stock-negative': ['SP-00001 Tinh dầu (tồn -2.0)'],
      'customer-no-source': ['KH-00002'],
      'usage-no-staff': ['ord_2'],
    });
    expect(r.payment_method_rate).toEqual({ total: 2, specific: 1, rate: 50, meets_target: false });
    expect(r).toMatchObject({ days: 7, count: 8, partial: false, missing: [] });
    expect((await ops().spa_data_quality_issues({ max_refs: 1 })).items.every((i) => !i.truncated)).toBe(true);
    out.quality = r;
  });

  it('nguồn khách → doanh thu', async () => {
    const r = await ops().spa_customer_sources();
    expect(r.items).toEqual([
      { source: 'Zalo OA', new_customers: 1, buying_customers: 1, orders: 1, revenue: 300_000, paid: 300_000 },
      { source: 'Chưa ghi nguồn', new_customers: 1, buying_customers: 0, orders: 0, revenue: 0, paid: 0 },
    ]);
    expect(r.period).toEqual({ from: addDays(today, -90), to: today });
    out.sources = r;
  });

  it('KPI nhân viên', async () => {
    const r = await ops().spa_staff_kpi({ from: addDays(today, -10), to: D1 });
    expect(r.items).toEqual([
      { staff_id: 'st_a', staff: 'An', line_revenue: 300_000, lines: 1, sessions_done: 0, appointments: 1, no_shows: 0, commission: 0 },
    ]);
    out.kpi = r;
  });

  it('bảng giá dịch vụ & gói, lọc theo tên không phân biệt hoa thường', async () => {
    const r = await ops().spa_service_catalog();
    expect(r.services).toEqual([
      { code: 'DV-00002', name: 'Gội thảo dược', category: null, price: 150_000, sale_price: 120_000, duration_min: null, description: null },
      { code: 'DV-00001', name: 'Massage cổ vai gáy', category: null, price: 300_000, sale_price: null, duration_min: 60, description: 'Thư giãn' },
    ]);
    expect(r.packages).toEqual([
      {
        code: 'GOI-1', name: 'Gói massage 10 buổi', scope: null, face_value: 3_000_000, sale_price: 2_500_000, validity_days: null,
        session_gap_days: 7, unlimited: 0, note: null, services: [{ name: 'Massage cổ vai gáy', sessions: 10 }],
      },
    ]);
    const q = await ops().spa_service_catalog({ q: 'MASSAGE' });
    expect(q.services).toHaveLength(1);
    expect(q.packages).toHaveLength(1);
    out.catalog = r;
  });

  it('tool MCP đi qua store của ctx (await được)', async () => {
    const names = new Set<string>(OPS_OPS);
    const tools = TOOLS.filter((t) => names.has(t.name));
    expect(tools).toHaveLength(OPS_OPS.length);
    const run = (n: string, args: unknown) => tools.find((t) => t.name === n)!.run(b.ctx, args as never);
    const r = (await run('spa_open_debts', {})) as { total_debt: number };
    expect(r.total_debt).toBe(300_000);
    const d = (await run('spa_appointments_day', { date: D1 })) as { count: number };
    expect(d.count).toBe(2);
  });
});

describe('SpaOpsStore — hai backend trả cùng DTO', () => {
  it('mọi op giống nhau', () => {
    const [l, p] = SPA_BACKENDS.map(([n]) => results.get(n)!);
    expect(Object.keys(l!).length).toBeGreaterThanOrEqual(12);
    expect(p).toEqual(l);
  });
});
