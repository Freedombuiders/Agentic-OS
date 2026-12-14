// Chỉ dùng trong test: thêm/sửa bot trong bảng bots (bộ nhớ đệm của Postgres, pg/cached-table.ts).
import type { AiosDb } from '../db.js';
import { botsTable, listBots, type BotDbRow } from './store.js';

let seq = 0;

/** Thêm một bot; cột bỏ trống lấy mặc định như bảng (max_runs_day 50, paused 0). Thấy ngay khi đọc. */
export function addBotRow(db: AiosDb, r: Partial<Omit<BotDbRow, 'role'>> & { id: string; name: string; role: string; bot_id: string; base_url: string }): void {
  const created = `2026-01-01 00:00:${String(seq++ % 60).padStart(2, '0')}`;
  void botsTable(db).insert({ key_cipher: null, key_last4: null, max_runs_day: 50, paused: 0, created_at: created, ...r } as BotDbRow);
}

/** Sửa mọi bot (như UPDATE bots SET … không WHERE). */
export function patchAllBots(db: AiosDb, p: Partial<BotDbRow>): void {
  for (const b of listBots(db)) void botsTable(db).patch(b.id, p);
}
