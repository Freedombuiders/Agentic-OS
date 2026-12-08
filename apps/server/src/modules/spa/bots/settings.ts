// Cài đặt Đội bot Spa (một hàng JSON trong spa_bot_settings, giống kt_settings).
import type Database from 'better-sqlite3';
import { spaBotSettingsSchema, SPA_BOT_SETTINGS_DEFAULT, type SpaBotSettings } from '@aios/shared';

const fresh = (): SpaBotSettings => ({ ...SPA_BOT_SETTINGS_DEFAULT, routines: {} });

export function getBotSettings(db: Database.Database): SpaBotSettings {
  let row: { json: string } | undefined;
  try {
    row = db.prepare('SELECT json FROM spa_bot_settings WHERE id = 1').get() as { json: string } | undefined;
  } catch {
    return fresh(); // chưa chạy migration 069
  }
  if (!row) return fresh();
  try {
    const r = spaBotSettingsSchema.safeParse(JSON.parse(row.json));
    if (r.success) return r.data;
  } catch {
    /* JSON hỏng: dùng mặc định */
  }
  return fresh();
}

/** Gộp phần gửi lên vào cài đặt hiện tại rồi kiểm lại bằng schema. Ném ZodError nếu sai. */
export function saveBotSettings(db: Database.Database, patch: Partial<SpaBotSettings>): SpaBotSettings {
  const cur = getBotSettings(db);
  const next = spaBotSettingsSchema.parse({
    ...cur,
    ...patch,
    routines: patch.routines ? { ...cur.routines, ...patch.routines } : cur.routines,
  });
  // Bỏ khoá rỗng cho gọn.
  for (const k of Object.keys(next.routines) as (keyof typeof next.routines)[]) if (!next.routines[k]) delete next.routines[k];
  db.prepare('INSERT INTO spa_bot_settings (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json').run(JSON.stringify(next));
  return next;
}
