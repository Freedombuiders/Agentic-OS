// Đội bot Spa — bản Postgres của repo.ts. spa_bot_settings.json là jsonb (driver trả object, không phải chuỗi).
import { spaBotSettingsSchema, SPA_BOT_SETTINGS_DEFAULT, type SpaBotSettings } from '@aios/shared';
import type { PgImpl } from '../db/bind.js';
import type { SpaExec } from '../db/pg.js';
import { auditPg } from '../db/shared-pg.js';
import type { BotOps } from './store.js';

const fresh = (): SpaBotSettings => ({ ...SPA_BOT_SETTINGS_DEFAULT, routines: {} });

function parseSettings(json: unknown): SpaBotSettings {
  // Phòng khi dữ liệu nhập từ SQLite còn là chuỗi JSON nằm trong jsonb.
  let v = json;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return fresh();
    }
  }
  const r = spaBotSettingsSchema.safeParse(v);
  return r.success ? r.data : fresh();
}

async function readSettings(x: SpaExec, lock: boolean): Promise<SpaBotSettings> {
  let q = x.selectFrom('spa_bot_settings').select('json').where('id', '=', 1);
  if (lock) q = q.forUpdate();
  const row = await q.executeTakeFirst();
  return row ? parseSettings(row.json) : fresh();
}

async function getBotSettings(x: SpaExec): Promise<SpaBotSettings> {
  return readSettings(x, false);
}

/** Gộp phần gửi lên vào cài đặt hiện tại. Khoá hàng khi đọc để hai lần lưu (vd. hai routine bật cùng lúc) không ghi đè nhau. */
async function saveBotSettings(x: SpaExec, patch: Partial<SpaBotSettings>): Promise<SpaBotSettings> {
  // Chưa có hàng thì FOR UPDATE không khoá được gì → chèn hàng mặc định trước (lần chèn trùng chờ rồi bỏ qua).
  await x
    .insertInto('spa_bot_settings')
    .values({ id: 1, json: JSON.stringify(fresh()) })
    .onConflict((oc) => oc.column('id').doNothing())
    .execute();
  const cur = await readSettings(x, true);
  const next = spaBotSettingsSchema.parse({
    ...cur,
    ...patch,
    routines: patch.routines ? { ...cur.routines, ...patch.routines } : cur.routines,
  });
  for (const k of Object.keys(next.routines) as (keyof typeof next.routines)[]) if (!next.routines[k]) delete next.routines[k];
  const json = JSON.stringify(next);
  await x
    .insertInto('spa_bot_settings')
    .values({ id: 1, json })
    .onConflict((oc) => oc.column('id').doUpdateSet({ json }))
    .execute();
  return next;
}

async function updateBotSettings(x: SpaExec, patch: Partial<SpaBotSettings>, actorId: string): Promise<SpaBotSettings> {
  const next = await saveBotSettings(x, patch);
  await auditPg(x, { actorId, action: 'bot.settings', entity: 'spa_bot', entityId: 'settings', after: patch });
  return next;
}

async function botCustomer(x: SpaExec, id: string): Promise<{ code: string; full_name: string; deleted: boolean } | null> {
  const r = await x.selectFrom('spa_customer').select(['code', 'full_name', 'deleted_at']).where('id', '=', id).executeTakeFirst();
  return r ? { code: r.code, full_name: r.full_name, deleted: !!r.deleted_at } : null;
}

async function auditBot(x: SpaExec, e: { actorId: string; action: string; entityId: string; after?: unknown }): Promise<void> {
  await auditPg(x, { actorId: e.actorId, action: e.action, entity: 'spa_bot', entityId: e.entityId, after: e.after });
}

export const botPgImpl: PgImpl<BotOps> = { getBotSettings, saveBotSettings, updateBotSettings, botCustomer, auditBot };
