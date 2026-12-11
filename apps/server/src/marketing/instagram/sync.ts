// Đồng bộ tài khoản + bài + số đo Instagram qua Composio (chỉ đọc). Mẫu theo youtube/sync.ts.
import fs from 'node:fs';
import path from 'node:path';
import type { ServerContext } from '../../context.js';
import type { ComposioClient } from '../../composio/client.js';
import { getComposioService } from '../../composio/service.js';
import { MILESTONE_HOURS } from '../../learn/format.js';
import { downloadThumb, thumbName, thumbsDir } from '../insights/sync.js';
import { settingsOf } from '../../pg/settings.js';

const DAY = 86_400_000;
const WINDOW_DAYS = 180;
const MAX_MEDIA = 200;
const K = { run: 'mkt.instagram.last_run_at', ok: 'mkt.instagram.last_ok_at', err: 'mkt.instagram.last_error' };
const MEDIA_FIELDS = 'id,caption,media_type,media_product_type,permalink,timestamp,thumbnail_url,media_url,like_count,comments_count,username';
const USER_FIELDS = 'id,username,name,profile_picture_url,followers_count,media_count';
const THUMB_URL = (file: string) => `/api/marketing/insights/thumbs/${file}`;

export interface IgOpts {
  client?: ComposioClient | null;
  accountUserId?: (c: ComposioClient, id: string) => Promise<string | undefined>;
  now?: () => Date;
  fetch?: typeof fetch;
}
export interface IgStatus {
  running: boolean; lastRunAt: string | null; lastOkAt: string | null; lastError: string | null;
  accounts: { igUserId: string; username: string | null; media: number; followers: number | null }[];
}
export interface IgSummary { accounts: number; media: number; metrics: number; thumbs: number; dailyDays: number }

let running = false;
export const isRunning = () => running;

const getSet = (ctx: ServerContext, k: string) => settingsOf(ctx.db).get(k) ?? null;
const putSet = (ctx: ServerContext, k: string, v: string | null) => {
  if (v === null) void settingsOf(ctx.db).set(k, null);
  else void settingsOf(ctx.db).set(k, v);
};

/** Chỉ tải ảnh từ CDN của Instagram/Facebook qua https. */
export function allowedIgHost(u: string): boolean {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && /(^|\.)(cdninstagram\.com|fbcdn\.net|instagram\.com)$/i.test(x.hostname);
  } catch { return false; }
}

const num = (x: unknown): number | null => { const n = Number(x); return x === undefined || x === null || x === '' || !Number.isFinite(n) ? null : n; };
const arr = (x: unknown): any[] => (Array.isArray(x) ? x : []);
/** Danh sách trong phản hồi Composio: d, d.data, d.data.data, d.response_data... */
function list(d: any): any[] {
  for (const x of [d, d?.data, d?.data?.data, d?.response_data, d?.data?.response_data]) if (Array.isArray(x)) return x;
  return [];
}
function obj(d: any): any {
  for (const x of [d?.data?.data, d?.data, d?.response_data, d]) if (x && !Array.isArray(x) && typeof x === 'object' && (x.id || x.username)) return x;
  return null;
}
function after(d: any): string | undefined {
  return d?.paging?.cursors?.after ?? d?.data?.paging?.cursors?.after ?? d?.response_data?.paging?.cursors?.after ?? undefined;
}
const hasNext = (d: any): boolean => !!(d?.paging?.next ?? d?.data?.paging?.next ?? d?.response_data?.paging?.next);

export function postTypeOf(m: { media_type?: string; media_product_type?: string }): 'reel' | 'photo' | 'carousel' | 'video' {
  if (m.media_product_type === 'REELS') return 'reel';
  if (m.media_type === 'CAROUSEL_ALBUM') return 'carousel';
  if (m.media_type === 'VIDEO') return 'video';
  return 'photo';
}

export async function runInstagramSync(ctx: ServerContext, opts: IgOpts = {}): Promise<IgSummary | null> {
  if (running) return null;
  const svc = getComposioService(ctx);
  const client = opts.client === undefined ? svc.client() : opts.client;
  if (!client) return null;
  const now = opts.now ?? (() => new Date());
  const userOf = opts.accountUserId ?? ((c, id) => svc.accountUserId(c, id));
  running = true;
  putSet(ctx, K.run, now().toISOString());
  try {
    const sum = await syncAll(ctx, client, userOf, now, opts.fetch ?? fetch);
    putSet(ctx, K.ok, now().toISOString());
    return sum;
  } catch (e) {
    putSet(ctx, K.err, (e as Error).message.slice(0, 300));
    throw e;
  } finally { running = false; }
}

type Exec = (slug: string, args: Record<string, unknown>) => Promise<any>;

async function syncAll(ctx: ServerContext, client: ComposioClient, userOf: (c: ComposioClient, id: string) => Promise<string | undefined>, now: () => Date, f: typeof fetch): Promise<IgSummary> {
  const sum: IgSummary = { accounts: 0, media: 0, metrics: 0, thumbs: 0, dailyDays: 0 };
  const accounts = (await client.listConnectedAccounts(['instagram'])).filter((a) => a.status === 'ACTIVE');
  const seen = new Set<string>();
  const errors: string[] = [];
  fs.mkdirSync(thumbsDir(ctx), { recursive: true });
  for (const acc of accounts) {
    try {
      const userId = await userOf(client, acc.id);
      const exec: Exec = (slug, args) => client.execute(slug, args, { connectedAccountId: acc.id, userId });
      const u = obj(await exec('INSTAGRAM_GET_USER_INFO', { ig_user_id: 'me', fields: USER_FIELDS }));
      const igId = u?.id ? String(u.id) : '';
      if (!igId) throw new Error('Không đọc được tài khoản Instagram.');
      if (seen.has(igId)) continue; // cùng một tài khoản IG nối nhiều lần
      seen.add(igId);
      sum.accounts++;
      await syncAccount(ctx, exec, acc.id, igId, u, now, f, sum);
    } catch (e) { errors.push((e as Error).message); }
  }
  if (!sum.accounts && errors.length) throw new Error(errors[0]);
  putSet(ctx, K.err, errors.length ? errors[0]!.slice(0, 300) : null);
  return sum;
}

async function syncAccount(ctx: ServerContext, exec: Exec, accountId: string, igId: string, u: any, now: () => Date, f: typeof fetch, sum: IgSummary): Promise<void> {
  const db = ctx.db;
  const cid = `instagram:${igId}`;
  const username = u.username ? String(u.username) : null;
  const name = (u.name ? String(u.name) : '') || (username ? `@${username}` : igId);
  const nowIso = now().toISOString();
  const today = nowIso.slice(0, 10);

  // Ảnh đại diện cũng hết hạn: tải về, lỗi thì để trống.
  let avatar: string | null = null;
  if (u.profile_picture_url) {
    const file = thumbName(`avatar:${cid}`);
    try { if (await downloadThumb(String(u.profile_picture_url), path.join(thumbsDir(ctx), file), f, allowedIgHost)) avatar = THUMB_URL(file); } catch { /* bỏ qua */ }
    if (!avatar && fs.existsSync(path.join(thumbsDir(ctx), file))) avatar = THUMB_URL(file);
  }
  await db.prepare(
        `INSERT INTO mkt_channels (id, platform, name, avatar_url, external_id, url, enabled, status, last_synced_at)
     VALUES (?, 'instagram', ?, ?, ?, ?, 1, 'active', ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, avatar_url=COALESCE(excluded.avatar_url, mkt_channels.avatar_url), url=excluded.url, status='active', status_note=NULL, last_synced_at=excluded.last_synced_at`,
      ).run(cid, name, avatar, igId, username ? `https://www.instagram.com/${username}/` : null, nowIso);
  await db.prepare(
        `INSERT INTO mkt_ig_accounts (ig_user_id, connected_account_id, username, checked_at) VALUES (?,?,?,?)
     ON CONFLICT(ig_user_id) DO UPDATE SET connected_account_id=excluded.connected_account_id, username=excluded.username, checked_at=excluded.checked_at`,
      ).run(igId, accountId, username, nowIso);
  await db.prepare(
        `INSERT INTO mkt_channel_daily (channel_id, day, followers) VALUES (?,?,?)
     ON CONFLICT(channel_id, day) DO UPDATE SET followers=excluded.followers`,
      ).run(cid, today, num(u.followers_count));

  await syncMedia(ctx, exec, cid, name, now, f, sum);
  await syncDaily(ctx, exec, cid, now, sum);
}

async function syncMedia(ctx: ServerContext, exec: Exec, cid: string, chName: string, now: () => Date, f: typeof fetch, sum: IgSummary): Promise<void> {
  const db = ctx.db;
  const cutoff = now().getTime() - WINDOW_DAYS * DAY;
  const media: any[] = [];
  let cursor: string | undefined;
  outer: for (let page = 0; page < 8; page++) {
    const d = await exec('INSTAGRAM_GET_IG_USER_MEDIA', { ig_user_id: 'me', limit: 50, fields: MEDIA_FIELDS, ...(cursor ? { after: cursor } : {}) });
    for (const m of list(d)) {
      const at = Date.parse(m.timestamp ?? '');
      if (Number.isFinite(at) && at < cutoff) break outer; // mới -> cũ
      if (m.id) media.push(m);
      if (media.length >= MAX_MEDIA) break outer;
    }
    cursor = after(d);
    if (!cursor || !hasNext(d)) break;
  }

  const upPost = db.prepare(
    `INSERT INTO mkt_posts (id, channel_id, channel_name, platform, source, status, post_type, text, title, permalink, published_at, external_post_id, sort_at, thumbnail_url, media_count)
     VALUES (@id,@cid,@cn,'instagram','page','published',@type,@text,@title,@link,@at,@mid,@at,@thumb,1)
     ON CONFLICT(id) DO UPDATE SET channel_name=excluded.channel_name, post_type=excluded.post_type, text=excluded.text, title=excluded.title,
       permalink=excluded.permalink, published_at=excluded.published_at, sort_at=excluded.sort_at, thumbnail_url=COALESCE(excluded.thumbnail_url, mkt_posts.thumbnail_url)`,
  );
  const upMedia = db.prepare(
    `INSERT INTO mkt_post_media (post_id, external_ref, is_vertical, length_s, thumb_file, thumb_source_url, updated_at) VALUES (?,?,?,NULL,?,?,?)
     ON CONFLICT(post_id) DO UPDATE SET external_ref=excluded.external_ref, is_vertical=excluded.is_vertical,
       thumb_file=COALESCE(excluded.thumb_file, thumb_file), updated_at=excluded.updated_at`,
  );
  const snaps = db.prepare('SELECT milestone FROM mkt_post_metrics WHERE post_id = ?');
  const insSnap = db.prepare(
    `INSERT OR IGNORE INTO mkt_post_metrics (post_id, captured_at, age_hours, milestone, views, reach, reactions, comments, shares, raw_json) VALUES (?,?,?,?,?,?,?,?,?,?)`,
  );
  const nowIso = now().toISOString();
  const unsupported = new Set<string>(); // metric đã báo lỗi trong lượt này: khỏi hỏi lại cho bài khác cùng loại

  for (const m of media) {
    const mid = String(m.id);
    const pid = `${cid}#${mid}`;
    const type = postTypeOf(m);
    const caption = String(m.caption ?? '');
    const publishedAt = new Date(m.timestamp).toISOString();
    const file = thumbName(pid);
    const dest = path.join(thumbsDir(ctx), file);
    const src = (type === 'photo' || type === 'carousel' ? m.media_url ?? m.thumbnail_url : m.thumbnail_url ?? m.media_url) as string | undefined;
    let thumbFile: string | null = fs.existsSync(dest) ? file : null;
    if (!thumbFile && src) {
      try { if (await downloadThumb(String(src), dest, f, allowedIgHost)) { thumbFile = file; sum.thumbs++; } } catch { /* ảnh lỗi thì bỏ qua */ }
    }
    await db.transaction(async () => {
            await upPost.run({
                      id: pid, cid, cn: chName, type, text: caption, title: caption.split('\n').find((l) => l.trim())?.trim().slice(0, 120) || null,
                      link: m.permalink ?? null, at: publishedAt, mid, thumb: thumbFile ? THUMB_URL(thumbFile) : null,
                    });
            await upMedia.run(pid, mid, type === 'reel' ? 1 : 0, thumbFile, src ?? null, nowIso);
          })();
    sum.media++;

    const age = Math.max(0, (now().getTime() - Date.parse(publishedAt)) / 3_600_000);
    const have = (await snaps.all(pid)) as { milestone: string | null }[];
    const cur = Object.entries(MILESTONE_HOURS).filter(([, h]) => h <= age).map(([k]) => k).pop() ?? null;
    const due = cur === null ? have.length === 0 : !have.some((s) => s.milestone === cur);
    if (!due) continue;
    const ins = await mediaInsights(exec, mid, type === 'reel', unsupported);
    await insSnap.run(pid, nowIso, age, cur, ins.views ?? null, ins.reach ?? null, num(m.like_count), num(m.comments_count), ins.shares ?? null,
            JSON.stringify({ saved: ins.saved ?? null, totalInteractions: ins.total_interactions ?? null, avgWatchMs: ins.ig_reels_avg_watch_time ?? null }));
    sum.metrics++;
  }
}

/** Mỗi nhóm metric gọi riêng; nhóm lỗi thì thử từng metric, metric nào lỗi thì bỏ (null, không phải 0). */
async function mediaInsights(exec: Exec, mediaId: string, reel: boolean, unsupported: Set<string>): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const groups = [['views', 'reach', 'saved', 'shares', 'total_interactions'], ...(reel ? [['ig_reels_avg_watch_time']] : [])];
  const read = (d: any) => { for (const r of list(d)) { const v = num(arr(r.values)[0]?.value ?? r.total_value?.value); if (r?.name && v !== null) out[r.name] = v; } };
  for (const g of groups) {
    const metrics = g.filter((x) => !unsupported.has(x));
    if (!metrics.length) continue;
    try { read(await exec('INSTAGRAM_GET_IG_MEDIA_INSIGHTS', { ig_media_id: mediaId, metric: metrics })); continue; } catch { /* thử từng metric */ }
    for (const mt of metrics) {
      try { read(await exec('INSTAGRAM_GET_IG_MEDIA_INSIGHTS', { ig_media_id: mediaId, metric: [mt] })); } catch { unsupported.add(mt); }
    }
  }
  return out;
}

/** Số theo ngày của tài khoản (28 ngày). Mỗi metric gọi riêng, lỗi thì bỏ qua. Ngày = ngày bắt đầu của kỳ 24 giờ kết thúc ở end_time. */
async function syncDaily(ctx: ServerContext, exec: Exec, cid: string, now: () => Date, sum: IgSummary): Promise<void> {
  const until = now(); const since = new Date(until.getTime() - 28 * DAY);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  // views chỉ có dạng tổng (total_value), không có theo ngày; follower_count bị API bỏ khi tài khoản ít hoạt động.
  const col: Record<string, string> = { reach: 'reach', follower_count: 'follows_gained' };
  const days = new Set<string>();
  for (const metric of Object.keys(col)) {
    let d: any;
    try { d = await exec('INSTAGRAM_GET_USER_INSIGHTS', { ig_user_id: 'me', metric: [metric], period: 'day', since: iso(since), until: iso(until) }); } catch { continue; }
    const rows = list(d).find((r: any) => r?.name === metric);
    const vals = arr(rows?.values).map((v: any) => ({ t: Date.parse(v?.end_time ?? ''), v: num(v?.value) })).filter((v) => Number.isFinite(v.t) && v.v !== null);
    const up = ctx.db.prepare(`INSERT INTO mkt_channel_daily (channel_id, day) VALUES (?,?) ON CONFLICT(channel_id, day) DO NOTHING`);
    const set = ctx.db.prepare(`UPDATE mkt_channel_daily SET ${col[metric]} = ? WHERE channel_id = ? AND day = ?`);
    await ctx.db.transaction(async () => {
            for (const x of vals) {
              const day = iso(new Date(x.t - DAY));
              await up.run(cid, day); await set.run(x.v, cid, day); days.add(day);
            }
          })();
  }
  sum.dailyDays += days.size;
}

export async function instagramStatus(ctx: ServerContext): Promise<IgStatus> {
  const rows = (await ctx.db.prepare(
      `SELECT a.ig_user_id, a.username,
       (SELECT COUNT(*) FROM mkt_posts p WHERE p.channel_id = 'instagram:' || a.ig_user_id) AS media,
       (SELECT followers FROM mkt_channel_daily d WHERE d.channel_id = 'instagram:' || a.ig_user_id AND followers IS NOT NULL ORDER BY day DESC LIMIT 1) AS followers
     FROM mkt_ig_accounts a ORDER BY a.username`,
    ).all()) as { ig_user_id: string; username: string | null; media: number; followers: number | null }[];
  return {
    running, lastRunAt: getSet(ctx, K.run), lastOkAt: getSet(ctx, K.ok), lastError: getSet(ctx, K.err),
    accounts: rows.map((r) => ({ igUserId: r.ig_user_id, username: r.username, media: r.media, followers: r.followers })),
  };
}
