// Chấm điểm, người theo dõi, đọc từng nguồn, lượt quét. Fetch giả, không gọi mạng thật.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addPerson, listAccounts, parseHandle, PeopleError, removePerson, setAccountStatus, updatePerson } from './people.js';
import { isScanDue, runScan } from './scan.js';
import { accountMedian, coStars, pickOutliers, scoreAccount } from './score.js';
import {
  createGithubSource, createRedditSource, createXSource, engagementOf, mapGithubEvents, mapRedditFeed, mapRedditRows, mapXRows, SourceSkipError,
} from './sources.js';
import { createTregClient, TREG_ENDPOINTS } from './treg.js';
import { D, DAY, fakeSource, H, makeExpertsKit, NOW, post, type ExpertsKit } from './kit.js';

describe('chấm điểm (số trong README)', () => {
  const p = (id: string, ageH: number, engagement: number | null, picked = false) => ({ id, postedAt: NOW - ageH * H, engagement, picked });

  it('trung vị trên bài cũ ít nhất 20 giờ, cần 5 bài', () => {
    expect(accountMedian([p('a', 30, 10), p('b', 30, 20), p('c', 30, 30), p('d', 30, 40)], NOW)).toBeNull();
    expect(accountMedian([p('a', 30, 10), p('b', 30, 20), p('c', 30, 30), p('d', 30, 40), p('e', 30, 50), p('moi', 2, 99999)], NOW)).toBe(30);
  });

  it('ứng viên: vượt ngưỡng, 20 giờ đến 7 ngày tuổi, chưa từng được chọn; bài đăng lại và không số không chấm', () => {
    const posts = [p('a', 30, 10), p('b', 40, 10), p('c', 50, 10), p('d', 60, 10), p('e', 70, 10), p('hot', 22, 100), p('tre', 5, 500), p('cu', 9 * 24, 500), p('xong', 25, 500, true), p('khongso', 30, null)];
    const { median, scores } = scoreAccount(posts, NOW, 3);
    expect(median).toBe(10);
    expect(scores.filter((s) => s.candidate).map((s) => s.id)).toEqual(['hot']);
    expect(scores.find((s) => s.id === 'tre')!.ratio).toBe(50);
    expect(scores.find((s) => s.id === 'khongso')!.ratio).toBeNull();
  });

  it('trung vị tối thiểu là 1; tối đa 15 bài vượt trội mỗi ngày', () => {
    const zeros = [30, 40, 50, 60, 70].map((h, i) => p(`z${i}`, h, 0));
    expect(scoreAccount([...zeros, p('x', 25, 5)], NOW, 3).scores.find((s) => s.id === 'x')!.ratio).toBe(5);
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, ratio: i + 3 }));
    const picked = pickOutliers(many);
    expect(picked).toHaveLength(15);
    expect(picked[0]!.ratio).toBe(22);
  });

  it('cùng star: hai người khác nhau trong 7 ngày', () => {
    const rows = [
      { ref: 'a/x', personId: 'p1', postedAt: NOW - D }, { ref: 'a/x', personId: 'p2', postedAt: NOW - 2 * D },
      { ref: 'a/y', personId: 'p1', postedAt: NOW - D }, { ref: 'a/y', personId: 'p1', postedAt: NOW - D },
      { ref: 'a/z', personId: 'p1', postedAt: NOW - D }, { ref: 'a/z', personId: 'p3', postedAt: NOW - 10 * D },
    ];
    expect(coStars(rows, NOW)).toEqual([{ ref: 'a/x', people: ['p1', 'p2'] }]);
  });

  it('quét đến hạn sau giờ đã chọn, trong 6 tiếng, mỗi ngày một lần', () => {
    expect(isScanDue(NOW, 7, false)).toBe(true);
    expect(isScanDue(NOW, 8, false)).toBe(false);
    expect(isScanDue(NOW, 7, true)).toBe(false);
    expect(isScanDue(NOW + 7 * H, 7, false)).toBe(false);
  });
});

describe('người theo dõi', () => {
  let kit: ExpertsKit;
  beforeEach(() => { kit = makeExpertsKit(); });
  afterEach(() => kit.cleanup());

  it('parseHandle nhận tên, @tên, link; từ chối sai nền tảng', () => {
    expect(parseHandle('github', 'https://github.com/Karpathy')).toBe('karpathy');
    expect(parseHandle('x', '@Sama')).toBe('sama');
    expect(parseHandle('x', 'https://twitter.com/sama/status/1')).toBe('sama');
    expect(parseHandle('reddit', 'u/Spez')).toBe('spez');
    expect(parseHandle('reddit', 'https://www.reddit.com/user/spez/')).toBe('spez');
    expect(parseHandle('github', 'https://x.com/sama')).toBeNull();
    expect(parseHandle('x', 'quá dài không hợp lệ ở đây')).toBeNull();
  });

  it('thêm, trùng, sửa (đổi tài khoản xoá bài cũ), xoá, tạm dừng', () => {
    const p = addPerson(kit.ctx, { name: 'Andrej', github: 'karpathy', x: '@karpathy' });
    expect(listAccounts(kit.ctx, p.id).map((a) => a.platform)).toEqual(['github', 'x']);
    expect(() => addPerson(kit.ctx, { name: 'Khác', x: 'karpathy' })).toThrow(PeopleError);
    expect(() => addPerson(kit.ctx, { name: 'Trống' })).toThrow('ít nhất một tài khoản');
    const gh = listAccounts(kit.ctx, p.id)[0]!;
    kit.ctx.db.prepare("INSERT INTO experts_posts (id, account_id, person_id, platform, native_id, kind, url, captured_at, first_seen) VALUES ('p1', ?, ?, 'github', 'n', 'star', 'https://github.com/a/b', 1, 1)").run(gh.id, p.id);
    updatePerson(kit.ctx, p.id, { name: 'Andrej K', github: 'khac', x: 'karpathy' });
    expect(kit.ctx.db.prepare('SELECT COUNT(*) AS n FROM experts_posts').get()).toEqual({ n: 0 });
    expect(setAccountStatus(kit.ctx, listAccounts(kit.ctx, p.id)[0]!.id, 'paused').status).toBe('paused');
    removePerson(kit.ctx, p.id);
    expect(listAccounts(kit.ctx)).toEqual([]);
  });
});

describe('đọc dữ liệu từng nguồn', () => {
  const X_ANSWER = {
    rows: [
      { created: '2026-10-10T16:03:01Z', id: '2108951443214569649', is_retweet: true, likes: 0, quotes: 0, replies: 0, retweets: 48, text: 'RT @x: tin' },
      { created: '2026-10-09T21:11:31Z', id: '2108666692368990239', is_retweet: false, likes: 1200, quotes: 10, replies: 40, retweets: 300, text: 'Dữ liệu Artemis II' },
      { id: 'khong-phai-so', text: 'bỏ' },
    ],
  };
  const REDDIT_ANSWER = {
    rows: [
      { comments: 477, created: '2026-08-05T16:03:56Z', id: '1vgbkge', kind: 'post', score: 355, subreddit: 'u_spez', title: 'Hạ tầng mới', url: 'https://www.reddit.com/r/u_spez/comments/1vgbkge/x/' },
      { comments: 1, id: 'c1', kind: 'comment', score: 3, url: 'https://www.reddit.com/r/x/comments/1/a/c1/' },
      { comments: 1, id: 'evil', kind: 'post', score: 3, title: 'ngoài trang', url: 'https://evil.example/' },
    ],
  };

  it('X: bài có tương tác, bài đăng lại không số, id sai bị bỏ, link dựng từ handle', () => {
    const posts = mapXRows(X_ANSWER, 'nasa');
    expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({ kind: 'repost', engagement: null, url: 'https://x.com/nasa/status/2108951443214569649' });
    expect(posts[1]).toMatchObject({ kind: 'post', engagement: 1200 + 600 + 40 + 10, postedAt: Date.parse('2026-10-09T21:11:31Z') });
  });

  it('Reddit qua Treg: chỉ bài, chỉ link reddit.com, điểm + bình luận', () => {
    expect(mapRedditRows(REDDIT_ANSWER)).toEqual([expect.objectContaining({ nativeId: '1vgbkge', engagement: 355 + 477, ref: 'r/u_spez' })]);
  });

  it('Reddit RSS: bài không có số', () => {
    const xml = '<feed><entry><title>Chào</title><link href="https://www.reddit.com/r/test/comments/abc123/chao/"/><updated>2026-11-28T10:00:00+00:00</updated></entry></feed>';
    expect(mapRedditFeed(xml)).toEqual([expect.objectContaining({ nativeId: 'abc123', engagement: null, title: 'Chào' })]);
  });

  it('GitHub: star, repo mới, bản phát hành; push bỏ qua; tên repo lạ bỏ', () => {
    const events = [
      { id: '1', type: 'WatchEvent', repo: { name: 'ggml-org/llama.cpp' }, created_at: '2026-11-28T10:00:00Z' },
      { id: '2', type: 'CreateEvent', repo: { name: 'karpathy/nanochat' }, payload: { ref_type: 'repository', description: 'chat trong 100 dòng' } },
      { id: '3', type: 'CreateEvent', repo: { name: 'karpathy/nanochat' }, payload: { ref_type: 'branch' } },
      { id: '4', type: 'ReleaseEvent', repo: { name: 'karpathy/nanochat' }, payload: { action: 'published', release: { name: 'v1', html_url: 'https://github.com/karpathy/nanochat/releases/tag/v1' } } },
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

  const reply = (status: number, body: unknown, remaining = '50') => new Response(JSON.stringify(body), { status, headers: { 'x-ratelimit-remaining': remaining } });

  it('GitHub source: đọc sự kiện rồi sao của repo mới; gửi token khi có', async () => {
    const seen: { url: string; auth: string | null }[] = [];
    const src = createGithubSource({
      token: () => 'ghp_test',
      fetchImpl: (async (url: string, init: RequestInit) => {
        seen.push({ url, auth: new Headers(init.headers).get('authorization') });
        if (url.includes('/events/public')) return reply(200, [{ id: '2', type: 'CreateEvent', repo: { name: 'k/new' }, payload: { ref_type: 'repository' } }]);
        return reply(200, { stargazers_count: 4200, forks_count: 10, description: 'mô tả' });
      }) as typeof fetch,
    });
    const r = await src.fetch({ platform: 'github', handle: 'k' });
    expect(seen.map((s) => s.url)).toEqual(['https://api.github.com/users/k/events/public?per_page=100', 'https://api.github.com/repos/k/new']);
    expect(seen[0]!.auth).toBe('Bearer ghp_test');
    expect(r.posts[0]).toMatchObject({ engagement: 4200, text: 'mô tả', metrics: { stars: 4200, forks: 10 } });
    expect(r.costUsd).toBe(0);
  });

  it('GitHub: hết lượt dừng nguồn; 404 là lỗi của tài khoản; không token thì không gửi Authorization', async () => {
    const limited = createGithubSource({ token: () => null, fetchImpl: (async () => reply(403, {}, '0')) as typeof fetch });
    const e = await limited.fetch({ platform: 'github', handle: 'k' }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(SourceSkipError);
    expect((e as SourceSkipError).stopPlatform).toBe(true);
    const missing = createGithubSource({ token: () => null, fetchImpl: (async (_u: string, init: RequestInit) => {
      expect(new Headers(init.headers).get('authorization')).toBeNull();
      return reply(404, {});
    }) as typeof fetch });
    await expect(missing.fetch({ platform: 'github', handle: 'k' })).rejects.toThrow('không tìm thấy');
  });

  describe('Treg làm dự phòng', () => {
    let kit: ExpertsKit;
    let tregCalls: { path: string; body: unknown; token: string | null }[];
    let key: string | null;
    let budget: number;
    beforeEach(() => {
      kit = makeExpertsKit();
      tregCalls = [];
      key = 'treg-key-1234';
      budget = 1;
    });
    afterEach(() => kit.cleanup());

    const tregFetch = ((url: string, init: RequestInit) => {
      tregCalls.push({ path: new URL(url).pathname, body: JSON.parse(String(init.body)), token: new Headers(init.headers).get('x-treg-token') });
      const isX = url.endsWith(TREG_ENDPOINTS.x);
      return Promise.resolve(new Response(JSON.stringify(isX ? X_ANSWER : REDDIT_ANSWER), { status: 200, headers: { 'x-treg-cost-micro': '450', 'x-treg-call-id': 'call_1' } }));
    }) as unknown as typeof fetch;
    const treg = () => createTregClient({ db: kit.ctx.db, key: () => key, budgetUsd: () => budget, fetchImpl: tregFetch, now: () => NOW });

    it('X: gọi đúng endpoint ghim với handle, ghi chi phí vào sổ', async () => {
      const r = await createXSource({ treg: treg() }).fetch({ platform: 'x', handle: 'nasa' });
      expect(tregCalls).toEqual([{ path: `/call/${TREG_ENDPOINTS.x}`, body: { username: 'nasa', limit: 20 }, token: 'treg-key-1234' }]);
      expect(r).toMatchObject({ source: 'treg', costUsd: 0.00045, costUnknown: false });
      expect(r.posts).toHaveLength(2);
      expect(kit.ctx.db.prepare('SELECT endpoint, charged_usd, call_id, status FROM experts_treg_spend').all()).toEqual([
        { endpoint: TREG_ENDPOINTS.x, charged_usd: 0.00045, call_id: 'call_1', status: 'done' },
      ]);
    });

    it('Reddit chọn treg: gọi endpoint Reddit; chọn rss thì không đụng Treg', async () => {
      const viaTreg = await createRedditSource({ treg: treg(), mode: () => 'treg' }).fetch({ platform: 'reddit', handle: 'spez' });
      expect(tregCalls[0]!.body).toEqual({ user: 'spez', kind: 'posts', sort: 'new', limit: 25 });
      expect(viaTreg.posts).toHaveLength(1);
      tregCalls.length = 0;
      const rss = createRedditSource({
        treg: treg(), mode: () => 'rss',
        fetchImpl: (async () => new Response('<feed><entry><title>t</title><link href="https://www.reddit.com/r/a/comments/zzz1/t/"/></entry></feed>', { status: 200 })) as typeof fetch,
      });
      const r = await rss.fetch({ platform: 'reddit', handle: 'spez' });
      expect(r).toMatchObject({ source: 'rss', costUsd: 0 });
      expect(tregCalls).toEqual([]);
    });

    it('RSS bị chặn: chế độ rss dừng nguồn; rss_treg dùng Treg (qua cổng ngân sách)', async () => {
      const blocked = (async () => new Response('', { status: 429 })) as typeof fetch;
      const e = await createRedditSource({ treg: treg(), mode: () => 'rss', fetchImpl: blocked }).fetch({ platform: 'reddit', handle: 'spez' }).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(SourceSkipError);
      expect(tregCalls).toEqual([]);
      const r = await createRedditSource({ treg: treg(), mode: () => 'rss_treg', fetchImpl: blocked }).fetch({ platform: 'reddit', handle: 'spez' });
      expect(r.source).toBe('treg');
      expect(tregCalls).toHaveLength(1);
      budget = 0;
      const off = await createRedditSource({ treg: treg(), mode: () => 'rss_treg', fetchImpl: blocked }).fetch({ platform: 'reddit', handle: 'spez' }).catch((x: unknown) => x);
      expect(off).toBeInstanceOf(SourceSkipError);
      expect(tregCalls).toHaveLength(1);
    });
  });
});

describe('lượt quét hằng ngày', () => {
  let kit: ExpertsKit;
  beforeEach(() => { kit = makeExpertsKit(); });
  afterEach(() => kit.cleanup());

  const history = (prefix: string, extra: ReturnType<typeof post>[] = []) => [
    ...[30, 40, 50, 60, 70, 80].map((h, i) => post(`${prefix}${i}`, { postedAt: NOW - h * H, engagement: 100 })),
    ...extra,
  ];
  const opts = (sources: Parameters<typeof runScan>[2]['sources'], tregPlatforms: Parameters<typeof runScan>[2]['tregPlatforms'] = ['x'], extra = {}) =>
    ({ sources, trigger: 'manual' as const, tregPlatforms, now: () => NOW, ...extra });

  it('ghi bài, chấm từng tài khoản với chính nó, chọn vượt trội, giữ lượt', async () => {
    addPerson(kit.ctx, { name: 'Sam', x: 'sama' });
    addPerson(kit.ctx, { name: 'Andrej', x: 'karpathy', github: 'karpathy' });
    const x = fakeSource('x', {
      sama: history('s', [post('s-hot', { postedAt: NOW - 22 * H, engagement: 900, text: 'GPT-6 ra mắt' })]),
      karpathy: history('k', [post('k-meh', { postedAt: NOW - 22 * H, engagement: 150 })]),
    }, { costUsd: 0.00045 });
    const gh = fakeSource('github', { karpathy: [post('g1', { kind: 'star', ref: 'ggml-org/llama.cpp', url: 'https://github.com/ggml-org/llama.cpp', postedAt: NOW - D, engagement: null })] });
    const r = await runScan(kit.ctx, DAY, opts({ x, github: gh }));
    expect(r.run).toMatchObject({ status: 'ok', accounts: 3, scanned: 3, failed: 0, new_posts: 15, outliers: 1, cost_usd: 0.0009 });
    expect(kit.ctx.db.prepare("SELECT ratio, outlier_day FROM experts_posts WHERE native_id = 's-hot'").get()).toEqual({ ratio: 9, outlier_day: DAY });
    expect(listAccounts(kit.ctx).find((a) => a.handle === 'sama')).toMatchObject({ median: 100, source: 'treg', last_scan_day: DAY });
    const again = await runScan(kit.ctx, DAY, { ...opts({ x, github: gh }), now: () => NOW + H });
    expect(again.run).toMatchObject({ new_posts: 0, outliers: 0 });
  });

  it('một tài khoản lỗi không dừng các tài khoản khác; 3 ngày lỗi liền thì thành error', async () => {
    addPerson(kit.ctx, { name: 'A', x: 'aaa' });
    addPerson(kit.ctx, { name: 'B', x: 'bbb' });
    const x = fakeSource('x', { aaa: new Error('tài khoản không tồn tại'), bbb: history('b') });
    for (const [i, day] of ['2026-11-27', '2026-11-28', DAY].entries()) {
      const r = await runScan(kit.ctx, day, { ...opts({ x }), trigger: 'schedule', now: () => NOW - (2 - i) * D });
      expect(r.run).toMatchObject({ scanned: 1, failed: 1, status: 'ok' });
    }
    expect(listAccounts(kit.ctx).find((a) => a.handle === 'aaa')).toMatchObject({ status: 'error', fail_days: 3 });
    const next = await runScan(kit.ctx, '2026-11-30', opts({ x }, ['x'], { now: () => NOW + D }));
    expect(next.run.accounts).toBe(1);
  });

  it('hết ngân sách Treg: X và Reddit dừng trong lượt, GitHub chạy tiếp', async () => {
    addPerson(kit.ctx, { name: 'A', x: 'aaa', reddit: 'aaa', github: 'aaa' });
    addPerson(kit.ctx, { name: 'B', x: 'bbb' });
    // đọc theo thứ tự github → reddit → x: ngân sách hết ở Reddit nên không ai hỏi X
    const x = fakeSource('x', { aaa: [], bbb: [] });
    const reddit = fakeSource('reddit', { aaa: new SourceSkipError('Ngân sách Treg đã hết.', true, 'budget') });
    const github = fakeSource('github', { aaa: [] });
    const r = await runScan(kit.ctx, DAY, opts({ x, reddit, github }, ['x', 'reddit'], { concurrency: 1 }));
    expect(r.run).toMatchObject({ status: 'budget', scanned: 1, skipped: 3 });
    expect(github.asked).toEqual(['aaa']);
    expect(reddit.asked).toEqual(['aaa']);
    expect(x.asked).toEqual([]);
  });

  it('GitHub hết lượt chỉ dừng GitHub', async () => {
    addPerson(kit.ctx, { name: 'A', github: 'aaa', x: 'aaa' });
    addPerson(kit.ctx, { name: 'B', github: 'bbb' });
    const github = fakeSource('github', { aaa: new SourceSkipError('GitHub báo hết lượt', true), bbb: [] });
    const x = fakeSource('x', { aaa: [] });
    const r = await runScan(kit.ctx, DAY, opts({ x, github }, ['x'], { concurrency: 1 }));
    expect(r.run).toMatchObject({ status: 'partial', scanned: 1, skipped: 2 });
    expect(github.asked).toEqual(['aaa']);
  });
});
