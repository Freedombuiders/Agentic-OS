// Kho video: video cần thương hiệu hoặc KOL, kênh thuộc thương hiệu/KOL, bài đăng kiểm chủ kênh, video Xưởng UGC tự vào kho, API và MCP.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { up as backfill } from '../pg/migrations/0018_created_videos.js';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { createCast } from '../cast/service.js';
import { addPost, createChannel, createVideo, deleteChannel, recordBotPost, recordPublished, registerUgcVideo, updatePostByUrl, updateVideo, videoGraph } from './service.js';
import { videoLibraryRoutes } from './routes.js';
import { VIDEO_LIBRARY_TOOLS } from './tools.js';
import { mktKeys, urlKeys } from './metrics.js';

let tmp: string;
let ctx: ServerContext;
let bella: string;
let vanAnh: string;

beforeEach(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-vl-')));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
  bella = (await createCast(ctx, { name: 'Bella A', role: 'KOL thời trang' })).id;
  vanAnh = (await createCast(ctx, { name: 'Thiều Vân Anh', role: 'Dr Maya' })).id;
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('Kho video', () => {
  it('nhập video cũ đúng một lần, giữ nhân vật và bỏ qua việc chưa xong', async () => {
    const refs = JSON.stringify([{ kind: 'nhan-vat', id: bella }]);
    const t = new Date().toISOString();
    await ctx.db.prepare(`INSERT INTO ugc_jobs (id, style, status, refs_json, output_path, created_at, updated_at)
      VALUES ('old', 'clone', 'done', ?, 'old.mp4', ?, ?), ('pending', 'clone', 'review', ?, 'draft.mp4', ?, ?)`).run(refs, t, t, refs, t, t);
    await ctx.db.prepare(`INSERT INTO studio_jobs (id, batch_id, kind, template_ref, template_name, title, status, output_path, created_at, updated_at)
      VALUES ('s1', 'batch', 'flow', 'ref', 'test', 'Studio', 'done', 'studio.mp4', ?, ?)`).run(t, t);
    await backfill(ctx.db.kysely);
    await backfill(ctx.db.kysely);
    const { videos } = await videoGraph(ctx);
    expect(videos).toHaveLength(2);
    expect(videos.find(v => v.source === 'ugc')).toMatchObject({ sourceId: 'old', kols: [{ id: bella, role: 'main' }] });
    expect(videos.find(v => v.source === 'studio')).toMatchObject({ sourceId: 's1', hasFile: false });
  });

  it('video cần thương hiệu hoặc KOL; KOL ghi đúng thứ tự, không trùng', async () => {
    await expect(createVideo(ctx, { title: 'Trống' })).rejects.toThrow(/thương hiệu hoặc ít nhất một KOL/);
    await expect(createVideo(ctx, { title: 'X', brandId: 'khong-co' })).rejects.toThrow(/thương hiệu/);
    await expect(createVideo(ctx, { title: 'X', kols: [{ id: bella }, { id: bella }] })).rejects.toThrow(/một lần/);
    const v = await createVideo(ctx, { title: 'Áo lông', kols: [{ id: bella, role: 'main' }, { id: vanAnh, role: 'second' }] });
    expect(v.kols).toEqual([{ id: bella, role: 'main' }, { id: vanAnh, role: 'second' }]);
    const u = await updateVideo(ctx, v.id, { kols: [{ id: vanAnh, role: 'main' }] });
    expect(u.kols).toEqual([{ id: vanAnh, role: 'main' }]);
  });

  it('bài đăng: kênh phải thuộc KOL của video, trừ khi xác nhận; link không trùng', async () => {
    const own = await createChannel(ctx, { platform: 'tiktok', name: 'TikTok Bella A', ownerKind: 'kol', ownerId: bella });
    const other = await createChannel(ctx, { platform: 'threads', name: 'Threads Vân Anh', ownerKind: 'kol', ownerId: vanAnh });
    await expect(createChannel(ctx, { platform: 'tiktok', name: 'X', ownerKind: 'kol', ownerId: 'ch_khong' })).rejects.toThrow(/KOL/);
    const v = await createVideo(ctx, { title: 'Review son', kols: [{ id: bella }] });
    const p = await addPost(ctx, v.id, { channelId: own.id, url: 'https://www.tiktok.com/@bella/video/7721' });
    expect(p.channelId).toBe(own.id);
    await expect(addPost(ctx, v.id, { channelId: other.id, url: 'https://www.threads.net/@va/post/1' })).rejects.toMatchObject({ code: 'OWNER_MISMATCH' });
    await addPost(ctx, v.id, { channelId: other.id, url: 'https://www.threads.net/@va/post/1', force: true });
    await expect(addPost(ctx, v.id, { channelId: own.id, url: 'https://www.tiktok.com/@bella/video/7721' })).rejects.toThrow(/đã được ghi/);
    await expect(deleteChannel(ctx, own.id)).rejects.toThrow(/bài đăng/);
    const g = await videoGraph(ctx);
    expect(g.posts).toHaveLength(2);
    expect(g.kols.map((k) => k.name)).toEqual(expect.arrayContaining(['Bella A', 'Thiều Vân Anh']));
  });

  it('video Xưởng UGC xong tự vào kho với KOL từ @, gọi lại không trùng', async () => {
    const file = path.join(tmp, 'a-final.mp4');
    fs.writeFileSync(file, 'mp4');
    const job = { id: 'ug_1', title: 'Clone · Bella', outputPath: file, refs: [
      { kind: 'nhan-vat', kindLabel: 'Nhân vật', id: bella, name: 'Bella A', mention: '@bella-a', thumbUrl: null },
      { kind: 'boi-canh', kindLabel: 'Bối cảnh', id: 'loc_1', name: 'Cốp xe', mention: '@cop-xe', thumbUrl: null },
      { kind: 'nhan-vat', kindLabel: 'Nhân vật', id: vanAnh, name: 'Thiều Vân Anh', mention: '@thieu-van-anh', thumbUrl: null },
    ] };
    const v = await registerUgcVideo(ctx, job);
    expect(v).toMatchObject({ source: 'ugc', sourceId: 'ug_1', hasFile: true, kols: [{ id: bella, role: 'main' }, { id: vanAnh, role: 'second' }] });
    expect((await registerUgcVideo(ctx, job))?.id).toBe(v?.id);
    expect(await registerUgcVideo(ctx, { ...job, id: 'ug_2', refs: [] })).toMatchObject({ kols: [], brandId: null });
  });

  it('API và công cụ MCP', async () => {
    const app = videoLibraryRoutes(ctx);
    const post = (p: string, b: unknown) => app.request(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
    expect((await post('/', { title: 'X' })).status).toBe(400);
    const v = await (await post('/', { title: 'V', kols: [{ id: bella }] })).json() as { id: string };
    const ch = await (await post('/channels', { platform: 'instagram', name: 'IG Bella', ownerKind: 'kol', ownerId: bella })).json() as { id: string };
    expect((await post(`/${v.id}/posts`, { channelId: ch.id, url: 'https://instagram.com/p/C9a' })).status).toBe(201);
    expect((await app.request(`/${v.id}/file`)).status).toBe(404);
    const g = await (await app.request('/graph')).json() as { videos: unknown[]; posts: unknown[] };
    expect([g.videos.length, g.posts.length]).toEqual([1, 1]);
    const reg = VIDEO_LIBRARY_TOOLS.find((t) => t.name === 'video_register')!;
    const made = await reg.run(ctx, reg.schema.parse({ title: 'Bot video', kols: [{ id: vanAnh }], source: 'other', sourceId: 's1' }) as never) as { id: string };
    const list = VIDEO_LIBRARY_TOOLS.find((t) => t.name === 'video_library_list')!;
    const res = await list.run(ctx, list.schema.parse({ kolId: vanAnh }) as never) as { videos: { id: string }[] };
    expect(res.videos.map((x) => x.id)).toEqual([made.id]);
  });

  it('bot ghi bài: tạo kênh theo handle, lần sau dùng lại; cập nhật số liệu; brand_publish tự ghi', async () => {
    const v = await createVideo(ctx, { title: 'Áo lông', kols: [{ id: bella, role: 'main' }, { id: vanAnh, role: 'second' }] });
    const a = await recordBotPost(ctx, { videoId: v.id, url: 'https://www.tiktok.com/@bella.a/video/1', handle: '@Bella.A', views: 100 });
    expect(a).toMatchObject({ channelCreated: true, channel: { platform: 'tiktok', handle: '@bella.a', ownerKind: 'kol', ownerId: bella }, post: { views: 100 } });
    const b = await recordBotPost(ctx, { videoId: v.id, url: 'https://www.tiktok.com/@bella.a/video/2' });
    expect(b).toMatchObject({ channelCreated: false, channel: { id: a.channel.id } });
    await expect(recordBotPost(ctx, { videoId: v.id, url: 'https://www.threads.net/@x/post/9' })).rejects.toThrow(/Chưa có kênh threads/);
    await recordBotPost(ctx, { videoId: v.id, url: 'https://www.threads.net/@va/post/9', handle: 'va', ownerKind: 'kol', ownerId: vanAnh });
    expect((await updatePostByUrl(ctx, 'https://www.tiktok.com/@bella.a/video/1', { views: 5000, likes: 300 })).views).toBe(5000);
    await recordPublished(ctx, { videoId: v.id, brandId: 'lenxy', mktChannel: { id: 'facebook:123', platform: 'facebook', name: 'Page Lenxy', url: null }, permalink: 'https://facebook.com/lenxy/posts/1' });
    await recordPublished(ctx, { videoId: v.id, brandId: 'lenxy', mktChannel: { id: 'facebook:123', platform: 'facebook', name: 'Page Lenxy', url: null }, permalink: 'https://facebook.com/lenxy/posts/1' });
    const g = await videoGraph(ctx);
    expect(g.posts).toHaveLength(4);
    expect(g.channels.find((c) => c.platform === 'facebook')).toMatchObject({ ownerKind: 'brand', ownerId: 'lenxy' });
  });

  it('khoá link: cùng bài khớp dù khác dạng link', () => {
    const overlap = (a: string[], b: string[]) => a.some((k) => b.includes(k))
    expect(overlap(urlKeys('https://youtu.be/AbCdEf12345'), urlKeys('https://www.youtube.com/shorts/AbCdEf12345?feature=share'))).toBe(true);
    expect(overlap(urlKeys('https://instagram.com/reels/DgoyukfRvq1'), mktKeys('https://www.instagram.com/reel/DgoyukfRvq1/', '1824'))).toBe(true);
    expect(overlap(urlKeys('https://m.facebook.com/story.php?story_fbid=122237777150900113&id=704'), mktKeys(null, '704841222706761_122237777150900113'))).toBe(true);
    expect(overlap(urlKeys('https://www.facebook.com/reel/111111111'), mktKeys('https://www.facebook.com/reel/222222222/', '333333333'))).toBe(false);
    expect(urlKeys('không phải link')).toEqual([]);
  });

  it('số đo đồng bộ (bài Marketing) tự về bài Kho video, thiếu thì giữ số ghi tay', async () => {
    const ins = (id: string, ch: string, platform: string, permalink: string | null, ext: string | null) =>
      ctx.db.prepare("INSERT INTO mkt_posts (id, channel_id, channel_name, platform, source, status, post_type, text, published_at, sort_at, permalink, external_post_id) VALUES (?,?,?,?,'scheduler','published','video','x','2026-12-01T00:00:00Z','2026-12-01T00:00:00Z',?,?)")
        .run(id, ch, ch, platform, permalink, ext);
    const metric = (id: string, at: string, v: number, re: number, c: number, s: number) =>
      ctx.db.prepare('INSERT INTO mkt_post_metrics (post_id, captured_at, age_hours, milestone, views, reach, reactions, comments, shares) VALUES (?,?,?,?,?,?,?,?,?)').run(id, at, 24, null, v, v * 2, re, c, s);
    await ins('facebook:9#a', 'facebook:9', 'facebook', 'https://www.facebook.com/reel/1468278498773134/', '1468278498773134');
    await ins('instagram:5#b', 'instagram:5', 'instagram', 'https://www.instagram.com/reel/DgoyukfRvq1/', '18243968992316202');
    await metric('facebook:9#a', '2026-12-02T00:00:00Z', 100, 5, 1, 0);
    await metric('facebook:9#a', '2026-12-08T00:00:00Z', 900, 40, 7, 3);

    const v = await createVideo(ctx, { title: 'Áo lông', kols: [{ id: bella }] });
    await recordPublished(ctx, { videoId: v.id, brandId: 'lenxy', mktChannel: { id: 'facebook:9', platform: 'facebook', name: 'Page', url: null }, permalink: 'https://facebook.com/reel/1468278498773134' });
    await recordBotPost(ctx, { videoId: v.id, url: 'https://instagram.com/reels/DgoyukfRvq1', handle: 'bella', ownerKind: 'kol', ownerId: bella, views: 42 });
    await recordBotPost(ctx, { videoId: v.id, url: 'https://www.tiktok.com/@bella/video/77', handle: 'bella', ownerKind: 'kol', ownerId: bella, views: 10 });

    const posts = (await videoGraph(ctx)).posts;
    const by = (h: string) => posts.find((p) => p.url.includes(h))!;
    expect(by('facebook')).toMatchObject({ views: 900, likes: 40, comments: 7, shares: 3, reach: 1800, mktPostId: 'facebook:9#a', syncedAt: '2026-12-08T00:00:00Z' });
    // khớp bài nhưng chưa có lần đo: giữ số ghi tay
    expect(by('instagram')).toMatchObject({ views: 42, mktPostId: 'instagram:5#b', syncedAt: null });
    expect(by('tiktok')).toMatchObject({ views: 10, mktPostId: null, syncedAt: null });
  });
});
