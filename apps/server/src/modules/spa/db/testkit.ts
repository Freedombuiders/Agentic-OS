// Dựng Postgres cho test spa.
//   - createPgliteSpaDb: Postgres chạy ngay trong tiến trình (PGlite), không cần Docker. MỘT kết nối,
//     nên không thử được tranh chấp đồng thời.
//   - createRealPgSpaDb: Postgres thật qua SPA_TEST_PG_URL, mỗi lần một database riêng; dùng cho test nhiều kết nối.
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { Kysely, PGliteDialect, sql } from 'kysely';
import { createSpaPg, migrateSpaPg, SPA_PG_PARSERS, type SpaPg } from './pg.js';
import type { SpaPgDatabase } from './schema.js';

export async function createPgliteSpaDb(): Promise<SpaPg> {
  const pglite = new PGlite({ parsers: SPA_PG_PARSERS });
  const db = new Kysely<SpaPgDatabase>({ dialect: new PGliteDialect({ pglite }) });
  await migrateSpaPg(db);
  return db;
}

/** URL Postgres thật cho test đồng thời; không đặt thì test đó tự bỏ qua. */
export const SPA_TEST_PG_URL = process.env.SPA_TEST_PG_URL?.trim() || '';

/**
 * Database mới tinh trên Postgres thật (đã chạy migration), pool `max` kết nối. Gọi dispose() để xoá DB và đóng pool.
 * Mỗi lần một DATABASE riêng chứ không phải một schema: Kysely Migrator dò bảng qua introspection trên MỌI schema của DB,
 * test khác xoá schema của nó giữa chừng sẽ làm lần dò đó nổ ("schema … does not exist").
 */
export async function createRealPgSpaDb(max = 4): Promise<{ db: SpaPg; url: string; dispose: () => Promise<void> }> {
  if (!SPA_TEST_PG_URL) throw new Error('Thiếu SPA_TEST_PG_URL');
  const name = `spa_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const admin = createSpaPg(SPA_TEST_PG_URL, { max: 1 });
  await sql.raw(`CREATE DATABASE ${name}`).execute(admin);
  const u = new URL(SPA_TEST_PG_URL);
  u.pathname = `/${name}`;
  const url = u.toString();
  const db = createSpaPg(url, { max });
  try {
    await migrateSpaPg(db);
  } catch (e) {
    await db.destroy();
    await sql.raw(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`).execute(admin);
    await admin.destroy();
    throw e;
  }
  return {
    db,
    url,
    dispose: async () => {
      await db.destroy();
      await sql.raw(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`).execute(admin);
      await admin.destroy();
    },
  };
}
