// Đồng bộ kênh + video + số đo YouTube qua Composio (chỉ đọc).
import type { ServerContext } from '../../context.js';
import type { ComposioClient } from '../../composio/client.js';
import { getComposioService } from '../../composio/service.js';
import { MILESTONE_HOURS } from '../../learn/format.js';
import { settingsOf } from '../../pg/settings.js';

const DAY = 86_400_000;
const WINDOW_DAYS = 180;
const MAX_VIDEOS = 200;
const K = { run: 'mkt.youtube.last_run_at', ok: 'mkt.youtube.last_ok_at', err: 'mkt.youtube.last_error', an: 'mkt.youtube.analytics' };

export type AnalyticsState = 'ok' | 'no-scope' | 'error' | null;
export interface YtOpts {
  client?: ComposioClient | null;
  accountUserId?: (c: ComposioClient, id: string) => Promise<string | undefined>;
  now?: () => Date;
}
export interface YtStatus {
  running: boolean; lastRunAt: string | null; lastOkAt: string | null; lastError: string | null;
  channels: { channelId: string; title: string | null; videos: number; subscribers: number | null }[];
  analytics: AnalyticsState;
}
export interface YtSummary { channels: number; videos: number; metrics: number; analytics: AnalyticsState }

let running = false;
export const isRunning = () => running;

const getSet = (ctx: ServerContext, k: string) => settingsOf(ctx.db).get(k) ?? null;
const putSet = (ctx: ServerContext, k: string, v: string | null) => {
  if (v === null) void settingsOf(ctx.db).set(k, null);
  else void settingsOf(ctx.db).set(k, v);
};

/** ISO 8601 (PT1H2M3S, P1DT2H) -> giây. */
export function parseDuration(d: unknown): number | null {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(d ?? ''));
  if (!m || String(d) === 'P' || String(d).endsWith('T')) return null;
  return (+(m[1] ?? 0)) * 86400 + (+(m[2] ?? 0)) * 3600 + (+(m[3] ?? 0)) * 60 + +(m[4] ?? 0);
}
/** Short: <= 60 giây, hoặc <= 180 giây mà có #shorts. */
export function isShort(lengthS: number | null, title = '', desc = ''): boolean {
  if (lengthS === null) return false;
  if (lengthS <= 60) return true;
  return lengthS <= 180 && /#shorts?\b/i.test(`${title} ${desc}`);
}

function items(d: any): any[] {
  for (const x of [d, d?.data, d?.response_data, d?.data?.response_data]) {
    if (Array.isArray(x)) return x;
    if (Array.isArray(x?.items)) return x.items;
  }
  return [];
}
function next(d: any): string | undefined {
  return d?.nextPageToken ?? d?.data?.nextPageToken ?? d?.response_data?.nextPageToken ?? d?.data?.response_data?.nextPageToken ?? undefined;
}
const num = (x: unknown): number | null => { const n = Number(x); return x === undefined || x === null || x === '' || !Number.isFinite(n) ? null : n; };
const thumbOf = (t: any): string | null => t?.maxres?.url ?? t?.standard?.url ?? t?.high?.url ?? t?.medium?.url ?? t?.default?.url ?? null;

export async function runYoutubeSync(ctx: ServerContext, opts: YtOpts = {}): Promise<YtSummary | null> {
  if (running) return null;
  const svc = getComposioService(ctx);
  const client = opts.client === undefined ? svc.client() : opts.client;
  if (!client) return null;
  const now = opts.now ?? (() => new Date());
  const userOf = opts.accountUserId ?? ((c, id) => svc.accountUserId(c, id));
  running = true;
  putSet(ctx, K.run, now().toISOString());
  try {
    const sum = await syncAll(ctx, client, userOf, now);
    putSet(ctx, K.ok, now().toISOString());
    putSet(ctx, K.err, null);
    return sum;
  } catch (e) {
    putSet(ctx, K.err, (e as Error).message.slice(0, 300));
    throw e;
  } finally { running = false; }
}

async function syncAll(ctx: ServerContext, client: ComposioClient, userOf: (c: ComposioClient, id: string) => Promise<string | undefined>, now: () => Date): Promise<YtSummary> {
  const db = ctx.db;
  const sum: YtSummary = { channels: 0, videos: 0, metrics: 0, analytics: null };
  const accounts = (await client.listConnectedAccounts(['youtube'])).filter((a) => a.status === 'ACTIVE');
  const seen = new Set<string>();
  let anState: AnalyticsState = null;
  const nowIso = now().toISOString();
  const today = nowIso.slice(0, 10);

  for (const acc of accounts) {
    const userId = await userOf(client, acc.id);
    const exec = (slug: string, args: Record<string, unknown>) => client.execute(slug, args, { connectedAccountId: acc.id, userId });
    const chData = await exec('YOUTUBE_LIST_CHANNELS', { part: 'snippet,statistics,contentDetails', mine: true });
    for (const ch of items(chData)) {
      const channelId = String(ch.id ?? '');
      if (!channelId || seen.has(channelId)) continue;
      seen.add(channelId);
      sum.channels++;
      const cid = `youtube:${channelId}`;
      const title = String(ch.snippet?.title ?? channelId);
      await db.prepare(
                `INSERT INTO mkt_channels (id, platform, name, avatar_url, external_id, url, status, last_synced_at)
         VALUES (?, 'youtube', ?, ?, ?, ?, 'active', ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, avatar_url=excluded.avatar_url, url=excluded.url, status='active', status_note=NULL, last_synced_at=excluded.last_synced_at`,
              ).run(cid, title, thumbOf(ch.snippet?.thumbnails), channelId, `https://www.youtube.com/channel/${channelId}`, nowIso);
      const uploads = ch.contentDetails?.relatedPlaylists?.uploads ?? null;
      await db.prepare(
                `INSERT INTO mkt_yt_accounts (channel_id, connected_account_id, title, uploads_playlist, checked_at) VALUES (?,?,?,?,?)
         ON CONFLICT(channel_id) DO UPDATE SET connected_account_id=excluded.connected_account_id, title=excluded.title, uploads_playlist=excluded.uploads_playlist, checked_at=excluded.checked_at`,
              ).run(channelId, acc.id, title, uploads, nowIso);
      const subs = num(ch.statistics?.subscriberCount);
      await db.prepare(
                `INSERT INTO mkt_channel_daily (channel_id, day, followers, views) VALUES (?,?,?,?)
         ON CONFLICT(channel_id, day) DO UPDATE SET followers=excluded.followers, views=COALESCE(excluded.views, mkt_channel_daily.views)`,
              ).run(cid, today, subs, null);

      if (uploads) {
        const n = await syncVideos(ctx, exec, cid, title, String(uploads), now);
        sum.videos += n.videos; sum.metrics += n.metrics;
      }
      const st = await syncAnalytics(ctx, exec, channelId, now);
      if (st === 'ok' || anState === null || (anState !== 'ok' && st === 'no-scope')) anState = st;
    }
  }
  sum.analytics = anState;
  putSet(ctx, K.an, anState);
  return sum;
}

async function syncVideos(
  ctx: ServerContext, exec: (s: string, a: Record<string, unknown>) => Promise<unknown>,
  cid: string, chName: string, uploads: string, now: () => Date,
): Promise<{ videos: number; metrics: number }> {
  const db = ctx.db;
  const cutoff = now().getTime() - WINDOW_DAYS * DAY;
  const ids: string[] = [];
  let token: string | undefined;
  outer: for (let page = 0; page < 8; page++) {
    const d = await exec('YOUTUBE_LIST_PLAYLIST_ITEMS', { playlistId: uploads, part: 'snippet,contentDetails', maxResults: 50, ...(token ? { pageToken: token } : {}) });
    for (const it of items(d)) {
      const vid = it.contentDetails?.videoId ?? it.snippet?.resourceId?.videoId;
      const at = Date.parse(it.contentDetails?.videoPublishedAt ?? it.snippet?.publishedAt ?? '');
      if (Number.isFinite(at) && at < cutoff) break outer; // uploads sắp mới -> cũ
      if (vid) ids.push(String(vid));
      if (ids.length >= MAX_VIDEOS) break outer;
    }
    token = next(d);
    if (!token) break;
  }
  const upPost = db.prepare(
    `INSERT INTO mkt_posts (id, channel_id, channel_name, platform, source, status, post_type, text, title, permalink, published_at, external_post_id, sort_at, thumbnail_url, media_count)
     VALUES (@id,@cid,@cn,'youtube','page','published',@type,@text,@title,@link,@at,@vid,@at,@thumb,1)
     ON CONFLICT(id) DO UPDATE SET channel_name=excluded.channel_name, post_type=excluded.post_type, text=excluded.text, title=excluded.title,
       permalink=excluded.permalink, published_at=excluded.published_at, sort_at=excluded.sort_at, thumbnail_url=excluded.thumbnail_url`,
  );
  const upMedia = db.prepare(
    `INSERT INTO mkt_post_media (post_id, external_ref, is_vertical, length_s, updated_at) VALUES (?,?,?,?,?)
     ON CONFLICT(post_id) DO UPDATE SET external_ref=excluded.external_ref, is_vertical=excluded.is_vertical, length_s=excluded.length_s, updated_at=excluded.updated_at`,
  );
  const snaps = db.prepare('SELECT milestone FROM mkt_post_metrics WHERE post_id = ?');
  const insSnap = db.prepare(
    `INSERT OR IGNORE INTO mkt_post_metrics (post_id, captured_at, age_hours, milestone, views, reach, reactions, comments, shares, raw_json) VALUES (?,?,?,?,?,NULL,?,?,NULL,?)`,
  );
  const nowIso = now().toISOString();
  let videos = 0, metrics = 0;
  for (let i = 0; i < ids.length; i += 50) {
    const d = await exec('YOUTUBE_GET_VIDEO_DETAILS_BATCH', { id: ids.slice(i, i + 50), parts: ['snippet', 'statistics', 'contentDetails'] });
    for (const v of items(d)) {
      const vid = String(v.id ?? '');
      const at = v.snippet?.publishedAt as string | undefined;
      if (!vid || !at) continue;
      const len = parseDuration(v.contentDetails?.duration);
      const short = isShort(len, v.snippet?.title, v.snippet?.description);
      const pid = `${cid}#${vid}`;
      const publishedAt = new Date(at).toISOString();
      await ctx.db.transaction(async () => {
                await upPost.run({
                            id: pid, cid, cn: chName, type: short ? 'short' : 'video', text: String(v.snippet?.description ?? ''), title: String(v.snippet?.title ?? '') || null,
                            link: short ? `https://www.youtube.com/shorts/${vid}` : `https://www.youtube.com/watch?v=${vid}`, at: publishedAt, vid, thumb: thumbOf(v.snippet?.thumbnails) ?? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                          });
                await upMedia.run(pid, vid, short ? 1 : 0, len, nowIso);
                videos++;
                const age = Math.max(0, (now().getTime() - Date.parse(publishedAt)) / 3_600_000);
                const have = ((await snaps.all(pid)) as { milestone: string | null }[]);
                const cur = Object.entries(MILESTONE_HOURS).filter(([, h]) => h <= age).map(([m]) => m).pop() ?? null;
                const due = cur === null ? have.length === 0 : !have.some((s) => s.milestone === cur);
                // Sau mốc cuối (28d) vẫn chỉ chụp một lần ở mốc 28d.
                if (!due) return;
                const st = v.statistics ?? {};
                await insSnap.run(pid, nowIso, age, cur, num(st.viewCount), num(st.likeCount), num(st.commentCount), JSON.stringify({ favoriteCount: st.favoriteCount ?? null }));
                metrics++;
              })();
    }
  }
  return { videos, metrics };
}

async function syncAnalytics(ctx: ServerContext, exec: (s: string, a: Record<string, unknown>) => Promise<unknown>, channelId: string, now: () => Date): Promise<AnalyticsState> {
  const end = now().toISOString().slice(0, 10);
  const start = new Date(now().getTime() - 90 * DAY).toISOString().slice(0, 10);
  try {
    const d: any = await exec('YOUTUBE_QUERY_ANALYTICS', {
      ids: 'channel==MINE', startDate: start, endDate: end, metrics: 'views,estimatedMinutesWatched,subscribersGained', dimensions: 'day', sort: 'day',
    });
    const rows: any[] = d?.rows ?? d?.data?.rows ?? d?.response_data?.rows ?? d?.data?.response_data?.rows ?? [];
    const up = ctx.db.prepare(
      `INSERT INTO mkt_yt_channel_daily (channel_id, day, views, minutes_watched, subscribers_gained) VALUES (?,?,?,?,?)
       ON CONFLICT(channel_id, day) DO UPDATE SET views=excluded.views, minutes_watched=excluded.minutes_watched, subscribers_gained=excluded.subscribers_gained`,
    );
    const cd = ctx.db.prepare(
      `INSERT INTO mkt_channel_daily (channel_id, day, views, follows_gained) VALUES (?,?,?,?)
       ON CONFLICT(channel_id, day) DO UPDATE SET views=excluded.views, follows_gained=excluded.follows_gained`,
    );
    await ctx.db.transaction(async () => {
            for (const r of rows) {
              if (!Array.isArray(r)) continue;
              await up.run(channelId, String(r[0]), num(r[1]), num(r[2]), num(r[3]));
              await cd.run(`youtube:${channelId}`, String(r[0]), num(r[1]), num(r[3]));
            }
          })();
    return 'ok';
  } catch (e) {
    return /scope|permission|forbidden|403|insufficient|not authorized/i.test((e as Error).message) ? 'no-scope' : 'error';
  }
}

export async function youtubeStatus(ctx: ServerContext): Promise<YtStatus> {
  const rows = (await ctx.db.prepare(
      `SELECT a.channel_id, a.title,
       (SELECT COUNT(*) FROM mkt_posts p WHERE p.channel_id = 'youtube:' || a.channel_id) AS videos,
       (SELECT followers FROM mkt_channel_daily d WHERE d.channel_id = 'youtube:' || a.channel_id AND followers IS NOT NULL ORDER BY day DESC LIMIT 1) AS subs
     FROM mkt_yt_accounts a ORDER BY a.title`,
    ).all()) as { channel_id: string; title: string | null; videos: number; subs: number | null }[];
  return {
    running, lastRunAt: getSet(ctx, K.run), lastOkAt: getSet(ctx, K.ok), lastError: getSet(ctx, K.err),
    channels: rows.map((r) => ({ channelId: r.channel_id, title: r.title, videos: r.videos, subscribers: r.subs })),
    analytics: (getSet(ctx, K.an) as AnalyticsState) ?? null,
  };
}
