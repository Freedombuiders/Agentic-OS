import { describe, expect, it } from 'vitest';
import { createTregClient, metaHeader, parseHome, parsePrice, TregError, tregHttpError } from './client.js';
import { testTreg } from './index.js';
import { createFakeTreg, GOOD_TOKEN } from './test-fake.js';

describe('treg client', () => {
  it('sends the token in X-Treg-Token only and reads team and balance from /home', async () => {
    const fake = createFakeTreg();
    const home = await createTregClient({ token: GOOD_TOKEN, fetchImpl: fake.fetch }).home();
    expect(home).toEqual({ team: 'Shop Hoa Sen', balanceMicro: 930_000 });
    const req = fake.requests[0]!;
    expect(req.headers['x-treg-token']).toBe(GOOD_TOKEN);
    expect(req.headers['x-treg-org']).toBeUndefined();
    expect(JSON.stringify(req.query)).not.toContain(GOOD_TOKEN);
  });

  it('sends X-Treg-Org for a personal token', async () => {
    const fake = createFakeTreg();
    await createTregClient({ token: GOOD_TOKEN, org: 'hoa-sen', fetchImpl: fake.fetch }).home();
    expect(fake.requests[0]!.headers['x-treg-org']).toBe('hoa-sen');
  });

  it('parses catalog search rows and prices', async () => {
    const fake = createFakeTreg();
    fake.prices['tikhub.tiktok.user.profile'] = { usd: 0.0012 };
    const rows = await createTregClient({ token: GOOD_TOKEN, fetchImpl: fake.fetch }).search('tiktok profile', 5);
    expect(rows).toEqual([expect.objectContaining({ id: 'tikhub.tiktok.user.profile', method: 'POST', platform: 'tiktok', price: { usd: 0.0012, type: 'per_call', unit: 'call', varies: false } })]);
    expect(fake.requests[0]!.query).toEqual({ q: 'tiktok profile', limit: '5' });
  });

  it('call returns the body with cost and call id from the headers, and sends the ceiling and meta', async () => {
    const fake = createFakeTreg();
    fake.replies['x.y'] = { body: { followers: 12 }, costMicro: 640, callId: 'call_abc' };
    const res = await createTregClient({ token: GOOD_TOKEN, fetchImpl: fake.fetch })
      .call('x.y', { body: { username: 'abc' }, maxCostUsd: 0.05, meta: { app: 'aios', module: 'dream x!' }, idempotencyKey: 'k1' });
    expect(res).toMatchObject({ status: 200, data: { followers: 12 }, costMicro: 640, callId: 'call_abc', cached: false });
    const req = fake.calls()[0]!;
    expect(req.method).toBe('POST');
    expect(req.body).toEqual({ username: 'abc' });
    expect(req.headers['x-treg-route-max-cost']).toBe('0.050000');
    expect(req.headers['x-treg-meta']).toBe('app=aios, module=dream-x-');
    expect(req.headers['idempotency-key']).toBe('k1');
  });

  it('a call without a cost header (own key) reports null cost', async () => {
    const fake = createFakeTreg();
    fake.replies['own.tool'] = { body: [], callId: 'c1' };
    const res = await createTregClient({ token: GOOD_TOKEN, fetchImpl: fake.fetch }).call('own.tool', { query: { q: 'a' } });
    expect(res.costMicro).toBeNull();
    expect(fake.calls()[0]!.method).toBe('GET');
    expect(fake.calls()[0]!.query).toEqual({ q: 'a' });
  });

  it.each([
    [401, { error: 'not_authenticated' }, true, 'auth', 'Token Treg sai'],
    [402, { error: 'insufficient_balance', balance_micro: 5, topup_url: 'https://treg.to/topup?x' }, true, 'balance', 'hết số dư'],
    [402, { error: 'route_max_cost', max_cost_micro: 1 }, true, 'max_cost', 'trần chi'],
    [403, { error: 'funds_required', topup_url: 'https://treg.to/t' }, true, 'balance', 'hết số dư'],
    [400, { detail: 'choose an org (send X-Treg-Org)' }, true, 'org_required', 'token cá nhân'],
    [429, { error: 'org_rate_limit' }, true, 'rate_limited', 'giới hạn tốc độ'],
    [404, { detail: 'x' }, true, 'not_found', 'Không có công cụ'],
    [422, { error: 'bad input' }, false, 'bad_request', 'Nhà cung cấp từ chối'],
    [503, 'oops', false, 'upstream', 'không bị tính tiền'],
  ] as const)('maps %s to a Vietnamese error without the body', (status, body, own, code, text) => {
    const e = tregHttpError(status, body, own);
    expect(e).toBeInstanceOf(TregError);
    expect(e.code).toBe(code);
    expect(e.message).toContain(text);
    expect(e.message).not.toContain('topup');
    expect(e.message).not.toContain('balance_micro');
  });

  it('times out with a clear message', async () => {
    const fake = createFakeTreg();
    fake.replies['slow'] = { hang: true };
    const err = await createTregClient({ token: GOOD_TOKEN, fetchImpl: fake.fetch, timeoutMs: 30 }).call('slow').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TregError);
    expect((err as TregError).code).toBe('timeout');
    expect((err as TregError).message).toContain('không trả lời');
  });

  it('a network failure never echoes the URL or token', async () => {
    const fake = createFakeTreg();
    fake.offline = true;
    const err = await createTregClient({ token: GOOD_TOKEN, fetchImpl: fake.fetch }).home().catch((e: unknown) => e) as TregError;
    expect(err.code).toBe('network');
    expect(err.message).not.toContain('treg.to/home');
    expect(err.message).not.toContain(GOOD_TOKEN);
  });

  it('helpers: price, home and meta parsing are tolerant', () => {
    expect(parsePrice(undefined)).toEqual({ usd: null, type: null, unit: null, varies: true });
    expect(parsePrice({ type: 'per_result', value: 0.002, unit: 'row' })).toEqual({ usd: 0.002, type: 'per_result', unit: 'row', varies: false });
    expect(parseHome({ org: 'acme', balance: { balance_usd: 1.5 } })).toEqual({ team: 'acme', balanceMicro: 1_500_000 });
    expect(parseHome(null)).toEqual({ team: '', balanceMicro: null });
    expect(metaHeader({ a: '1', b: '2', c: '3', d: '4', e: '5', f: '6' }).split(', ')).toHaveLength(5);
  });
});

describe('treg connection test', () => {
  it('passes with the free balance call and reports team and balance', async () => {
    const fake = createFakeTreg();
    const r = await testTreg({ token: GOOD_TOKEN, modules: 'dream, social' }, undefined, fake.fetch);
    expect(r).toEqual({ ok: true, detail: 'Đã kết nối Treg team Shop Hoa Sen. Số dư $0.93. Module được dùng: dream, social.', accountLabel: 'Shop Hoa Sen' });
    expect(fake.calls()).toHaveLength(0);
  });

  it('fails on a wrong token with a Vietnamese message', async () => {
    const r = await testTreg({ token: 'nope-nope' }, undefined, createFakeTreg().fetch);
    expect(r.ok).toBe(false);
    expect(r.detail).toContain('Token Treg sai');
    expect(r.detail).not.toContain('nope-nope');
  });

  it('rejects bad caps before any request', async () => {
    const fake = createFakeTreg();
    expect((await testTreg({ token: GOOD_TOKEN, cap_day_usd: 'mười' }, undefined, fake.fetch)).detail).toContain('Trần chi mỗi ngày');
    expect((await testTreg({ token: GOOD_TOKEN, cap_day_usd: '20', cap_month_usd: '10' }, undefined, fake.fetch)).detail).toContain('không được lớn hơn');
    expect(fake.requests).toHaveLength(0);
  });
});
