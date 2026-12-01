// "Giao bot làm video": the task a bot gets from a model video, and the route that creates it.
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { errorBody, handleError } from '../../../src/api/errors.js';
import { testLog } from '../../../src/shared/test-kit.js';
import dream from './index.js';
import { remakeModel, remakePrompt } from './remake.js';
import { addVideo, makeDreamKit, type DreamKit } from './test-kit.js';

let kit: DreamKit;
let created: Array<{ agentId?: string; title?: string; prompt: string; meta?: Record<string, unknown> }>;
let app: Hono;

const NETWORK_TITLE = 'TIEU-DE-TU-MANG-KHONG-DUOC-VAO-PROMPT';

beforeEach(() => {
  kit = makeDreamKit();
  created = [];
  kit.ctx.tasks = { ...kit.ctx.tasks, create: (input) => { created.push(input); return { id: 41 + created.length } as never; } };
  kit.ctx.agents.usable = (id: string) => id === 'main';
  const db = kit.ctx.db;
  db.prepare(`INSERT INTO dream_channels (id, platform, url, handle, folder_id, note_path, status, created_at) VALUES ('c1', 'tiktok', 'https://www.tiktok.com/@kallaway', 'kallaway', 'cong-ty-b', 'dream-100/kenh/kallaway.md', 'active', 1)`).run();
  db.prepare(`INSERT INTO dream_tracked (id, channel_id, native_id, url, title, posted_at, views, likes, comments, ratio, median_views, picked_day, first_seen_at)
              VALUES ('t1', 'c1', '73', 'https://www.tiktok.com/@kallaway/video/73', ?, 1, 15200000, 900000, 4000, 179.7, 84600, '2026-12-01', 1)`).run(NETWORK_TITLE);
  app = new Hono();
  app.onError(handleError(testLog));
  app.notFound((c) => c.json(errorBody('not_found', 'x'), 404));
  dream.routes!(app, kit.ctx);
});
afterEach(() => kit.cleanup());

const post = async (body: unknown) => {
  const res = await app.request('/remake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
};

describe('remake prompt', () => {
  it('an outlier: link, numbers, the steps, and never the title from the network', () => {
    const m = remakeModel(kit.ctx, { outlierId: 't1' });
    const p = remakePrompt(m, 'Làm bản cho chủ shop, 45 giây');
    expect(p).toContain('Video mẫu: https://www.tiktok.com/@kallaway/video/73');
    expect(p).toContain('gấp 179,7 lần trung vị của kênh');
    expect(p).toContain('Lời dặn của chủ: Làm bản cho chủ shop, 45 giây');
    expect(p).toContain('chưa được mổ xẻ');
    expect(p).toContain('Google Flow');
    expect(p).toContain('Không đăng bài');
    expect(p).not.toContain(NETWORK_TITLE);
  });

  it('an analysed video brings its labels and note', () => {
    addVideo(kit, 'v1', { url: 'https://www.youtube.com/shorts/abc', platform: 'youtube', title: NETWORK_TITLE, mo_dau: 'cau-hoi', cau_truc: 'danh-sach', cuts_per_min: 19.4, note_path: 'dream-100/video/v1.md' });
    const p = remakePrompt(remakeModel(kit.ctx, { videoId: 'v1' }), null);
    expect(p).toContain('Dream 100 đã mổ xẻ:');
    expect(p).toContain('Nhịp cắt khoảng 19,4 lần/phút');
    expect(p).toContain('[[dream-100/video/v1.md]]');
    expect(p).not.toContain(NETWORK_TITLE);
  });
});

describe('POST /remake', () => {
  it('creates a task for the chosen bot', async () => {
    const r = await post({ outlierId: 't1', agentId: 'main', note: '  ngắn   gọn ' });
    expect(r.status).toBe(201);
    expect(r.json).toEqual({ taskId: 42, agent: { id: 'main', name: 'Main' } });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ agentId: 'main', title: 'Dream 100: làm lại video mẫu của kallaway', meta: { dreamRemake: { outlierId: 't1', videoId: null, url: 'https://www.tiktok.com/@kallaway/video/73' } } });
    expect(created[0].prompt).toContain('Lời dặn của chủ: ngắn gọn');
  });

  it('refuses without a bot, an unknown bot, or an unknown video', async () => {
    expect((await post({ outlierId: 't1' })).status).toBe(400);
    expect((await post({ outlierId: 't1', agentId: 'khong-co' })).status).toBe(400);
    expect((await post({ outlierId: 'nope', agentId: 'main' })).status).toBe(404);
    expect((await post({ agentId: 'main' })).status).toBe(400);
    expect(created).toHaveLength(0);
  });
});

describe('GET /feed', () => {
  it('lists tracked videos by ratio with covers (YouTube from the id), filters, and the numbers on top', async () => {
    const db = kit.ctx.db;
    const now = Date.now();
    db.prepare(`INSERT INTO dream_channels (id, platform, url, handle, folder_id, status, created_at) VALUES ('c2', 'youtube', 'https://www.youtube.com/@starterstory', 'starterstory', 'cong-ty-b', 'active', 1)`).run();
    db.prepare(`UPDATE dream_tracked SET posted_at = ?, first_seen_at = ?, thumbnail = 'https://p16.tiktokcdn.com/a.jpg' WHERE id = 't1'`).run(now - 43_200_000, now);
    db.prepare(`INSERT INTO dream_tracked (id, channel_id, native_id, url, title, posted_at, views, ratio, median_views, first_seen_at) VALUES
      ('t2', 'c2', 'abcDEF12345', 'https://www.youtube.com/watch?v=abcDEF12345', '1 Playbook', ?, 49271, 9.5, 5169, ?),
      ('t3', 'c2', 'zzzzzzzzzzz', 'https://www.youtube.com/watch?v=zzzzzzzzzzz', 'Bình thường', ?, 5000, 1, 5000, ?)`).run(now - 2 * 86_400_000, now, now - 3 * 86_400_000, now);
    const get = async (q: string) => (await app.request(`/feed${q}`)).json() as Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const all = await get('');
    expect(all.items.map((i: { id: string }) => i.id)).toEqual(['t1', 't2']);
    expect(all.items[0].thumbnail).toBe('https://p16.tiktokcdn.com/a.jpg');
    expect(all.items[1].thumbnail).toBe('https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg');
    expect(all.kpis).toMatchObject({ channels: 2, new24h: 3, outliers7d: 2, strong7d: 2, spentUsd: 0 });
    expect((await get('?minRatio=0')).items).toHaveLength(3);
    expect((await get('?platform=youtube&minRatio=0&sort=views')).items.map((i: { id: string }) => i.id)).toEqual(['t2', 't3']);
    expect((await get('?q=playbook')).items.map((i: { id: string }) => i.id)).toEqual(['t2']);
    expect((await get('?days=1&minRatio=0')).items.map((i: { id: string }) => i.id)).toEqual(['t1']);
  });
});

describe('Douyin links', () => {
  it('keeps /user/<sec_user_id> as the channel and recognises the platform', async () => {
    const { parseChannel } = await import('./channels.js');
    expect(parseChannel('https://www.douyin.com/user/MS4wLjABAAAAabcdef123?from_tab_name=main')).toEqual({ platform: 'douyin', url: 'https://douyin.com/user/MS4wLjABAAAAabcdef123', handle: 'MS4wLjABAAAAabcdef123' });
  });
});

describe('pick rules in the scan settings', () => {
  it('saves and returns minimum views, minimum engagement and the daily cap; refuses nonsense', async () => {
    const put = async (body: unknown) => app.request('/scan/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const ok = await put({ minViews: 5000, minEngagementPct: 2.5, maxPerDay: 5 });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as any).settings).toMatchObject({ threshold: 3, minViews: 5000, minEngagementPct: 2.5, maxPerDay: 5 }); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect((await put({ minEngagementPct: 150 })).status).toBe(400);
    expect((await put({ maxPerDay: 0 })).status).toBe(400);
  });
});
