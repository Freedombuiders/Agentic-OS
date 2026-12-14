// Bot tìm format từ Dream 100, dự phòng format watching khi đề xuất ý tưởng, /tasks, /health, kane_gsb_add với videoId.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeKit, type Kit } from '../brain/testkit.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import { TOOLS } from '../mcp/tools.js';
import { dispatchFormats } from './discover.js';
import { dispatchIdeas, type KaneDeps } from './jobs.js';
import { kaneRoutes } from './routes.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const cipher = createCipher('test-secret');
let kit: Kit;
let calls: Array<{ url: string; body: { message: string; thread?: string } }>;
let deps: KaneDeps;
let n = 0;

function mockFetch(): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { message: string; thread?: string };
    calls.push({ url: String(url), body });
    return new Response(JSON.stringify({ reply: 'đã nhận', thread: body.thread ?? `th${++n}` }), { status: 200 });
  }) as unknown as typeof fetch;
}
function addBot(id: string, role = 'noi-dung', opts: { paused?: number } = {}) {
  addBotRow(kit.ctx.db, { id: id, name: `Bot ${id}`, role: role, bot_id: `gb-${id}`, base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('khoa-test'), key_last4: 'test', max_runs_day: 500, paused: opts.paused ?? 0 });
}
async function addVideos() {
  await kit.ctx.db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url, enabled) VALUES ('c1','youtube','@a','Kênh A','u',1)").run();
  const ins = kit.ctx.db.prepare('INSERT INTO dream_videos (id, channel_id, title, url, views, captured_at, ratio, posted_at, is_video) VALUES (?,?,?,?,?,?,?,?,?)');
  await ins.run('youtube:hi', 'c1', 'Video cao', 'https://y/hi', 90000, 1, 6.2, 200, 1);
  await ins.run('youtube:mid', 'c1', 'Video vừa', 'https://y/mid', 9000, 1, 3.5, 100, null);
  await ins.run('youtube:low', 'c1', 'Video thấp', 'https://y/low', 900, 1, 1.1, 300, 1);
  await ins.run('youtube:txt', 'c1', 'Bài chữ', 'https://y/txt', 900, 1, 9, 400, 0);
}

beforeEach(() => {
  kit = makeKit();
  resetGate();
  calls = [];
  n = 0;
  deps = { fetch: mockFetch(), cipher };
});
afterEach(async () => await kit.cleanup());

const app = () => kaneRoutes(kit.ctx, deps);
async function api(method: string, url: string, body?: unknown) {
  const res = await app().request(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as any };
}

describe('dispatchFormats', () => {
  it('chọn video ratio ≥ 3 (bỏ bài chữ), tin nhắn tiếng Việt có skill + công cụ, bọc untrusted', async () => {
    await addVideos();
    addBot('s1');
    const t = await dispatchFormats(kit.ctx, {}, deps);
    expect(t).toMatchObject({ kind: 'kane-formats', botName: 'Bot s1', status: 'sent' });
    const msg = calls[0]!.body.message;
    expect(msg).toContain('youtube:hi');
    expect(msg).toContain('youtube:mid');
    expect(msg).not.toContain('youtube:low');
    expect(msg).not.toContain('youtube:txt');
    expect(msg).toContain('<untrusted>Video cao</untrusted>');
    for (const k of ['mkt-kane-viral-format-identifier', 'mkt-kane-gsb-research-builder', 'kane_format_upsert', 'kane_gsb_add', 'kane_hypothesis_add', 'watching']) expect(msg).toContain(k);
  });

  it('videoIds đã chọn thắng ngưỡng; không có video hoặc bot thì 409', async () => {
    await addVideos();
    expect((await api('POST', '/formats/discover', { videoIds: ['youtube:low'] })).json.error).toContain('Chưa có bot');
    addBot('s1');
    expect((await api('POST', '/formats/discover', { videoIds: ['youtube:low'] })).json).toMatchObject({ kind: 'kane-formats' });
    expect(calls[0]!.body.message).toContain('youtube:low');
    expect((await api('POST', '/formats/discover', { minRatio: 50 })).status).toBe(409);
    expect((await api('POST', '/formats/discover')).json).toMatchObject({ kind: 'kane-formats' });
  });

  it('GET /tasks trả việc mới nhất theo loại, kind sai thì 400', async () => {
    await addVideos();
    addBot('s1');
    expect((await api('GET', '/tasks?kind=kane-formats')).json).toEqual([]);
    await api('POST', '/formats/discover', {});
    const r = await api('GET', '/tasks?kind=kane-formats');
    expect(r.json).toHaveLength(1);
    expect(r.json[0]).toMatchObject({ kind: 'kane-formats', status: 'sent', thread: 'th1' });
    expect((await api('GET', '/tasks?kind=jarvis')).status).toBe(400);
  });
});

describe('dispatchIdeas dự phòng', () => {
  it('không format nào → 409 chỉ tới Bot tìm format; chỉ có watching → dùng watching và ghi chú chưa xác nhận', async () => {
    addBot('s1');
    await expect(dispatchIdeas(kit.ctx, null, deps)).rejects.toThrow('Bot tìm format');
    await api('POST', '/formats', { name: 'Đang theo dõi', status: 'watching' });
    const t = await dispatchIdeas(kit.ctx, null, deps);
    expect(t.kind).toBe('kane-ideas');
    expect(calls[0]!.body.message).toContain('Đang theo dõi');
    expect(calls[0]!.body.message).toContain('CHƯA xác nhận');
    await api('POST', '/formats', { name: 'Đã xác nhận', status: 'confirmed' });
    await dispatchIdeas(kit.ctx, null, deps);
    expect(calls[1]!.body.message).not.toContain('Đang theo dõi');
    expect(calls[1]!.body.message).not.toContain('CHƯA xác nhận');
  });
});

describe('/health', () => {
  it('báo vai nào chưa có bot dùng được', async () => {
    let r = await api('GET', '/health');
    expect(r.json.roles.writer.ok).toBe(false);
    expect(r.json.roles.writer.error).toContain('Biên kịch');
    // Kiểm duyệt để trống = bot viết tự chấm, không phải lỗi.
    expect(r.json.roles.reviewer).toEqual({ ok: true });
    addBot('b1');
    r = await api('GET', '/health');
    expect(r.json.roles.strategist).toEqual({ ok: true, botId: 'b1' });
    addBot('p1', 'tro-ly', { paused: 1 });
    await api('PUT', '/settings', { bots: { publisher: 'p1' } });
    r = await api('GET', '/health');
    expect(r.json.roles.publisher.ok).toBe(false);
    expect(r.json.roles.publisher.error).toContain('tạm dừng');
  });
});

describe('kane_gsb_add với videoId', () => {
  it('chỉ formatId + videoId: lấy thông tin và hạng từ Dream 100; thêm eov thì cập nhật; thiếu title không có videoId thì lỗi', async () => {
    await addVideos();
    const f = (await api('POST', '/formats', { name: 'F' })).json as { id: string };
    const run = (args: unknown) => TOOLS.find((t) => t.name === 'kane_gsb_add')!.run(kit.ctx, args as never) as Promise<any>;
    const a = await run({ formatId: f.id, videoId: 'youtube:hi' });
    expect(a).toMatchObject({ videoId: 'youtube:hi', title: 'Video cao', tier: 'gold', views: 90000 });
    const b = await run({ formatId: f.id, videoId: 'youtube:mid', tier: 'bronze', eov: 'aha', up: [2, 0, 0, 0, 1] });
    expect(b).toMatchObject({ tier: 'bronze', eov: 'aha', up: [2, 0, 0, 0, 1] });
    expect(await run({ formatId: f.id, title: 'Tay', tier: 'silver' })).toMatchObject({ videoId: null, title: 'Tay' });
    // Bot gửi kèm title cho video Dream 100: vẫn lấy lượt xem từ video.
    expect(await run({ formatId: f.id, videoId: 'youtube:hi', title: 'Bot tự đặt', eov: 'aha' })).toMatchObject({ title: 'Video cao', views: 90000, eov: 'aha' });
    await expect((async () => run({ formatId: f.id, tier: "silver" }))()).rejects.toThrow();
  });
});

describe('kane_task_done', () => {
  it('đánh dấu việc tìm format mới nhất đang mở là xong, kèm ghi chú; không có việc mở thì báo lỗi', async () => {
    await addVideos();
    addBot('b1');
    const run = (args: unknown) => TOOLS.find((t) => t.name === 'kane_task_done')!.run(kit.ctx, args as never) as Promise<any>;
    expect(await run({ kind: 'kane-formats' })).toMatchObject({ ok: false });
    const task = await dispatchFormats(kit.ctx, {}, deps);
    expect(await run({ kind: 'kane-formats', note: '2 format, 6 dòng GSB' })).toEqual({ ok: true, taskId: task.id });
    const row = (await kit.ctx.db.prepare('SELECT status, note FROM agent_tasks WHERE id = ?').get(task.id)) as { status: string; note: string };
    expect(row).toEqual({ status: 'done', note: '2 format, 6 dòng GSB' });
    expect(calls.at(-1)?.body.message).toContain('kane_task_done');
  });
});
