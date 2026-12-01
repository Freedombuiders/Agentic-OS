// Mapping the pinned endpoints' answers (the catalog's example responses on treg.to, 29/11/2026, trimmed) and the
// GitHub events API, plus X/Reddit through the real Treg service over a fake treg.to. No real service is reached.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listSpend } from '../../_lib/collect/spend.js';
import { makeTregKit, type TregKit } from '../../_lib/collect/treg-fake.js';
import { makeExpertsKit, type ExpertsKit } from './test-kit.js';
import {
  createGithubSource,
  createRedditSource,
  createXSource,
  engagementOf,
  mapGithubEvents,
  mapRedditFeed,
  mapRedditRows,
  mapXRows,
  SourceSkipError,
  TREG_ENDPOINTS,
} from './sources.js';

export const X_ANSWER = {
  meta: { blocked: [], partial: false, warnings: ['module: x-user-tweets: @nasa · 20 posts'] },
  recipe: 'x-user-tweets',
  version: 3,
  rows: [
    { author: 'NASA', created: '2026-10-10T16:03:01Z', id: '2108951443214569649', is_retweet: true, likes: 0, quotes: 0, replies: 0, retweets: 48, text: 'RT @NASASpox: NASA’s mission…', url: 'https://x.com/NASA/status/2108951443214569649' },
    { author: 'NASA', created: '2026-10-09T21:11:31Z', id: '2108666692368990239', is_retweet: false, likes: 1200, quotes: 10, replies: 40, retweets: 300, text: 'Artemis II science data released', url: 'https://x.com/NASA/status/2108666692368990239' },
    { author: 'NASA', id: 'not-a-number', text: 'dropped' },
  ],
};

export const REDDIT_ANSWER = {
  meta: { blocked: [], partial: false, warnings: [] },
  recipe: 'reddit-user',
  version: 2,
  rows: [
    { comments: 477, created: '2026-08-05T16:03:56Z', id: '1vgbkge', kind: 'post', score: 355, subreddit: 'u_spez', text: 'Hi everyone…', title: 'Modernizing Reddit’s infrastructure with you', url: 'https://www.reddit.com/r/u_spez/comments/1vgbkge/modernizing/' },
    { comments: 1, created: '2026-08-05T16:03:56Z', id: 'c1', kind: 'comment', score: 3, text: 'a comment', url: 'https://www.reddit.com/r/x/comments/1/a/c1/' },
    { comments: 1, created: '2026-08-05T16:03:56Z', id: 'evil', kind: 'post', score: 3, title: 'off-site', url: 'https://evil.example/' },
  ],
};

describe('mapping', () => {
  it('X rows: posts with engagement, reposts without, malformed ids dropped, links built from the handle', () => {
    const posts = mapXRows(X_ANSWER, 'nasa');
    expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({ kind: 'repost', engagement: null, url: 'https://x.com/nasa/status/2108951443214569649' });
    expect(posts[1]).toMatchObject({ kind: 'post', engagement: 1200 + 600 + 40 + 10, postedAt: Date.parse('2026-10-09T21:11:31Z') });
  });

  it('Reddit rows: posts only, reddit.com links only, score + comments', () => {
    const posts = mapRedditRows(REDDIT_ANSWER);
    expect(posts).toEqual([expect.objectContaining({ nativeId: '1vgbkge', engagement: 355 + 477, ref: 'r/u_spez', title: 'Modernizing Reddit’s infrastructure with you' })]);
  });

  it('Reddit RSS: posts without numbers', () => {
    const xml = `<feed><entry><title>Hello</title><link href="https://www.reddit.com/r/test/comments/abc123/hello/"/><updated>2026-11-28T10:00:00+00:00</updated></entry></feed>`;
    expect(mapRedditFeed(xml)).toEqual([expect.objectContaining({ nativeId: 'abc123', engagement: null, title: 'Hello' })]);
  });

  it('GitHub events: stars, new repos, releases; pushes left out', () => {
    const events = [
      { id: '1', type: 'WatchEvent', repo: { name: 'ggml-org/llama.cpp' }, created_at: '2026-11-28T10:00:00Z', payload: { action: 'started' } },
      { id: '2', type: 'CreateEvent', repo: { name: 'karpathy/nanochat' }, created_at: '2026-11-28T09:00:00Z', payload: { ref_type: 'repository', description: 'chat in 100 lines' } },
      { id: '3', type: 'CreateEvent', repo: { name: 'karpathy/nanochat' }, payload: { ref_type: 'branch' } },
      { id: '4', type: 'ReleaseEvent', repo: { name: 'karpathy/nanochat' }, payload: { action: 'published', release: { name: 'v1', html_url: 'https://github.com/karpathy/nanochat/releases/tag/v1', body: 'notes' } } },
      { id: '5', type: 'PushEvent', repo: { name: 'karpathy/nanochat' }, payload: {} },
      { id: '6', type: 'WatchEvent', repo: { name: 'bad name/../x' } },
    ];
    expect(mapGithubEvents(events).map((p) => [p.kind, p.ref, p.url])).toEqual([
      ['star', 'ggml-org/llama.cpp', 'https://github.com/ggml-org/llama.cpp'],
      ['repo', 'karpathy/nanochat', 'https://github.com/karpathy/nanochat'],
      ['release', 'karpathy/nanochat', 'https://github.com/karpathy/nanochat/releases/tag/v1'],
    ]);
  });

  it('engagement', () => {
    expect(engagementOf('x', {})).toBeNull();
    expect(engagementOf('reddit', { score: -5, comments: 2 })).toBe(2);
    expect(engagementOf('github', { stars: 7 })).toBe(7);
  });
});

describe('GitHub source', () => {
  const reply = (status: number, body: unknown, remaining = '50') => new Response(JSON.stringify(body), { status, headers: { 'x-ratelimit-remaining': remaining } });

  it('reads events, then the stars of new repos; sends the token when set', async () => {
    const seen: { url: string; auth: string | null }[] = [];
    const src = createGithubSource({
      token: () => 'ghp_test',
      fetchImpl: (async (url: string, init: RequestInit) => {
        seen.push({ url, auth: new Headers(init.headers).get('authorization') });
        if (url.includes('/events/public')) return reply(200, [{ id: '2', type: 'CreateEvent', repo: { name: 'k/new' }, payload: { ref_type: 'repository' } }]);
        return reply(200, { stargazers_count: 4200, forks_count: 10, description: 'desc' });
      }) as typeof fetch,
    });
    const r = await src.fetch({ platform: 'github', handle: 'k' });
    expect(seen.map((s) => s.url)).toEqual(['https://api.github.com/users/k/events/public?per_page=100', 'https://api.github.com/repos/k/new']);
    expect(seen[0]!.auth).toBe('Bearer ghp_test');
    expect(r.posts[0]).toMatchObject({ engagement: 4200, text: 'desc', metrics: { stars: 4200, forks: 10 } });
  });

  it('rate limit stops GitHub for the run; 404 is the account’s error', async () => {
    const limited = createGithubSource({ token: () => null, fetchImpl: (async () => reply(403, {}, '0')) as typeof fetch });
    await expect(limited.fetch({ platform: 'github', handle: 'k' })).rejects.toBeInstanceOf(SourceSkipError);
    const missing = createGithubSource({ token: () => null, fetchImpl: (async () => reply(404, {})) as typeof fetch });
    await expect(missing.fetch({ platform: 'github', handle: 'k' })).rejects.toThrow('không tìm thấy');
  });
});

describe('X and Reddit through Treg', () => {
  let kit: ExpertsKit;
  let tk: TregKit;
  beforeEach(() => {
    kit = makeExpertsKit();
    tk = makeTregKit();
    tk.fake.prices[TREG_ENDPOINTS.x] = { usd: 0.00045, type: 'per_success', method: 'POST' };
    tk.fake.prices[TREG_ENDPOINTS.reddit] = { usd: 0.0009, type: 'per_success', method: 'POST' };
  });
  afterEach(() => { tk.cleanup(); kit.cleanup(); });

  const opts = (budget = 1) => ({ db: kit.ctx.db, treg: () => tk.client('experts'), budgetUsd: () => budget });

  it('X: calls the pinned endpoint with the handle, records the charge in the shared ledger', async () => {
    await tk.connect({ modules: 'experts' });
    tk.fake.replies[TREG_ENDPOINTS.x] = { body: X_ANSWER, costMicro: 450, callId: 'call_x_1' };
    const r = await createXSource(opts()).fetch({ platform: 'x', handle: 'nasa' });
    expect(tk.fake.calls().map((c) => [c.path, c.body])).toEqual([[`/call/${TREG_ENDPOINTS.x}`, { username: 'nasa', limit: 20 }]]);
    expect(r).toMatchObject({ source: 'treg', costUsd: 0.00045 });
    expect(r.posts).toHaveLength(2);
    expect(listSpend(kit.ctx.db)).toEqual([expect.objectContaining({ provider: 'treg', module: 'experts', target: TREG_ENDPOINTS.x, external_id: 'call_x_1' })]);
  });

  it('Reddit through Treg: posts only', async () => {
    await tk.connect({ modules: 'experts' });
    tk.fake.replies[TREG_ENDPOINTS.reddit] = { body: REDDIT_ANSWER, costMicro: 900 };
    const r = await createRedditSource({ ...opts(), mode: () => 'treg' }).fetch({ platform: 'reddit', handle: 'spez' });
    expect(tk.fake.calls()[0]!.body).toEqual({ user: 'spez', kind: 'posts', sort: 'new', limit: 25 });
    expect(r.posts).toHaveLength(1);
  });

  it('module not allowed in Kết nối › Treg: a skip that stops the platform, nothing sent, nothing reserved', async () => {
    await tk.connect({ modules: 'dream' });
    const e = await createXSource(opts()).fetch({ platform: 'x', handle: 'nasa' }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(SourceSkipError);
    expect((e as SourceSkipError).stopPlatform).toBe(true);
    expect(tk.fake.requests).toEqual([]);
    expect(listSpend(kit.ctx.db)).toEqual([]);
  });

  it('no monthly budget: BudgetError before anything is sent', async () => {
    await tk.connect({ modules: 'experts' });
    await expect(createXSource(opts(0)).fetch({ platform: 'x', handle: 'nasa' })).rejects.toMatchObject({ name: 'BudgetError' });
    expect(tk.fake.calls()).toEqual([]);
  });

  it('Reddit RSS blocked: a skip that tells the owner to use Treg', async () => {
    const src = createRedditSource({ ...opts(), mode: () => 'rss', fetchImpl: (async () => new Response('', { status: 429 })) as typeof fetch });
    await expect(src.fetch({ platform: 'reddit', handle: 'spez' })).rejects.toThrow('qua Treg');
  });
});
