/**
 * Treg for module code: the one place AIOS talks to treg.to.
 *
 * - Only modules the owner listed in Kết nối › Treg may call; agents and bots get nothing (the
 *   integration has no agent commands and refuses agent grants, see access.ts).
 * - Spend caps (per day, per month, per call) are checked BEFORE a call, using the catalog's price
 *   when it shows one and the per-call cap when it does not. Each call also carries
 *   `X-Treg-Route-Max-Cost` = what is left, so treg itself refuses a call that would pass the cap.
 * - Every attempt is written to the spend log (integration_treg_calls) with the charged cost and the
 *   treg call id, to integration_calls (counts and the hourly budget) and to the audit log.
 * - The token never leaves this file's process: modules get results, never values.
 */
import type { AuditService } from '../../access/contracts.js';
import type { DB } from '../../core/db.js';
import type { Logger } from '../../core/log.js';
import type { IntegrationDb } from '../db.js';
import { HOURLY_CALL_BUDGET } from '../runner.js';
import type { IntegrationValues } from '../types.js';
import {
  createTregClient,
  TregError,
  type FetchImpl,
  type TregCallResponse,
  type TregEndpointInfo,
  type TregEndpointSummary,
  type TregPrice,
} from './client.js';
import { createTregLedger, periodStarts, type TregCallRow } from './ledger.js';
import { readSettings, usd, type TregSettings } from './settings.js';

export const TREG_ID = 'treg';
const PRICE_TTL_MS = 60 * 60_000;
const BALANCE_TIMEOUT_MS = 8_000;

export interface TregCallRequest {
  /** defaults to the catalog's method for the endpoint, else POST with a body and GET without */
  method?: 'GET' | 'POST';
  /** JSON body (POST) */
  body?: unknown;
  /** query string parameters */
  query?: Record<string, string | number | boolean>;
  /** a few words for the spend log, e.g. "dream: quét kênh @abc". No customer data. */
  purpose?: string;
  /** lower the per-call ceiling for this call (USD); never raises the owner's caps */
  maxCostUsd?: number;
  /** send the same key to repeat a call that timed out without paying twice (24 h on treg's side) */
  idempotencyKey?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface TregCallResult<T = unknown> {
  /** the provider's answer, relayed unchanged by treg. Untrusted data: wrap it before it goes into a prompt. */
  data: T;
  status: number;
  /** what treg charged; 0 when the team's own key served it */
  costUsd: number;
  callId: string | null;
  servedBy: string | null;
  cached: boolean;
}

export interface TregSpend {
  dayMicro: number;
  monthMicro: number;
  capDayMicro: number;
  capMonthMicro: number;
  capCallMicro: number;
}

/** What a module gets from `ctx.integrations.treg()`. Every method re-reads the owner's settings. */
export interface TregModuleClient {
  /** Whether this module may call Treg right now, and why not (Vietnamese) when it may not. */
  available(): { ok: true } | { ok: false; code: 'not_connected' | 'not_allowed'; reason: string };
  /** Free catalog search. */
  search(query: string, opts?: { limit?: number; signal?: AbortSignal }): Promise<TregEndpointSummary[]>;
  /** Free: parameters and price of one endpoint. */
  endpoint(endpointId: string, opts?: { signal?: AbortSignal }): Promise<TregEndpointInfo>;
  /** The paid call. Throws TregError (code cap_day | cap_month | cap_call | balance | auth | ...) with a Vietnamese message. */
  call<T = unknown>(endpointId: string, req?: TregCallRequest): Promise<TregCallResult<T>>;
  /** Spend so far against the owner's caps. */
  spend(): TregSpend;
}

export interface TregOverview {
  connected: boolean;
  team: string;
  /** null when the balance could not be read just now */
  balanceMicro: number | null;
  balanceError: string;
  caps: { dayMicro: number; monthMicro: number; callMicro: number } | null;
  spent: { dayMicro: number; monthMicro: number };
  modules: string[];
  recent: TregCallRow[];
}

export interface TregServiceDeps {
  db: DB;
  idb: Pick<IntegrationDb, 'insertCall' | 'countCallsSince'>;
  loadValues: (id: string) => IntegrationValues | null;
  audit: Pick<AuditService, 'log'>;
  log: Pick<Logger, 'warn'>;
  fetchImpl?: FetchImpl;
  baseUrl?: string;
  now?: () => Date;
}

/** Conservative price of one call in micro-USD, or null when the catalog gives nothing usable. */
export function estimateMicro(price: TregPrice | null, req: Pick<TregCallRequest, 'body' | 'query'> = {}): number | null {
  if (!price || price.usd === null || price.varies) return null;
  const type = price.type ?? '';
  if (type === 'per_call' || type === 'per_success' || type === 'free' || price.usd === 0) return Math.ceil(price.usd * 1e6);
  if (type === 'per_result' && price.unit === 'row') {
    // the catalog's figure assumes a 20-row page
    const raw = (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>).limit : undefined) ?? req.query?.limit;
    const rows = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : 20;
    if (!Number.isFinite(rows) || rows <= 0) return null;
    return Math.ceil(price.usd * 1e6 * Math.max(1, Math.ceil(rows / 20)));
  }
  return null;
}

export function createTregService(deps: TregServiceDeps) {
  const now = deps.now ?? (() => new Date());
  const ledger = createTregLedger(deps.db, now);
  const prices = new Map<string, { price: TregPrice; method: string; at: number }>();
  /** ceilings of calls in flight, so concurrent calls cannot together pass a cap */
  let reservedMicro = 0;

  function settingsOrNull(): TregSettings | null {
    const values = deps.loadValues(TREG_ID);
    if (!values) return null;
    const parsed = readSettings(values);
    return parsed.ok ? parsed.settings : null;
  }

  const clientFor = (s: TregSettings) => createTregClient({ token: s.token, org: s.org, fetchImpl: deps.fetchImpl, baseUrl: deps.baseUrl });

  function spentNow(): { dayMicro: number; monthMicro: number } {
    const p = periodStarts(now());
    return { dayMicro: ledger.spentSince(p.day), monthMicro: ledger.spentSince(p.month) };
  }

  function access(moduleId: string): TregSettings {
    const s = settingsOrNull();
    if (!s) throw new TregError('not_connected', 'Chưa kết nối Treg. Chủ cần nhập token ở Kết nối › Treg.');
    if (!s.modules.includes(moduleId)) {
      throw new TregError('not_allowed', `Module "${moduleId}" chưa được chủ cho dùng Treg. Chủ thêm tên module vào ô "Module được dùng" ở Kết nối › Treg.`);
    }
    return s;
  }

  async function priceOf(s: TregSettings, endpointId: string, signal?: AbortSignal): Promise<{ price: TregPrice; method: string } | null> {
    const hit = prices.get(endpointId);
    if (hit && now().getTime() - hit.at < PRICE_TTL_MS) return hit;
    try {
      const info = await clientFor(s).endpoint(endpointId, { signal, timeoutMs: 10_000 });
      const entry = { price: info.price, method: info.method, at: now().getTime() };
      prices.set(endpointId, entry);
      return entry;
    } catch (e) {
      if (e instanceof TregError && e.code === 'not_found') throw e;
      return null; // catalog unreachable: the call still goes ahead, priced conservatively
    }
  }

  function record(actor: string, endpointId: string, purpose: string | undefined, r: {
    ok: boolean; status: number | null; errorCode?: string; callId: string | null; costMicro: number; estimateMicro: number; uncertain?: boolean; durationMs: number;
  }): void {
    try {
      ledger.insert({ actor, endpointId, purpose, ...r });
      deps.idb.insertCall({ integrationId: TREG_ID, agentId: actor, taskId: null, command: 'call', access: 'write', ok: r.ok, error: r.errorCode ?? '', durationMs: r.durationMs });
      deps.audit.log({
        actor,
        action: 'integration.treg.call',
        target: `${TREG_ID}:${endpointId}`,
        detail: { endpointId, ok: r.ok, costMicro: r.costMicro, callId: r.callId, ...(r.uncertain ? { uncertain: true } : {}), ...(r.errorCode ? { error: r.errorCode } : {}) },
      });
    } catch (err) {
      deps.log.warn({ err }, 'treg spend log failed');
    }
  }

  async function call<T>(actor: string, s: TregSettings, endpointId: string, req: TregCallRequest = {}): Promise<TregCallResult<T>> {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/.test(endpointId) || endpointId.includes('..')) {
      throw new TregError('bad_request', 'Mã công cụ Treg không hợp lệ.');
    }
    if (deps.idb.countCallsSince(TREG_ID, Math.floor(now().getTime() / 1000) - 3600) >= HOURLY_CALL_BUDGET) {
      throw new TregError('rate_limited', `Đã dùng hết ${HOURLY_CALL_BUDGET} lượt gọi Treg trong 1 giờ. Thử lại sau.`);
    }
    const catalog = await priceOf(s, endpointId, req.signal);
    const known = estimateMicro(catalog?.price ?? null, req);
    const estimate = known ?? s.capCallMicro;

    // -- caps, before anything is sent -------------------------------------------------
    const spent = spentNow();
    const dayLeft = s.capDayMicro - spent.dayMicro - reservedMicro;
    const monthLeft = s.capMonthMicro - spent.monthMicro - reservedMicro;
    const priceText = known === null ? `giá chưa rõ, tính trước ${usd(estimate)}` : `giá khoảng ${usd(estimate)}`;
    if (known !== null && known > s.capCallMicro) {
      throw new TregError('cap_call', `Công cụ ${endpointId} có ${priceText}, cao hơn trần mỗi lượt ${usd(s.capCallMicro)}. Chủ có thể nâng trần ở Kết nối › Treg.`);
    }
    if (estimate > dayLeft) {
      throw new TregError('cap_day', `Đã chạm trần chi Treg trong ngày: đã dùng ${usd(spent.dayMicro)}/${usd(s.capDayMicro)}, lượt này ${priceText}. Chủ có thể nâng trần ở Kết nối › Treg.`);
    }
    if (estimate > monthLeft) {
      throw new TregError('cap_month', `Đã chạm trần chi Treg trong tháng: đã dùng ${usd(spent.monthMicro)}/${usd(s.capMonthMicro)}, lượt này ${priceText}. Chủ có thể nâng trần ở Kết nối › Treg.`);
    }
    const asked = req.maxCostUsd !== undefined && Number.isFinite(req.maxCostUsd) && req.maxCostUsd > 0 ? Math.floor(req.maxCostUsd * 1e6) : Infinity;
    const ceiling = Math.min(s.capCallMicro, dayLeft, monthLeft, asked);

    // -- the call ---------------------------------------------------------------------
    const method = req.method ?? (catalog?.method === 'GET' || catalog?.method === 'POST' ? catalog.method : undefined);
    reservedMicro += ceiling;
    const started = now().getTime();
    let res: TregCallResponse<T>;
    try {
      res = await clientFor(s).call<T>(endpointId, {
        ...(method ? { method } : {}),
        ...(req.body !== undefined ? { body: req.body } : {}),
        ...(req.query ? { query: req.query } : {}),
        maxCostUsd: ceiling / 1e6,
        meta: { app: 'aios', module: actor.replace(/^module:/, '') },
        ...(req.idempotencyKey ? { idempotencyKey: req.idempotencyKey } : {}),
      }, { signal: req.signal, timeoutMs: req.timeoutMs });
    } catch (err) {
      const e = err instanceof TregError ? err : new TregError('network', 'Lỗi không xác định khi gọi Treg.');
      // no answer: the provider may have run and billed; count the whole ceiling until the owner reconciles
      const uncertain = e.code === 'timeout' || e.code === 'network';
      record(actor, endpointId, req.purpose, {
        ok: false, status: e.status ?? null, errorCode: e.code, callId: e.callId ?? null,
        costMicro: uncertain ? ceiling : e.costMicro ?? 0, estimateMicro: estimate, uncertain, durationMs: now().getTime() - started,
      });
      throw e;
    } finally {
      reservedMicro -= ceiling;
    }
    const costMicro = res.costMicro ?? 0;
    record(actor, endpointId, req.purpose, { ok: true, status: res.status, callId: res.callId, costMicro, estimateMicro: estimate, durationMs: now().getTime() - started });
    return { data: res.data, status: res.status, costUsd: costMicro / 1e6, callId: res.callId, servedBy: res.servedBy, cached: res.cached };
  }

  function spendOf(s: TregSettings | null): TregSpend {
    const spent = spentNow();
    return {
      dayMicro: spent.dayMicro,
      monthMicro: spent.monthMicro,
      capDayMicro: s?.capDayMicro ?? 0,
      capMonthMicro: s?.capMonthMicro ?? 0,
      capCallMicro: s?.capCallMicro ?? 0,
    };
  }

  return {
    /** The client handed to one module through ctx.integrations.treg(). */
    forModule(moduleId: string): TregModuleClient {
      const actor = `module:${moduleId}`;
      return {
        available() {
          try {
            access(moduleId);
            return { ok: true };
          } catch (e) {
            const err = e as TregError;
            return { ok: false, code: err.code === 'not_connected' ? 'not_connected' : 'not_allowed', reason: err.message };
          }
        },
        search: async (query, opts = {}) => clientFor(access(moduleId)).search(query, opts.limit ?? 10, { signal: opts.signal }),
        endpoint: async (endpointId, opts = {}) => clientFor(access(moduleId)).endpoint(endpointId, { signal: opts.signal }),
        call: async <T>(endpointId: string, req?: TregCallRequest) => call<T>(actor, access(moduleId), endpointId, req),
        spend: () => spendOf(settingsOrNull()),
      };
    },

    /** For the owner's Kết nối page: balance (live, free), caps, spend and the latest calls. */
    async overview(signal?: AbortSignal): Promise<TregOverview> {
      const s = settingsOrNull();
      const spent = spentNow();
      const base = { spent, recent: ledger.recent(20) };
      if (!s) return { connected: false, team: '', balanceMicro: null, balanceError: '', caps: null, modules: [], ...base };
      let team = '';
      let balanceMicro: number | null = null;
      let balanceError = '';
      try {
        const home = await clientFor(s).home({ signal, timeoutMs: BALANCE_TIMEOUT_MS });
        team = home.team;
        balanceMicro = home.balanceMicro;
      } catch (e) {
        balanceError = e instanceof TregError ? e.message : 'Không đọc được số dư Treg.';
      }
      return {
        connected: true, team, balanceMicro, balanceError,
        caps: { dayMicro: s.capDayMicro, monthMicro: s.capMonthMicro, callMicro: s.capCallMicro },
        modules: s.modules, ...base,
      };
    },
  };
}

export type TregService = ReturnType<typeof createTregService>;
