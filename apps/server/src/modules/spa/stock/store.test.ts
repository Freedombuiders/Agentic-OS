// Bộ test hợp đồng cho SpaStockStore: CÙNG một bộ chạy trên SQLite cũ (legacy) và Postgres (PGlite).
// Cuối file: tranh chấp đồng thời trên Postgres thật (chỉ chạy khi đặt SPA_TEST_PG_URL).
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SpaStockDoc } from '@aios/shared';
import { SPA_BACKENDS, seedStaff, type SpaTestBackend } from '../testkit.js';
import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../db/testkit.js';
import type { SpaPg } from '../db/pg.js';
import { SpaStockError } from './repo.js';
import { spaStockRoutes } from './routes.js';
import { pgStockStore } from './store.js';

const STAFF = 'st_test';
const WH = 'wh_ban'; // wh_main ('Kho tổng') do migration tạo sẵn
const P_CHAI = 'p_dau_goi'; // base chai, sub ml, 1 chai = 100 ml
const P_HOP = 'p_serum'; // chỉ có đơn vị gốc, chưa có giá nhập

type Ins = (table: string, row: Record<string, unknown>) => Promise<void>;

async function seedBase(insert: Ins): Promise<void> {
  await insert('spa_warehouse', { id: WH, name: 'Kho chính', kind: 'ban', active: true });
  await insert('spa_warehouse', { id: 'wh_th', name: 'Kho tiêu hao', kind: 'tieu_hao', active: true });
  await insert('spa_product', { id: P_CHAI, code: 'SP-00001', name: 'Dầu gội detox', kind: 'ban', price: 350_000, cost_price: 200_000, base_unit: 'chai', sub_unit: 'ml', sub_ratio: 100 });
  await insert('spa_product', { id: P_HOP, code: 'SP-00002', name: 'Serum dưỡng tóc', kind: 'ban', price: 500_000, base_unit: 'hop' });
  await insert('spa_service', { id: 'dv_1', code: 'DV-00001', name: 'Gội dưỡng', price: 100_000, duration_min: 30 });
  await insert('spa_service_consumable', { service_id: 'dv_1', product_id: P_CHAI, qty: 50, unit: 'ml' });
}

async function expectStockError(p: Promise<unknown>, status: number, re?: RegExp): Promise<void> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(SpaStockError);
    expect((e as SpaStockError).status).toBe(status);
    if (re) expect((e as Error).message).toMatch(re);
    return;
  }
  throw new Error(`mong lỗi ${status} nhưng lệnh chạy được`);
}

describe.each(SPA_BACKENDS)('SpaStockStore — %s', (_name, make) => {
  let b: SpaTestBackend;
  const st = () => b.stores.stock;

  beforeEach(async () => {
    b = await make();
    await seedStaff(b, STAFF);
    await seedBase((t, r) => b.insert(t, r));
  });
  afterEach(async () => {
    await b.close();
  });

  it('kho: liệt kê (active 0/1), đọc, 404', async () => {
    const ws = await st().listWarehouses();
    expect(ws.map((w) => [w.id, w.active])).toEqual([
      [WH, 1],
      ['wh_th', 1],
      ['wh_main', 1],
    ]);
    expect((await st().getWarehouse(WH)).name).toBe('Kho chính');
    await expectStockError(st().getWarehouse('khong-co'), 404);
  });

  it('phiếu nhập nháp không đổi tồn; ghi sổ sinh move, quy đổi đơn vị phụ; ghi sổ lần hai 409', async () => {
    const doc = await st().createDoc(
      { kind: 'nhap', warehouse_id: WH, partner: 'NCC A', lines: [{ product_id: P_CHAI, qty: 800, unit: 'ml', unit_cost: 210_000 }, { product_id: P_HOP, qty: 3, unit: 'hop' }] },
      STAFF,
    );
    expect(doc.code).toMatch(/^PN-\d{6}$/);
    expect(doc.status).toBe('draft');
    expect(doc.lines.map((l) => [l.product_id, l.qty_base])).toEqual([
      [P_CHAI, 8],
      [P_HOP, 3],
    ]);
    expect((await st().listMoves({})).total).toBe(0);

    const posted = await st().postDoc(doc.id, STAFF);
    expect(posted.status).toBe('posted');
    expect(posted.posted_at).not.toBeNull();
    expect(await st().currentQty(WH, P_CHAI)).toBe(8);
    expect(await st().currentQty(WH, P_HOP)).toBe(3);
    await expectStockError(st().postDoc(doc.id, STAFF), 409, /ghi sổ rồi/);
    expect(await st().checkStockInvariant()).toEqual([]);

    const list = await st().listStock({ warehouse_id: WH });
    expect(list.total).toBe(2);
    const chai = list.items.find((i) => i.product_id === P_CHAI)!;
    expect(chai).toMatchObject({ qty: 8, qty_sub: 800, cost_price: 210_000, value: 1_680_000, state: 'binh_thuong', product_name: 'Dầu gội detox' });
    // Serum chưa có giá nhập → tổng giá trị null kèm lý do, không phải 0.
    expect(list.summary.value).toBeNull();
    expect(list.summary.missing_cost_count).toBe(1);
    expect((await st().listStock({ q: 'serum' })).items.map((i) => i.product_id)).toEqual([P_HOP]);

    const moves = await st().listMoves({ product_id: P_CHAI });
    expect(moves.total).toBe(1);
    expect(moves.items[0]).toMatchObject({ qty: 8, unit: 'chai', ref_kind: 'stock_doc', ref_id: doc.id, ref_code: doc.code });
  });

  it('xuất, kiểm kê, huỷ phiếu đã ghi sổ (move đảo dấu), huỷ lần hai 409; phiếu nháp huỷ không đụng sổ', async () => {
    await st().createDoc({ kind: 'nhap', warehouse_id: WH, post: true, lines: [{ product_id: P_HOP, qty: 10, unit: 'hop' }] }, STAFF);
    const out = await st().createDoc({ kind: 'xuat', warehouse_id: WH, post: true, lines: [{ product_id: P_HOP, qty: 4, unit: 'hop' }] }, STAFF);
    expect(out.code).toMatch(/^PX-/);
    expect(await st().currentQty(WH, P_HOP)).toBe(6);
    const chk = await st().createDoc({ kind: 'kiem_ke', warehouse_id: WH, post: true, lines: [{ product_id: P_HOP, qty: 5, unit: 'hop' }] }, STAFF);
    expect(chk.code).toMatch(/^PK-/);
    expect(await st().currentQty(WH, P_HOP)).toBe(5);

    const v = await st().voidDoc(out.id, 'Nhầm', STAFF);
    expect(v.status).toBe('void');
    expect(v.void_reason).toBe('Nhầm');
    expect(await st().currentQty(WH, P_HOP)).toBe(9);
    expect((await b.rows('spa_stock_move', { ref_id: out.id })).map((m) => Number(m.qty)).sort((a, c) => a - c)).toEqual([-4, 4]);
    await expectStockError(st().voidDoc(out.id, null, STAFF), 409);
    await expectStockError(st().postDoc(out.id, STAFF), 409, /đã huỷ/);

    const draft = await st().createDoc({ kind: 'xuat', warehouse_id: WH, lines: [{ product_id: P_HOP, qty: 1, unit: 'hop' }] }, STAFF);
    await st().voidDoc(draft.id, null, STAFF);
    expect((await b.rows('spa_stock_move', { ref_id: draft.id })).length).toBe(0);
    expect(await st().checkStockInvariant()).toEqual([]);

    const docs = await st().listDocs({ warehouse_id: WH, status: 'void' });
    expect(docs.map((d) => d.id).sort()).toEqual([out.id, draft.id].sort());
    expect((await st().getDoc(chk.id)).lines[0]!.qty).toBe(5);
  });

  it('lỗi nghiệp vụ: kho lạ 404, phiếu không tồn tại 404, đơn vị phụ thiếu tỉ lệ 400', async () => {
    await expectStockError(st().createDoc({ kind: 'nhap', warehouse_id: 'khong-co', lines: [{ product_id: P_HOP, qty: 1, unit: 'hop' }] }, STAFF), 404);
    await expectStockError(st().getDoc('khong-co'), 404);
    await expectStockError(st().postDoc('khong-co', STAFF), 404);
    await b.insert('spa_product', { id: 'p_le', code: 'SP-00003', name: 'Lẻ', kind: 'ban', price: 1, base_unit: 'hop', sub_unit: 'vien' });
    await expectStockError(st().createDoc({ kind: 'nhap', warehouse_id: WH, lines: [{ product_id: 'p_le', qty: 1, unit: 'vien' }] }, STAFF), 400);
  });

  it('consumeForService: trừ đúng định mức vào kho tiêu hao, gọi lại không trùng, chưa khai định mức thì 0', async () => {
    expect(await st().consumeForService({ serviceId: 'dv_1', refType: 'service_usage', refId: 'u1', actorId: STAFF })).toBe(1);
    expect(await st().consumeForService({ serviceId: 'dv_1', refType: 'service_usage', refId: 'u1', actorId: STAFF })).toBe(0);
    expect(await st().currentQty('wh_th', P_CHAI)).toBe(-0.5);
    expect(await st().consumeForService({ serviceId: 'khong-dinh-muc', refType: 'service_usage', refId: 'u2' })).toBe(0);
    const neg = await st().listStock({ negative_only: true });
    expect(neg.items.map((i) => [i.warehouse_id, i.state])).toEqual([['wh_th', 'am']]);
    expect(await st().checkStockInvariant()).toEqual([]);
  });

  it('route: Idempotency-Key cho post/void — gọi lại trả kết quả cũ, không ghi sổ lần hai', async () => {
    const app = b.app((a) => a.route('/', spaStockRoutes(b.ctx, b.stores)), ['stock.list', 'stock.doc.create', 'stock.doc.post', 'stock.doc.void', 'stock.move.view'], STAFF);
    const post = (url: string, body: unknown, key?: string) =>
      app.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) }, body: JSON.stringify(body) });
    const created = await post('/stock/docs', { kind: 'nhap', warehouse_id: WH, lines: [{ product_id: P_HOP, qty: 2, unit: 'hop' }] });
    expect(created.status).toBe(201);
    const doc = (await created.json()) as SpaStockDoc;
    const r1 = await post(`/stock/docs/${doc.id}/post`, {}, 'k-post');
    const r2 = await post(`/stock/docs/${doc.id}/post`, {}, 'k-post');
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r2.headers.get('Idempotency-Replayed')).toBe('true');
    expect((await post(`/stock/docs/${doc.id}/post`, {})).status).toBe(409);
    expect((await b.rows('spa_stock_move', { ref_id: doc.id })).length).toBe(1);
    expect((await post(`/stock/docs/${doc.id}/void`, { reason: 'x' }, 'k-void')).status).toBe(200);
    expect((await post(`/stock/docs/${doc.id}/void`, { reason: 'x' }, 'k-void')).status).toBe(200);
    expect((await post(`/stock/docs/${doc.id}/void`, { reason: 'khác' }, 'k-void')).status).toBe(422);
    expect((await b.rows('spa_stock_move', { ref_id: doc.id })).length).toBe(2);
    const moves = await app.request('/stock/moves?product_id=' + P_HOP);
    expect(((await moves.json()) as { total: number }).total).toBe(2);
  });
});

describe('SpaStockStore — DTO hai backend giống nhau', () => {
  it('cùng kịch bản → cùng tồn kho và phiếu (bỏ id/thời điểm)', async () => {
    const out: unknown[] = [];
    for (const [, make] of SPA_BACKENDS) {
      const b = await make();
      try {
        await seedStaff(b, STAFF);
        await seedBase((t, r) => b.insert(t, r));
        const d = await b.stores.stock.createDoc(
          { kind: 'nhap', warehouse_id: WH, post: true, lines: [{ product_id: P_CHAI, qty: 250, unit: 'ml', unit_cost: 190_000 }, { product_id: P_HOP, qty: 2, unit: 'hop' }] },
          STAFF,
        );
        await b.stores.stock.createDoc({ kind: 'xuat', warehouse_id: WH, post: true, lines: [{ product_id: P_CHAI, qty: 1, unit: 'chai' }] }, STAFF);
        const doc = await b.stores.stock.getDoc(d.id);
        const { id: _i, created_at: _c, posted_at: _p, lines, ...rest } = doc;
        const stock = await b.stores.stock.listStock({});
        out.push({ doc: { ...rest, lines: lines.map(({ id: _l, doc_id: _d, ...l }) => l) }, stock });
      } finally {
        await b.close();
      }
    }
    expect(out[1]).toEqual(out[0]);
  });
});

// ---------------------------------------------------------------- Postgres thật: tranh chấp đồng thời

describe.skipIf(!SPA_TEST_PG_URL)('SpaStockStore — Postgres thật, đồng thời', () => {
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

  it('post cùng một phiếu đồng thời: chỉ ghi sổ một lần', async () => {
    const store = pgStockStore(db);
    const doc = await store.createDoc({ kind: 'nhap', warehouse_id: WH, lines: [{ product_id: P_HOP, qty: 7, unit: 'hop' }, { product_id: P_CHAI, qty: 3, unit: 'chai' }] }, STAFF);
    const res = await Promise.allSettled(Array.from({ length: 4 }, () => store.postDoc(doc.id, STAFF)));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of res.filter((x): x is PromiseRejectedResult => x.status === 'rejected')) expect((r.reason as SpaStockError).status).toBe(409);
    const n = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_stock_move WHERE ref_id = ${doc.id}`.execute(db);
    expect(n.rows[0]!.n).toBe(2);
    expect(await store.currentQty(WH, P_HOP)).toBe(7);
    expect(await store.checkStockInvariant()).toEqual([]);
  });

  it('huỷ cùng một phiếu đồng thời: chỉ một move đảo dấu', async () => {
    const store = pgStockStore(db);
    const doc = await store.createDoc({ kind: 'nhap', warehouse_id: WH, post: true, lines: [{ product_id: P_HOP, qty: 5, unit: 'hop' }] }, STAFF);
    const res = await Promise.allSettled(Array.from({ length: 3 }, () => store.voidDoc(doc.id, 'x', STAFF)));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await store.currentQty(WH, P_HOP)).toBe(0);
    expect(await store.checkStockInvariant()).toEqual([]);
  });

  it('nhiều phiếu khác nhau cùng sản phẩm ghi sổ đồng thời: tồn = tổng move (không mất cập nhật)', async () => {
    const store = pgStockStore(db);
    const docs: string[] = [];
    for (let i = 0; i < 6; i++) {
      docs.push((await store.createDoc({ kind: 'nhap', warehouse_id: WH, lines: [{ product_id: P_HOP, qty: 1, unit: 'hop' }, { product_id: P_CHAI, qty: 2, unit: 'chai' }] }, STAFF)).id);
    }
    await Promise.all([
      ...docs.map((id) => store.postDoc(id, STAFF)),
      ...[1, 2, 3].map((i) => store.consumeForService({ serviceId: 'dv_1', refType: 'service_usage', refId: `u${i}`, warehouseId: WH })),
    ]);
    expect(await store.currentQty(WH, P_HOP)).toBe(6);
    expect(await store.currentQty(WH, P_CHAI)).toBeCloseTo(12 - 1.5);
    expect(await store.checkStockInvariant()).toEqual([]);
  });
});
