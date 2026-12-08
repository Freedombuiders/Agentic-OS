// Đội bot Spa — phần dữ liệu spa (SQLite cũ). Bản Postgres: pg.ts; route/team.ts gọi qua store.ts.
// Bảng AIOS `bots`, `agent_tasks` KHÔNG thuộc đây: luôn đọc SQLite ctx.db (adapter hai nguồn, chỉ đọc — team.ts).
import type Database from 'better-sqlite3';
import type { SpaBotSettings } from '@aios/shared';
import { audit } from '../audit.js';
import { saveBotSettings } from './settings.js';

export { getBotSettings, saveBotSettings } from './settings.js';

/** PATCH /bots/settings: lưu cài đặt + nhật ký trong CÙNG transaction. */
export function updateBotSettings(db: Database.Database, patch: Partial<SpaBotSettings>, actorId: string): SpaBotSettings {
  return db.transaction(() => {
    const next = saveBotSettings(db, patch);
    audit(db, { actorId, action: 'bot.settings', entity: 'spa_bot', entityId: 'settings', after: patch });
    return next;
  })();
}

/** Khách nhắc tới trong lời giao việc. Trả cả khách đã xoá (deleted = true); null = không có. */
export function botCustomer(db: Database.Database, id: string): { code: string; full_name: string; deleted: boolean } | null {
  const r = db.prepare('SELECT code, full_name, deleted_at FROM spa_customer WHERE id = ?').get(id) as
    | { code: string; full_name: string; deleted_at: string | null }
    | undefined;
  return r ? { code: r.code, full_name: r.full_name, deleted: !!r.deleted_at } : null;
}

/** Nhật ký cho thao tác bên GenBot (dựng đội, giao việc, lịch chạy) — không có dữ liệu spa nào để chung transaction. */
export function auditBot(db: Database.Database, e: { actorId: string; action: string; entityId: string; after?: unknown }): void {
  audit(db, { actorId: e.actorId, action: e.action, entity: 'spa_bot', entityId: e.entityId, after: e.after });
}
