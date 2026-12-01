// Applying a recommendation to Meta: every guard in order, against a fake Graph API (no network).
import { _initTestDatabase } from './test-db.js';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const meta = vi.hoisted(() => ({
  entities: new Map<string, { status: string; daily_budget?: string; name?: string }>(),
  calls: [] as { method: string; path: string; query?: Record<string, unknown> }[],
  failPost: null as Error | null,
  failGet: null as Error | null,
  /** a POST Meta acknowledges but does not apply (read back shows the old value) */
  ignorePost: false,
}));

vi.mock('../../_lib/composio.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../_lib/composio.js')>();
  return {
    ...actual,
    hasComposioKey: vi.fn(() => true),
    graphProxy: vi.fn(async (req: { method: string; path: string; query?: Record<string, unknown> }) => {
      meta.calls.push(req);
      const id = req.path.replace(/^\//, '');
      const e = meta.entities.get(id);
      if (req.method === 'GET') {
        if (meta.failGet) throw meta.failGet;
        if (!e) throw new Error('(#100) Unsupported get request');
        return { status: 200, data: { id, name: e.name ?? id, status: e.status, effective_status: e.status, ...(e.daily_budget ? { daily_budget: e.daily_budget } : {}) } };
      }
      if (meta.failPost) throw meta.failPost;
      if (!e) throw new Error('(#100) Unsupported post request');
      if (!meta.ignorePost) {
        if (req.query?.status) e.status = String(req.query.status);
        if (req.query?.daily_budget !== undefined) e.daily_budget = String(req.query.daily_budget);
      }
      return { status: 200, data: { success: true } };
    }),
  };
});

import type { ModuleContext } from '../../../src/modules/sdk.js';
import { getDb } from '../../../src/modules/compat/db.js';
import { bindTestContext } from './context.js';
import { applyRecommendation } from './apply.js';
import { registerAdsRoutes } from './routes.js';
import {
  getFbAdsRecommendation,
  insertFbAdsRecommendation,
  listFbAdsActions,
  markFbAdAccountSynced,
  updateFbAdAccountSettings,
  updateFbAdsRecommendation,
  upsertFbAdAccount,
} from './store.js';

const NOW = Math.floor(Date.now() / 1000);
const CAMPAIGN = '120001';
const ADSET = '230001';

let settings: Map<string, unknown>;
let audit: ReturnType<typeof vi.fn>;

beforeEach(() => {
  _initTestDatabase(':memory:');
  settings = new Map();
  audit = vi.fn();
  bindTestContext({
    db: getDb(),
    settings: { get: (k: string, fb: unknown) => (settings.has(k) ? settings.get(k) : fb), set: (k: string, v: unknown) => void settings.set(k, v), all: () => Object.fromEntries(settings) },
    audit: { log: audit },
  } as unknown as ModuleContext);
  meta.entities.clear();
  meta.calls.length = 0;
  meta.failPost = null;
  meta.failGet = null;
  meta.ignorePost = false;
  meta.entities.set(CAMPAIGN, { status: 'ACTIVE' });
  meta.entities.set(ADSET, { status: 'ACTIVE', daily_budget: '200000' });
});

function seedAccount(currency = 'VND', syncedAgoSec = 10 * 60): void {
  upsertFbAdAccount({ id: 'act_111', name: 'Trà Sen', currency, timezone: 'Asia/Ho_Chi_Minh', connectionId: 'ca_1', entityId: 'e1', status: 'ACTIVE' });
  updateFbAdAccountSettings('act_111', { enabled: true, targetCpa: 100_000 });
  markFbAdAccountSynced('act_111', NOW - syncedAgoSec);
}

function seedRec(action: string, level: string, objectId: string, dailyBudget: number | null = null): number {
  return insertFbAdsRecommendation({
    accountId: 'act_111', level, objectId, objectName: 'Đối tượng thử', action, rule: action === 'up' ? 'R4' : 'R1',
    reason: 'Lý do', metricsJson: JSON.stringify({ spend7: 1_000_000, results7: 12, cpa7: 83_000, dailyBudget, spendPerDay: 140_000 }),
  });
}

const posts = () => meta.calls.filter((c) => c.method !== 'GET');
const enableWrites = () => settings.set('writeEnabled', true);

describe('guard 1: writeEnabled', () => {
  it('is off by default: 409 with guidance, and the fake Graph API gets no POST (no call at all)', async () => {
    seedAccount();
    const id = seedRec('off_now', 'campaign', CAMPAIGN);
    const r = await applyRecommendation(id);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('write_disabled');
    expect(r.body.error).toContain('Áp dụng khi tôi bấm');
    expect(meta.calls).toEqual([]);
    expect(getFbAdsRecommendation(id)?.state).toBe('open');
    expect(audit).not.toHaveBeenCalled();
  });

  it('module.json ships writeEnabled = false', async () => {
    const manifest = (await import('../module.json', { with: { type: 'json' } })).default as { settings: Record<string, { default: unknown }> };
    expect(manifest.settings.writeEnabled.default).toBe(false);
    expect(manifest.settings.minResultsPerWeek.default).toBe(10);
  });
});

describe('guard 2: still pending, under 48 hours', () => {
  it('refuses a done, snoozed or expired recommendation', async () => {
    seedAccount(); enableWrites();
    for (const state of ['done', 'snoozed', 'expired']) {
      const id = seedRec('off_now', 'campaign', CAMPAIGN);
      updateFbAdsRecommendation(id, { state });
      const r = await applyRecommendation(id);
      expect(r.status, state).toBe(409);
      expect(r.body.code).toBe('not_pending');
    }
    expect(meta.calls).toEqual([]);
  });

  it('refuses one not confirmed by the rules for over 48 hours', async () => {
    seedAccount(); enableWrites();
    const id = seedRec('off_now', 'campaign', CAMPAIGN);
    getDb().prepare('UPDATE fb_ads_recommendations SET updated_at = ? WHERE id = ?').run(NOW - 49 * 3600, id);
    const r = await applyRecommendation(id);
    expect(r.body.code).toBe('too_old');
    expect(meta.calls).toEqual([]);
  });

  it('refuses what a click cannot do: creatives, cloning, single ads, campaign budgets', async () => {
    seedAccount(); enableWrites();
    for (const [action, level] of [['refresh', 'adset'], ['clone', 'ad'], ['off', 'ad'], ['up', 'campaign']] as const) {
      const r = await applyRecommendation(seedRec(action, level, CAMPAIGN));
      expect(r.status, `${action}/${level}`).toBe(422);
      expect(r.body.code).toBe('not_applicable');
    }
    expect(meta.calls).toEqual([]);
  });
});

describe('guard 3: fresh numbers and the live state', () => {
  it('refuses numbers 3 hours old, asks for a new snapshot, and does not call Meta', async () => {
    seedAccount('VND', 3 * 3600); enableWrites();
    const id = seedRec('off_now', 'campaign', CAMPAIGN);
    const requestSnapshot = vi.fn();
    const r = await applyRecommendation(id, {}, { requestSnapshot });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('stale_data');
    expect(requestSnapshot).toHaveBeenCalledWith('act_111');
    expect(meta.calls).toEqual([]);
    expect(getFbAdsRecommendation(id)?.state).toBe('open');
  });

  it('reads the live state before writing, and marks an object already paused on Meta as done without a POST', async () => {
    seedAccount(); enableWrites();
    meta.entities.set(CAMPAIGN, { status: 'PAUSED' });
    const id = seedRec('off', 'campaign', CAMPAIGN);
    const r = await applyRecommendation(id);
    expect(r.status).toBe(200);
    expect(r.body.alreadyDone).toBe(true);
    expect(meta.calls.map((c) => c.method)).toEqual(['GET']);
    expect(getFbAdsRecommendation(id)?.state).toBe('done');
  });

  it('refuses a budget change when the live budget differs from the one the rules saw', async () => {
    seedAccount(); enableWrites();
    meta.entities.set(ADSET, { status: 'ACTIVE', daily_budget: '250000' });
    const r = await applyRecommendation(seedRec('up', 'adset', ADSET, 200_000));
    expect(r.body.code).toBe('budget_changed');
    expect(posts()).toEqual([]);
  });
});

describe('pause', () => {
  it('pauses, reads back, logs before/after to the audit log and the apply log, and marks the recommendation done', async () => {
    seedAccount(); enableWrites();
    const id = seedRec('off_now', 'campaign', CAMPAIGN);
    const r = await applyRecommendation(id);
    expect(r).toMatchObject({ status: 200, body: { ok: true, kind: 'pause', before: { status: 'ACTIVE' }, after: { status: 'PAUSED' } } });
    expect(meta.calls.map((c) => `${c.method} ${c.path}`)).toEqual([`GET /${CAMPAIGN}`, `POST /${CAMPAIGN}`, `GET /${CAMPAIGN}`]);
    expect(posts()[0]!.query).toEqual({ status: 'PAUSED' });
    expect(getFbAdsRecommendation(id)?.state).toBe('done');
    expect(audit).toHaveBeenCalledWith('ads.apply', `campaign:${CAMPAIGN}`, expect.objectContaining({ before: { status: 'ACTIVE', effectiveStatus: 'ACTIVE' }, after: { status: 'PAUSED', effectiveStatus: 'PAUSED' } }), 'owner');
    expect(listFbAdsActions('act_111')).toMatchObject([{ kind: 'pause', ok: 1, object_id: CAMPAIGN }]);
  });
});

describe('guard 4: budget', () => {
  it('raises the daily budget by 20% of the live value, in whole VND', async () => {
    seedAccount(); enableWrites();
    const id = seedRec('up', 'adset', ADSET, 200_000);
    const r = await applyRecommendation(id);
    expect(r).toMatchObject({ status: 200, body: { ok: true, kind: 'budget', before: { dailyBudget: 200_000 }, after: { dailyBudget: 240_000 } } });
    expect(posts()).toEqual([{ method: 'POST', path: `/${ADSET}`, query: { daily_budget: 240_000 } }]);
    expect(audit).toHaveBeenCalledWith('ads.apply', `adset:${ADSET}`, expect.objectContaining({ before: { dailyBudget: 200_000 }, after: { dailyBudget: 240_000 } }), 'owner');
    expect(getFbAdsRecommendation(id)?.state).toBe('done');
  });

  it('sends minor units for a currency with cents', async () => {
    seedAccount('USD'); enableWrites();
    meta.entities.set(ADSET, { status: 'ACTIVE', daily_budget: '5000' }); // 50.00 USD
    const r = await applyRecommendation(seedRec('up', 'adset', ADSET, 50));
    expect(r.status).toBe(200);
    expect(posts()[0]!.query).toEqual({ daily_budget: 6000 });
    expect(r.body.after).toEqual({ dailyBudget: 60 });
  });

  it('refuses +25%', async () => {
    seedAccount(); enableWrites();
    const id = seedRec('up', 'adset', ADSET, 200_000);
    const r = await applyRecommendation(id, { amount: 250_000 });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('over_limit');
    expect(r.body.maxBudget).toBe(240_000);
    expect(posts()).toEqual([]);
    expect(getFbAdsRecommendation(id)?.state).toBe('open');
  });

  it('refuses a second increase for the same ad set within 3 days', async () => {
    seedAccount(); enableWrites();
    expect((await applyRecommendation(seedRec('up', 'adset', ADSET, 200_000))).status).toBe(200);
    const second = seedRec('up', 'adset', ADSET, 240_000);
    const r = await applyRecommendation(second);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('cooldown');
    expect(posts()).toHaveLength(1);
    // three days later it is allowed again
    const later = await applyRecommendation(second, {}, { now: () => NOW + 3 * 86400 + 60 });
    expect(later.body.code).not.toBe('cooldown');
  });

  it('counts an increase the owner marked as done by hand', async () => {
    seedAccount(); enableWrites();
    const manual = seedRec('up', 'adset', ADSET, 200_000);
    updateFbAdsRecommendation(manual, { state: 'done' });
    const r = await applyRecommendation(seedRec('up', 'adset', ADSET, 200_000));
    expect(r.body.code).toBe('cooldown');
    expect(posts()).toEqual([]);
  });
});

describe('Meta errors', () => {
  it('a failed write leaves the recommendation pending, logs the error, and does not report success', async () => {
    seedAccount(); enableWrites();
    meta.failPost = new Error('graph POST /120001 → 400: {"error":{"message":"(#200) Requires ads_management permission","code":200}}');
    const id = seedRec('off_now', 'campaign', CAMPAIGN);
    const r = await applyRecommendation(id);
    expect(r.status).toBe(502);
    expect(r.body.ok).toBeUndefined();
    expect(r.body.code).toBe('meta_error');
    expect(r.body.error).toContain('ads_management');
    expect(getFbAdsRecommendation(id)?.state).toBe('open');
    expect(listFbAdsActions('act_111')).toMatchObject([{ kind: 'pause', ok: 0, error: expect.stringContaining('(#200)') }]);
    expect(audit).toHaveBeenCalledWith('ads.apply.failed', `campaign:${CAMPAIGN}`, expect.objectContaining({ error: expect.any(String) }), 'owner');
    expect(audit).not.toHaveBeenCalledWith('ads.apply', expect.anything(), expect.anything(), expect.anything());
  });

  it('a write Meta acknowledged but the read back does not show is a failure', async () => {
    seedAccount(); enableWrites();
    meta.ignorePost = true;
    const id = seedRec('up', 'adset', ADSET, 200_000);
    const r = await applyRecommendation(id);
    expect(r.status).toBe(502);
    expect(getFbAdsRecommendation(id)?.state).toBe('open');
    expect(listFbAdsActions('act_111')[0]).toMatchObject({ ok: 0, kind: 'budget' });
    // a failed attempt does not start the 3-day cooldown
    meta.ignorePost = false;
    expect((await applyRecommendation(id)).status).toBe(200);
  });

  it('a failed live read is logged and nothing is written', async () => {
    seedAccount(); enableWrites();
    meta.failGet = new Error('graph GET → 500');
    const id = seedRec('off', 'adset', ADSET);
    expect((await applyRecommendation(id)).status).toBe(502);
    expect(posts()).toEqual([]);
    expect(listFbAdsActions('act_111')).toHaveLength(1);
    expect(getFbAdsRecommendation(id)?.state).toBe('open');
  });
});

describe('routes', () => {
  const app = () => { const a = new Hono(); registerAdsRoutes(a); return a; };
  const req = (a: Hono, method: string, url: string, body?: unknown) =>
    a.request(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

  it('POST /recommendations/:id/apply answers 409 while writes are off, and pauses once they are on', async () => {
    seedAccount();
    const a = app();
    const id = seedRec('off_now', 'campaign', CAMPAIGN);
    const off = await req(a, 'POST', `/recommendations/${id}/apply`);
    expect(off.status).toBe(409);
    expect(meta.calls).toEqual([]);

    expect((await (await req(a, 'GET', '/settings')).json()).writeEnabled).toBe(false);
    const put = await req(a, 'PUT', '/settings', { writeEnabled: true });
    expect(put.status).toBe(200);
    expect(await put.json()).toMatchObject({ writeEnabled: true, scopes: 'ads_read,ads_management,business_management' });
    expect(audit).toHaveBeenCalledWith('ads.write.enabled', null, {}, 'owner');

    const on = await req(a, 'POST', `/recommendations/${id}/apply`);
    expect(on.status).toBe(200);
    expect(await on.json()).toMatchObject({ ok: true, kind: 'pause' });
    const log = await (await req(a, 'GET', '/actions?account=act_111')).json();
    expect(log.actions).toMatchObject([{ kind: 'pause', ok: true, before: { status: 'ACTIVE' }, after: { status: 'PAUSED' } }]);
  });

  it('rejects a bad body and unknown settings', async () => {
    seedAccount(); enableWrites();
    const a = app();
    const id = seedRec('up', 'adset', ADSET, 200_000);
    expect((await req(a, 'POST', `/recommendations/${id}/apply`, { amount: -5 })).status).toBe(400);
    expect((await req(a, 'POST', `/recommendations/${id}/apply`, { amount: 220_000, campaign: 'new' })).status).toBe(400);
    expect((await req(a, 'PUT', '/settings', { rulesDisabled: ['R5'] })).status).toBe(400);
    expect((await req(a, 'PUT', '/settings', { minResultsPerWeek: 0 })).status).toBe(400);
    expect(posts()).toEqual([]);
  });
});
