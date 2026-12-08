// Lenxy SMP — bản Postgres của lát cắt Catalog (dịch vụ, sản phẩm, danh mục, nhãn hiệu, định mức vật tư, hoa hồng).
// CÙNG hợp đồng với repo.ts (SQLite): mỗi hàm cùng tên, cùng tham số (x: SpaExec thay cho db), trả Promise cùng kiểu.
// Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 4–7.
//
// Khác bản SQLite (cố ý):
//   - Không kiểm sqlite_master: spa_stock, spa_package đã có từ migration 0002 → stock_ready luôn true, gói luôn được kiểm.
//   - Sắp theo tên dùng COLLATE "C" để khớp thứ tự nhị phân của SQLite.
//   - Lệnh ghi đè (định mức, hoa hồng) và sửa khoá hàng đối tượng FOR UPDATE trước khi đọc để kiểm.
//   - Audit nằm trong cùng transaction (bindPg → inSpaTx).
import { randomUUID } from 'node:crypto';
import { sql, type RawBuilder } from 'kysely';
import type {
  SpaCatalogTermInput,
  SpaCatalogTermPatch,
  SpaCommissionRule,
  SpaCommissionRuleInput,
  SpaCommissionTarget,
  SpaProduct,
  SpaProductCost,
  SpaProductInput,
  SpaProductListResult,
  SpaProductPatch,
  SpaProductQuery,
  SpaProductSummary,
  SpaService,
  SpaServiceCategory,
  SpaServiceConsumable,
  SpaServiceConsumableInput,
  SpaServiceInput,
  SpaServiceListResult,
  SpaServicePatch,
  SpaServiceQuery,
  SpaServiceSummary,
} from '@aios/shared';
import type { PgImpl } from '../db/bind.js';
import { nextCodePg, type SpaExec } from '../db/pg.js';
import { auditPg } from '../db/shared-pg.js';
import { productCode, serviceCode } from '../ids.js';
import { norm, SpaCatalogError, strOrNull, toProduct, toService, type SpaTermKind } from './repo.js';
import type { CatalogOps } from './store.js';

type Row = Record<string, unknown>;

const notFound = (what: string) => new SpaCatalogError('not_found', `Không tìm thấy ${what}.`, 404);

/** Sắp chữ theo byte như SQLite. */
const byText = (col: string): RawBuilder<unknown> => sql`${sql.ref(col)} COLLATE "C"`;

// ---------- dịch vụ ----------

const SERVICE_SELECT = sql`SELECT s.id, s.code, s.code2, s.name, s.category_id, c.name AS category_name,
  s.price, s.sale_price, s.duration_min, s.needs_duration, s.sort, s.description,
  s.bookable, s.status, s.legacy_id, s.created_at, s.updated_at
  FROM spa_service s LEFT JOIN spa_service_category c ON c.id = s.category_id`;

export async function serviceSummary(x: SpaExec): Promise<SpaServiceSummary> {
  const r = (
    await sql<Row>`
      SELECT COUNT(*) AS total,
             COUNT(*) FILTER (WHERE needs_duration) AS missing_duration,
             COUNT(*) FILTER (WHERE category_id IS NULL) AS missing_category
      FROM spa_service WHERE status = 'active'`.execute(x)
  ).rows[0] ?? {};
  return {
    total: Number(r.total ?? 0),
    missing_duration: Number(r.missing_duration ?? 0),
    missing_category: Number(r.missing_category ?? 0),
  };
}

export async function listServices(x: SpaExec, q: SpaServiceQuery): Promise<SpaServiceListResult> {
  const where: RawBuilder<unknown>[] = [];
  if (q.category_id) where.push(sql`s.category_id = ${q.category_id}`);
  if (q.status) where.push(sql`s.status = ${q.status}`);
  if (q.bookable !== undefined) where.push(sql`s.bookable = ${!!q.bookable}`);
  if (q.needs_duration) where.push(sql`s.needs_duration`);
  if (q.no_category) where.push(sql`s.category_id IS NULL`);
  const cond = where.length ? sql`WHERE ${sql.join(where, sql` AND `)}` : sql``;
  const order = sql`ORDER BY s.needs_duration DESC, s.sort, s.name COLLATE "C"`;
  const offset = (q.page - 1) * q.size;

  // Tìm không dấu ở tầng ứng dụng như bản SQLite (bảng dịch vụ chỉ vài chục dòng).
  if (q.q) {
    const key = norm(q.q);
    const all = (await sql<Row>`${SERVICE_SELECT} ${cond} ${order}`.execute(x)).rows
      .map(toService)
      .filter((s) => norm(`${s.name} ${s.code} ${s.code2 ?? ''}`).includes(key));
    return { items: all.slice(offset, offset + q.size), total: all.length, page: q.page, size: q.size, summary: await serviceSummary(x) };
  }
  const total = Number((await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_service s ${cond}`.execute(x)).rows[0]?.n ?? 0);
  const items = (await sql<Row>`${SERVICE_SELECT} ${cond} ${order} LIMIT ${q.size} OFFSET ${offset}`.execute(x)).rows.map(toService);
  return { items, total, page: q.page, size: q.size, summary: await serviceSummary(x) };
}

export async function getService(x: SpaExec, id: string): Promise<SpaService> {
  const r = (await sql<Row>`${SERVICE_SELECT} WHERE s.id = ${id}`.execute(x)).rows[0];
  if (!r) throw notFound('dịch vụ');
  return toService(r);
}

async function lockRow(x: SpaExec, table: 'spa_service' | 'spa_product' | 'spa_package', id: string): Promise<boolean> {
  const r = await x.selectFrom(table).select('id').where('id', '=', id).forUpdate().executeTakeFirst();
  return !!r;
}

async function checkServiceCategory(x: SpaExec, id: string | null | undefined): Promise<void> {
  if (!id) return;
  const r = await x.selectFrom('spa_service_category').select('id').where('id', '=', id).executeTakeFirst();
  if (!r) throw new SpaCatalogError('invalid', 'Danh mục dịch vụ không tồn tại.');
}

export async function createService(x: SpaExec, input: SpaServiceInput, actorId: string, ip?: string): Promise<SpaService> {
  await checkServiceCategory(x, input.category_id);
  const id = randomUUID();
  const code = await nextCodePg(x, 'service', serviceCode);
  await x
    .insertInto('spa_service')
    .values({
      id,
      code,
      code2: strOrNull(input.code2),
      name: input.name.trim(),
      category_id: input.category_id ?? null,
      price: input.price,
      sale_price: input.sale_price ?? 0,
      duration_min: input.duration_min,
      needs_duration: false,
      sort: input.sort ?? 0,
      description: strOrNull(input.description),
      bookable: input.bookable !== false,
      status: input.status ?? 'active',
    })
    .execute();
  const after = await getService(x, id);
  await auditPg(x, { entity: 'spa_service', entityId: id, action: 'create', after, actorId, ip });
  return after;
}

const SERVICE_PATCH_COLS: Record<string, (v: unknown) => unknown> = {
  name: (v) => String(v).trim(),
  category_id: (v) => (v == null ? null : String(v)),
  price: (v) => Number(v),
  sale_price: (v) => Number(v),
  duration_min: (v) => Number(v),
  sort: (v) => Number(v),
  description: (v) => strOrNull(v),
  bookable: (v) => !!v,
  status: (v) => String(v),
  code2: (v) => strOrNull(v),
};

export async function updateService(x: SpaExec, id: string, patch: SpaServicePatch, actorId: string, ip?: string): Promise<SpaService> {
  await lockRow(x, 'spa_service', id);
  const before = await getService(x, id);
  if ('category_id' in patch) await checkServiceCategory(x, patch.category_id);
  const set: Row = {};
  for (const [k, cast] of Object.entries(SERVICE_PATCH_COLS)) {
    const v = (patch as Record<string, unknown>)[k];
    if (v !== undefined) set[k] = cast(v);
  }
  // Điền thời lượng thật thì gỡ luôn cờ cảnh báo của dữ liệu nạp từ hệ thống cũ.
  if (patch.duration_min !== undefined) set.needs_duration = false;
  if (!Object.keys(set).length) return before;
  await x
    .updateTable('spa_service')
    .set({ ...set, updated_at: sql`now()` } as never)
    .where('id', '=', id)
    .execute();
  const after = await getService(x, id);
  await auditPg(x, { entity: 'spa_service', entityId: id, action: 'update', before, after, actorId, ip });
  return after;
}

// ---------- định mức vật tư ----------

export async function listConsumables(x: SpaExec, serviceId: string): Promise<SpaServiceConsumable[]> {
  await getService(x, serviceId);
  const rows = await x
    .selectFrom('spa_service_consumable as sc')
    .leftJoin('spa_product as p', 'p.id', 'sc.product_id')
    .select(['sc.service_id', 'sc.product_id', 'sc.qty', 'sc.unit', 'p.name as product_name', 'p.code as product_code'])
    .where('sc.service_id', '=', serviceId)
    .orderBy(byText('p.name'))
    .execute();
  return rows.map((r) => ({
    service_id: String(r.service_id),
    product_id: String(r.product_id),
    product_name: strOrNull(r.product_name),
    product_code: strOrNull(r.product_code),
    qty: Number(r.qty),
    unit: String(r.unit),
  }));
}

/** Ghi đè toàn bộ định mức của một dịch vụ. Khoá hàng dịch vụ để hai lệnh ghi đè chạy nối tiếp nhau. */
export async function putConsumables(
  x: SpaExec,
  serviceId: string,
  items: SpaServiceConsumableInput[],
  actorId: string,
  ip?: string,
): Promise<SpaServiceConsumable[]> {
  await lockRow(x, 'spa_service', serviceId);
  const before = await listConsumables(x, serviceId);
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.product_id)) throw new SpaCatalogError('conflict', 'Một sản phẩm chỉ được khai một dòng định mức.', 409);
    seen.add(it.product_id);
    const p = await x.selectFrom('spa_product').select('id').where('id', '=', it.product_id).executeTakeFirst();
    if (!p) throw new SpaCatalogError('invalid', `Sản phẩm ${it.product_id} không tồn tại.`);
  }
  await x.deleteFrom('spa_service_consumable').where('service_id', '=', serviceId).execute();
  for (const it of items) {
    await x.insertInto('spa_service_consumable').values({ service_id: serviceId, product_id: it.product_id, qty: it.qty, unit: it.unit }).execute();
  }
  const after = await listConsumables(x, serviceId);
  await auditPg(x, { entity: 'spa_service_consumable', entityId: serviceId, action: 'replace', before, after, actorId, ip });
  return after;
}

// ---------- hoa hồng ----------

const TARGET_TABLE = { service: 'spa_service', product: 'spa_product', package: 'spa_package' } as const;

async function targetExists(x: SpaExec, target: SpaCommissionTarget, targetId: string, lock = false): Promise<boolean> {
  const t = TARGET_TABLE[target];
  if (lock) return lockRow(x, t, targetId);
  return !!(await x.selectFrom(t).select('id').where('id', '=', targetId).executeTakeFirst());
}

async function readCommission(x: SpaExec, target: SpaCommissionTarget, targetId: string): Promise<SpaCommissionRule[]> {
  const rows = await x
    .selectFrom('spa_commission_rule')
    .select(['id', 'target', 'target_id', 'role', 'basis', 'amount', 'rate'])
    .where('target', '=', target)
    .where('target_id', '=', targetId)
    .execute();
  return rows.map((r) => ({
    id: String(r.id),
    target: r.target as SpaCommissionTarget,
    target_id: String(r.target_id),
    role: r.role as SpaCommissionRule['role'],
    basis: r.basis as SpaCommissionRule['basis'],
    amount: Number(r.amount),
    rate: Number(r.rate),
  }));
}

export async function listCommission(x: SpaExec, target: SpaCommissionTarget, targetId: string): Promise<SpaCommissionRule[]> {
  if (!(await targetExists(x, target, targetId))) throw notFound('đối tượng tính hoa hồng');
  return readCommission(x, target, targetId);
}

/** Ghi đè cấu hình hoa hồng của đối tượng. Vai trò không gửi lên coi như không có hoa hồng. */
export async function putCommission(
  x: SpaExec,
  target: SpaCommissionTarget,
  targetId: string,
  rules: SpaCommissionRuleInput[],
  actorId: string,
  ip?: string,
): Promise<SpaCommissionRule[]> {
  if (!(await targetExists(x, target, targetId, true))) throw notFound('đối tượng tính hoa hồng');
  const before = await readCommission(x, target, targetId);
  const seen = new Set<string>();
  for (const r of rules) {
    if (seen.has(r.role)) throw new SpaCatalogError('conflict', 'Mỗi vai trò chỉ được một dòng hoa hồng.', 409);
    seen.add(r.role);
  }
  await x.deleteFrom('spa_commission_rule').where('target', '=', target).where('target_id', '=', targetId).execute();
  for (const r of rules) {
    // Chế độ nào thì chỉ giữ con số của chế độ đó, tránh số rác ở cột còn lại.
    const amount = r.basis === 'tien_tour' ? Math.round(r.amount ?? 0) : 0;
    const rate = r.basis === 'phan_tram' ? (r.rate ?? 0) : 0;
    if (amount === 0 && rate === 0) continue;
    await x
      .insertInto('spa_commission_rule')
      .values({ id: randomUUID(), target, target_id: targetId, role: r.role, basis: r.basis, amount, rate })
      .execute();
  }
  const after = await readCommission(x, target, targetId);
  await auditPg(x, { entity: 'spa_commission_rule', entityId: `${target}:${targetId}`, action: 'replace', before, after, actorId, ip });
  return after;
}

// ---------- sản phẩm ----------

/** Tồn = tổng mọi kho. Không bao giờ đọc cost_price ở đây: giá nhập chỉ đi qua productCost(). */
const STOCK_EXPR = sql`COALESCE((SELECT SUM(st.qty) FROM spa_stock st WHERE st.product_id = p.id), 0)`;
const PRODUCT_SELECT = sql`SELECT p.id, p.code, p.sku, p.barcode, p.name, p.kind, p.brand_id, b.name AS brand_name,
  p.category_id, c.name AS category_name, p.price, p.sale_price, p.base_unit, p.sub_unit, p.sub_ratio,
  p.status, p.legacy_id, p.created_at, p.updated_at, ${STOCK_EXPR} AS stock_qty
  FROM spa_product p
  LEFT JOIN spa_brand b ON b.id = p.brand_id
  LEFT JOIN spa_product_category c ON c.id = p.category_id`;

export async function productSummary(x: SpaExec): Promise<SpaProductSummary> {
  const r = (
    await sql<Row>`
      SELECT COUNT(*) AS total,
             COUNT(*) FILTER (WHERE kind = 'ban') AS ban,
             COUNT(*) FILTER (WHERE kind = 'tieu_hao') AS tieu_hao,
             COUNT(*) FILTER (WHERE kind = 'thuoc') AS thuoc
      FROM spa_product WHERE status = 'active'`.execute(x)
  ).rows[0] ?? {};
  const s = (
    await sql<Row>`
      SELECT COUNT(*) FILTER (WHERE q < 0) AS neg, COUNT(*) FILTER (WHERE q = 0) AS zero FROM (
        SELECT ${STOCK_EXPR} AS q FROM spa_product p WHERE p.status = 'active') t`.execute(x)
  ).rows[0] ?? {};
  return {
    total: Number(r.total ?? 0),
    ban: Number(r.ban ?? 0),
    tieu_hao: Number(r.tieu_hao ?? 0),
    thuoc: Number(r.thuoc ?? 0),
    negative_stock: Number(s.neg ?? 0),
    out_of_stock: Number(s.zero ?? 0),
    stock_ready: true,
  };
}

export async function listProducts(x: SpaExec, q: SpaProductQuery): Promise<SpaProductListResult> {
  const where: RawBuilder<unknown>[] = [];
  if (q.kind) where.push(sql`p.kind = ${q.kind}`);
  if (q.brand_id) where.push(sql`p.brand_id = ${q.brand_id}`);
  if (q.category_id) where.push(sql`p.category_id = ${q.category_id}`);
  if (q.status) where.push(sql`p.status = ${q.status}`);
  if (q.negative_only) where.push(sql`${STOCK_EXPR} < 0`);
  const cond = where.length ? sql`WHERE ${sql.join(where, sql` AND `)}` : sql``;
  const order = sql`ORDER BY (${STOCK_EXPR} < 0) DESC, p.name COLLATE "C"`;
  const offset = (q.page - 1) * q.size;

  if (q.q) {
    const key = norm(q.q);
    const all = (await sql<Row>`${PRODUCT_SELECT} ${cond} ${order}`.execute(x)).rows
      .map((r) => toProduct(r, true))
      .filter((p) => norm(`${p.name} ${p.code} ${p.sku ?? ''} ${p.barcode ?? ''}`).includes(key));
    return { items: all.slice(offset, offset + q.size), total: all.length, page: q.page, size: q.size, summary: await productSummary(x) };
  }
  const total = Number((await sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_product p ${cond}`.execute(x)).rows[0]?.n ?? 0);
  const items = (await sql<Row>`${PRODUCT_SELECT} ${cond} ${order} LIMIT ${q.size} OFFSET ${offset}`.execute(x)).rows.map((r) =>
    toProduct(r, true),
  );
  return { items, total, page: q.page, size: q.size, summary: await productSummary(x) };
}

export async function getProduct(x: SpaExec, id: string): Promise<SpaProduct> {
  const r = (await sql<Row>`${PRODUCT_SELECT} WHERE p.id = ${id}`.execute(x)).rows[0];
  if (!r) throw notFound('sản phẩm');
  return toProduct(r, true);
}

/** Giá nhập: chỉ gọi sau khi routes đã kiểm quyền product.cost.view. */
export async function productCost(x: SpaExec, id: string): Promise<SpaProductCost> {
  const r = await x.selectFrom('spa_product').select(['id', 'cost_price']).where('id', '=', id).executeTakeFirst();
  if (!r) throw notFound('sản phẩm');
  return { product_id: String(r.id), cost_price: r.cost_price == null ? null : Number(r.cost_price) };
}

async function checkProductRefs(x: SpaExec, brandId?: string | null, categoryId?: string | null): Promise<void> {
  if (brandId && !(await x.selectFrom('spa_brand').select('id').where('id', '=', brandId).executeTakeFirst())) {
    throw new SpaCatalogError('invalid', 'Nhãn hiệu không tồn tại.');
  }
  if (categoryId && !(await x.selectFrom('spa_product_category').select('id').where('id', '=', categoryId).executeTakeFirst())) {
    throw new SpaCatalogError('invalid', 'Danh mục sản phẩm không tồn tại.');
  }
}

export async function createProduct(x: SpaExec, input: SpaProductInput, actorId: string, ip?: string): Promise<SpaProduct> {
  await checkProductRefs(x, input.brand_id, input.category_id);
  if (input.sub_unit && !input.sub_ratio) throw new SpaCatalogError('invalid', 'Có đơn vị quy đổi thì phải có tỉ lệ quy đổi.');
  const id = randomUUID();
  const code = await nextCodePg(x, 'product', productCode);
  await x
    .insertInto('spa_product')
    .values({
      id,
      code,
      sku: strOrNull(input.sku),
      barcode: strOrNull(input.barcode),
      name: input.name.trim(),
      kind: input.kind,
      brand_id: input.brand_id ?? null,
      category_id: input.category_id ?? null,
      cost_price: input.cost_price ?? null,
      price: input.price,
      sale_price: input.sale_price ?? 0,
      base_unit: input.base_unit,
      sub_unit: input.sub_unit ?? null,
      sub_ratio: input.sub_ratio ?? null,
      status: input.status ?? 'active',
    })
    .execute();
  const after = await getProduct(x, id);
  // Giá nhập không vào nhật ký dưới dạng con số: chỉ ghi là có đặt hay không.
  await auditPg(x, { entity: 'spa_product', entityId: id, action: 'create', after: { ...after, cost_price_set: input.cost_price != null }, actorId, ip });
  return after;
}

const PRODUCT_PATCH_COLS: Record<string, (v: unknown) => unknown> = {
  name: (v) => String(v).trim(),
  kind: (v) => String(v),
  sku: (v) => strOrNull(v),
  barcode: (v) => strOrNull(v),
  brand_id: (v) => (v == null ? null : String(v)),
  category_id: (v) => (v == null ? null : String(v)),
  cost_price: (v) => (v == null ? null : Math.round(Number(v))),
  price: (v) => Number(v),
  sale_price: (v) => Number(v),
  base_unit: (v) => String(v),
  sub_unit: (v) => (v == null ? null : String(v)),
  sub_ratio: (v) => (v == null ? null : Number(v)),
  status: (v) => String(v),
};

export async function updateProduct(x: SpaExec, id: string, patch: SpaProductPatch, actorId: string, ip?: string): Promise<SpaProduct> {
  await lockRow(x, 'spa_product', id);
  const before = await getProduct(x, id);
  await checkProductRefs(x, patch.brand_id, patch.category_id);
  const set: Row = {};
  for (const [k, cast] of Object.entries(PRODUCT_PATCH_COLS)) {
    const v = (patch as Record<string, unknown>)[k];
    if (v !== undefined) set[k] = cast(v);
  }
  if (!Object.keys(set).length) return before;
  await x
    .updateTable('spa_product')
    .set({ ...set, updated_at: sql`now()` } as never)
    .where('id', '=', id)
    .execute();
  const after = await getProduct(x, id);
  await auditPg(x, {
    entity: 'spa_product',
    entityId: id,
    action: 'update',
    before,
    after: { ...after, cost_price_changed: patch.cost_price !== undefined },
    actorId,
    ip,
  });
  return after;
}

// ---------- danh mục & nhãn hiệu ----------

interface TermTablePg {
  table: 'spa_service_category' | 'spa_product_category' | 'spa_brand';
  usedTable: 'spa_service' | 'spa_product';
  usedCol: 'category_id' | 'brand_id';
  label: string;
  idPrefix: string;
}

/** Cùng nội dung TERMS của repo.ts, viết lại dạng bảng/cột để dựng truy vấn Postgres. */
const TERMS: Record<SpaTermKind, TermTablePg> = {
  service: { table: 'spa_service_category', usedTable: 'spa_service', usedCol: 'category_id', label: 'danh mục dịch vụ', idPrefix: 'svc_cat' },
  product: { table: 'spa_product_category', usedTable: 'spa_product', usedCol: 'category_id', label: 'danh mục sản phẩm', idPrefix: 'prd_cat' },
  brand: { table: 'spa_brand', usedTable: 'spa_product', usedCol: 'brand_id', label: 'nhãn hiệu', idPrefix: 'brand' },
};

async function usedCount(x: SpaExec, kind: SpaTermKind, id: string): Promise<number> {
  const t = TERMS[kind];
  const r = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM ${sql.table(t.usedTable)} WHERE ${sql.ref(t.usedCol)} = ${id}`.execute(x);
  return Number(r.rows[0]?.n ?? 0);
}

export async function listTerms(x: SpaExec, kind: SpaTermKind): Promise<SpaServiceCategory[]> {
  const t = TERMS[kind];
  const r = await sql<Row>`
    SELECT d.id, d.name, d.sort,
           (SELECT COUNT(*) FROM ${sql.table(t.usedTable)} u WHERE ${sql.ref(`u.${t.usedCol}`)} = d.id) AS used_count
    FROM ${sql.table(t.table)} d ORDER BY d.sort, d.name COLLATE "C"`.execute(x);
  return r.rows.map((row) => ({ id: String(row.id), name: String(row.name), sort: Number(row.sort), used_count: Number(row.used_count) }));
}

async function getTerm(x: SpaExec, kind: SpaTermKind, id: string, lock = false): Promise<SpaServiceCategory> {
  const t = TERMS[kind];
  const r = (await sql<Row>`SELECT id, name, sort FROM ${sql.table(t.table)} WHERE id = ${id} ${lock ? sql`FOR UPDATE` : sql``}`.execute(x))
    .rows[0];
  if (!r) throw notFound(t.label);
  return { id: String(r.id), name: String(r.name), sort: Number(r.sort), used_count: await usedCount(x, kind, id) };
}

async function nameTaken(x: SpaExec, kind: SpaTermKind, name: string, exceptId?: string): Promise<boolean> {
  const t = TERMS[kind];
  const r = await sql`SELECT 1 FROM ${sql.table(t.table)} WHERE lower(name) = lower(${name}) ${exceptId ? sql`AND id <> ${exceptId}` : sql``}`.execute(x);
  return r.rows.length > 0;
}

export async function createTerm(
  x: SpaExec,
  kind: SpaTermKind,
  input: SpaCatalogTermInput,
  actorId: string,
  ip?: string,
): Promise<SpaServiceCategory> {
  const t = TERMS[kind];
  if (await nameTaken(x, kind, input.name.trim())) throw new SpaCatalogError('conflict', `Tên ${t.label} đã tồn tại.`, 409);
  const id = `${t.idPrefix}_${randomUUID().slice(0, 8)}`;
  await sql`INSERT INTO ${sql.table(t.table)} (id, name, sort) VALUES (${id}, ${input.name.trim()}, ${input.sort ?? 0})`.execute(x);
  const after = await getTerm(x, kind, id);
  await auditPg(x, { entity: t.table, entityId: id, action: 'create', after, actorId, ip });
  return after;
}

export async function updateTerm(
  x: SpaExec,
  kind: SpaTermKind,
  id: string,
  patch: SpaCatalogTermPatch,
  actorId: string,
  ip?: string,
): Promise<SpaServiceCategory> {
  const t = TERMS[kind];
  const before = await getTerm(x, kind, id, true);
  const sets: RawBuilder<unknown>[] = [];
  if (patch.name !== undefined) {
    if (await nameTaken(x, kind, patch.name.trim(), id)) throw new SpaCatalogError('conflict', `Tên ${t.label} đã tồn tại.`, 409);
    sets.push(sql`name = ${patch.name.trim()}`);
  }
  if (patch.sort !== undefined) sets.push(sql`sort = ${patch.sort}`);
  if (!sets.length) return before;
  await sql`UPDATE ${sql.table(t.table)} SET ${sql.join(sets)} WHERE id = ${id}`.execute(x);
  const after = await getTerm(x, kind, id);
  await auditPg(x, { entity: t.table, entityId: id, action: 'update', before, after, actorId, ip });
  return after;
}

/** Xoá danh mục đang có mục dùng thì 409 kèm used_count. FK ở Postgres là chốt cuối nếu có mục gắn vào giữa chừng. */
export async function deleteTerm(x: SpaExec, kind: SpaTermKind, id: string, actorId: string, ip?: string): Promise<{ ok: true }> {
  const t = TERMS[kind];
  const before = await getTerm(x, kind, id, true);
  const n = await usedCount(x, kind, id);
  if (n > 0) throw new SpaCatalogError('conflict', `Còn ${n} mục đang dùng ${t.label} này.`, 409, { used_count: n });
  await sql`DELETE FROM ${sql.table(t.table)} WHERE id = ${id}`.execute(x);
  await auditPg(x, { entity: t.table, entityId: id, action: 'delete', before, actorId, ip });
  return { ok: true as const };
}

export const catalogPgImpl: PgImpl<CatalogOps> = {
  serviceSummary,
  listServices,
  getService,
  createService,
  updateService,
  listConsumables,
  putConsumables,
  listCommission,
  putCommission,
  productSummary,
  listProducts,
  getProduct,
  productCost,
  createProduct,
  updateProduct,
  listTerms,
  createTerm,
  updateTerm,
  deleteTerm,
};
