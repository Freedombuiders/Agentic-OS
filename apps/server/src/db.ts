// CSDL của AIOS: Postgres (SPA_DATABASE_URL), qua lớp tương thích AiosDb (pg/compat/db.ts).
// SQLite (data/aios.db) đã bỏ hẳn: chỉ còn được ĐỌC một lần để chép dữ liệu cũ sang (pg/import-sqlite.ts).
//
// main.ts dựng AiosDb trên pool Postgres chung với spa. openDb(':memory:') — chỉ dùng trong test — trả một Postgres
// trong tiến trình (PGlite) đã chạy đủ migration (spa + lõi), mỗi lần gọi là một CSDL trống riêng.
import { AiosDb } from './pg/compat/db.js';
import { openTestPgliteSync } from './pg/compat/test-db.js';

export { AiosDb };
export type Db = AiosDb;

export function openDb(file?: string): AiosDb {
  if (file !== ':memory:') throw new Error('openDb chỉ còn dùng cho test (":memory:"). Máy chủ mở CSDL ở main.ts (Postgres).');
  const p = openTestPgliteSync();
  return new AiosDb(p.kysely, p.close);
}
