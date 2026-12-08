// Lenxy SMP — kiểm công thức tính tiền và 5 bất biến ở 04-business-rules.md mục 9.
// Đây là lát cắt tiền: mỗi con số dưới đây đều tính tay theo đúng thứ tự trong tài liệu,
// không lấy ngược từ kết quả hàm ra. Sai một đồng ở đây là mất tiền thật ngoài quầy.
import { describe, expect, it } from 'vitest';
import { spaComputeTotals, spaDebtBucket, spaDeriveStatus, spaLineAmount } from '@aios/shared';
import { openDb } from '../../../db.js';
import { assertMoneySane, assertNoMismatch, SpaOrderError } from './money.js';
import { spaCheckInvariants } from './invariants.js';
import * as repo from './repo.js';

type L = { kind: 'dich_vu' | 'san_pham' | 'goi_lieu_trinh' | 'the_tra_truoc' | 'tru_buoi'; unit_price: number; qty: number; discount?: number };
const dv = (unit_price: number, qty = 1, discount = 0): L => ({ kind: 'dich_vu', unit_price, qty, discount });
const sp = (unit_price: number, qty = 1, discount = 0): L => ({ kind: 'san_pham', unit_price, qty, discount });

describe('spaComputeTotals — tổ hợp giảm giá / phụ thu / VAT', () => {
  it('1. đơn trơn: không giảm, không phụ thu, không VAT', () => {
    const t = spaComputeTotals({ lines: [dv(1_500_000)] });
    expect(t.subtotal).toBe(1_500_000);
    expect(t.discount).toBe(0);
    expect(t.total).toBe(1_500_000);
    expect(t.status).toBe('cho_thanh_toan');
  });

  it('2. giảm giá theo số tiền', () => {
    const t = spaComputeTotals({ lines: [dv(1_500_000, 2)], discount_amount: 300_000 });
    expect(t.subtotal).toBe(3_000_000);
    expect(t.discount).toBe(300_000);
    expect(t.after_discount).toBe(2_700_000);
    expect(t.total).toBe(2_700_000);
  });

  it('3. giảm giá theo phần trăm có phần lẻ: round(333.333 × 7%) = 23.333', () => {
    const t = spaComputeTotals({ lines: [dv(333_333)], discount_percent: 7 });
    expect(t.discount).toBe(23_333);
    expect(t.total).toBe(310_000);
  });

  it('4. gửi cả hai kiểu giảm: lấy max(discount_amount, round(subtotal × %))', () => {
    // 150.000đ tiền mặt so với 10% của 1.000.000 = 100.000 → lấy 150.000.
    const t = spaComputeTotals({ lines: [dv(1_000_000)], discount_amount: 150_000, discount_percent: 10 });
    expect(t.discount).toBe(150_000);
    expect(t.total).toBe(850_000);
    // Đổi chiều: 20% = 200.000 lớn hơn 150.000 → lấy phần trăm.
    const u = spaComputeTotals({ lines: [dv(1_000_000)], discount_amount: 150_000, discount_percent: 20 });
    expect(u.discount).toBe(200_000);
    expect(u.total).toBe(800_000);
  });

  it('5. chỉ phụ thu 5%: tính trên after_discount', () => {
    const t = spaComputeTotals({ lines: [dv(2_000_000)], service_charge_percent: 5 });
    expect(t.service_charge).toBe(100_000);
    expect(t.vat).toBe(0);
    expect(t.total).toBe(2_100_000);
  });

  it('6. chỉ VAT 8%', () => {
    const t = spaComputeTotals({ lines: [sp(450_000, 2)], vat_percent: 8 });
    expect(t.subtotal).toBe(900_000);
    expect(t.vat).toBe(72_000);
    expect(t.total).toBe(972_000);
  });

  it('7. phụ thu rồi mới VAT: VAT tính trên (after_discount + service_charge)', () => {
    const t = spaComputeTotals({ lines: [dv(1_000_000)], service_charge_percent: 5, vat_percent: 10 });
    expect(t.service_charge).toBe(50_000);
    // 10% của 1.050.000 = 105.000, KHÔNG phải 10% của 1.000.000.
    expect(t.vat).toBe(105_000);
    expect(t.total).toBe(1_155_000);
  });

  it('8. đủ bộ: giảm dòng + giảm đơn % + phụ thu + VAT', () => {
    const t = spaComputeTotals({
      lines: [dv(1_000_000, 3, 50_000), sp(333_333)],
      discount_amount: 200_000,
      discount_percent: 7,
      service_charge_percent: 5,
      vat_percent: 8,
    });
    expect(t.lineAmounts).toEqual([2_950_000, 333_333]);
    expect(t.subtotal).toBe(3_283_333);
    expect(t.discount).toBe(229_833); // max(200.000, round(3.283.333 × 7%))
    expect(t.after_discount).toBe(3_053_500);
    expect(t.service_charge).toBe(152_675);
    expect(t.vat).toBe(256_494);
    expect(t.total).toBe(3_462_669);
  });

  it('9. giảm giá từng dòng trừ trước khi cộng subtotal', () => {
    const t = spaComputeTotals({ lines: [dv(1_200_000, 1, 200_000), sp(99_000, 3, 7_000)] });
    expect(t.lineAmounts).toEqual([1_000_000, 290_000]);
    expect(t.subtotal).toBe(1_290_000);
  });

  it('10. số lượng lẻ + phần trăm lẻ: làm tròn nửa lên ở từng bước', () => {
    const t = spaComputeTotals({ lines: [sp(250_000, 2.5)], discount_percent: 3.5, vat_percent: 10 });
    expect(t.subtotal).toBe(625_000);
    expect(t.discount).toBe(21_875);
    expect(t.after_discount).toBe(603_125);
    expect(t.vat).toBe(60_313); // round(60.312,5) = 60.313, nửa lên
    expect(t.total).toBe(663_438);
  });

  it('11. đơn chỉ gồm dòng trừ buổi: kind = tru_buoi, total = 0, coi như đã thanh toán', () => {
    const t = spaComputeTotals({ lines: [{ kind: 'tru_buoi', unit_price: 0, qty: 1 }, { kind: 'tru_buoi', unit_price: 0, qty: 1 }] });
    expect(t.lineAmounts).toEqual([0, 0]);
    expect(t.total).toBe(0);
    expect(t.kind).toBe('tru_buoi');
    expect(t.status).toBe('da_thanh_toan');
  });

  it('12. dòng trừ buổi lẫn trong đơn bán vẫn 0đ và không kéo đơn thành tru_buoi', () => {
    const t = spaComputeTotals({ lines: [dv(500_000), { kind: 'tru_buoi', unit_price: 999_000, qty: 2 }] });
    expect(spaLineAmount({ kind: 'tru_buoi', unit_price: 999_000, qty: 2 })).toBe(0);
    expect(t.subtotal).toBe(500_000);
    expect(t.kind).toBe('ban');
  });

  it('13. trạng thái suy ra từ tiền, thu thừa sinh tiền thối chứ không sinh nợ âm', () => {
    const base = { lines: [dv(1_000_000)] };
    expect(spaComputeTotals(base).status).toBe('cho_thanh_toan');
    const part = spaComputeTotals({ ...base, payments: [{ amount: 400_000 }] });
    expect(part.status).toBe('ghi_no');
    expect(part.debt).toBe(600_000);
    const full = spaComputeTotals({ ...base, payments: [{ amount: 1_000_000 }] });
    expect(full.status).toBe('da_thanh_toan');
    expect(full.debt).toBe(0);
    const over = spaComputeTotals({ ...base, payments: [{ amount: 1_200_000 }] });
    expect(over.debt).toBe(0);
    expect(over.change).toBe(200_000);
    expect(spaDeriveStatus(0, 0)).toBe('da_thanh_toan');
  });

  it('14. hoàn tiền là phiếu thu âm: đơn đã thanh toán quay lại ghi nợ', () => {
    const t = spaComputeTotals({ lines: [dv(2_000_000)], payments: [{ amount: 2_000_000 }, { amount: -500_000 }] });
    expect(t.paid).toBe(1_500_000);
    expect(t.status).toBe('ghi_no');
    expect(t.debt).toBe(500_000);
  });

  it('15. chặn đầu vào sai: giảm giá dòng lớn hơn tiền hàng của dòng', () => {
    expect(() => assertMoneySane({ lines: [dv(100_000, 1, 200_000)] })).toThrow(SpaOrderError);
    expect(() => assertMoneySane({ lines: [dv(1_000_000)], discount_amount: 2_000_000 })).toThrow(SpaOrderError);
    expect(() => assertMoneySane({ lines: [{ kind: 'tru_buoi', unit_price: 5_000, qty: 1 }] })).toThrow(SpaOrderError);
  });

  it('16. lệch với con số client gửi lên thì 422 amount_mismatch', () => {
    const t = spaComputeTotals({ lines: [dv(1_000_000)], vat_percent: 10 });
    expect(() => assertNoMismatch(t, { total: t.total })).not.toThrow();
    try {
      assertNoMismatch(t, { total: t.total - 1 });
      throw new Error('đáng lẽ phải ném lỗi');
    } catch (e) {
      expect(e).toBeInstanceOf(SpaOrderError);
      expect((e as SpaOrderError).code).toBe('amount_mismatch');
      expect((e as SpaOrderError).status).toBe(422);
    }
    expect(() => assertNoMismatch(t, undefined, [999])).toThrow(SpaOrderError);
  });

  it('17. tuổi nợ rơi đúng dải', () => {
    expect(spaDebtBucket(0)).toBe('0-7');
    expect(spaDebtBucket(7)).toBe('0-7');
    expect(spaDebtBucket(8)).toBe('8-30');
    expect(spaDebtBucket(30)).toBe('8-30');
    expect(spaDebtBucket(31)).toBe('31-90');
    expect(spaDebtBucket(91)).toBe('90+');
  });
});

// ---------------------------------------------------------------- 5 bất biến

function freshDb() {
  const db = openDb(':memory:');
  // SQLite bật foreign_keys thì mọi INSERT vào spa_order đều hỏng nếu bảng cha chưa tồn tại,
  // kể cả khi cột đó để NULL. Lát cắt khách hàng (061) và danh mục (062) có thể chưa nằm
  // trong repo lúc chạy riêng test này, nên dựng bảng rỗng tối thiểu cho khoá ngoại giải được.
  // Khi hai migration kia đã có thật thì IF NOT EXISTS không làm gì cả.
  db.exec(`
    CREATE TABLE IF NOT EXISTS spa_customer (id TEXT PRIMARY KEY, code TEXT, full_name TEXT, phone TEXT);
    CREATE TABLE IF NOT EXISTS spa_service  (id TEXT PRIMARY KEY, code TEXT, name TEXT, price INTEGER, sale_price INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS spa_product  (id TEXT PRIMARY KEY, code TEXT, name TEXT, price INTEGER, sale_price INTEGER DEFAULT 0);
  `);
  db.prepare(
    `INSERT INTO spa_staff (id, code, full_name, phone, email, joined_at)
     VALUES ('st1', 'NV-00001', 'Thu ngân', '0900000001', 'thungan@lenxy.test', '2026-01-01')`,
  ).run();
  return db;
}
const actor: repo.SpaActor = { staffId: 'st1' };
const walkinOrder = (lines: unknown[], extra: Record<string, unknown> = {}) => ({
  walkin: { name: 'Khách lẻ' },
  lines,
  ...extra,
});
const line = (name: string, unit_price: number, qty = 1, discount = 0) => ({
  kind: 'san_pham',
  name_snapshot: name,
  unit_price,
  qty,
  discount,
});

describe('5 bất biến (04-business-rules.md mục 9)', () => {
  it('bất biến 1 — spa_order.total luôn bằng công thức tính lại từ các dòng', () => {
    const db = freshDb();
    const { order } = repo.createOrder(
      db,
      walkinOrder([line('Dầu gội detox', 450_000, 2), line('Serum', 1_200_000, 1, 200_000)], {
        discount_percent: 10,
        service_charge_percent: 5,
        vat_percent: 8,
      }),
      actor,
    );
    // 900.000 + 1.000.000 = 1.900.000; giảm 10% = 190.000; còn 1.710.000;
    // phụ thu 5% = 85.500; VAT 8% của 1.795.500 = 143.640; tổng 1.939.140.
    expect(order.subtotal).toBe(1_900_000);
    expect(order.discount).toBe(190_000);
    expect(order.service_charge).toBe(85_500);
    expect(order.vat).toBe(143_640);
    expect(order.total).toBe(1_939_140);
    expect(spaCheckInvariants(db).violations).toEqual([]);

    // Dù có ai đó sửa thẳng vào bảng, hàm kiểm phải bắt được.
    db.prepare('UPDATE spa_order SET total = total + 1 WHERE id = ?').run(order.id);
    expect(spaCheckInvariants(db).violations.some((v) => v.rule === 1)).toBe(true);
    db.close();
  });

  it('bất biến 2 — spa_order.paid luôn bằng Σ spa_payment.amount', () => {
    const db = freshDb();
    const { order } = repo.createOrder(db, walkinOrder([line('Gói chăm sóc', 5_000_000)]), actor);
    expect(order.paid).toBe(0);
    expect(order.status).toBe('cho_thanh_toan');

    const afterPay = repo.addPayment(db, String(order.id), { method: 'tien_mat', amount: 2_000_000 }, actor);
    expect(afterPay.paid).toBe(2_000_000);
    expect(afterPay.debt).toBe(3_000_000);
    expect(afterPay.status).toBe('ghi_no');

    const afterRest = repo.addPayment(db, String(order.id), { method: 'chuyen_khoan', amount: 3_000_000 }, actor);
    expect(afterRest.status).toBe('da_thanh_toan');
    expect(afterRest.debt).toBe(0);
    expect(spaCheckInvariants(db).violations).toEqual([]);

    // Hoàn một phần đưa đơn về ghi nợ, paid vẫn bằng tổng phiếu thu.
    const afterRefund = repo.refundOrder(db, String(order.id), { amount: 1_000_000, method: 'tien_mat', reason: 'Khách đổi ý' }, actor);
    expect(afterRefund.paid).toBe(4_000_000);
    expect(afterRefund.status).toBe('ghi_no');
    expect(spaCheckInvariants(db).violations).toEqual([]);
    db.close();
  });

  it('bất biến 3 và 4 — bỏ qua có lý do khi bảng thẻ / kho chưa tồn tại', () => {
    const db = freshDb();
    const rep = spaCheckInvariants(db);
    // Lát cắt thẻ liệu trình và kho nằm ở migration sau; hàm kiểm phải nói rõ là bỏ qua,
    // chứ không được im lặng coi như đã kiểm.
    const rules = rep.skipped.map((s) => s.rule).sort();
    expect(rules).toEqual([3, 4]);
    expect(rep.violations).toEqual([]);
    db.close();
  });

  it('bất biến 3 — spa_card_item.used bằng số buổi chưa huỷ (khi bảng đã có)', () => {
    const db = freshDb();
    // Dựng tối thiểu hai bảng của lát cắt thẻ để chạy được phép kiểm ngay hôm nay.
    db.exec(`
      CREATE TABLE spa_card_item (id TEXT PRIMARY KEY, card_id TEXT, service_id TEXT, total INTEGER, used INTEGER DEFAULT 0);
      CREATE TABLE spa_card_usage (id TEXT PRIMARY KEY, card_item_id TEXT, order_id TEXT, staff_id TEXT, seq INTEGER,
        note TEXT, used_at TEXT, voided_at TEXT, voided_by TEXT, void_reason TEXT);
      INSERT INTO spa_card_item (id, card_id, service_id, total, used) VALUES ('ci1','c1','s1',5,2);
      INSERT INTO spa_card_usage (id, card_item_id, seq) VALUES ('u1','ci1',1), ('u2','ci1',2);
    `);
    expect(spaCheckInvariants(db).violations.filter((v) => v.rule === 3)).toEqual([]);
    // Huỷ một buổi mà quên giảm used → phải bắt được.
    db.prepare("UPDATE spa_card_usage SET voided_at = '2026-01-01', voided_by = 'st1', void_reason = 'nhầm' WHERE id = 'u2'").run();
    expect(spaCheckInvariants(db).violations.some((v) => v.rule === 3)).toBe(true);
    db.close();
  });

  it('bất biến 4 — spa_stock.qty bằng tồn đầu cộng biến động (khi bảng đã có)', () => {
    const db = freshDb();
    db.exec(`
      CREATE TABLE spa_stock (warehouse_id TEXT, product_id TEXT, opening_qty REAL DEFAULT 0, qty REAL DEFAULT 0,
        PRIMARY KEY (warehouse_id, product_id));
      CREATE TABLE spa_stock_move (id TEXT PRIMARY KEY, warehouse_id TEXT, product_id TEXT, qty REAL, unit TEXT,
        ref_kind TEXT, ref_id TEXT, created_at TEXT);
      INSERT INTO spa_stock (warehouse_id, product_id, opening_qty, qty) VALUES ('w1','p1',10,7);
      INSERT INTO spa_stock_move (id, warehouse_id, product_id, qty, unit, ref_kind, ref_id)
        VALUES ('m1','w1','p1',-3,'chai','order','o1');
    `);
    expect(spaCheckInvariants(db).violations.filter((v) => v.rule === 4)).toEqual([]);
    db.prepare("UPDATE spa_stock SET qty = 99 WHERE product_id = 'p1'").run();
    expect(spaCheckInvariants(db).violations.some((v) => v.rule === 4)).toBe(true);
    db.close();
  });

  it('bất biến 5 — không xoá cứng bản ghi tiền: huỷ phiếu thu sinh phiếu đối ứng', () => {
    const db = freshDb();
    const { order } = repo.createOrder(db, walkinOrder([line('Liệu trình', 3_000_000)]), actor);
    const paid = repo.addPayment(db, String(order.id), { method: 'tien_mat', amount: 3_000_000 }, actor);
    const payment = (paid.payments as { id: string; code: string }[])[0]!;

    const after = repo.reversePayment(db, String(order.id), payment.id, 'Ghi nhầm phương thức', actor);
    const pays = after.payments as { id: string; amount: number; reverses_payment_id: string | null }[];
    // Phiếu gốc còn nguyên, phiếu mới ngược dấu trỏ về nó.
    expect(pays).toHaveLength(2);
    expect(pays.find((p) => p.id === payment.id)?.amount).toBe(3_000_000);
    expect(pays.find((p) => p.reverses_payment_id === payment.id)?.amount).toBe(-3_000_000);
    expect(after.paid).toBe(0);
    expect(after.status).toBe('cho_thanh_toan');

    // Đối ứng hai lần cùng một phiếu là lỗi, không phải việc làm bình thường.
    expect(() => repo.reversePayment(db, String(order.id), payment.id, 'lần nữa', actor)).toThrow(SpaOrderError);

    // Huỷ đơn để lại dấu vết, không xoá bản ghi.
    const cancelled = repo.cancelOrder(db, String(order.id), 'Khách không tới', actor);
    expect(cancelled.status).toBe('huy');
    expect(cancelled.cancel_reason).toBe('Khách không tới');
    expect((cancelled.lines as unknown[]).length).toBe(1);
    expect(spaCheckInvariants(db).violations).toEqual([]);

    // Huỷ đơn mà xoá luôn dấu vết → bất biến 5 phải kêu.
    db.prepare('UPDATE spa_order SET cancel_reason = NULL WHERE id = ?').run(order.id);
    expect(spaCheckInvariants(db).violations.some((v) => v.rule === 5)).toBe(true);
    db.close();
  });

  it('ảnh chụp giá và tên không đổi khi bảng giá đổi sau đó', () => {
    const db = freshDb();
    const { order } = repo.createOrder(db, walkinOrder([line('Gội dưỡng sinh', 300_000, 2)]), actor);
    const l = (order.lines as { name_snapshot: string; unit_price: number; amount: number }[])[0]!;
    expect(l.name_snapshot).toBe('Gội dưỡng sinh');
    expect(l.unit_price).toBe(300_000);
    expect(l.amount).toBe(600_000);
    // Không có đường nào trong lát cắt này đụng vào unit_price của đơn đã lưu:
    // tính lại chỉ ghi đè amount theo đúng unit_price đã chụp.
    repo.recalcOrder(db, String(order.id));
    const again = repo.getOrder(db, String(order.id));
    expect((again.lines as { unit_price: number }[])[0]!.unit_price).toBe(300_000);
    db.close();
  });

  it('đơn đã thu tiền thì khoá dòng hàng, phải hoàn tiền trước khi sửa', () => {
    const db = freshDb();
    const { order } = repo.createOrder(db, walkinOrder([line('Serum', 1_000_000)]), actor);
    repo.addPayment(db, String(order.id), { method: 'tien_mat', amount: 1_000_000 }, actor);
    expect(() => repo.updateOrder(db, String(order.id), { lines: [line('Serum', 2_000_000)] }, actor)).toThrow(SpaOrderError);
    // Sửa phần không chạm tiền thì vẫn được.
    const noted = repo.updateOrder(db, String(order.id), { note: 'Khách hẹn quay lại' }, actor);
    expect(noted.note).toBe('Khách hẹn quay lại');
    db.close();
  });

  it('không cho thu quá tổng đơn: tiền thừa là tiền trả lại khách', () => {
    const db = freshDb();
    const { order } = repo.createOrder(db, walkinOrder([line('Serum', 500_000)]), actor);
    expect(() => repo.addPayment(db, String(order.id), { method: 'tien_mat', amount: 600_000 }, actor)).toThrow(SpaOrderError);
    db.close();
  });
});
