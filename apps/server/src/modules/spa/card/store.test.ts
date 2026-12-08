// Bộ test hợp đồng cho SpaCardStore: CÙNG một bộ chạy trên SQLite cũ (legacy) và Postgres (PGlite).
// Cuối file: tranh chấp đồng thời trên Postgres thật (chỉ chạy khi đặt SPA_TEST_PG_URL).
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SpaCardDetail } from '@aios/shared';
import { SPA_BACKENDS, seedStaff, type SpaTestBackend } from '../testkit.js';
import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../db/testkit.js';
import type { SpaPg } from '../db/pg.js';
import { inSpaTx } from '../db/pg.js';
import * as repo from './repo.js';
import { SpaCardError } from './repo.js';
import * as cardPg from './pg.js';
import { spaCardRoutes } from './routes.js';
import { pgCardStore } from './store.js';

const STAFF = 'st_test';
const CUS = 'cus_1';

type Ins = (table: string, row: Record<string, unknown>) => Promise<void>;

/** Dữ liệu nền dùng chung cho cả hai backend (và Postgres thật). */
async function seedBase(insert: Ins): Promise<void> {
  await insert('spa_customer', { id: CUS, code: 'KH-00001', full_name: 'Lê Võ Thuỷ Tiên', phone: '0912345678', branch_id: 'br_main' });
  await insert('spa_service', { id: 'dv_1', code: 'DV-00001', name: 'Vi chạm nửa đầu', price: 2_000_000, duration_min: 90 });
  await insert('spa_service', { id: 'dv_2', code: 'DV-00002', name: 'Phục hồi nang tóc', price: 1_500_000, duration_min: 60 });
  // Định mức vật tư cho dv_1 → trừ buổi phải sinh move kho trong cùng transaction.
  await insert('spa_product', { id: 'p_tinh_dau', code: 'SP-00001', name: 'Tinh dầu', kind: 'tieu_hao', price: 100_000, base_unit: 'chai', sub_unit: 'ml', sub_ratio: 100 });
  await insert('spa_warehouse', { id: 'wh_th', name: 'Kho tiêu hao', kind: 'tieu_hao', active: true });
  await insert('spa_service_consumable', { service_id: 'dv_1', product_id: 'p_tinh_dau', qty: 10, unit: 'ml' });
}

/** Bán gói trong một đơn đã thanh toán (ghi thẳng bảng đơn — lát cắt đơn hàng không thuộc bộ test này). */
async function seedPaidOrder(insert: Ins, packageId: string, amount = 10_000_000, orderedAt = new Date().toISOString()): Promise<string> {
  const orderId = randomUUID();
  await insert('spa_order', {
    id: orderId, code: `ĐH-T${Math.floor(Math.random() * 1e9)}`, customer_id: CUS, kind: 'ban', subtotal: amount, total: amount,
    paid: amount, debt: 0, status: 'da_thanh_toan', created_by: STAFF, ordered_at: orderedAt,
  });
  await insert('spa_order_line', {
    id: randomUUID(), order_id: orderId, kind: 'goi_lieu_trinh', package_id: packageId, name_snapshot: 'Gói liệu trình',
    unit_price: amount, qty: 1, amount,
  });
  return orderId;
}

async function expectCardError(p: Promise<unknown>, status: number, re?: RegExp): Promise<void> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(SpaCardError);
    expect((e as SpaCardError).status).toBe(status);
    if (re) expect((e as Error).message).toMatch(re);
    return;
  }
  throw new Error(`mong lỗi ${status} nhưng lệnh chạy được`);
}

const ALL_PERMS = [
  'package.list', 'package.create', 'package.edit', 'card.list', 'card.view', 'card.issue', 'card.session.use',
  'card.session.void', 'card.extend', 'card.revoke', 'report.card', 'prepaid.list', 'prepaid.sell', 'prepaid.view',
  'prepaid.value.create', 'prepaid.value.edit',
];

describe.each(SPA_BACKENDS)('SpaCardStore — %s', (_name, make) => {
  let b: SpaTestBackend;
  const cards = () => b.stores.cards;
  /**
   * spendPrepaid không còn là op của store (mục 6.2: chỉ phiếu thu tk_tra_truoc của lát đơn hàng gọi nó, xem
   * order/store.test.ts). Ở đây vẫn kiểm hợp đồng của chính hàm trên cả hai backend.
   */
  const spend = (id: string, amount: number) =>
    b.pg
      ? inSpaTx(b.pg, (trx) => cardPg.spendPrepaid(trx, id, amount, null, STAFF))
      : Promise.resolve().then(() => repo.spendPrepaid(b.sqlite, id, amount, null, STAFF));

  beforeEach(async () => {
    b = await make();
    await seedStaff(b, STAFF);
    await seedBase((t, r) => b.insert(t, r));
  });
  afterEach(async () => {
    await b.close();
  });

  async function newPackage(name: string, services: Array<[string, number]>, opts: { unlimited?: boolean; validity_days?: number | null } = {}) {
    return cards().createPackage(
      {
        name,
        face_value: 10_000_000,
        sale_price: 10_000_000,
        unlimited: opts.unlimited ?? false,
        validity_days: opts.validity_days ?? null,
        session_gap_days: 7,
        services: services.map(([service_id, sessions]) => ({ service_id, sessions, unit_price: 1_000_000 })),
      } as never,
      STAFF,
    );
  }
  async function issue(pkgId: string, orderedAt?: string): Promise<string> {
    const orderId = await seedPaidOrder((t, r) => b.insert(t, r), pkgId, 10_000_000, orderedAt);
    const issued = await cards().issueCardsForOrder(orderId, STAFF);
    expect(issued).toHaveLength(1);
    return issued[0]!.id;
  }
  async function expectUsedMatchesUsages(cardId: string) {
    for (const it of await b.rows('spa_card_item', { card_id: cardId })) {
      const live = (await b.rows('spa_card_usage', { card_item_id: it.id })).filter((u) => u.voided_at === null);
      expect(Number(it.used)).toBe(live.length);
    }
  }

  it('gói: tạo, đọc, sửa, liệt kê; DTO giữ unlimited 0/1', async () => {
    const pkg = await newPackage('Phục hồi', [['dv_1', 5], ['dv_2', 3]]);
    expect(pkg.code).toMatch(/^GOI-\d{4}$/);
    expect(pkg.unlimited).toBe(0);
    expect(pkg.total_sessions).toBe(8);
    expect(pkg.services?.map((s) => s.service_name)).toEqual(['Phục hồi nang tóc', 'Vi chạm nửa đầu']);
    const upd = await cards().updatePackage(pkg.id, { name: 'Phục hồi 2', unlimited: true } as never, STAFF);
    expect(upd.name).toBe('Phục hồi 2');
    expect(upd.unlimited).toBe(1);
    const list = await cards().listPackages({ q: 'phục' });
    expect(list.items.map((p) => p.id)).toEqual([pkg.id]);
    expect(list.items[0]!.total_sessions).toBe(8);
    await expectCardError(cards().getPackage('khong-co'), 404);
    expect((await b.rows('spa_audit_log', { entity: 'spa_package', entity_id: pkg.id })).length).toBe(2);
  });

  it('phát hành thẻ: mỗi dòng gói một thẻ, gọi lại không trùng, đơn nháp bị chặn', async () => {
    const pkg = await newPackage('Gói A', [['dv_1', 2], ['dv_2', 1]]);
    const orderId = await seedPaidOrder((t, r) => b.insert(t, r), pkg.id);
    const first = await cards().issueCardsForOrder(orderId, STAFF);
    expect(first).toHaveLength(1);
    expect(first[0]!.code).toMatch(/^THE-LT-\d+$/);
    expect(first[0]!.paid).toBe(10_000_000);
    expect(first[0]!.total_sessions).toBe(3);
    expect(await cards().issueCardsForOrder(orderId, STAFF)).toEqual([]);
    expect((await cards().cardItems(first[0]!.id)).map((i) => [i.service_id, i.total, i.used])).toEqual([
      ['dv_2', 1, 0],
      ['dv_1', 2, 0],
    ]);
    await b.insert('spa_order', { id: 'o_nhap', code: 'ĐH-NHAP', customer_id: CUS, kind: 'ban', status: 'nhap', created_by: STAFF, ordered_at: new Date().toISOString() });
    await expectCardError(cards().issueCardsForOrder('o_nhap', STAFF), 409);
    await expectCardError(cards().issueCardsForOrder('khong-co', STAFF), 404);
  });

  it('trừ buổi: đơn 0đ + dòng đơn + usage + move kho; vượt trần 409 không ghi gì; hết buổi → done', async () => {
    const cardId = await issue((await newPackage('Gói B', [['dv_1', 2]])).id);
    const item = (await cards().cardItems(cardId))[0]!;
    const r = await cards().useCard(cardId, { items: [{ card_item_id: item.id, staff_id: STAFF, note: 'buổi 1' }] }, STAFF);
    expect(r.usages).toHaveLength(1);
    expect(r.usages[0]!.seq).toBe(1);
    expect(r.order_code).toMatch(/^ĐH-\d+$/);
    expect(r.card_status).toBe('active');
    const order = await b.one('spa_order', { id: r.order_id });
    expect(order).toMatchObject({ kind: 'tru_buoi', total: 0, status: 'da_thanh_toan', branch_id: 'br_main' });
    expect((await b.rows('spa_order_line', { order_id: r.order_id })).length).toBe(1);
    // định mức 10 ml = 0,1 chai
    const moves = await b.rows('spa_stock_move', { ref_kind: 'service_usage', ref_id: r.usages[0]!.id });
    expect(moves.map((m) => Number(m.qty))).toEqual([-0.1]);
    expect(Number((await b.one('spa_stock', { warehouse_id: 'wh_th', product_id: 'p_tinh_dau' }))!.qty)).toBeCloseTo(-0.1);

    await expectCardError(
      cards().useCard(cardId, { items: [{ card_item_id: item.id, staff_id: STAFF }, { card_item_id: item.id, staff_id: STAFF }] }, STAFF),
      409,
      /chỉ còn 1 buổi/,
    );
    expect((await b.rows('spa_card_usage', { card_item_id: item.id })).length).toBe(1);

    const last = await cards().useCard(cardId, { items: [{ card_item_id: item.id, staff_id: STAFF }] }, STAFF);
    expect(last.card_status).toBe('done');
    expect((await cards().getCard(cardId)).status).toBe('done');
    await expectCardError(cards().useCard(cardId, { items: [{ card_item_id: item.id, staff_id: STAFF }] }, STAFF), 409);
    await expectUsedMatchesUsages(cardId);
  });

  it('trừ buổi: item của thẻ khác 404, thẻ hết hạn 409 rồi đánh dấu expired', async () => {
    const cardA = await issue((await newPackage('A', [['dv_1', 2]])).id);
    const cardB = await issue((await newPackage('B', [['dv_2', 2]])).id);
    const itemB = (await cards().cardItems(cardB))[0]!;
    await expectCardError(cards().useCard(cardA, { items: [{ card_item_id: itemB.id, staff_id: STAFF }] }, STAFF), 404);

    const exp = await issue((await newPackage('Exp', [['dv_1', 5]], { validity_days: 1 })).id, '2026-01-01T09:00:00.000Z');
    const item = (await cards().cardItems(exp))[0]!;
    await expectCardError(cards().useCard(exp, { items: [{ card_item_id: item.id, staff_id: STAFF }] }, STAFF), 409, /quá hạn/);
    // SQLite đã tự đánh dấu (→ false); Postgres cuộn lại nên lệnh riêng mới đánh dấu (→ true). Sau đó hai bên như nhau.
    await cards().markCardExpiredIfDue(exp, null, STAFF);
    expect((await cards().getCard(exp)).status).toBe('expired');
    expect(await cards().markCardExpiredIfDue(exp, null, STAFF)).toBe(false);
  });

  it('huỷ buổi: giảm used, huỷ đơn trừ buổi, thẻ done sống lại; huỷ lần hai 409', async () => {
    const cardId = await issue((await newPackage('Gói C', [['dv_1', 1]])).id);
    const item = (await cards().cardItems(cardId))[0]!;
    const r = await cards().useCard(cardId, { items: [{ card_item_id: item.id, staff_id: STAFF }] }, STAFF);
    expect(r.card_status).toBe('done');
    const v = await cards().voidUsage(cardId, r.usages[0]!.id, '  Nhầm khách  ', STAFF);
    expect(v.void_reason).toBe('Nhầm khách');
    expect(v.voided_by).toBe(STAFF);
    expect(v.voided_at).not.toBeNull();
    expect((await b.one('spa_order', { id: r.order_id }))!.status).toBe('huy');
    expect((await cards().getCard(cardId)).status).toBe('active');
    expect((await cards().cardItems(cardId))[0]!.used).toBe(0);
    await expectCardError(cards().voidUsage(cardId, r.usages[0]!.id, 'lại', STAFF), 409);
    await expectCardError(cards().voidUsage(cardId, 'khong-co', 'x', STAFF), 404);
    await expectUsedMatchesUsages(cardId);
  });

  it('chi tiết, danh sách, tiền treo; gia hạn và thu hồi', async () => {
    const cardId = await issue((await newPackage('Gói D', [['dv_1', 4]])).id);
    const unl = await issue((await newPackage('Unl', [['dv_2', 0]], { unlimited: true })).id);
    const item = (await cards().cardItems(cardId))[0]!;
    await cards().useCard(cardId, { items: [{ card_item_id: item.id, staff_id: STAFF }] }, STAFF);

    const d = await cards().cardDetail(cardId);
    expect(d.usages).toHaveLength(1);
    expect(d.items[0]!.remaining).toBe(3);
    expect(d.remaining_sessions).toBe(3);
    expect(d.unused_value).toBe(7_500_000);
    expect((await cards().getCard(unl)).unlimited).toBe(1);

    const list = await cards().listCards({ customer_id: CUS });
    expect(list.total).toBe(2);
    expect(list.unlimited_count).toBe(1);
    expect(list.unused_value_total).toBe(7_500_000);
    expect((await cards().listCards({ q: 'gói d' })).items.map((c) => c.id)).toEqual([cardId]);

    const uv = await cards().unusedValue();
    expect(uv.total).toBe(7_500_000);
    expect(uv.session_count).toBe(3);
    expect(uv.unlimited.card_count).toBe(1);

    const ext = await cards().extendCard(cardId, '2099-01-01T00:00:00.000Z', 'Khách ốm', STAFF);
    expect(ext.expires_at).toMatch(/^2099-01-01/);
    const rev = await cards().revokeCard(cardId, 'Khiếu nại', STAFF);
    expect(rev.status).toBe('revoked');
    await expectCardError(cards().revokeCard(cardId, 'lại', STAFF), 409);
    await expectCardError(cards().extendCard(cardId, null, null, STAFF), 409);
    await expectCardError(cards().useCard(cardId, { items: [{ card_item_id: item.id, staff_id: STAFF }] }, STAFF), 409);
  });

  it('ví trả trước: mệnh giá, bán, sổ ví, tiêu đến 0 → used_up, tiêu quá số dư 409', async () => {
    const values = await cards().listPrepaidValues();
    expect(values.map((v) => v.id)).toContain('ppv_member');
    const nv = await cards().createPrepaidValue({ name: 'Bạc', face_value: 2_000_000, sale_price: 1_800_000, validity_days: 30, status: 'active' }, STAFF);
    expect(nv.face_value).toBe(2_000_000);
    const upd = await cards().updatePrepaidValue(nv.id, { sale_price: 1_700_000 }, STAFF);
    expect(upd.sale_price).toBe(1_700_000);

    const card = await cards().sellPrepaidCard({ customer_id: CUS, value_id: 'ppv_member' } as never, STAFF);
    expect(card.code).toMatch(/^THE-TT-\d{4}$/);
    expect(card.balance).toBe(5_000_000);
    expect(card.paid).toBe(5_000_000);
    expect((await cards().listPrepaidCards({ customer_id: CUS })).map((c) => c.id)).toEqual([card.id]);

    const s1 = await spend(card.id, 3_000_000);
    expect(s1.card.balance).toBe(2_000_000);
    await expectCardError(spend(card.id, 2_500_000), 409, /chỉ còn 2000000đ/);
    await expectCardError(spend(card.id, 0), 400);
    const s2 = await spend(card.id, 2_000_000);
    expect(s2.card.balance).toBe(0);
    expect(s2.card.status).toBe('used_up');
    await expectCardError(spend(card.id, 1), 409, /used_up/);

    const txns = await cards().prepaidTxns(card.id);
    expect(txns.map((t) => [t.amount, t.balance_after])).toEqual([
      [5_000_000, 5_000_000],
      [-3_000_000, 2_000_000],
      [-2_000_000, 0],
    ]);
    await expectCardError(cards().prepaidTxns('khong-co'), 404);
    await expectCardError(cards().sellPrepaidCard({ customer_id: 'khong-co', value_id: 'ppv_member' } as never, STAFF), 404);
  });

  it('seq buổi = MAX(seq) của item kể cả buổi đã huỷ + 1 (mục 6.4): không trùng sau khi huỷ', async () => {
    const cardId = await issue((await newPackage('Seq', [['dv_2', 6]])).id);
    const item = (await cards().cardItems(cardId))[0]!;
    const one = { items: [{ card_item_id: item.id, staff_id: STAFF }] };
    const seqs: number[] = [];
    for (let i = 0; i < 3; i++) seqs.push((await cards().useCard(cardId, one, STAFF)).usages[0]!.seq);
    expect(seqs).toEqual([1, 2, 3]);
    const mid = (await cards().cardUsages(cardId)).find((u) => u.seq === 2)!;
    await cards().voidUsage(cardId, mid.id, 'nhầm', STAFF);
    // Cách cũ (seq = used + 1) ra 3 — trùng buổi 3 còn sống. Nay: 4 rồi 5, kể cả hai buổi trong một lần gọi.
    const two = await cards().useCard(cardId, { items: [one.items[0]!, one.items[0]!] }, STAFF);
    expect(two.usages.map((u) => u.seq)).toEqual([4, 5]);
    // Huỷ buổi số lớn nhất: buổi sau vẫn không dùng lại số đó.
    const last = (await cards().cardUsages(cardId)).find((u) => u.seq === 5)!;
    await cards().voidUsage(cardId, last.id, 'nhầm', STAFF);
    expect((await cards().useCard(cardId, one, STAFF)).usages[0]!.seq).toBe(6);
    expect((await cards().cardItems(cardId))[0]!.used).toBe(4);
  });

  it('resolveActor: nhân viên ngừng hoạt động bị từ chối', async () => {
    expect(await cards().resolveActor(STAFF)).toBe(STAFF);
    await expectCardError(cards().resolveActor(null), 401);
    await expectCardError(cards().resolveActor('khong-co'), 401);
  });

  it('route: Idempotency-Key cho trừ buổi/huỷ buổi/tiêu ví — gọi lại trả kết quả cũ, không ghi lần hai', async () => {
    const app = b.app((a) => a.route('/', spaCardRoutes(b.ctx, b.stores)), ALL_PERMS, STAFF);
    const post = (url: string, body: unknown, key?: string) =>
      app.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) }, body: JSON.stringify(body) });

    const cardId = await issue((await newPackage('Idem', [['dv_1', 3]])).id);
    const item = (await cards().cardItems(cardId))[0]!;
    const body = { items: [{ card_item_id: item.id, staff_id: STAFF }] };
    const r1 = await post(`/cards/${cardId}/use`, body, 'k-use-1');
    expect(r1.status).toBe(200);
    const j1 = await r1.json();
    const r2 = await post(`/cards/${cardId}/use`, body, 'k-use-1');
    expect(r2.status).toBe(200);
    expect(r2.headers.get('Idempotency-Replayed')).toBe('true');
    expect(await r2.json()).toEqual(j1);
    expect((await cards().cardItems(cardId))[0]!.used).toBe(1);
    // cùng khoá, khác payload → 422
    const r3 = await post(`/cards/${cardId}/use`, { ...body, used_at: '2026-06-01T00:00:00.000Z' }, 'k-use-1');
    expect(r3.status).toBe(422);

    const usageId = (j1 as { usages: Array<{ id: string }> }).usages[0]!.id;
    expect((await post(`/cards/${cardId}/usages/${usageId}/void`, { reason: 'nhầm' }, 'k-void')).status).toBe(200);
    expect((await post(`/cards/${cardId}/usages/${usageId}/void`, { reason: 'nhầm' }, 'k-void')).status).toBe(200);
    expect((await post(`/cards/${cardId}/usages/${usageId}/void`, { reason: 'nhầm' })).status).toBe(409);

    // Endpoint tiêu ví độc lập đã bỏ (mục 6.2): trả đơn bằng ví đi qua phiếu thu của đơn hàng.
    const pp = await cards().sellPrepaidCard({ customer_id: CUS, value_id: 'ppv_member' } as never, STAFF);
    expect((await post(`/prepaid-cards/${pp.id}/spend`, { amount: 1_000_000 }, 'k-spend')).status).toBe(404);
    expect((await cards().getPrepaidCard(pp.id)).balance).toBe(5_000_000);

    // Thẻ hết hạn qua route: 409 và trạng thái được ghi 'expired' trên cả hai backend.
    const exp = await issue((await newPackage('Exp2', [['dv_1', 5]], { validity_days: 1 })).id, '2026-01-01T09:00:00.000Z');
    const eItem = (await cards().cardItems(exp))[0]!;
    expect((await post(`/cards/${exp}/use`, { items: [{ card_item_id: eItem.id, staff_id: STAFF }] }, 'k-exp')).status).toBe(409);
    expect((await cards().getCard(exp)).status).toBe('expired');
  });
});

/** Bỏ id/mã/thời điểm để so DTO giữa hai backend. */
function normDetail(d: SpaCardDetail) {
  return {
    status: d.status,
    value: d.value,
    paid: d.paid,
    unlimited: d.unlimited,
    total_sessions: d.total_sessions,
    used_sessions: d.used_sessions,
    remaining_sessions: d.remaining_sessions,
    unused_value: d.unused_value,
    items: d.items.map((i) => ({ service_id: i.service_id, service_name: i.service_name, total: i.total, used: i.used, remaining: i.remaining })),
    usages: d.usages.map((u) => ({ seq: u.seq, voided: !!u.voided_at, reason: u.void_reason, service_name: u.service_name, staff_id: u.staff_id })),
    rhythm: d.rhythm,
  };
}

describe('SpaCardStore — DTO hai backend giống nhau', () => {
  it('cùng kịch bản → cùng chi tiết thẻ', async () => {
    const out: unknown[] = [];
    for (const [, make] of SPA_BACKENDS) {
      const b = await make();
      try {
        await seedStaff(b, STAFF);
        await seedBase((t, r) => b.insert(t, r));
        const pkg = await b.stores.cards.createPackage(
          { name: 'So sánh', face_value: 9_000_000, sale_price: 9_000_000, services: [{ service_id: 'dv_1', sessions: 3, unit_price: 1 }, { service_id: 'dv_2', sessions: 2, unit_price: 1 }] } as never,
          STAFF,
        );
        const orderId = await seedPaidOrder((t, r) => b.insert(t, r), pkg.id, 9_000_000);
        const [card] = await b.stores.cards.issueCardsForOrder(orderId, STAFF);
        const items = await b.stores.cards.cardItems(card!.id);
        const u = await b.stores.cards.useCard(card!.id, { items: items.map((i) => ({ card_item_id: i.id, staff_id: STAFF })) }, STAFF);
        await b.stores.cards.voidUsage(card!.id, u.usages[0]!.id, 'thử', STAFF);
        out.push(normDetail(await b.stores.cards.cardDetail(card!.id)));
      } finally {
        await b.close();
      }
    }
    expect(out[1]).toEqual(out[0]);
  });
});

// ---------------------------------------------------------------- Postgres thật: tranh chấp đồng thời

describe.skipIf(!SPA_TEST_PG_URL)('SpaCardStore — Postgres thật, đồng thời', () => {
  let db: SpaPg;
  let dispose: () => Promise<void>;
  const ins: Ins = async (table, row) => {
    const keys = Object.keys(row);
    await sql`INSERT INTO ${sql.table(table)} (${sql.join(keys.map((k) => sql.ref(k)))}) VALUES (${sql.join(keys.map((k) => row[k]))})`.execute(db);
  };

  beforeEach(async () => {
    ({ db, dispose } = await createRealPgSpaDb(6));
    await ins('spa_staff', { id: STAFF, code: 'NV-09001', full_name: 'NV test', phone: '0900000000', email: 'st@lenxy.test', joined_at: '2026-01-01' });
    await seedBase(ins);
  });
  afterEach(async () => {
    await dispose();
  });

  it('hai lượt dùng buổi cuối cùng lúc: đúng một lượt thành công, used không vượt total', async () => {
    const store = pgCardStore(db);
    const pkg = await store.createPackage({ name: 'Một buổi', face_value: 1, sale_price: 1, services: [{ service_id: 'dv_1', sessions: 1, unit_price: 1 }] } as never, STAFF);
    const [card] = await store.issueCardsForOrder(await seedPaidOrder(ins, pkg.id), STAFF);
    const item = (await store.cardItems(card!.id))[0]!;
    const res = await Promise.allSettled(
      Array.from({ length: 4 }, () => store.useCard(card!.id, { items: [{ card_item_id: item.id, staff_id: STAFF }] }, STAFF)),
    );
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of res.filter((x): x is PromiseRejectedResult => x.status === 'rejected')) {
      expect(r.reason).toBeInstanceOf(SpaCardError);
      expect((r.reason as SpaCardError).status).toBe(409);
    }
    const after = (await store.cardItems(card!.id))[0]!;
    expect(after.used).toBe(1);
    const usages = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_card_usage WHERE card_item_id = ${item.id}`.execute(db);
    expect(usages.rows[0]!.n).toBe(1);
    const orders = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_order WHERE kind = 'tru_buoi'`.execute(db);
    expect(orders.rows[0]!.n).toBe(1);
    expect((await store.getCard(card!.id)).status).toBe('done');
  });

  it('huỷ cùng một buổi đồng thời: chỉ một lần thành công, used giảm đúng 1', async () => {
    const store = pgCardStore(db);
    const pkg = await store.createPackage({ name: 'Hai buổi', face_value: 1, sale_price: 1, services: [{ service_id: 'dv_2', sessions: 2, unit_price: 1 }] } as never, STAFF);
    const [card] = await store.issueCardsForOrder(await seedPaidOrder(ins, pkg.id), STAFF);
    const item = (await store.cardItems(card!.id))[0]!;
    await store.useCard(card!.id, { items: [{ card_item_id: item.id, staff_id: STAFF }] }, STAFF);
    const u = await store.useCard(card!.id, { items: [{ card_item_id: item.id, staff_id: STAFF }] }, STAFF);
    const res = await Promise.allSettled([1, 2, 3].map(() => store.voidUsage(card!.id, u.usages[0]!.id, 'nhầm', STAFF)));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await store.cardItems(card!.id))[0]!.used).toBe(1);
  });

  it('trừ buổi đồng thời sau khi có buổi huỷ: seq không trùng, liên tiếp sau MAX(seq)', async () => {
    const store = pgCardStore(db);
    const pkg = await store.createPackage({ name: 'Sáu buổi', face_value: 1, sale_price: 1, services: [{ service_id: 'dv_2', sessions: 6, unit_price: 1 }] } as never, STAFF);
    const [card] = await store.issueCardsForOrder(await seedPaidOrder(ins, pkg.id), STAFF);
    const item = (await store.cardItems(card!.id))[0]!;
    const one = { items: [{ card_item_id: item.id, staff_id: STAFF }] };
    await store.useCard(card!.id, one, STAFF);
    const u2 = await store.useCard(card!.id, one, STAFF);
    await store.voidUsage(card!.id, u2.usages[0]!.id, 'nhầm', STAFF);
    const res = await Promise.allSettled(Array.from({ length: 4 }, () => store.useCard(card!.id, one, STAFF)));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(4);
    const seqs = (await sql<{ seq: number }>`SELECT seq FROM spa_card_usage WHERE card_item_id = ${item.id} ORDER BY seq`.execute(db)).rows.map((r) => r.seq);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6]);
    expect((await store.cardItems(card!.id))[0]!.used).toBe(5);
  });

  it('hai lần tiêu ví cùng lúc: số dư không âm, chỉ ghi sổ phần trừ được', async () => {
    const store = pgCardStore(db);
    const card = await store.sellPrepaidCard({ customer_id: CUS, value_id: 'ppv_member' } as never, STAFF);
    const res = await Promise.allSettled(Array.from({ length: 5 }, () => inSpaTx(db, (trx) => cardPg.spendPrepaid(trx, card.id, 2_000_000, null, STAFF))));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
    const after = await store.getPrepaidCard(card.id);
    expect(after.balance).toBe(1_000_000);
    const txns = await store.prepaidTxns(card.id);
    expect(txns.reduce((s, t) => s + t.amount, 0)).toBe(after.balance);
    expect(txns.at(-1)!.balance_after).toBe(1_000_000);
  });
});
