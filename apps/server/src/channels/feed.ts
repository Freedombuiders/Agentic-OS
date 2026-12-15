import type { ChannelEntry, ChannelFeed } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { settingsOf } from '../pg/settings.js';
import { listKols } from '../video-library/service.js';
import { brandOfChannels } from './profiles.js';

export const tagKey = (channel: string, entry: string) => 'channels.kols.' + JSON.stringify([channel, entry]);

// Only match stable post identifiers. A Facebook page ID or the YouTube /watch path is shared by many posts.
function linkKey(link: string | null) {
  if (!link) return null;
  try {
    const url = new URL(link);
    const host = url.hostname.replace(/^(www|m|mobile)\./, '');
    const path = url.pathname.replace(/\/+$/, '');
    if (host === 'youtube.com' || host === 'youtu.be') {
      const id = host === 'youtu.be' ? path.slice(1) : url.searchParams.get('v') ?? path.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
      return id ? 'yt:' + id : null;
    }
    if (host === 'facebook.com') {
      const id = url.searchParams.get('story_fbid') ?? url.searchParams.get('fbid') ?? url.searchParams.get('v') ?? path.match(/\/(?:posts|videos|reel)\/([^/]+)/)?.[1];
      return id ? 'fb:' + id : null;
    }
    if (host === 'instagram.com') {
      const id = path.match(/^\/(?:reel|reels|p|tv)\/([^/]+)/)?.[1];
      return id ? 'ig:' + id : null;
    }
    return path ? host + path : null;
  } catch { return null; }
}

type Source = Pick<ChannelEntry, 'id' | 'title' | 'body' | 'status' | 'date' | 'url'> &
  Partial<Pick<ChannelEntry, 'thumb' | 'views' | 'likes' | 'comments' | 'shares' | 'reach'>> &
  { type?: string; is_vertical?: number | string; post_id?: string; external_id?: string; kol_id?: string; content_id?: string; video_id?: string };
const metric = (n: number | null | undefined) => n == null ? null : Number(n);

export async function channelFeed(ctx: ServerContext, channel: string): Promise<ChannelFeed> {
  const db = ctx.db;
  const rows = async (query: string, ...params: string[]) => await db.prepare(query).all(...params) as Source[];
  const posts = await rows(`SELECT p.id, p.title, p.text AS body, p.status, p.post_type AS type, media.is_vertical,
    p.permalink AS url, p.external_post_id AS external_id, p.thumbnail_url AS thumb,
    COALESCE(p.published_at,p.scheduled_at,p.sort_at) AS date, m.views,m.reach,m.reactions AS likes,m.comments,m.shares
    FROM mkt_posts p LEFT JOIN mkt_post_media media ON media.post_id=p.id
    LEFT JOIN LATERAL (SELECT * FROM mkt_post_metrics WHERE post_id=p.id ORDER BY captured_at DESC LIMIT 1) m ON true
    WHERE p.channel_id=?`, channel);
  const jobs = await rows(`SELECT j.id,j.title,j.content_id,COALESCE(p.caption,p.hook,'') AS body,
    CASE WHEN p.status='posted' THEN 'published' WHEN p.status='pending' THEN CASE WHEN p.slot_at IS NULL THEN 'draft' ELSE 'scheduled' END ELSE p.status END AS status,
    j.media AS type,p.url,p.external_id,COALESCE(p.posted_at,p.slot_at,j.updated_at) AS date,COALESCE(p.d7,p.h72,p.h24) AS views
    FROM kane_publications p JOIN kane_jobs j ON j.id=p.job_id WHERE p.channel_id=?`, channel);
  const drafts = await rows(`SELECT id,title,body,status,post_id,external_post_id AS external_id,permalink AS url,
    COALESCE(published_at,scheduled_at,created_at) AS date FROM mkt_content
    WHERE channel_id=? OR (channel_id IS NULL AND channels_json::jsonb @> jsonb_build_array(?::text))`, channel, channel);
  const videos = await rows(`SELECT p.id,CASE WHEN v.file_path IS NOT NULL THEN v.id END AS video_id,v.title,COALESCE(v.note,'') AS body,'published' AS status,'video' AS type,
    p.url,p.posted_at AS date,p.views,p.likes,p.comments,k.kol_id
    FROM vl_posts p JOIN vl_channels c ON c.id=p.channel_id JOIN vl_videos v ON v.id=p.video_id
    LEFT JOIN vl_video_kols k ON k.video_id=v.id WHERE c.mkt_channel_id=?`, channel);
  const entries = new Map<string, ChannelEntry>();
  const links = new Map<string, ChannelEntry>();
  const external = new Map<string, ChannelEntry>();
  const content = new Map<string, ChannelEntry>();
  const settings = settingsOf(db);
  function add(source: string, row: Source) {
    const id = source + ':' + row.id;
    const key = linkKey(row.url);
    const match = entries.get(id) ?? (row.post_id ? entries.get('post:' + row.post_id) : null)
      ?? (row.external_id ? external.get(row.external_id) : null) ?? (key ? links.get(key) : null)
      ?? (source === 'content' ? content.get(row.id) : null);
    const isVertical = Number(row.is_vertical) === 1 || ['reel', 'short', 'shorts'].includes(row.type ?? '')
      || /\/(reels?|shorts)\//i.test(row.url ?? '');
    const entry: ChannelEntry = match ?? {
      id, title: row.title, body: row.body, status: row.status, date: row.date, url: row.url,
      isVertical,
      kind: isVertical || ['video', 'long'].includes(row.type ?? '') || /\/(videos?|watch)\b/.test(row.url ?? '')
        ? 'video' : ['photo', 'image', 'carousel'].includes(row.type ?? '') ? 'photo' : 'post',
      thumb: row.thumb ?? null, views: metric(row.views), reach: metric(row.reach), likes: metric(row.likes),
      comments: metric(row.comments), shares: metric(row.shares), videoId: null, libraryKols: [], taggedKols: [],
    };
    if (!match) entries.set(id, entry);
    if (isVertical) {
      entry.isVertical = true;
      entry.kind = 'video';
    }
    if (key) links.set(key, entry);
    if (row.external_id) external.set(row.external_id, entry);
    if (row.content_id) content.set(row.content_id, entry);
    entry.title ||= row.title;
    entry.body ||= row.body;
    entry.url ||= row.url;
    if (source === 'video') {
      entry.kind = 'video';
      entry.videoId ??= row.video_id ?? null;
      entry.views ??= metric(row.views);
      entry.likes ??= metric(row.likes);
      entry.comments ??= metric(row.comments);
    }
    if (row.kol_id && !entry.libraryKols.includes(row.kol_id)) entry.libraryKols.push(row.kol_id);
    const tags = settings.get(tagKey(channel, id));
    if (tags && (!match || !settings.get(tagKey(channel, entry.id)))) entry.taggedKols = JSON.parse(tags);
  }
  for (const [source, list] of Object.entries({ post: posts, job: jobs, content: drafts, video: videos })) {
    for (const row of list) add(source, row);
  }
  const brand = (await brandOfChannels(ctx)).get(channel);
  const owners = await db.prepare("SELECT owner_id FROM vl_channels WHERE mkt_channel_id=? AND owner_kind='kol'").all(channel) as { owner_id: string }[];
  return {
    entries: [...entries.values()].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.id.localeCompare(b.id)),
    channelKols: JSON.parse(settings.get(tagKey(channel, 'channel')) ?? '[]'),
    kols: await listKols(ctx), ownerKols: owners.map(r => r.owner_id),
    brandKols: [...new Set([brand?.defaultKolId, ...brand?.kolIds ?? []].filter((v): v is string => !!v))],
  };
}

// Reverse lookup for KOL profiles, without loading the content of every channel.
export async function channelsForKol(ctx: ServerContext, kolId: string) {
  const channels = new Set<string>();
  const prefix = 'channels.kols.';
  for (const { key, value } of settingsOf(ctx.db).entries(prefix)) {
    if (JSON.parse(value).includes(kolId)) channels.add(JSON.parse(key.slice(prefix.length))[0]);
  }
  const linked = await ctx.db.prepare(`SELECT DISTINCT c.mkt_channel_id AS id FROM vl_channels c
    LEFT JOIN vl_posts p ON p.channel_id=c.id LEFT JOIN vl_video_kols k ON k.video_id=p.video_id
    WHERE c.mkt_channel_id IS NOT NULL AND (k.kol_id=? OR (c.owner_kind='kol' AND c.owner_id=?))`).all(kolId, kolId) as { id: string }[];
  for (const row of linked) channels.add(row.id);
  const all = await ctx.db.prepare('SELECT id, name, platform FROM mkt_channels ORDER BY name').all() as { id: string; name: string; platform: string }[];
  return all.filter(c => channels.has(c.id));
}
