// The shared Apify client with a fake Apify (no network): run ids reported at once, time limits that really stop the
// run on Apify, and a missing cost reported as unknown rather than 0.
import { describe, expect, it } from 'vitest';
import { ApifyError, runActor, type RunEnd } from './apify.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** A fake Apify whose run never finishes until aborted. */
function hangingApify(opts: { cost?: number } = {}) {
  const calls: { url: string; method: string }[] = [];
  let aborted = false;
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ url, method });
    if (url.includes('/acts/') && method === 'POST') return json({ data: { id: 'run-1', status: 'RUNNING' } });
    if (url.endsWith('/actor-runs/run-1/abort')) {
      aborted = true;
      return json({ data: { id: 'run-1', status: 'ABORTED', ...(opts.cost !== undefined ? { usageTotalUsd: opts.cost } : {}) } });
    }
    if (url.includes('/actor-runs/run-1')) return json({ data: { id: 'run-1', status: aborted ? 'ABORTED' : 'RUNNING' } });
    return json({}, 404);
  }) as typeof fetch;
  return { f, calls, wasAborted: () => aborted };
}

describe('runActor', () => {
  it('reports the run id as soon as Apify created the run, and tells Apify the limits', async () => {
    const seen: string[] = [];
    let polls = 0;
    const f = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      seen.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.includes('/acts/') && init?.method === 'POST') return json({ data: { id: 'r9', status: 'READY' } });
      if (url.includes('/actor-runs/r9')) return json({ data: { id: 'r9', status: ++polls < 3 ? 'RUNNING' : 'SUCCEEDED', defaultDatasetId: 'd', usageTotalUsd: 0.07 } });
      if (url.includes('/datasets/d/items')) return json([{ a: 1 }]);
      return json({}, 404);
    }) as typeof fetch;
    const events: string[] = [];
    const r = await runActor('clockworks/tiktok-scraper', { x: 1 }, {
      token: 'T', fetchImpl: f, pollMs: 1, maxItems: 5, maxTotalChargeUsd: 0.25, maxWaitMs: 120_000,
      onStarted: (id) => events.push(`started ${id} after ${seen.length} call(s)`),
      onFinished: (e) => events.push(`finished ${e.status} ${e.costUsd}`),
    });
    expect(r.items).toEqual([{ a: 1 }]);
    expect(events).toEqual(['started r9 after 1 call(s)', 'finished SUCCEEDED 0.07']);
    const start = new URL(seen[0].split(' ')[1]);
    expect(start.searchParams.get('maxItems')).toBe('5');
    expect(start.searchParams.get('maxTotalChargeUsd')).toBe('0.25');
    expect(start.searchParams.get('timeout')).toBe('120');
  });

  it('a run that takes too long is aborted on Apify, not just forgotten, and its cost is reported', async () => {
    const fake = hangingApify({ cost: 0.12 });
    let end: RunEnd | null = null;
    await expect(runActor('a/b', {}, { token: 'T', fetchImpl: fake.f, pollMs: 2, maxWaitMs: 20, onFinished: (e) => { end = e; } }))
      .rejects.toThrow(/quá lâu.*đã dừng/);
    expect(fake.wasAborted()).toBe(true);
    expect(fake.calls.some((c) => c.method === 'POST' && c.url.endsWith('/actor-runs/run-1/abort'))).toBe(true);
    expect(end).toEqual({ runId: 'run-1', status: 'ABORTED', costUsd: 0.12 });
  });

  it('a caller that gives up (signal) also stops the run on Apify', async () => {
    const fake = hangingApify();
    const ctrl = new AbortController();
    let end: RunEnd | null = null;
    const p = runActor('a/b', {}, { token: 'T', fetchImpl: fake.f, pollMs: 5, signal: ctrl.signal, onFinished: (e) => { end = e; } });
    setTimeout(() => ctrl.abort(), 15);
    await expect(p).rejects.toBeInstanceOf(ApifyError);
    expect(fake.wasAborted()).toBe(true);
    // Apify gave no cost: unknown, not 0
    expect(end).toEqual({ runId: 'run-1', status: 'ABORTED', costUsd: null });
  });

  it('a finished run without usageTotalUsd reports the cost as unknown (null)', async () => {
    const f = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/acts/') && init?.method === 'POST') return json({ data: { id: 'r', status: 'SUCCEEDED', defaultDatasetId: 'd' } });
      if (url.includes('/datasets/')) return json([]);
      return json({}, 404);
    }) as typeof fetch;
    let end: RunEnd | null = null;
    const r = await runActor('a/b', {}, { token: 'T', fetchImpl: f, pollMs: 1, onFinished: (e) => { end = e; } });
    expect(r.costUsd).toBe(0); // the old RunResult shape is kept for Radar
    expect(end).toEqual({ runId: 'r', status: 'SUCCEEDED', costUsd: null });
  });
});
