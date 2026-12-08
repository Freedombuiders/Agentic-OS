// [BW] Dữ liệu mẫu để xem màn Bán hàng khi chưa nối sàn: 60 ngày đơn German Trainer trên các kênh.
// Số điện thoại mẫu bắt đầu bằng 0000 (không phải số thật) để không bao giờ nhắn nhầm người thật. Xoá bằng clearDemo().
import type Database from 'better-sqlite3';
import { COM_ACTIVE_STATUSES, type ComChannelId, type ComOrderStatus } from '@aios/shared';
import { clearDemo, ensureCatalog, upsertOrder, type NormalizedOrder } from './repo.js';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickW<T>(r: () => number, items: Array<[T, number]>): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of items) { x -= w; if (x <= 0) return v; }
  return items[items.length - 1]![0];
}

const HO = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô', 'Dương', 'Lý'];
const DEM = ['Thị', 'Ngọc', 'Thu', 'Phương', 'Minh', 'Thanh', 'Khánh', 'Hải', 'Bảo', 'Diệu'];
const TEN = ['Linh', 'Mai', 'Hà', 'Trang', 'Hương', 'Anh', 'Ngân', 'Thảo', 'Vy', 'Quyên', 'Nhung', 'Yến', 'Hằng', 'Chi', 'My', 'Uyên', 'Giang', 'Oanh', 'Tâm', 'Hiền'];
const PROVINCES: Array<[string, number]> = [['Hà Nội', 30], ['TP. Hồ Chí Minh', 28], ['Đà Nẵng', 6], ['Hải Phòng', 6], ['Bình Dương', 5], ['Đồng Nai', 4], ['Cần Thơ', 4], ['Quảng Ninh', 4], ['Nghệ An', 3], ['Khánh Hòa', 3], ['Thanh Hóa', 3], ['Bắc Ninh', 4]];
const STREETS = ['Nguyễn Trãi', 'Lê Văn Lương', 'Cầu Giấy', 'Trần Duy Hưng', 'Điện Biên Phủ', 'Lý Thường Kiệt', 'Nguyễn Văn Linh', 'Hai Bà Trưng', 'Phan Đăng Lưu', 'Võ Văn Tần'];
const CHANNELS: Array<[ComChannelId, number]> = [['tiktokshop', 44], ['shopee', 30], ['lazada', 7], ['website', 8], ['facebook', 6], ['pos', 5]];
const SIZES: Array<[string, number]> = [['35', 6], ['36', 20], ['37', 30], ['38', 24], ['39', 13], ['40', 7]];
const COLORS: Array<[{ code: string; name: string }, number]> = [[{ code: 'BE', name: 'Be' }, 55], [{ code: 'HONG', name: 'Hồng' }, 45]];
const RETURN_REASONS = ['Đổi size lần đầu (Fit Guarantee)', 'Không vừa form, đổi size', 'Khách đổi ý trong 7 ngày'];
const EXT_STATUS: Record<ComChannelId, Record<ComOrderStatus, string>> = {
  tiktokshop: { 'cho-xac-nhan': 'UNPAID', 'cho-lay-hang': 'AWAITING_SHIPMENT', 'dang-giao': 'IN_TRANSIT', 'da-giao': 'COMPLETED', 'hoan-tra': 'RETURNED', huy: 'CANCELLED' },
  shopee: { 'cho-xac-nhan': 'UNPAID', 'cho-lay-hang': 'READY_TO_SHIP', 'dang-giao': 'SHIPPED', 'da-giao': 'COMPLETED', 'hoan-tra': 'TO_RETURN', huy: 'CANCELLED' },
  lazada: { 'cho-xac-nhan': 'pending', 'cho-lay-hang': 'ready_to_ship', 'dang-giao': 'shipped', 'da-giao': 'delivered', 'hoan-tra': 'returned', huy: 'canceled' },
  website: { 'cho-xac-nhan': 'Mới', 'cho-lay-hang': 'Đã xác nhận', 'dang-giao': 'Đang giao', 'da-giao': 'Đã giao', 'hoan-tra': 'Hoàn', huy: 'Huỷ' },
  facebook: { 'cho-xac-nhan': 'Mới', 'cho-lay-hang': 'Đã xác nhận', 'dang-giao': 'Đang giao', 'da-giao': 'Đã giao', 'hoan-tra': 'Hoàn', huy: 'Huỷ' },
  pos: { 'cho-xac-nhan': 'Mới', 'cho-lay-hang': 'Đã xác nhận', 'dang-giao': 'Đang giao', 'da-giao': 'Đã nhận tại cửa hàng', 'hoan-tra': 'Hoàn', huy: 'Huỷ' },
};
/** Tồn kho cuối cùng sau dữ liệu mẫu: cố ý để Hồng 37 và Be 37 thấp để màn cảnh báo có việc. */
const TARGET_STOCK: Record<string, number> = {
  'GT-BE-35': 14, 'GT-BE-36': 34, 'GT-BE-37': 9, 'GT-BE-38': 41, 'GT-BE-39': 26, 'GT-BE-40': 12,
  'GT-HONG-35': 11, 'GT-HONG-36': 22, 'GT-HONG-37': 4, 'GT-HONG-38': 19, 'GT-HONG-39': 15, 'GT-HONG-40': 8,
};

export function seedDemo(db: Database.Database, days = 60): { orders: number } {
  ensureCatalog(db);
  clearDemo(db);
  const r = rng(20261208);
  const orders: NormalizedOrder[] = [];
  const customers: Array<{ name: string; phone: string; province: string; address: string }> = [];
  const nowMs = Date.now();
  let seq = 0;
  for (let d = days - 1; d >= 0; d--) {
    const dow = new Date(nowMs - d * 86400_000).getUTCDay();
    // Cuối tuần và các ngày gần đây bán nhiều hơn (đang tăng trưởng).
    const base = 9 + (days - d) * 0.18 + (dow === 0 || dow === 6 ? 5 : 0);
    const n = Math.max(3, Math.round(base + (r() - 0.5) * 8));
    for (let k = 0; k < n; k++) {
      const hour = Math.floor(pickW(r, [[9, 2], [12, 3], [15, 2], [20, 5], [22, 3]]) + r() * 2);
      const at = new Date(nowMs - d * 86400_000 - (d === 0 ? r() * 6 * 3600_000 : 0));
      const vnDay = new Date(at.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
      const orderedAt = d === 0 ? at.toISOString() : new Date(`${vnDay}T${String(Math.min(hour, 23)).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}:00+07:00`).toISOString();
      if (Date.parse(orderedAt) > nowMs) continue;
      const channelId = pickW(r, CHANNELS);
      let cust;
      if (customers.length > 20 && r() < 0.13) cust = customers[Math.floor(r() * customers.length)]!;
      else {
        const province = pickW(r, PROVINCES);
        cust = {
          name: `${HO[Math.floor(r() * HO.length)]} ${DEM[Math.floor(r() * DEM.length)]} ${TEN[Math.floor(r() * TEN.length)]}`,
          phone: `0000${String(100000 + Math.floor(r() * 899999))}`,
          province,
          address: `${1 + Math.floor(r() * 220)} ${STREETS[Math.floor(r() * STREETS.length)]}, ${province}`,
        };
        customers.push(cust);
      }
      const qtyPairs = r() < 0.1 ? 2 : 1;
      const items = [] as NormalizedOrder['items'];
      for (let q = 0; q < qtyPairs; q++) {
        const color = pickW(r, COLORS);
        const size = pickW(r, SIZES);
        items.push({ extSkuId: '', sellerSku: `GT-${color.code}-${size}`, name: 'Giày German Trainer nữ retro', variation: `${color.name}, ${size}`, qty: 1, priceVnd: 699000 });
      }
      let status: ComOrderStatus;
      const ageH = (nowMs - Date.parse(orderedAt)) / 3600_000;
      if (ageH < 8) status = pickW(r, [['cho-xac-nhan', 4], ['cho-lay-hang', 6]]);
      else if (ageH < 30) status = pickW(r, [['cho-lay-hang', 5], ['dang-giao', 5], ['huy', 0.4]]);
      else if (ageH < 96) status = pickW(r, [['dang-giao', 6], ['da-giao', 4], ['huy', 0.4]]);
      else status = pickW(r, [['da-giao', 90], ['hoan-tra', 5], ['huy', 5]]);
      const shipping = channelId === 'pos' ? 0 : pickW(r, [[0, 5], [20000, 3], [30000, 2]]);
      const goods = items.reduce((s, it) => s + it.priceVnd * it.qty, 0);
      seq++;
      const prefix = { tiktokshop: '5779', shopee: '2612', lazada: '4401', website: 'BW', facebook: 'FB', pos: 'CH' }[channelId];
      orders.push({
        channelId,
        extId: `${prefix}${String(seq).padStart(6, '0')}`,
        extStatus: EXT_STATUS[channelId][status],
        status,
        customerName: cust.name,
        phone: cust.phone,
        address: cust.address,
        province: cust.province,
        totalVnd: goods + shipping,
        shippingVnd: shipping,
        discountVnd: 0,
        paymentMethod: channelId === 'pos' ? 'Tiền mặt' : r() < 0.62 ? 'COD' : 'Ví / thẻ',
        cod: channelId !== 'pos' && r() < 0.62,
        returnReason: status === 'hoan-tra' ? RETURN_REASONS[Math.floor(r() * RETURN_REASONS.length)] : '',
        orderedAt,
        items,
      });
    }
  }
  // Tồn đầu kỳ = tồn mục tiêu + số đôi các đơn còn hiệu lực sẽ trừ, để sau khi ghi đơn kho đúng bằng TARGET_STOCK.
  const willTake = new Map<string, number>();
  for (const o of orders) if ((COM_ACTIVE_STATUSES as string[]).includes(o.status)) for (const it of o.items) willTake.set(it.sellerSku, (willTake.get(it.sellerSku) ?? 0) + it.qty);
  db.transaction(() => {
    for (const [sku, target] of Object.entries(TARGET_STOCK)) {
      const cur = (db.prepare('SELECT stock FROM com_skus WHERE sku=?').get(sku) as { stock: number } | undefined)?.stock;
      if (cur === undefined) continue;
      const delta = target + (willTake.get(sku) ?? 0);
      db.prepare('UPDATE com_skus SET stock = stock + ? WHERE sku=?').run(delta, sku);
      db.prepare("INSERT INTO com_stock_moves (sku, delta, reason, ref) VALUES (?, ?, 'import', 'demo:nhap-kho')").run(sku, delta);
    }
    for (const o of orders) upsertOrder(db, o, { demo: true });
  })();
  return { orders: orders.length };
}

/**
 * [BW] Đơn mẫu được sinh theo giờ lúc nạp, nên sang ngày mới thì "hôm nay" về 0 và màn demo trống.
 * Gọi trước khi đọc tổng quan: nếu shop CHỈ có đơn mẫu (chưa có đơn thật nào) và đơn mẫu mới nhất đã sang ngày cũ
 * (giờ VN), nạp lại bộ mẫu cho khớp ngày hôm nay. Có đơn thật thì không bao giờ đụng tới.
 */
export function refreshDemoIfStale(db: Database.Database): boolean {
  const r = db.prepare('SELECT SUM(is_demo=0) AS real, MAX(CASE WHEN is_demo=1 THEN ordered_at END) AS last FROM com_orders').get() as { real: number | null; last: string | null };
  if (!r.last || (r.real ?? 0) > 0) return false;
  const vnDay = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
  if (vnDay(Date.parse(r.last)) >= vnDay(Date.now())) return false;
  seedDemo(db);
  return true;
}
