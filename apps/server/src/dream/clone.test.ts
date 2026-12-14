import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import { dispatchAgentTask, listLatestAgentTasks } from '../agent-tasks/service.js';
import { buildCloneMessage, getCloneBot, setCloneBot } from './clone.js';
import { cloneRoutes } from './clone-routes.js';
import { getDreamService } from './service.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';
import { waitBotRuns } from '../bots/store.js';
import { corePgOf } from '../pg/core.js';

const cipher = createCipher('test-secret');
const KEY = 'secret-key-1234';
const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

async function setup() {
  const ctx = { db: openDb(':memory:'), dataDir: '/tmp', log: () => {} };
  addBotRow(ctx.db, { id: 'b1', name: 'Bot Video', role: 'noi-dung', bot_id: 'gb-1', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt(KEY) });
  await ctx.db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url) VALUES ('youtube:UC1','youtube','@kenh','Kênh Gốc','https://youtube.com/@kenh')").run();
  await ctx.db.prepare("INSERT INTO dream_videos (id, channel_id, title, url, posted_at, views, likes, comments, captured_at, ratio) VALUES ('youtube:v1','youtube:UC1','Video hay','https://youtube.com/watch?v=v1',1700000000000,50000,1000,50,1700000000000,8.5)").run();
  return ctx;
}
const input = (message = 'xin chào') => ({ kind: 'dream-clone' as const, subjectId: 'youtube:v1', botId: 'b1', note: 'giọng vui', message });
const send = (res: () => Response) => ({ fetch: (async () => res()) as typeof fetch, cipher });

beforeEach(() => resetGate());

describe('dispatchAgentTask', () => {
  it('202 working → sent, lưu luồng', async () => {
    const ctx = await setup();
    const t = await dispatchAgentTask(ctx, input(), send(() => j({ thread: 'th-1', status: 'working' }, 202)));
    expect(t).toMatchObject({ status: 'sent', thread: 'th-1', botName: 'Bot Video', genbotBotId: 'gb-1', note: 'giọng vui', error: null });
    expect(JSON.stringify(t)).not.toContain(KEY);
    await waitBotRuns();
    expect(await (await corePgOf(ctx.db)).selectFrom('bot_runs').selectAll().execute()).toHaveLength(1);
  });
  it('200 reply → sent', async () => {
    const t = await dispatchAgentTask(await setup(), input(), send(() => j({ reply: 'ok', thread: 'th-2' })));
    expect(t).toMatchObject({ status: 'sent', thread: 'th-2' });
  });
  it('needs_approval', async () => {
    const t = await dispatchAgentTask(await setup(), input(), send(() => j({ thread: 'th-3', status: 'needs_approval' }, 202)));
    expect(t).toMatchObject({ status: 'needs_approval', thread: 'th-3' });
  });
  it('lỗi gửi vẫn được lưu', async () => {
    const ctx = await setup();
    const t = await dispatchAgentTask(ctx, input(), send(() => j({ error: 'x' }, 502)));
    expect(t).toMatchObject({ status: 'error', thread: null });
    expect(t.error).toContain('GenBot');
    expect(await ctx.db.prepare('SELECT COUNT(*) n FROM agent_tasks').get()).toEqual({ n: 1 });
  });
  it('bot tạm dừng bị từ chối', async () => {
    const ctx = await setup();
    patchAllBots(ctx.db, { paused: 1 });
    await expect(dispatchAgentTask(ctx, input(), send(() => j({})))).rejects.toThrow('tạm dừng');
  });
});

describe('xong khi có nội dung trong Kho nội dung', () => {
  it('refresh đánh dấu done; kho trống không lỗi', async () => {
    const ctx = await setup();
    expect(await listLatestAgentTasks(ctx, 'dream-clone')).toEqual([]);
    const t = await dispatchAgentTask(ctx, input(), send(() => j({ thread: 'th', status: 'working' }, 202)));
    expect((await listLatestAgentTasks(ctx, 'dream-clone'))[0]!.status).toBe('sent');
    const at = new Date(Date.now() + 1000).toISOString();
    await ctx.db.prepare("INSERT INTO mkt_content (id, title, source_json, created_by, created_at, updated_at) VALUES ('c_old','Cũ',?, 'bot','2000-01-01T00:00:00.000Z','2000-01-01T00:00:00.000Z')").run(JSON.stringify({ kind: 'dream-video', ref: 'youtube:v1' }));
    expect((await listLatestAgentTasks(ctx, 'dream-clone'))[0]!.status).toBe('sent');
    await ctx.db.prepare("INSERT INTO mkt_content (id, title, source_json, created_by, created_at, updated_at) VALUES ('c_new','Mới',?, 'bot',?,?)").run(JSON.stringify({ kind: 'dream-video', ref: 'youtube:v1' }), at, at);
    const [d] = await listLatestAgentTasks(ctx, 'dream-clone');
    expect(d).toMatchObject({ id: t.id, status: 'done', contentId: 'c_new' });
  });
});

describe('bot làm video', () => {
  it('setCloneBot bật Acts as me', async () => {
    const ctx = await setup();
    const calls: string[] = [];
    const f = (async (u: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${u} ${init?.body ?? ''}`.trim());
      return j({ actsAsOwner: true });
    }) as unknown as typeof fetch;
    const r = await setCloneBot(ctx, 'b1', { fetch: f, ui: 'http://127.0.0.1:8799' });
    expect(r).toMatchObject({ botId: 'b1', genbotBotId: 'gb-1', actsAsOwner: true });
    expect(calls).toContain('POST http://127.0.0.1:8799/api/bots/gb-1/bot-api/acts-as-owner {"enabled":true}');
    expect((await getCloneBot(ctx, { fetch: f, ui: 'http://127.0.0.1:8799' })).actsAsOwner).toBe(true);
    await expect(setCloneBot(ctx, 'nope', { ui: null })).rejects.toThrow();
  });
  it('GenBot tắt: vẫn lưu, actsAsOwner null', async () => {
    const ctx = await setup();
    expect(await setCloneBot(ctx, 'b1', { ui: null })).toMatchObject({ botId: 'b1', actsAsOwner: null });
    expect((await getCloneBot(ctx, { ui: null })).botName).toBe('Bot Video');
  });
});

describe('lời giao việc', () => {
  it('có link video, id và ghi chú của chủ', async () => {
    const ctx = await setup();
    const v = (await getDreamService(ctx).getVideo('youtube:v1'))!;
    const m = await buildCloneMessage(ctx, v, 'đừng dài quá');
    expect(m).toContain('https://youtube.com/watch?v=v1');
    expect(m).toContain('Yêu cầu thêm của anh Hoàng: đừng dài quá');
    expect(m).toContain('ref:"youtube:v1"');
    expect(m.length).toBeLessThan(3500);
    expect(v.kind).toBe('video');
    expect(m).toContain('re-short');
  });

  it('bài viết LinkedIn: viết lại bài theo brand, format ảnh, bot viết bài dùng chung bot video khi chưa chọn', async () => {
    const ctx = await setup();
    await ctx.db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url) VALUES ('linkedin:in/a','linkedin','in/a','Tác giả','https://www.linkedin.com/in/a/')").run();
    await ctx.db.prepare("INSERT INTO dream_videos (id, channel_id, title, url, thumbnail, captured_at, platform, is_video) VALUES ('linkedin:1','linkedin:in/a','Đừng ngạc nhiên','https://www.linkedin.com/feed/update/urn:li:activity:1/','https://media.licdn.com/x.jpg',1,'linkedin',0)").run();
    const p = (await getDreamService(ctx).getVideo('linkedin:1'))!;
    expect(p.kind).toBe('post');
    const m = await buildCloneMessage(ctx, p, '');
    expect(m).toContain('clone BÀI VIẾT');
    expect(m).toContain('re-post');
    expect(m).toContain('format "anh"');
    expect(m).not.toContain('re-short');
    await setCloneBot(ctx, 'b1', { ui: null });
    expect((await getCloneBot(ctx, { ui: null }, 'post')).botId).toBe('b1');
  });
});

describe('route', () => {
  it('400 khi chưa chọn bot; 404 video lạ; 201 khi gửi lỗi vẫn có task', async () => {
    const ctx = await setup();
    const app = cloneRoutes(ctx, { ui: null, fetch: (async () => j({ error: 'x' }, 502)) as typeof fetch });
    const post = (id: string) => app.request(`/videos/${encodeURIComponent(id)}/clone`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ note: '' }) });
    const r1 = await post('youtube:v1');
    expect(r1.status).toBe(400);
    expect((await r1.json() as { error: string }).error).toBe('Chưa chọn bot làm video. Chọn bot ở hộp Clone video.');
    await setCloneBot(ctx, 'b1', { ui: null });
    expect((await post('khong-co')).status).toBe(404);
    const r2 = await post('youtube:v1');
    expect(r2.status).toBe(201);
    expect((await r2.json() as { task: { status: string } }).task.status).toBe('error');
    const list = (await (await app.request('/clone-tasks')).json()) as { tasks: unknown[] };
    expect(list.tasks).toHaveLength(1);
  });
});
