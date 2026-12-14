// Bộ test hợp đồng cho SpaCatalogStore: CÙNG một bộ chạy trên SQLite cũ (legacy) và Postgres (PGlite).
// Postgres thật nhiều kết nối chỉ chạy khi đặt SPA_TEST_PG_URL.
import type { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SpaProductQuery, SpaServiceQuery, type SpaProduct, type SpaService } from '@aios/shared';
import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../db/testkit.js';
import { SPA_BACKENDS, type SpaTestBackend } from '../testkit.js';
import { SpaCatalogError } from './repo.js';
import { spaCatalogRoutes } from './routes.js';
import { pgCatalogStore } from './store.js';

const ACTOR = 'st_test';
const IP = '127.0.0.1';

async function expectCatalogError(p: Promise<unknown>, code: string, status: number): Promise<SpaCatalogError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(SpaCatalogError);
    expect((e as SpaCatalogError).code).toBe(code);
    expect((e as SpaCatalogError).status).toBe(status);
    return e as SpaCatalogError;
  }
  throw new Error(`Mong đợi lỗi ${code}`);
}

const svcQ = (q: Record<string, unknown> = {}) => SpaServiceQuery.parse(q);
const prdQ = (q: Record<string, unknown> = {}) => SpaProductQuery.parse(q);

/** Bỏ dấu thời gian: định dạng chuỗi thời điểm là khác biệt duy nhất được chấp nhận giữa hai backend. */
const stable = <T extends { created_at: string; updated_at: string }>(x: T) => ({ ...x, created_at: '-', updated_at: '-' });

describe.each(SPA_BACKENDS)('SpaCatalogStore — %s', (_name, make) => {
  let b: SpaTestBackend;
  beforeEach(async () => {
    b = await make();
  });
  afterEach(async () => {
    await b.close();
  });
  const store = () => b.stores.catalog;
  const auditRows = (entity: string, entityId: string, action: string) => b.rows('spa_audit_log', { entity, entity_id: entityId, action });

  it('dịch vụ: tạo cấp mã DV-, đọc lại, DTO đúng kiểu, audit create', async () => {
    const s = await store().createService(
      { name: ' Gội đầu dưỡng sinh ', category_id: 'svc_cat_detox', price: 300_000, duration_min: 45, code2: '', bookable: false },
      ACTOR,
      IP,
    );
    expect(stable(s)).toEqual({
      id: s.id, code: 'DV-00001', code2: null, name: 'Gội đầu dưỡng sinh', category_id: 'svc_cat_detox', category_name: 'Lenxy Detox',
      price: 300_000, sale_price: 0, duration_min: 45, needs_duration: false, sort: 0, description: null, bookable: false,
      status: 'active', legacy_id: null, created_at: '-', updated_at: '-',
    });
    expect(await store().getService(s.id)).toEqual(s);
    expect(await auditRows('spa_service', s.id, 'create')).toHaveLength(1);
    expect((await store().createService({ name: 'B', price: 1, duration_min: 10 }, ACTOR)).code).toBe('DV-00002');
    await expectCatalogError(store().createService({ name: 'X', price: 1, duration_min: 10, category_id: 'khong-co' }, ACTOR), 'invalid', 400);
    await expectCatalogError(store().getService('khong-co'), 'not_found', 404);
  });

  it('dịch vụ: sửa gỡ cờ thiếu thời lượng, không đổi gì thì không audit', async () => {
    await b.insert('spa_service', { id: 'sv_old', code: 'DV-09999', name: 'Cũ', price: 10, duration_min: 1, needs_duration: true });
    expect((await store().serviceSummary()).missing_duration).toBe(1);
    const same = await store().updateService('sv_old', {}, ACTOR);
    expect(same.needs_duration).toBe(true);
    const s = await store().updateService('sv_old', { duration_min: 60, bookable: false, category_id: null }, ACTOR, IP);
    expect(s).toMatchObject({ duration_min: 60, needs_duration: false, bookable: false, category_id: null });
    expect(await auditRows('spa_service', 'sv_old', 'update')).toHaveLength(1);
    expect(await store().serviceSummary()).toEqual({ total: 1, missing_duration: 0, missing_category: 1 });
    await expectCatalogError(store().updateService('khong-co', { name: 'x' }, ACTOR), 'not_found', 404);
  });

  it('dịch vụ: danh sách lọc, tìm không dấu, phân trang, thiếu thời lượng lên đầu', async () => {
    await store().createService({ name: 'Gội đầu', category_id: 'svc_cat_detox', price: 1, duration_min: 10 }, ACTOR);
    await store().createService({ name: 'Cấy tóc', price: 1, duration_min: 10 }, ACTOR);
    await b.insert('spa_service', { id: 'sv_need', code: 'DV-09999', name: 'Zeta', price: 1, duration_min: 1, needs_duration: true });
    const all = await store().listServices(svcQ());
    expect(all.total).toBe(3);
    expect(all.items.map((s) => s.name)).toEqual(['Zeta', 'Cấy tóc', 'Gội đầu']);
    expect(all.summary).toEqual({ total: 3, missing_duration: 1, missing_category: 2 });
    expect((await store().listServices(svcQ({ q: 'goi' }))).items.map((s) => s.name)).toEqual(['Gội đầu']);
    expect((await store().listServices(svcQ({ category_id: 'svc_cat_detox' }))).total).toBe(1);
    expect((await store().listServices(svcQ({ no_category: '1' }))).total).toBe(2);
    expect((await store().listServices(svcQ({ needs_duration: '1' }))).items.map((s) => s.id)).toEqual(['sv_need']);
    const p2 = await store().listServices(svcQ({ size: 2, page: 2 }));
    expect(p2.items.map((s) => s.name)).toEqual(['Gội đầu']);
    expect(p2.total).toBe(3);
  });

  it('định mức vật tư: ghi đè, trùng sản phẩm → 409, sản phẩm lạ → 400, audit replace', async () => {
    const s = await store().createService({ name: 'Gội', price: 1, duration_min: 10 }, ACTOR);
    const p1 = await store().createProduct({ name: 'Dầu gội', kind: 'tieu_hao', price: 0, base_unit: 'chai', sub_unit: 'ml', sub_ratio: 500 }, ACTOR);
    const p2 = await store().createProduct({ name: 'Bông', kind: 'tieu_hao', price: 0, base_unit: 'cai' }, ACTOR);
    expect(await store().listConsumables(s.id)).toEqual([]);
    const after = await store().putConsumables(s.id, [{ product_id: p1.id, qty: 12.5, unit: 'ml' }, { product_id: p2.id, qty: 2, unit: 'cai' }], ACTOR);
    expect(after.map((c) => [c.product_name, c.qty, c.unit])).toEqual([['Bông', 2, 'cai'], ['Dầu gội', 12.5, 'ml']]);
    await expectCatalogError(store().putConsumables(s.id, [{ product_id: p1.id, qty: 1, unit: 'ml' }, { product_id: p1.id, qty: 2, unit: 'ml' }], ACTOR), 'conflict', 409);
    await expectCatalogError(store().putConsumables(s.id, [{ product_id: 'khong-co', qty: 1, unit: 'ml' }], ACTOR), 'invalid', 400);
    // Lỗi giữa chừng không xoá định mức cũ.
    expect(await store().listConsumables(s.id)).toHaveLength(2);
    expect(await store().putConsumables(s.id, [], ACTOR)).toEqual([]);
    expect(await auditRows('spa_service_consumable', s.id, 'replace')).toHaveLength(2);
    await expectCatalogError(store().listConsumables('khong-co'), 'not_found', 404);
  });

  it('hoa hồng: ghi đè, bỏ dòng 0, chỉ giữ số đúng chế độ, trùng vai trò → 409, gói được kiểm', async () => {
    const s = await store().createService({ name: 'Gội', price: 1, duration_min: 10 }, ACTOR);
    const rules = await store().putCommission(
      'service',
      s.id,
      [
        { role: 'ktv', basis: 'tien_tour', amount: 50_000.4, rate: 9 },
        { role: 'tu_van', basis: 'phan_tram', rate: 2.5, amount: 1 },
        { role: 'marketing', basis: 'tien_tour', amount: 0 },
      ],
      ACTOR,
      IP,
    );
    expect(rules.map((r) => [r.role, r.basis, r.amount, r.rate]).sort()).toEqual([
      ['ktv', 'tien_tour', 50_000, 0],
      ['tu_van', 'phan_tram', 0, 2.5],
    ]);
    expect((await store().listCommission('service', s.id)).length).toBe(2);
    await expectCatalogError(
      store().putCommission('service', s.id, [{ role: 'ktv', basis: 'tien_tour', amount: 1 }, { role: 'ktv', basis: 'tien_tour', amount: 2 }], ACTOR),
      'conflict',
      409,
    );
    expect(await auditRows('spa_commission_rule', `service:${s.id}`, 'replace')).toHaveLength(1);
    await expectCatalogError(store().listCommission('product', 'khong-co'), 'not_found', 404);
    await expectCatalogError(store().listCommission('package', 'khong-co'), 'not_found', 404);
    await b.insert('spa_package', { id: 'pk_1', code: 'GOI-1', name: 'Gói', face_value: 1, sale_price: 1 });
    expect(await store().putCommission('package', 'pk_1', [{ role: 'ktv', basis: 'phan_tram', rate: 10 }], ACTOR)).toHaveLength(1);
  });

  it('sản phẩm: tạo cấp mã SP-, không lộ giá nhập, tồn kho, giá nhập riêng, audit không ghi số giá nhập', async () => {
    const p = await store().createProduct(
      { name: 'Serum', kind: 'ban', brand_id: 'brand_genosys', category_id: 'prd_cat_detox', cost_price: 120_000, price: 200_000, base_unit: 'chai', sku: 'SKU1' },
      ACTOR,
      IP,
    );
    expect(stable(p)).toEqual({
      id: p.id, code: 'SP-00001', sku: 'SKU1', barcode: null, name: 'Serum', kind: 'ban', brand_id: 'brand_genosys', brand_name: 'Genosys',
      category_id: 'prd_cat_detox', category_name: 'Vật tư tiêu hao Lenxy Detox', price: 200_000, sale_price: 0, base_unit: 'chai',
      sub_unit: null, sub_ratio: null, status: 'active', legacy_id: null, created_at: '-', updated_at: '-', stock_qty: 0,
    });
    expect('cost_price' in p).toBe(false);
    expect(await store().productCost(p.id)).toEqual({ product_id: p.id, cost_price: 120_000 });
    const log = (await auditRows('spa_product', p.id, 'create'))[0]!;
    const after = typeof log.after_json === 'string' ? JSON.parse(log.after_json) : log.after_json;
    expect(after.cost_price_set).toBe(true);
    expect(after.cost_price).toBeUndefined();

    await expectCatalogError(store().createProduct({ name: 'X', kind: 'ban', price: 1, base_unit: 'chai', brand_id: 'khong-co' }, ACTOR), 'invalid', 400);
    await expectCatalogError(store().createProduct({ name: 'X', kind: 'ban', price: 1, base_unit: 'chai', sub_unit: 'ml' }, ACTOR), 'invalid', 400);
    await expectCatalogError(store().getProduct('khong-co'), 'not_found', 404);
    await expectCatalogError(store().productCost('khong-co'), 'not_found', 404);
  });

  it('sản phẩm: sửa, danh sách, âm kho lên đầu, tổng hợp', async () => {
    const a = await store().createProduct({ name: 'Bông', kind: 'tieu_hao', price: 0, base_unit: 'cai' }, ACTOR);
    const c = await store().createProduct({ name: 'Ánh dương', kind: 'ban', price: 5, base_unit: 'hop', barcode: '893' }, ACTOR);
    await store().createProduct({ name: 'Thuốc', kind: 'thuoc', price: 5, base_unit: 'vien' }, ACTOR);
    await b.insert('spa_stock', { warehouse_id: 'wh_main', product_id: a.id, qty: -2 });
    await b.insert('spa_stock', { warehouse_id: 'wh_main', product_id: c.id, qty: 7.5 });

    const all = await store().listProducts(prdQ());
    expect(all.items.map((p) => [p.name, p.stock_qty])).toEqual([['Bông', -2], ['Thuốc', 0], ['Ánh dương', 7.5]]);
    expect(all.summary).toEqual({ total: 3, ban: 1, tieu_hao: 1, thuoc: 1, negative_stock: 1, out_of_stock: 1, stock_ready: true });
    expect((await store().listProducts(prdQ({ negative_only: '1' }))).items.map((p) => p.id)).toEqual([a.id]);
    expect((await store().listProducts(prdQ({ kind: 'ban' }))).items.map((p) => p.id)).toEqual([c.id]);
    expect((await store().listProducts(prdQ({ q: 'anh duong' }))).items.map((p) => p.id)).toEqual([c.id]);
    expect((await store().listProducts(prdQ({ q: '893' }))).items.map((p) => p.id)).toEqual([c.id]);
    expect((await store().listProducts(prdQ({ size: 1, page: 3 }))).items.map((p) => p.id)).toEqual([c.id]);

    const u = await store().updateProduct(c.id, { cost_price: 3.6, sub_unit: 'cai', sub_ratio: 10, brand_id: 'brand_rausch' }, ACTOR, IP);
    expect(u).toMatchObject({ sub_unit: 'cai', sub_ratio: 10, brand_name: 'Rausch', stock_qty: 7.5 });
    expect((await store().productCost(c.id)).cost_price).toBe(4);
    expect(await auditRows('spa_product', c.id, 'update')).toHaveLength(1);
    expect((await store().updateProduct(c.id, {}, ACTOR)).id).toBe(c.id);
    expect(await auditRows('spa_product', c.id, 'update')).toHaveLength(1);
    await expectCatalogError(store().updateProduct(c.id, { category_id: 'khong-co' }, ACTOR), 'invalid', 400);
  });

  it('danh mục & nhãn hiệu: tạo, trùng tên (không phân biệt hoa thường) → 409, sửa, xoá khi đang dùng → 409 kèm used_count', async () => {
    const before = await store().listTerms('brand');
    expect(before.map((t) => t.id)).toEqual(['brand_genosys', 'brand_gyerimdang', 'brand_rausch']);
    const t = await store().createTerm('brand', { name: ' Obagi ', sort: 4 }, ACTOR, IP);
    expect(t).toMatchObject({ name: 'Obagi', sort: 4, used_count: 0 });
    expect(t.id).toMatch(/^brand_[0-9a-f]{8}$/);
    await expectCatalogError(store().createTerm('brand', { name: 'obagi' }, ACTOR), 'conflict', 409);
    await expectCatalogError(store().updateTerm('brand', 'brand_rausch', { name: 'OBAGI' }, ACTOR), 'conflict', 409);
    expect(await store().updateTerm('brand', t.id, { name: 'Obagi Medical', sort: 0 }, ACTOR)).toMatchObject({ name: 'Obagi Medical', sort: 0 });
    expect((await store().listTerms('brand'))[0]!.name).toBe('Obagi Medical');

    await store().createProduct({ name: 'P', kind: 'ban', price: 1, base_unit: 'chai', brand_id: t.id }, ACTOR);
    expect((await store().listTerms('brand')).find((x) => x.id === t.id)!.used_count).toBe(1);
    const err = await expectCatalogError(store().deleteTerm('brand', t.id, ACTOR), 'conflict', 409);
    expect(err.extra?.used_count).toBe(1);
    expect(await store().deleteTerm('brand', 'brand_rausch', ACTOR, IP)).toEqual({ ok: true });
    await expectCatalogError(store().deleteTerm('brand', 'brand_rausch', ACTOR), 'not_found', 404);
    expect(await auditRows('spa_brand', 'brand_rausch', 'delete')).toHaveLength(1);

    const sc = await store().createTerm('service', { name: 'Lenxy Scalp' }, ACTOR);
    expect(sc.id).toMatch(/^svc_cat_/);
    await store().createService({ name: 'S', price: 1, duration_min: 5, category_id: sc.id }, ACTOR);
    expect((await store().listTerms('service')).find((x) => x.id === sc.id)!.used_count).toBe(1);
    expect((await store().createTerm('product', { name: 'Khác' }, ACTOR)).id).toMatch(/^prd_cat_/);
  });

  describe('HTTP', () => {
    const app = (perms: string[] | null): Hono => b.app((a) => a.route('/', spaCatalogRoutes(b.ctx, b.stores)), perms);
    const send = (a: Hono, method: string, path: string, body: unknown) =>
      a.request(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

    it('dịch vụ + sản phẩm + danh mục qua route; lỗi đúng khuôn', async () => {
      const a = app(['service.list', 'service.create', 'service.edit', 'product.list', 'product.create', 'category.view', 'category.create', 'category.delete']);
      const res = await send(a, 'POST', '/services', { name: 'Gội', price: 100, duration_min: 30 });
      expect(res.status).toBe(201);
      const s = (await res.json()) as SpaService;
      expect((await a.request(`/services/${s.id}`)).status).toBe(200);
      expect((await send(a, 'PATCH', `/services/${s.id}`, { price: 200 })).status).toBe(200);
      expect((await a.request('/services?q=goi')).status).toBe(200);
      const bad = await send(a, 'POST', '/services', { name: 'X', price: 1, duration_min: 0 });
      expect(bad.status).toBe(422);
      expect(((await bad.json()) as { error: { field?: string } }).error.field).toBe('duration_min');

      const pr = await send(a, 'POST', '/products', { name: 'P', kind: 'ban', price: 1, base_unit: 'chai', sku: 'A1' });
      expect(pr.status).toBe(201);
      expect(((await pr.json()) as SpaProduct).code).toBe('SP-00001');
      // SKU trùng: unique index ở cả hai backend → 409 conflict.
      const dup = await send(a, 'POST', '/products', { name: 'P2', kind: 'ban', price: 1, base_unit: 'chai', sku: 'A1' });
      expect(dup.status).toBe(409);
      expect((await a.request('/products/x/cost')).status).toBe(403);

      expect((await send(a, 'POST', '/brands', { name: 'Genosys' })).status).toBe(409);
      const del = await a.request('/categories/service/svc_cat_detox', { method: 'DELETE' });
      expect(del.status).toBe(200);
    });

    it('chưa đăng nhập → 401; thiếu quyền → 403', async () => {
      expect((await app(null).request('/services')).status).toBe(401);
      expect((await send(app(['service.list']), 'POST', '/services', { name: 'X', price: 1, duration_min: 5 })).status).toBe(403);
    });
  });
});

describe.skipIf(!SPA_TEST_PG_URL)('SpaCatalogStore — Postgres thật, nhiều kết nối', () => {
  it('tạo đồng thời: mã DV-/SP- không trùng, liền mạch', async () => {
    const { db, dispose } = await createRealPgSpaDb(6);
    try {
      const store = pgCatalogStore(db);
      const svcs = await Promise.all(Array.from({ length: 10 }, (_, i) => store.createService({ name: `S${i}`, price: 1, duration_min: 5 }, ACTOR)));
      expect(svcs.map((s) => s.code).sort()).toEqual(Array.from({ length: 10 }, (_, i) => `DV-${String(i + 1).padStart(5, '0')}`));
      const prds = await Promise.all(Array.from({ length: 10 }, (_, i) => store.createProduct({ name: `P${i}`, kind: 'ban', price: 1, base_unit: 'chai' }, ACTOR)));
      expect(new Set(prds.map((p) => p.code)).size).toBe(10);
    } finally {
      await dispose();
    }
  });

  it('ghi đè định mức / hoa hồng đồng thời: chạy nối tiếp, kết quả là đúng MỘT danh sách, không lỗi khoá chính', async () => {
    const { db, dispose } = await createRealPgSpaDb(6);
    try {
      const store = pgCatalogStore(db);
      const s = await store.createService({ name: 'S', price: 1, duration_min: 5 }, ACTOR);
      const ps = await Promise.all(Array.from({ length: 3 }, (_, i) => store.createProduct({ name: `P${i}`, kind: 'tieu_hao', price: 0, base_unit: 'ml' }, ACTOR)));
      const lists = ps.map((p, i) => ps.slice(0, i + 1).map((q) => ({ product_id: q.id, qty: i + 1, unit: 'ml' as const })));
      const r = await Promise.allSettled(lists.map((items) => store.putConsumables(s.id, items, ACTOR)));
      expect(r.every((x) => x.status === 'fulfilled')).toBe(true);
      const final = await store.listConsumables(s.id);
      // Định mức cuối cùng là trọn vẹn một trong các danh sách đã gửi (mọi dòng cùng qty).
      expect(new Set(final.map((c) => c.qty)).size).toBe(1);
      expect(final).toHaveLength(final[0]!.qty);

      const roles = ['ktv', 'tu_van', 'marketing', 'ke_toan'] as const;
      const rc = await Promise.allSettled(
        roles.map((role, i) => store.putCommission('service', s.id, [{ role, basis: 'phan_tram', rate: i + 1 }], ACTOR)),
      );
      expect(rc.every((x) => x.status === 'fulfilled')).toBe(true);
      expect(await store.listCommission('service', s.id)).toHaveLength(1);
    } finally {
      await dispose();
    }
  });
});
