// Mở CSDL cho một lệnh chạy tay (CLI), giống main.ts: một pool Postgres (spa + lõi) dưới AiosDb.
// Lệnh CLI nào đọc settings/bots/connections đều phải mở qua đây, nếu không settingsOf(db) ném lỗi.
import { loadEnv } from '../env.js';
import { AiosDb } from '../db.js';
import { readSpaDbConfig } from '../modules/spa/db/config.js';
import { openSpaRuntime } from '../modules/spa/db/runtime.js';
import { openCoreRuntime } from './runtime.js';

export async function openCliRuntime(log: (m: string) => void = (m) => console.error(m)) {
  loadEnv();
  const spa = await openSpaRuntime(readSpaDbConfig(), log);
  if (!spa) throw new Error('Không mở được Postgres (SPA_DATABASE_URL).');
  const db = new AiosDb(spa.pg);
  const core = await openCoreRuntime(db, log);
  return {
    db,
    pg: core.pg,
    spa: spa.stores,
    async close() {
      await core.flush();
      await spa.close();
    },
  };
}
