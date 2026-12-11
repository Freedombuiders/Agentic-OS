// Đọc file SQLite cũ (data/aios.db) để chép dữ liệu sang Postgres một lần (import-sqlite.ts).
// Dùng node:sqlite có sẵn trong Node (≥ 22.13), CHỈ ĐỌC — AIOS không còn ghi SQLite và không cần gói better-sqlite3.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT } from '../env.js';

/** Phần API SQLite mà bước chép dữ liệu cần. */
export interface LegacySqlite {
  prepare(sql: string): { all(...params: (string | number | null)[]): unknown[]; get(...params: (string | number | null)[]): unknown };
  close(): void;
}

/** Mở data/aios.db CHỈ ĐỌC. Không có file (máy mới) thì trả null. */
export function openLegacySqliteReadonly(file = path.join(ROOT, 'data', 'aios.db')): LegacySqlite | null {
  if (!fs.existsSync(file)) return null;
  return new DatabaseSync(file, { readOnly: true }) as unknown as LegacySqlite;
}

/** SQLite trong bộ nhớ (ghi được) — chỉ để test dựng nguồn chép. */
export function openScratchSqlite(): LegacySqlite & { exec(sql: string): void } {
  return new DatabaseSync(':memory:') as unknown as LegacySqlite & { exec(sql: string): void };
}
