// Treg through the real integration service (in-memory DB) with a fake treg.to. No test reaches the real service.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseGrantsBody } from '../access.js';
import { makeHarness } from '../test-harness.js';
import { TregError } from './client.js';
import { estimateMicro } from './service.js';
import { createFakeTreg, GOOD_TOKEN, type FakeTreg } from './test-fake.js';

let h: ReturnType<typeof makeHarness>;
let fake: FakeTreg;
afterEach(() => h?.cleanup());

function setup(grants = {}) {
  fake = createFakeTreg();
  h = makeHarness(grants, { tregFetch: fake.fetch });
  vi.stubGlobal('fetch', fake.fetch); // the connection test (definition.test) uses global fetch
}

async function connect(values: Record<string, string> = {}) {
  const res = await h.service.credentials.put('treg', { token: GOOD_TOKEN, modules: 'dream, social', cap_day_usd: '1', cap_month_usd: '5', cap_call_usd: '0.1', ...values });
  expect(res.ok).toBe(true);
  fake.requests.length = 0;
}

const rows = () => h.db.prepare('SELECT * FROM integration_treg_calls ORDER BY id').all() as Record<string, unknown>[];
const fail = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a failure'); }, (e: unknown) => e as TregError);

describe('treg for modules', () => {
  it('is unavailable until the owner connects it, and refuses before any request', async () => {
    setup();
    const t = h.service.treg.forModule('dream');
    expect(t.available()).toMatchObject({ ok: false, code: 'not_connected' });
    expect((await fail(t.call('a.b'))).code).toBe('not_connected');
    expect((await fail(t.search('x'))).code).toBe('not_connected');
    expect(fake.requests).toHaveLength(0);
  });

  it('only modules the owner listed may call', async () => {
    setup();
    await connect();
    expect(h.service.treg.forModule('dream').available()).toEqual({ ok: true });
    const other = h.service.treg.forModule('kol');
    expect(other.available()).toMatchObject({ ok: false, code: 'not_allowed' });
    const err = await fail(other.call('a.b'));
    expect(err.code).toBe('not_allowed');
    expect(err.message).toContain('kol');
    expect(fake.requests).toHaveLength(0);
  });

  it('a call records cost and call id in the spend log, the call log and the audit log', async () => {
    setup();
    await connect();
    fake.prices['tikhub.tiktok.user.profile'] = { usd: 0.0012 };
    fake.replies['tikhub.tiktok.user.profile'] = { body: { followers: 99 }, costMicro: 1200, callId: 'call_42' };
    const res = await h.service.treg.forModule('dream').call<{ followers: number }>('tikhub.tiktok.user.profile', { body: { username: 'abc' }, purpose: 'dream: quét @abc' });
    expect(res).toEqual({ data: { followers: 99 }, status: 200, costUsd: 0.0012, callId: 'call_42', servedBy: null, cached: false });

    const call = fake.calls()[0]!;
    expect(call.method).toBe('POST');
    expect(call.headers['x-treg-token']).toBe(GOOD_TOKEN);
    expect(call.headers['x-treg-route-max-cost']).toBe('0.100000'); // min(per-call cap, what is left)
    expect(call.headers['x-treg-meta']).toBe('app=aios, module=dream');

    expect(rows()).toEqual([expect.objectContaining({ actor: 'module:dream', endpoint_id: 'tikhub.tiktok.user.profile', purpose: 'dream: quét @abc', ok: 1, status: 200, call_id: 'call_42', cost_micro: 1200, estimate_micro: 1200, uncertain: 0 })]);
    expect(JSON.stringify(rows())).not.toContain('username'); // no body stored
    expect(h.service.credentials.get('treg')!.calls24h).toBe(1);
    expect(h.audit.list({}).some((a) => a.action === 'integration.treg.call' && a.target === 'treg:tikhub.tiktok.user.profile')).toBe(true);
    expect(h.service.treg.forModule('dream').spend()).toMatchObject({ dayMicro: 1200, monthMicro: 1200, capDayMicro: 1_000_000 });
  });

  it('the day cap is checked before the call, with the catalog price', async () => {
    setup();
    await connect({ cap_day_usd: '0.01', cap_call_usd: '0.01' });
    fake.prices['p.tool'] = { usd: 0.004 };
    fake.replies['p.tool'] = { costMicro: 4000, callId: 'c' };
    const t = h.service.treg.forModule('dream');
    await t.call('p.tool');
    await t.call('p.tool'); // 0.008 spent
    const err = await fail(t.call('p.tool'));
    expect(err.code).toBe('cap_day');
    expect(err.message).toContain('trần chi Treg trong ngày');
    expect(err.message).toContain('$0.008/$0.01');
    expect(fake.calls()).toHaveLength(2); // the third never left the machine
  });

  it('the month cap counts earlier days', async () => {
    setup();
    await connect({ cap_day_usd: '1', cap_month_usd: '1', cap_call_usd: '0.1' });
    h.db.prepare("INSERT INTO integration_treg_calls (actor, endpoint_id, ok, cost_micro, created_at) VALUES ('module:dream', 'old', 1, 990000, ?)")
      .run(Math.floor(new Date(new Date().getFullYear(), new Date().getMonth(), 1, 0, 0, 1).getTime() / 1000));
    fake.prices['p.tool'] = { usd: 0.02 };
    const err = await fail(h.service.treg.forModule('dream').call('p.tool'));
    expect(['cap_month', 'cap_day']).toContain(err.code);
    expect(fake.calls()).toHaveLength(0);
  });

  it('a price above the per-call cap is refused', async () => {
    setup();
    await connect({ cap_call_usd: '0.05' });
    fake.prices['dear.tool'] = { usd: 0.2 };
    const err = await fail(h.service.treg.forModule('dream').call('dear.tool'));
    expect(err.code).toBe('cap_call');
    expect(fake.calls()).toHaveLength(0);
  });

  it('an unknown price is assumed to cost the per-call cap (conservative)', async () => {
    setup();
    await connect({ cap_day_usd: '0.15', cap_month_usd: '1', cap_call_usd: '0.1' });
    fake.prices['routed.tool'] = { usd: 0.0006, varies: true, type: 'per_success' }; // routed: real price varies
    fake.replies['routed.tool'] = { costMicro: 60_000, callId: 'c1' };
    const t = h.service.treg.forModule('dream');
    await t.call('routed.tool');
    expect(rows()[0]).toMatchObject({ estimate_micro: 100_000, cost_micro: 60_000 });
    // 0.06 spent, 0.09 left < 0.1 assumed → refused, even though the catalog's headline is $0.0006
    expect((await fail(t.call('routed.tool'))).code).toBe('cap_day');
    // an id the catalog does not know stops at the (free) catalog lookup
    expect((await fail(t.call('missing.tool'))).code).toBe('not_found');
    expect(fake.calls()).toHaveLength(1);
  });

  it('concurrent calls cannot together pass the cap', async () => {
    setup();
    await connect({ cap_day_usd: '0.15', cap_month_usd: '1', cap_call_usd: '0.1' });
    fake.prices['slow.tool'] = { usd: null };
    fake.replies['slow.tool'] = { hang: true };
    const t = h.service.treg.forModule('dream');
    const first = fail(t.call('slow.tool', { timeoutMs: 200 }));
    for (let i = 0; i < 50 && fake.calls().length === 0; i++) await new Promise((r) => setTimeout(r, 5));
    expect(fake.calls()).toHaveLength(1);
    expect((await fail(t.call('slow.tool'))).code).toBe('cap_day'); // 0.1 reserved by the call in flight
    const timedOut = await first;
    expect(timedOut.code).toBe('timeout');
    // no answer: counted at the whole ceiling, flagged uncertain
    expect(rows().at(-1)).toMatchObject({ ok: 0, error_code: 'timeout', uncertain: 1, cost_micro: 100_000 });
  });

  it('402 means no balance: clear message, nothing counted, the treg body is not passed on', async () => {
    setup();
    await connect();
    fake.prices['p.tool'] = { usd: 0.001 };
    fake.replies['p.tool'] = { status: 402, tregError: true, body: { error: 'insufficient_balance', balance_micro: 12, topup_url: 'https://treg.to/topup/secret' } };
    const err = await fail(h.service.treg.forModule('dream').call('p.tool'));
    expect(err.code).toBe('balance');
    expect(err.message).toContain('hết số dư');
    expect(err.message).not.toContain('topup');
    expect(rows()[0]).toMatchObject({ ok: 0, status: 402, error_code: 'balance', cost_micro: 0, uncertain: 0 });
  });

  it('a token revoked after saving gives the 401 message', async () => {
    setup();
    await connect();
    fake.prices['p.tool'] = { usd: 0.001 };
    h.db.prepare('DELETE FROM integration_credentials').run();
    const saved = await h.service.credentials.put('treg', { token: 'treg_tok_revoked_9999', modules: 'dream' });
    expect(saved).toMatchObject({ ok: false });
    expect(!saved.ok && saved.detail).toContain('Token Treg sai');
  });

  it('overview shows balance, caps, spend and recent calls, never the token', async () => {
    setup();
    await connect();
    fake.prices['p.tool'] = { usd: 0.001 };
    await h.service.treg.forModule('social').call('p.tool');
    const o = await h.service.treg.overview();
    expect(o).toMatchObject({ connected: true, team: 'Shop Hoa Sen', balanceMicro: 930_000, balanceError: '', caps: { dayMicro: 1_000_000, monthMicro: 5_000_000, callMicro: 100_000 }, modules: ['dream', 'social'] });
    expect(o.spent.dayMicro).toBe(1000);
    expect(o.recent[0]).toMatchObject({ actor: 'module:social', endpointId: 'p.tool', ok: true });
    expect(JSON.stringify(o)).not.toContain(GOOD_TOKEN);
  });
});

describe('treg is never reachable by agents or bots', () => {
  it('a grant for treg is refused', () => {
    expect(parseGrantsBody({ treg: 'read' })).toHaveProperty('error');
    expect(parseGrantsBody({ treg: { grant: 'write' } })).toHaveProperty('error');
    expect(parseGrantsBody({ treg: 'off', pancake: 'read' })).toEqual({ grants: { pancake: 'read' } });
  });

  it('a treg grant written into agent.yaml by hand still gets nothing', async () => {
    setup({ treg: 'write' });
    await connect();
    expect(h.service.runner.tools('agent-a').some((t) => t.integrationId === 'treg')).toBe(false);
    const r = await h.service.runner.call({ agentId: 'agent-a', taskId: 1, integration: 'treg', command: 'call', args: 'p.tool' });
    expect(r).toMatchObject({ ok: false, code: 'denied' });
    const summary = h.service.credentials.get('treg')!;
    expect(summary).toMatchObject({ moduleOnly: true, grantedTo: [], commands: [] });
    expect(JSON.stringify(summary)).not.toContain(GOOD_TOKEN);
    expect(fake.calls()).toHaveLength(0);
  });
});

describe('estimateMicro', () => {
  it('prices flat calls, scales per-row prices, and gives up on the rest', () => {
    expect(estimateMicro({ usd: 0.0012, type: 'per_call', unit: 'call', varies: false })).toBe(1200);
    expect(estimateMicro({ usd: 0.002, type: 'per_result', unit: 'row', varies: false }, { body: { limit: 50 } })).toBe(6000);
    expect(estimateMicro({ usd: 0.002, type: 'per_result', unit: 'domain', varies: false })).toBeNull();
    expect(estimateMicro({ usd: 0.001, type: 'per_call', unit: 'call', varies: true })).toBeNull();
    expect(estimateMicro(null)).toBeNull();
  });
});
