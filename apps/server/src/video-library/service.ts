// Kho video: thương hiệu (catalog Marketing trong Brain) và KOL (thư viện nhân vật) độc lập, gặp nhau qua video.
// Mỗi bài đăng = video × kênh + link. Kênh thuộc một thương hiệu hoặc một KOL. Tài liệu: docs/KHO-VIDEO.md.
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  vlChannelInputSchema, vlChannelPatchSchema, vlPostInputSchema, vlPostPatchSchema, vlVideoInputSchema, vlVideoPatchSchema, vlBotPostSchema, platformOfUrl,
  type UgcRef, type VlPlatform, type VlBrand, type VlChannel, type VlGraph, type VlKol, type VlKolRole, type VlPost, type VlVideo,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { listCast } from '../cast/service.js';
import { workspace } from '../marketing/workspace/store.js';
import { syncedMetricsFor, withSynced } from './metrics.js';

export class VlError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400, readonly code?: string) { super(message); }
}

const now = () => new Date().toISOString();
const newId = (p: string) => `${p}_${crypto.randomBytes(6).toString('hex')}`;
const isFile = (p: string | null) => { if (!p) return false; try { return fs.statSync(p).isFile(); } catch { return false; } };
const fail = (e: { issues: { message: string }[] }) => new VlError(e.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');

// ─── Thương hiệu và KOL ──────────────────────────────────────────────────────

export async function listBrands(ctx: ServerContext): Promise<VlBrand[]> {
  try {
    const w = await workspace(ctx);
    return w.catalog.brands.map((b) => ({
      id: b.id, name: b.name, colors: b.colors ?? [], kolIds: b.kolIds ?? [], mainKolId: b.defaultKolId ?? null,
      logoUrl: b.logo ? `/api/marketing/workspace/asset?folderId=${encodeURIComponent(b.logo.folderId)}&path=${encodeURIComponent(b.logo.path)}` : null,
    }));
  } catch {
    return [];
  }
}

export async function listKols(ctx: ServerContext): Promise<VlKol[]> {
  return (await listCast(ctx)).map((c) => ({
    id: c.id, name: c.name, role: c.role ?? '',
    thumbUrl: c.hasImage ? `/api/cast/${c.id}/image?v=${encodeURIComponent(c.updatedAt)}` : null,
  }));
}

// ─── Kênh ────────────────────────────────────────────────────────────────────

interface ChannelRow { id: string; platform: string; name: string; handle: string; url: string | null; owner_kind: string; owner_id: string }
const toChannel = (r: ChannelRow): VlChannel => ({ id: r.id, platform: r.platform as VlChannel['platform'], name: r.name, handle: r.handle, url: r.url, ownerKind: r.owner_kind as VlChannel['ownerKind'], ownerId: r.owner_id });

export async function listChannels(ctx: ServerContext): Promise<VlChannel[]> {
  return ((await ctx.db.prepare('SELECT * FROM vl_channels ORDER BY platform, name').all()) as ChannelRow[]).map(toChannel);
}
async function getChannel(ctx: ServerContext, id: string): Promise<VlChannel> {
  const r = (await ctx.db.prepare('SELECT * FROM vl_channels WHERE id = ?').get(id)) as ChannelRow | undefined;
  if (!r) throw new VlError('Không thấy kênh này.', 404);
  return toChannel(r);
}

async function checkOwner(ctx: ServerContext, kind: string, id: string): Promise<void> {
  const ok = kind === 'brand' ? (await listBrands(ctx)).some((b) => b.id === id) : (await listKols(ctx)).some((k) => k.id === id);
  if (!ok) throw new VlError(kind === 'brand' ? 'Không thấy thương hiệu này.' : 'Không thấy KOL này.', 404);
}

export async function createChannel(ctx: ServerContext, body: unknown): Promise<VlChannel> {
  const p = vlChannelInputSchema.safeParse(body);
  if (!p.success) throw fail(p.error);
  await checkOwner(ctx, p.data.ownerKind, p.data.ownerId);
  const id = newId('kn');
  await ctx.db.prepare('INSERT INTO vl_channels (id, platform, name, handle, url, owner_kind, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, p.data.platform, p.data.name, p.data.handle, p.data.url, p.data.ownerKind, p.data.ownerId, now());
  return getChannel(ctx, id);
}

export async function updateChannel(ctx: ServerContext, id: string, body: unknown): Promise<VlChannel> {
  const cur = await getChannel(ctx, id);
  const p = vlChannelPatchSchema.safeParse(body);
  if (!p.success) throw fail(p.error);
  const next = { ...cur, ...p.data };
  if (p.data.ownerKind || p.data.ownerId) await checkOwner(ctx, next.ownerKind, next.ownerId);
  await ctx.db.prepare('UPDATE vl_channels SET platform = ?, name = ?, handle = ?, url = ?, owner_kind = ?, owner_id = ? WHERE id = ?')
    .run(next.platform, next.name, next.handle, next.url, next.ownerKind, next.ownerId, id);
  return getChannel(ctx, id);
}

export async function deleteChannel(ctx: ServerContext, id: string): Promise<void> {
  await getChannel(ctx, id);
  const n = (await ctx.db.prepare('SELECT COUNT(*) AS n FROM vl_posts WHERE channel_id = ?').get(id)) as { n: number };
  if (Number(n.n) > 0) throw new VlError(`Kênh này đã có ${n.n} bài đăng. Xoá các bài đăng trước.`, 409);
  await ctx.db.prepare('DELETE FROM vl_channels WHERE id = ?').run(id);
}

// ─── Video ───────────────────────────────────────────────────────────────────

interface VideoRow { id: string; title: string; file_path: string | null; brand_id: string | null; source: string; source_id: string | null; note: string; created_at: string }

async function kolsOf(ctx: ServerContext, ids: string[]): Promise<Map<string, { id: string; role: VlKolRole }[]>> {
  const out = new Map<string, { id: string; role: VlKolRole }[]>();
  if (!ids.length) return out;
  const rows = (await ctx.db.prepare(`SELECT video_id, kol_id, role FROM vl_video_kols WHERE video_id IN (${ids.map(() => '?').join(',')}) ORDER BY position`).all(...ids)) as { video_id: string; kol_id: string; role: string }[];
  for (const r of rows) out.set(r.video_id, [...(out.get(r.video_id) ?? []), { id: r.kol_id, role: r.role as VlKolRole }]);
  return out;
}

const toVideo = (r: VideoRow, kols: { id: string; role: VlKolRole }[]): VlVideo => ({
  id: r.id, title: r.title, filePath: r.file_path, hasFile: isFile(r.file_path), brandId: r.brand_id, kols,
  source: r.source as VlVideo['source'], sourceId: r.source_id, note: r.note, createdAt: r.created_at,
});

export async function listVideos(ctx: ServerContext): Promise<VlVideo[]> {
  const rows = (await ctx.db.prepare('SELECT * FROM vl_videos ORDER BY created_at DESC').all()) as VideoRow[];
  const kols = await kolsOf(ctx, rows.map((r) => r.id));
  return rows.map((r) => toVideo(r, kols.get(r.id) ?? []));
}

export async function getVideo(ctx: ServerContext, id: string): Promise<VlVideo> {
  const r = (await ctx.db.prepare('SELECT * FROM vl_videos WHERE id = ?').get(id)) as VideoRow | undefined;
  if (!r) throw new VlError('Không thấy video này.', 404);
  return toVideo(r, (await kolsOf(ctx, [id])).get(id) ?? []);
}

async function checkVideo(ctx: ServerContext, brandId: string | null, kols: { id: string }[]): Promise<void> {
  if (!brandId && !kols.length) throw new VlError('Video cần có thương hiệu hoặc ít nhất một KOL.');
  if (brandId && !(await listBrands(ctx)).some((b) => b.id === brandId)) throw new VlError('Không thấy thương hiệu này.', 404);
  const known = new Set((await listKols(ctx)).map((k) => k.id));
  const miss = kols.find((k) => !known.has(k.id));
  if (miss) throw new VlError(`Không thấy KOL ${miss.id}.`, 404);
  if (new Set(kols.map((k) => k.id)).size !== kols.length) throw new VlError('Một KOL chỉ ghi một lần trong video.');
}

async function writeKols(ctx: ServerContext, videoId: string, kols: { id: string; role: VlKolRole }[]): Promise<void> {
  await ctx.db.prepare('DELETE FROM vl_video_kols WHERE video_id = ?').run(videoId);
  for (const [i, k] of kols.entries()) {
    await ctx.db.prepare('INSERT INTO vl_video_kols (video_id, kol_id, role, position) VALUES (?, ?, ?, ?)').run(videoId, k.id, k.role, i);
  }
}

export async function createVideo(ctx: ServerContext, body: unknown): Promise<VlVideo> {
  const p = vlVideoInputSchema.safeParse(body);
  if (!p.success) throw fail(p.error);
  const v = p.data;
  await checkVideo(ctx, v.brandId, v.kols);
  if (v.filePath && !isFile(v.filePath)) throw new VlError(`Không thấy file video: ${v.filePath}`);
  if (v.sourceId) {
    const dup = (await ctx.db.prepare('SELECT id FROM vl_videos WHERE source = ? AND source_id = ?').get(v.source, v.sourceId)) as { id: string } | undefined;
    if (dup) return getVideo(ctx, dup.id);
  }
  const id = newId('vd');
  const t = now();
  await ctx.db.prepare('INSERT INTO vl_videos (id, title, file_path, brand_id, source, source_id, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, v.title, v.filePath, v.brandId, v.source, v.sourceId, v.note, t, t);
  await writeKols(ctx, id, v.kols);
  return getVideo(ctx, id);
}

export async function updateVideo(ctx: ServerContext, id: string, body: unknown): Promise<VlVideo> {
  const cur = await getVideo(ctx, id);
  const p = vlVideoPatchSchema.safeParse(body);
  if (!p.success) throw fail(p.error);
  const next = { ...cur, ...p.data };
  await checkVideo(ctx, next.brandId, next.kols);
  if (p.data.filePath && !isFile(p.data.filePath)) throw new VlError(`Không thấy file video: ${p.data.filePath}`);
  await ctx.db.prepare('UPDATE vl_videos SET title = ?, file_path = ?, brand_id = ?, note = ?, updated_at = ? WHERE id = ?')
    .run(next.title, next.filePath, next.brandId, next.note, now(), id);
  if (p.data.kols) await writeKols(ctx, id, p.data.kols);
  return getVideo(ctx, id);
}

export async function deleteVideo(ctx: ServerContext, id: string): Promise<void> {
  await getVideo(ctx, id);
  await ctx.db.prepare('DELETE FROM vl_posts WHERE video_id = ?').run(id);
  await ctx.db.prepare('DELETE FROM vl_video_kols WHERE video_id = ?').run(id);
  await ctx.db.prepare('DELETE FROM vl_videos WHERE id = ?').run(id);
}

// A finished render can precede assignment of a brand or character. Manual creation still requires an owner.
export async function registerRender(ctx: ServerContext, source: 'studio' | 'ugc', job: {
  id: string; title: string; outputPath: string | null; brandId?: string | null; refs?: UgcRef[];
}): Promise<VlVideo | null> {
  if (!job.outputPath) return null;
  const refs = job.refs ?? [];
  const brandId = job.brandId ?? refs.find(r => r.kind === 'thuong-hieu')?.id ?? null;
  try {
    return await ctx.db.transaction(async () => {
      const id = newId('vd');
      const t = now();
      const title = (job.title.trim() || (source === 'ugc' ? 'Video UGC' : 'Video Studio')).slice(0, 200);
      const row = await ctx.db.prepare(`INSERT INTO vl_videos (id, title, file_path, brand_id, source, source_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (source, source_id) WHERE source_id IS NOT NULL
        DO UPDATE SET file_path = excluded.file_path, updated_at = excluded.updated_at RETURNING id`)
        .get(id, title, job.outputPath, brandId, source, job.id, t, t) as { id: string };
      if (row.id === id && refs.length) {
        const known = new Set((await listKols(ctx)).map(k => k.id));
        const ids = [...new Set(refs.filter(r => r.kind === 'nhan-vat' && known.has(r.id)).map(r => r.id))];
        await writeKols(ctx, id, ids.map((id, i) => ({ id, role: i === 0 ? 'main' : i === 1 ? 'second' : 'extra' })));
      }
      return await getVideo(ctx, row.id);
    })();
  } catch (error) {
    ctx.log(`video-library: ${source} ${job.id}: ${error}`);
    return null;
  }
}

export function registerUgcVideo(ctx: ServerContext, job: { id: string; title: string; outputPath: string | null; refs: UgcRef[] }) {
  return registerRender(ctx, 'ugc', job);
}

// ─── Bài đăng ────────────────────────────────────────────────────────────────

interface PostRow { id: string; video_id: string; channel_id: string; url: string; posted_at: string | null; views: number | null; likes: number | null; comments: number | null; created_at: string }
const num = (v: unknown) => (v == null ? null : Number(v));
const toPost = (r: PostRow): VlPost => ({ id: r.id, videoId: r.video_id, channelId: r.channel_id, url: r.url, postedAt: r.posted_at, views: num(r.views), likes: num(r.likes), comments: num(r.comments), shares: null, reach: null, mktPostId: null, syncedAt: null, createdAt: r.created_at });

export async function listPosts(ctx: ServerContext): Promise<VlPost[]> {
  const posts = ((await ctx.db.prepare('SELECT * FROM vl_posts ORDER BY COALESCE(posted_at, created_at) DESC').all()) as PostRow[]).map(toPost);
  if (!posts.length) return posts;
  const chRows = (await ctx.db.prepare('SELECT id, platform, mkt_channel_id FROM vl_channels').all()) as { id: string; platform: string; mkt_channel_id: string | null }[];
  const channels = new Map(chRows.map((c) => [c.id, { platform: c.platform, mktChannelId: c.mkt_channel_id }]));
  try {
    const synced = await syncedMetricsFor(ctx, posts, channels);
    return posts.map((p) => withSynced(p, synced.get(p.id)));
  } catch (e) {
    ctx.log(`kho video: không ghép được số đo đồng bộ: ${(e as Error).message}`);
    return posts;
  }
}
async function getPost(ctx: ServerContext, id: string): Promise<VlPost> {
  const r = (await ctx.db.prepare('SELECT * FROM vl_posts WHERE id = ?').get(id)) as PostRow | undefined;
  if (!r) throw new VlError('Không thấy bài đăng này.', 404);
  return toPost(r);
}

export async function addPost(ctx: ServerContext, videoId: string, body: unknown): Promise<VlPost> {
  const v = await getVideo(ctx, videoId);
  const p = vlPostInputSchema.safeParse(body);
  if (!p.success) throw fail(p.error);
  const ch = await getChannel(ctx, p.data.channelId);
  const owns = ch.ownerKind === 'brand' ? ch.ownerId === v.brandId : v.kols.some((k) => k.id === ch.ownerId);
  if (!owns && !p.data.force) {
    throw new VlError(`Kênh "${ch.name}" không thuộc thương hiệu hay KOL nào của video này. Vẫn ghi thì xác nhận lại.`, 409, 'OWNER_MISMATCH');
  }
  const dup = (await ctx.db.prepare('SELECT id FROM vl_posts WHERE url = ?').get(p.data.url)) as { id: string } | undefined;
  if (dup) throw new VlError('Link bài này đã được ghi.', 409);
  const id = newId('po');
  await ctx.db.prepare('INSERT INTO vl_posts (id, video_id, channel_id, url, posted_at, views, likes, comments, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, videoId, ch.id, p.data.url, p.data.postedAt, p.data.views, p.data.likes, p.data.comments, now());
  return getPost(ctx, id);
}

export async function updatePost(ctx: ServerContext, id: string, body: unknown): Promise<VlPost> {
  const cur = await getPost(ctx, id);
  const p = vlPostPatchSchema.safeParse(body);
  if (!p.success) throw fail(p.error);
  const next = { ...cur, ...p.data };
  await ctx.db.prepare('UPDATE vl_posts SET url = ?, posted_at = ?, views = ?, likes = ?, comments = ? WHERE id = ?')
    .run(next.url, next.postedAt, next.views, next.likes, next.comments, id);
  return getPost(ctx, id);
}

export async function deletePost(ctx: ServerContext, id: string): Promise<void> {
  await getPost(ctx, id);
  await ctx.db.prepare('DELETE FROM vl_posts WHERE id = ?').run(id);
}

export async function videoGraph(ctx: ServerContext): Promise<VlGraph> {
  const [brands, kols, channels, videos, posts] = await Promise.all([listBrands(ctx), listKols(ctx), listChannels(ctx), listVideos(ctx), listPosts(ctx)]);
  return { brands, kols, channels, videos, posts };
}

// ─── Bot ghi bài đã đăng ─────────────────────────────────────────────────────

const normHandle = (h: string) => h.trim().replace(/^@/, '').toLowerCase();

/** Bot đăng xong một kênh: tìm kênh (theo id, hoặc nền tảng + handle/link page; chưa có thì tạo), ghi link + số liệu. */
export async function recordBotPost(ctx: ServerContext, body: unknown): Promise<{ post: VlPost; channel: VlChannel; channelCreated: boolean }> {
  const p = vlBotPostSchema.safeParse(body);
  if (!p.success) throw fail(p.error);
  const a = p.data;
  const video = await getVideo(ctx, a.videoId);
  let channel: VlChannel | undefined;
  let created = false;
  if (a.channelId) channel = await getChannel(ctx, a.channelId);
  else {
    const platform: VlPlatform | null = a.platform ?? platformOfUrl(a.url);
    if (!platform) throw new VlError('Không đoán được nền tảng từ link: truyền platform (youtube|tiktok|instagram|threads|facebook) hoặc channelId.');
    const handle = a.handle ? normHandle(a.handle) : '';
    const all = (await listChannels(ctx)).filter((c) => c.platform === platform);
    channel = all.find((c) => (handle && normHandle(c.handle) === handle) || (a.channelUrl && c.url === a.channelUrl) || (a.channelName && c.name.toLowerCase() === a.channelName.toLowerCase()));
    if (!channel) {
      if (!handle && !a.channelName && !a.channelUrl) {
        const owned = all.filter((c) => (c.ownerKind === 'brand' ? c.ownerId === video.brandId : video.kols.some((k) => k.id === c.ownerId)));
        if (owned.length === 1) channel = owned[0];
        else throw new VlError(owned.length ? `Có ${owned.length} kênh ${platform} của video này: truyền channelId hoặc handle.` : `Chưa có kênh ${platform} nào: truyền handle (vd @ten.kenh) để AIOS tạo kênh.`);
      } else {
        const ownerKind = a.ownerKind ?? (video.brandId ? 'brand' : 'kol');
        const ownerId = a.ownerId ?? (ownerKind === 'brand' ? video.brandId : video.kols[0]?.id);
        if (!ownerId) throw new VlError('Không biết kênh thuộc ai: truyền ownerKind + ownerId.');
        channel = await createChannel(ctx, { platform, name: a.channelName || (handle ? `@${handle}` : platform), handle: handle ? `@${handle}` : '', url: a.channelUrl ?? null, ownerKind, ownerId });
        created = true;
      }
    }
  }
  if (!channel) throw new VlError('Không xác định được kênh.');
  const post = await addPost(ctx, video.id, { channelId: channel.id, url: a.url, postedAt: a.postedAt, views: a.views, likes: a.likes, comments: a.comments, force: a.force });
  return { post, channel, channelCreated: created };
}

/** Cập nhật số liệu bài theo link (bot đọc lại lượt xem/thích). */
export async function updatePostByUrl(ctx: ServerContext, url: string, patch: unknown): Promise<VlPost> {
  const r = (await ctx.db.prepare('SELECT id FROM vl_posts WHERE url = ?').get(url)) as { id: string } | undefined;
  if (!r) throw new VlError('Chưa ghi link bài này: dùng video_post_add trước.', 404);
  return updatePost(ctx, r.id, patch);
}

const MKT_TO_VL: Record<string, VlPlatform> = { facebook: 'facebook', instagram: 'instagram', youtube: 'youtube', tiktok: 'tiktok', threads: 'threads' };

/** brand_publish đăng xong (có videoId): ghi bài vào Kho video, kênh Kho video nối với kênh Marketing (tạo nếu chưa có). */
export async function recordPublished(ctx: ServerContext, a: { videoId: string; brandId: string; mktChannel: { id: string; platform: string; name: string; url: string | null }; permalink: string }): Promise<void> {
  const platform = MKT_TO_VL[a.mktChannel.platform];
  if (!platform) return;
  let row = (await ctx.db.prepare('SELECT id FROM vl_channels WHERE mkt_channel_id = ?').get(a.mktChannel.id)) as { id: string } | undefined;
  if (!row) {
    const id = newId('kn');
    await ctx.db.prepare('INSERT INTO vl_channels (id, platform, name, handle, url, owner_kind, owner_id, created_at, mkt_channel_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, platform, a.mktChannel.name, '', a.mktChannel.url, 'brand', a.brandId, now(), a.mktChannel.id);
    row = { id };
  }
  const dup = await ctx.db.prepare('SELECT id FROM vl_posts WHERE url = ?').get(a.permalink);
  if (dup) return;
  await addPost(ctx, a.videoId, { channelId: row.id, url: a.permalink, postedAt: now(), force: true });
}
