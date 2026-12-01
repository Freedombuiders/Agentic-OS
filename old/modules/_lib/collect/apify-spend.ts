// Apify runs through the shared spend ledger (spend.ts): reserve before the actor starts, save the run id at once,
// settle with Apify's cost (or the reservation when Apify gives none), and reconcile half-finished runs at start.
import type { DB } from '../../../src/core/db.js';
import { abortRun, getRun, runActorRotating, runCost, tokenFingerprint, type RotatingOptions, type RunResult } from './apify.js';
import { apifyKeyStore, reconcileSpend, runWithBudget, type Charge, type ReconcileResult } from './spend.js';

export interface BudgetedApifyRun extends Omit<RotatingOptions, 'store' | 'onStarted' | 'onFinished'> {
  db: DB;
  module: string;
  purpose: string;
  /** held before the run starts; counted when Apify does not report the cost */
  reserveUsd: number;
  /** this module's monthly Apify budget; null = record only */
  budgetUsd: number | null;
  /** also tell Apify never to charge more than the reservation (pay-per-event actors honour it) */
  capAtReserve?: boolean;
  store?: RotatingOptions['store'];
  onCharge?: (c: Charge) => void;
}

/** One actor run on the next token in turn, with the money held first. Throws BudgetError before calling Apify. */
export function runApifyBudgeted(actorId: string, input: Record<string, unknown>, o: BudgetedApifyRun): Promise<RunResult & { keyIndex: number }> {
  const { db, module, purpose, reserveUsd, budgetUsd, capAtReserve, onCharge, store, ...rest } = o;
  return runWithBudget(
    db,
    { provider: 'apify', module, purpose, target: actorId, reserveUsd, budgetUsd },
    (hooks) =>
      runActorRotating(actorId, input, {
        ...rest,
        ...(capAtReserve ? { maxTotalChargeUsd: reserveUsd } : {}),
        store: store ?? apifyKeyStore(db),
        onStarted: (id, fp) => hooks.onStarted?.(id, fp),
        onFinished: (end) => hooks.onFinished?.(end),
      }),
    onCharge,
  );
}

/** Settle Apify rows an earlier process left open: runs still going are aborted, then charged what Apify says. */
export function reconcileApifySpend(db: DB, opts: { tokens: string[]; fetchImpl?: typeof fetch; module?: string; currentBoot?: string }): Promise<ReconcileResult> {
  const byFp = new Map(opts.tokens.map((t) => [tokenFingerprint(t), t]));
  return reconcileSpend(db, {
    provider: 'apify',
    module: opts.module,
    currentBoot: opts.currentBoot,
    resolve: async (row) => {
      const token = row.key_fp ? byFp.get(row.key_fp) : undefined;
      if (!token) return { costUsd: null, note: 'Không còn token đã chạy lượt này: tính bằng số đã giữ.' };
      let run = await getRun(row.external_id!, token, opts.fetchImpl);
      let aborted = false;
      if (!['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(String(run.status ?? ''))) {
        run = (await abortRun(row.external_id!, token, opts.fetchImpl)) ?? run;
        aborted = true;
      }
      return { costUsd: runCost(run), note: `Đối soát lúc khởi động: ${String(run.status ?? 'không rõ')}${aborted ? ', đã dừng lượt chạy' : ''}`, aborted };
    },
  });
}
