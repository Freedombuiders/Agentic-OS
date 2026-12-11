// Bảng bots (vài chục dòng) trên Postgres, đọc ĐỒNG BỘ từ bộ nhớ (pg/cached-table.ts); bot_runs ghi/đọc thẳng Postgres.
// Mọi chỗ cần bot đọc qua đây, đừng viết SQL vào bots/bot_runs.
import type Database from 'better-sqlite3';
import type { BotRole } from '@aios/shared';
import { tableOf } from '../pg/cached-table.js';
import { corePgOf } from '../pg/core.js';

export interface BotDbRow {
  [k: string]: unknown;
  id: string;
  name: string;
  role: BotRole;
  bot_id: string;
  base_url: string;
  key_cipher: string | null;
  key_last4: string | null;
  max_runs_day: number;
  created_at: string;
  paused: number;
}

export const botsTable = (db: Database.Database) => tableOf<BotDbRow>(db, 'bots', 'id');

/** Mọi bot theo created_at (cùng giờ thì theo thứ tự thêm vào, như rowid cũ). */
export function listBots(db: Database.Database): BotDbRow[] {
  return botsTable(db)
    .all()
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
}

export const botById = (db: Database.Database, id: string | null | undefined): BotDbRow | undefined => (id ? botsTable(db).get(id) : undefined);

/** Bot dùng được: chưa tạm dừng và có khoá Bot API. */
export const usableBot = (b: BotDbRow) => !b.paused && !!b.key_cipher;

/** Bot đầu tiên dùng được của một vai trò. */
export const firstUsableBot = (db: Database.Database, role: BotRole): BotDbRow | undefined => listBots(db).find((b) => b.role === role && usableBot(b));

/** Bot có tên (không phân biệt hoa thường), ưu tiên bot đã có khoá. */
export const botByName = (db: Database.Database, name: string): BotDbRow | undefined => {
  const n = name.toLowerCase();
  return listBots(db)
    .filter((b) => b.name.toLowerCase() === n)
    .sort((a, b) => Number(!a.key_cipher) - Number(!b.key_cipher))[0];
};

/** Bot theo tên, bot_id GenBot hoặc id (không phân biệt hoa thường). */
export const findBot = (db: Database.Database, q: string): BotDbRow | undefined => {
  const n = q.toLowerCase();
  return listBots(db).find((b) => b.name.toLowerCase() === n || b.bot_id.toLowerCase() === n || b.id === q);
};

// ---------- bot_runs ----------

export interface BotRunInput {
  botId: string;
  at: string;
  day: string;
  ok: boolean;
  error: string | null;
  chars: number;
}

const pendingRuns = new Set<Promise<void>>();

/** Chờ các lượt ghi bot_runs đang dở (test, tắt server). */
export async function waitBotRuns(): Promise<void> {
  await Promise.all([...pendingRuns]);
}

/** Ghi một lượt chạy. Không ném lỗi: sổ hỏng không được làm hỏng lượt chạy. */
export function recordBotRun(db: Database.Database, r: BotRunInput): Promise<void> {
  const p = writeRun(db, r);
  pendingRuns.add(p);
  void p.finally(() => pendingRuns.delete(p));
  return p;
}

async function writeRun(db: Database.Database, r: BotRunInput): Promise<void> {
  try {
    const pg = await corePgOf(db);
    await pg.insertInto('bot_runs').values({ bot_id: r.botId, at: r.at, day: r.day, ok: r.ok ? 1 : 0, error: r.error, chars: r.chars }).execute();
  } catch (e) {
    console.error(`[bots] ghi bot_runs hỏng: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function countRunsOnDay(db: Database.Database, botId: string, day: string): Promise<number> {
  const pg = await corePgOf(db);
  const r = await pg.selectFrom('bot_runs').select((eb) => eb.fn.countAll<string>().as('n')).where('bot_id', '=', botId).where('day', '=', day).executeTakeFirst();
  return Number(r?.n ?? 0);
}
