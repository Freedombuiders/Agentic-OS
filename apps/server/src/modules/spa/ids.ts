import type Database from 'better-sqlite3';

/** Sinh mã kế tiếp theo bộ đếm trong spa_seq. Gọi trong cùng transaction với lệnh ghi. */
export function nextCode(db: Database.Database, name: string, format: (n: number) => string): string {
  const row = db.prepare('SELECT next FROM spa_seq WHERE name = ?').get(name) as { next: number } | undefined;
  if (!row) throw new Error(`spa_seq thiếu bộ đếm: ${name}`);
  db.prepare('UPDATE spa_seq SET next = next + 1 WHERE name = ?').run(name);
  return format(row.next);
}

export const pad = (n: number, w: number): string => String(n).padStart(w, '0');
export const customerCode = (n: number): string => `KH-${pad(n, 5)}`;
export const orderCode = (n: number): string => `ĐH-${n}`;
export const paymentCode = (n: number): string => `#${pad(n, 7)}`;
export const cardCode = (n: number): string => `THE-LT-${n}`;
export const serviceCode = (n: number): string => `DV-${pad(n, 5)}`;
export const productCode = (n: number): string => `SP-${pad(n, 5)}`;
export const staffCode = (n: number): string => `NV-${pad(n, 5)}`;
/** Mã lịch hẹn 4 ký tự, đọc qua điện thoại được. */
export const apptCode = (): string => {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += abc[Math.floor(Math.random() * abc.length)];
  return out;
};
