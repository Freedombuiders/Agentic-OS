// Lenxy SMP — kho trên Postgres. CÙNG hợp đồng với repo.ts (SQLite): cùng tên hàm, cùng tham số (đầu là `x: SpaExec`),
// cùng DTO, cùng lỗi SpaStockError. Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 4–5.
//
// BẤT BIẾN như bản SQLite: spa_stock.qty = opening_qty + Σ spa_stock_move.qty, và chỉ recalcStock() ghi qty.
//
// ĐỒNG THỜI (mục 5): Postgres chạy READ COMMITTED nên "đọc → kiểm → ghi" phải khoá trước.
//   - Mọi lệnh làm đổi tồn KHOÁ hàng spa_stock (warehouse_id, product_id) TRƯỚC khi ghi move rồi mới tính lại qty
//     bằng một câu lệnh mới — nhờ vậy SUM(move) luôn thấy move của transaction vừa commit trước đó (nếu chỉ UPDATE
//     … SET qty = SUM(…), câu lệnh đứng chờ khoá vẫn dùng snapshot cũ và ghi đè tồn sai).
//   - Thứ tự khoá cố định: spa_stock (sắp theo warehouse_id, product_id) → spa_stock_doc. Dòng phiếu không đổi sau
//     khi tạo, nên đọc phiếu (không khoá) để biết cần khoá tồn nào, rồi mới khoá phiếu và kiểm trạng thái.
//   - Ghi sổ / huỷ phiếu chuyển trạng thái CÓ ĐIỀU KIỆN (WHERE status = …) và kiểm số hàng bị ảnh hưởng: hai lần
//     post cùng một phiếu chỉ ghi sổ một lần.
//
// Thứ tự "theo rowid" của SQLite: Postgres không có. Bảng chỉ ghi thêm (dòng phiếu, sổ cái) dùng cột ord
// (identity, tăng theo thứ tự chèn; importer chèn theo rowid nên giữ được thứ tự cũ).
import { randomUUID } from 'node:crypto';
import { sql, type RawBuilder } from 'kysely';
import type {
  SpaStock,
  SpaStockDoc,
  SpaStockDocInput,
  SpaStockDocLine,
  SpaStockList,
  SpaStockMove,
  SpaWarehouse,
} from '@aios/shared';
import { pad } from '../ids.js';
import { nextCodePg, type SpaExec } from '../db/pg.js';
import { auditPg } from '../db/shared-pg.js';
import { SPA_TZ } from '../db/codec.js';
import type { PgImpl } from '../db/bind.js';
import {
  DOC_SEQ,
  SpaStockError,
  summarize,
  toBaseQty,
  type ConsumeForServiceInput,
  type MoveInput,
  type ProductInfo,
  type StockQuery,
} from './repo.js';
import type { StockOps } from './store.js';

type Row = Record<string, unknown>;

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const str = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));

async function all<T = Row>(x: SpaExec, q: RawBuilder<T>): Promise<T[]> {
  return (await q.execute(x)).rows;
}
async function first<T = Row>(x: SpaExec, q: RawBuilder<T>): Promise<T | undefined> {
  return (await q.execute(x)).rows[0];
}

// ---------- sản phẩm ----------

export async function productInfo(x: SpaExec, productId: string): Promise<ProductInfo> {
  const r = await first(x, sql<Row>`SELECT id, code, name, base_unit, sub_unit, sub_ratio, cost_price FROM spa_product WHERE id = ${productId}`);
  if (r) {
    return {
      id: String(r.id),
      code: str(r.code),
      name: str(r.name),
      base_unit: String(r.base_unit ?? 'cai'),
      sub_unit: str(r.sub_unit),
      sub_ratio: r.sub_ratio === null || r.sub_ratio === undefined ? null : Number(r.sub_ratio),
      cost_price: r.cost_price === null || r.cost_price === undefined ? null : Math.round(Number(r.cost_price)),
    };
  }
  return { id: productId, code: null, name: null, base_unit: 'cai', sub_unit: null, sub_ratio: null, cost_price: null };
}

// ---------- khoá tồn ----------

/**
 * Bảo đảm có hàng spa_stock cho từng cặp rồi KHOÁ chúng theo thứ tự (warehouse_id, product_id) cố định.
 * Gọi trước mọi lệnh ghi move. Khoá lại hàng đã khoá trong cùng transaction là no-op.
 */
export async function lockStocks(x: SpaExec, pairs: Array<readonly [string, string]>): Promise<void> {
  const keys = [...new Map(pairs.map(([w, p]) => [`${w}\u0000${p}`, [w, p] as const])).values()].sort((a, b) =>
    a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1,
  );
  for (const [w, p] of keys) {
    // Hai transaction cùng chèn: người đến sau chờ ở khoá chính rồi DO NOTHING.
    await sql`INSERT INTO spa_stock (warehouse_id, product_id, opening_qty, qty) VALUES (${w}, ${p}, 0, 0)
              ON CONFLICT (warehouse_id, product_id) DO NOTHING`.execute(x);
    await sql`SELECT 1 FROM spa_stock WHERE warehouse_id = ${w} AND product_id = ${p} FOR UPDATE`.execute(x);
  }
}

// ---------- sổ cái ----------

export async function addMove(x: SpaExec, m: MoveInput): Promise<string> {
  await lockStocks(x, [[m.warehouseId, m.productId]]);
  const id = randomUUID();
  await sql`INSERT INTO spa_stock_move (id, warehouse_id, product_id, qty, unit, ref_kind, ref_id, note, created_by)
            VALUES (${id}, ${m.warehouseId}, ${m.productId}, ${m.qty}, ${m.unit}, ${m.refKind}, ${m.refId},
                    ${m.note ?? null}, ${m.actorId ?? null})`.execute(x);
  await recalcStock(x, m.warehouseId, m.productId);
  return id;
}

/** Nơi DUY NHẤT ghi spa_stock.qty trên Postgres. Khoá hàng tồn rồi tính lại từ sổ cái trong câu lệnh mới. */
export async function recalcStock(x: SpaExec, warehouseId: string, productId: string): Promise<number> {
  await lockStocks(x, [[warehouseId, productId]]);
  const r = await first(
    x,
    sql<{ qty: number }>`
      UPDATE spa_stock
         SET qty = opening_qty + (SELECT COALESCE(SUM(qty), 0) FROM spa_stock_move
                                   WHERE warehouse_id = ${warehouseId} AND product_id = ${productId}),
             updated_at = now()
       WHERE warehouse_id = ${warehouseId} AND product_id = ${productId}
       RETURNING qty`,
  );
  return num(r?.qty);
}

export async function currentQty(x: SpaExec, warehouseId: string, productId: string): Promise<number> {
  const r = await first(x, sql<{ qty: number }>`SELECT qty FROM spa_stock WHERE warehouse_id = ${warehouseId} AND product_id = ${productId}`);
  return num(r?.qty);
}

// ---------- kho ----------

export async function listWarehouses(x: SpaExec): Promise<SpaWarehouse[]> {
  const rows = await all(
    x,
    sql<Row>`SELECT id, name, branch_id, kind, active::int AS active FROM spa_warehouse ORDER BY active DESC, name COLLATE "C"`,
  );
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    branch_id: str(r.branch_id),
    kind: (str(r.kind) as SpaWarehouse['kind']) ?? null,
    active: num(r.active),
  }));
}

export async function getWarehouse(x: SpaExec, id: string): Promise<SpaWarehouse> {
  const w = (await listWarehouses(x)).find((r) => r.id === id);
  if (!w) throw new SpaStockError('Không tìm thấy kho.', 404);
  return w;
}

async function lastCostMap(x: SpaExec): Promise<Map<string, number>> {
  const rows = await all(
    x,
    sql<Row>`SELECT l.product_id AS pid, l.unit_cost AS cost
               FROM spa_stock_doc_line l
               JOIN spa_stock_doc d ON d.id = l.doc_id
              WHERE d.status = 'posted' AND d.kind = 'nhap' AND l.unit_cost IS NOT NULL
              ORDER BY d.posted_at, l.ord`,
  );
  const m = new Map<string, number>();
  for (const r of rows) m.set(String(r.pid), Math.round(num(r.cost)));
  return m;
}

export async function listStock(x: SpaExec, q: StockQuery): Promise<SpaStockList> {
  const conds: RawBuilder<unknown>[] = [];
  if (q.warehouse_id) conds.push(sql`s.warehouse_id = ${q.warehouse_id}`);
  if (q.negative_only) conds.push(sql`s.qty < 0`);
  if (q.q) {
    // SQLite LIKE không phân biệt hoa thường (ASCII) → ILIKE.
    const like = `%${q.q}%`;
    conds.push(sql`(p.name ILIKE ${like} OR p.code ILIKE ${like} OR p.sku ILIKE ${like})`);
  }
  const where = conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``;
  const rows = await all(
    x,
    sql<Row>`
      SELECT s.warehouse_id, s.product_id, s.opening_qty, s.qty, w.name AS warehouse_name,
             p.code AS product_code, p.name AS product_name, p.base_unit, p.sub_unit, p.sub_ratio, p.cost_price
        FROM spa_stock s
        LEFT JOIN spa_warehouse w ON w.id = s.warehouse_id
        LEFT JOIN spa_product p ON p.id = s.product_id
        ${where}
       ORDER BY s.qty ASC, s.product_id COLLATE "C"`,
  );
  const costs = await lastCostMap(x);
  const items: SpaStock[] = rows.map((r) => {
    const qty = num(r.qty);
    const ratio = r.sub_ratio === null || r.sub_ratio === undefined ? null : Number(r.sub_ratio);
    const cost = costs.get(String(r.product_id)) ?? (r.cost_price === null || r.cost_price === undefined ? null : Math.round(num(r.cost_price)));
    return {
      warehouse_id: String(r.warehouse_id),
      warehouse_name: str(r.warehouse_name),
      product_id: String(r.product_id),
      product_code: str(r.product_code),
      product_name: str(r.product_name),
      base_unit: str(r.base_unit),
      sub_unit: str(r.sub_unit),
      sub_ratio: ratio,
      opening_qty: num(r.opening_qty),
      qty,
      qty_sub: ratio ? qty * ratio : null,
      state: qty < 0 ? 'am' : qty === 0 ? 'het' : 'binh_thuong',
      cost_price: cost,
      value: cost === null ? null : Math.round(qty * cost),
    };
  });
  const offset = q.offset ?? 0;
  const limit = q.limit ?? 200;
  return { items: items.slice(offset, offset + limit), total: items.length, summary: summarize(items), warehouses: await listWarehouses(x) };
}

// ---------- phiếu kho ----------

export async function resolveStaffId(x: SpaExec, explicit?: string | null, fromActor?: string | null): Promise<string> {
  for (const id of [fromActor, explicit]) {
    if (id && (await first(x, sql`SELECT 1 AS ok FROM spa_staff WHERE id = ${id}`))) return id;
  }
  const r = await first(
    x,
    sql<{ id: string }>`SELECT id FROM spa_staff WHERE status = 'active' ORDER BY created_at, code COLLATE "C" LIMIT 1`,
  );
  if (!r) throw new SpaStockError('Chưa có nhân viên nào trong hệ thống để ghi người lập phiếu.', 409);
  return r.id;
}

async function docLines(x: SpaExec, docId: string): Promise<SpaStockDocLine[]> {
  const rows = await all(
    x,
    sql<Row>`SELECT l.id, l.doc_id, l.product_id, l.qty, l.unit, l.unit_cost,
                    p.code AS product_code, p.name AS product_name, p.base_unit, p.sub_unit, p.sub_ratio
               FROM spa_stock_doc_line l
               LEFT JOIN spa_product p ON p.id = l.product_id
              WHERE l.doc_id = ${docId} ORDER BY l.ord`,
  );
  return rows.map((r) => {
    const info = {
      base_unit: String(r.base_unit ?? 'cai'),
      sub_unit: str(r.sub_unit),
      sub_ratio: r.sub_ratio === null || r.sub_ratio === undefined ? null : Number(r.sub_ratio),
    };
    return {
      id: String(r.id),
      doc_id: String(r.doc_id),
      product_id: String(r.product_id),
      product_code: str(r.product_code),
      product_name: str(r.product_name),
      qty: num(r.qty),
      unit: String(r.unit),
      unit_cost: r.unit_cost === null || r.unit_cost === undefined ? null : Math.round(num(r.unit_cost)),
      qty_base: toBaseQty(num(r.qty), String(r.unit), info),
    };
  });
}

export async function getDoc(x: SpaExec, id: string): Promise<SpaStockDoc> {
  const r = await first(
    x,
    sql<Row>`SELECT d.*, w.name AS warehouse_name, st.full_name AS created_by_name
               FROM spa_stock_doc d
               LEFT JOIN spa_warehouse w ON w.id = d.warehouse_id
               LEFT JOIN spa_staff st ON st.id = d.created_by
              WHERE d.id = ${id}`,
  );
  if (!r) throw new SpaStockError('Không tìm thấy phiếu kho.', 404);
  return {
    id: String(r.id),
    code: String(r.code),
    kind: String(r.kind) as SpaStockDoc['kind'],
    warehouse_id: String(r.warehouse_id),
    warehouse_name: str(r.warehouse_name),
    partner: str(r.partner),
    status: String(r.status) as SpaStockDoc['status'],
    note: str(r.note),
    created_by: String(r.created_by),
    created_by_name: str(r.created_by_name),
    posted_at: str(r.posted_at),
    voided_at: str(r.voided_at),
    void_reason: str(r.void_reason),
    created_at: String(r.created_at),
    lines: await docLines(x, String(r.id)),
  };
}

export async function listDocs(
  x: SpaExec,
  q: { warehouse_id?: string; status?: string; kind?: string; limit?: number },
): Promise<SpaStockDoc[]> {
  const conds: RawBuilder<unknown>[] = [];
  if (q.warehouse_id) conds.push(sql`warehouse_id = ${q.warehouse_id}`);
  if (q.status) conds.push(sql`status = ${q.status}`);
  if (q.kind) conds.push(sql`kind = ${q.kind}`);
  const where = conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``;
  const rows = await all(x, sql<{ id: string }>`SELECT id FROM spa_stock_doc ${where} ORDER BY created_at DESC, code DESC LIMIT ${q.limit ?? 50}`);
  const out: SpaStockDoc[] = [];
  for (const r of rows) out.push(await getDoc(x, r.id));
  return out;
}

export async function createDoc(x: SpaExec, input: SpaStockDocInput, actorId: string | null, ip?: string): Promise<SpaStockDoc> {
  const cfg = DOC_SEQ[input.kind];
  if (!cfg) throw new SpaStockError('Loại phiếu không hợp lệ.');
  await getWarehouse(x, input.warehouse_id);
  if (!input.lines.length) throw new SpaStockError('Phiếu phải có ít nhất một dòng.');

  const staffId = await resolveStaffId(x, input.created_by ?? null, actorId);
  const id = randomUUID();
  const code = await nextCodePg(x, cfg.seq, (n) => `${cfg.prefix}-${pad(n, 6)}`);
  await sql`INSERT INTO spa_stock_doc (id, code, kind, warehouse_id, partner, status, note, created_by)
            VALUES (${id}, ${code}, ${input.kind}, ${input.warehouse_id}, ${input.partner ?? null}, 'draft',
                    ${input.note ?? null}, ${staffId})`.execute(x);
  for (const l of input.lines) {
    const p = await productInfo(x, l.product_id);
    toBaseQty(l.qty, l.unit, p); // kiểm tra quy đổi ngay lúc tạo, không để sai lúc ghi sổ
    const cost = l.unit_cost === null || l.unit_cost === undefined ? null : Math.round(l.unit_cost);
    await sql`INSERT INTO spa_stock_doc_line (id, doc_id, product_id, qty, unit, unit_cost)
              VALUES (${randomUUID()}, ${id}, ${l.product_id}, ${l.qty}, ${l.unit || p.base_unit}, ${cost})`.execute(x);
  }
  await auditPg(x, { entity: 'spa_stock_doc', entityId: id, action: 'create', after: { code, kind: input.kind, lines: input.lines.length }, actorId: staffId, ip });
  if (input.post) await postDocTx(x, id, staffId, ip);
  return getDoc(x, id);
}

/** Khoá tồn của mọi dòng phiếu (theo thứ tự cố định) rồi khoá chính phiếu; trả trạng thái phiếu SAU khi khoá. */
async function lockDocForWrite(x: SpaExec, doc: SpaStockDoc): Promise<SpaStockDoc['status']> {
  await lockStocks(x, doc.lines.map((l) => [doc.warehouse_id, l.product_id] as const));
  const r = await first(x, sql<{ status: string }>`SELECT status FROM spa_stock_doc WHERE id = ${doc.id} FOR UPDATE`);
  if (!r) throw new SpaStockError('Không tìm thấy phiếu kho.', 404);
  return r.status as SpaStockDoc['status'];
}

async function postDocTx(x: SpaExec, id: string, staffId: string, ip?: string): Promise<void> {
  const read = await getDoc(x, id);
  const status = await lockDocForWrite(x, read);
  const doc = { ...read, status };
  if (doc.status === 'posted') throw new SpaStockError('Phiếu đã ghi sổ rồi.', 409);
  if (doc.status === 'void') throw new SpaStockError('Phiếu đã huỷ, không ghi sổ được.', 409);
  if (!doc.lines.length) throw new SpaStockError('Phiếu rỗng, không ghi sổ được.');

  for (const line of doc.lines) {
    const p = await productInfo(x, line.product_id);
    const base = toBaseQty(line.qty, line.unit, p);
    const qty =
      doc.kind === 'nhap'
        ? base
        : doc.kind === 'xuat'
          ? -base
          : // kiểm kê: số đếm thực tế trừ tồn đang có — đọc SAU khi đã khoá hàng tồn
            base - (await currentQty(x, doc.warehouse_id, line.product_id));
    if (qty === 0) continue;
    await addMove(x, {
      warehouseId: doc.warehouse_id,
      productId: line.product_id,
      qty,
      unit: p.base_unit,
      refKind: doc.kind === 'kiem_ke' ? 'adjust' : 'stock_doc',
      refId: id,
      note: doc.code,
      actorId: staffId,
    });
  }
  // Chuyển trạng thái có điều kiện: chỉ phiếu còn draft mới thành posted.
  const upd = await sql`UPDATE spa_stock_doc SET status = 'posted', posted_at = now() WHERE id = ${id} AND status = 'draft'`.execute(x);
  if (Number(upd.numAffectedRows ?? 0) !== 1) throw new SpaStockError('Phiếu đã ghi sổ rồi.', 409);
  await auditPg(x, { entity: 'spa_stock_doc', entityId: id, action: 'post', before: { status: doc.status }, after: { status: 'posted' }, actorId: staffId, ip });
}

export async function postDoc(x: SpaExec, id: string, actorId: string | null, ip?: string): Promise<SpaStockDoc> {
  const staffId = await resolveStaffId(x, null, actorId);
  await postDocTx(x, id, staffId, ip);
  return getDoc(x, id);
}

/** Huỷ phiếu. Phiếu đã ghi sổ sinh move ĐẢO DẤU; move cũ giữ nguyên. Chỉ huỷ được một lần. */
export async function voidDoc(x: SpaExec, id: string, reason: string | null, actorId: string | null, ip?: string): Promise<SpaStockDoc> {
  const staffId = await resolveStaffId(x, null, actorId);
  const read = await getDoc(x, id);
  const status = await lockDocForWrite(x, read);
  const doc = { ...read, status };
  if (doc.status === 'void') throw new SpaStockError('Phiếu đã huỷ trước đó.', 409);
  if (doc.status === 'posted') {
    const moves = await all(x, sql<Row>`SELECT product_id, qty, unit FROM spa_stock_move WHERE ref_id = ${id} ORDER BY ord`);
    for (const m of moves) {
      await addMove(x, {
        warehouseId: doc.warehouse_id,
        productId: String(m.product_id),
        qty: -num(m.qty),
        unit: String(m.unit),
        refKind: doc.kind === 'kiem_ke' ? 'adjust' : 'stock_doc',
        refId: id,
        note: `huỷ ${doc.code}`,
        actorId: staffId,
      });
    }
  }
  const upd = await sql`UPDATE spa_stock_doc SET status = 'void', voided_at = now(), voided_by = ${staffId}, void_reason = ${reason}
                         WHERE id = ${id} AND status = ${doc.status}`.execute(x);
  if (Number(upd.numAffectedRows ?? 0) !== 1) throw new SpaStockError('Phiếu đã huỷ trước đó.', 409);
  await auditPg(x, { entity: 'spa_stock_doc', entityId: id, action: 'void', before: { status: doc.status }, after: { status: 'void', reason }, actorId: staffId, ip });
  return getDoc(x, id);
}

// ---------- sổ cái ----------

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Lọc theo thời điểm. Ngày "YYYY-MM-DD" hiểu theo ngày nghiệp vụ giờ Việt Nam, khoảng nửa mở [from, to + 1 ngày).
 * (Bản SQLite so chuỗi created_at UTC theo tiền tố ngày — lệch tối đa 7 giờ ở mép ngày; Postgres theo giờ VN là đúng.)
 */
function timeFrom(v: string): RawBuilder<unknown> {
  return YMD.test(v) ? sql`m.created_at >= (${v}::date::timestamp AT TIME ZONE ${SPA_TZ})` : sql`m.created_at >= ${v}::timestamptz`;
}
function timeTo(v: string): RawBuilder<unknown> {
  return YMD.test(v)
    ? sql`m.created_at < ((${v}::date + 1)::timestamp AT TIME ZONE ${SPA_TZ})`
    : sql`m.created_at <= ${v}::timestamptz`;
}

export async function listMoves(
  x: SpaExec,
  q: { product_id?: string; warehouse_id?: string; from?: string; to?: string; limit?: number; offset?: number },
): Promise<{ items: SpaStockMove[]; total: number }> {
  const conds: RawBuilder<unknown>[] = [];
  if (q.product_id) conds.push(sql`m.product_id = ${q.product_id}`);
  if (q.warehouse_id) conds.push(sql`m.warehouse_id = ${q.warehouse_id}`);
  if (q.from) conds.push(timeFrom(q.from));
  if (q.to) conds.push(timeTo(q.to));
  const where = conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``;
  const total = num((await first(x, sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_stock_move m ${where}`))?.n);
  const rows = await all(
    x,
    sql<Row>`SELECT m.*, w.name AS warehouse_name, d.code AS ref_code, p.code AS product_code, p.name AS product_name
               FROM spa_stock_move m
               LEFT JOIN spa_warehouse w ON w.id = m.warehouse_id
               LEFT JOIN spa_stock_doc d ON d.id = m.ref_id
               LEFT JOIN spa_product p ON p.id = m.product_id
               ${where}
              ORDER BY m.created_at DESC, m.ord DESC
              LIMIT ${q.limit ?? 200} OFFSET ${q.offset ?? 0}`,
  );
  return {
    total,
    items: rows.map((r) => ({
      id: String(r.id),
      warehouse_id: String(r.warehouse_id),
      warehouse_name: str(r.warehouse_name),
      product_id: String(r.product_id),
      product_code: str(r.product_code),
      product_name: str(r.product_name),
      qty: num(r.qty),
      unit: String(r.unit),
      ref_kind: String(r.ref_kind) as SpaStockMove['ref_kind'],
      ref_id: String(r.ref_id),
      ref_code: str(r.ref_code),
      note: str(r.note),
      created_at: String(r.created_at),
    })),
  };
}

export async function checkStockInvariant(
  x: SpaExec,
): Promise<Array<{ warehouse_id: string; product_id: string; qty: number; expected: number }>> {
  const rows = await all(
    x,
    sql<Row>`SELECT s.warehouse_id, s.product_id, s.qty,
                    s.opening_qty + COALESCE((SELECT SUM(m.qty) FROM spa_stock_move m
                      WHERE m.warehouse_id = s.warehouse_id AND m.product_id = s.product_id), 0) AS expected
               FROM spa_stock s`,
  );
  return rows
    .map((r) => ({ warehouse_id: String(r.warehouse_id), product_id: String(r.product_id), qty: num(r.qty), expected: num(r.expected) }))
    .filter((r) => Math.abs(r.qty - r.expected) > 1e-9);
}

// ---------- điểm nối cho các lát cắt khác ----------

export async function defaultConsumableWarehouseId(x: SpaExec): Promise<string | null> {
  // SQLite xếp NULL nhỏ nhất (DESC → cuối); Postgres DESC mặc định NULLS FIRST → ghi rõ NULLS LAST.
  const r = await first(
    x,
    sql<{ id: string }>`SELECT id FROM spa_warehouse WHERE active
                         ORDER BY (kind = 'tieu_hao') DESC NULLS LAST, created_at, name COLLATE "C" LIMIT 1`,
  );
  return r?.id ?? null;
}

/**
 * Bản Postgres của consumeForService: chạy trong transaction của bên gọi (truyền `x` là trx đang mở, ví dụ useCard
 * của lát thẻ), idempotent theo (refType, refId), im lặng bỏ qua khi chưa khai định mức/chưa có kho.
 * Khoá mọi hàng tồn liên quan theo thứ tự cố định trước khi ghi move.
 */
export async function consumeForService(x: SpaExec, input: ConsumeForServiceInput): Promise<number> {
  const done = await first(x, sql`SELECT 1 AS ok FROM spa_stock_move WHERE ref_kind = ${input.refType} AND ref_id = ${input.refId} LIMIT 1`);
  if (done) return 0;

  const times = input.qty === undefined || input.qty === null ? 1 : Number(input.qty);
  if (!Number.isFinite(times) || times === 0) return 0;

  const warehouseId = input.warehouseId ?? (await defaultConsumableWarehouseId(x));
  if (!warehouseId) return 0;

  const lines = await all(x, sql<Row>`SELECT product_id, qty, unit FROM spa_service_consumable WHERE service_id = ${input.serviceId} ORDER BY ord`);
  if (!lines.length) return 0;

  const planned: Array<{ productId: string; base: number; unit: string }> = [];
  for (const l of lines) {
    const productId = String(l.product_id);
    const p = await productInfo(x, productId);
    let base: number;
    try {
      base = toBaseQty(num(l.qty) * times, String(l.unit), p);
    } catch {
      continue; // đơn vị chưa quy đổi được: bỏ qua dòng này
    }
    if (!base) continue;
    planned.push({ productId, base, unit: p.base_unit });
  }
  await lockStocks(x, planned.map((m) => [warehouseId, m.productId] as const));
  for (const m of planned) {
    await addMove(x, {
      warehouseId,
      productId: m.productId,
      qty: -Math.abs(m.base),
      unit: m.unit,
      refKind: input.refType,
      refId: input.refId,
      note: `định mức dịch vụ ${input.serviceId}`,
      actorId: input.actorId ?? null,
    });
  }
  return planned.length;
}

// ---------- gom cho store ----------

export const stockPgImpl: PgImpl<StockOps> = {
  listWarehouses,
  getWarehouse,
  listStock,
  listDocs,
  getDoc,
  createDoc,
  postDoc,
  voidDoc,
  listMoves,
  checkStockInvariant,
  consumeForService,
  currentQty,
};
