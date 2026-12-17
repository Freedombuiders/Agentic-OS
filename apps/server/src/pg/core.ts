// Postgres lõi của AIOS: CÙNG CSDL và CÙNG pool với spa (modules/spa/db/pg.ts), migration riêng.
//
// Phần lõi AIOS trên Postgres: settings, auth_*, connections, bots và mọi bảng module (migration 0004).
// Không có chế độ "quay về SQLite": thiếu Postgres thì server dừng (main.ts › openCoreRuntime).
import { Kysely, PGliteDialect } from 'kysely';
import { Migrator, type Migration } from 'kysely/migration';
import { PGlite } from '@electric-sql/pglite';
import { SPA_PG_PARSERS } from '../modules/spa/db/pg.js';
import * as m0001 from './migrations/0001_core.js';
import * as m0002 from './migrations/0002_connections_bots.js';
import * as m0003 from './migrations/0003_sqlite_compat.js';
import * as m0004 from './migrations/0004_aios_all.js';
import * as m0005 from './migrations/0005_brain_fts.js';
import * as m0006 from './migrations/0006_seed_rows.js';
import * as m0007 from './migrations/0007_care_tags_pancake.js';
import * as m0008 from './migrations/0008_care_agents_pos.js';
import * as m0009 from './migrations/0009_cast_pack_locations.js';
import * as m0010 from './migrations/0010_cast_flow_project.js';
import * as m0011 from './migrations/0011_ugc.js';
import * as m0012 from './migrations/0012_video_templates.js';
import * as m0013 from './migrations/0013_video_library.js';
import * as m0014 from './migrations/0014_video_publish.js';
import * as m0015 from './migrations/0015_care_agent_profiles.js';
import * as m0016 from './migrations/0016_care_agent_runs.js';
import * as m0017 from './migrations/0017_care_image_notes.js';
import * as m0018 from './migrations/0018_created_videos.js';
import type { CoreDatabase } from './schema.js';
import type { AiosDb } from './compat/db.js';

export type CorePg = Kysely<CoreDatabase>;

/** Danh sách migration theo thứ tự. Thêm file mới thì thêm vào đây. */
export const CORE_PG_MIGRATIONS: Record<string, Migration> = {
  '0001_core': m0001,
  '0002_connections_bots': m0002,
  '0003_sqlite_compat': m0003,
  '0004_aios_all': m0004,
  '0005_brain_fts': m0005,
  '0006_seed_rows': m0006,
  '0007_care_tags_pancake': m0007,
  '0008_care_agents_pos': m0008,
  '0009_cast_pack_locations': m0009,
  '0010_cast_flow_project': m0010,
  '0011_ugc': m0011,
  '0012_video_templates': m0012,
  '0013_video_library': m0013,
  '0014_video_publish': m0014,
  '0015_care_agent_profiles': m0015,
  '0016_care_agent_runs': m0016,
  '0017_care_image_notes': m0017,
  '0018_created_videos': m0018,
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

// ---------- Postgres lõi của một AiosDb ----------
// Mọi bảng (lõi + phần còn lại) nằm chung một CSDL: corePgOf(db) chỉ là Kysely có kiểu của chính db đó, theo transaction
// đang chạy (nếu có).

export async function corePgOf(db: AiosDb): Promise<CorePg> {
  return asCorePg(await db.k());
}

/** Postgres trong tiến trình (PGlite) đã chạy migration lõi — cho test. */
export async function createPgliteCoreDb(): Promise<CorePg> {
  const pglite = new PGlite({ parsers: SPA_PG_PARSERS });
  const db = new Kysely<CoreDatabase>({ dialect: new PGliteDialect({ pglite }) });
  await migrateCorePg(db);
  return db;
}
