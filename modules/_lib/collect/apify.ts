// Tiny Apify REST client (no SDK), shared by Radar and Dream 100. Moved from modules/radar/server/collectors/apify.ts,
// which re-exports it. The token only ever travels in the Authorization header.
//
// The owner may store up to three tokens (several Apify accounts): runs take them in turn, and a token Apify refuses
// (bad key, no credit, usage limit, rate limit) rests for a while so the next one is used. Where the rotation cursor
// and the resting marks live is a RotationStore the caller passes (the shared apify_kv table in the app).
//
// Money: the caller learns the run id the moment Apify created the run (onStarted) and the final cost when it ended
// (onFinished; null when Apify did not report it). A run that waited too long, or whose caller gave up, is aborted
// on Apify's side (POST /actor-runs/<id>/abort), not just forgotten. Apify is also told the same time limit, so it
// stops the run itself if this process dies.
import { createHash } from 'node:crypto';

const BASE = 'https://api.apify.com/v2';
const DONE = new Set(['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT']);

export class ApifyError extends Error {
  /** `type` is Apify's error type when the body had one; `atStart` marks a refusal before any run existed. */
  constructor(message: string, readonly status?: number, readonly type?: string, readonly atStart = false) { super(message); this.name = 'ApifyError'; }
}

// ── Rotation ────────────────────────────────────────────────────────────

/** Where the rotation cursor and resting tokens live. */
export interface RotationStore { get(key: string): string | null; set(key: string, value: string): void }

export function memoryRotationStore(): RotationStore {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } };
}

// Names kept from Radar, where rotation started, so a resting mark means the same thing for both modules.
const CURSOR_KEY = 'radar.apify.cursor';
const REST_KEY = 'radar.apify.rest';

/** Tokens are never stored: rest marks and the spend ledger use a short hash. */
export function tokenFingerprint(token: string): string {
  return createHash('sha1').update(token).digest('hex').slice(0, 12);
}

function readRest(store: RotationStore): Record<string, number> {
  try {
    const v = JSON.parse(store.get(REST_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/** How long a refused token rests: a bad key a day, a rate limit two minutes, credit or usage limits six hours. */
export function restMsFor(e: ApifyError): number {
  if (e.status === 401) return 24 * 3_600_000;
  if (e.status === 429) return 2 * 60_000;
  return 6 * 3_600_000;
}

/** A refusal at run start that another token may not hit. */
export function isTokenRefusal(e: unknown): e is ApifyError {
  if (!(e instanceof ApifyError) || !e.atStart) return false;
  if (e.status === 401 || e.status === 402 || e.status === 403 || e.status === 429) return true;
  return /usage|limit|credit|not-enough|quota/i.test(e.type ?? '');
}

export function restToken(store: RotationStore, token: string, ms: number, now: number): void {
  const rest = readRest(store);
  for (const [k, until] of Object.entries(rest)) if (until <= now) delete rest[k];
  rest[tokenFingerprint(token)] = now + ms;
  store.set(REST_KEY, JSON.stringify(rest));
}

/**
 * The order to try tokens for one run: from the rotation cursor onwards, resting tokens left out (all of them
 * when every token rests, so a stale mark never blocks the scan). The cursor moves one step per run, so
 * parallel runs spread over the accounts.
 */
export function rotationOrder(tokens: string[], store: RotationStore, now: number): { token: string; index: number }[] {
  const n = tokens.length;
  if (n === 0) return [];
  const cursor = (Number(store.get(CURSOR_KEY)) || 0) % n;
  store.set(CURSOR_KEY, String((cursor + 1) % n));
  const order = Array.from({ length: n }, (_, i) => ({ token: tokens[(cursor + i) % n], index: (cursor + i) % n }));
  const rest = readRest(store);
  const ready = order.filter((o) => !((rest[tokenFingerprint(o.token)] ?? 0) > now));
  return ready.length ? ready : order;
}

// ── One run ─────────────────────────────────────────────────────────────

/** What happened to a run, for the spend ledger. `costUsd` null: Apify did not say (count it conservatively). */
export interface RunEnd { runId: string; status: string; costUsd: number | null }

export interface RunHooks {
  /** Apify created the run: save its id now, before waiting for it. */
  onStarted?: (runId: string, keyFingerprint: string) => void;
  /** The run ended (succeeded, failed, aborted by us or by Apify). Called at most once per started run. */
  onFinished?: (end: RunEnd) => void;
}

export interface RunOptions extends RunHooks {
  token: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  /** Dataset item cap. */
  limit?: number;
  pollMs?: number;
  /** How long to wait for the run; then it is aborted on Apify. Default 10 minutes. */
  maxWaitMs?: number;
  /** Time limit Apify enforces itself. Default: maxWaitMs, so a run outlives this process by at most that much. */
  timeoutSecs?: number;
  memoryMbytes?: number;
  /** Ask Apify to stop producing results after this many (pay-per-result actors charge per result). */
  maxItems?: number;
  /** Ask Apify never to charge this run more than this (pay-per-event actors). */
  maxTotalChargeUsd?: number;
}

export interface RunResult { items: unknown[]; costUsd: number; status: string }

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) return reject(new ApifyError('Đã huỷ.'));
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new ApifyError('Đã huỷ.')); }, { once: true });
});

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

async function call(f: typeof fetch, url: string, token: string, init: RequestInit, signal?: AbortSignal): Promise<unknown> {
  let res: Response;
  try {
    res = await f(url, { ...init, signal, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
  } catch (e) {
    if (signal?.aborted) throw new ApifyError('Đã huỷ.');
    throw new ApifyError(`Không gọi được Apify (${e instanceof Error ? e.name : 'lỗi mạng'}).`);
  }
  if (!res.ok) {
    let type: string | undefined;
    try { type = String(obj(obj(await res.json()).error).type ?? '') || undefined; } catch { /* no JSON body */ }
    const limit = /usage|limit|credit|not-enough|quota/i.test(type ?? '');
    const hint = res.status === 401 ? 'token không đúng' : res.status === 402 || limit ? 'hết hạn mức hoặc tiền trong tài khoản' : res.status === 403 ? 'không có quyền' : res.status === 429 ? 'quá giới hạn gọi' : `HTTP ${res.status}`;
    throw new ApifyError(`Apify từ chối: ${hint}.`, res.status, type);
  }
  try { return await res.json(); } catch { throw new ApifyError('Apify trả dữ liệu không đọc được.'); }
}

/** usageTotalUsd of a run object, or null when Apify did not report a number. */
export const runCost = (run: Record<string, unknown>): number | null =>
  typeof run.usageTotalUsd === 'number' && Number.isFinite(run.usageTotalUsd) && run.usageTotalUsd >= 0 ? run.usageTotalUsd : null;

/** The run as Apify sees it now. */
export async function getRun(runId: string, token: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<Record<string, unknown>> {
  return obj(obj(await call(fetchImpl, `${BASE}/actor-runs/${encodeURIComponent(runId)}`, token, { method: 'GET' }, signal)).data);
}

/** Ask Apify to stop a run. Returns the run object after the abort, or null when Apify could not be reached. */
export async function abortRun(runId: string, token: string, fetchImpl: typeof fetch = fetch): Promise<Record<string, unknown> | null> {
  // a fresh signal: the caller's may be the very one that was aborted
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15_000);
  try {
    return obj(obj(await call(fetchImpl, `${BASE}/actor-runs/${encodeURIComponent(runId)}/abort`, token, { method: 'POST' }, ctrl.signal)).data);
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Runs one actor to completion and returns its dataset items. */
export async function runActor(actorId: string, input: Record<string, unknown>, o: RunOptions): Promise<RunResult> {
  const f = o.fetchImpl ?? fetch;
  const maxWaitMs = o.maxWaitMs ?? 10 * 60_000;
  const qs = new URLSearchParams();
  qs.set('timeout', String(o.timeoutSecs ?? Math.max(60, Math.ceil(maxWaitMs / 1000))));
  if (o.memoryMbytes) qs.set('memory', String(o.memoryMbytes));
  if (o.maxItems) qs.set('maxItems', String(o.maxItems));
  if (o.maxTotalChargeUsd !== undefined) qs.set('maxTotalChargeUsd', String(o.maxTotalChargeUsd));
  let startedRaw: unknown;
  try {
    startedRaw = await call(f, `${BASE}/acts/${actorId.replace('/', '~')}/runs?${qs}`, o.token, { method: 'POST', body: JSON.stringify(input) }, o.signal);
  } catch (e) {
    // Mark refusals before any run exists: only those may be retried with another token.
    if (e instanceof ApifyError) throw new ApifyError(e.message, e.status, e.type, true);
    throw e;
  }
  let run = obj(obj(startedRaw).data);
  const id = String(run.id ?? '');
  if (!id) throw new ApifyError('Apify không trả mã lần chạy.');
  const fp = tokenFingerprint(o.token);
  o.onStarted?.(id, fp);
  let finished = false;
  const finish = (r: Record<string, unknown>, status?: string) => {
    if (finished) return;
    finished = true;
    o.onFinished?.({ runId: id, status: status ?? String(r.status ?? 'UNKNOWN'), costUsd: runCost(r) });
  };
  /** Stop the run on Apify, record what it cost, and fail with `message`. */
  const stop = async (message: string): Promise<never> => {
    const after = await abortRun(id, o.token, f);
    finish(after ?? run, 'ABORTED');
    throw new ApifyError(message);
  };
  const deadline = Date.now() + maxWaitMs;
  const pollMs = o.pollMs ?? 5000;
  try {
    while (!DONE.has(String(run.status))) {
      if (Date.now() > deadline) await stop('Apify chạy quá lâu nên đã dừng lượt chạy.');
      await sleep(pollMs, o.signal);
      run = await getRun(id, o.token, f, o.signal);
    }
  } catch (e) {
    if (finished) throw e;
    if (o.signal?.aborted) await stop('Đã huỷ, lượt chạy Apify đã được dừng.');
    // lost track of the run (network): stop it so it does not keep spending, then report
    await stop(e instanceof ApifyError ? e.message : 'Mất liên lạc với lượt chạy Apify.');
  }
  const status = String(run.status);
  finish(run);
  const costUsd = runCost(run) ?? 0;
  if (status !== 'SUCCEEDED') throw new ApifyError(`Lần chạy Apify kết thúc ở trạng thái ${status}.`);
  const ds = String(run.defaultDatasetId ?? '');
  if (!ds) return { items: [], costUsd, status };
  const items = await call(f, `${BASE}/datasets/${ds}/items?clean=true&format=json&limit=${o.limit ?? 200}`, o.token, { method: 'GET' }, o.signal);
  return { items: Array.isArray(items) ? items : [], costUsd, status };
}

// ── Rotating over the stored tokens ────────────────────────────────────

export interface RotatingOptions extends Omit<RunOptions, 'token'> {
  tokens: string[];
  store: RotationStore;
  now?: () => number;
  /** Vietnamese line when a token is refused and the next one is tried. */
  onSwitch?: (line: string) => void;
}

/** runActor with the next token in turn; a token refused at start rests and the next one is tried. */
export async function runActorRotating(actorId: string, input: Record<string, unknown>, o: RotatingOptions): Promise<RunResult & { keyIndex: number }> {
  const store = o.store;
  const now = o.now ?? Date.now;
  const order = rotationOrder(o.tokens, store, now());
  if (order.length === 0) throw new ApifyError('Chưa có Apify token.');
  let last: unknown;
  for (const [i, { token, index }] of order.entries()) {
    try {
      const r = await runActor(actorId, input, { ...o, token });
      return { ...r, keyIndex: index };
    } catch (e) {
      last = e;
      if (!isTokenRefusal(e)) throw e;
      restToken(store, token, restMsFor(e), now());
      const next = order[i + 1];
      o.onSwitch?.(`Apify key ${index + 1}: ${e.message}${next ? ` Chuyển sang key ${next.index + 1}.` : ''}`);
    }
  }
  throw last instanceof ApifyError && order.length > 1
    ? new ApifyError(`Cả ${order.length} Apify key đều bị từ chối (${last.message})`, last.status, last.type, true)
    : last;
}
