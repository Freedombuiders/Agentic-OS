// Kho nội dung Kane: format, ý tưởng, giao việc GenBot, luật chuyển cột, URL đã đăng, xếp hạng, tương thích Dream, skill, lịch.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { KANE_BRAIN_DIR, dreamIdeaSchema, kaneBoardSchema, kaneFormatSchema, kaneIdeaSchema, kaneJobSchema, type KaneSettings } from '@aios/shared';
import { makeKit, type Kit } from '../brain/testkit.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import { getIdea as dreamGetIdea, listIdeas as dreamListIdeas } from '../dream/library.js';
import { TOOLS, toolList } from '../mcp/tools.js';
import { systemMap } from '../mcp/system-map.js';
import type { KaneDeps } from './jobs.js';
import { applyBotUpdate, defaultSchedule, getJob, setPublication } from './jobs.js';
import { kaneRoutes } from './routes.js';
import { seedKaneSkills } from './skills.js';
import { tickKane } from './feature.js';
import { getKaneSettings, setKaneSettings } from './store.js';
import { CH, DISPATCH_CHANNELS, seedBrand, setProfile } from './kane.testkit.js';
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

function addBot(id: string, role = 'noi-dung', opts: { key?: boolean; paused?: number } = {}) {
  addBotRow(kit.ctx.db, { id: id, name: `Bot ${id}`, role: role, bot_id: `gb-${id}`, base_url: 'http://127.0.0.1:8800', key_cipher: opts.key === false ? null : cipher.encrypt('khoa-test'), key_last4: 'test', max_runs_day: 500, paused: opts.paused ?? 0 });
}

beforeEach(async () => {
  kit = makeKit();
  resetGate();
  calls = [];
  n = 0;
  deps = { fetch: mockFetch(), cipher };
  await seedBrand(kit.ctx);
});
afterEach(async () => await kit.cleanup());

const app = () => kaneRoutes(kit.ctx, deps);
async function api(method: string, url: string, body?: unknown) {
  const res = await app().request(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as any };
}

async function newFormat(over: Record<string, unknown> = {}) {
  const r = await api('POST', '/formats', { name: 'Jenga tension', status: 'confirmed', media: 'short', ...over });
  expect(r.status).toBe(201);
  return r.json as { id: string; name: string };
}
async function newIdea(over: Record<string, unknown> = {}) {
  const r = await api('POST', '/ideas', { title: 'Ý tưởng thử', ...over });
  expect(r.status).toBe(201);
  return r.json as { id: number };
}
const DISPATCH = { steps: { write: true, review: true, video: true }, videoMode: 'studio', after: 'review', brandId: 'brand-1', channelIds: DISPATCH_CHANNELS };

async function dispatchOne(over: Record<string, unknown> = {}, ideaOver: Record<string, unknown> = {}) {
  const f = await newFormat();
  const idea = await newIdea({ formatId: f.id, ...ideaOver });
  const r = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], ...DISPATCH, ...over });
  expect(r.json.errors).toEqual([]);
  return { f, idea, job: r.json.jobs[0] as { id: string } };
}

describe('format', () => {
  it('CRUD, PATCH chỉ đổi trường được gửi, tính lại ngưỡng từ bảng GSB', async () => {
    const f = await newFormat({ notes: 'ghi chú', repeatCount: 6 });
    expect(kaneFormatSchema.safeParse((await api('GET', '/formats')).json[0]).success).toBe(true);

    const p = await api('PATCH', `/formats/${f.id}`, { name: 'Jenga mới' });
    expect(p.json).toMatchObject({ name: 'Jenga mới', notes: 'ghi chú', repeatCount: 6, status: 'confirmed' });

    for (const [views, tier] of [[1000, 'bronze'], [1000, 'silver'], [8000, 'gold']] as const) {
      expect((await api('POST', `/formats/${f.id}/gsb`, { title: `v${views}`, views, tier })).status).toBe(201);
    }
    const rec = await api('POST', `/formats/${f.id}/recompute`);
    expect(rec.json).toMatchObject({ baselineViews: 1000, goldThreshold: 5000, bronzeThreshold: 1000, gsbCount: { gold: 1, silver: 1, bronze: 1 } });

    const detail = await api('GET', `/formats/${f.id}`);
    expect(detail.json.gsb).toHaveLength(3);
    expect(detail.json.gsb[0].tier).toBe('gold');

    const h1 = await api('POST', `/formats/${f.id}/hypotheses`, { text: 'Hook số tốt hơn' });
    const h2 = await api('POST', `/formats/${f.id}/hypotheses`, { text: 'Cắt nhanh tốt hơn' });
    expect([h1.json.code, h2.json.code]).toEqual(['H1', 'H2']);
    expect((await api('PATCH', `/hypotheses/${h1.json.id}`, { status: 'dang-thu' })).json).toMatchObject({ status: 'dang-thu', text: 'Hook số tốt hơn' });

    expect((await api('DELETE', `/formats/${f.id}`)).json).toEqual({ ok: true });
    expect((await api('GET', `/formats/${f.id}`)).status).toBe(404);
  });

  it('tính lại khi chưa có số liệu báo lỗi tiếng Việt; GSB từ video Dream 100 tự xếp hạng theo ratio', async () => {
    const f = await newFormat();
    const bad = await api('POST', `/formats/${f.id}/recompute`);
    expect(bad.status).toBe(400);
    expect(bad.json.error).toContain('Gold/Silver/Bronze');

    await kit.ctx.db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url, enabled) VALUES ('c1','youtube','@a','Kênh A','u',1)").run();
    await kit.ctx.db.prepare("INSERT INTO dream_videos (id, channel_id, title, url, views, captured_at, ratio) VALUES ('youtube:a','c1','Video A','https://y/a',9000,1,6.2)").run();
    const g = await api('POST', '/gsb/from-video', { videoId: 'youtube:a', formatId: f.id });
    expect(g.json).toMatchObject({ tier: 'gold', views: 9000, videoId: 'youtube:a' });
    expect((await api('POST', '/gsb/from-video', { videoId: 'youtube:zz', formatId: f.id })).status).toBe(404);
    expect((await api('PATCH', `/gsb/${g.json.id}`, { tier: 'silver' })).json).toMatchObject({ tier: 'silver', views: 9000 });
    expect((await api('DELETE', `/gsb/${g.json.id}`)).json).toEqual({ ok: true });
  });
});

describe('ý tưởng', () => {
  it('mở rộng dream_ideas: tạo, PATCH giữ trường không gửi, sắp theo hạng (chưa chấm cuối)', async () => {
    const f = await newFormat();
    const a = await newIdea({ title: 'A', rank: 3, formatId: f.id, eov: 'aha', angle: 'money', lastDab: 'Chốt A', media: 'short' });
    const b = await newIdea({ title: 'B', rank: 1 });
    const c = await newIdea({ title: 'C' });
    const p = await api('PATCH', `/ideas/${a.id}`, { hypothesis: 'H2' });
    expect(p.json).toMatchObject({ hypothesis: 'H2', eov: 'aha', rank: 3, lastDab: 'Chốt A', formatName: 'Jenga tension', formatStatus: 'confirmed' });
    expect(kaneIdeaSchema.safeParse(p.json).success).toBe(true);

    const list = await api('GET', '/ideas');
    expect(list.json.map((i: { id: number }) => i.id)).toEqual([b.id, a.id, c.id]);
    expect((await api('GET', `/ideas?formatId=${f.id}`)).json).toHaveLength(1);
    expect((await api('GET', '/ideas?status=assigned')).json).toHaveLength(0);
    expect((await api('PATCH', `/ideas/${a.id}`, { rank: 9 })).status).toBe(400);
    expect((await api('POST', '/ideas', { title: 'X', formatId: 'kf_khong' })).status).toBe(404);
  });

  it('idea của video đã có thì bù thông tin thay vì trùng', async () => {
    await kit.ctx.db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url, enabled) VALUES ('c1','youtube','@a','Kênh A','u',1)").run();
    await kit.ctx.db.prepare("INSERT INTO dream_videos (id, channel_id, title, url, views, captured_at) VALUES ('youtube:a','c1','Video A','https://y/a',9000,1)").run();
    await kit.ctx.db.prepare("INSERT INTO dream_ideas (video_id, title, summary, status, source, created_at, updated_at) VALUES ('youtube:a','Từ Dream','tóm tắt','inbox','auto',1,1)").run();
    const r = await api('POST', '/ideas', { title: 'Khác', videoId: 'youtube:a', eov: 'curiosity' });
    expect(r.json).toMatchObject({ title: 'Từ Dream', eov: 'curiosity', video: { id: 'youtube:a', channelName: 'Kênh A' } });
    expect((await api('GET', '/ideas')).json).toHaveLength(1);
  });

  it('API Dream cũ vẫn đọc được hàng assigned / source bot', async () => {
    const f = await newFormat();
    const idea = await newIdea({ formatId: f.id });
    await kit.ctx.db.prepare("UPDATE dream_ideas SET status='assigned', source='bot' WHERE id=?").run(idea.id);
    await newIdea({ title: 'Inbox thường' });
    const shortlist = await dreamListIdeas(kit.ctx, 'shortlist', 'newest');
    const inbox = await dreamListIdeas(kit.ctx, 'inbox', 'newest');
    expect(inbox.ideas).toHaveLength(1);
    expect(shortlist.ideas).toHaveLength(0);
    for (const i of inbox.ideas) expect(dreamIdeaSchema.safeParse(i).success).toBe(true);
    const got = (await dreamGetIdea(kit.ctx, idea.id))!;
    expect(got).toMatchObject({ status: 'shortlist', source: 'auto' });
    expect(dreamIdeaSchema.safeParse(got).success).toBe(true);
    expect(Object.keys(inbox.counts).sort()).toEqual(['discarded', 'inbox', 'shortlist']);
  });
});

describe('giao việc cho GenBot', () => {
  it('tạo việc working, ý tưởng thành assigned, gửi kane-produce cho bot nội dung', async () => {
    addBot('w1');
    const f = await newFormat({ skill: 'mkt-kane-reels-untold-stories' });
    const idea = await newIdea({ formatId: f.id, eov: 'aha', angle: 'time', lastDab: 'Chốt', hypothesis: 'H1', summary: 'Tóm tắt ý' });
    const r = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], ...DISPATCH });
    expect(r.status).toBe(200);
    expect(r.json.errors).toEqual([]);
    const job = r.json.jobs[0];
    expect(kaneJobSchema.safeParse(job).success).toBe(true);
    expect(job).toMatchObject({ stage: 'working', skill: 'mkt-kane-reels-untold-stories', media: 'short', brandId: 'brand-1', channelIds: DISPATCH_CHANNELS, platforms: ['youtube', 'facebook'], botName: 'Bot w1', steps: { write: 'todo', review: 'todo', video: 'todo' }, formatName: 'Jenga tension' });
    expect(job.agentTaskId).toBeTruthy();
    expect((await api('GET', '/ideas?status=assigned')).json.map((i: { id: number }) => i.id)).toEqual([idea.id]);

    expect(calls).toHaveLength(1);
    const msg = calls[0]!.body.message;
    expect(msg).toContain(job.id);
    expect(msg).toContain('kane_guide');
    expect(msg).toContain('kane_job_get');
    expect(msg).toContain('job_bundle_get');
    expect(msg).toContain('kane_variant_set');
    expect(msg).not.toContain('marketing_workspace');
    expect(msg).toContain(`${KANE_BRAIN_DIR}/mkt-kane-reels-untold-stories/SKILL.md`);
    expect(msg).toContain('kane_job_update');
    expect(msg).toContain('KHÔNG dựng video');
    const task = (await kit.ctx.db.prepare('SELECT kind, subject_id FROM agent_tasks').get()) as { kind: string; subject_id: string };
    expect(task).toEqual({ kind: 'kane-produce', subject_id: job.id });

    const board = await api('GET', '/board');
    expect(kaneBoardSchema.safeParse(board.json).success).toBe(true);
    expect(board.json.jobs).toHaveLength(1);
  });

  it('chọn skill theo loại nội dung khi format không có skill; bài viết không có bước video', async () => {
    addBot('w1');
    const f = await newFormat({ media: 'post' });
    const idea = await newIdea({ formatId: f.id });
    const r = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], ...DISPATCH });
    expect(r.json.jobs[0]).toMatchObject({ skill: 'mkt-kane-fb-post-golden-triangle', media: 'post', videoMode: 'none', steps: { video: 'off' } });
  });

  it('không có bot dùng được: errors[] tiếng Việt, không tạo việc, ý tưởng giữ nguyên', async () => {
    const idea = await newIdea();
    const r = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], ...DISPATCH });
    expect(r.status).toBe(200);
    expect(r.json.jobs).toEqual([]);
    expect(r.json.errors[0]).toContain('Chưa có bot');
    addBot('k1', 'noi-dung', { key: false });
    expect((await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], ...DISPATCH })).json.errors[0]).toContain('Chưa có bot');
    expect((await api('GET', '/ideas?status=assigned')).json).toHaveLength(0);
    expect(await kit.ctx.db.prepare('SELECT COUNT(*) n FROM kane_jobs').get()).toEqual({ n: 0 });
  });

  it('lỗi từng ý tưởng không làm hỏng cả lô; bot theo vai ưu tiên hơn bot nội dung', async () => {
    addBot('w1');
    addBot('w2');
    const s = await api('PUT', '/settings', { ...getKaneSettings(kit.ctx), bots: { writer: 'w2', reviewer: null, strategist: null, publisher: null } });
    expect(s.status).toBe(200);
    expect((await api('PUT', '/settings', { bots: { writer: 'khong-co' } })).status).toBe(404);
    const idea = await newIdea();
    const r = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id, 99999], ...DISPATCH });
    expect(r.json.jobs).toHaveLength(1);
    expect(r.json.jobs[0].botName).toBe('Bot w2');
    expect(r.json.errors).toHaveLength(1);
    expect(r.json.errors[0]).toContain('99999');
  });

  it('GenBot trả lỗi: việc không được tạo, báo trong errors', async () => {
    addBot('w1');
    deps = { cipher, fetch: (async () => new Response('{}', { status: 502 })) as unknown as typeof fetch };
    const idea = await newIdea();
    const r = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], ...DISPATCH });
    expect(r.json.jobs).toEqual([]);
    expect(r.json.errors[0]).toContain('GenBot');
    expect(await kit.ctx.db.prepare('SELECT COUNT(*) n FROM kane_jobs').get()).toEqual({ n: 0 });
  });
});

const setSettings = (over: Partial<KaneSettings>) => setKaneSettings(kit.ctx, { ...getKaneSettings(kit.ctx), ...over });
const score = (total: number, extra: object = {}) => ({ total, drivers: { first3s: 4, generalist: 4, connection: 4, tension: 3, cleverness: 4, novelty: 3, eov: 4, cta: 5 }, mix: { feelings: 40, facts: 30, fun: 30 }, fixes: ['Mở bằng con số'], ...extra });

describe('luật chuyển cột', () => {
  it('viết xong rồi bot viết tự chấm đạt điểm, finished → review (after=review)', async () => {
    addBot('w1');
    const { job } = await dispatchOne({ steps: { write: true, review: true, video: false } });
    let j = await applyBotUpdate(kit.ctx, { id: job.id, script: '# Kịch bản', step: 'write', stepState: 'done' }, deps);
    expect(j).toMatchObject({ stage: 'working', script: '# Kịch bản', steps: { write: 'done', review: 'todo', video: 'off' } });
    j = await applyBotUpdate(kit.ctx, { id: job.id, step: 'review', stepState: 'done', score: score(85), finished: true }, deps);
    expect(j.stage).toBe('review');
    expect(j.score).toMatchObject({ total: 85, rewrites: 0 });
    expect(j.steps).toMatchObject({ write: 'done', review: 'done' });
    expect(j.events.some((e) => e.text.includes('Chờ duyệt'))).toBe(true);
  });

  it('bot Kiểm duyệt riêng: viết xong → giao kane-review; điểm thấp → bot viết nhận lời nhắn viết lại; hết lượt → review kèm cờ', async () => {
    addBot('w1');
    addBot('r1', 'cskh');
    setSettings({ bots: { writer: 'w1', reviewer: 'r1', strategist: null, publisher: null }, maxRewrites: 1, reviewMinScore: 70 });
    const { job } = await dispatchOne({ steps: { write: true, review: true, video: false } });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body.message).toContain('bot Kiểm duyệt riêng');

    let j = await applyBotUpdate(kit.ctx, { id: job.id, script: 'v1', step: 'write', stepState: 'done' }, deps);
    expect(j.steps.review).toBe('doing');
    expect(calls).toHaveLength(2);
    expect(calls[1]!.url).toContain('gb-r1');
    expect(calls[1]!.body.message).toContain('mkt-kane-gold-comparison-reviewer');
    expect((await kit.ctx.db.prepare("SELECT kind FROM agent_tasks ORDER BY rowid").all()).map((r: any) => r.kind)).toEqual(['kane-produce', 'kane-review']);

    j = await applyBotUpdate(kit.ctx, { id: job.id, step: 'review', stepState: 'done', score: score(50, { fixes: ['Sửa hook'] }) }, deps);
    expect(j.stage).toBe('working');
    expect(j.steps).toMatchObject({ write: 'doing', review: 'todo' });
    expect(j.score?.rewrites).toBe(1);
    const rewrite = calls[2]!;
    expect(rewrite.url).toContain('gb-w1');
    expect(rewrite.body.thread).toBe('th1');
    expect(rewrite.body.message).toContain('Sửa hook');

    await applyBotUpdate(kit.ctx, { id: job.id, script: 'v2', step: 'write', stepState: 'done' }, deps);
    j = await applyBotUpdate(kit.ctx, { id: job.id, step: 'review', stepState: 'done', score: score(55) }, deps);
    expect(j.stage).toBe('review');
    expect(j.events.some((e) => e.text.includes('CỜ ĐIỂM THẤP'))).toBe(true);
    expect(j.score?.rewrites).toBe(1);
  });

  it('after=auto: chỉ approved + tự giao kane-publish khi autoPublish bật, điểm ≥ autoMinScore và format confirmed', async () => {
    addBot('w1');
    addBot('p1', 'tro-ly');
    setSettings({ autoPublish: true, autoMinScore: 80, bots: { writer: 'w1', reviewer: null, strategist: null, publisher: 'p1' } });
    const base = { steps: { write: true, review: true, video: false }, after: 'auto' };

    const a = await dispatchOne(base);
    const ja = await applyBotUpdate(kit.ctx, { id: a.job.id, script: '# KB', step: 'review', stepState: 'done', score: score(90), finished: true }, deps);
    expect(ja.stage).toBe('approved');
    expect(ja.scheduledAt).toBeTruthy();
    expect(ja.publications.map((p) => p.platform)).toEqual(['youtube', 'facebook']);
    expect(ja.approval).toMatchObject({ auto: true, by: 'tự động' });
    expect(calls.at(-1)!.url).toContain('gb-p1');
    expect(calls.at(-1)!.body.message).toContain('kane_publication_set');
    expect(await kit.ctx.db.prepare("SELECT kind FROM agent_tasks WHERE kind='kane-publish'").all()).toHaveLength(1);

    // điểm 75 < 80
    const b = await dispatchOne(base);
    expect((await applyBotUpdate(kit.ctx, { id: b.job.id, script: '# KB', step: 'review', stepState: 'done', score: score(75), finished: true }, deps)).stage).toBe('review');

    // format không phải confirmed
    const f = await newFormat({ status: 'watching', name: 'Đang theo dõi' });
    const idea = await newIdea({ formatId: f.id });
    const rc = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], ...DISPATCH, ...base });
    expect((await applyBotUpdate(kit.ctx, { id: rc.json.jobs[0].id, script: '# KB', step: 'review', stepState: 'done', score: score(95), finished: true }, deps)).stage).toBe('review');

    // autoPublish tắt
    setSettings({ autoPublish: false });
    const d = await dispatchOne(base);
    expect((await applyBotUpdate(kit.ctx, { id: d.job.id, script: '# KB', step: 'review', stepState: 'done', score: score(99), finished: true }, deps)).stage).toBe('review');
  });

  it('duyệt tay: approve chỉ từ review, đặt giờ mặc định; redo nhắn lại luồng bot và về working', async () => {
    addBot('w1');
    setSettings({ publishTime: '19:00' });
    const { job } = await dispatchOne({ steps: { write: true, review: false, video: false } });
    expect((await api('POST', `/jobs/${job.id}/approve`)).status).toBe(409);
    await applyBotUpdate(kit.ctx, { id: job.id, script: 'x', step: 'write', stepState: 'done' }, deps);
    expect((await getJob(kit.ctx, job.id)).stage).toBe('review');

    const redo = await api('POST', `/jobs/${job.id}/redo`, { message: 'Ngắn hơn 20 giây' });
    expect(redo.json).toMatchObject({ stage: 'working', steps: { write: 'doing' } });
    expect(calls.at(-1)!.body.message).toContain('Ngắn hơn 20 giây');
    expect(calls.at(-1)!.body.thread).toBe('th1');
    expect((await api('POST', `/jobs/${job.id}/redo`, { message: '' })).status).toBe(400);

    await applyBotUpdate(kit.ctx, { id: job.id, finished: true }, deps);
    const ap = await api('POST', `/jobs/${job.id}/approve`);
    expect(ap.json.stage).toBe('approved');
    expect(new Date(ap.json.scheduledAt).getTime()).toBeGreaterThan(Date.now());
    expect(new Date(defaultSchedule('19:00', new Date(2026, 11, 3, 10, 0))).getDate()).toBe(3);
    expect(new Date(defaultSchedule('19:00', new Date(2026, 11, 3, 20, 0))).getDate()).toBe(4);
  });

  it('publish: chưa duyệt thì 409; không có bot Đăng & Đo dùng được thì lỗi tiếng Việt', async () => {
    addBot('w1');
    const { job } = await dispatchOne({ steps: { write: true, review: false, video: false } });
    expect((await api('POST', `/jobs/${job.id}/publish`)).status).toBe(409);
    await applyBotUpdate(kit.ctx, { id: job.id, script: 'x', step: 'write', stepState: 'done' }, deps);
    await api('POST', `/jobs/${job.id}/approve`);
    patchAllBots(kit.ctx.db, { paused: 1 });
    const r = await api('POST', `/jobs/${job.id}/publish`);
    expect(r.status).toBe(409);
    expect(r.json.error).toContain('Chưa có bot');
  });
});

describe('đăng, URL và xếp hạng', () => {
  const chan = (ps: string[]) => ps.map((p) => ({ youtube: CH.yt, facebook: CH.fb, tiktok: CH.tt, instagram: CH.ig })[p as 'youtube']);
  async function approvedJob(platforms = ['youtube', 'facebook']) {
    addBot('w1');
    const { job } = await dispatchOne({ steps: { write: true, review: false, video: false }, channelIds: chan(platforms) });
    await applyBotUpdate(kit.ctx, { id: job.id, script: 'x', step: 'write', stepState: 'done' }, deps);
    expect((await api('POST', `/jobs/${job.id}/approve`)).status).toBe(200);
    return job.id;
  }

  it('POST publish giao kane-publish; PUT publication posted → published; failed không chuyển cột', async () => {
    const id = await approvedJob();
    const noBot = await api('POST', `/jobs/${id}/publish`);
    expect(noBot.status).toBe(200); // dùng bot nội dung dự phòng
    expect(calls.at(-1)!.body.message).toContain('youtube');
    expect(await kit.ctx.db.prepare("SELECT kind FROM agent_tasks WHERE kind='kane-publish'").all()).toHaveLength(1);

    let r = await api('PUT', `/jobs/${id}/publications/facebook`, { status: 'failed', error: 'Token hết hạn' });
    expect(r.json.stage).toBe('approved');
    expect(r.json.publications.find((p: any) => p.platform === 'facebook')).toMatchObject({ status: 'failed', error: 'Token hết hạn' });

    r = await api('PUT', `/jobs/${id}/publications/youtube`, { url: 'https://youtu.be/abc', account: 'Kênh Tony' });
    expect(r.status).toBe(200);
    expect(r.json.stage).toBe('published');
    expect(r.json.publishedAt).toBeTruthy();
    expect(r.json.publications.find((p: any) => p.platform === 'youtube')).toMatchObject({ status: 'posted', url: 'https://youtu.be/abc', account: 'Kênh Tony', auto: false });
    expect((await api('PUT', `/jobs/${id}/publications/zalo`, { url: 'x' })).status).toBe(400);
    expect((await api('PUT', `/jobs/${id}/publications/youtube`, { status: 'posted', url: null })).status).toBe(400);
  });

  it('ranked: hạng theo mức nền của chính kênh (≥5 bài d7 gần nhất); chưa đủ thì chủ tự chọn hạng', async () => {
    const id = await approvedJob(['youtube', 'tiktok']);
    await api('PUT', `/jobs/${id}/publications/youtube`, { url: 'https://y/1', metrics: { d7: 100 } });
    await api('PUT', `/jobs/${id}/publications/tiktok`, { url: 'https://t/1' });
    expect((await getJob(kit.ctx, id)).stage).toBe('published');
    // đủ d7 nhưng kênh chưa có đủ 5 bài làm mức nền → vẫn published, chưa có hạng
    const done = await api('PUT', `/jobs/${id}/publications/tiktok`, { metrics: { d7: 50 } });
    expect(done.json.stage).toBe('published');
    expect(done.json.publications.every((p: any) => p.tier === null)).toBe(true);
    // chủ tự chọn hạng khi chưa đủ mức nền
    expect((await api('PATCH', `/jobs/${id}`, { tier: 'silver', ratio: 1.2 })).json).toMatchObject({ stage: 'ranked', tier: 'silver' });

    // kênh YouTube có thêm 4 bài đã đăng (d7 200, 300, 400, 500) + bài 100 ở trên → trung vị 300; bài mới d7 1000 → ×3.33 Gold
    const mk = async (jid: string, d7: number, channel = CH.yt) => {
      const at = new Date().toISOString();
      await kit.ctx.db.prepare("INSERT INTO kane_jobs (id,title,media,stage,tier,created_at,updated_at) VALUES (?,?,?,?,?,?,?)").run(jid, jid, 'short', 'ranked', 'silver', at, at);
      await kit.ctx.db.prepare("INSERT INTO kane_publications (job_id,channel_id,platform,status,url,d7,posted_at) VALUES (?,?,?,?,?,?,?)").run(jid, channel, channel.split(':')[0], 'posted', 'https://y', d7, at);
    };
    await mk('kj_a', 200); await mk('kj_b', 300); await mk('kj_c', 400); await mk('kj_d', 500);
    const gold = await approvedJobExtra();
    const r1 = await api('PUT', `/jobs/${gold}/publications/youtube`, { url: 'https://y/g', metrics: { d7: 1000 } });
    expect(r1.json).toMatchObject({ stage: 'ranked', tier: 'gold', ratio: 3.33 });
    expect(r1.json.publications[0]).toMatchObject({ tier: 'gold', ratio: 3.33 });
    const bronze = await approvedJobExtra();
    expect((await api('PUT', `/jobs/${bronze}/publications/youtube`, { url: 'https://y/b', metrics: { d7: 50 } })).json).toMatchObject({ stage: 'ranked', tier: 'bronze' });
  });

  async function approvedJobExtra(): Promise<string> {
    const { job } = await dispatchOne({ steps: { write: true, review: false, video: false }, channelIds: [CH.yt] });
    await applyBotUpdate(kit.ctx, { id: job.id, script: 'x', step: 'write', stepState: 'done' }, deps);
    await api('POST', `/jobs/${job.id}/approve`);
    return job.id;
  }

  it('bot ghi URL qua kane_publication_set đánh dấu auto và kết quả format thống kê theo hạng', async () => {
    const id = await approvedJob(['youtube']);
    const tool = TOOLS.find((t) => t.name === 'kane_publication_set')!;
    const out = (await tool.run(kit.ctx, { id, channelId: CH.yt, status: 'posted', url: 'https://y/bot' } as never)) as { job: { stage: string; publications: Array<{ auto: boolean }> } };
    expect(out.job.stage).toBe('published');
    expect(out.job.publications[0]!.auto).toBe(true);
    expect((await setPublication(kit.ctx, id, 'youtube', { metrics: { d7: 10 } }, false)).publications[0]).toMatchObject({ auto: true, metrics: { d7: 10 } });
    const f = (await api('GET', '/formats')).json[0];
    expect(f.results).toMatchObject({ pending: 1, gold: 0 });
  });
});

describe('MCP kane_*', () => {
  it('có đủ công cụ và mô tả tiếng Việt; kane_idea_create ghi source bot, đọc qua API Dream không lỗi', async () => {
    const names = toolList().map((t) => t.name);
    for (const k of ['kane_guide', 'kane_formats_list', 'kane_format_get', 'kane_format_upsert', 'kane_gsb_add', 'kane_hypothesis_add', 'kane_idea_create', 'kane_job_get', 'kane_job_update', 'kane_publication_set', 'kane_variant_set', 'job_bundle_get']) expect(names).toContain(k);
    const run = (name: string, args: unknown) => TOOLS.find((t) => t.name === name)!.run(kit.ctx, args as never);

    const f = (await run('kane_format_upsert', { name: 'Format bot', status: 'watching' })) as { id: string };
    const again = (await run('kane_format_upsert', { name: 'format bot', repeatCount: 5 })) as { id: string; repeatCount: number; status: string };
    expect(again).toMatchObject({ id: f.id, repeatCount: 5, status: 'watching' });
    await run('kane_gsb_add', { formatId: f.id, title: 'Gold 1', tier: 'gold', views: 5000 });
    const h = (await run('kane_hypothesis_add', { formatId: f.id, text: 'Giả thuyết thử' })) as { code: string };
    expect(h.code).toBe('H1');
    const idea = (await run('kane_idea_create', { title: 'Ý tưởng bot', formatId: f.id, rank: 2, eov: 'aha' })) as { id: number; source: string };
    expect(idea.source).toBe('bot');
    expect((await dreamListIdeas(kit.ctx, 'inbox', 'newest')).ideas[0]!.source).toBe('auto');

    const guide = (await run('kane_guide', {})) as { loop: string[]; skills: { writing: string[] }; thresholds: { reviewMinScore: number } };
    expect(guide.loop).toHaveLength(6);
    expect(guide.skills.writing[0]).toMatch(new RegExp(`^${KANE_BRAIN_DIR.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/mkt-kane-`));
    expect(guide.thresholds.reviewMinScore).toBe(70);
    expect(await systemMap(kit.ctx, 'marketing')).toContain('kane_job_update');
  });

  it('kane_job_update chạy luật chuyển cột như server', async () => {
    addBot('w1');
    const { job } = await dispatchOne({ steps: { write: true, review: false, video: false } });
    const out = (await TOOLS.find((t) => t.name === 'kane_job_update')!.run(kit.ctx, { id: job.id, step: 'write', stepState: 'done', script: 'xong' } as never)) as { job: { stage: string } };
    expect(out.job.stage).toBe('review');
  });
});

describe('skill Kane trong Brain', () => {
  it('chép file còn thiếu, không bao giờ ghi đè bản của chủ, lần hai không làm gì', async () => {
    kit.write(`${KANE_BRAIN_DIR}/pipeline.md`, 'BẢN CỦA CHỦ');
    const first = await seedKaneSkills(kit.ctx);
    expect(first).toBeGreaterThan(18);
    expect(fs.readFileSync(path.join(kit.dir, `${KANE_BRAIN_DIR}/pipeline.md`), 'utf8')).toBe('BẢN CỦA CHỦ');
    expect(fs.existsSync(path.join(kit.dir, `${KANE_BRAIN_DIR}/mkt-kane-reels-jenga-tension/SKILL.md`))).toBe(true);
    expect(await seedKaneSkills(kit.ctx)).toBe(0);
  });
});

describe('lịch ý tưởng hằng ngày', () => {
  it('tới ideasTime thì giao kane-ideas cho bot Chiến lược đúng một lần mỗi ngày', async () => {
    addBot('s1');
    setSettings({ ideasTime: '06:20', bots: { writer: null, reviewer: null, strategist: 's1', publisher: null } });
    await newFormat({ name: 'F1' });
    await newFormat({ name: 'F2', status: 'watching' });
    expect(tickKane(kit.ctx, new Date(2026, 11, 3, 6, 19), deps)).toBe(false);
    expect(tickKane(kit.ctx, new Date(2026, 11, 3, 6, 20), deps)).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(tickKane(kit.ctx, new Date(2026, 11, 3, 9, 0), deps)).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body.message).toContain('F1');
    expect(calls[0]!.body.message).not.toContain('F2');
    expect(calls[0]!.body.message).toContain('kane_idea_create');
    expect(await kit.ctx.db.prepare("SELECT kind, subject_id FROM agent_tasks").all()).toEqual([{ kind: 'kane-ideas', subject_id: 'all' }]);
    expect(tickKane(kit.ctx, new Date(2026, 11, 4, 7, 0), deps)).toBe(true);
  });

  it('ideasTime null thì tắt; POST /ideas/generate và /formats/:id/ideas trả AgentTask; không format confirmed → 409', async () => {
    addBot('s1');
    setSettings({ ideasTime: null });
    expect(tickKane(kit.ctx, new Date(2026, 11, 3, 23, 0), deps)).toBe(false);
    expect((await api('POST', '/ideas/generate')).status).toBe(409);
    const f = await newFormat({ status: 'watching' });
    const one = await api('POST', `/formats/${f.id}/ideas`);
    expect(one.json).toMatchObject({ kind: 'kane-ideas', subjectId: f.id, botName: 'Bot s1' });
    await newFormat({ name: 'Confirmed' });
    expect((await api('POST', '/ideas/generate')).json).toMatchObject({ kind: 'kane-ideas', subjectId: 'all' });
  });
});
