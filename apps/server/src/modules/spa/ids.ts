import type Database from 'better-sqlite3';

/** Sinh mã kế tiếp theo bộ đếm trong spa_seq. Gọi trong cùng transaction với lệnh ghi. */
export function nextCode(db: Database.Database, name: string, format: (n: number) => string): string {
  const row = db.prepare('SELECT next FROM spa_seq WHERE name = ?').get(name) as { next: number } | undefined;
  if (!row) throw new Error(`spa_seq thiếu bộ đếm: ${name}`);
  db.prepare('UPDATE spa_seq SET next = next + 1 WHERE name = ?').run(name);
  return format(row.next);
}

export const pad = (n: number, w: number): string => String(n).padStart(w, '0');

/**
 * Mã phiếu quỹ — NƠI DUY NHẤT sinh mã PT-/PC-. Phiếu thu (thu) dùng bộ đếm cash_in, tiền tố PT;
 * phiếu chi (chi) dùng cash_out, tiền tố PC. Cả phiếu tự sinh khi bán/hoàn (order/repo.ts) lẫn
 * phiếu lập tay (finance/repo.ts) đều gọi hàm này.
 * Trước đây phiếu bán hàng dùng bộ đếm riêng 'cash' cũng ra PT- → trùng mã với phiếu thu tay
 * (spa_cash_entry.code UNIQUE), và phiếu hoàn tiền (chi) mang nhầm tiền tố PT-. Bộ đếm 'cash' đã bỏ (migration 070).
 */
export function cashEntryCode(db: Database.Database, kind: 'thu' | 'chi'): string {
  return kind === 'thu'
    ? nextCode(db, 'cash_in', (n) => `PT-${pad(n, 6)}`)
    : nextCode(db, 'cash_out', (n) => `PC-${pad(n, 6)}`);
}
export const customerCode = (n: number): string => `KH-${pad(n, 5)}`;
export const orderCode = (n: number): string => `ĐH-${n}`;
export const paymentCode = (n: number): string => `#${pad(n, 7)}`;
export const cardCode = (n: number): string => `THE-LT-${n}`;
export const serviceCode = (n: number): string => `DV-${pad(n, 5)}`;
export const productCode = (n: number): string => `SP-${pad(n, 5)}`;
export const staffCode = (n: number): string => `NV-${pad(n, 5)}`;
