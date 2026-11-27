// The social module's state and work: linked accounts, the 30-minute sync (account numbers, the account's own
// posts, per-milestone snapshots, a durable feed for other modules) and the manual refresh. No HTTP here.
import { randomUUID } from 'node:crypto';

import { hasComposioKey } from '../../_lib/composio.js';
import {
  ComposioConnectionExpiredError,
  FbBudgetExceeded,
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_LABEL,
  SocialStatsError,
  requireActiveConnection,
  type AccountPost,
  type MetricValues,
  type SocialPlatform,
} from '../../_lib/social-stats/index.js';
import type { ModuleContext } from '../../../src/modules/sdk.js';
import { listToolkitConnections, pickSource, type SocialSource, type SourceAccount } from './source.js';
import type { ChannelState, ChannelStatusDto, ConnectionsDto, SocialAccountDto, SyncSummary } from './types.js';

type Db = ModuleContext['db'];
type Log = Pick<ModuleContext['log'], 'info' | 'warn' | 'error'>;

/** Marketing's metric functions (provided as `metricKit`), so ER and milestone windows match Facebook's. */
export interface MetricKit {
  erOf(m: { reactions: number | null; comments: number | null; shares: number | null; reach: number | null }): number | null;
  median(values: readonly number[]): number | null;
  dueMilestone(publishedAt: number, now: number, captured: ReadonlySet<string>): string | null;
}

export interface SocialDeps {
  db: Db;
  log: Log;
  /** marketing's metric kit; undefined when marketing is not running (no ER, no milestone snapshots then) */
  kit(): MetricKit | undefined;
  maxPosts?(): number;
  hasKey?(): boolean;
  source?(account: SourceAccount): SocialSource;
  attention?: Pick<ModuleContext['attention'], 'raise' | 'resolve'>;
  now?(): number;
}

export class SocialError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'SocialError';
  }
}

export interface AccountRow {
  id: string;
  platform: SocialPlatform;
  external_id: string;
  connection_id: string;
  entity_id: string;
  handle: string;
  display_name: string;
  picture_url: string;
  status: 'ACTIVE' | 'EXPIRED' | 'ERROR';
  last_error: string;
  followers: number | null;
  posts: number | null;
  views: number | null;
  stats_at: number | null;
  last_sync_at: number | null;
  timezone: string;
  created_at: number;
  updated_at: number;
}

export interface PostRow {
  id: number;
  account_id: string;
  platform: SocialPlatform;
  external_id: string;
  title: string;
  caption: string;
  permalink: string;
  thumb_url: string;
  format: string;
  duration_s: number | null;
  published_at: number;
  first_seen_at: number;
  updated_at: number;
}

export interface StatRow {
  post_id: number;
  milestone: string;
  captured_at: number;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  er: number | null;
}

export const REFRESH_MIN_INTERVAL_SEC = 600;
/** Instagram insight calls per account per pass (each one is a Composio request). */
const MAX_INSIGHTS_PER_ACCOUNT = 15;
/** The rolling 'latest' snapshot of an Instagram post is refreshed at most this often (insights cost a call). */
const IG_LATEST_EVERY_SEC = 12 * 3600;
/** Posts older than this get no more 'latest' insight calls. */
const LATEST_MAX_AGE_SEC = 90 * 86400;
const DEFAULT_TZ = 'Asia/Ho_Chi_Minh';

export function accountToDto(r: AccountRow): SocialAccountDto {
  return {
    id: r.id,
    platform: r.platform,
    externalId: r.external_id,
    handle: r.handle,
    displayName: r.display_name,
    pictureUrl: r.picture_url,
    status: r.status,
    lastError: r.last_error,
    followers: r.followers,
    posts: r.posts,
    views: r.views,
    statsAt: r.stats_at,
    lastSyncAt: r.last_sync_at,
  };
}

/** `2026-11-24` in the timezone. */
export function localDay(sec: number, tz: string): string {
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch {
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  }
  return fmt.format(new Date(sec * 1000));
}

const STATE_TEXT: Record<ChannelState, string> = {
  connected: 'Đã kết nối',
  expired: 'Hết hạn, cần nối lại',
  error: 'Lỗi lần đọc gần nhất',
  'not-linked': 'Chưa kết nối',
  'no-key': 'Chưa nhập khoá Composio',
};

function helpFor(state: ChannelState, platform: SocialPlatform, row: AccountRow | null): string {
  const label = SOCIAL_PLATFORM_LABEL[platform];
  switch (state) {
    case 'no-key': return 'Thêm khoá Composio ở Kết nối › Composio, rồi quay lại đây chọn kênh để theo dõi.';
    case 'not-linked': return `Nối tài khoản ${label} trong Composio (Kết nối › Composio), rồi bấm "Theo dõi kênh này" ở trang ${label}.`;
    case 'expired': return `Kết nối Composio của ${row?.handle || label} đã hết hạn. Vào Composio nối lại ${label}, rồi chọn kết nối mới ở trang ${label}. Các kênh khác vẫn chạy bình thường.`;
    case 'error': return `Lần đọc gần nhất lỗi: ${row?.last_error || 'không rõ'}. Máy sẽ thử lại sau 30 phút.`;
    case 'connected': return platform === 'youtube'
      ? 'Chỉ có số công khai của kênh và từng video. Chưa có giờ xem, tỷ lệ giữ chân, chuỗi theo ngày.'
      : 'Số của tài khoản Business hoặc Creator: người theo dõi, bài, reach từng bài.';
  }
}

export function createSocial(deps: SocialDeps) {
  const { db, log } = deps;
  const now = () => deps.now?.() ?? Math.floor(Date.now() / 1000);
  const hasKey = () => (deps.hasKey ?? hasComposioKey)();
  const sourceOf = (a: SourceAccount) => (deps.source ?? pickSource)(a);
  const maxPosts = () => Math.max(5, Math.min(50, Math.round(Number(deps.maxPosts?.() ?? 30)) || 30));
  let running: Promise<SyncSummary> | null = null;

  // ── state ──────────────────────────────────────────────────────────
  const getState = (key: string): string | null =>
    (db.prepare('SELECT value FROM social_state WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? null;
  const setState = (key: string, value: string) =>
    db.prepare(`INSERT INTO social_state (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(key, value, now());

  // ── accounts ───────────────────────────────────────────────────────
  const listAccountRows = (): AccountRow[] => db.prepare('SELECT * FROM social_accounts ORDER BY platform, created_at').all() as AccountRow[];
  const getAccountRow = (id: string): AccountRow | null => (db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(id) as AccountRow | undefined) ?? null;
  /** The channel shown for a platform: the first linked one (one channel per platform in this release). */
  const accountFor = (platform: SocialPlatform): AccountRow | null =>
    (db.prepare('SELECT * FROM social_accounts WHERE platform = ? ORDER BY created_at LIMIT 1').get(platform) as AccountRow | undefined) ?? null;
  const toSource = (r: AccountRow): SourceAccount => ({ platform: r.platform, externalId: r.external_id, connectionId: r.connection_id, entityId: r.entity_id });

  function channelStatus(platform: SocialPlatform): ChannelStatusDto {
    const row = accountFor(platform);
    let state: ChannelState;
    if (!hasKey()) state = 'no-key';
    else if (!row) state = 'not-linked';
    else if (row.status === 'EXPIRED') state = 'expired';
    else if (row.status === 'ERROR') state = 'error';
    else state = 'connected';
    return { platform, label: SOCIAL_PLATFORM_LABEL[platform], state, stateText: STATE_TEXT[state], help: helpFor(state, platform, row), account: row ? accountToDto(row) : null };
  }

  async function connections(): Promise<ConnectionsDto> {
    if (!hasKey()) return { composio: false, connections: [] };
    const linked = new Map(listAccountRows().map((r) => [r.connection_id, r.id]));
    const out: ConnectionsDto = { composio: true, connections: [] };
    for (const platform of SOCIAL_PLATFORMS) {
      try {
        for (const c of await listToolkitConnections(platform)) {
          if (c.toolkit !== platform) continue;
          out.connections.push({ id: c.id, platform, status: c.status, alias: c.alias, linkedAccountId: linked.get(c.id) ?? null });
        }
      } catch (err) {
        out.error = `Không đọc được danh sách kết nối Composio: ${String((err as Error)?.message ?? err).slice(0, 160)}`;
      }
    }
    out.connections.sort((a, b) => Number(b.status === 'ACTIVE') - Number(a.status === 'ACTIVE'));
    return out;
  }

  function recordDaily(r: AccountRow, followers: number | null, posts: number | null, views: number | null, at: number): void {
    db.prepare(`INSERT INTO social_account_daily (account_id, day, followers, posts, views, captured_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(account_id, day) DO UPDATE SET followers = excluded.followers, posts = excluded.posts, views = excluded.views, captured_at = excluded.captured_at`)
      .run(r.id, localDay(at, r.timezone), followers, posts, views, at);
  }

  /** Links (or re-links with a new connection) the channel a Composio connection owns. */
  async function link(platform: SocialPlatform, connectionId: string): Promise<SocialAccountDto> {
    if (!SOCIAL_PLATFORMS.includes(platform)) throw new SocialError(400, 'Nền tảng không hợp lệ (chỉ YouTube hoặc Instagram).');
    if (!hasKey()) throw new SocialError(412, 'Chưa có khoá Composio. Thêm ở Kết nối › Composio.');
    try {
      const target = await requireActiveConnection(listToolkitConnections, platform, String(connectionId ?? ''), SOCIAL_PLATFORM_LABEL[platform]);
      const identity = await sourceOf({ platform, externalId: '', ...target }).identity({ platform, externalId: '', ...target });
      const t = now();
      const existing = db.prepare('SELECT * FROM social_accounts WHERE platform = ? AND external_id = ?').get(platform, identity.externalId) as AccountRow | undefined;
      const id = existing?.id ?? randomUUID();
      if (existing) {
        db.prepare(`UPDATE social_accounts SET connection_id = ?, entity_id = ?, handle = ?, display_name = ?, picture_url = ?, status = 'ACTIVE', last_error = '',
          followers = ?, posts = ?, views = ?, stats_at = ?, updated_at = ? WHERE id = ?`)
          .run(target.connectionId, target.entityId, identity.handle, identity.displayName, identity.pictureUrl, identity.followers, identity.posts, identity.views, t, t, id);
      } else {
        db.prepare(`INSERT INTO social_accounts (id, platform, external_id, connection_id, entity_id, handle, display_name, picture_url, status, followers, posts, views, stats_at, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?)`)
          .run(id, platform, identity.externalId, target.connectionId, target.entityId, identity.handle, identity.displayName, identity.pictureUrl, identity.followers, identity.posts, identity.views, t, t, t);
      }
      const row = getAccountRow(id)!;
      recordDaily(row, identity.followers, identity.posts, identity.views, t);
      deps.attention?.resolve(`expired:${id}`);
      return accountToDto(row);
    } catch (err) {
      if (err instanceof SocialStatsError) throw new SocialError(err.status, err.message);
      if (err instanceof ComposioConnectionExpiredError) throw new SocialError(409, `Kết nối ${SOCIAL_PLATFORM_LABEL[platform]} đã hết hạn, hãy nối lại trong Composio.`);
      if (err instanceof FbBudgetExceeded) throw new SocialError(429, 'Đã dùng hết ngân sách gọi Composio của giờ này. Thử lại sau.');
      throw new SocialError(502, `${SOCIAL_PLATFORM_LABEL[platform]} không trả lời: ${String((err as Error)?.message ?? err).slice(0, 200)}`);
    }
  }

  /** Stops following a channel; its posts and numbers are removed (the Composio connection is not touched). */
  function unlink(id: string): void {
    if (!getAccountRow(id)) throw new SocialError(404, 'Không tìm thấy kênh này.');
    db.transaction(() => {
      db.prepare('DELETE FROM social_video_stats WHERE post_id IN (SELECT id FROM social_posts WHERE account_id = ?)').run(id);
      db.prepare('DELETE FROM social_posts WHERE account_id = ?').run(id);
      db.prepare('DELETE FROM social_account_daily WHERE account_id = ?').run(id);
      db.prepare('DELETE FROM social_accounts WHERE id = ?').run(id);
    })();
    deps.attention?.resolve(`expired:${id}`);
  }

  // ── posts and snapshots ────────────────────────────────────────────
  function upsertPost(r: AccountRow, p: AccountPost, t: number): { id: number; created: boolean } {
    const existing = db.prepare('SELECT id FROM social_posts WHERE platform = ? AND external_id = ?').get(r.platform, p.externalId) as { id: number } | undefined;
    if (existing) {
      db.prepare(`UPDATE social_posts SET account_id = ?, title = ?, caption = ?, permalink = ?, thumb_url = ?, format = ?, duration_s = COALESCE(?, duration_s),
        published_at = ?, updated_at = ? WHERE id = ?`)
        .run(r.id, p.title, p.caption, p.permalink, p.thumbUrl, p.format, p.durationS, p.publishedAt, t, existing.id);
      return { id: existing.id, created: false };
    }
    const info = db.prepare(`INSERT INTO social_posts (account_id, platform, external_id, title, caption, permalink, thumb_url, format, duration_s, published_at, first_seen_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(r.id, r.platform, p.externalId, p.title, p.caption, p.permalink, p.thumbUrl, p.format, p.durationS, p.publishedAt, t, t);
    const id = Number(info.lastInsertRowid);
    db.prepare(`INSERT INTO social_feed (kind, post_id, milestone, at) VALUES ('published', ?, NULL, ?)`).run(id, t);
    return { id, created: true };
  }

  function writeStat(postId: number, milestone: string, at: number, m: MetricValues): void {
    const er = deps.kit()?.erOf({ reactions: m.likes, comments: m.comments, shares: m.shares, reach: m.reach }) ?? null;
    db.prepare(`INSERT INTO social_video_stats (post_id, milestone, captured_at, views, likes, comments, shares, saves, reach, er) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(post_id, milestone) DO UPDATE SET captured_at = excluded.captured_at, views = excluded.views, likes = excluded.likes, comments = excluded.comments,
        shares = excluded.shares, saves = excluded.saves, reach = excluded.reach, er = excluded.er`)
      .run(postId, milestone, at, m.views, m.likes, m.comments, m.shares, m.saves, m.reach, er);
    if (milestone !== 'latest') db.prepare(`INSERT INTO social_feed (kind, post_id, milestone, at) VALUES ('snapshot', ?, ?, ?)`).run(postId, milestone, at);
  }

  const hasAny = (m: MetricValues) => Object.values(m).some((v) => v !== null);

  /** One account: identity numbers, the latest posts, due milestone snapshots. Throws the typed Composio errors. */
  async function syncAccount(r: AccountRow, out: SyncSummary): Promise<void> {
    const src = sourceOf(toSource(r));
    const t = now();
    const identity = await src.identity(toSource(r));
    db.prepare(`UPDATE social_accounts SET handle = ?, display_name = ?, picture_url = ?, followers = ?, posts = ?, views = ?, stats_at = ?, updated_at = ? WHERE id = ?`)
      .run(identity.handle || r.handle, identity.displayName || r.display_name, identity.pictureUrl || r.picture_url, identity.followers, identity.posts, identity.views, t, t, r.id);
    recordDaily(r, identity.followers, identity.posts, identity.views, t);

    const listed = await src.listPosts(toSource(r), maxPosts());
    const kit = deps.kit();
    let insightCalls = 0;
    for (const { post, metrics } of listed) {
      const { id } = upsertPost(r, post, t);
      out.posts++;
      const stats = db.prepare('SELECT milestone, captured_at FROM social_video_stats WHERE post_id = ?').all(id) as { milestone: string; captured_at: number }[];
      const captured = new Set(stats.map((s) => s.milestone));
      const due = kit?.dueMilestone(post.publishedAt, t, captured) ?? null;
      const latestAt = stats.find((s) => s.milestone === 'latest')?.captured_at ?? null;
      let m = metrics;
      let latestDue = true;
      if (r.platform === 'instagram' && src.postInsights) {
        // insights cost one call per post: milestones first, then a stale 'latest' while the post is recent
        const stale = (latestAt === null || t - latestAt >= IG_LATEST_EVERY_SEC) && t - post.publishedAt <= LATEST_MAX_AGE_SEC;
        latestDue = !!due || stale;
        if (latestDue && insightCalls < MAX_INSIGHTS_PER_ACCOUNT) {
          insightCalls++;
          const ins = await src.postInsights(toSource(r), post.externalId);
          m = { ...metrics, ...Object.fromEntries(Object.entries(ins).filter(([, v]) => v !== null && v !== undefined)) } as MetricValues;
        } else if (latestDue) {
          continue; // over this pass's insight budget: try at the next pass (the milestone window is twice its age)
        }
      }
      if (!hasAny(m)) continue;
      if (due) {
        writeStat(id, due, t, m);
        out.snapshots++;
      }
      if (latestDue) writeStat(id, 'latest', t, m);
    }
    db.prepare(`UPDATE social_accounts SET status = 'ACTIVE', last_error = '', last_sync_at = ?, updated_at = ? WHERE id = ?`).run(t, t, r.id);
  }

  async function runOnce(): Promise<SyncSummary> {
    const out: SyncSummary = { accounts: 0, posts: 0, snapshots: 0, expired: [], failed: [], budgetStopped: false };
    if (!hasKey()) return { ...out, skipped: 'no-key' };
    const t = now();
    const until = Number(getState('budget_stopped_until') ?? 0);
    if (until > t) return { ...out, budgetStopped: true, skipped: 'budget' };
    for (const r of listAccountRows()) {
      if (r.status === 'EXPIRED') continue;
      out.accounts++;
      try {
        await syncAccount(r, out);
      } catch (err) {
        if (err instanceof FbBudgetExceeded) {
          // stop this pass; the budget is hourly, the next pass after the hour turns picks up where this one stopped
          setState('budget_stopped_until', String(t - (t % 3600) + 3600));
          out.budgetStopped = true;
          log.warn({ account: r.id }, 'social: hết ngân sách gọi Composio của giờ này, dừng lượt lấy số liệu');
          break;
        }
        if (err instanceof ComposioConnectionExpiredError) {
          db.prepare(`UPDATE social_accounts SET status = 'EXPIRED', last_error = ?, updated_at = ? WHERE id = ?`).run('Kết nối Composio đã hết hạn.', now(), r.id);
          out.expired.push(r.id);
          deps.attention?.raise({
            key: `expired:${r.id}`,
            title: `Kết nối ${SOCIAL_PLATFORM_LABEL[r.platform]} ${r.handle || r.display_name} đã hết hạn`,
            detail: `Vào Composio nối lại ${SOCIAL_PLATFORM_LABEL[r.platform]}, rồi chọn kết nối mới ở Mạng xã hội › ${SOCIAL_PLATFORM_LABEL[r.platform]}.`,
            link: `/m/social/${r.platform}`,
            severity: 'warn',
          });
          continue; // one expired channel does not stop the others
        }
        const message = String((err as Error)?.message ?? err).slice(0, 200);
        db.prepare(`UPDATE social_accounts SET status = 'ERROR', last_error = ?, updated_at = ? WHERE id = ?`).run(message, now(), r.id);
        out.failed.push(r.id);
        log.warn({ account: r.id, err: message }, 'social: lấy số liệu một kênh lỗi');
      }
    }
    return out;
  }

  /** One pass over every linked channel (the 30-minute timer and "Lấy số liệu mới" share the pass in flight). */
  function sync(): Promise<SyncSummary> {
    running ??= runOnce().finally(() => {
      running = null;
    });
    return running;
  }

  function refreshWaitSec(): number {
    const last = Number(getState('last_refresh_at') ?? 0);
    return last ? Math.max(0, last + REFRESH_MIN_INTERVAL_SEC - now()) : 0;
  }

  /** "Lấy số liệu mới": at most once every 10 minutes. */
  async function refresh(): Promise<SyncSummary> {
    const wait = refreshWaitSec();
    if (wait > 0) throw new SocialError(429, `Vừa lấy số liệu xong. Thử lại sau ${Math.ceil(wait / 60)} phút.`);
    setState('last_refresh_at', String(now()));
    return sync();
  }

  function budgetStoppedUntil(): number | null {
    const until = Number(getState('budget_stopped_until') ?? 0);
    return until > now() ? until : null;
  }

  return {
    now,
    db,
    listAccountRows,
    getAccountRow,
    accountFor,
    channelStatus,
    connections,
    link,
    unlink,
    sync,
    refresh,
    refreshWaitSec,
    budgetStoppedUntil,
    kit: deps.kit,
  };
}

export type Social = ReturnType<typeof createSocial>;
