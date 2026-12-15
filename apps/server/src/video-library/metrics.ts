// Số đo tự động cho bài Kho video: ghép mỗi bài (link) với bài Marketing đã đồng bộ (mkt_posts, Facebook/Instagram/YouTube qua
// Composio) rồi lấy lần đo mới nhất ở mkt_post_metrics. Ghép lúc đọc, không chép số sang vl_posts: số đồng bộ luôn mới,
// số ghi tay (bot gọi video_post_update) chỉ dùng khi chưa ghép được hoặc lần đo thiếu chỉ số đó.
import type { VlPost } from '@aios/shared';
import type { ServerContext } from '../context.js';

/** Khoá ổn định của một link bài: link chuẩn hoá và các mã bài nằm trong link (mã video YouTube, shortcode Instagram, số bài Facebook). */
export function urlKeys(raw: string | null | undefined): string[] {
  if (!raw) return [];
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return []; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile|web)\./, '');
  const segs = u.pathname.split('/').filter(Boolean);
  const keys = new Set<string>([`url:${host}/${segs.join('/')}`.toLowerCase()]);
  const add = (k: string | null | undefined) => { if (k && k.length >= 6) keys.add(`id:${k}`); };
  if (host === 'youtu.be') add(segs[0]);
  if (host.endsWith('youtube.com')) { add(u.searchParams.get('v')); if (['shorts', 'live', 'embed'].includes(segs[0] ?? '')) add(segs[1]); }
  if (host.endsWith('instagram.com')) { const i = segs.findIndex((s) => ['p', 'reel', 'reels', 'tv'].includes(s)); if (i >= 0) add(segs[i + 1]); }
  if (host.endsWith('facebook.com') || host === 'fb.watch') {
    for (const s of segs) if (/^\d{8,}$/.test(s) || /^pfbid\w+$/.test(s)) add(s);
    for (const p of ['story_fbid', 'fbid', 'v', 'id']) { const v = u.searchParams.get(p); if (v && /^(\d{8,}|pfbid\w+)$/.test(v)) add(v); }
  }
  if (host.endsWith('tiktok.com')) { const i = segs.indexOf('video'); if (i >= 0) add(segs[i + 1]); }
  return [...keys];
}

/** Khoá của bài Marketing: từ permalink và mã bài ngoài (Facebook "page_post" tách đôi lấy phần bài). */
export function mktKeys(permalink: string | null, externalId: string | null): string[] {
  const keys = new Set(urlKeys(permalink));
  if (externalId) {
    const parts = externalId.split('_');
    for (const p of [externalId, parts.at(-1)]) if (p && p.length >= 6) keys.add(`id:${p}`);
  }
  return [...keys];
}

export interface SyncedMetrics { mktPostId: string; capturedAt: string; views: number | null; reach: number | null; likes: number | null; comments: number | null; shares: number | null }

interface MktRow { id: string; channel_id: string; platform: string; permalink: string | null; external_post_id: string | null }
interface MetricRow { post_id: string; captured_at: string; views: number | null; reach: number | null; reactions: number | null; comments: number | null; shares: number | null }
const num = (v: unknown) => (v == null ? null : Number(v));

/** Ghép bài Kho video với bài Marketing. `channels` = kênh Kho video (nền tảng, kênh Marketing đã nối nếu có). */
export async function syncedMetricsFor(
  ctx: ServerContext,
  posts: { id: string; url: string; channelId: string }[],
  channels: Map<string, { platform: string; mktChannelId: string | null }>,
): Promise<Map<string, SyncedMetrics>> {
  const out = new Map<string, SyncedMetrics>();
  const platforms = [...new Set(posts.map((p) => channels.get(p.channelId)?.platform).filter((x): x is string => !!x))];
  if (!posts.length || !platforms.length) return out;
  const mkt = (await ctx.db.prepare(
    `SELECT id, channel_id, platform, permalink, external_post_id FROM mkt_posts
      WHERE platform IN (${platforms.map(() => '?').join(',')}) AND (permalink IS NOT NULL OR external_post_id IS NOT NULL)`,
  ).all(...platforms)) as MktRow[];
  // khoá → bài Marketing, theo nền tảng
  const index = new Map<string, MktRow[]>();
  for (const m of mkt) for (const k of mktKeys(m.permalink, m.external_post_id)) {
    const key = `${m.platform}|${k}`;
    index.set(key, [...(index.get(key) ?? []), m]);
  }
  const matched = new Map<string, string>(); // vl post → mkt post
  for (const p of posts) {
    const ch = channels.get(p.channelId);
    if (!ch) continue;
    const keys = urlKeys(p.url);
    // link trùng khớp trước, rồi mới tới mã bài
    for (const k of [...keys.filter((x) => x.startsWith('url:')), ...keys.filter((x) => x.startsWith('id:'))]) {
      const hits = (index.get(`${ch.platform}|${k}`) ?? []).filter((m) => !ch.mktChannelId || m.channel_id === ch.mktChannelId);
      if (hits.length === 1 || (hits.length > 1 && new Set(hits.map((h) => h.id)).size === 1)) { matched.set(p.id, hits[0]!.id); break; }
    }
  }
  const ids = [...new Set(matched.values())];
  if (!ids.length) return out;
  const latest = new Map<string, MetricRow>();
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const rows = (await ctx.db.prepare(
      `SELECT m.post_id, m.captured_at, m.views, m.reach, m.reactions, m.comments, m.shares FROM mkt_post_metrics m
         JOIN (SELECT post_id, MAX(captured_at) AS c FROM mkt_post_metrics WHERE post_id IN (${chunk.map(() => '?').join(',')}) GROUP BY post_id) x
           ON x.post_id = m.post_id AND x.c = m.captured_at`,
    ).all(...chunk)) as MetricRow[];
    for (const r of rows) latest.set(r.post_id, r);
  }
  for (const [vlId, mktId] of matched) {
    const r = latest.get(mktId);
    out.set(vlId, r
      ? { mktPostId: mktId, capturedAt: r.captured_at, views: num(r.views), reach: num(r.reach), likes: num(r.reactions), comments: num(r.comments), shares: num(r.shares) }
      : { mktPostId: mktId, capturedAt: '', views: null, reach: null, likes: null, comments: null, shares: null });
  }
  return out;
}

/** Gộp số đồng bộ vào bài: chỉ số nào đồng bộ có thì dùng, thiếu thì giữ số ghi tay. */
export function withSynced(p: VlPost, s: SyncedMetrics | undefined): VlPost {
  if (!s) return p;
  return {
    ...p,
    views: s.views ?? p.views, likes: s.likes ?? p.likes, comments: s.comments ?? p.comments,
    shares: s.shares, reach: s.reach, mktPostId: s.mktPostId, syncedAt: s.capturedAt || null,
  };
}
