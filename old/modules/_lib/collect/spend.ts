// One spend ledger for paid data providers, for the whole app (Radar and Dream 100 both write here), plus the shared
// key store for the Apify token rotation. Provider-agnostic: a row names its provider ('apify' today; a pay-per-call
// gateway such as Treg later), what it ran (`target`: an actor id, an endpoint id), the provider's own id for the run or
// call (`external_id`), the reservation and the actual cost. Money is handled before, not after:
//   1. reserve: before a paid call runs, a row holds `reserved_usd`; a module with a monthly budget is refused when its
//      month (spent + open reservations + this one) would pass the budget. Nothing is sent to the provider then.
//   2. started: the provider's run/call id is written the moment the provider accepted it, so a crash cannot lose it.
//   3. settle: the cost the provider reported, or, when it reported none, the reservation (never 0). A call the
//      provider refused (nothing created) settles at 0. A start whose answer was lost (network) settles at the
//      reservation.
//   4. reconcile (module start): rows left open by an earlier process go to a provider-specific resolver (Apify: look
//      the run up by id and abort it if still going). Rows without an id settle at their reservation.
// Budgets are per module and per provider. The tables are created on first use and belong to no module, so removing
// Radar or Dream keeps the history.
import crypto from 'node:crypto';
import type { DB } from '../../../src/core/db.js';
import type { RotationStore } from './apify.js';

/** This process. Rows reserved by another boot and still open were interrupted. */
export const BOOT_ID = crypto.randomUUID();

const VN_OFFSET_MS = 7 * 3600_000;
/** YYYY-MM in Asia/Ho_Chi_Minh. */
export const monthOf = (ms: number): string => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 7);

const ready = new WeakSet<object>();

export function ensureSpendTables(db: DB): void {
  if (ready.has(db)) return;
  db.exec(`
CREATE TABLE IF NOT EXISTS collect_spend (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  provider     TEXT NOT NULL,                 -- apify | treg | …
  module       TEXT NOT NULL,                 -- radar | dream
  purpose      TEXT NOT NULL,                 -- what it was for, e.g. "quét kênh @bepnhamoc"
  target       TEXT NOT NULL,                 -- Apify actor id, gateway endpoint id…
  month        TEXT NOT NULL,                 -- YYYY-MM, Asia/Ho_Chi_Minh, of the reservation
  reserved_usd REAL NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('reserved', 'running', 'done', 'not_started', 'lost')),
  external_id  TEXT,                          -- the provider's run / call id, written as soon as it exists
  key_fp       TEXT,                          -- short hash of the key that ran it (never the key)
  boot_id      TEXT NOT NULL,
  cost_usd     REAL,                          -- what the provider reported; NULL = it did not say
  charged_usd  REAL,                          -- what counts against budgets; NULL while open
  note         TEXT,
  created_at   INTEGER NOT NULL,
  finished_at  INTEGER
);
CREATE INDEX IF NOT EXISTS collect_spend_month ON collect_spend(month, provider, module);
CREATE INDEX IF NOT EXISTS collect_spend_open ON collect_spend(status, provider);
CREATE TABLE IF NOT EXISTS apify_kv (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);`);
  ready.add(db);
}

/** The Apify token rotation's cursor and resting marks, shared by every module that calls Apify. */
export function apifyKeyStore(db: DB): RotationStore {
  ensureSpendTables(db);
  return {
    get: (k) => (db.prepare('SELECT value FROM apify_kv WHERE key = ?').get(k) as { value: string } | undefined)?.value ?? null,
    set: (k, v) => void db.prepare('INSERT INTO apify_kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v),
  };
}

export type SpendStatus = 'reserved' | 'running' | 'done' | 'not_started' | 'lost';

export interface SpendRow {
  id: number;
  provider: string;
  module: string;
  purpose: string;
  target: string;
  month: string;
  reserved_usd: number;
  status: SpendStatus;
  external_id: string | null;
  key_fp: string | null;
  boot_id: string;
  cost_usd: number | null;
  charged_usd: number | null;
  note: string | null;
  created_at: number;
  finished_at: number | null;
}

const PROVIDER_NAME: Record<string, string> = { apify: 'Apify', treg: 'Treg' };
export const providerName = (p: string): string => PROVIDER_NAME[p] ?? p;

export const usd = (n: number): string => `${n.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;

/** The monthly budget would be passed: nothing was sent to the provider. */
export class BudgetError extends Error {
  readonly code = 'budget';
  constructor(readonly spentUsd: number, readonly budgetUsd: number, readonly reserveUsd: number, readonly provider = 'apify') {
    super(budgetUsd <= 0
      ? `Chưa đặt ngân sách ${providerName(provider)} mỗi tháng nên không chạy ${providerName(provider)}.`
      : `Hết ngân sách ${providerName(provider)} tháng này: đã tính ${usd(spentUsd)} trên ${usd(budgetUsd)}, lượt chạy tiếp cần giữ ${usd(reserveUsd)}.`);
    this.name = 'BudgetError';
  }
}

const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** What counts against the month: settled rows at their charge, open rows at their reservation. */
export function monthSpent(db: DB, opts: { provider?: string; module?: string; now?: number } = {}): number {
  ensureSpendTables(db);
  const where = ['month = ?'];
  const args: unknown[] = [monthOf(opts.now ?? Date.now())];
  if (opts.provider) { where.push('provider = ?'); args.push(opts.provider); }
  if (opts.module) { where.push('module = ?'); args.push(opts.module); }
  const r = db.prepare(`SELECT COALESCE(SUM(COALESCE(charged_usd, reserved_usd)), 0) AS s FROM collect_spend WHERE ${where.join(' AND ')}`).get(...args) as { s: number };
  return round4(r.s);
}

export interface ReserveInput {
  provider: string;
  module: string;
  purpose: string;
  /** what runs: an Apify actor id, a gateway endpoint id */
  target: string;
  reserveUsd: number;
  /** monthly budget of this module for this provider; null = no budget (the run is still recorded) */
  budgetUsd: number | null;
  now?: number;
  bootId?: string;
}

/** Hold money for one run, or throw BudgetError. Returns the ledger row id. */
export function reserveSpend(db: DB, input: ReserveInput): number {
  ensureSpendTables(db);
  const now = input.now ?? Date.now();
  const reserve = Math.max(0, input.reserveUsd);
  return db.transaction(() => {
    if (input.budgetUsd !== null) {
      const spent = monthSpent(db, { provider: input.provider, module: input.module, now });
      if (input.budgetUsd <= 0 || spent + reserve > input.budgetUsd + 1e-9) throw new BudgetError(spent, Math.max(0, input.budgetUsd), reserve, input.provider);
    }
    return Number(
      db
        .prepare("INSERT INTO collect_spend (provider, module, purpose, target, month, reserved_usd, status, boot_id, created_at) VALUES (?, ?, ?, ?, ?, ?, 'reserved', ?, ?)")
        .run(input.provider, input.module, input.purpose.slice(0, 200), input.target, monthOf(now), reserve, input.bootId ?? BOOT_ID, now).lastInsertRowid,
    );
  })();
}

export function markStarted(db: DB, id: number, externalId: string, keyFp: string | null): void {
  db.prepare("UPDATE collect_spend SET status = 'running', external_id = ?, key_fp = ? WHERE id = ?").run(externalId, keyFp, id);
}

/** Close a row. `costUsd` null = unknown: the row is charged its reservation. 'not_started' is charged 0. */
export function settleSpend(db: DB, id: number, s: { status: 'done' | 'not_started' | 'lost'; costUsd: number | null; note?: string | null; now?: number }): Charge {
  const row = db.prepare('SELECT reserved_usd FROM collect_spend WHERE id = ?').get(id) as { reserved_usd: number } | undefined;
  const reserved = row?.reserved_usd ?? 0;
  const known = s.status === 'not_started' || s.costUsd !== null;
  const charged = s.status === 'not_started' ? 0 : s.costUsd ?? reserved;
  db.prepare('UPDATE collect_spend SET status = ?, cost_usd = ?, charged_usd = ?, note = ?, finished_at = ? WHERE id = ?')
    .run(s.status, s.status === 'not_started' ? 0 : s.costUsd, charged, s.note ?? null, s.now ?? Date.now(), id);
  return { chargedUsd: charged, known };
}

/** What a provider client reports while it works (the Apify client's RunHooks have this shape). */
export interface SpendHooks {
  /** the provider accepted the run / call and gave it this id */
  onStarted?: (externalId: string, keyFingerprint: string | null) => void;
  /** it ended; costUsd null = the provider did not say */
  onFinished?: (end: { status: string; costUsd: number | null }) => void;
}

export interface Charge {
  /** what this run counts against the month */
  chargedUsd: number;
  /** false: the provider gave no cost, so the reservation was counted */
  known: boolean;
}

/**
 * A failure before the provider created anything costs nothing: the client's error says so with `atStart: true`
 * and a numeric HTTP `status` (a refusal). Anything else before a start is unknown.
 */
const refusedAtStart = (e: unknown): string | null => {
  const x = e as { atStart?: unknown; status?: unknown; message?: unknown } | null;
  return x && x.atStart === true && typeof x.status === 'number' ? String(x.message ?? 'bị từ chối') : null;
};

/**
 * Reserve, run `fn` with the hooks that record the run id and the end, then settle. BudgetError is thrown before
 * `fn` runs. `onCharge` is called once, also when `fn` throws (a failed run may still cost money).
 */
export async function runWithBudget<T>(db: DB, input: ReserveInput, fn: (hooks: SpendHooks) => Promise<T>, onCharge?: (c: Charge) => void): Promise<T> {
  const id = reserveSpend(db, input);
  let started = false;
  let end: { status: string; costUsd: number | null } | null = null;
  const hooks: SpendHooks = {
    onStarted: (externalId, fp) => {
      started = true;
      markStarted(db, id, externalId, fp);
    },
    onFinished: (e) => {
      end = { status: e.status, costUsd: e.costUsd };
    },
  };
  const close = (err: unknown): Charge => {
    const done = end as { status: string; costUsd: number | null } | null;
    if (done) return settleSpend(db, id, { status: 'done', costUsd: done.costUsd, note: ['SUCCEEDED', 'ok'].includes(done.status) ? null : done.status });
    if (started) return settleSpend(db, id, { status: 'lost', costUsd: null, note: 'Mất dấu lượt chạy, tính bằng số đã giữ.' });
    const refusal = refusedAtStart(err);
    if (refusal) return settleSpend(db, id, { status: 'not_started', costUsd: 0, note: refusal });
    return settleSpend(db, id, { status: 'lost', costUsd: null, note: `Không rõ ${providerName(input.provider)} đã nhận lượt chạy chưa, tính bằng số đã giữ.` });
  };
  // settle first, then tell the caller (an optional call would skip evaluating its argument)
  let v: T;
  try {
    v = await fn(hooks);
  } catch (e) {
    const c = close(e);
    onCharge?.(c);
    throw e;
  }
  const c = close(null);
  onCharge?.(c);
  return v;
}

export interface ReconcileResult {
  settled: number;
  aborted: number;
  /** still open: the provider could not be asked (left counted at the reservation, tried again next start) */
  open: number;
}

/** A provider-specific look at one open row: its final cost (stopping it first if still going), or 'unreachable'. */
export type SpendResolver = (row: SpendRow) => Promise<{ costUsd: number | null; note: string; aborted?: boolean } | 'unreachable'>;

/**
 * Close what an earlier process left open, for one provider. Rows without an external id settle at their
 * reservation; the others go through `resolve`.
 */
export async function reconcileSpend(
  db: DB,
  opts: { provider: string; resolve: SpendResolver; module?: string; currentBoot?: string; now?: number },
): Promise<ReconcileResult> {
  ensureSpendTables(db);
  const args: unknown[] = [opts.provider, opts.currentBoot ?? BOOT_ID];
  if (opts.module) args.push(opts.module);
  const rows = db
    .prepare(`SELECT * FROM collect_spend WHERE status IN ('reserved', 'running') AND provider = ? AND boot_id != ? ${opts.module ? 'AND module = ?' : ''} ORDER BY id`)
    .all(...args) as SpendRow[];
  const out: ReconcileResult = { settled: 0, aborted: 0, open: 0 };
  for (const r of rows) {
    if (!r.external_id) {
      settleSpend(db, r.id, { status: 'lost', costUsd: null, note: 'Máy tắt giữa chừng, không rõ lượt chạy đã bắt đầu chưa: tính bằng số đã giữ.', now: opts.now });
      out.settled++;
      continue;
    }
    let res: Awaited<ReturnType<SpendResolver>>;
    try {
      res = await opts.resolve(r);
    } catch {
      res = 'unreachable';
    }
    if (res === 'unreachable') {
      out.open++;
      continue;
    }
    if (res.aborted) out.aborted++;
    settleSpend(db, r.id, { status: 'done', costUsd: res.costUsd, note: res.note, now: opts.now });
    out.settled++;
  }
  return out;
}

export function listSpend(db: DB, opts: { month?: string; limit?: number } = {}): SpendRow[] {
  ensureSpendTables(db);
  return db.prepare('SELECT * FROM collect_spend WHERE month = ? ORDER BY id DESC LIMIT ?').all(opts.month ?? monthOf(Date.now()), opts.limit ?? 50) as SpendRow[];
}

export interface MonthSummary {
  month: string;
  totalUsd: number;
  /** one line per provider and module: charged + open reservations */
  lines: { provider: string; module: string; usd: number; runs: number }[];
  /** settled rows whose cost the provider did not report (counted at their reservation) */
  unknown: number;
  open: number;
  runs: number;
}

export function monthSummary(db: DB, now = Date.now()): MonthSummary {
  ensureSpendTables(db);
  const month = monthOf(now);
  const rows = db
    .prepare(`SELECT provider, module, COUNT(*) AS n, SUM(COALESCE(charged_usd, reserved_usd)) AS s,
                     SUM(CASE WHEN status IN ('done', 'lost') AND cost_usd IS NULL THEN 1 ELSE 0 END) AS unk,
                     SUM(CASE WHEN status IN ('reserved', 'running') THEN 1 ELSE 0 END) AS open
              FROM collect_spend WHERE month = ? GROUP BY provider, module ORDER BY provider, module`)
    .all(month) as { provider: string; module: string; n: number; s: number; unk: number; open: number }[];
  return {
    month,
    totalUsd: round4(rows.reduce((a, r) => a + r.s, 0)),
    lines: rows.map((r) => ({ provider: r.provider, module: r.module, usd: round4(r.s), runs: r.n })),
    unknown: rows.reduce((a, r) => a + r.unk, 0),
    open: rows.reduce((a, r) => a + r.open, 0),
    runs: rows.reduce((a, r) => a + r.n, 0),
  };
}
