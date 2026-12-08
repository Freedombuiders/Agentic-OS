// Lenxy SMP — truy vấn kho. Mọi hàm ghi nhiều bảng chạy trong một transaction.
//
// BẤT BIẾN (docs/lenxy-smp/04-business-rules.md mục 6 và 9.4):
//   spa_stock.qty = spa_stock.opening_qty + Σ spa_stock_move.qty
// Chỉ `recalcStock()` dưới đây được phép UPDATE spa_stock.qty, và nó luôn tính lại
// từ sổ cái chứ không cộng trừ tay. Muốn đổi tồn thì ghi thêm move, không sửa qty.
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type {
  SpaStock,
  SpaStockDoc,
  SpaStockDocInput,
  SpaStockDocLine,
  SpaStockList,
  SpaStockMove,
  SpaStockSummary,
  SpaWarehouse,
} from '@aios/shared';
import { audit } from '../audit.js';
import { nextCode, pad } from '../ids.js';

export class SpaStockError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

type Db = Database.Database;
type Row = Record<string, unknown>;

const nowIso = (): string => new Date().toISOString();
const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const str = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));

/** Lát cắt khác có thể chưa chạy migration của nó; mọi truy vấn chạm bảng ngoài đều hỏi trước. */
export function hasTable(db: Db, name: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(name);
}

// ---------- sản phẩm & quy đổi đơn vị ----------

export interface ProductInfo {
  id: string;
  code: string | null;
  name: string | null;
  base_unit: string;
  sub_unit: string | null;
  sub_ratio: number | null;
  cost_price: number | null;
}

/** Đọc thông tin quy đổi của sản phẩm. Khi lát cắt catalog chưa có bảng thì trả mặc định. */
export function productInfo(db: Db, productId: string): ProductInfo {
  if (hasTable(db, 'spa_product')) {
    const r = db
      .prepare('SELECT id, code, name, base_unit, sub_unit, sub_ratio, cost_price FROM spa_product WHERE id = ?')
      .get(productId) as Row | undefined;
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
  }
  return { id: productId, code: null, name: null, base_unit: 'cai', sub_unit: null, sub_ratio: null, cost_price: null };
}

/**
 * Quy đổi số lượng về đơn vị gốc: `qty_base = qty_sub / sub_ratio`.
 * Ví dụ SP-00001 (base `chai`, sub `ml`, ratio 100): 800 ml → 8 chai.
 * Đơn vị không khớp base lẫn sub thì coi như đã là base, để phiếu không im lặng sai lệch
 * khi lát cắt catalog chưa khai báo đơn vị phụ.
 */
export function toBaseQty(qty: number, unit: string, p: Pick<ProductInfo, 'base_unit' | 'sub_unit' | 'sub_ratio'>): number {
  const u = (unit || '').trim().toLowerCase();
  if (p.sub_unit && u === p.sub_unit.trim().toLowerCase()) {
    const ratio = p.sub_ratio ?? 0;
    if (!ratio) throw new SpaStockError('Sản phẩm chưa khai báo tỉ lệ quy đổi đơn vị phụ.');
    return qty / ratio;
  }
  return qty;
}

// ---------- sổ cái ----------

export interface MoveInput {
  warehouseId: string;
  productId: string;
  /** Đã quy về base_unit. Dương = nhập, âm = xuất. */
  qty: number;
  unit: string;
  refKind: 'stock_doc' | 'order' | 'service_usage' | 'adjust' | 'migration';
  refId: string;
  note?: string | null;
  actorId?: string | null;
}

/**
 * Cửa duy nhất để tồn kho thay đổi: ghi thêm một dòng sổ cái rồi tính lại qty.
 * Lát cắt bán hàng / định mức dịch vụ cũng phải đi qua đây.
 */
export function addMove(db: Db, m: MoveInput): string {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO spa_stock_move (id, warehouse_id, product_id, qty, unit, ref_kind, ref_id, note, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, m.warehouseId, m.productId, m.qty, m.unit, m.refKind, m.refId, m.note ?? null, m.actorId ?? null);
  recalcStock(db, m.warehouseId, m.productId);
  return id;
}

/** Nơi DUY NHẤT ghi spa_stock.qty. Luôn tính lại từ sổ cái nên bất biến không thể lệch. */
export function recalcStock(db: Db, warehouseId: string, productId: string): number {
  db.prepare('INSERT OR IGNORE INTO spa_stock (warehouse_id, product_id, opening_qty, qty) VALUES (?, ?, 0, 0)').run(
    warehouseId,
    productId,
  );
  db.prepare(
    `UPDATE spa_stock
        SET qty = opening_qty + (SELECT COALESCE(SUM(qty), 0) FROM spa_stock_move WHERE warehouse_id = ? AND product_id = ?),
            updated_at = ?
      WHERE warehouse_id = ? AND product_id = ?`,
  ).run(warehouseId, productId, nowIso(), warehouseId, productId);
  const r = db.prepare('SELECT qty FROM spa_stock WHERE warehouse_id = ? AND product_id = ?').get(warehouseId, productId) as
    | { qty: number }
    | undefined;
  return num(r?.qty);
}

// ---------- kho ----------

export function listWarehouses(db: Db): SpaWarehouse[] {
  const rows = db.prepare('SELECT id, name, branch_id, kind, active FROM spa_warehouse ORDER BY active DESC, name').all() as Row[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    branch_id: str(r.branch_id),
    kind: (str(r.kind) as SpaWarehouse['kind']) ?? null,
    active: num(r.active),
  }));
}

export function getWarehouse(db: Db, id: string): SpaWarehouse {
  const w = listWarehouses(db).find((x) => x.id === id);
  if (!w) throw new SpaStockError('Không tìm thấy kho.', 404);
  return w;
}

/** Giá nhập dùng để định giá tồn: ưu tiên giá trên phiếu nhập gần nhất, sau đó cost_price của sản phẩm. */
function lastCostMap(db: Db): Map<string, number> {
  const rows = db
    .prepare(
      `SELECT l.product_id AS pid, l.unit_cost AS cost
         FROM spa_stock_doc_line l
         JOIN spa_stock_doc d ON d.id = l.doc_id
        WHERE d.status = 'posted' AND d.kind = 'nhap' AND l.unit_cost IS NOT NULL
        ORDER BY d.posted_at`,
    )
    .all() as Row[];
  const m = new Map<string, number>();
  for (const r of rows) m.set(String(r.pid), Math.round(num(r.cost)));
  return m;
}

export interface StockQuery {
  warehouse_id?: string;
  negative_only?: boolean;
  q?: string;
  limit?: number;
  offset?: number;
}

export function listStock(db: Db, q: StockQuery): SpaStockList {
  const hasProduct = hasTable(db, 'spa_product');
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.warehouse_id) {
    where.push('s.warehouse_id = ?');
    args.push(q.warehouse_id);
  }
  if (q.negative_only) where.push('s.qty < 0');
  if (q.q && hasProduct) {
    where.push('(p.name LIKE ? OR p.code LIKE ? OR p.sku LIKE ?)');
    const like = `%${q.q}%`;
    args.push(like, like, like);
  }
  const sql = `
    SELECT s.warehouse_id, s.product_id, s.opening_qty, s.qty, w.name AS warehouse_name
           ${hasProduct ? ', p.code AS product_code, p.name AS product_name, p.base_unit, p.sub_unit, p.sub_ratio, p.cost_price' : ''}
      FROM spa_stock s
      LEFT JOIN spa_warehouse w ON w.id = s.warehouse_id
      ${hasProduct ? 'LEFT JOIN spa_product p ON p.id = s.product_id' : ''}
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`;
  const rows = db.prepare(`${sql} ORDER BY s.qty ASC, s.product_id`).all(...args) as Row[];
  const costs = lastCostMap(db);

  const all: SpaStock[] = rows.map((r) => {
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
  return { items: all.slice(offset, offset + limit), total: all.length, summary: summarize(all), warehouses: listWarehouses(db) };
}

/**
 * Dải tổng quan. Khi còn mã thiếu giá nhập thì `value` để null kèm lý do:
 * in số 0 ở đây sẽ bị đọc nhầm là "kho không có giá trị".
 */
export function summarize(items: SpaStock[]): SpaStockSummary {
  const negative = items.filter((i) => i.state === 'am');
  const missingCost = items.filter((i) => i.cost_price === null && i.qty !== 0);
  const value = items.reduce((s, i) => s + (i.value ?? 0), 0);
  return {
    product_count: items.length,
    negative_count: negative.length,
    negative_qty: negative.reduce((s, i) => s + i.qty, 0),
    zero_count: items.filter((i) => i.state === 'het').length,
    missing_cost_count: missingCost.length,
    value: missingCost.length > 0 || items.length === 0 ? null : value,
    value_note:
      items.length === 0
        ? 'Kho chưa có mã hàng nào.'
        : missingCost.length > 0
          ? `Chưa tính được: ${missingCost.length} mã chưa có giá nhập (chưa từng có phiếu nhập ghi giá).`
          : null,
  };
}

// ---------- phiếu kho ----------

export const DOC_SEQ: Record<string, { seq: string; prefix: string }> = {
  nhap: { seq: 'stock_doc_in', prefix: 'PN' },
  xuat: { seq: 'stock_doc_out', prefix: 'PX' },
  kiem_ke: { seq: 'stock_doc_check', prefix: 'PK' },
};

/** Nhân viên thực hiện: lấy từ phiên đăng nhập, sau đó body, cuối cùng là nhân viên đầu tiên. */
export function resolveStaffId(db: Db, explicit?: string | null, fromActor?: string | null): string {
  for (const id of [fromActor, explicit]) {
    if (id && db.prepare('SELECT 1 FROM spa_staff WHERE id = ?').get(id)) return id;
  }
  const r = db.prepare("SELECT id FROM spa_staff WHERE status = 'active' ORDER BY created_at, code LIMIT 1").get() as
    | { id: string }
    | undefined;
  if (!r) throw new SpaStockError('Chưa có nhân viên nào trong hệ thống để ghi người lập phiếu.', 409);
  return r.id;
}

function docLines(db: Db, docId: string): SpaStockDocLine[] {
  const hasProduct = hasTable(db, 'spa_product');
  const rows = db
    .prepare(
      `SELECT l.id, l.doc_id, l.product_id, l.qty, l.unit, l.unit_cost
              ${hasProduct ? ', p.code AS product_code, p.name AS product_name, p.base_unit, p.sub_unit, p.sub_ratio' : ''}
         FROM spa_stock_doc_line l
         ${hasProduct ? 'LEFT JOIN spa_product p ON p.id = l.product_id' : ''}
        WHERE l.doc_id = ? ORDER BY l.rowid`,
    )
    .all(docId) as Row[];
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

export function getDoc(db: Db, id: string): SpaStockDoc {
  const r = db
    .prepare(
      `SELECT d.*, w.name AS warehouse_name, st.full_name AS created_by_name
         FROM spa_stock_doc d
         LEFT JOIN spa_warehouse w ON w.id = d.warehouse_id
         LEFT JOIN spa_staff st ON st.id = d.created_by
        WHERE d.id = ?`,
    )
    .get(id) as Row | undefined;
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
    lines: docLines(db, String(r.id)),
  };
}

export function listDocs(db: Db, q: { warehouse_id?: string; status?: string; kind?: string; limit?: number }): SpaStockDoc[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.warehouse_id) {
    where.push('warehouse_id = ?');
    args.push(q.warehouse_id);
  }
  if (q.status) {
    where.push('status = ?');
    args.push(q.status);
  }
  if (q.kind) {
    where.push('kind = ?');
    args.push(q.kind);
  }
  const rows = db
    .prepare(
      `SELECT id FROM spa_stock_doc ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ?`,
    )
    .all(...args, q.limit ?? 50) as Row[];
  return rows.map((r) => getDoc(db, String(r.id)));
}

/** Tạo phiếu. Mặc định là `draft` nên KHÔNG sinh move; `post: true` thì ghi sổ luôn. */
export function createDoc(db: Db, input: SpaStockDocInput, actorId: string | null, ip?: string): SpaStockDoc {
  const cfg = DOC_SEQ[input.kind];
  if (!cfg) throw new SpaStockError('Loại phiếu không hợp lệ.');
  getWarehouse(db, input.warehouse_id);
  if (!input.lines.length) throw new SpaStockError('Phiếu phải có ít nhất một dòng.');

  const staffId = resolveStaffId(db, input.created_by ?? null, actorId);
  const id = randomUUID();
  const run = db.transaction(() => {
    const code = nextCode(db, cfg.seq, (n) => `${cfg.prefix}-${pad(n, 6)}`);
    db.prepare(
      `INSERT INTO spa_stock_doc (id, code, kind, warehouse_id, partner, status, note, created_by)
       VALUES (?, ?, ?, ?, ?, 'draft', ?, ?)`,
    ).run(id, code, input.kind, input.warehouse_id, input.partner ?? null, input.note ?? null, staffId);
    const ins = db.prepare('INSERT INTO spa_stock_doc_line (id, doc_id, product_id, qty, unit, unit_cost) VALUES (?, ?, ?, ?, ?, ?)');
    for (const l of input.lines) {
      const p = productInfo(db, l.product_id);
      toBaseQty(l.qty, l.unit, p); // kiểm tra quy đổi ngay lúc tạo, không để sai lúc ghi sổ
      ins.run(randomUUID(), id, l.product_id, l.qty, l.unit || p.base_unit, l.unit_cost ?? null);
    }
    audit(db, { entity: 'spa_stock_doc', entityId: id, action: 'create', after: { code, kind: input.kind, lines: input.lines.length }, actorId: staffId, ip });
    if (input.post) postDocTx(db, id, staffId, ip);
  });
  run();
  return getDoc(db, id);
}

/** Ghi sổ: sinh move cho từng dòng. Chỉ phiếu `draft` mới được ghi sổ, và chỉ một lần. */
function postDocTx(db: Db, id: string, staffId: string, ip?: string): void {
  const doc = getDoc(db, id);
  if (doc.status === 'posted') throw new SpaStockError('Phiếu đã ghi sổ rồi.', 409);
  if (doc.status === 'void') throw new SpaStockError('Phiếu đã huỷ, không ghi sổ được.', 409);
  if (!doc.lines.length) throw new SpaStockError('Phiếu rỗng, không ghi sổ được.');

  for (const line of doc.lines) {
    const p = productInfo(db, line.product_id);
    const base = toBaseQty(line.qty, line.unit, p);
    const qty =
      doc.kind === 'nhap'
        ? base
        : doc.kind === 'xuat'
          ? -base
          : // kiểm kê: dòng phiếu ghi số đếm thực tế, move là phần chênh so với tồn đang có
            base - currentQty(db, doc.warehouse_id, line.product_id);
    if (qty === 0) continue;
    addMove(db, {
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
  db.prepare("UPDATE spa_stock_doc SET status = 'posted', posted_at = ? WHERE id = ?").run(nowIso(), id);
  audit(db, { entity: 'spa_stock_doc', entityId: id, action: 'post', before: { status: doc.status }, after: { status: 'posted' }, actorId: staffId, ip });
}

export function currentQty(db: Db, warehouseId: string, productId: string): number {
  const r = db.prepare('SELECT qty FROM spa_stock WHERE warehouse_id = ? AND product_id = ?').get(warehouseId, productId) as
    | { qty: number }
    | undefined;
  return num(r?.qty);
}

export function postDoc(db: Db, id: string, actorId: string | null, ip?: string): SpaStockDoc {
  const staffId = resolveStaffId(db, null, actorId);
  db.transaction(() => postDocTx(db, id, staffId, ip))();
  return getDoc(db, id);
}

/**
 * Huỷ phiếu. Phiếu đã ghi sổ thì sinh move ĐẢO DẤU — move cũ giữ nguyên trong sổ cái,
 * không bao giờ xoá (bất biến mục 9.5). Phiếu nháp chỉ đổi trạng thái.
 */
export function voidDoc(db: Db, id: string, reason: string | null, actorId: string | null, ip?: string): SpaStockDoc {
  const staffId = resolveStaffId(db, null, actorId);
  db.transaction(() => {
    const doc = getDoc(db, id);
    if (doc.status === 'void') throw new SpaStockError('Phiếu đã huỷ trước đó.', 409);
    if (doc.status === 'posted') {
      // Phiếu chỉ huỷ được một lần (chặn ở trên), nên mọi move đang trỏ tới phiếu đều là move gốc.
      const moves = db.prepare('SELECT product_id, qty, unit FROM spa_stock_move WHERE ref_id = ?').all(id) as Row[];
      for (const m of moves) {
        addMove(db, {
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
    db.prepare("UPDATE spa_stock_doc SET status = 'void', voided_at = ?, voided_by = ?, void_reason = ? WHERE id = ?").run(
      nowIso(),
      staffId,
      reason,
      id,
    );
    audit(db, { entity: 'spa_stock_doc', entityId: id, action: 'void', before: { status: doc.status }, after: { status: 'void', reason }, actorId: staffId, ip });
  })();
  return getDoc(db, id);
}

// ---------- sổ cái ----------

export function listMoves(db: Db, q: { product_id?: string; warehouse_id?: string; from?: string; to?: string; limit?: number; offset?: number }): {
  items: SpaStockMove[];
  total: number;
} {
  const hasProduct = hasTable(db, 'spa_product');
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.product_id) {
    where.push('m.product_id = ?');
    args.push(q.product_id);
  }
  if (q.warehouse_id) {
    where.push('m.warehouse_id = ?');
    args.push(q.warehouse_id);
  }
  if (q.from) {
    where.push('m.created_at >= ?');
    args.push(q.from);
  }
  if (q.to) {
    where.push('m.created_at <= ?');
    args.push(`${q.to}￿`);
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = num((db.prepare(`SELECT COUNT(*) AS n FROM spa_stock_move m ${w}`).get(...args) as Row).n);
  const rows = db
    .prepare(
      `SELECT m.*, w.name AS warehouse_name, d.code AS ref_code
              ${hasProduct ? ', p.code AS product_code, p.name AS product_name' : ''}
         FROM spa_stock_move m
         LEFT JOIN spa_warehouse w ON w.id = m.warehouse_id
         LEFT JOIN spa_stock_doc d ON d.id = m.ref_id
         ${hasProduct ? 'LEFT JOIN spa_product p ON p.id = m.product_id' : ''}
         ${w} ORDER BY m.created_at DESC, m.rowid DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, q.limit ?? 200, q.offset ?? 0) as Row[];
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

/** Kiểm bất biến 9.4 trên toàn bộ dữ liệu. Dùng cho test và cho job đối soát hằng đêm. */
export function checkStockInvariant(db: Db): Array<{ warehouse_id: string; product_id: string; qty: number; expected: number }> {
  const rows = db
    .prepare(
      `SELECT s.warehouse_id, s.product_id, s.qty,
              s.opening_qty + COALESCE((SELECT SUM(m.qty) FROM spa_stock_move m
                WHERE m.warehouse_id = s.warehouse_id AND m.product_id = s.product_id), 0) AS expected
         FROM spa_stock s`,
    )
    .all() as Row[];
  return rows
    .map((r) => ({ warehouse_id: String(r.warehouse_id), product_id: String(r.product_id), qty: num(r.qty), expected: num(r.expected) }))
    .filter((r) => Math.abs(r.qty - r.expected) > 1e-9);
}

// ---------- điểm nối cho các lát cắt khác ----------

export interface ConsumeForServiceInput {
  /** Dịch vụ vừa thực hiện; định mức đọc từ spa_service_consumable. */
  serviceId: string;
  /** Số lần làm dịch vụ. Mặc định 1. */
  qty?: number;
  /** Nguồn sinh move, thường là 'service_usage' khi trừ một buổi liệu trình. */
  refType: MoveInput['refKind'];
  /** Khoá chống ghi trùng cùng với refType, ví dụ id của spa_card_usage. */
  refId: string;
  actorId?: string | null;
  /** Bỏ trống thì tự chọn kho vật tư tiêu hao, không có thì kho đang hoạt động đầu tiên. */
  warehouseId?: string | null;
}

/** Kho mặc định để trừ vật tư: ưu tiên kho khai kind = 'tieu_hao'. */
export function defaultConsumableWarehouseId(db: Db): string | null {
  const r = db
    .prepare("SELECT id FROM spa_warehouse WHERE active = 1 ORDER BY (kind = 'tieu_hao') DESC, created_at, name LIMIT 1")
    .get() as { id: string } | undefined;
  return r?.id ?? null;
}

/**
 * Trừ vật tư tiêu hao theo định mức của một dịch vụ (quy tắc 3.2 gạch đầu dòng 4).
 *
 * Dành cho lát cắt khác gọi — ví dụ `useCard()` của lát thẻ liệu trình — nên:
 *  - KHÔNG tự mở transaction: chạy thẳng trong transaction đang mở của bên gọi;
 *  - idempotent theo cặp (refType, refId): gọi lại không sinh move trùng;
 *  - im lặng bỏ qua khi dịch vụ chưa khai định mức, chưa có kho, hoặc dòng định mức
 *    dùng đơn vị không quy đổi được — việc trừ buổi của bên gọi không được hỏng vì kho.
 *
 * Lỗi ghi sổ thật (ràng buộc khoá ngoại, DB hỏng) vẫn ném ra để bên gọi rollback,
 * vì khi đó tồn kho sai là sai thật chứ không phải thiếu khai báo.
 *
 * @returns số dòng sổ cái đã ghi (0 = đã bỏ qua).
 */
export function consumeForService(db: Db, input: ConsumeForServiceInput): number {
  if (!hasTable(db, 'spa_service_consumable')) return 0;

  // Đã ghi cho tham chiếu này rồi thì thôi — giữ tính idempotent.
  const done = db.prepare('SELECT 1 AS ok FROM spa_stock_move WHERE ref_kind = ? AND ref_id = ? LIMIT 1').get(input.refType, input.refId);
  if (done) return 0;

  const times = input.qty === undefined || input.qty === null ? 1 : Number(input.qty);
  if (!Number.isFinite(times) || times === 0) return 0;

  const warehouseId = input.warehouseId ?? defaultConsumableWarehouseId(db);
  if (!warehouseId) return 0;

  const lines = db.prepare('SELECT product_id, qty, unit FROM spa_service_consumable WHERE service_id = ?').all(input.serviceId) as Row[];
  if (!lines.length) return 0; // dịch vụ chưa khai định mức vật tư

  let written = 0;
  for (const l of lines) {
    const productId = String(l.product_id);
    const p = productInfo(db, productId);
    let base: number;
    try {
      base = toBaseQty(num(l.qty) * times, String(l.unit), p);
    } catch {
      continue; // đơn vị chưa quy đổi được: bỏ qua dòng này, không làm hỏng việc của bên gọi
    }
    if (!base) continue;
    addMove(db, {
      warehouseId,
      productId,
      qty: -Math.abs(base), // tiêu hao luôn là xuất kho
      unit: p.base_unit,
      refKind: input.refType,
      refId: input.refId,
      note: `định mức dịch vụ ${input.serviceId}`,
      actorId: input.actorId ?? null,
    });
    written += 1;
  }
  return written;
}
