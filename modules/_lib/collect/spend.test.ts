// The shared spend ledger with a fake Apify: money is held before a run, the run id is saved while the run is still
// going, an unknown cost counts as the reservation, budgets are per module and provider, and runs an earlier process
// left open are reconciled (and aborted on Apify when still going).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb, type DB } from '../../../src/core/db.js';
import { memoryRotationStore, tokenFingerprint } from './apify.js';
import { reconcileApifySpend, runApifyBudgeted } from './apify-spend.js';
import { BudgetError, listSpend, monthSpent, monthSummary, reserveSpend, runWithBudget, settleSpend, type SpendRow } from './spend.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

let db: DB;
beforeEach(() => {
  db = openDb(':memory:');
});
afterEach(() => db.close());

const rows = () => db.prepare('SELECT * FROM collect_spend ORDER BY id').all() as SpendRow[];

/** Fake Apify: one run, finishing after `polls` polls with `cost` (undefined = Apify does not say). */
function apify(opts: { cost?: number; polls?: number; refuse?: number } = {}) {
  const calls: string[] = [];
  let polls = 0;
  const onPoll: Array<() => void> = [];
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url.includes('/acts/') && init?.method === 'POST') {
      if (opts.refuse) return json({ error: { type: 'not-enough-usage-to-run-paid-actor' } }, opts.refuse);
      return json({ data: { id: 'run-7', status: 'RUNNING' } });
    }
    if (url.includes('/actor-runs/run-7')) {
      onPoll.forEach((fn) => fn());
      const done = ++polls >= (opts.polls ?? 2);
      return json({ data: { id: 'run-7', status: done ? 'SUCCEEDED' : 'RUNNING', defaultDatasetId: 'ds', ...(opts.cost !== undefined ? { usageTotalUsd: opts.cost } : {}) } });
    }
    if (url.includes('/datasets/ds/items')) return json([{ ok: 1 }]);
    return json({}, 404);
  }) as typeof fetch;
  return { f, calls, onPoll };
}

const base = (f: typeof fetch) => ({ db, module: 'dream', purpose: 'quét kênh @a', tokens: ['K1'], store: memoryRotationStore(), fetchImpl: f, pollMs: 1 });

describe('spend ledger', () => {
  it('saves the run id while the run is still going, and settles at the cost Apify reported', async () => {
    const fake = apify({ cost: 0.08, polls: 3 });
    const during: SpendRow[] = [];
    fake.onPoll.push(() => during.push(rows()[0]));
    const r = await runApifyBudgeted('a/b', {}, { ...base(fake.f), reserveUsd: 0.5, budgetUsd: 10 });
    expect(r.items).toEqual([{ ok: 1 }]);
    expect(during[0]).toMatchObject({ status: 'running', external_id: 'run-7', key_fp: tokenFingerprint('K1'), provider: 'apify', target: 'a/b', reserved_usd: 0.5 });
    expect(rows()[0]).toMatchObject({ status: 'done', cost_usd: 0.08, charged_usd: 0.08 });
    // Apify was asked never to charge more than the reservation only when the caller wants that cap
    expect(fake.calls[0]).not.toContain('maxTotalChargeUsd');
  });

  it('a missing cost counts as the reservation, never 0', async () => {
    const fake = apify({ polls: 1 });
    let charge: unknown;
    await runApifyBudgeted('a/b', {}, { ...base(fake.f), reserveUsd: 0.5, budgetUsd: 10, capAtReserve: true, onCharge: (c) => { charge = c; } });
    expect(rows()[0]).toMatchObject({ status: 'done', cost_usd: null, charged_usd: 0.5 });
    expect(charge).toEqual({ chargedUsd: 0.5, known: false });
    expect(fake.calls[0]).toContain('maxTotalChargeUsd=0.5');
    expect(monthSpent(db, { module: 'dream' })).toBe(0.5);
  });

  it('refuses before calling Apify when the month would pass the budget, or when no budget is set', async () => {
    const fake = apify({ cost: 0.4 });
    await runApifyBudgeted('a/b', {}, { ...base(fake.f), reserveUsd: 0.5, budgetUsd: 1 });
    await runApifyBudgeted('a/b', {}, { ...base(fake.f), reserveUsd: 0.5, budgetUsd: 1 });
    const before = fake.calls.length;
    // spent 0.8; holding 0.5 more would pass 1.0
    await expect(runApifyBudgeted('a/b', {}, { ...base(fake.f), reserveUsd: 0.5, budgetUsd: 1 })).rejects.toBeInstanceOf(BudgetError);
    await expect(runApifyBudgeted('a/b', {}, { ...base(fake.f), reserveUsd: 0.1, budgetUsd: 0 })).rejects.toThrow(/Chưa đặt ngân sách Apify/);
    expect(fake.calls.length).toBe(before);
    expect(rows()).toHaveLength(2);
  });

  it('open reservations count against the budget while their runs are going', () => {
    reserveSpend(db, { provider: 'apify', module: 'dream', purpose: 'x', target: 'a/b', reserveUsd: 0.6, budgetUsd: 1 });
    expect(() => reserveSpend(db, { provider: 'apify', module: 'dream', purpose: 'y', target: 'a/b', reserveUsd: 0.6, budgetUsd: 1 })).toThrow(BudgetError);
  });

  it('is one ledger for Radar and Dream, provider-agnostic: budgets per module and provider, one monthly total', async () => {
    reserveSpend(db, { provider: 'apify', module: 'radar', purpose: 'Radar vn', target: 'apify/facebook-groups-scraper', reserveUsd: 1, budgetUsd: null });
    const treg = reserveSpend(db, { provider: 'treg', module: 'dream', purpose: 'thử', target: 'endpoint-1', reserveUsd: 0.02, budgetUsd: null });
    settleSpend(db, treg, { status: 'done', costUsd: 0.013 });
    // Radar's spend does not use up Dream's Apify budget, nor Treg's
    reserveSpend(db, { provider: 'apify', module: 'dream', purpose: 'quét', target: 'a/b', reserveUsd: 0.9, budgetUsd: 1 });
    const s = monthSummary(db);
    expect(s.lines).toEqual([
      { provider: 'apify', module: 'dream', usd: 0.9, runs: 1 },
      { provider: 'apify', module: 'radar', usd: 1, runs: 1 },
      { provider: 'treg', module: 'dream', usd: 0.013, runs: 1 },
    ]);
    expect(s.totalUsd).toBe(1.913);
    expect(s.open).toBe(2);
    expect(listSpend(db)).toHaveLength(3);
  });

  it('a start Apify refused (no run created) costs 0; a start whose answer was lost costs the reservation', async () => {
    const refused = apify({ refuse: 402 });
    await expect(runApifyBudgeted('a/b', {}, { ...base(refused.f), reserveUsd: 0.5, budgetUsd: 10 })).rejects.toThrow();
    expect(rows()[0]).toMatchObject({ status: 'not_started', charged_usd: 0 });
    const lost = (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch;
    await expect(runApifyBudgeted('a/b', {}, { ...base(lost), reserveUsd: 0.5, budgetUsd: 10 })).rejects.toThrow();
    expect(rows()[1]).toMatchObject({ status: 'lost', charged_usd: 0.5 });
  });

  it('a provider client that never reports its id still settles conservatively (generic runWithBudget)', async () => {
    await expect(runWithBudget(db, { provider: 'treg', module: 'dream', purpose: 'p', target: 'e', reserveUsd: 0.03, budgetUsd: 5 }, async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(rows()[0]).toMatchObject({ provider: 'treg', status: 'lost', charged_usd: 0.03 });
  });
});

describe('reconcile at start', () => {
  it('looks up runs an earlier process left open, aborts the ones still going, and settles them', async () => {
    const old = 'boot-old';
    const running = reserveSpend(db, { provider: 'apify', module: 'dream', purpose: 'a', target: 'a/b', reserveUsd: 0.5, budgetUsd: null, bootId: old });
    db.prepare("UPDATE collect_spend SET status = 'running', external_id = 'run-A', key_fp = ? WHERE id = ?").run(tokenFingerprint('K1'), running);
    const finished = reserveSpend(db, { provider: 'apify', module: 'dream', purpose: 'b', target: 'a/b', reserveUsd: 0.5, budgetUsd: null, bootId: old });
    db.prepare("UPDATE collect_spend SET status = 'running', external_id = 'run-B', key_fp = ? WHERE id = ?").run(tokenFingerprint('K1'), finished);
    reserveSpend(db, { provider: 'apify', module: 'dream', purpose: 'c', target: 'a/b', reserveUsd: 0.5, budgetUsd: null, bootId: old }); // never got an id
    reserveSpend(db, { provider: 'apify', module: 'dream', purpose: 'mine', target: 'a/b', reserveUsd: 0.5, budgetUsd: null, bootId: 'now' }); // this process: left alone
    const calls: string[] = [];
    const f = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.endsWith('/actor-runs/run-A/abort')) return json({ data: { id: 'run-A', status: 'ABORTED', usageTotalUsd: 0.2 } });
      if (url.endsWith('/actor-runs/run-A')) return json({ data: { id: 'run-A', status: 'RUNNING' } });
      if (url.endsWith('/actor-runs/run-B')) return json({ data: { id: 'run-B', status: 'SUCCEEDED' } });
      return json({}, 404);
    }) as typeof fetch;
    const r = await reconcileApifySpend(db, { tokens: ['K1'], fetchImpl: f, currentBoot: 'now' });
    expect(r).toEqual({ settled: 3, aborted: 1, open: 0 });
    expect(calls).toContain('POST https://api.apify.com/v2/actor-runs/run-A/abort');
    const [a, b, c, mine] = rows();
    expect(a).toMatchObject({ status: 'done', cost_usd: 0.2, charged_usd: 0.2 });
    expect(b).toMatchObject({ status: 'done', cost_usd: null, charged_usd: 0.5 });
    expect(c).toMatchObject({ status: 'lost', charged_usd: 0.5 });
    expect(mine.status).toBe('reserved');
  });

  it('leaves a row open (still counted at its reservation) when Apify cannot be reached', async () => {
    const id = reserveSpend(db, { provider: 'apify', module: 'radar', purpose: 'a', target: 'a/b', reserveUsd: 1, budgetUsd: null, bootId: 'old' });
    db.prepare("UPDATE collect_spend SET status = 'running', external_id = 'run-A', key_fp = ? WHERE id = ?").run(tokenFingerprint('K1'), id);
    const down = (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch;
    expect(await reconcileApifySpend(db, { tokens: ['K1'], fetchImpl: down, currentBoot: 'now' })).toEqual({ settled: 0, aborted: 0, open: 1 });
    expect(monthSpent(db, { module: 'radar' })).toBe(1);
  });
});
