// Treg through the shared spend ledger and as a channel source, with the real Treg service over a fake treg.to.
// Answer shapes are the catalog's captured example responses (GET /catalog/endpoints/<id>, 27/11/2026), trimmed.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SourceUnavailableError, pickSource, noneSource, type ChannelRef } from './source.js';
import { BudgetError, listSpend, monthSpent } from './spend.js';
import { callTregBudgeted, TREG_RESERVE_USD, TregCallError, TregUnavailableError } from './treg.js';
import { INSTAGRAM_ANSWER, makeTregKit, TIKTOK_ANSWER, YOUTUBE_ANSWER, type TregKit } from './treg-fake.js';
import { createTregSource, mapTregChannel, parseWhen, TREG_CHANNEL_ENDPOINTS, tregChannelInput } from './treg-source.js';

const NOW = Date.UTC(2026, 10, 27, 0, 0);
const D = 86_400_000;

describe('mapping the pinned endpoints', () => {
  it('TikTok rows: id, link, time, length and all five counters', () => {
    const v = mapTregChannel('tiktok', TIKTOK_ANSWER, NOW);
    expect(v).toHaveLength(2);
    expect(v[0]).toEqual({
      nativeId: '7695090484124929293', url: 'https://www.tiktok.com/@nasa/video/7695090484124929293', title: 'NASA’s mission reached across the globe',
      postedAt: Date.parse('2026-11-24T17:21:28Z'), durationS: 122, views: 33900, likes: 3466, comments: 106, shares: 58, saves: 240,
    });
    expect(v[1]).toMatchObject({ views: 1200, likes: null, saves: null });
  });

  it('Instagram reels: keyed by shortcode like the Apify source, posting time from seconds', () => {
    const v = mapTregChannel('instagram', INSTAGRAM_ANSWER, NOW);
    expect(v[0]).toEqual({
      nativeId: 'DdRyQxKteC1', url: 'https://www.instagram.com/reel/DdRyQxKteC1/', title: 'Volume up', postedAt: 1789412287 * 1000, durationS: 58.05,
      views: 7911597, likes: 182227, comments: 2005, shares: null, saves: null,
    });
    expect(v).toHaveLength(2);
  });

  it('YouTube rows: relative times become approximate posting times; no likes or comments', () => {
    const v = mapTregChannel('youtube', YOUTUBE_ANSWER, NOW);
    expect(v[0]).toEqual({
      nativeId: 'ONAuUyml0yI', url: 'https://www.youtube.com/watch?v=ONAuUyml0yI', title: "We're trying something new...", postedAt: NOW - 10 * D, postedApprox: true,
      durationS: null, views: 1284476, likes: null, comments: null, shares: null, saves: null,
    });
    expect(v[1]!.postedAt).toBe(NOW - 5 * 3_600_000);
  });

  it('parses times: ISO is exact, "ago" and Vietnamese are approximate, junk is null', () => {
    expect(parseWhen('2026-11-20T10:00:00Z', NOW)).toEqual({ at: Date.parse('2026-11-20T10:00:00Z'), approx: false });
    expect(parseWhen('Streamed 2 weeks ago', NOW)).toEqual({ at: NOW - 14 * D, approx: true });
    expect(parseWhen('3 ngày trước', NOW)).toEqual({ at: NOW - 3 * D, approx: true });
    expect(parseWhen('soon', NOW)).toEqual({ at: null, approx: false });
    expect(mapTregChannel('facebook', TIKTOK_ANSWER, NOW)).toEqual([]);
    expect(mapTregChannel('tiktok', { error: 'x' }, NOW)).toEqual([]);
  });

  it('request bodies follow the catalog parameters', () => {
    expect(tregChannelInput({ platform: 'tiktok', url: 'https://www.tiktok.com/@bep', handle: '@bep' }, 10)).toEqual({ account: 'bep', limit: 10 });
    expect(tregChannelInput({ platform: 'instagram', url: 'https://www.instagram.com/tra/', handle: 'tra' }, 10)).toEqual({ handle: 'tra' });
    expect(tregChannelInput({ platform: 'youtube', url: 'https://www.youtube.com/@x', handle: 'x' }, 50)).toEqual({ channel: 'https://www.youtube.com/@x', limit: 30 });
    expect(() => tregChannelInput({ platform: 'facebook', url: 'u', handle: 'h' }, 5)).toThrow(SourceUnavailableError);
  });
});

describe('callTregBudgeted', () => {
  let k: TregKit;
  beforeEach(() => { k = makeTregKit(); });
  afterEach(() => k.cleanup());
  const ID = TREG_CHANNEL_ENDPOINTS.tiktok;
  const call = (o: Partial<Parameters<typeof callTregBudgeted>[2]> = {}) =>
    callTregBudgeted(k.client('dream'), ID, { db: k.h.db, module: 'dream', purpose: 'quét kênh tiktok @bep', budgetUsd: 1, body: { account: 'bep' }, ...o });

  it('holds the reservation, sends it as the ceiling, writes the call id at once and settles at X-Treg-Cost-Micro', async () => {
    await k.connect();
    k.fake.replies[ID] = { body: TIKTOK_ANSWER, costMicro: 500, callId: 'call_7' };
    const charges: unknown[] = [];
    const res = await call({ onCharge: (c) => charges.push(c) });
    expect(res.costUsd).toBe(0.0005);
    const sent = k.fake.calls()[0]!;
    expect(sent.headers['x-treg-route-max-cost']).toBe(TREG_RESERVE_USD.toFixed(6));
    expect(sent.headers['x-treg-meta']).toBe('app=aios, module=dream');
    expect(sent.body).toEqual({ account: 'bep' });
    expect(listSpend(k.h.db)).toEqual([expect.objectContaining({ provider: 'treg', module: 'dream', target: ID, status: 'done', external_id: 'call_7', reserved_usd: 0.01, cost_usd: 0.0005, charged_usd: 0.0005 })]);
    expect(charges).toEqual([{ chargedUsd: 0.0005, known: true }]);
    // Treg's own log (core caps) has the same call
    expect(k.client('dream').spend().dayMicro).toBe(500);
  });

  it('a module the owner did not allow gets TregUnavailableError, with nothing reserved or sent', async () => {
    await k.connect({ modules: 'ads' });
    const e = await call().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(TregUnavailableError);
    expect((e as TregUnavailableError).code).toBe('not_allowed');
    expect((e as TregUnavailableError).link).toBe('/connections?service=treg');
    expect(listSpend(k.h.db)).toEqual([]);
    expect(k.fake.requests).toEqual([]);
  });

  it("the module's monthly Treg budget is checked before Treg's caps: nothing is sent", async () => {
    await k.connect();
    await expect(call({ budgetUsd: 0 })).rejects.toBeInstanceOf(BudgetError);
    await expect(call({ budgetUsd: 0.005 })).rejects.toThrow('Hết ngân sách Treg tháng này');
    expect(k.fake.requests).toEqual([]);
    expect(listSpend(k.h.db)).toEqual([]);
  });

  it("Treg's own day cap refuses before the request: the row settles at 0 and the error stops the pass", async () => {
    await k.connect({ cap_day_usd: '0.001', cap_call_usd: '0.001' });
    k.fake.prices[ID] = { usd: 0.002, type: 'per_call' };
    const e = (await call().catch((x: unknown) => x)) as TregCallError;
    expect(e).toBeInstanceOf(TregCallError);
    expect(e.code).toBe('cap_call');
    expect(e.stop).toBe(true);
    expect(k.fake.calls()).toEqual([]);
    expect(listSpend(k.h.db)[0]).toMatchObject({ status: 'not_started', charged_usd: 0 });
  });

  it('402 from treg (no balance): refused, 0 charged, stop', async () => {
    await k.connect();
    k.fake.replies[ID] = { status: 402, body: { error: 'insufficient_balance', balance_micro: 1, topup: 'https://treg.to/billing' }, tregError: true };
    const e = (await call().catch((x: unknown) => x)) as TregCallError;
    expect(e.code).toBe('balance');
    expect(e.stop).toBe(true);
    expect(e.message).not.toContain('treg.to/billing');
    expect(listSpend(k.h.db)[0]).toMatchObject({ status: 'not_started', charged_usd: 0 });
    expect(monthSpent(k.h.db, { provider: 'treg' })).toBe(0);
  });

  it('a provider 4xx that Treg billed settles at the billed cost; the channel fails but the pass goes on', async () => {
    await k.connect();
    k.fake.replies[ID] = { status: 404, body: { error: 'no such user' }, costMicro: 2000, callId: 'call_9' };
    const e = (await call().catch((x: unknown) => x)) as TregCallError;
    expect(e.code).toBe('not_found');
    expect(e.stop).toBe(false);
    expect(listSpend(k.h.db)[0]).toMatchObject({ status: 'done', external_id: 'call_9', charged_usd: 0.002 });
  });

  it('no answer (network): settled at the reservation, never 0', async () => {
    await k.connect();
    k.fake.offline = true;
    const e = (await call().catch((x: unknown) => x)) as TregCallError;
    expect(e.code).toBe('network');
    expect(listSpend(k.h.db)[0]).toMatchObject({ status: 'lost', charged_usd: 0.01, cost_usd: null });
  });
});

describe('treg channel source', () => {
  let k: TregKit;
  beforeEach(() => { k = makeTregKit(); });
  afterEach(() => k.cleanup());
  const tiktok: ChannelRef = { platform: 'tiktok', url: 'https://www.tiktok.com/@nasa', handle: 'nasa' };

  const source = (platforms: string[], moduleId = 'dream') =>
    createTregSource({ db: k.h.db, module: moduleId, treg: () => k.client(moduleId), platforms: () => platforms, budgetUsd: () => 1, now: () => NOW });

  it('is picked only for the platforms the owner set to Treg; the rest go on to the next source', () => {
    const s = source(['tiktok']);
    expect(pickSource([s, noneSource], 'tiktok')).toBe(s);
    expect(pickSource([s, noneSource], 'instagram')).toBe(noneSource);
    expect(source(['facebook']).supports('facebook')).toBe(false); // no pinned endpoint
  });

  it('reads the latest videos and reports the charge', async () => {
    await k.connect();
    k.fake.replies[TREG_CHANNEL_ENDPOINTS.tiktok] = { body: TIKTOK_ANSWER, costMicro: 500, callId: 'call_1' };
    const r = await source(['tiktok']).listRecent(tiktok, 1);
    expect(r.videos.map((v) => v.nativeId)).toEqual(['7695090484124929293']);
    expect(r.charge).toEqual({ chargedUsd: 0.0005, known: true });
    expect(k.fake.calls()[0]!.body).toEqual({ account: 'nasa', limit: 1 });
  });

  it('not allowed in Kết nối › Treg: says so (SourceUnavailableError), sends nothing', async () => {
    await k.connect({ modules: 'social' });
    const e = await source(['tiktok']).listRecent(tiktok, 5).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(SourceUnavailableError);
    expect((e as Error).message).toContain('Module được dùng');
    expect(k.fake.requests).toEqual([]);
  });

  it('a failed call carries its charge to the scan', async () => {
    await k.connect();
    k.fake.offline = true;
    const e = (await source(['tiktok']).listRecent(tiktok, 5).catch((x: unknown) => x)) as TregCallError & { charge: unknown };
    expect(e.charge).toEqual({ chargedUsd: 0.01, known: false });
  });
});
