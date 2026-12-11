import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import { actOnClonePicks, createCloneRule, deleteCloneRule, listClonePicks, listCloneRules, previewCloneRule, runCloneRules, updateCloneRule } from './clone-picks.js';
import { clonePicksRoutes } from './clone-picks-routes.js';
import { scanOptions } from './sources.js';
import { settingsOf } from '../pg/settings.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const cipher = createCipher('test-secret');
const NOW = Date.parse('2026-12-05T12:00:00Z');
const H = 3_600_000;
const D = 24 * H;
const now = () => NOW;
const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

async function setup() {
  const ctx = { db: openDb(':memory:'), dataDir: '/tmp', log: () => {} };
  addBotRow(ctx.db, { id: 'b1', name: 'Bot Video', role: 'noi-dung', bot_id: 'gb-1', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('k') });
  await ctx.db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url) VALUES ('instagram:nick','instagram','nick','Nick','https://instagram.com/nick')").run();
  await ctx.db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url) VALUES ('youtube:UC1','youtube','@yt','YT','https://youtube.com/@yt')").run();
  const add = ctx.db.prepare('INSERT INTO dream_videos (id, channel_id, platform, title, description, url, posted_at, views, likes, comments, captured_at, ratio, is_video) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
  //            id               kênh               nền tảng     tiêu đề                         tuổi     views  likes comments ratio video
  await add.run('instagram:big', 'instagram:nick', 'instagram', 'Comment "CLAUDE" plugins', null, 'https://instagram.com/reel/big/', NOW - 3 * D, null, 5655, 7676, NOW, 4, 1);
  await add.run('instagram:mid', 'instagram:nick', 'instagram', 'Comment "GAME" để nhận', null, 'https://instagram.com/reel/mid/', NOW - 4 * D, null, 1094, 560, NOW, 1.2, 1);
  await add.run('instagram:low', 'instagram:nick', 'instagram', 'Comment "LTX"', null, 'https://instagram.com/reel/low/', NOW - 5 * D, null, 288, 251, NOW, 0.3, 1);
  await add.run('instagram:new', 'instagram:nick', 'instagram', 'Mới đăng', null, 'https://instagram.com/reel/new/', NOW - 10 * H, null, 3000, 100, NOW, null, 1);
  await add.run('instagram:pic', 'instagram:nick', 'instagram', 'Ảnh', null, 'https://instagram.com/p/pic/', NOW - 3 * D, null, 9000, 100, NOW, 5, 0);
  await add.run('instagram:old', 'instagram:nick', 'instagram', 'Cũ', null, 'https://instagram.com/reel/old/', NOW - 120 * D, null, 9000, 100, NOW, 5, 1);
  await add.run('youtube:v1', 'youtube:UC1', 'youtube', 'Video YouTube', 'mô tả có từ Giveaway', 'https://youtube.com/watch?v=v1', NOW - 6 * D, 500, 2000, 10, NOW, 6, 1);
  return ctx;
}

const ids = async (ctx: Awaited<ReturnType<typeof setup>>, status: 'suggested' | 'cloned' | 'dismissed' = 'suggested') => (await listClonePicks(ctx, { status, limit: 100 })).picks.map((p) => p.video.id).sort();

beforeEach(() => resetGate());

describe('rule đề xuất clone', () => {
  it('like ≥ 1000: bỏ video < 48 giờ, bài ảnh, video quá 90 ngày; Instagram không xét lượt xem', async () => {
    const ctx = await setup();
    const { rule, added } = await createCloneRule(ctx, { name: 'Like ≥ 1k', minLikes: 1000, minViews: 1000 }, now);
    // YouTube 500 views < 1000 bị loại; Instagram không có lượt xem nên bỏ qua ngưỡng
    expect(await ids(ctx)).toEqual(['instagram:big', 'instagram:mid']);
    expect(added).toBe(2);
    expect((await listCloneRules(ctx))[0]).toMatchObject({ id: rule.id, pending: 2, channelIds: [], videoOnly: true, maxAgeDays: 90 });
  });

  it('lọc theo kênh, hệ số và từ khoá (không dấu)', async () => {
    const ctx = await setup();
    expect((await previewCloneRule(ctx, { minRatio: 3 }, 12, now)).count).toBe(2);
    expect((await previewCloneRule(ctx, { minRatio: 3, channelIds: ['youtube:UC1'] }, 12, now)).videos.map((v) => v.id)).toEqual(['youtube:v1']);
    expect((await previewCloneRule(ctx, { minRatio: 3, excludeKeywords: 'giveaway' }, 12, now)).videos.map((v) => v.id)).toEqual(['instagram:big']);
    expect((await previewCloneRule(ctx, { keywords: 'de nhan' }, 12, now)).videos.map((v) => v.id)).toEqual(['instagram:mid']);
    expect((await previewCloneRule(ctx, { videoOnly: false, minRatio: 5 }, 12, now)).videos.map((v) => v.id).sort()).toEqual(['instagram:pic', 'youtube:v1']);
  });

  it('bỏ qua thì không đề xuất lại; sửa rule tính lại đề xuất chưa duyệt', async () => {
    const ctx = await setup();
    const { rule } = await createCloneRule(ctx, { name: 'r', minLikes: 1000, platforms: ['instagram'] }, now);
    await actOnClonePicks(ctx, { ids: ['instagram:mid'], action: 'dismiss', note: '' });
    expect(await runCloneRules(ctx, now)).toBe(0);
    expect(await ids(ctx)).toEqual(['instagram:big']);
    expect(await ids(ctx, 'dismissed')).toEqual(['instagram:mid']);
    await updateCloneRule(ctx, rule.id, { name: 'r', minLikes: 5000, platforms: ['instagram'] }, now);
    expect(await ids(ctx)).toEqual(['instagram:big']);
    await updateCloneRule(ctx, rule.id, { name: 'r', minLikes: 6000, platforms: ['instagram'] }, now);
    expect(await ids(ctx)).toEqual([]);
    await actOnClonePicks(ctx, { ids: ['instagram:mid'], action: 'restore', note: '' });
    expect(await ids(ctx)).toEqual(['instagram:mid']);
    await deleteCloneRule(ctx, rule.id);
    expect(await listCloneRules(ctx)).toEqual([]);
  });

  it('chủ tự thêm video; giao bot clone đưa sang "đã clone"', async () => {
    const ctx = await setup();
    await actOnClonePicks(ctx, { ids: ['instagram:low'], action: 'add', note: '' });
    expect(await ids(ctx)).toEqual(['instagram:low']);
    // chưa chọn bot clone: báo lỗi cho mọi video, không đổi trạng thái
    const miss = await actOnClonePicks(ctx, { ids: ['instagram:low'], action: 'clone', note: '' });
    expect(miss.failed[0]!.error).toContain('Chưa chọn bot');
    void settingsOf(ctx.db).set('dream.clone_bot_id', 'b1');
    const fetch = (async () => j({ thread: 'th', status: 'working' }, 202)) as typeof globalThis.fetch;
    const r = await actOnClonePicks(ctx, { ids: ['instagram:low'], action: 'clone', note: 'giọng vui' }, { fetch, cipher });
    expect(r).toEqual({ changed: 1, failed: [] });
    expect(await ids(ctx)).toEqual([]);
    expect((await listClonePicks(ctx, { status: 'cloned', limit: 10 })).picks[0]).toMatchObject({ status: 'cloned', taskId: expect.stringMatching(/^at_/) });
    // rule mới không đề xuất lại video đã clone
    await createCloneRule(ctx, { name: 'all', videoOnly: false }, now);
    expect(await ids(ctx, 'cloned')).toEqual(['instagram:low']);
  });

  it('API: tạo rule, xem trước, tìm theo kênh, rule sai báo 400', async () => {
    const ctx = await setup();
    const app = clonePicksRoutes(ctx, { now });
    const call = (method: string, path: string, body?: unknown) => app.request(path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    expect((await call('POST', '/clone-rules', { name: '' })).status).toBe(400);
    const created = await call('POST', '/clone-rules', { name: 'Like ≥ 1k', minLikes: 1000 });
    expect(created.status).toBe(201);
    expect(((await (await call('POST', '/clone-rules/preview', { minRatio: 3 })).json()) as { count: number }).count).toBe(2);
    const res = (await (await call('POST', '/clone-picks/search', { channels: ['youtube:UC1'] })).json()) as { picks: unknown[]; counts: Record<string, number> };
    expect(res.picks.map((p) => (p as { video: { id: string } }).video.id)).toEqual(['youtube:v1']);
    expect(res.counts.suggested).toBe(1);
    expect((await call('POST', '/clone-picks/action', { ids: [], action: 'dismiss' })).status).toBe(400);
  });
});

describe('kênh mới quét 3 tháng', () => {
  it('lần đầu có mốc 90 ngày, các lần sau không', () => {
    const ch = { id: 'instagram:nick', platform: 'instagram', handle: 'nick', url: 'https://instagram.com/nick' };
    expect(scanOptions(ch, true, NOW)).toMatchObject({ newerThan: NOW - 90 * D, resultsLimit: 30 });
    expect(scanOptions(ch, false, NOW).newerThan).toBeUndefined();
    expect(scanOptions({ ...ch, platform: 'youtube' }, true, NOW).newerThan).toBe(NOW - 90 * D);
  });
});
