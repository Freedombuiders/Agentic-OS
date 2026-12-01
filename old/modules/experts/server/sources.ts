// Reading one account's latest posts. One source per platform:
//   github  free REST API (public events: new repos, releases, stars), optional token for 5,000 calls an hour
//   x       Treg, pinned endpoint crawl4ai.x.user.posts  POST {username, limit≤100}   $0.00045 per hit, free when empty
//   reddit  Treg, pinned endpoint crawl4ai.reddit.user.posts  POST {user, kind, sort, limit}  $0.0009 per hit
//           or the free RSS feed (no score, often blocked by Reddit)
// Endpoint ids are pinned here, never searched at scan time and never chosen by an agent (docs/dev/TREG.md). Paid
// calls go through the shared spend ledger (modules/_lib/collect/treg.ts): the owner's Treg caps, then this module's
// monthly Treg budget. Text from the network is stored as data; it only reaches a prompt inside an untrusted block.
import type { DB } from '../../../src/core/db.js';
import type { TregModuleClient } from '../../../src/modules/sdk.js';
import { collapse, num, obj, parseFeed, str, toIso } from '../../_lib/collect/parse.js';
import type { Charge } from '../../_lib/collect/spend.js';
import { callTregBudgeted, TREG_RESERVE_USD, TregUnavailableError } from '../../_lib/collect/treg.js';
import type { AccountRow, Platform } from './people.js';

export const TREG_ENDPOINTS = {
  x: 'crawl4ai.x.user.posts',
  reddit: 'crawl4ai.reddit.user.posts',
} as const;

export type PostKind = 'post' | 'repost' | 'repo' | 'release' | 'star';

export interface ExpertPost {
  nativeId: string;
  kind: PostKind;
  url: string;
  title: string | null;
  text: string | null;
  /** GitHub: owner/repo the event is about */
  ref: string | null;
  postedAt: number | null;
  /** one number per platform (see engagementOf); null when the source has no numbers */
  engagement: number | null;
  metrics: Record<string, number>;
}

export interface FetchResult {
  posts: ExpertPost[];
  /** 'api' | 'treg' | 'rss' */
  source: string;
  costUsd: number;
  /** cost unknown: the reservation was counted */
  costUnknown: boolean;
  /** a remark for the run log (Vietnamese) */
  note?: string;
}

/** The account cannot be read now and it is not the account's fault (no source, not allowed, rate limit). */
export class SourceSkipError extends Error {
  constructor(message: string, readonly stopPlatform = false, readonly link?: string) {
    super(message);
    this.name = 'SourceSkipError';
  }
}

export interface ExpertSource {
  platform: Platform;
  fetch(account: Pick<AccountRow, 'platform' | 'handle'>, signal?: AbortSignal): Promise<FetchResult>;
}

const ms = (v: unknown): number | null => {
  const iso = toIso(v);
  return iso ? Date.parse(iso) : null;
};
const clip = (v: unknown, max: number): string | null => {
  const s = str(v);
  return s ? collapse(s, max) : null;
};

/** One engagement number per post, comparable within one account. */
export function engagementOf(platform: Platform, m: Record<string, number | undefined>): number | null {
  if (platform === 'x') {
    if (m.likes === undefined && m.retweets === undefined) return null;
    return (m.likes ?? 0) + 2 * (m.retweets ?? 0) + (m.replies ?? 0) + (m.quotes ?? 0);
  }
  if (platform === 'reddit') {
    if (m.score === undefined) return null;
    return Math.max(0, m.score) + (m.comments ?? 0);
  }
  return m.stars ?? null;
}

const defined = (m: Record<string, number | undefined>): Record<string, number> =>
  Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)) as Record<string, number>;

// ── rows → posts (pure, tested with the catalog's example responses) ──────────

const rowsOf = (data: unknown): unknown[] => {
  for (const path of ['rows', 'output.rows', 'data.rows']) {
    let cur: unknown = data;
    for (const k of path.split('.')) cur = obj(cur)[k];
    if (Array.isArray(cur)) return cur;
  }
  return [];
};

export function mapXRows(data: unknown, handle: string): ExpertPost[] {
  const out: ExpertPost[] = [];
  for (const raw of rowsOf(data)) {
    const o = obj(raw);
    const id = str(o.id);
    if (!id || !/^\d{1,25}$/.test(id)) continue;
    const repost = o.is_retweet === true || /^RT @/.test(str(o.text) ?? '');
    const m = { likes: num(o.likes), retweets: num(o.retweets), replies: num(o.replies), quotes: num(o.quotes) };
    out.push({
      nativeId: id,
      kind: repost ? 'repost' : 'post',
      url: `https://x.com/${handle}/status/${id}`,
      title: null,
      text: clip(o.text, 1200),
      ref: null,
      postedAt: ms(o.created),
      // a repost's numbers belong to the original post
      engagement: repost ? null : engagementOf('x', m),
      metrics: defined(m),
    });
  }
  return out;
}

export function mapRedditRows(data: unknown): ExpertPost[] {
  const out: ExpertPost[] = [];
  for (const raw of rowsOf(data)) {
    const o = obj(raw);
    if ((str(o.kind) ?? 'post') !== 'post') continue;
    const id = str(o.id);
    const url = str(o.url);
    if (!id || !url || !/^https:\/\/(www\.)?reddit\.com\//.test(url)) continue;
    const m = { score: num(o.score), comments: num(o.comments) };
    const sub = str(o.subreddit);
    out.push({
      nativeId: id,
      kind: 'post',
      url,
      title: clip(o.title, 300),
      text: clip(o.text, 1200),
      ref: sub ? `r/${sub}` : null,
      postedAt: ms(o.created),
      engagement: engagementOf('reddit', m),
      metrics: defined(m),
    });
  }
  return out;
}

export function mapRedditFeed(xml: string): ExpertPost[] {
  return parseFeed(xml).flatMap((e) => {
    const id = /\/comments\/([a-z0-9]+)\//i.exec(e.link)?.[1];
    if (!id || !/^https:\/\/(www\.)?reddit\.com\//.test(e.link)) return [];
    return [{
      nativeId: id, kind: 'post' as const, url: e.link, title: clip(e.title, 300), text: clip(e.description, 1200), ref: null,
      postedAt: e.published ? Date.parse(e.published) : null, engagement: null, metrics: {},
    }];
  });
}

/** GitHub public events → new repos, releases, stars. Pushes, issues, comments are left out. */
export function mapGithubEvents(events: unknown): ExpertPost[] {
  const out: ExpertPost[] = [];
  for (const raw of Array.isArray(events) ? events : []) {
    const e = obj(raw);
    const id = str(e.id);
    const repo = str(obj(e.repo).name);
    if (!id || !repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) continue;
    const p = obj(e.payload);
    const at = ms(e.created_at);
    const base = { nativeId: id, ref: repo, postedAt: at, engagement: null, metrics: {}, text: null as string | null };
    switch (str(e.type)) {
      case 'WatchEvent':
        out.push({ ...base, kind: 'star', url: `https://github.com/${repo}`, title: repo });
        break;
      case 'CreateEvent':
        if (str(p.ref_type) === 'repository') out.push({ ...base, kind: 'repo', url: `https://github.com/${repo}`, title: repo, text: clip(p.description, 600) });
        break;
      case 'PublicEvent':
        out.push({ ...base, kind: 'repo', url: `https://github.com/${repo}`, title: repo });
        break;
      case 'ReleaseEvent': {
        const r = obj(p.release);
        if (str(p.action) && str(p.action) !== 'published') break;
        const link = str(r.html_url);
        out.push({
          ...base, kind: 'release', url: link && link.startsWith('https://github.com/') ? link : `https://github.com/${repo}/releases`,
          title: `${repo} ${str(r.name) ?? str(r.tag_name) ?? ''}`.trim(), text: clip(r.body, 600),
        });
        break;
      }
      default:
        break;
    }
  }
  return out;
}

// ── GitHub (free) ──────────────────────────────────────────────────────

/** Repos looked up for stars per account per scan (each is one API call). */
export const GITHUB_REPO_LOOKUPS = 5;

export function createGithubSource(o: { token: () => string | null; fetchImpl?: typeof fetch }): ExpertSource {
  const get = async (path: string, signal?: AbortSignal): Promise<{ status: number; body: unknown; remaining: number | null }> => {
    const token = o.token();
    const res = await (o.fetchImpl ?? fetch)(`https://api.github.com${path}`, {
      signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'OpenAgenticOS-Experts/0.1',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    const remaining = num(res.headers.get('x-ratelimit-remaining')) ?? null;
    let body: unknown = null;
    try { body = await res.json(); } catch { /* empty */ }
    return { status: res.status, body, remaining };
  };
  return {
    platform: 'github',
    async fetch(account, signal) {
      const r = await get(`/users/${encodeURIComponent(account.handle)}/events/public?per_page=100`, signal);
      if (r.status === 404) throw new Error('GitHub không tìm thấy tài khoản này.');
      if (r.status === 401) throw new SourceSkipError('GitHub từ chối token. Sửa hoặc xoá GitHub token trong cài đặt của module.', true);
      if (r.status === 403 || r.status === 429) {
        throw new SourceSkipError(
          o.token() ? 'GitHub báo hết lượt gọi trong giờ này.' : 'GitHub báo hết 60 lượt/giờ cho máy không có token. Thêm GitHub token trong cài đặt của module.',
          true,
        );
      }
      if (r.status >= 400) throw new Error(`GitHub trả lỗi ${r.status}.`);
      const posts = mapGithubEvents(r.body);
      // stars of the repos the person created or released, a few per scan
      const refs = [...new Set(posts.filter((p) => p.kind === 'repo' || p.kind === 'release').map((p) => p.ref!))].slice(0, GITHUB_REPO_LOOKUPS);
      const stars = new Map<string, { stars: number; forks?: number; description: string | null }>();
      for (const ref of refs) {
        if (r.remaining !== null && r.remaining < 5) break;
        const rr = await get(`/repos/${ref}`, signal).catch(() => null);
        const b = obj(rr?.body);
        const s = num(b.stargazers_count);
        if (rr?.status === 200 && s !== undefined) stars.set(ref, { stars: s, forks: num(b.forks_count), description: clip(b.description, 600) });
      }
      for (const p of posts) {
        const s = p.ref ? stars.get(p.ref) : undefined;
        if (!s || p.kind === 'star') continue;
        p.metrics = defined({ stars: s.stars, forks: s.forks });
        p.engagement = s.stars;
        p.text ??= s.description;
      }
      return { posts, source: 'api', costUsd: 0, costUnknown: false };
    },
  };
}

// ── X and Reddit through Treg ──────────────────────────────────────────

export interface TregSourceOptions {
  db: DB;
  treg: () => TregModuleClient;
  budgetUsd: () => number;
}

async function viaTreg(o: TregSourceOptions, platform: 'x' | 'reddit', handle: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<{ data: unknown; charge: Charge | null }> {
  let charge: Charge | null = null;
  try {
    const res = await callTregBudgeted<unknown>(o.treg(), TREG_ENDPOINTS[platform], {
      db: o.db, module: 'experts', purpose: `đọc ${platform} ${handle}`, budgetUsd: o.budgetUsd(), reserveUsd: TREG_RESERVE_USD,
      body, signal, onCharge: (c) => { charge = c; },
    });
    return { data: res.data, charge };
  } catch (e) {
    if (e instanceof TregUnavailableError) throw new SourceSkipError(e.message, true, e.link);
    throw Object.assign(e instanceof Error ? e : new Error(String(e)), { charge });
  }
}

const result = (posts: ExpertPost[], charge: Charge | null): FetchResult => ({
  posts, source: 'treg', costUsd: charge?.chargedUsd ?? 0, costUnknown: charge ? !charge.known : false,
});

export function createXSource(o: TregSourceOptions): ExpertSource {
  return {
    platform: 'x',
    async fetch(account, signal) {
      const { data, charge } = await viaTreg(o, 'x', account.handle, { username: account.handle, limit: 20 }, signal);
      return result(mapXRows(data, account.handle), charge);
    },
  };
}

export function createRedditSource(o: TregSourceOptions & { mode: () => 'treg' | 'rss'; fetchImpl?: typeof fetch }): ExpertSource {
  return {
    platform: 'reddit',
    async fetch(account, signal) {
      if (o.mode() === 'treg') {
        const { data, charge } = await viaTreg(o, 'reddit', account.handle, { user: account.handle, kind: 'posts', sort: 'new', limit: 25 }, signal);
        return result(mapRedditRows(data), charge);
      }
      const res = await (o.fetchImpl ?? fetch)(`https://www.reddit.com/user/${encodeURIComponent(account.handle)}/submitted/.rss`, {
        signal, headers: { 'User-Agent': 'OpenAgenticOS-Experts/0.1', Accept: 'application/atom+xml, */*' },
      });
      if (res.status === 404) throw new Error('Reddit không tìm thấy tài khoản này.');
      if (res.status === 429 || res.status === 403) throw new SourceSkipError('Reddit chặn đọc RSS từ máy này. Chọn đọc Reddit qua Treg trong cài đặt của module.', true);
      if (!res.ok) throw new Error(`Reddit trả lỗi ${res.status}.`);
      return { posts: mapRedditFeed(await res.text()), source: 'rss', costUsd: 0, costUnknown: false, note: 'RSS không có điểm nên bài Reddit không chấm được.' };
    },
  };
}
