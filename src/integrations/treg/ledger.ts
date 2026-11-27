/**
 * The Treg spend log: one row per paid-call attempt, with what treg charged (`X-Treg-Cost-Micro`) and
 * its call id (`X-Treg-Call-Id`), so the owner can reconcile with treg.to and the spend caps can be
 * checked before the next call. Bodies and answers are never stored.
 *
 * The table belongs to the integration layer and is created on first use (CREATE IF NOT EXISTS), so
 * no core migration number is taken while other branches add theirs. Fold it into a core migration
 * when convenient; the statement is idempotent.
 */
import type { DB } from '../../core/db.js';

const DDL = `
CREATE TABLE IF NOT EXISTS integration_treg_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,               -- 'module:<id>' or 'owner'
  endpoint_id TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT '',
  ok INTEGER NOT NULL,
  status INTEGER,                    -- HTTP status, null when no answer came back
  error_code TEXT NOT NULL DEFAULT '',
  call_id TEXT,                      -- X-Treg-Call-Id
  cost_micro INTEGER NOT NULL DEFAULT 0, -- X-Treg-Cost-Micro, or the reserved amount when uncertain
  estimate_micro INTEGER NOT NULL DEFAULT 0,
  uncertain INTEGER NOT NULL DEFAULT 0,  -- 1: no answer (timeout), the provider may have charged; counted at the reserved amount
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL        -- unix seconds
);
CREATE INDEX IF NOT EXISTS idx_integration_treg_calls_created ON integration_treg_calls(created_at);
`;

const ready = new WeakSet<object>();

export interface TregCallRow {
  id: number;
  actor: string;
  endpointId: string;
  purpose: string;
  ok: boolean;
  status: number | null;
  errorCode: string;
  callId: string | null;
  costMicro: number;
  estimateMicro: number;
  uncertain: boolean;
  durationMs: number;
  createdAt: string;
}

export interface TregCallRecord {
  actor: string;
  endpointId: string;
  purpose?: string;
  ok: boolean;
  status: number | null;
  errorCode?: string;
  callId: string | null;
  costMicro: number;
  estimateMicro: number;
  uncertain?: boolean;
  durationMs: number;
}

type Raw = Record<string, unknown>;
const toRow = (r: Raw): TregCallRow => ({
  id: r.id as number,
  actor: r.actor as string,
  endpointId: r.endpoint_id as string,
  purpose: r.purpose as string,
  ok: r.ok === 1,
  status: (r.status as number | null) ?? null,
  errorCode: r.error_code as string,
  callId: (r.call_id as string | null) ?? null,
  costMicro: r.cost_micro as number,
  estimateMicro: r.estimate_micro as number,
  uncertain: r.uncertain === 1,
  durationMs: r.duration_ms as number,
  createdAt: new Date((r.created_at as number) * 1000).toISOString(),
});

export function createTregLedger(db: DB, now: () => Date = () => new Date()) {
  if (!ready.has(db)) {
    db.exec(DDL);
    ready.add(db);
  }
  const sec = () => Math.floor(now().getTime() / 1000);
  return {
    insert(r: TregCallRecord): void {
      db.prepare(
        `INSERT INTO integration_treg_calls (actor, endpoint_id, purpose, ok, status, error_code, call_id, cost_micro, estimate_micro, uncertain, duration_ms, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(r.actor, r.endpointId, (r.purpose ?? '').slice(0, 200), r.ok ? 1 : 0, r.status, r.errorCode ?? '', r.callId, Math.max(0, Math.round(r.costMicro)),
        Math.max(0, Math.round(r.estimateMicro)), r.uncertain ? 1 : 0, Math.max(0, Math.round(r.durationMs)), sec());
    },
    /** micro-USD charged (or counted as possibly charged) since this time */
    spentSince(since: Date): number {
      return (db.prepare('SELECT COALESCE(SUM(cost_micro), 0) AS n FROM integration_treg_calls WHERE created_at >= ?')
        .get(Math.floor(since.getTime() / 1000)) as { n: number }).n;
    },
    recent(limit = 20): TregCallRow[] {
      return (db.prepare('SELECT * FROM integration_treg_calls ORDER BY id DESC LIMIT ?').all(Math.max(1, Math.min(200, limit))) as Raw[]).map(toRow);
    },
  };
}

export type TregLedger = ReturnType<typeof createTregLedger>;

/** Local midnight today and the first day of this month, in the server's time zone (what the owner calls "hôm nay"). */
export function periodStarts(now: Date): { day: Date; month: Date } {
  return {
    day: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    month: new Date(now.getFullYear(), now.getMonth(), 1),
  };
}
