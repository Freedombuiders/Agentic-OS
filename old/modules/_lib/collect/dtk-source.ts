// Douyin channels through a self-hosted Douyin_TikTok_Download_API ("dtk", github.com/Evil0ctal/Douyin_TikTok_Download_API,
// Apache-2.0). Free: the owner runs the service on this machine (Docker) with the cookie of a spare Douyin account and
// gives Dream 100 its address and API key. Douyin's web API never returns view counts, so plays stay null and the
// scan scores Douyin videos on engagement (likes, comments, shares, saves).
//
// Contract used (documents/en/11-api.md of that project):
//   GET {base}/api/v1/douyin/user/posts?url=|sec_user_id=&count=&wait=25   header X-API-Key
//     200 { data: { items: Content[], cursor, has_more } }        202 { data: { task_id } } → GET /api/v1/tasks/{id}
//     a finished task answers { data: { state: 'done', data: <page> } }
import type { ChannelPlatform, ChannelSource, ChannelVideo } from './source.js';
import { cover } from './source.js';
import { num, obj, str } from './parse.js';

export interface DtkSourceOptions {
  /** e.g. http://127.0.0.1:8000; empty = not set up (asked on every call) */
  baseUrl: () => string;
  apiKey: () => string;
  fetchImpl?: typeof fetch;
  /** poll interval for a 202 task, ms (tests) */
  pollMs?: number;
}

const SUPPORTED: readonly ChannelPlatform[] = ['douyin'];

/** One page of the service → videos (video posts only, https links only). */
export function mapDtkPage(data: unknown, limit: number): ChannelVideo[] {
  const items = obj(data).items;
  const out: ChannelVideo[] = [];
  for (const it of Array.isArray(items) ? items : []) {
    const v = obj(it);
    const id = str(v.content_id);
    const url = str(v.web_url);
    if (!id || !url || !/^https:\/\//.test(url)) continue;
    const kind = str(v.kind);
    if (kind && !/video/i.test(kind)) continue;
    const s = obj(v.stats);
    const created = str(v.created_at);
    const posted = created ? Date.parse(created) : NaN;
    const firstCover = obj((Array.isArray(obj(v.media).covers) ? (obj(v.media).covers as unknown[]) : [])[0]);
    const durMs = num(v.duration_ms);
    out.push({
      nativeId: id,
      url,
      title: str(v.title) ?? str(v.description) ?? null,
      postedAt: Number.isFinite(posted) ? posted : null,
      durationS: durMs != null ? Math.round(durMs / 1000) : null,
      // Douyin sends 0 plays from the web API; the service keeps it as missing. Never trust a 0 here.
      views: num(s.play_count) || null,
      likes: num(s.digg_count) ?? null,
      comments: num(s.comment_count) ?? null,
      shares: num(s.share_count) ?? null,
      saves: num(s.collect_count) ?? null,
      ...cover(str(firstCover.url) ?? str((Array.isArray(firstCover.urls) ? firstCover.urls : [])[0])),
    });
  }
  return out.sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0)).slice(0, limit);
}

/** The sec_user_id in a douyin.com/user/<id> link, or null. */
export function douyinSecUid(url: string): string | null {
  const m = /douyin\.com\/user\/([A-Za-z0-9_-]{10,})/.exec(url);
  return m?.[1] ?? null;
}

export function createDtkSource(o: DtkSourceOptions): ChannelSource {
  const f = o.fetchImpl ?? fetch;
  return {
    id: 'dtk',
    label: 'Douyin API tự chạy (miễn phí)',
    paid: false,
    supports: (p) => SUPPORTED.includes(p) && !!o.baseUrl().trim(),
    async listRecent(channel, limit, signal) {
      const base = o.baseUrl().trim().replace(/\/+$/, '');
      if (!base) throw new Error('Chưa khai báo địa chỉ Douyin API (dịch vụ tự chạy).');
      const key = o.apiKey().trim();
      const headers: Record<string, string> = { Accept: 'application/json', ...(key ? { 'X-API-Key': key } : {}) };
      const q = new URLSearchParams({ count: String(Math.min(Math.max(limit, 1), 30)), wait: '25' });
      const uid = douyinSecUid(channel.url);
      if (uid) q.set('sec_user_id', uid); else q.set('url', channel.url);

      const call = async (url: string): Promise<{ status: number; body: Record<string, unknown> }> => {
        let res: Response;
        try {
          res = await f(url, { headers, signal });
        } catch (e) {
          throw new Error(`Không gọi được Douyin API ở ${base} (${e instanceof Error ? e.name : 'lỗi mạng'}). Dịch vụ có đang chạy không?`);
        }
        let body: Record<string, unknown> = {};
        try { body = obj(await res.json()); } catch { /* no JSON body */ }
        if (res.status === 401 || res.status === 403) throw new Error('Douyin API từ chối khoá API (sai khoá hoặc thiếu quyền douyin:read).');
        if (!res.ok && res.status !== 202) {
          const err = obj(body.error);
          throw new Error(`Douyin API: ${str(err.message) ?? str(err.code) ?? `HTTP ${res.status}`}`);
        }
        return { status: res.status, body };
      };

      let r = await call(`${base}/api/v1/douyin/user/posts?${q}`);
      if (r.status === 202) {
        const taskId = str(obj(r.body.data).task_id);
        if (!taskId) throw new Error('Douyin API trả 202 nhưng không có mã việc.');
        for (let i = 0; i < 20; i++) {
          await new Promise((res) => setTimeout(res, o.pollMs ?? 3000));
          r = await call(`${base}/api/v1/tasks/${encodeURIComponent(taskId)}`);
          const task = obj(r.body.data);
          const state = str(task.state) ?? '';
          if (state === 'done') return { videos: mapDtkPage(task.data, limit), charge: null };
          if (/fail|error|cancel/.test(state)) throw new Error(`Douyin API: ${str(obj(task.error).message) ?? 'việc thất bại'}`);
        }
        throw new Error('Douyin API chạy quá lâu, để lần quét sau.');
      }
      return { videos: mapDtkPage(r.body.data, limit), charge: null };
    },
  };
}
