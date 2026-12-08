import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';

/** Ghi nhật ký cho mọi thao tác chạm vào tiền hoặc số buổi. Không bao giờ xoá bản ghi cũ. */
export function audit(
  db: Database.Database,
  entry: { entity: string; entityId: string; action: string; before?: unknown; after?: unknown; actorId: string; ip?: string },
): void {
  db.prepare(
    `INSERT INTO spa_audit_log (id, entity, entity_id, action, before_json, after_json, actor_id, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(), entry.entity, entry.entityId, entry.action,
    entry.before === undefined ? null : JSON.stringify(entry.before),
    entry.after === undefined ? null : JSON.stringify(entry.after),
    entry.actorId, entry.ip ?? null,
  );
}
