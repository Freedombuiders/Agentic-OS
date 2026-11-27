// Treg (treg.to) calls through the shared spend ledger (spend.ts), for every module that buys data from Treg.
//
// Two layers of money control, both checked before anything is sent:
//   1. the owner's Treg caps (day, month, per call) in Kết nối › Treg, enforced by core (ctx.integrations.treg());
//   2. the module's own monthly Treg budget, enforced here by reserveSpend: a call is refused (BudgetError) when the
//      month's Treg spend of the module plus the reservation would pass it.
// The reservation is also sent as the call's ceiling (X-Treg-Route-Max-Cost), so Treg never charges more than what
// was held. The call id (X-Treg-Call-Id) is written as soon as the answer arrives; the charge is X-Treg-Cost-Micro.
// A refusal (403/402/4xx, or one of core's own refusals) created nothing and settles at 0; a timeout or a lost
// connection settles at the reservation (Treg may have billed it; the owner reconciles with the call id on treg.to).
//
// Module code never chooses a Treg endpoint from agent output: the ids are pinned in code (treg-source.ts and the
// modules' own source files).
import type { DB } from '../../../src/core/db.js';
import { TregError, type TregCallResult, type TregErrorCode, type TregModuleClient } from '../../../src/modules/sdk.js';
import { runWithBudget, type Charge } from './spend.js';

/** Where the owner connects Treg and allows modules ("Module được dùng Treg"). */
export const TREG_CONNECT_LINK = '/connections?service=treg';

/**
 * Held in the ledger before each call, and the most Treg may charge for it. The pinned endpoints cost $0.0005–$0.0024
 * a call in the catalog (27/11/2026), so one cent leaves room for a price change without letting a call run away.
 */
export const TREG_RESERVE_USD = 0.01;

/** Treg answers that stop every further Treg call of this pass (the next ones would be refused the same way). */
const STOP_CODES: ReadonlySet<TregErrorCode> = new Set<TregErrorCode>(['not_connected', 'not_allowed', 'cap_day', 'cap_month', 'cap_call', 'balance', 'auth', 'org_required']);
/** No answer: Treg may have run the call and billed it. */
const UNKNOWN_CODES: ReadonlySet<TregErrorCode> = new Set<TregErrorCode>(['timeout', 'network', 'bad_response']);

/** The module may not call Treg right now (not connected, or not in the owner's list). Nothing was reserved. */
export class TregUnavailableError extends Error {
  readonly link = TREG_CONNECT_LINK;
  constructor(readonly code: 'not_connected' | 'not_allowed', message: string) {
    super(message);
    this.name = 'TregUnavailableError';
  }
}

/** A failed Treg call, with what the spend ledger needs (`atStart` + numeric `status` = refused, settled at 0). */
export class TregCallError extends Error {
  readonly link = TREG_CONNECT_LINK;
  readonly status: number;
  constructor(
    readonly code: TregErrorCode,
    message: string,
    status: number | undefined,
    /** nothing was created on Treg's side: the ledger settles the row at 0 */
    readonly atStart: boolean,
    readonly callId: string | null,
  ) {
    super(message);
    this.name = 'TregCallError';
    this.status = status ?? 0;
  }

  /** Every further Treg call of this pass would be refused the same way (cap reached, no balance, token refused…). */
  get stop(): boolean {
    return STOP_CODES.has(this.code);
  }
}

export interface BudgetedTregCall {
  db: DB;
  /** module recorded in the ledger, e.g. 'dream' */
  module: string;
  /** a few words for both ledgers; no customer data */
  purpose: string;
  /** the module's monthly Treg budget; null = record only */
  budgetUsd: number | null;
  /** held before the call and sent as its ceiling (default TREG_RESERVE_USD) */
  reserveUsd?: number;
  body?: unknown;
  query?: Record<string, string | number | boolean>;
  signal?: AbortSignal;
  onCharge?: (c: Charge) => void;
}

/**
 * One paid Treg call with the money held first. Throws TregUnavailableError (nothing reserved), BudgetError (nothing
 * sent) or TregCallError.
 */
export async function callTregBudgeted<T>(treg: TregModuleClient, endpointId: string, o: BudgetedTregCall): Promise<TregCallResult<T>> {
  const a = treg.available();
  if (!a.ok) throw new TregUnavailableError(a.code, a.reason);
  const reserveUsd = o.reserveUsd ?? TREG_RESERVE_USD;
  return runWithBudget(
    o.db,
    { provider: 'treg', module: o.module, purpose: o.purpose, target: endpointId, reserveUsd, budgetUsd: o.budgetUsd },
    async (hooks) => {
      let res: TregCallResult<T>;
      try {
        res = await treg.call<T>(endpointId, {
          ...(o.body !== undefined ? { body: o.body } : {}),
          ...(o.query ? { query: o.query } : {}),
          purpose: `${o.module}: ${o.purpose}`.slice(0, 120),
          maxCostUsd: reserveUsd,
          ...(o.signal ? { signal: o.signal } : {}),
        });
      } catch (e) {
        if (!(e instanceof TregError)) throw e; // unknown: settled at the reservation
        const callId = e.callId ?? null;
        if (e.costMicro && e.costMicro > 0) {
          // the provider billed a failed call (a per-call endpoint that refused the input)
          hooks.onStarted?.(callId ?? '', null);
          hooks.onFinished?.({ status: e.code, costUsd: e.costMicro / 1e6 });
          throw new TregCallError(e.code, e.message, e.status, false, callId);
        }
        if (UNKNOWN_CODES.has(e.code)) {
          if (callId) hooks.onStarted?.(callId, null);
          throw new TregCallError(e.code, e.message, e.status, false, callId);
        }
        throw new TregCallError(e.code, e.message, e.status, true, callId);
      }
      hooks.onStarted?.(res.callId ?? '', null);
      // no X-Treg-Cost-Micro = the team's own provider key served it: 0
      hooks.onFinished?.({ status: 'ok', costUsd: res.costUsd });
      return res;
    },
    o.onCharge,
  );
}
