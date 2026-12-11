// Postgres lõi của AIOS: CÙNG CSDL và CÙNG pool với spa (modules/spa/db/pg.ts), migration riêng.
//
// Bỏ SQLite (giai đoạn 1): settings + auth_* nằm ở đây. Các module khác chuyển dần ở giai đoạn sau.
// Không có chế độ "quay về SQLite": thiếu Postgres thì server dừng (main.ts › openCoreRuntime).
import { Kysely, PGliteDialect } from 'kysely';
import { Migrator, type Migration } from 'kysely/migration';
import { PGlite } from '@electric-sql/pglite';
import type Database from 'better-sqlite3';
import { SPA_PG_PARSERS } from '../modules/spa/db/pg.js';
import * as m0001 from './migrations/0001_core.js';
import * as m0002 from './migrations/0002_connections_bots.js';
import type { CoreDatabase } from './schema.js';

export type CorePg = Kysely<CoreDatabase>;

/** Danh sách migration theo thứ tự. Thêm file mới thì thêm vào đây. */
export const CORE_PG_MIGRATIONS: Record<string, Migration> = {
  '0001_core': m0001,
  '0002_connections_bots': m0002,
};

/** Chạy migration lõi còn thiếu. Bảng migration riêng (aios_kysely_migration), không đụng migration của spa. */
export async function migrateCorePg(db: Kysely<unknown> | CorePg, schema?: string): Promise<string[]> {
  const migrator = new Migrator({
    db: db as Kysely<unknown>,
    provider: { getMigrations: async () => CORE_PG_MIGRATIONS },
    migrationTableName: 'aios_kysely_migration',
    migrationLockTableName: 'aios_kysely_migration_lock',
    ...(schema ? { migrationTableSchema: schema } : {}),
  });
  const { error, results } = await migrator.migrateToLatest();
  if (error) throw error instanceof Error ? error : new Error(String(error));
  return (results ?? []).filter((r) => r.status === 'Success').map((r) => r.migrationName);
}

/** Dùng chung pool của spa: Kysely chỉ là lớp bọc kiểu, kết nối và transaction là một. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const asCorePg = (db: Kysely<any>): CorePg => db as unknown as CorePg;

// ---------- gắn Postgres lõi với SQLite đang mở (giai đoạn chuyển tiếp) ----------
//
// Nhiều hàm cũ chỉ nhận `db` (SQLite) chứ không nhận ctx. Trong lúc chuyển dần, Postgres lõi được gắn vào đúng
// đối tượng db đó (main.ts gắn một lần), để mọi nơi tra được qua corePgOf(db) mà không phải đổi chữ ký hàng loạt.

const attached = new WeakMap<Database.Database, CorePg>();
const testDbs = new WeakMap<Database.Database, Promise<CorePg>>();

export function attachCorePg(db: Database.Database, pg: CorePg): void {
  attached.set(db, pg);
}

const inTest = () => Boolean(process.env.VITEST);

/**
 * Postgres lõi gắn với db này. Chạy test (vitest) mà chưa gắn thì tự dựng một PGlite trong bộ nhớ cho riêng db đó,
 * để hàng chục bộ test đang dùng openDb(':memory:') không phải sửa. Ngoài test mà chưa gắn → ném lỗi (không đoán).
 */
export async function corePgOf(db: Database.Database): Promise<CorePg> {
  const pg = attached.get(db);
  if (pg) return pg;
  if (!inTest()) throw new Error('Chưa mở Postgres lõi của AIOS (main.ts › openCoreRuntime).');
  let p = testDbs.get(db);
  if (!p) {
    p = createPgliteCoreDb().then((x) => {
      attached.set(db, x);
      return x;
    });
    testDbs.set(db, p);
  }
  return p;
}

/** Postgres trong tiến trình (PGlite) đã chạy migration lõi — cho test. */
export async function createPgliteCoreDb(): Promise<CorePg> {
  const pglite = new PGlite({ parsers: SPA_PG_PARSERS });
  const db = new Kysely<CoreDatabase>({ dialect: new PGliteDialect({ pglite }) });
  await migrateCorePg(db);
  return db;
}
