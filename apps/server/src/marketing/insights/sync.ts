// Đồng bộ ảnh bìa + số đo bài Facebook qua Composio (chỉ đọc). Không lưu access_token hay payload thô.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { MktInsightsStatus, MktInsightsRunSummary } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { ComposioError, type ComposioClient } from '../../composio/client.js';
import { getComposioService } from '../../composio/service.js';
import { MILESTONE_HOURS } from '../../learn/format.js';
import { settingsOf } from '../../pg/settings.js';
import { seqMap } from "../../lib/seq.js";

const DAY = 86_400_000;
const MAP_TTL_MS = 6 * 3_600_000;
const MAX_POSTS = 300;
const THUMB_MAX = 2 * 1024 * 1024;
const POST_FIELDS = 'id,created_time,full_picture,permalink_url,status_type,reactions.summary(true),comments.summary(true),shares';
const REEL_FIELDS = 'id,description,picture,thumbnails{uri,is_preferred,width,height},length,permalink_url,created_time';
const K_LAST_RUN = 'mkt.insights.last_run_at';
const K_LAST_OK = 'mkt.insights.last_ok_at';
const K_LAST_ERR = 'mkt.insights.last_error';

export interface SyncOpts {
  force?: boolean;
  now?: () => Date;
  client?: ComposioClient | null;
  accountUserId?: (c: ComposioClient, accountId: string) => Promise<string | undefined>;
  fetch?: typeof fetch;
}

let running = false;
export const isRunning = () => running;
export const thumbsDir = (ctx: ServerContext) => path.join(ctx.dataDir, 'media', 'thumbs');
export const thumbName = (postId: string) => `${createHash('sha1').update(postId).digest('hex')}.jpg`;

const getSet = (ctx: ServerContext, k: string): string | null =>
  settingsOf(ctx.db).get(k) ?? null;
const putSet = (ctx: ServerContext, k: string, v: string | null) => {
  if (v === null) void settingsOf(ctx.db).set(k, null);
  else void settingsOf(ctx.db).set(k, v);
};

export async function insightsStatus(ctx: ServerContext): Promise<MktInsightsStatus> {
  const chans = (await ctx.db.prepare("SELECT id, name, external_id FROM mkt_channels WHERE platform = 'facebook' AND enabled = 1 ORDER BY name").all()) as { id: string; name: string; external_id: string }[];
  const mapped = new Set(((await ctx.db.prepare('SELECT page_id FROM mkt_fb_page_accounts WHERE connected_account_id IS NOT NULL').all()) as { page_id: string }[]).map((r) => r.page_id));
  return {
    running,
    lastRunAt: getSet(ctx, K_LAST_RUN),
    lastOkAt: getSet(ctx, K_LAST_OK),
    lastError: getSet(ctx, K_LAST_ERR),
    pages: chans.map((c) => ({ channelId: c.id, name: c.name, connected: mapped.has(c.external_id) })),
    measured: ((await ctx.db.prepare('SELECT COUNT(DISTINCT post_id) n FROM mkt_post_metrics').get()) as { n: number }).n,
    thumbs: ((await ctx.db.prepare('SELECT COUNT(*) n FROM mkt_post_media WHERE thumb_file IS NOT NULL').get()) as { n: number }).n,
  };
}

// ── tiện ích ──────────────────────────────────────────────────────────

class StopRun extends Error {}

function looksFatal(e: unknown): boolean {
  if (!(e instanceof ComposioError)) return false;
  if (e.kind === 'auth' || e.kind === 'rate') return true;
  return e.kind === 'tool' && /expired|invalid.*token|oauthexception|session has been invalidated|\(#?190\)|code.?190/i.test(e.message);
}
function fatalMessage(e: ComposioError): string {
  if (e.kind === 'rate') return 'Composio/Facebook đang giới hạn tần suất gọi, thử lại sau ít phút.';
  return 'Kết nối Facebook qua Composio đã hết hạn hoặc bị từ chối, hãy nối lại tài khoản.';
}
function looksLikeMetricError(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e).toLowerCase();
  if (/does not exist|unsupported get|cannot be loaded|not found|permission/.test(m)) return false;
  return /metric|invalid parameter|#100|deprecated|not supported|unsupported|invalid/.test(m);
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>): Promise<void> {
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]!);
  });
  const res = await Promise.allSettled(workers);
  const bad = res.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
  if (bad) throw bad.reason;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const dataList = (d: any): any[] => arr(d?.data ?? d);

/** Giá trị lifetime (hoặc phần tử đầu) của từng metric trong phản hồi insights. */
function parseInsightValues(d: any): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of dataList(d)) {
    if (!m?.name) continue;
    const vals = arr(m.values);
    const v = num(vals[vals.length - 1]?.value);
    if (v !== null && (m.period === 'lifetime' || !(m.name in out))) out[m.name] = v;
  }
  return out;
}

// ── thực thể (bài trên Facebook) ──────────────────────────────────────

interface Entity {
  insightId: string;
  keys: Set<string>;
  thumbUrl: string | null;
  isReel: boolean;
  vertical: boolean | null;
  lengthS: number | null;
  createdTime: string | null;
  reactions: number | null; comments: number | null; shares: number | null;
}

const reelId = (url: unknown): string | null => /\/(?:reel|reels|videos)\/(\d+)/.exec(String(url ?? ''))?.[1] ?? null;
const suffix = (id: string): string => (id.includes('_') ? id.slice(id.lastIndexOf('_') + 1) : id);

export function entityKeys(pageId: string, id: string, permalink?: unknown): Set<string> {
  const k = new Set<string>([id, suffix(id)]);
  if (!id.includes('_')) k.add(`${pageId}_${id}`);
  const r = reelId(permalink); if (r) { k.add(r); k.add(`${pageId}_${r}`); }
  return k;
}

function pickThumb(item: any): { url: string | null; vertical: boolean | null } {
  const th = arr(item?.thumbnails?.data);
  const best = th.find((t) => t?.is_preferred) ?? th[0];
  if (best?.uri) return { url: String(best.uri), vertical: num(best.width) && num(best.height) ? best.height > best.width : null };
  return { url: item?.full_picture ? String(item.full_picture) : item?.picture ? String(item.picture) : null, vertical: null };
}

// ── thumbnail ─────────────────────────────────────────────────────────

export function allowedThumbHost(u: string): boolean {
  try {
    const x = new URL(u);
    if (x.protocol !== 'https:') return false;
    return /(^|\.)(fbcdn\.net|facebook\.com|fbsbx\.com)$/i.test(x.hostname);
  } catch { return false; }
}

export async function downloadThumb(url: string, dest: string, f: typeof fetch, allowed: (u: string) => boolean = allowedThumbHost): Promise<boolean> {
  if (!allowed(url)) return false;
  const res = await f(url, { signal: AbortSignal.timeout(15_000), redirect: 'error' });
  if (!res.ok) return false;
  if (!/^image\//i.test(res.headers.get('content-type') ?? '')) return false;
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > THUMB_MAX) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > THUMB_MAX) return false;
  fs.writeFileSync(dest, buf);
  return true;
}

// ── chính ─────────────────────────────────────────────────────────────

interface PostRow { id: string; channel_id: string; external_post_id: string | null; permalink: string | null; published_at: string | null; sort_at: string }

export async function runInsightsSync(ctx: ServerContext, opts: SyncOpts = {}): Promise<MktInsightsRunSummary | null> {
  if (running) return null;
  running = true;
  const now = (opts.now ?? (() => new Date()))();
  const svc = getComposioService(ctx);
  const client = opts.client === undefined ? svc.client() : opts.client;
  const f = opts.fetch ?? fetch;
  const sum: MktInsightsRunSummary = { pagesMapped: 0, postsMatched: 0, thumbsDownloaded: 0, postsMeasured: 0, errors: 0, unreachable: [], stoppedReason: null };
  putSet(ctx, K_LAST_RUN, now.toISOString());
  try {
    if (!client) { sum.stoppedReason = 'Chưa nối Composio.'; return sum; }
    const userOf = opts.accountUserId ?? ((c, id) => svc.accountUserId(c, id));
    const sem = { n: 0, q: [] as (() => void)[] };
    const exec = async (slug: string, args: Record<string, unknown>, accountId: string): Promise<any> => {
      while (sem.n >= 3) await new Promise<void>((r) => sem.q.push(r));
      sem.n++;
      try { return await client.execute(slug, args, { connectedAccountId: accountId, userId: await userOf(client, accountId) }); }
      finally { sem.n--; sem.q.shift()?.(); }
    };

    const map = await mapPages(ctx, client, exec, now, !!opts.force, sum);
    const channels = (await ctx.db.prepare("SELECT id, name, external_id FROM mkt_channels WHERE platform = 'facebook' AND enabled = 1").all()) as { id: string; name: string; external_id: string }[];
    fs.mkdirSync(thumbsDir(ctx), { recursive: true });

    for (const ch of channels) {
      const acct = map.get(ch.external_id);
      if (!acct) { sum.unreachable.push(ch.name); continue; }
      try { await syncChannel(ctx, ch, acct, exec, now, f, sum); }
      catch (e) { if (e instanceof StopRun) throw e; if (looksFatal(e)) throw new StopRun(fatalMessage(e as ComposioError)); sum.errors++; ctx.log(`insights: kênh ${ch.id}: ${(e as Error).message.slice(0, 120)}`); }
    }
    putSet(ctx, K_LAST_OK, new Date().toISOString());
    putSet(ctx, K_LAST_ERR, sum.errors ? `${sum.errors} mục bị bỏ qua do lỗi.` : null);
  } catch (e) {
    const msg = e instanceof StopRun ? e.message : looksFatal(e) ? fatalMessage(e as ComposioError) : `Đồng bộ số đo lỗi: ${(e as Error).message.slice(0, 120)}`;
    sum.stoppedReason = msg;
    putSet(ctx, K_LAST_ERR, msg);
  } finally {
    running = false;
  }
  return sum;
}

type Exec = (slug: string, args: Record<string, unknown>, accountId: string) => Promise<any>;

async function mapPages(ctx: ServerContext, client: ComposioClient, exec: Exec, now: Date, force: boolean, sum: MktInsightsRunSummary): Promise<Map<string, string>> {
  const db = ctx.db;
  const rows = (await db.prepare('SELECT page_id, connected_account_id, checked_at FROM mkt_fb_page_accounts').all()) as { page_id: string; connected_account_id: string | null; checked_at: string | null }[];
  const newest = rows.reduce((m, r) => Math.max(m, r.checked_at ? Date.parse(r.checked_at) : 0), 0);
  if (force || !rows.length || now.getTime() - newest > MAP_TTL_MS) {
    let accounts: { id: string; status: string }[] = [];
    try { accounts = (await client.listConnectedAccounts(['facebook'])).map((a) => ({ id: a.id, status: String(a.status ?? '') })); }
    catch (e) { if (looksFatal(e)) throw new StopRun(fatalMessage(e as ComposioError)); throw e; }
    const active = accounts.filter((a) => a.status.toUpperCase() === 'ACTIVE');
    const found = new Map<string, { acct: string; name: string }>();
    for (const a of active) {
      try {
        const d = await exec('FACEBOOK_LIST_MANAGED_PAGES', { fields: 'id,name' }, a.id);
        for (const p of dataList(d)) if (p?.id && !found.has(String(p.id))) found.set(String(p.id), { acct: a.id, name: String(p.name ?? '') });
      } catch (e) {
        if (looksFatal(e)) throw new StopRun(fatalMessage(e as ComposioError));
        sum.errors++;
      }
    }
    const ts = now.toISOString();
    await db.transaction(async () => {
            await db.prepare('DELETE FROM mkt_fb_page_accounts').run();
            const ins = db.prepare('INSERT INTO mkt_fb_page_accounts (page_id, connected_account_id, page_name, checked_at) VALUES (?, ?, ?, ?)');
            for (const [pid, v] of found) await ins.run(pid, v.acct, v.name, ts);
          })();
  }
  const out = new Map<string, string>();
  for (const r of (await db.prepare('SELECT page_id, connected_account_id FROM mkt_fb_page_accounts WHERE connected_account_id IS NOT NULL').all()) as { page_id: string; connected_account_id: string }[]) out.set(r.page_id, r.connected_account_id);
  sum.pagesMapped = out.size;
  return out;
}

async function fetchEntities(pageId: string, acct: string, exec: Exec, now: Date): Promise<Entity[]> {
  const ents: Entity[] = [];
  const since = Math.floor((now.getTime() - 90 * DAY) / 1000);
  let after: string | undefined; let firstId: string | null = null;
  while (ents.length < MAX_POSTS) {
    const args: Record<string, unknown> = { page_id: pageId, limit: 100, fields: POST_FIELDS, since };
    if (after) args.after = after;
    const d = await exec('FACEBOOK_GET_PAGE_POSTS', args, acct);
    const list = dataList(d);
    if (!list.length || (after && String(list[0]?.id) === firstId)) break;
    firstId ??= String(list[0]?.id);
    for (const it of list) {
      if (!it?.id) continue;
      const id = String(it.id);
      ents.push({
        insightId: id, keys: entityKeys(pageId, id, it.permalink_url), thumbUrl: it.full_picture ? String(it.full_picture) : null,
        isReel: !!reelId(it.permalink_url), vertical: null, lengthS: null, createdTime: it.created_time ?? null,
        reactions: num(it.reactions?.summary?.total_count), comments: num(it.comments?.summary?.total_count), shares: it.shares ? num(it.shares.count) : null,
      });
    }
    const next = (d as any)?.paging?.cursors?.after;
    if (!(d as any)?.paging?.next || !next || next === after) break;
    after = String(next);
  }
  try {
    const d = await exec('FACEBOOK_LIST_PAGE_REELS', { page_id: pageId, limit: 50, fields: REEL_FIELDS }, acct);
    for (const it of dataList(d)) {
      if (!it?.id) continue;
      const id = String(it.id);
      const keys = entityKeys(pageId, id, it.permalink_url);
      const th = pickThumb(it);
      const hit = ents.find((e) => [...keys].some((k) => e.keys.has(k)));
      const e = hit ?? { insightId: `${pageId}_${id}`, keys, thumbUrl: null, isReel: true, vertical: true, lengthS: null, createdTime: it.created_time ?? null, reactions: null, comments: null, shares: null } as Entity;
      for (const k of keys) e.keys.add(k);
      e.isReel = true;
      e.vertical = th.vertical ?? true;
      e.lengthS = num(it.length);
      if (th.url) e.thumbUrl = th.url;
      if (!hit) ents.push(e);
    }
  } catch (e) { if (looksFatal(e)) throw e; }
  return ents;
}

async function syncChannel(ctx: ServerContext, ch: { id: string; name: string; external_id: string }, acct: string, exec: Exec, now: Date, f: typeof fetch, sum: MktInsightsRunSummary): Promise<void> {
  const db = ctx.db;
  const pageId = ch.external_id;
  const rows = (await db.prepare('SELECT id, channel_id, external_post_id, permalink, published_at, sort_at FROM mkt_posts WHERE channel_id = ?').all(ch.id)) as PostRow[];
  const index = new Map<string, PostRow[]>();
  const add = (k: string, r: PostRow) => { const l = index.get(k) ?? []; if (!l.includes(r)) l.push(r); index.set(k, l); };
  for (const r of rows) {
    if (r.external_post_id) for (const k of entityKeys(pageId, r.external_post_id, r.permalink)) add(k, r);
    else { const v = reelId(r.permalink); if (v) for (const k of entityKeys(pageId, v, r.permalink)) add(k, r); }
  }

  const ents = await fetchEntities(pageId, acct, exec, now);
  const nowIso = now.toISOString();
  type Job = { row: PostRow; ent: Entity };
  const jobs: Job[] = [];
  for (const e of ents) {
    const matched = new Set<PostRow>();
    for (const k of e.keys) for (const r of index.get(k) ?? []) matched.add(r);
    for (const r of matched) jobs.push({ row: r, ent: e });
  }
  sum.postsMatched += jobs.length;

  // media + thumbnail
  const upMedia = db.prepare(
    `INSERT INTO mkt_post_media (post_id, external_ref, is_vertical, length_s, thumb_file, thumb_source_url, updated_at) VALUES (?, ?, ?, ?, NULL, ?, ?)
     ON CONFLICT(post_id) DO UPDATE SET external_ref = excluded.external_ref, is_vertical = excluded.is_vertical, length_s = COALESCE(excluded.length_s, length_s),
       thumb_source_url = COALESCE(excluded.thumb_source_url, thumb_source_url), updated_at = excluded.updated_at`,
  );
  for (const { row, ent } of jobs) await upMedia.run(row.id, ent.insightId, (ent.isReel || ent.vertical) ? 1 : 0, ent.lengthS, ent.thumbUrl, nowIso);
  await pool(jobs, 3, async ({ row, ent }) => {
    const file = thumbName(row.id);
    const dest = path.join(thumbsDir(ctx), file);
    try {
      if (!fs.existsSync(dest)) {
        if (!ent.thumbUrl || !(await downloadThumb(ent.thumbUrl, dest, f))) return;
        sum.thumbsDownloaded++;
      }
      await db.prepare('UPDATE mkt_post_media SET thumb_file = ? WHERE post_id = ?').run(file, row.id);
      await db.prepare('UPDATE mkt_posts SET thumbnail_url = ? WHERE id = ?').run(`/api/marketing/insights/thumbs/${file}`, row.id);
    } catch { sum.errors++; }
  });

  // số đo theo mốc
  const dueFor = async (row: PostRow, ent: Entity): Promise<{ age: number; milestone: string | null } | null> => {
    const t = Date.parse(row.published_at ?? ent.createdTime ?? row.sort_at);
    if (!Number.isFinite(t)) return null;
    const age = Math.max(0, (now.getTime() - t) / 3_600_000);
    const snaps = (await db.prepare('SELECT milestone FROM mkt_post_metrics WHERE post_id = ?').all(row.id)) as { milestone: string | null }[];
    const cur = Object.entries(MILESTONE_HOURS).filter(([, h]) => h <= age).map(([m]) => m).pop() ?? null;
    if (cur === null) return snaps.length ? null : { age, milestone: null };
    return snaps.some((s) => s.milestone === cur) ? null : { age, milestone: cur };
  };
  const insertSnap = db.prepare(
    `INSERT OR IGNORE INTO mkt_post_metrics (post_id, captured_at, age_hours, milestone, views, reach, reactions, comments, shares, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const due = (await seqMap(jobs, async (j) => ({ ...j, due: await dueFor(j.row, j.ent) }))).filter((j) => j.due);
  const insightCache = new Map<string, Promise<{ views: number | null; reach: number | null; raw: Record<string, number> } | null>>();
  const insightsOf = (ent: Entity) => {
    let p = insightCache.get(ent.insightId);
    if (!p) { p = postInsights(ent.insightId, acct, exec); insightCache.set(ent.insightId, p); }
    return p;
  };
  await pool(due, 3, async ({ row, ent, due: d }) => {
    try {
      const ins = await insightsOf(ent);
      await insertSnap.run(row.id, nowIso, d!.age, d!.milestone, ins?.views ?? null, ins?.reach ?? null, ent.reactions, ent.comments, ent.shares,
                JSON.stringify({ insights: ins?.raw ?? {}, counts: { reactions: ent.reactions, comments: ent.comments, shares: ent.shares } }));
      sum.postsMeasured++;
    } catch (e) { if (looksFatal(e)) throw new StopRun(fatalMessage(e as ComposioError)); sum.errors++; }
  });

  await channelDaily(ctx, ch.id, pageId, acct, exec, now);
}

async function postInsights(postId: string, acct: string, exec: Exec) {
  const groups: string[][] = [['post_media_view', 'post_total_media_view_unique'], ['post_media_view'], ['post_total_media_view_unique']];
  const raw: Record<string, number> = {};
  let any = false;
  for (const g of groups) {
    if (any && g.length === 2) continue;
    if (any && g.every((m) => m in raw)) continue;
    try {
      Object.assign(raw, parseInsightValues(await exec('FACEBOOK_GET_POST_INSIGHTS', { post_id: postId, metrics: g.join(',') }, acct)));
      any = true;
      if (g.length === 2) break;
    } catch (e) { if (!looksLikeMetricError(e)) throw e; }
  }
  if (!any) return null;
  return { views: raw.post_media_view ?? null, reach: raw.post_total_media_view_unique ?? null, raw };
}

const DAILY: [string, 'followers' | 'follows_gained' | 'views' | 'reach' | 'engagements'][] = [
  ['page_follows', 'followers'], ['page_daily_follows_unique', 'follows_gained'], ['page_media_view', 'views'],
  ['page_total_media_view_unique', 'reach'], ['page_post_engagements', 'engagements'],
];

async function channelDaily(ctx: ServerContext, channelId: string, pageId: string, acct: string, exec: Exec, now: Date): Promise<void> {
  const has = (await ctx.db.prepare('SELECT 1 FROM mkt_channel_daily WHERE channel_id = ? LIMIT 1').get(channelId));
  const days = has ? 3 : 30;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  const base = { page_id: pageId, period: 'day', since: iso(now.getTime() - days * DAY), until: iso(now.getTime()) };
  const by: Record<string, Record<string, number>> = {};
  const read = (d: any) => {
    for (const m of dataList(d)) for (const v of arr(m?.values)) {
      const val = num(v?.value); const day = String(v?.end_time ?? '').slice(0, 10);
      if (val !== null && day) (by[m.name] ??= {})[day] = val;
    }
  };
  try { read(await exec('FACEBOOK_GET_PAGE_INSIGHTS', { ...base, metrics: DAILY.map((d) => d[0]).join(',') }, acct)); }
  catch (e) {
    if (!looksLikeMetricError(e)) throw e;
    for (const [m] of DAILY) {
      try { read(await exec('FACEBOOK_GET_PAGE_INSIGHTS', { ...base, metrics: m }, acct)); }
      catch (e2) { if (!looksLikeMetricError(e2)) throw e2; }
    }
  }
  const allDays = new Set<string>(); for (const m of Object.values(by)) for (const d of Object.keys(m)) allDays.add(d);
  const up = ctx.db.prepare(
    `INSERT INTO mkt_channel_daily (channel_id, day, followers, follows_gained, views, reach, engagements) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(channel_id, day) DO UPDATE SET followers = COALESCE(excluded.followers, followers), follows_gained = COALESCE(excluded.follows_gained, follows_gained),
       views = COALESCE(excluded.views, views), reach = COALESCE(excluded.reach, reach), engagements = COALESCE(excluded.engagements, engagements)`,
  );
  await ctx.db.transaction(async () => {
        for (const day of allDays) await up.run(channelId, day, ...DAILY.map(([m]) => by[m]?.[day] ?? null));
      })();
}
