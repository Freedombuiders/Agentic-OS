// Cài đặt kế toán (một hàng JSON trong kt_settings).
import type { AiosDb } from '../db.js';
import { ktSettingsSchema, KT_SETTINGS_DEFAULT, type KtSettings } from '@aios/shared';

export async function getSettings(db: AiosDb): Promise<KtSettings> {
  const row = (await db.prepare('SELECT json FROM kt_settings WHERE id = 1').get()) as { json: string } | undefined;
  if (!row) return { ...KT_SETTINGS_DEFAULT, bots: { ...KT_SETTINGS_DEFAULT.bots } };
  try {
    const r = ktSettingsSchema.safeParse(JSON.parse(row.json));
    if (r.success) return r.data;
  } catch {
    /* JSON hỏng: dùng mặc định */
  }
  return { ...KT_SETTINGS_DEFAULT, bots: { ...KT_SETTINGS_DEFAULT.bots } };
}

/** Gộp phần gửi lên vào cài đặt hiện tại rồi kiểm lại bằng schema. Ném ZodError nếu sai. */
export async function saveSettings(db: AiosDb, patch: Record<string, unknown>): Promise<KtSettings> {
  const cur = await getSettings(db);
  const bots = patch.bots && typeof patch.bots === 'object' ? { ...cur.bots, ...(patch.bots as object) } : cur.bots;
  const next = ktSettingsSchema.parse({ ...cur, ...patch, bots });
  await db.prepare('INSERT INTO kt_settings (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json').run(JSON.stringify(next));
  return next;
}
