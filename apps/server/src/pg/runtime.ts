// Mở Postgres lõi lúc server khởi động (main.ts), SAU khi spa đã mở pool Postgres (modules/spa/db/runtime.ts).
//   1. migration lõi (bảng aios_kysely_migration riêng)
//   2. chép một lần các bảng lõi từ SQLite cũ, có đối soát (import-sqlite.ts)
//   3. nạp settings vào bộ nhớ, gắn Postgres lõi + settings vào ctx.db (corePgOf / settingsOf)
// Hỏng bước nào cũng ném ra để server DỪNG — không có chế độ quay về SQLite.
import type Database from 'better-sqlite3';
import type { CorePg } from './core.js';
import { attachCorePg, migrateCorePg } from './core.js';
import { importCoreFromSqlite } from './import-sqlite.js';
import { attachSettings, loadSettings, type Settings } from './settings.js';
import { attachTable, flushTables, loadTable } from './cached-table.js';

export interface CoreRuntime {
  pg: CorePg;
  settings: Settings;
  /** Chờ các lệnh ghi settings đang xếp hàng (gọi trước khi đóng pool). */
  flush(): Promise<void>;
}

export async function openCoreRuntime(sqlite: Database.Database, pg: CorePg, log: (m: string) => void): Promise<CoreRuntime> {
  try {
    const done = await migrateCorePg(pg);
    if (done.length) log(`[aios] Postgres lõi: đã chạy migration ${done.join(', ')}`);
    const rep = await importCoreFromSqlite(sqlite, pg);
    const fresh = rep.filter((r) => r.status === 'imported');
    if (fresh.length) log(`[aios] đã chép từ SQLite sang Postgres (đối soát khớp): ${fresh.map((r) => `${r.table} ${r.rows} hàng`).join(', ')}`);
  } catch (e) {
    throw new Error(`[aios] Không mở được Postgres lõi: ${e instanceof Error ? e.message : String(e)}`);
  }
  const settings = await loadSettings(pg, log);
  // Bảng cấu hình nhỏ đọc đồng bộ từ bộ nhớ (pg/cached-table.ts).
  attachTable(sqlite, 'connections', await loadTable(pg, 'connections', 'id', ['created_at', 'id'], log));
  attachTable(sqlite, 'bots', await loadTable(pg, 'bots', 'id', ['created_at', 'ord'], log));
  attachCorePg(sqlite, pg);
  attachSettings(sqlite, settings);
  return { pg, settings, flush: async () => { await settings.flush(); await flushTables(sqlite); } };
}
