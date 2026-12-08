// [BW] Đơn hàng, tồn kho theo size và gom khách về CRM. Mọi nguồn (API sàn, CSV, dữ liệu mẫu) đi qua upsertOrder,
// nên quy tắc trừ/hoàn kho và nối khách chỉ nằm một chỗ.
import type Database from 'better-sqlite3';
import {
  COM_ACTIVE_STATUSES,
  COM_CHANNEL_IDS,
  COM_CHANNEL_META,
  COM_ORDER_STATUSES,
  COM_SIZES,
  crmNormPhone,
  type ComChannelId,
  type ComInventoryRow,
  type ComOrder,
  type ComOrderItem,
  type ComOrderList,
  type ComOrderPatch,
  type ComOrderStatus,
  type ComSku,
  type ComStockAdjust,
  type ComSummary,
} from '@aios/shared';

type Db = Database.Database;

export class CommerceError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 | 422 = 400) {
    super(message);
  }
}

/** Đơn đã chuẩn hoá từ một nguồn bất kỳ. */
export interface NormalizedOrder {
  channelId: ComChannelId;
  extId: string;
  extStatus: string;
  status: ComOrderStatus;
  customerName: string;
  phone: string;
  address: string;
  province: string;
  totalVnd: number;
  shippingVnd: number;
  discountVnd: number;
  paymentMethod: string;
  cod: boolean;
  note?: string;
  returnReason?: string;
  orderedAt: string;
  items: Array<{ extSkuId: string; sellerSku: string; name: string; variation: string; qty: number; priceVnd: number }>;
  raw?: unknown;
}

export type UpsertOutcome = 'created' | 'updated' | 'unchanged';

const now = () => new Date().toISOString();
const isActive = (s: string) => (COM_ACTIVE_STATUSES as string[]).includes(s);

/** Bỏ dấu + chữ thường để so tên màu/mẫu ("Hồng" ~ "hong"). */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();
}

// ---------- danh mục SKU ----------

/** Danh mục thật của Bluewind: German Trainer nữ retro, 2 màu × size 35–40, giá 699.000đ. Tồn kho để 0 cho chủ nhập. */
export const BW_CATALOG = [
  { slug: 'german-trainer-nu-retro', name: 'German Trainer nữ retro', code: 'GT', price: 699000, colors: [{ code: 'BE', name: 'Be' }, { code: 'HONG', name: 'Hồng' }] },
];

export function ensureCatalog(db: Db): void {
  const n = (db.prepare('SELECT COUNT(*) AS n FROM com_skus').get() as { n: number }).n;
  if (n > 0) return;
  const ins = db.prepare('INSERT OR IGNORE INTO com_skus (sku, product_slug, product_name, color, size, price_vnd, stock, reorder_point) VALUES (?, ?, ?, ?, ?, ?, 0, 5)');
  db.transaction(() => {
    for (const p of BW_CATALOG) for (const c of p.colors) for (const s of COM_SIZES) ins.run(`${p.code}-${c.code}-${s}`, p.slug, p.name, c.name, s, p.price);
  })();
}

interface SkuRow { sku: string; product_slug: string; product_name: string; color: string; size: string; price_vnd: number; stock: number; reorder_point: number; active: number }

/** Khớp dòng hàng của sàn về SKU nội bộ: bảng map → seller SKU trùng mã → đoán theo tên mẫu + màu + size. */
export function resolveSku(db: Db, channelId: string, it: { extSkuId: string; sellerSku: string; name: string; variation: string }): { sku: string; color: string; size: string } {
  if (it.extSkuId) {
    const m = db.prepare('SELECT s.sku, s.color, s.size FROM com_sku_map m JOIN com_skus s ON s.sku=m.sku WHERE m.channel_id=? AND m.ext_sku_id=?').get(channelId, it.extSkuId) as { sku: string; color: string; size: string } | undefined;
    if (m) return m;
  }
  if (it.sellerSku) {
    const s = db.prepare('SELECT sku, color, size FROM com_skus WHERE upper(sku)=upper(?)').get(it.sellerSku.trim()) as { sku: string; color: string; size: string } | undefined;
    if (s) return s;
  }
  const text = fold(`${it.name} ${it.variation}`);
  const sizeM = text.match(/(?:size|sz|co)?\s*\b(3[4-9]|4[0-2])\b/);
  const size = sizeM?.[1] ?? '';
  const rows = db.prepare('SELECT * FROM com_skus WHERE active=1').all() as SkuRow[];
  const colors = [...new Set(rows.map((r) => r.color))];
  const color = colors.find((c) => c && new RegExp(`\\b${fold(c)}\\b`).test(text)) ?? '';
  const cands = rows.filter((r) => (!size || r.size === size) && (!color || r.color === color) && fold(r.product_name).split(/\s+/).filter((w) => w.length > 2).some((w) => text.includes(w)));
  if (size && color && cands.length === 1) {
    if (it.extSkuId) db.prepare('INSERT OR IGNORE INTO com_sku_map (channel_id, ext_sku_id, sku) VALUES (?, ?, ?)').run(channelId, it.extSkuId, cands[0]!.sku);
    return { sku: cands[0]!.sku, color: cands[0]!.color, size: cands[0]!.size };
  }
  return { sku: '', color, size };
}

function moveStock(db: Db, sku: string, delta: number, reason: string, ref: string): void {
  if (!sku || !delta) return;
  db.prepare('UPDATE com_skus SET stock = MAX(0, stock + ?), updated_at=? WHERE sku=?').run(delta, now(), sku);
  db.prepare('INSERT INTO com_stock_moves (sku, delta, reason, ref) VALUES (?, ?, ?, ?)').run(sku, delta, reason, ref);
}

function applyOrderStock(db: Db, orderId: number, sign: -1 | 1, ref: string): void {
  const items = db.prepare("SELECT sku, qty FROM com_order_items WHERE order_id=? AND sku<>''").all(orderId) as { sku: string; qty: number }[];
  for (const it of items) moveStock(db, it.sku, sign * it.qty, sign < 0 ? 'order' : 'restock', ref);
  db.prepare('UPDATE com_orders SET stock_applied=? WHERE id=?').run(sign < 0 ? 1 : 0, orderId);
}

// ---------- CRM ----------

/** Nối đơn với khách CRM theo số điện thoại (số bị sàn che "****" thì bỏ qua). Khách mới tạo ở vòng đời "khach-hang". */
function linkContact(db: Db, orderId: number, o: NormalizedOrder, demo: boolean): number | null {
  if (!o.phone || o.phone.includes('*')) return null;
  const pn = crmNormPhone(o.phone);
  if (pn.length < 9) return null;
  const channel = COM_CHANNEL_META[o.channelId]?.name ?? o.channelId;
  let c = db.prepare('SELECT id, lifecycle FROM crm_contacts WHERE phone_norm=? AND deleted_at IS NULL ORDER BY id LIMIT 1').get(pn) as { id: number; lifecycle: string } | undefined;
  if (!c) {
    const r = db
      .prepare('INSERT INTO crm_contacts (name, phone, phone_norm, lifecycle, source, tags, address, notes, external_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(o.customerName || 'Khách ' + pn.slice(-4), o.phone, pn, 'khach-hang', channel, JSON.stringify(demo ? ['bluewind', o.channelId, 'du-lieu-mau'] : ['bluewind', o.channelId]), o.address, '', demo ? `bw-demo-${pn}` : null);
    c = { id: Number(r.lastInsertRowid), lifecycle: 'khach-hang' };
  } else if (c.lifecycle === 'lead' || c.lifecycle === 'tiem-nang' || c.lifecycle === 'khach-cu') {
    db.prepare("UPDATE crm_contacts SET lifecycle='khach-hang', updated_at=? WHERE id=?").run(now(), c.id);
  }
  const body = `Đặt đơn ${o.extId} trên ${channel}: ${o.items.map((i) => `${i.qty}× ${i.name}${i.variation ? ` (${i.variation})` : ''}`).join(', ')} · ${o.totalVnd.toLocaleString('vi-VN')}đ`;
  db.prepare("INSERT OR IGNORE INTO crm_activities (type, body, at, by, contact_id, external_id) VALUES ('he-thong', ?, ?, 'Bluewind OS', ?, ?)").run(body, o.orderedAt, c.id, `com:${o.channelId}:${o.extId}`);
  db.prepare('UPDATE com_orders SET contact_id=? WHERE id=?').run(c.id, orderId);
  return c.id;
}

// ---------- ghi đơn ----------

export function upsertOrder(db: Db, o: NormalizedOrder, opts: { demo?: boolean } = {}): UpsertOutcome {
  if (!o.extId) throw new CommerceError('Đơn thiếu mã.');
  if (!(COM_ORDER_STATUSES as readonly string[]).includes(o.status)) throw new CommerceError(`Trạng thái đơn không hợp lệ: ${o.status}`);
  const demo = !!opts.demo;
  return db.transaction((): UpsertOutcome => {
    const ex = db.prepare('SELECT id, status, ext_status, total_vnd, stock_applied FROM com_orders WHERE channel_id=? AND ext_id=?').get(o.channelId, o.extId) as
      | { id: number; status: string; ext_status: string; total_vnd: number; stock_applied: number }
      | undefined;
    const raw = o.raw === undefined ? null : JSON.stringify(o.raw).slice(0, 20000);
    const ref = `${demo ? 'demo:' : ''}${o.channelId}:${o.extId}`;
    if (!ex) {
      const r = db
        .prepare(`INSERT INTO com_orders (channel_id, ext_id, status, ext_status, customer_name, phone, phone_norm, address, province, total_vnd, shipping_vnd, discount_vnd,
                  payment_method, cod, note, return_reason, is_demo, raw, ordered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(o.channelId, o.extId, o.status, o.extStatus, o.customerName, o.phone, o.phone.includes('*') ? '' : crmNormPhone(o.phone), o.address, o.province,
          Math.round(o.totalVnd), Math.round(o.shippingVnd), Math.round(o.discountVnd), o.paymentMethod, o.cod ? 1 : 0, o.note ?? '', o.returnReason ?? '', demo ? 1 : 0, raw, o.orderedAt);
      const id = Number(r.lastInsertRowid);
      const insItem = db.prepare('INSERT INTO com_order_items (order_id, sku, ext_sku_id, name, color, size, qty, price_vnd) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const it of o.items) {
        const m = resolveSku(db, o.channelId, it);
        insItem.run(id, m.sku, it.extSkuId, it.name, m.color, m.size, Math.max(1, Math.round(it.qty)), Math.round(it.priceVnd));
      }
      if (isActive(o.status)) applyOrderStock(db, id, -1, ref);
      linkContact(db, id, o, demo);
      return 'created';
    }
    const changed = ex.status !== o.status || ex.ext_status !== o.extStatus || ex.total_vnd !== Math.round(o.totalVnd);
    db.prepare(`UPDATE com_orders SET status=?, ext_status=?, customer_name=CASE WHEN ?<>'' THEN ? ELSE customer_name END, address=CASE WHEN ?<>'' THEN ? ELSE address END,
                total_vnd=?, shipping_vnd=?, discount_vnd=?, raw=COALESCE(?, raw), return_reason=CASE WHEN ?<>'' THEN ? ELSE return_reason END, updated_at=? WHERE id=?`)
      .run(o.status, o.extStatus, o.customerName, o.customerName, o.address, o.address, Math.round(o.totalVnd), Math.round(o.shippingVnd), Math.round(o.discountVnd), raw,
        o.returnReason ?? '', o.returnReason ?? '', now(), ex.id);
    transitionStock(db, ex.id, !!ex.stock_applied, o.status, ref);
    return changed ? 'updated' : 'unchanged';
  })();
}

function transitionStock(db: Db, orderId: number, applied: boolean, status: string, ref: string): void {
  if (applied && !isActive(status)) applyOrderStock(db, orderId, 1, ref);
  else if (!applied && isActive(status)) applyOrderStock(db, orderId, -1, ref);
}

// ---------- đọc đơn ----------

interface OrderRow {
  id: number; channel_id: string; ext_id: string; status: string; ext_status: string; customer_name: string; phone: string; address: string; province: string;
  total_vnd: number; shipping_vnd: number; discount_vnd: number; payment_method: string; cod: number; note: string; return_reason: string; contact_id: number | null;
  ordered_at: string; updated_at: string; is_demo: number;
}

function toOrder(db: Db, r: OrderRow, items?: ComOrderItem[]): ComOrder {
  return {
    id: r.id,
    channelId: r.channel_id as ComChannelId,
    extId: r.ext_id,
    status: r.status as ComOrderStatus,
    extStatus: r.ext_status,
    customerName: r.customer_name,
    phone: r.phone,
    address: r.address,
    province: r.province,
    totalVnd: r.total_vnd,
    shippingVnd: r.shipping_vnd,
    discountVnd: r.discount_vnd,
    paymentMethod: r.payment_method,
    cod: !!r.cod,
    note: r.note,
    returnReason: r.return_reason,
    contactId: r.contact_id,
    orderedAt: r.ordered_at,
    updatedAt: r.updated_at,
    isDemo: !!r.is_demo,
    items:
      items ??
      (db.prepare('SELECT sku, ext_sku_id AS extSkuId, name, color, size, qty, price_vnd AS priceVnd FROM com_order_items WHERE order_id=? ORDER BY id').all(r.id) as ComOrderItem[]),
  };
}

export interface OrderQuery { channel?: string; status?: string; q?: string; from?: string; to?: string; limit?: number; offset?: number; contactId?: number }

export function listOrders(db: Db, p: OrderQuery): ComOrderList {
  const w: string[] = ['1=1'];
  const a: unknown[] = [];
  if (p.channel) { w.push('channel_id=?'); a.push(p.channel); }
  if (p.from) { w.push('ordered_at>=?'); a.push(p.from); }
  if (p.to) { w.push('ordered_at<?'); a.push(p.to); }
  if (p.contactId) { w.push('contact_id=?'); a.push(p.contactId); }
  const needle = (p.q ?? '').trim();
  if (needle) {
    const digits = needle.replace(/\D/g, '');
    const parts = ['ext_id LIKE ?', 'customer_name LIKE ?'];
    a.push(`%${needle}%`, `%${needle}%`);
    if (digits.length >= 3) { parts.push('phone_norm LIKE ?'); a.push(`%${crmNormPhone(digits)}%`); }
    w.push(`(${parts.join(' OR ')})`);
  }
  const base = w.join(' AND ');
  const countRows = db.prepare(`SELECT status, COUNT(*) AS n FROM com_orders WHERE ${base} GROUP BY status`).all(...a) as { status: ComOrderStatus; n: number }[];
  const counts = Object.fromEntries([['all', 0], ...COM_ORDER_STATUSES.map((s) => [s, 0])]) as ComOrderList['counts'];
  for (const r of countRows) { counts[r.status] = r.n; counts.all += r.n; }
  const sw = p.status ? `${base} AND status=?` : base;
  const sa = p.status ? [...a, p.status] : a;
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM com_orders WHERE ${sw}`).get(...sa) as { n: number }).n;
  const limit = Math.min(Math.max(p.limit ?? 50, 1), 500);
  const rows = db.prepare(`SELECT * FROM com_orders WHERE ${sw} ORDER BY ordered_at DESC, id DESC LIMIT ? OFFSET ?`).all(...sa, limit, Math.max(p.offset ?? 0, 0)) as OrderRow[];
  return { items: rows.map((r) => toOrder(db, r)), total, counts };
}

export function getOrder(db: Db, id: number): ComOrder {
  const r = db.prepare('SELECT * FROM com_orders WHERE id=?').get(id) as OrderRow | undefined;
  if (!r) throw new CommerceError('Không tìm thấy đơn.', 404);
  return toOrder(db, r);
}

/** Sửa tay ở app (đơn website / cửa hàng, hoặc ghi chú / lý do hoàn cho mọi kênh). Đổi trạng thái thì kho đi theo. */
export function patchOrder(db: Db, id: number, p: ComOrderPatch): ComOrder {
  return db.transaction(() => {
    const r = db.prepare('SELECT * FROM com_orders WHERE id=?').get(id) as (OrderRow & { stock_applied: number }) | undefined;
    if (!r) throw new CommerceError('Không tìm thấy đơn.', 404);
    if (p.status && p.status !== r.status) {
      db.prepare('UPDATE com_orders SET status=?, updated_at=? WHERE id=?').run(p.status, now(), id);
      transitionStock(db, id, !!r.stock_applied, p.status, `${r.is_demo ? 'demo:' : ''}${r.channel_id}:${r.ext_id}`);
    }
    if (p.note !== undefined) db.prepare('UPDATE com_orders SET note=?, updated_at=? WHERE id=?').run(p.note, now(), id);
    if (p.returnReason !== undefined) db.prepare('UPDATE com_orders SET return_reason=?, updated_at=? WHERE id=?').run(p.returnReason, now(), id);
    return getOrder(db, id);
  })();
}

/** Đơn của một số điện thoại (bot chăm sóc tra "đơn của chị tới đâu rồi"). */
export function ordersByPhone(db: Db, phone: string, limit = 5): ComOrder[] {
  const pn = crmNormPhone(phone);
  if (pn.length < 9) return [];
  const rows = db.prepare('SELECT * FROM com_orders WHERE phone_norm=? ORDER BY ordered_at DESC LIMIT ?').all(pn, limit) as OrderRow[];
  return rows.map((r) => toOrder(db, r));
}

// ---------- tồn kho ----------

function soldSince(db: Db, sinceIso: string): Map<string, number> {
  const rows = db
    .prepare(`SELECT i.sku, SUM(i.qty) AS n FROM com_order_items i JOIN com_orders o ON o.id=i.order_id
              WHERE i.sku<>'' AND o.ordered_at>=? AND o.status IN (${COM_ACTIVE_STATUSES.map(() => '?').join(',')}) GROUP BY i.sku`)
    .all(sinceIso, ...COM_ACTIVE_STATUSES) as { sku: string; n: number }[];
  return new Map(rows.map((r) => [r.sku, r.n]));
}

function toSku(r: SkuRow, sold14: number): ComSku {
  const perDay = sold14 / 14;
  return {
    sku: r.sku,
    productSlug: r.product_slug,
    productName: r.product_name,
    color: r.color,
    size: r.size,
    priceVnd: r.price_vnd,
    stock: r.stock,
    reorderPoint: r.reorder_point,
    sold14d: sold14,
    daysCover: perDay > 0 ? Math.round((r.stock / perDay) * 10) / 10 : null,
    active: !!r.active,
  };
}

export function listSkus(db: Db): ComSku[] {
  ensureCatalog(db);
  const sold = soldSince(db, new Date(Date.now() - 14 * 86400_000).toISOString());
  const rows = db.prepare('SELECT * FROM com_skus ORDER BY product_name, color, CAST(size AS INTEGER)').all() as SkuRow[];
  return rows.map((r) => toSku(r, sold.get(r.sku) ?? 0));
}

export function inventory(db: Db): ComInventoryRow[] {
  const skus = listSkus(db);
  const map = new Map<string, ComInventoryRow>();
  for (const s of skus) {
    const k = `${s.productSlug}|${s.color}`;
    let row = map.get(k);
    if (!row) { row = { productSlug: s.productSlug, productName: s.productName, color: s.color, priceVnd: s.priceVnd, cells: [], totalStock: 0, sold14d: 0 }; map.set(k, row); }
    row.cells.push(s);
    row.totalStock += s.stock;
    row.sold14d += s.sold14d;
  }
  return [...map.values()];
}

/** Sắp hết: dưới ngưỡng đặt lại, hoặc còn đủ bán dưới 7 ngày. */
export function lowStock(db: Db): ComSku[] {
  return listSkus(db)
    .filter((s) => s.active && (s.stock <= s.reorderPoint || (s.daysCover !== null && s.daysCover < 7)))
    .sort((a, b) => (a.daysCover ?? 999) - (b.daysCover ?? 999) || a.stock - b.stock);
}

export function adjustStock(db: Db, adj: ComStockAdjust): ComSku {
  return db.transaction(() => {
    const r = db.prepare('SELECT * FROM com_skus WHERE sku=?').get(adj.sku) as SkuRow | undefined;
    if (!r) throw new CommerceError('Không có SKU này.', 404);
    const delta = adj.set !== undefined ? adj.set - r.stock : (adj.delta ?? 0);
    if (delta) moveStock(db, r.sku, delta, adj.set !== undefined ? 'kiem-kho' : 'adjust', adj.reason);
    return listSkus(db).find((s) => s.sku === r.sku)!;
  })();
}

export function patchSku(db: Db, sku: string, p: { reorderPoint?: number; priceVnd?: number; active?: boolean }): ComSku {
  const r = db.prepare('SELECT sku FROM com_skus WHERE sku=?').get(sku);
  if (!r) throw new CommerceError('Không có SKU này.', 404);
  if (p.reorderPoint !== undefined) db.prepare('UPDATE com_skus SET reorder_point=?, updated_at=? WHERE sku=?').run(p.reorderPoint, now(), sku);
  if (p.priceVnd !== undefined) db.prepare('UPDATE com_skus SET price_vnd=?, updated_at=? WHERE sku=?').run(p.priceVnd, now(), sku);
  if (p.active !== undefined) db.prepare('UPDATE com_skus SET active=?, updated_at=? WHERE sku=?').run(p.active ? 1 : 0, now(), sku);
  return listSkus(db).find((s) => s.sku === sku)!;
}

/** Tồn của một mẫu theo size (bot trả lời "còn size 37 màu hồng không"). */
export function stockLookup(db: Db, query: string): ComSku[] {
  const t = fold(query);
  const size = t.match(/\b(3[4-9]|4[0-2])\b/)?.[1];
  return listSkus(db).filter((s) => s.active && (!size || s.size === size) && (t.length < 2 || fold(`${s.productName} ${s.color} ${s.sku}`).split(/\s+/).some((w) => w.length > 1 && t.includes(w))));
}

// ---------- tổng quan ----------

const VN_DAY = "date(ordered_at, '+7 hours')";

export function summary(db: Db): ComSummary {
  ensureCatalog(db);
  const act = COM_ACTIVE_STATUSES.map((s) => `'${s}'`).join(',');
  const todayVn = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const dayIso = (n: number) => new Date(Date.parse(`${todayVn}T00:00:00+07:00`) - n * 86400_000).toISOString();
  const agg = (from: string, to?: string) =>
    db.prepare(`SELECT COALESCE(SUM(total_vnd),0) AS revenue, COUNT(*) AS orders FROM com_orders WHERE status IN (${act}) AND ordered_at>=? ${to ? 'AND ordered_at<?' : ''}`)
      .get(...(to ? [from, to] : [from])) as { revenue: number; orders: number };
  const today = agg(dayIso(0));
  const d7 = agg(dayIso(6));
  const prev7 = agg(dayIso(13), dayIso(6));
  const d30 = agg(dayIso(29));
  const ret = db.prepare(`SELECT SUM(status='hoan-tra') AS r, SUM(status IN ('da-giao','hoan-tra')) AS d FROM com_orders WHERE ordered_at>=?`).get(dayIso(29)) as { r: number | null; d: number | null };

  const byStatus = Object.fromEntries(COM_ORDER_STATUSES.map((s) => [s, 0])) as Record<ComOrderStatus, number>;
  for (const r of db.prepare('SELECT status, COUNT(*) AS n FROM com_orders WHERE ordered_at>=? GROUP BY status').all(dayIso(29)) as { status: ComOrderStatus; n: number }[]) byStatus[r.status] = r.n;

  const dailyRows = db.prepare(`SELECT ${VN_DAY} AS day, channel_id, SUM(total_vnd) AS rev FROM com_orders WHERE status IN (${act}) AND ordered_at>=? GROUP BY day, channel_id`).all(dayIso(29)) as { day: string; channel_id: ComChannelId; rev: number }[];
  const daily: ComSummary['daily'] = [];
  for (let i = 29; i >= 0; i--) {
    const day = new Date(Date.parse(`${todayVn}T00:00:00Z`) - i * 86400_000).toISOString().slice(0, 10);
    // Kênh không có đơn trong ngày = 0 (thiếu khoá thì biểu đồ chồng bị đứt).
    const row: ComSummary['daily'][number] = { day, ...Object.fromEntries(COM_CHANNEL_IDS.map((c) => [c, 0])) };
    for (const r of dailyRows) if (r.day === day) row[r.channel_id] = r.rev;
    daily.push(row);
  }
  const byChannel = db.prepare(`SELECT channel_id AS channelId, COUNT(*) AS orders, SUM(total_vnd) AS revenue FROM com_orders WHERE status IN (${act}) AND ordered_at>=? GROUP BY channel_id ORDER BY revenue DESC`).all(dayIso(29)) as ComSummary['byChannel'];
  const items30 = `FROM com_order_items i JOIN com_orders o ON o.id=i.order_id WHERE o.status IN (${act}) AND o.ordered_at>=?`;
  const bySize = db.prepare(`SELECT i.size AS size, SUM(i.qty) AS qty ${items30} AND i.size<>'' GROUP BY i.size ORDER BY CAST(i.size AS INTEGER)`).all(dayIso(29)) as ComSummary['bySize'];
  const byColor = db.prepare(`SELECT i.color AS color, SUM(i.qty) AS qty ${items30} AND i.color<>'' GROUP BY i.color ORDER BY qty DESC`).all(dayIso(29)) as ComSummary['byColor'];
  const topProvinces = db.prepare(`SELECT province, COUNT(*) AS orders FROM com_orders WHERE status IN (${act}) AND ordered_at>=? AND province<>'' GROUP BY province ORDER BY orders DESC LIMIT 6`).all(dayIso(29)) as ComSummary['topProvinces'];
  const cust = db.prepare(`SELECT phone_norm, COUNT(*) AS n, MIN(ordered_at) AS first FROM com_orders WHERE phone_norm<>'' AND status IN (${act}) GROUP BY phone_norm`).all() as { phone_norm: string; n: number; first: string }[];
  const since30 = dayIso(29);
  return {
    today,
    d7: { ...d7, prevRevenue: prev7.revenue },
    d30: { ...d30, aov: d30.orders ? Math.round(d30.revenue / d30.orders) : 0, returnRate: ret.d ? Math.round(((ret.r ?? 0) / ret.d) * 1000) / 10 : 0 },
    pending: byStatus['cho-xac-nhan'] + byStatus['cho-lay-hang'],
    byStatus,
    daily,
    byChannel,
    bySize,
    byColor,
    lowStock: lowStock(db).slice(0, 8),
    topProvinces,
    repeatCustomers: cust.filter((c) => c.n > 1).length,
    newCustomers: cust.filter((c) => c.first >= since30).length,
    hasDemo: !!db.prepare('SELECT 1 FROM com_orders WHERE is_demo=1 LIMIT 1').get(),
    hasData: !!db.prepare('SELECT 1 FROM com_orders LIMIT 1').get(),
  };
}

// ---------- dữ liệu mẫu ----------

/** Xoá đơn mẫu, khách CRM mẫu và trả lại mọi biến động kho do dữ liệu mẫu gây ra. */
export function clearDemo(db: Db): { orders: number; contacts: number } {
  return db.transaction(() => {
    const moves = db.prepare("SELECT sku, SUM(delta) AS d FROM com_stock_moves WHERE ref LIKE 'demo%' GROUP BY sku").all() as { sku: string; d: number }[];
    for (const m of moves) db.prepare('UPDATE com_skus SET stock = MAX(0, stock - ?) WHERE sku=?').run(m.d, m.sku);
    db.prepare("DELETE FROM com_stock_moves WHERE ref LIKE 'demo%'").run();
    const orders = db.prepare('DELETE FROM com_orders WHERE is_demo=1').run().changes;
    db.prepare("DELETE FROM crm_activities WHERE contact_id IN (SELECT id FROM crm_contacts WHERE external_id LIKE 'bw-demo-%')").run();
    const contacts = db.prepare("DELETE FROM crm_contacts WHERE external_id LIKE 'bw-demo-%'").run().changes;
    return { orders, contacts };
  })();
}
