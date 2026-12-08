// [BW] Nhập đơn từ file CSV xuất ở Shopee / TikTok Shop / Lazada / Pancake / Sapo… Tự dò cột theo tên tiếng Việt
// hoặc tiếng Anh; một đơn nhiều dòng hàng thì gom theo mã đơn. Dùng khi chưa có khoá API sàn.
import type Database from 'better-sqlite3';
import type { ComChannelId, ComCsvResult, ComOrderStatus } from '@aios/shared';
import { fold, upsertOrder, type NormalizedOrder } from './repo.js';

/** Tách CSV (dấu phẩy, chấm phẩy hoặc tab; ô có ngoặc kép, xuống dòng trong ô). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.slice(0, src.indexOf('\n') >= 0 ? src.indexOf('\n') : src.length);
  const delim = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** Tên cột có thể gặp (đã bỏ dấu, chữ thường). Khớp chính xác trước, chứa sau. */
const COLS: Record<string, string[]> = {
  extId: ['ma don hang', 'order id', 'order_sn', 'ma don', 'order number', 'order no', 'id don hang', 'orderid'],
  status: ['trang thai don hang', 'order status', 'trang thai', 'status'],
  orderedAt: ['ngay dat hang', 'created time', 'thoi gian tao don hang', 'order creation date', 'ngay tao', 'created at', 'order date', 'thoi gian dat hang'],
  customerName: ['ten nguoi nhan', 'recipient', 'nguoi nhan', 'ten khach hang', 'buyer username', 'customer name', 'khach hang', 'buyer'],
  phone: ['so dien thoai', 'phone #', 'phone', 'sdt', 'so dt', 'dien thoai', 'recipient phone'],
  address: ['dia chi nhan hang', 'detail address', 'dia chi', 'address', 'shipping address'],
  province: ['tinh/thanh pho', 'province', 'tinh thanh', 'tinh', 'city', 'thanh pho'],
  sellerSku: ['sku phan loai hang', 'seller sku', 'sku', 'ma sku', 'sku code'],
  extSkuId: ['sku id', 'model id', 'ma phan loai'],
  name: ['ten san pham', 'product name', 'san pham', 'item name', 'ten hang'],
  variation: ['ten phan loai hang', 'variation', 'phan loai', 'variation name', 'thuoc tinh'],
  qty: ['so luong', 'quantity', 'sl', 'qty'],
  price: ['gia uu dai', 'sku unit original price', 'don gia', 'gia ban', 'unit price', 'price', 'gia'],
  total: ['tong gia tri don hang (vnd)', 'order amount', 'tong tien', 'tong thanh toan', 'tong cong', 'total amount', 'grand total', 'thanh tien'],
  shipping: ['phi van chuyen', 'shipping fee', 'phi ship', 'phi giao hang'],
  payment: ['phuong thuc thanh toan', 'payment method', 'thanh toan'],
  note: ['ghi chu', 'note', 'buyer message', 'loi nhan'],
};

function pickColumns(header: string[]): Record<string, number | null> {
  const h = header.map((x) => fold(x).replace(/\s+/g, ' '));
  const out: Record<string, number | null> = {};
  const used = new Set<number>();
  for (const [key, names] of Object.entries(COLS)) {
    let idx = -1;
    for (const n of names) { idx = h.findIndex((x, i) => !used.has(i) && x === n); if (idx >= 0) break; }
    if (idx < 0) for (const n of names) { idx = h.findIndex((x, i) => !used.has(i) && x.includes(n)); if (idx >= 0) break; }
    out[key] = idx >= 0 ? idx : null;
    if (idx >= 0) used.add(idx);
  }
  return out;
}

export function parseMoney(s: string): number {
  const t = (s ?? '').replace(/[^\d.,-]/g, '');
  if (!t) return 0;
  // "699.000" / "699,000" = nghìn; "699000.00" = thập phân.
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) return Number(t.replace(/[.,]/g, ''));
  return Math.round(Number(t.replace(/,/g, '')) || 0);
}

/** Ngày giờ trong file (giờ Việt Nam) → ISO UTC. */
export function parseVnDate(s: string): string | null {
  const t = (s ?? '').trim();
  if (!t) return null;
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(`${m[1]}-${m[2]}-${m[3]}T${(m[4] ?? '0').padStart(2, '0')}:${m[5] ?? '00'}:${m[6] ?? '00'}+07:00`).toISOString();
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(`${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}T${(m[4] ?? '0').padStart(2, '0')}:${m[5] ?? '00'}:${m[6] ?? '00'}+07:00`).toISOString();
  const d = Date.parse(t);
  return Number.isNaN(d) ? null : new Date(d).toISOString();
}

/** Chữ trạng thái của sàn / phần mềm bán hàng → trạng thái chung. */
export function mapStatusText(s: string): ComOrderStatus {
  const t = fold(s);
  if (/huy|cancel/.test(t)) return 'huy';
  if (/tra hang|hoan tien|hoan hang|return|refund|doi tra/.test(t)) return 'hoan-tra';
  if (/da giao|hoan thanh|thanh cong|completed|delivered|da nhan/.test(t)) return 'da-giao';
  if (/hoan/.test(t)) return 'hoan-tra';
  if (/dang giao|van chuyen|shipped|in transit|shipping|da gui/.test(t)) return 'dang-giao';
  if (/cho lay|to ship|ready to ship|awaiting collection|cho giao|dong goi|processed|da xac nhan/.test(t)) return 'cho-lay-hang';
  return 'cho-xac-nhan';
}

export function importCsv(db: Database.Database, channelId: ComChannelId, csv: string): ComCsvResult {
  const rows = parseCsv(csv);
  if (rows.length < 2) return { rows: 0, orders: 0, created: 0, updated: 0, skipped: [{ row: 1, reason: 'File không có dòng dữ liệu.' }], columns: {} };
  const header = rows[0]!;
  const col = pickColumns(header);
  const columns = Object.fromEntries(Object.entries(col).map(([k, i]) => [k, i === null ? null : header[i]!.trim()]));
  const skipped: ComCsvResult['skipped'] = [];
  if (col.extId === null) return { rows: rows.length - 1, orders: 0, created: 0, updated: 0, skipped: [{ row: 1, reason: 'Không thấy cột mã đơn (Mã đơn hàng / Order ID).' }], columns };
  const get = (r: string[], k: string) => (col[k] === null || col[k] === undefined ? '' : (r[col[k]!] ?? '').trim());

  const orders = new Map<string, NormalizedOrder>();
  rows.slice(1).forEach((r, i) => {
    const extId = get(r, 'extId');
    if (!extId) { skipped.push({ row: i + 2, reason: 'Thiếu mã đơn.' }); return; }
    let o = orders.get(extId);
    if (!o) {
      const at = parseVnDate(get(r, 'orderedAt'));
      if (!at) { skipped.push({ row: i + 2, reason: 'Không đọc được ngày đặt.' }); return; }
      const statusText = get(r, 'status');
      const pay = get(r, 'payment');
      o = {
        channelId,
        extId,
        extStatus: statusText,
        status: mapStatusText(statusText),
        customerName: get(r, 'customerName'),
        phone: get(r, 'phone'),
        address: get(r, 'address'),
        province: get(r, 'province'),
        totalVnd: parseMoney(get(r, 'total')),
        shippingVnd: parseMoney(get(r, 'shipping')),
        discountVnd: 0,
        paymentMethod: pay,
        cod: /cod|nhan hang|khi nhan/.test(fold(pay)),
        note: get(r, 'note'),
        orderedAt: at,
        items: [],
      };
      orders.set(extId, o);
    }
    const name = get(r, 'name');
    if (name || get(r, 'sellerSku')) {
      o.items.push({ extSkuId: get(r, 'extSkuId'), sellerSku: get(r, 'sellerSku'), name, variation: get(r, 'variation'), qty: Math.max(1, parseMoney(get(r, 'qty')) || 1), priceVnd: parseMoney(get(r, 'price')) });
    }
  });
  let created = 0;
  let updated = 0;
  for (const o of orders.values()) {
    if (!o.totalVnd) o.totalVnd = o.items.reduce((s, it) => s + it.qty * it.priceVnd, 0) + o.shippingVnd;
    try {
      const res = upsertOrder(db, o);
      if (res === 'created') created++;
      else if (res === 'updated') updated++;
    } catch (e) {
      skipped.push({ row: 0, reason: `Đơn ${o.extId}: ${e instanceof Error ? e.message : String(e)}` });
    }
  }
  return { rows: rows.length - 1, orders: orders.size, created, updated, skipped: skipped.slice(0, 50), columns };
}
