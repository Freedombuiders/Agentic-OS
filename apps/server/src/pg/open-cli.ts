// Mở đủ nguồn dữ liệu cho một lệnh chạy tay (CLI): SQLite còn lại + Postgres (spa + lõi), giống main.ts.
// Lệnh CLI nào đọc settings/bots/connections đều phải mở qua đây, nếu không settingsOf(db) ném lỗi.
import { loadEnv } from '../env.js';
import { openDb } from '../db.js';
import { readSpaDbConfig } from '../modules/spa/db/config.js';
import { openSpaRuntime } from '../modules/spa/db/runtime.js';
import { asCorePg } from './core.js';
import { openCoreRuntime } from './runtime.js';

export async function openCliRuntime(log: (m: string) => void = (m) => console.error(m)) {
  loadEnv();
  const db = openDb();
  const spa = await openSpaRuntime(readSpaDbConfig(), log);
  if (!spa) throw new Error('Không mở được Postgres (SPA_DATABASE_URL).');
  const core = await openCoreRuntime(db, asCorePg(spa.pg), log);
  return {
    db,
    pg: core.pg,
    async close() {
      await core.flush();
      await spa.close();
      db.close();
    },
  };
}
