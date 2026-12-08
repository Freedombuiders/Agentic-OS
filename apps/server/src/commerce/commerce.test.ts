import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { importCsv, mapStatusText, parseCsv, parseMoney, parseVnDate } from './csv.js';
import { refreshDemoIfStale, seedDemo } from './demo.js';
import { clearDemo, ensureCatalog, getOrder, inventory, listOrders, ordersByPhone, patchOrder, resolveSku, stockLookup, summary, upsertOrder, type NormalizedOrder } from './repo.js';
import { lazadaDate, lazadaSign } from './adapters/lazada.js';
import { parseJsonSafe } from './adapters/types.js';
import { tiktokSign } from './adapters/tiktok.js';

function freshDb() {
  const db = openDb(':memory:');
  ensureCatalog(db);
  db.prepare("UPDATE com_skus SET stock=10").run();
  return db;
}

const order = (over: Partial<NormalizedOrder> = {}): NormalizedOrder => ({
  channelId: 'shopee',
  extId: 'SP001',
  extStatus: 'READY_TO_SHIP',
  status: 'cho-lay-hang',
  customerName: 'Nguyễn Thu Hà',
  phone: '+84 912 345 678',
  address: '12 Cầu Giấy, Hà Nội',
  province: 'Hà Nội',
  totalVnd: 699000,
  shippingVnd: 0,
  discountVnd: 0,
  paymentMethod: 'COD',
  cod: true,
  orderedAt: new Date().toISOString(),
  items: [{ extSkuId: '111:222', sellerSku: '', name: 'Giày German Trainer nữ retro', variation: 'Hồng, 37', qty: 1, priceVnd: 699000 }],
  ...over,
});

const stockOf = (db: ReturnType<typeof freshDb>, sku: string) => (db.prepare('SELECT stock FROM com_skus WHERE sku=?').get(sku) as { stock: number }).stock;

describe('commerce', () => {
  it('khớp SKU theo tên + màu + size và nhớ mã sàn', () => {
    const db = freshDb();
    expect(resolveSku(db, 'shopee', { extSkuId: 'x1', sellerSku: '', name: 'German Trainer retro', variation: 'Be, size 38' }).sku).toBe('GT-BE-38');
    expect(resolveSku(db, 'shopee', { extSkuId: 'x1', sellerSku: '', name: '', variation: '' }).sku).toBe('GT-BE-38');
    expect(resolveSku(db, 'shopee', { extSkuId: '', sellerSku: 'gt-hong-36', name: '', variation: '' }).sku).toBe('GT-HONG-36');
  });

  it('trừ kho khi có đơn, hoàn kho khi huỷ, không trừ hai lần', () => {
    const db = freshDb();
    expect(upsertOrder(db, order())).toBe('created');
    expect(stockOf(db, 'GT-HONG-37')).toBe(9);
    expect(upsertOrder(db, order())).toBe('unchanged');
    expect(stockOf(db, 'GT-HONG-37')).toBe(9);
    expect(upsertOrder(db, order({ status: 'huy', extStatus: 'CANCELLED' }))).toBe('updated');
    expect(stockOf(db, 'GT-HONG-37')).toBe(10);
    const id = listOrders(db, {}).items[0]!.id;
    patchOrder(db, id, { status: 'cho-lay-hang' });
    expect(stockOf(db, 'GT-HONG-37')).toBe(9);
  });

  it('gom khách về CRM theo số điện thoại, số bị che thì bỏ qua', () => {
    const db = freshDb();
    upsertOrder(db, order());
    upsertOrder(db, order({ extId: 'SP002', channelId: 'tiktokshop' }));
    upsertOrder(db, order({ extId: 'SP003', phone: '(+84)91*****78' }));
    const contacts = db.prepare('SELECT * FROM crm_contacts').all() as { phone_norm: string; lifecycle: string }[];
    expect(contacts).toHaveLength(1);
    expect(contacts[0]!.phone_norm).toBe('0912345678');
    expect(contacts[0]!.lifecycle).toBe('khach-hang');
    expect(ordersByPhone(db, '0912 345 678')).toHaveLength(2);
    expect(getOrder(db, listOrders(db, { q: 'SP003' }).items[0]!.id).contactId).toBeNull();
  });

  it('đọc CSV xuất từ Shopee (nhiều dòng một đơn, số kiểu Việt)', () => {
    const db = freshDb();
    const csv = '﻿Mã đơn hàng;Trạng Thái Đơn Hàng;Ngày đặt hàng;Tên Người nhận;Số điện thoại;Tỉnh/Thành phố;Tên sản phẩm;Tên phân loại hàng;Số lượng;Giá ưu đãi;Tổng giá trị đơn hàng (VND)\n'
      + '2612A;Hoàn thành;01/12/2026 20:15;Lê Mai;0987654321;TP. Hồ Chí Minh;German Trainer nữ retro;Be,37;1;699.000;1.398.000\n'
      + '2612A;Hoàn thành;01/12/2026 20:15;Lê Mai;0987654321;TP. Hồ Chí Minh;German Trainer nữ retro;Hồng,38;1;699.000;1.398.000\n'
      + '2612B;Đã hủy;02/12/2026 09:00;Trần Vy;0901112223;Hà Nội;German Trainer nữ retro;Be,36;1;699.000;699.000\n';
    const res = importCsv(db, 'shopee', csv);
    expect(res.orders).toBe(2);
    expect(res.created).toBe(2);
    const a = listOrders(db, { q: '2612A' }).items[0]!;
    expect(a.status).toBe('da-giao');
    expect(a.totalVnd).toBe(1398000);
    expect(a.items.map((i) => i.sku).sort()).toEqual(['GT-BE-37', 'GT-HONG-38']);
    expect(a.orderedAt).toBe('2026-12-01T13:15:00.000Z');
    expect(stockOf(db, 'GT-BE-36')).toBe(10);
  });

  it('các hàm đọc chữ', () => {
    expect(parseMoney('699.000')).toBe(699000);
    expect(parseMoney('1,398,000')).toBe(1398000);
    expect(parseMoney('699000.00')).toBe(699000);
    expect(parseVnDate('2026-12-01 08:00')).toBe('2026-12-01T01:00:00.000Z');
    expect(mapStatusText('Chờ lấy hàng')).toBe('cho-lay-hang');
    expect(mapStatusText('Người mua đã hủy')).toBe('huy');
    expect(mapStatusText('Trả hàng/Hoàn tiền')).toBe('hoan-tra');
    expect(parseCsv('a,"b,c"\n1,"x ""y"""').at(1)).toEqual(['1', 'x "y"']);
  });

  it('dữ liệu mẫu: kho về đúng mục tiêu, xoá sạch được', () => {
    const db = openDb(':memory:');
    const { orders } = seedDemo(db, 30);
    expect(orders).toBeGreaterThan(200);
    const s = summary(db);
    expect(s.hasDemo).toBe(true);
    expect(s.d30.revenue).toBeGreaterThan(0);
    expect(stockOf(db as never, 'GT-HONG-37')).toBe(4);
    expect(s.lowStock.some((x) => x.sku === 'GT-HONG-37')).toBe(true);
    expect(inventory(db)).toHaveLength(2);
    expect(stockLookup(db, 'hồng 37')[0]?.sku).toBe('GT-HONG-37');
    clearDemo(db);
    expect(summary(db).hasData).toBe(false);
    expect(stockOf(db as never, 'GT-HONG-37')).toBe(0);
    expect((db.prepare('SELECT COUNT(*) AS n FROM crm_contacts').get() as { n: number }).n).toBe(0);
  });

  it('[BW] đơn mẫu cũ ngày được nạp lại cho khớp hôm nay; có đơn thật thì không đụng', () => {
    const db = openDb(':memory:');
    seedDemo(db, 10);
    expect(refreshDemoIfStale(db)).toBe(false);
    // Giả như bộ mẫu nạp từ hôm qua: hôm nay không còn đơn nào.
    db.prepare("UPDATE com_orders SET ordered_at = strftime('%Y-%m-%dT%H:%M:%fZ', ordered_at, '-1 day')").run();
    expect(summary(db).today.orders).toBe(0);
    expect(refreshDemoIfStale(db)).toBe(true);
    expect(summary(db).today.orders).toBeGreaterThan(0);
    db.prepare("UPDATE com_orders SET ordered_at = strftime('%Y-%m-%dT%H:%M:%fZ', ordered_at, '-1 day')").run();
    upsertOrder(db, order({ extId: 'REAL1', orderedAt: '2026-01-01T03:00:00.000Z' }));
    expect(refreshDemoIfStale(db)).toBe(false);
  });

  it('chữ ký sàn ổn định', () => {
    expect(tiktokSign('/order/202309/orders/search', { app_key: 'k', timestamp: '1', access_token: 'x', sign: 'y' }, '{"a":1}', 's')).toMatch(/^[0-9a-f]{64}$/);
    expect(lazadaSign('/orders/get', { b: '2', a: '1' }, 's')).toMatch(/^[0-9A-F]{64}$/);
    // [BW] Lazada bỏ tham số rỗng khỏi chuỗi ký.
    expect(lazadaSign('/orders/get', { a: '1', b: '2', c: '' }, 's')).toBe(lazadaSign('/orders/get', { a: '1', b: '2' }, 's'));
  });

  it('[BW] ngày giờ Lazada và mã số dài trong JSON', () => {
    expect(lazadaDate('2026-12-07 10:30:00 +0800')).toBe('2026-12-07T02:30:00.000Z');
    expect(lazadaDate('2026-12-07 10:30:00')).toBe('2026-12-07T03:30:00.000Z');
    expect(lazadaDate('1765075800000')).toBe(new Date(1765075800000).toISOString());
    const j = parseJsonSafe('{"order_id":3021987654321098765,"price":"699000.00","ids":[9007199254740993],"note":"mã 1234567890123456789"}');
    expect(j.order_id).toBe('3021987654321098765');
    expect(j.ids).toEqual(['9007199254740993']);
    expect(j.note).toBe('mã 1234567890123456789');
    expect(j.price).toBe('699000.00');
  });
});
