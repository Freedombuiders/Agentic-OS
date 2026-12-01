// Đọc bài mới của một tài khoản. Mỗi nền tảng một nguồn, MIỄN PHÍ TRƯỚC:
//   github  API REST công khai (sự kiện công khai: repo mới, bản phát hành, star), token tuỳ chọn cho 5.000 lượt/giờ
//   reddit  RSS reddit.com/user/<tên>/submitted/.rss (miễn phí, không có điểm, hay bị chặn)
//           hoặc Treg crawl4ai.reddit.user.posts khi chủ chọn 'treg' / 'rss_treg' (RSS bị chặn mới dùng Treg)
//   x       chỉ qua Treg crawl4ai.x.user.posts (chủ phải nhập khoá và đặt ngân sách tháng > 0)
// Chữ từ mạng chỉ lưu làm dữ liệu; chỉ vào prompt trong khối không đáng tin.
import { collapse, num, obj, parseFeed, str, toIso } from './parse.js';
import type { AccountRow, Platform } from './people.js';
import { TREG_ENDPOINTS, TregBudgetError, TregCallError, TregUnavailableError, type TregClient } from './treg.js';

export type PostKind = 'post' | 'repost' | 'repo' | 'release' | 'star';

export interface ExpertPostIn {
  nativeId: string;
  kind: PostKind;
  url: string;
  title: string | null;
  text: string | null;
  /** GitHub: owner/repo của sự kiện; Reddit: r/subreddit */
  ref: string | null;
  postedAt: number | null;
  /** một số cho mỗi nền tảng (xem engagementOf); null khi nguồn không có số */
  engagement: number | null;
  metrics: Record<string, number>;
}

export interface FetchResult {
  posts: ExpertPostIn[];
  /** 'api' | 'treg' | 'rss' */
  source: string;
  costUsd: number;
  /** Treg không báo chi phí: đã tính bằng khoản giữ */
  costUnknown: boolean;
  /** ghi chú cho nhật ký lượt quét */
  note?: string;
}

/**
 * Tài khoản chưa đọc được lúc này và không phải lỗi của tài khoản (hết lượt, Treg chưa mở, hết ngân sách).
 * `stopPlatform`: cả nền tảng dừng trong lượt này. `treg`: lỗi chung của Treg, X và Reddit-qua-Treg cùng dừng.
 */
export class SourceSkipError extends Error {
  constructor(message: string, readonly stopPlatform = false, readonly treg: 'budget' | 'other' | null = null, readonly costUsd = 0) {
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

/** Một số tương tác cho mỗi bài, so sánh được trong cùng một tài khoản. */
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

// ── dòng dữ liệu → bài (thuần, có test) ──────────────────────────────

const rowsOf = (data: unknown): unknown[] => {
  for (const path of ['rows', 'output.rows', 'data.rows']) {
    let cur: unknown = data;
    for (const k of path.split('.')) cur = obj(cur)[k];
    if (Array.isArray(cur)) return cur;
  }
  return [];
};

export function mapXRows(data: unknown, handle: string): ExpertPostIn[] {
  const out: ExpertPostIn[] = [];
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
      // số của bài đăng lại thuộc về bài gốc
      engagement: repost ? null : engagementOf('x', m),
      metrics: defined(m),
    });
  }
  return out;
}

export function mapRedditRows(data: unknown): ExpertPostIn[] {
  const out: ExpertPostIn[] = [];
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

export function mapRedditFeed(xml: string): ExpertPostIn[] {
  return parseFeed(xml).flatMap((e) => {
    const id = /\/comments\/([a-z0-9]+)\//i.exec(e.link)?.[1];
    if (!id || !/^https:\/\/(www\.)?reddit\.com\//.test(e.link)) return [];
    return [{
      nativeId: id, kind: 'post' as const, url: e.link, title: clip(e.title, 300), text: clip(e.description, 1200), ref: null,
      postedAt: e.published ? Date.parse(e.published) : null, engagement: null, metrics: {},
    }];
  });
}

/** Sự kiện công khai GitHub → repo mới, bản phát hành, star. Push, issue, bình luận bỏ qua. */
export function mapGithubEvents(events: unknown): ExpertPostIn[] {
  const out: ExpertPostIn[] = [];
  for (const raw of Array.isArray(events) ? events : []) {
    const e = obj(raw);
    const id = str(e.id);
    const repo = str(obj(e.repo).name);
    if (!id || !repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) continue;
    const p = obj(e.payload);
    const base = { nativeId: id, ref: repo, postedAt: ms(e.created_at), engagement: null, metrics: {}, text: null as string | null };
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

// ── GitHub (miễn phí) ────────────────────────────────────────────────

/** Số repo tra sao mỗi tài khoản mỗi lượt quét (mỗi repo một lượt gọi API). */
export const GITHUB_REPO_LOOKUPS = 5;
const UA = 'FounderAgenticOS-Experts/0.1';

export function createGithubSource(o: { token: () => string | null; fetchImpl?: typeof fetch }): ExpertSource {
  const get = async (path: string, signal?: AbortSignal): Promise<{ status: number; body: unknown; remaining: number | null }> => {
    const token = o.token();
    const res = await (o.fetchImpl ?? fetch)(`https://api.github.com${path}`, {
      signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': UA,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    const remaining = num(res.headers.get('x-ratelimit-remaining')) ?? null;
    let body: unknown = null;
    try { body = await res.json(); } catch { /* rỗng */ }
    return { status: res.status, body, remaining };
  };
  return {
    platform: 'github',
    async fetch(account, signal) {
      const r = await get(`/users/${encodeURIComponent(account.handle)}/events/public?per_page=100`, signal);
      if (r.status === 404) throw new Error('GitHub không tìm thấy tài khoản này.');
      if (r.status === 401) throw new SourceSkipError('GitHub từ chối token. Sửa hoặc xoá GitHub token trong tab Cài đặt.', true);
      if (r.status === 403 || r.status === 429) {
        throw new SourceSkipError(
          o.token() ? 'GitHub báo hết lượt gọi trong giờ này.' : 'GitHub báo hết 60 lượt/giờ cho máy không có token. Thêm GitHub token trong tab Cài đặt.',
          true,
        );
      }
      if (r.status >= 400) throw new Error(`GitHub trả lỗi ${r.status}.`);
      const posts = mapGithubEvents(r.body);
      // số sao của các repo người này tạo hoặc phát hành, vài repo mỗi lượt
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

// ── X và Reddit qua Treg ─────────────────────────────────────────────

async function viaTreg(
  treg: TregClient, platform: 'x' | 'reddit', handle: string, body: Record<string, unknown>, signal?: AbortSignal,
): Promise<{ data: unknown; costUsd: number; costUnknown: boolean }> {
  try {
    const r = await treg.call(TREG_ENDPOINTS[platform], `đọc ${platform} ${handle}`, body, signal);
    return { data: r.data, costUsd: r.chargedUsd, costUnknown: r.costUnknown };
  } catch (e) {
    if (e instanceof TregUnavailableError) throw new SourceSkipError(e.message, true, 'other');
    if (e instanceof TregBudgetError) throw new SourceSkipError(e.message, true, 'budget');
    if (e instanceof TregCallError && e.stop) throw new SourceSkipError(e.message, true, 'other', e.chargedUsd);
    // lỗi riêng của tài khoản: vẫn báo khoản đã bị tính
    if (e instanceof TregCallError) throw Object.assign(new Error(e.message), { costUsd: e.chargedUsd });
    throw e;
  }
}

export function createXSource(o: { treg: TregClient }): ExpertSource {
  return {
    platform: 'x',
    async fetch(account, signal) {
      const r = await viaTreg(o.treg, 'x', account.handle, { username: account.handle, limit: 20 }, signal);
      return { posts: mapXRows(r.data, account.handle), source: 'treg', costUsd: r.costUsd, costUnknown: r.costUnknown };
    },
  };
}

export function createRedditSource(o: {
  treg: TregClient;
  mode: () => 'rss' | 'rss_treg' | 'treg';
  fetchImpl?: typeof fetch;
}): ExpertSource {
  const viaApi = async (handle: string, signal?: AbortSignal): Promise<FetchResult> => {
    const r = await viaTreg(o.treg, 'reddit', handle, { user: handle, kind: 'posts', sort: 'new', limit: 25 }, signal);
    return { posts: mapRedditRows(r.data), source: 'treg', costUsd: r.costUsd, costUnknown: r.costUnknown };
  };
  return {
    platform: 'reddit',
    async fetch(account, signal) {
      const mode = o.mode();
      if (mode === 'treg') return viaApi(account.handle, signal);
      const res = await (o.fetchImpl ?? fetch)(`https://www.reddit.com/user/${encodeURIComponent(account.handle)}/submitted/.rss`, {
        signal, headers: { 'User-Agent': UA, Accept: 'application/atom+xml, */*' },
      });
      if (res.status === 404) throw new Error('Reddit không tìm thấy tài khoản này.');
      if (res.status === 429 || res.status === 403) {
        // RSS bị chặn: dự phòng Treg nếu chủ đã chọn (vẫn qua cổng ngân sách), không thì dừng nguồn này
        if (mode === 'rss_treg') return viaApi(account.handle, signal);
        throw new SourceSkipError('Reddit chặn đọc RSS từ máy này. Trong tab Cài đặt, chọn "RSS, bị chặn thì dùng Treg" (cần khoá và ngân sách Treg).', true);
      }
      if (!res.ok) throw new Error(`Reddit trả lỗi ${res.status}.`);
      return { posts: mapRedditFeed(await res.text()), source: 'rss', costUsd: 0, costUnknown: false, note: 'RSS không có điểm nên bài Reddit không chấm được.' };
    },
  };
}
