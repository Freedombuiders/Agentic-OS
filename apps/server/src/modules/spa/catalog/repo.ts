// Lenxy SMP — truy vấn dịch vụ, sản phẩm, danh mục, nhãn hiệu, định mức vật tư, hoa hồng.
// Chỉ prepared statement của better-sqlite3, không ORM. Mọi hàm ghi chạy trong transaction và gọi audit().
import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  SpaBrand,
  SpaCatalogTermInput,
  SpaCatalogTermPatch,
  SpaCommissionRule,
  SpaCommissionRuleInput,
  SpaCommissionTarget,
  SpaProduct,
  SpaProductCategory,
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
import { audit } from '../audit.js';
import { nextCode, productCode, serviceCode } from '../ids.js';

type Db = Database.Database;
type Row = Record<string, unknown>;

/** Lỗi có mã HTTP để routes.ts trả đúng 400/404/409 theo hợp đồng API. */
export class SpaCatalogError extends Error {
  constructor(
    public code: 'invalid' | 'not_found' | 'conflict',
    message: string,
    public status: 400 | 404 | 409 = 400,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const notFound = (what: string) => new SpaCatalogError('not_found', `Không tìm thấy ${what}.`, 404);

const nowIso = (): string => new Date().toISOString();
const bool = (v: unknown): boolean => v === 1 || v === true;
export const strOrNull = (v: unknown): string | null => {
  const s = v == null ? '' : String(v).trim();
  return s === '' ? null : s;
};

/** Bỏ dấu tiếng Việt để tìm "detox" ra "Detox" và "gội" ra "goi". */
export function norm(s: string): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/** Phân hệ kho do lát cắt khác tạo bảng. Trước khi nó chạy thì cột tồn trả null. */
function hasStockTable(db: Db): boolean {
  const r = db.prepare(`SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'spa_stock'`).get() as
    | { ok: number }
    | undefined;
  return !!r;
}

// ---------- dịch vụ ----------

const SERVICE_COLS = `s.id, s.code, s.code2, s.name, s.category_id, c.name AS category_name,
  s.price, s.sale_price, s.duration_min, s.needs_duration, s.sort, s.description,
  s.bookable, s.status, s.legacy_id, s.created_at, s.updated_at`;

export function toService(r: Row): SpaService {
  return {
    id: String(r.id),
    code: String(r.code),
    code2: strOrNull(r.code2),
    name: String(r.name),
    category_id: strOrNull(r.category_id),
    category_name: strOrNull(r.category_name),
    price: Number(r.price),
    sale_price: Number(r.sale_price),
    duration_min: Number(r.duration_min),
    needs_duration: bool(r.needs_duration),
    sort: Number(r.sort),
    description: strOrNull(r.description),
    bookable: bool(r.bookable),
    status: r.status === 'blocked' ? 'blocked' : 'active',
    legacy_id: strOrNull(r.legacy_id),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  };
}

export function serviceSummary(db: Db): SpaServiceSummary {
  const r = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN needs_duration = 1 THEN 1 ELSE 0 END) AS missing_duration,
              SUM(CASE WHEN category_id IS NULL THEN 1 ELSE 0 END) AS missing_category
         FROM spa_service WHERE status = 'active'`,
    )
    .get() as Row;
  return {
    total: Number(r.total ?? 0),
    missing_duration: Number(r.missing_duration ?? 0),
    missing_category: Number(r.missing_category ?? 0),
  };
}

export function listServices(db: Db, q: SpaServiceQuery): SpaServiceListResult {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.category_id) {
    where.push('s.category_id = ?');
    args.push(q.category_id);
  }
  if (q.status) {
    where.push('s.status = ?');
    args.push(q.status);
  }
  if (q.bookable !== undefined) {
    where.push('s.bookable = ?');
    args.push(q.bookable ? 1 : 0);
  }
  if (q.needs_duration) where.push('s.needs_duration = 1');
  if (q.no_category) where.push('s.category_id IS NULL');
  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const select = `SELECT ${SERVICE_COLS}
       FROM spa_service s LEFT JOIN spa_service_category c ON c.id = s.category_id
       ${sql}
       ORDER BY s.needs_duration DESC, s.sort, s.name`;
  const offset = (q.page - 1) * q.size;

  // LIKE của SQLite không bỏ dấu tiếng Việt. Bảng dịch vụ chỉ vài chục dòng nên khi có từ khoá
  // thì đọc hết rồi lọc + cắt trang ở tầng ứng dụng, đổi lại tìm "goi" vẫn ra "gội".
  if (q.q) {
    const key = norm(q.q);
    const all = (db.prepare(select).all(...args) as Row[])
      .map(toService)
      .filter((x) => norm(`${x.name} ${x.code} ${x.code2 ?? ''}`).includes(key));
    return {
      items: all.slice(offset, offset + q.size),
      total: all.length,
      page: q.page,
      size: q.size,
      summary: serviceSummary(db),
    };
  }
  const total = Number((db.prepare(`SELECT COUNT(*) AS n FROM spa_service s ${sql}`).get(...args) as Row).n);
  const items = (db.prepare(`${select} LIMIT ? OFFSET ?`).all(...args, q.size, offset) as Row[]).map(toService);
  return { items, total, page: q.page, size: q.size, summary: serviceSummary(db) };
}

export function getService(db: Db, id: string): SpaService {
  const r = db
    .prepare(
      `SELECT ${SERVICE_COLS} FROM spa_service s
         LEFT JOIN spa_service_category c ON c.id = s.category_id WHERE s.id = ?`,
    )
    .get(id) as Row | undefined;
  if (!r) throw notFound('dịch vụ');
  return toService(r);
}

function checkServiceCategory(db: Db, id: string | null | undefined): void {
  if (!id) return;
  const r = db.prepare('SELECT 1 AS ok FROM spa_service_category WHERE id = ?').get(id);
  if (!r) throw new SpaCatalogError('invalid', 'Danh mục dịch vụ không tồn tại.');
}

export function createService(db: Db, input: SpaServiceInput, actorId: string, ip?: string): SpaService {
  return db.transaction(() => {
    checkServiceCategory(db, input.category_id);
    const id = randomUUID();
    const code = nextCode(db, 'service', serviceCode);
    db.prepare(
      `INSERT INTO spa_service (id, code, code2, name, category_id, price, sale_price, duration_min,
         needs_duration, sort, description, bookable, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    ).run(
      id,
      code,
      strOrNull(input.code2),
      input.name.trim(),
      input.category_id ?? null,
      input.price,
      input.sale_price ?? 0,
      input.duration_min,
      input.sort ?? 0,
      strOrNull(input.description),
      input.bookable === false ? 0 : 1,
      input.status ?? 'active',
    );
    const after = getService(db, id);
    audit(db, { entity: 'spa_service', entityId: id, action: 'create', after, actorId, ip });
    return after;
  })();
}

const SERVICE_PATCH_COLS: Record<string, (v: unknown) => unknown> = {
  name: (v) => String(v).trim(),
  category_id: (v) => (v == null ? null : String(v)),
  price: (v) => Number(v),
  sale_price: (v) => Number(v),
  duration_min: (v) => Number(v),
  sort: (v) => Number(v),
  description: (v) => strOrNull(v),
  bookable: (v) => (v ? 1 : 0),
  status: (v) => String(v),
  code2: (v) => strOrNull(v),
};

export function updateService(db: Db, id: string, patch: SpaServicePatch, actorId: string, ip?: string): SpaService {
  return db.transaction(() => {
    const before = getService(db, id);
    if ('category_id' in patch) checkServiceCategory(db, patch.category_id);
    const sets: string[] = [];
    const args: unknown[] = [];
    for (const [k, cast] of Object.entries(SERVICE_PATCH_COLS)) {
      const v = (patch as Record<string, unknown>)[k];
      if (v === undefined) continue;
      sets.push(`${k} = ?`);
      args.push(cast(v));
    }
    // Điền thời lượng thật thì gỡ luôn cờ cảnh báo của dữ liệu nạp từ hệ thống cũ.
    if (patch.duration_min !== undefined) sets.push('needs_duration = 0');
    if (!sets.length) return before;
    sets.push("updated_at = datetime('now')");
    db.prepare(`UPDATE spa_service SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
    const after = getService(db, id);
    audit(db, { entity: 'spa_service', entityId: id, action: 'update', before, after, actorId, ip });
    return after;
  })();
}

// ---------- định mức vật tư ----------

export function listConsumables(db: Db, serviceId: string): SpaServiceConsumable[] {
  getService(db, serviceId);
  const rows = db
    .prepare(
      `SELECT sc.service_id, sc.product_id, sc.qty, sc.unit, p.name AS product_name, p.code AS product_code
         FROM spa_service_consumable sc LEFT JOIN spa_product p ON p.id = sc.product_id
        WHERE sc.service_id = ? ORDER BY p.name`,
    )
    .all(serviceId) as Row[];
  return rows.map((r) => ({
    service_id: String(r.service_id),
    product_id: String(r.product_id),
    product_name: strOrNull(r.product_name),
    product_code: strOrNull(r.product_code),
    qty: Number(r.qty),
    unit: String(r.unit),
  }));
}

/** Ghi đè toàn bộ định mức của một dịch vụ: xoá hết rồi chèn lại danh sách mới. */
export function putConsumables(
  db: Db,
  serviceId: string,
  items: SpaServiceConsumableInput[],
  actorId: string,
  ip?: string,
): SpaServiceConsumable[] {
  return db.transaction(() => {
    getService(db, serviceId);
    const before = listConsumables(db, serviceId);
    const seen = new Set<string>();
    for (const it of items) {
      if (seen.has(it.product_id)) throw new SpaCatalogError('conflict', 'Một sản phẩm chỉ được khai một dòng định mức.', 409);
      seen.add(it.product_id);
      const p = db.prepare('SELECT 1 AS ok FROM spa_product WHERE id = ?').get(it.product_id);
      if (!p) throw new SpaCatalogError('invalid', `Sản phẩm ${it.product_id} không tồn tại.`);
    }
    db.prepare('DELETE FROM spa_service_consumable WHERE service_id = ?').run(serviceId);
    const ins = db.prepare('INSERT INTO spa_service_consumable (service_id, product_id, qty, unit) VALUES (?, ?, ?, ?)');
    for (const it of items) ins.run(serviceId, it.product_id, it.qty, it.unit);
    const after = listConsumables(db, serviceId);
    audit(db, { entity: 'spa_service_consumable', entityId: serviceId, action: 'replace', before, after, actorId, ip });
    return after;
  })();
}

// ---------- hoa hồng ----------

function targetExists(db: Db, target: SpaCommissionTarget, targetId: string): boolean {
  if (target === 'service') return !!db.prepare('SELECT 1 AS ok FROM spa_service WHERE id = ?').get(targetId);
  if (target === 'product') return !!db.prepare('SELECT 1 AS ok FROM spa_product WHERE id = ?').get(targetId);
  // Gói liệu trình do lát cắt thẻ/gói tạo bảng; chưa có thì không kiểm được, cho qua.
  const hasPkg = db.prepare(`SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='spa_package'`).get();
  if (!hasPkg) return true;
  return !!db.prepare('SELECT 1 AS ok FROM spa_package WHERE id = ?').get(targetId);
}

export function listCommission(db: Db, target: SpaCommissionTarget, targetId: string): SpaCommissionRule[] {
  if (!targetExists(db, target, targetId)) throw notFound('đối tượng tính hoa hồng');
  const rows = db
    .prepare('SELECT id, target, target_id, role, basis, amount, rate FROM spa_commission_rule WHERE target = ? AND target_id = ?')
    .all(target, targetId) as Row[];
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

/** Ghi đè cấu hình hoa hồng của đối tượng. Vai trò không gửi lên coi như không có hoa hồng. */
export function putCommission(
  db: Db,
  target: SpaCommissionTarget,
  targetId: string,
  rules: SpaCommissionRuleInput[],
  actorId: string,
  ip?: string,
): SpaCommissionRule[] {
  return db.transaction(() => {
    if (!targetExists(db, target, targetId)) throw notFound('đối tượng tính hoa hồng');
    const before = listCommission(db, target, targetId);
    const seen = new Set<string>();
    for (const r of rules) {
      if (seen.has(r.role)) throw new SpaCatalogError('conflict', 'Mỗi vai trò chỉ được một dòng hoa hồng.', 409);
      seen.add(r.role);
    }
    db.prepare('DELETE FROM spa_commission_rule WHERE target = ? AND target_id = ?').run(target, targetId);
    const ins = db.prepare(
      'INSERT INTO spa_commission_rule (id, target, target_id, role, basis, amount, rate) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    for (const r of rules) {
      // Chế độ nào thì chỉ giữ con số của chế độ đó, tránh số rác ở cột còn lại.
      const amount = r.basis === 'tien_tour' ? Math.round(r.amount ?? 0) : 0;
      const rate = r.basis === 'phan_tram' ? (r.rate ?? 0) : 0;
      if (amount === 0 && rate === 0) continue;
      ins.run(randomUUID(), target, targetId, r.role, r.basis, amount, rate);
    }
    const after = listCommission(db, target, targetId);
    audit(db, {
      entity: 'spa_commission_rule',
      entityId: `${target}:${targetId}`,
      action: 'replace',
      before,
      after,
      actorId,
      ip,
    });
    return after;
  })();
}

// ---------- sản phẩm ----------

const PRODUCT_COLS = `p.id, p.code, p.sku, p.barcode, p.name, p.kind, p.brand_id, b.name AS brand_name,
  p.category_id, c.name AS category_name, p.price, p.sale_price, p.base_unit, p.sub_unit, p.sub_ratio,
  p.status, p.legacy_id, p.created_at, p.updated_at`;

/** Chú ý: hàm này không bao giờ đọc cột cost_price. Giá nhập chỉ đi qua productCost(). */
export function toProduct(r: Row, stockReady: boolean): SpaProduct {
  return {
    id: String(r.id),
    code: String(r.code),
    sku: strOrNull(r.sku),
    barcode: strOrNull(r.barcode),
    name: String(r.name),
    kind: r.kind as SpaProduct['kind'],
    brand_id: strOrNull(r.brand_id),
    brand_name: strOrNull(r.brand_name),
    category_id: strOrNull(r.category_id),
    category_name: strOrNull(r.category_name),
    price: Number(r.price),
    sale_price: Number(r.sale_price),
    base_unit: String(r.base_unit),
    sub_unit: strOrNull(r.sub_unit),
    sub_ratio: r.sub_ratio == null ? null : Number(r.sub_ratio),
    status: r.status === 'blocked' ? 'blocked' : 'active',
    legacy_id: strOrNull(r.legacy_id),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
    stock_qty: stockReady ? Number(r.stock_qty ?? 0) : null,
  };
}

export function productSummary(db: Db): SpaProductSummary {
  const stockReady = hasStockTable(db);
  const r = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN kind = 'ban' THEN 1 ELSE 0 END) AS ban,
              SUM(CASE WHEN kind = 'tieu_hao' THEN 1 ELSE 0 END) AS tieu_hao,
              SUM(CASE WHEN kind = 'thuoc' THEN 1 ELSE 0 END) AS thuoc
         FROM spa_product WHERE status = 'active'`,
    )
    .get() as Row;
  let negative = 0;
  let out = 0;
  if (stockReady) {
    const s = db
      .prepare(
        `SELECT SUM(CASE WHEN q < 0 THEN 1 ELSE 0 END) AS neg, SUM(CASE WHEN q = 0 THEN 1 ELSE 0 END) AS zero FROM (
           SELECT p.id, IFNULL((SELECT SUM(st.qty) FROM spa_stock st WHERE st.product_id = p.id), 0) AS q
             FROM spa_product p WHERE p.status = 'active')`,
      )
      .get() as Row;
    negative = Number(s.neg ?? 0);
    out = Number(s.zero ?? 0);
  }
  return {
    total: Number(r.total ?? 0),
    ban: Number(r.ban ?? 0),
    tieu_hao: Number(r.tieu_hao ?? 0),
    thuoc: Number(r.thuoc ?? 0),
    negative_stock: negative,
    out_of_stock: out,
    stock_ready: stockReady,
  };
}

export function listProducts(db: Db, q: SpaProductQuery): SpaProductListResult {
  const stockReady = hasStockTable(db);
  const stockExpr = stockReady
    ? `IFNULL((SELECT SUM(st.qty) FROM spa_stock st WHERE st.product_id = p.id), 0)`
    : 'NULL';
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.kind) {
    where.push('p.kind = ?');
    args.push(q.kind);
  }
  if (q.brand_id) {
    where.push('p.brand_id = ?');
    args.push(q.brand_id);
  }
  if (q.category_id) {
    where.push('p.category_id = ?');
    args.push(q.category_id);
  }
  if (q.status) {
    where.push('p.status = ?');
    args.push(q.status);
  }
  if (q.negative_only && stockReady) where.push(`${stockExpr} < 0`);
  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const select = `SELECT ${PRODUCT_COLS}, ${stockExpr} AS stock_qty
       FROM spa_product p
       LEFT JOIN spa_brand b ON b.id = p.brand_id
       LEFT JOIN spa_product_category c ON c.id = p.category_id
       ${sql}
       ORDER BY ${stockReady ? `(${stockExpr} < 0) DESC,` : ''} p.name`;
  const offset = (q.page - 1) * q.size;

  // Cùng lý do như bảng dịch vụ: tìm không dấu nên lọc ở tầng ứng dụng khi có từ khoá.
  if (q.q) {
    const key = norm(q.q);
    const all = (db.prepare(select).all(...args) as Row[])
      .map((r) => toProduct(r, stockReady))
      .filter((x) => norm(`${x.name} ${x.code} ${x.sku ?? ''} ${x.barcode ?? ''}`).includes(key));
    return {
      items: all.slice(offset, offset + q.size),
      total: all.length,
      page: q.page,
      size: q.size,
      summary: productSummary(db),
    };
  }
  const total = Number((db.prepare(`SELECT COUNT(*) AS n FROM spa_product p ${sql}`).get(...args) as Row).n);
  const items = (db.prepare(`${select} LIMIT ? OFFSET ?`).all(...args, q.size, offset) as Row[]).map((r) =>
    toProduct(r, stockReady),
  );
  return { items, total, page: q.page, size: q.size, summary: productSummary(db) };
}

export function getProduct(db: Db, id: string): SpaProduct {
  const stockReady = hasStockTable(db);
  const stockExpr = stockReady
    ? `IFNULL((SELECT SUM(st.qty) FROM spa_stock st WHERE st.product_id = p.id), 0)`
    : 'NULL';
  const r = db
    .prepare(
      `SELECT ${PRODUCT_COLS}, ${stockExpr} AS stock_qty
         FROM spa_product p
         LEFT JOIN spa_brand b ON b.id = p.brand_id
         LEFT JOIN spa_product_category c ON c.id = p.category_id
        WHERE p.id = ?`,
    )
    .get(id) as Row | undefined;
  if (!r) throw notFound('sản phẩm');
  return toProduct(r, stockReady);
}

/** Giá nhập: chỉ gọi sau khi routes đã kiểm quyền product.cost.view. */
export function productCost(db: Db, id: string): SpaProductCost {
  const r = db.prepare('SELECT id, cost_price FROM spa_product WHERE id = ?').get(id) as Row | undefined;
  if (!r) throw notFound('sản phẩm');
  return { product_id: String(r.id), cost_price: r.cost_price == null ? null : Number(r.cost_price) };
}

function checkProductRefs(db: Db, brandId?: string | null, categoryId?: string | null): void {
  if (brandId && !db.prepare('SELECT 1 AS ok FROM spa_brand WHERE id = ?').get(brandId)) {
    throw new SpaCatalogError('invalid', 'Nhãn hiệu không tồn tại.');
  }
  if (categoryId && !db.prepare('SELECT 1 AS ok FROM spa_product_category WHERE id = ?').get(categoryId)) {
    throw new SpaCatalogError('invalid', 'Danh mục sản phẩm không tồn tại.');
  }
}

export function createProduct(db: Db, input: SpaProductInput, actorId: string, ip?: string): SpaProduct {
  return db.transaction(() => {
    checkProductRefs(db, input.brand_id, input.category_id);
    if (input.sub_unit && !input.sub_ratio) throw new SpaCatalogError('invalid', 'Có đơn vị quy đổi thì phải có tỉ lệ quy đổi.');
    const id = randomUUID();
    const code = nextCode(db, 'product', productCode);
    db.prepare(
      `INSERT INTO spa_product (id, code, sku, barcode, name, kind, brand_id, category_id, cost_price,
         price, sale_price, base_unit, sub_unit, sub_ratio, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      code,
      strOrNull(input.sku),
      strOrNull(input.barcode),
      input.name.trim(),
      input.kind,
      input.brand_id ?? null,
      input.category_id ?? null,
      input.cost_price ?? null,
      input.price,
      input.sale_price ?? 0,
      input.base_unit,
      input.sub_unit ?? null,
      input.sub_ratio ?? null,
      input.status ?? 'active',
    );
    const after = getProduct(db, id);
    // Giá nhập không vào nhật ký dưới dạng con số: chỉ ghi là có đặt hay không.
    audit(db, {
      entity: 'spa_product',
      entityId: id,
      action: 'create',
      after: { ...after, cost_price_set: input.cost_price != null },
      actorId,
      ip,
    });
    return after;
  })();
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

export function updateProduct(db: Db, id: string, patch: SpaProductPatch, actorId: string, ip?: string): SpaProduct {
  return db.transaction(() => {
    const before = getProduct(db, id);
    checkProductRefs(db, patch.brand_id, patch.category_id);
    const sets: string[] = [];
    const args: unknown[] = [];
    for (const [k, cast] of Object.entries(PRODUCT_PATCH_COLS)) {
      const v = (patch as Record<string, unknown>)[k];
      if (v === undefined) continue;
      sets.push(`${k} = ?`);
      args.push(cast(v));
    }
    if (!sets.length) return before;
    sets.push("updated_at = datetime('now')");
    db.prepare(`UPDATE spa_product SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
    const after = getProduct(db, id);
    audit(db, {
      entity: 'spa_product',
      entityId: id,
      action: 'update',
      before,
      after: { ...after, cost_price_changed: patch.cost_price !== undefined },
      actorId,
      ip,
    });
    return after;
  })();
}

// ---------- danh mục & nhãn hiệu ----------

/** Ba bảng tra cứu cùng hình dạng nên dùng chung một bộ hàm, khác nhau ở cột đang được dùng bởi ai. */
interface TermTable {
  table: 'spa_service_category' | 'spa_product_category' | 'spa_brand';
  usedSql: string;
  label: string;
  idPrefix: string;
}

const TERMS: Record<'service' | 'product' | 'brand', TermTable> = {
  service: {
    table: 'spa_service_category',
    usedSql: 'SELECT COUNT(*) AS n FROM spa_service WHERE category_id = ?',
    label: 'danh mục dịch vụ',
    idPrefix: 'svc_cat',
  },
  product: {
    table: 'spa_product_category',
    usedSql: 'SELECT COUNT(*) AS n FROM spa_product WHERE category_id = ?',
    label: 'danh mục sản phẩm',
    idPrefix: 'prd_cat',
  },
  brand: {
    table: 'spa_brand',
    usedSql: 'SELECT COUNT(*) AS n FROM spa_product WHERE brand_id = ?',
    label: 'nhãn hiệu',
    idPrefix: 'brand',
  },
};

export type SpaTermKind = keyof typeof TERMS;

function usedCount(db: Db, kind: SpaTermKind, id: string): number {
  return Number((db.prepare(TERMS[kind].usedSql).get(id) as Row).n);
}

export function listTerms(db: Db, kind: SpaTermKind): (SpaServiceCategory | SpaProductCategory | SpaBrand)[] {
  const t = TERMS[kind];
  const rows = db.prepare(`SELECT id, name, sort FROM ${t.table} ORDER BY sort, name`).all() as Row[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    sort: Number(r.sort),
    used_count: usedCount(db, kind, String(r.id)),
  }));
}

function getTerm(db: Db, kind: SpaTermKind, id: string): SpaServiceCategory {
  const t = TERMS[kind];
  const r = db.prepare(`SELECT id, name, sort FROM ${t.table} WHERE id = ?`).get(id) as Row | undefined;
  if (!r) throw notFound(t.label);
  return { id: String(r.id), name: String(r.name), sort: Number(r.sort), used_count: usedCount(db, kind, id) };
}

export function createTerm(db: Db, kind: SpaTermKind, input: SpaCatalogTermInput, actorId: string, ip?: string) {
  const t = TERMS[kind];
  return db.transaction(() => {
    const dup = db.prepare(`SELECT 1 AS ok FROM ${t.table} WHERE LOWER(name) = LOWER(?)`).get(input.name.trim());
    if (dup) throw new SpaCatalogError('conflict', `Tên ${t.label} đã tồn tại.`, 409);
    const id = `${t.idPrefix}_${randomUUID().slice(0, 8)}`;
    db.prepare(`INSERT INTO ${t.table} (id, name, sort) VALUES (?, ?, ?)`).run(id, input.name.trim(), input.sort ?? 0);
    const after = getTerm(db, kind, id);
    audit(db, { entity: t.table, entityId: id, action: 'create', after, actorId, ip });
    return after;
  })();
}

export function updateTerm(db: Db, kind: SpaTermKind, id: string, patch: SpaCatalogTermPatch, actorId: string, ip?: string) {
  const t = TERMS[kind];
  return db.transaction(() => {
    const before = getTerm(db, kind, id);
    const sets: string[] = [];
    const args: unknown[] = [];
    if (patch.name !== undefined) {
      const dup = db.prepare(`SELECT 1 AS ok FROM ${t.table} WHERE LOWER(name) = LOWER(?) AND id <> ?`).get(patch.name.trim(), id);
      if (dup) throw new SpaCatalogError('conflict', `Tên ${t.label} đã tồn tại.`, 409);
      sets.push('name = ?');
      args.push(patch.name.trim());
    }
    if (patch.sort !== undefined) {
      sets.push('sort = ?');
      args.push(patch.sort);
    }
    if (!sets.length) return before;
    db.prepare(`UPDATE ${t.table} SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
    const after = getTerm(db, kind, id);
    audit(db, { entity: t.table, entityId: id, action: 'update', before, after, actorId, ip });
    return after;
  })();
}

/** Xoá danh mục đang có mục dùng thì trả 409 kèm số mục đang dùng để web nói rõ với người nhập. */
export function deleteTerm(db: Db, kind: SpaTermKind, id: string, actorId: string, ip?: string): { ok: true } {
  const t = TERMS[kind];
  return db.transaction(() => {
    const before = getTerm(db, kind, id);
    const n = usedCount(db, kind, id);
    if (n > 0) {
      throw new SpaCatalogError('conflict', `Còn ${n} mục đang dùng ${t.label} này.`, 409, { used_count: n });
    }
    db.prepare(`DELETE FROM ${t.table} WHERE id = ?`).run(id);
    audit(db, { entity: t.table, entityId: id, action: 'delete', before, actorId, ip });
    return { ok: true as const };
  })();
}
