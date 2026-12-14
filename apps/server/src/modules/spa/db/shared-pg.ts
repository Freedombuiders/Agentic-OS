// Helper Postgres dùng chung cho mọi lát cắt spa: audit trong transaction, kiểm bảng.
import { randomUUID } from 'node:crypto';
import { nextCodePg, type SpaExec } from './pg.js';

export interface SpaAuditEntry {
  entity: string;
  entityId: string;
  action: string;
  before?: unknown;
  after?: unknown;
  actorId: string;
  ip?: string;
}

/** Bản Postgres của audit.ts. Gọi với trx của nghiệp vụ để nhật ký và thay đổi cùng commit hoặc cùng huỷ. */
export async function auditPg(x: SpaExec, e: SpaAuditEntry): Promise<void> {
  await x
    .insertInto('spa_audit_log')
    .values({
      id: randomUUID(),
      entity: e.entity,
      entity_id: e.entityId,
      action: e.action,
      before_json: e.before === undefined ? null : JSON.stringify(e.before),
      after_json: e.after === undefined ? null : JSON.stringify(e.after),
      actor_id: e.actorId,
      ip: e.ip ?? null,
    })
    .execute();
}

/** Bản Postgres của ids.ts cashEntryCode — NƠI DUY NHẤT sinh mã PT-/PC- trên Postgres. */
export async function cashEntryCodePg(x: SpaExec, kind: 'thu' | 'chi'): Promise<string> {
  const pad6 = (n: number) => String(n).padStart(6, '0');
  return kind === 'thu' ? nextCodePg(x, 'cash_in', (n) => `PT-${pad6(n)}`) : nextCodePg(x, 'cash_out', (n) => `PC-${pad6(n)}`);
}
