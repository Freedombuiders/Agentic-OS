// Số đo phụ (click, xem 3 giây, thời gian xem TB, lượt phát, follow từ video) lấy trực tiếp từ Graph bằng Page token.
// Token lấy qua Composio, chỉ giữ trong bộ nhớ của lượt chạy: không ghi DB, không ghi log.
import type { ServerContext } from '../../context.js';
import { ComposioError, type ComposioClient } from '../../composio/client.js';
import { getComposioService } from '../../composio/service.js';

export const GRAPH = 'https://graph.facebook.com/v25.0';
const DAY = 86_400_000;
const WINDOW_DAYS = 28;
const TIMEOUT_MS = 15_000;

export interface ExtraSyncOpts {
  now?: () => Date;
  client?: ComposioClient | null;
  accountUserId?: (c: ComposioClient, accountId: string) => Promise<string | undefined>;
  fetch?: typeof fetch;
  force?: boolean;
}
export interface ExtraSyncSummary { pages: number; posts: number; stored: number; errors: number; unreachable: string[]; stoppedReason: string | null }

let running = false;
export const extraSyncRunning = (): boolean => running;

class GraphError extends Error {
  constructor(msg: string, readonly status: number, readonly code: number | null) { super(msg); }
  get fatal(): boolean { return this.status === 401 || this.code === 190 || this.code === 4 || this.code === 17 || this.code === 32; }
}

const scrub = (s: string, token: string): string => s.split(token).join('***').replace(/access_token=[^&\s"]+/gi, 'access_token=***').slice(0, 200);

async function graph(f: typeof fetch, token: string, path: string, params: Record<string, string>): Promise<any> {
  const url = `${GRAPH}${path}?${new URLSearchParams(params)}`;
  let res: Response;
  try { res = await f(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(TIMEOUT_MS) }); }
  catch (e) { throw new GraphError(scrub(`Không gọi được Graph: ${(e as Error).message}`, token), 0, null); }
  const body: any = await res.json().catch(() => null);
  if (!res.ok) {
    const er = body?.error;
    throw new GraphError(scrub(String(er?.message ?? `HTTP ${res.status}`), token), res.status, typeof er?.code === 'number' ? er.code : null);
  }
  return body;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** name → giá trị số (lấy giá trị cuối); giá trị dạng object (vd post_clicks_by_type) thì cộng các số con. */
export function parseMetrics(d: any): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of Array.isArray(d?.data) ? d.data : []) {
    if (!m?.name || !Array.isArray(m.values) || !m.values.length) continue;
    const v = m.values[m.values.length - 1]?.value;
    if (num(v) !== null) out[m.name] = v;
    else if (v && typeof v === 'object') { const xs = Object.values(v).map(num).filter((x): x is number => x !== null); if (xs.length) out[m.name] = xs.reduce((a, b) => a + b, 0); }
  }
  return out;
}

/** Hỏi từng nhóm metric riêng; nhóm nào lỗi metric thì bỏ qua (null), lỗi nặng (token hỏng, giới hạn tần suất) thì ném lên. */
async function askGroups(f: typeof fetch, token: string, path: string, groups: string[][]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const g of groups) {
    try { Object.assign(out, parseMetrics(await graph(f, token, path, { metric: g.join(',') }))); }
    catch (e) { if (e instanceof GraphError && e.fatal) throw e; }
  }
  return out;
}

export function videoIdOf(r: { permalink: string | null; external_ref: string | null; external_post_id: string | null }, isVideo: boolean): string | null {
  const m = /\/(?:reel|reels|videos)\/(\d+)/.exec(r.permalink ?? '');
  if (m) return m[1]!;
  if (!isVideo) return null;
  const ref = r.external_ref ?? r.external_post_id;
  if (!ref) return null;
  const tail = ref.includes('_') ? ref.slice(ref.lastIndexOf('_') + 1) : ref;
  return /^\d+$/.test(tail) ? tail : null;
}

export interface ExtraValues { clicks: number | null; views3s: number | null; avgWatchS: number | null; plays: number | null; follows: number | null; raw: Record<string, number> }

export async function collectPost(f: typeof fetch, token: string, a: { postId: string; videoId: string | null }): Promise<ExtraValues> {
  const raw: Record<string, number> = {};
  Object.assign(raw, await askGroups(f, token, `/${a.postId}/insights`, [['post_clicks'], ['post_clicks_by_type']]));
  if (a.videoId) {
    let v: Record<string, number> = {};
    try { v = parseMetrics(await graph(f, token, `/${a.videoId}/video_insights`, {})); }
    catch (e) {
      if (e instanceof GraphError && e.fatal) throw e;
      v = await askGroups(f, token, `/${a.videoId}/video_insights`, [['post_video_avg_time_watched'], ['total_video_avg_time_watched'], ['post_video_views'], ['total_video_views'], ['fb_reels_total_plays'], ['blue_reels_play_count'], ['post_video_followers']]);
    }
    Object.assign(raw, v);
  }
  const ms = raw.post_video_avg_time_watched ?? raw.total_video_avg_time_watched ?? null;
  return {
    clicks: raw.post_clicks ?? raw.post_clicks_by_type ?? null,
    views3s: raw.post_video_views ?? raw.total_video_views ?? null,
    avgWatchS: ms === null ? null : ms / 1000,
    plays: raw.fb_reels_total_plays ?? raw.blue_reels_play_count ?? null,
    follows: raw.post_video_followers ?? null,
    raw,
  };
}

interface Cand { post_id: string; channel_id: string; external_ref: string | null; external_post_id: string | null; permalink: string | null; post_type: string | null; is_vertical: number | null; last_extra: string | null; published_at: string }

export async function runExtraSync(ctx: ServerContext, opts: ExtraSyncOpts = {}): Promise<ExtraSyncSummary | null> {
  if (running) return null;
  running = true;
  const now = (opts.now ?? (() => new Date()))();
  const sum: ExtraSyncSummary = { pages: 0, posts: 0, stored: 0, errors: 0, unreachable: [], stoppedReason: null };
  try {
    const svc = getComposioService(ctx);
    const client = opts.client === undefined ? svc.client() : opts.client;
    if (!client) { sum.stoppedReason = 'Chưa nối Composio.'; return sum; }
    const userOf = opts.accountUserId ?? ((c, id) => svc.accountUserId(c, id));
    const f = opts.fetch ?? fetch;
    const since = new Date(now.getTime() - WINDOW_DAYS * DAY).toISOString();
    const cands = (await ctx.db.prepare(
          `SELECT p.id AS post_id, p.channel_id, p.external_post_id, p.permalink, p.post_type, p.published_at, m.external_ref, m.is_vertical,
              (SELECT MAX(captured_at) FROM mkt_post_metrics_extra x WHERE x.post_id = p.id) AS last_extra
       FROM mkt_posts p LEFT JOIN mkt_post_media m ON m.post_id = p.id
       WHERE p.published_at >= ? AND p.status NOT IN ('scheduled','draft') AND EXISTS (SELECT 1 FROM mkt_post_metrics q WHERE q.post_id = p.id)`,
        ).all(since)) as Cand[];
    const byChannel = new Map<string, Cand[]>();
    for (const c of cands) byChannel.set(c.channel_id, [...(byChannel.get(c.channel_id) ?? []), c]);

    const ins = ctx.db.prepare('INSERT OR REPLACE INTO mkt_post_metrics_extra (post_id, captured_at, clicks, views_3s, avg_watch_s, plays, follows, raw_json) VALUES (?,?,?,?,?,?,?,?)');
    for (const [channelId, list] of byChannel) {
      const ch = (await ctx.db.prepare('SELECT name, external_id FROM mkt_channels WHERE id = ?').get(channelId)) as { name: string; external_id: string } | undefined;
      const acct = ch ? ((await ctx.db.prepare('SELECT connected_account_id FROM mkt_fb_page_accounts WHERE page_id = ?').get(ch.external_id)) as { connected_account_id: string | null } | undefined)?.connected_account_id : null;
      if (!ch || !acct) { sum.unreachable.push(ch?.name ?? channelId); continue; }
      let token: string | null = null;
      try {
        const d: any = await client.execute('FACEBOOK_LIST_MANAGED_PAGES', { fields: 'id,name,access_token' }, { connectedAccountId: acct, userId: await userOf(client, acct) });
        const page = (Array.isArray(d?.data) ? d.data : Array.isArray(d) ? d : []).find((p: any) => String(p?.id) === ch.external_id);
        token = typeof page?.access_token === 'string' && page.access_token ? page.access_token : null;
      } catch (e) {
        if (e instanceof ComposioError && (e.kind === 'auth' || e.kind === 'rate')) { sum.stoppedReason = 'Kết nối Facebook qua Composio bị từ chối hoặc đang giới hạn tần suất.'; break; }
        sum.errors++;
      }
      if (!token) { sum.unreachable.push(ch.name); continue; }
      sum.pages++;
      const tk = token;
      const due = list.filter((c) => {
        if (opts.force || !c.last_extra) return true;
        const ageDays = (now.getTime() - Date.parse(c.published_at)) / DAY;
        return now.getTime() - Date.parse(c.last_extra) > (ageDays < 3 ? 3 : 24) * 3_600_000;
      });
      sum.posts += due.length;
      let i = 0; let stop = false;
      const worker = async () => {
        while (!stop && i < due.length) {
          const c = due[i++]!;
          const isVideo = c.post_type === 'reel' || c.post_type === 'video' || c.is_vertical === 1 || /\/(reel|reels|videos)\//.test(c.permalink ?? '');
          const postId = c.external_ref ?? c.external_post_id;
          if (!postId) continue;
          try {
            const v = await collectPost(f, tk, { postId, videoId: videoIdOf(c, isVideo) });
            await ins.run(c.post_id, now.toISOString(), v.clicks, v.views3s, v.avgWatchS, v.plays, v.follows, JSON.stringify(v.raw));
            sum.stored++;
          } catch (e) {
            if (e instanceof GraphError && e.fatal) { stop = true; sum.stoppedReason = 'Page token bị từ chối hoặc Facebook giới hạn tần suất.'; }
            else sum.errors++;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, due.length) }, worker));
      if (stop) break;
    }
  } catch (e) {
    sum.stoppedReason = `Đồng bộ số đo phụ lỗi: ${(e as Error).message.slice(0, 120)}`;
  } finally {
    running = false;
  }
  return sum;
}
