// Mã phiếu quỹ PT-/PC- (ids.ts cashEntryCode, migration 070).
// Lỗi cũ: phiếu thu bán hàng và phiếu thu lập tay lấy số từ hai bộ đếm khác nhau nhưng cùng ra PT-,
// nên phiếu thứ hai đụng UNIQUE spa_cash_entry.code; phiếu hoàn tiền (chi) lại mang tiền tố PT-.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { openDb } from '../../../sqlite-legacy.js'; // test lớp spa SQLite cũ (sẽ bỏ cùng mã đó)
import * as order from '../order/repo.js';
import { createCash } from './repo.js';

async function freshDb() {
  const db = openDb(':memory:');
  await db.prepare(
        `INSERT INTO spa_staff (id, code, full_name, phone, email, joined_at)
     VALUES ('st1', 'NV-00001', 'Thu ngân', '0900000001', 'thungan@lenxy.test', '2026-01-01')`,
      ).run();
  return db;
}
const actor: order.SpaActor = { staffId: 'st1' };
const sale = (price: number) => ({
  walkin: { name: 'Khách lẻ' },
  lines: [{ kind: 'san_pham', name_snapshot: 'Serum', unit_price: price, qty: 1, discount: 0 }],
});
const codes = async (db: Awaited<ReturnType<typeof openDb>>) =>
  ((await db.prepare('SELECT code, kind FROM spa_cash_entry ORDER BY rowid').all()) as { code: string; kind: string }[]).map(
    (r) => `${r.kind}:${r.code}`,
  );

describe('mã phiếu quỹ', () => {
  it('phiếu thu bán hàng và phiếu thu tay dùng chung một dãy PT-, hoàn tiền ra PC-', async () => {
    const db = await freshDb();
    const { order: o } = order.createOrder(db, sale(1_000_000), actor);
    order.addPayment(db, String(o.id), { method: 'tien_mat', amount: 1_000_000 }, actor);
    // Trước khi sửa: lệnh này nổ UNIQUE vì bộ đếm cash_in cũng đang ở 1 → PT-000001 lần nữa.
    createCash(db, { kind: 'thu', amount: 200_000, method: 'tien_mat', reason: 'Thu khác' }, 'st1');
    order.refundOrder(db, String(o.id), { amount: 300_000, method: 'tien_mat', reason: 'Khách đổi ý' }, actor);
    createCash(db, { kind: 'chi', amount: 50_000, method: 'tien_mat', reason: 'Mua nước' }, 'st1');
    order.addPayment(db, String(o.id), { method: 'tien_mat', amount: 300_000 }, actor);

    expect(await codes(db)).toEqual(['thu:PT-000001', 'thu:PT-000002', 'chi:PC-000001', 'chi:PC-000002', 'thu:PT-000003']);
    expect(await db.prepare("SELECT 1 FROM spa_seq WHERE name = 'cash'").get()).toBeUndefined();
    await db.close();
  });

  it('migration 070 đặt bộ đếm vượt mọi số đã dùng, kể cả bộ đếm cũ đang đi trước', async () => {
    const db = await freshDb();
    // Dựng lại trạng thái trước 070: hai bộ đếm lệch nhau, sổ quỹ đã có số lớn hơn cả hai.
    await db.prepare("INSERT INTO spa_seq (name, next) VALUES ('cash', 200)").run();
    await db.prepare("UPDATE spa_seq SET next = 145 WHERE name = 'cash_in'").run();
    await db.prepare("UPDATE spa_seq SET next = 1 WHERE name = 'cash_out'").run();
    const ins = db.prepare("INSERT INTO spa_cash_entry (id, code, kind, amount, method, created_by, entry_at) VALUES (?, ?, ?, 1000, 'tien_mat', 'st1', '2026-12-01')");
    await ins.run('e1', 'PT-000150', 'thu');
    await ins.run('e2', 'PC-000007', 'chi');

    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../migrations');
    await db.exec(fs.readFileSync(path.join(dir, '070_spa_cash_seq_unify.sql'), 'utf8'));

    const next = async (n: string) => ((await db.prepare('SELECT next FROM spa_seq WHERE name = ?').get(n)) as { next: number } | undefined)?.next;
    expect(await next('cash_in')).toBe(200);
    expect(await next('cash_out')).toBe(8);
    expect(await next('cash')).toBeUndefined();

    // Số trong sổ quỹ lớn hơn bộ đếm cũ thì lấy theo sổ quỹ.
    await db.prepare('UPDATE spa_seq SET next = 10 WHERE name = ?').run('cash_in');
    await ins.run('e3', 'PT-000400', 'thu');
    await db.exec(fs.readFileSync(path.join(dir, '070_spa_cash_seq_unify.sql'), 'utf8'));
    expect(await next('cash_in')).toBe(401);
    await db.close();
  });
});
