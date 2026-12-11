// Mã phiếu quỹ PT-/PC- (ids.ts cashEntryCode).
// Lỗi cũ: phiếu thu bán hàng và phiếu thu lập tay lấy số từ hai bộ đếm khác nhau nhưng cùng ra PT-,
// nên phiếu thứ hai đụng UNIQUE spa_cash_entry.code; phiếu hoàn tiền (chi) lại mang tiền tố PT-.
import { describe, expect, it } from 'vitest';
import { makePgliteBackend, seedStaff } from '../testkit.js';
import type { SpaActor } from '../order/repo.js';

const actor: SpaActor = { staffId: 'st1' };
const sale = (price: number) => ({
  walkin: { name: 'Khách lẻ' },
  lines: [{ kind: 'san_pham', name_snapshot: 'Serum', unit_price: price, qty: 1, discount: 0 }],
});

describe('mã phiếu quỹ', () => {
  it('phiếu thu bán hàng và phiếu thu tay dùng chung một dãy PT-, hoàn tiền ra PC-', async () => {
    const b = await makePgliteBackend();
    await seedStaff(b, 'st1', 'NV-00001', 'Thu ngân');
    const { orders, finance } = b.stores;
    const { order: o } = await orders.createOrder(sale(1_000_000) as never, actor);
    await orders.addPayment(String(o.id), { method: 'tien_mat', amount: 1_000_000 } as never, actor);
    // Trước khi sửa: lệnh này nổ UNIQUE vì bộ đếm cash_in cũng đang ở 1 → PT-000001 lần nữa.
    await finance.createCash({ kind: 'thu', amount: 200_000, method: 'tien_mat', reason: 'Thu khác' } as never, 'st1');
    await orders.refundOrder(String(o.id), { amount: 300_000, method: 'tien_mat', reason: 'Khách đổi ý' } as never, actor);
    await finance.createCash({ kind: 'chi', amount: 50_000, method: 'tien_mat', reason: 'Mua nước' } as never, 'st1');
    await orders.addPayment(String(o.id), { method: 'tien_mat', amount: 300_000 } as never, actor);

    const codes = (await b.rows('spa_cash_entry', {}, 'code')).map((r) => `${String(r.kind)}:${String(r.code)}`);
    expect(codes.sort()).toEqual(['chi:PC-000001', 'chi:PC-000002', 'thu:PT-000001', 'thu:PT-000002', 'thu:PT-000003']);
    expect(await b.one('spa_seq', { name: 'cash' })).toBeUndefined();
    await b.close();
  });
});
