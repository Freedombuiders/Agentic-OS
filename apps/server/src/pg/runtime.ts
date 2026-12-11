// Mở Postgres lõi lúc server khởi động (main.ts), SAU khi spa đã mở pool Postgres (modules/spa/db/runtime.ts).
//   1. migration lõi (bảng aios_kysely_migration riêng)
//   2. chép một lần dữ liệu cũ từ data/aios.db (mở CHỈ ĐỌC) sang Postgres, có đối soát (import-sqlite.ts)
//   3. nạp settings và các bảng cấu hình nhỏ vào bộ nhớ, gắn vào ctx.db (settingsOf / tableOf)
// Hỏng bước nào cũng ném ra để server DỪNG — không có chế độ quay về SQLite.
import type { AiosDb } from '../db.js';
import { openLegacySqliteReadonly } from '../sqlite-legacy.js';
import { asCorePg, migrateCorePg, type CorePg } from './core.js';
import { importAllFromSqlite, importCoreFromSqlite } from './import-sqlite.js';
import { attachSettings, loadSettings, type Settings } from './settings.js';
import { attachTable, flushTables, loadTable } from './cached-table.js';

export interface CoreRuntime {
  pg: CorePg;
  settings: Settings;
  /** Chờ các lệnh ghi settings / bảng cấu hình đang xếp hàng (gọi trước khi đóng pool). */
  flush(): Promise<void>;
}

export async function openCoreRuntime(db: AiosDb, log: (m: string) => void, sqliteFile?: string): Promise<CoreRuntime> {
  const pg = asCorePg(db.kysely);
  try {
    const done = await migrateCorePg(pg);
    if (done.length) log(`[aios] Postgres lõi: đã chạy migration ${done.join(', ')}`);
    const sqlite = openLegacySqliteReadonly(sqliteFile);
    if (sqlite) {
      try {
        const rep = [...(await importCoreFromSqlite(sqlite, pg)), ...(await importAllFromSqlite(sqlite, pg))];
        const fresh = rep.filter((r) => r.status === 'imported');
        if (fresh.length) log(`[aios] đã chép từ SQLite sang Postgres (đối soát khớp): ${fresh.map((r) => `${r.table} ${r.rows} hàng`).join(', ')}`);
      } finally {
        sqlite.close();
      }
    }
  } catch (e) {
    throw new Error(`[aios] Không mở được Postgres lõi: ${e instanceof Error ? e.message : String(e)}`);
  }
  const settings = await loadSettings(pg, log);
  // Bảng cấu hình nhỏ đọc đồng bộ từ bộ nhớ (pg/cached-table.ts).
  attachTable(db, 'connections', await loadTable(pg, 'connections', 'id', ['created_at', 'id'], log));
  attachTable(db, 'bots', await loadTable(pg, 'bots', 'id', ['created_at', 'ord'], log));
  attachSettings(db, settings);
  return { pg, settings, flush: async () => { await settings.flush(); await flushTables(db); } };
}
