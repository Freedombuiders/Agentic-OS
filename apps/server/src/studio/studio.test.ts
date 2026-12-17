// Video Studio: mẫu, việc, giao bot, theo dõi bộ dựng, video Range, tải lên, đăng ký MCP lumreels.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCipher } from '../crypto.js';
import { listVideos } from '../video-library/service.js';
import { openDb } from '../db.js';
import { resetGate } from '../genbot/client.js';
import { handleMessage } from '../mcp/protocol.js';
import { studioJobCreateSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { configureEngine } from './engine.js';
import { ensureLumreelsMcp, resetGenbotMcp } from './genbot-mcp.js';
import { buildStudioMessage } from './message.js';
import { studioRoutes } from './routes.js';
import { applyBotUpdate, createJobs, getJob, listJobs, NO_BOT_MSG, pickIdea, pollStudioJobs, reviseJob } from './service.js';
import { listTemplates, parseGuidance, resetTemplateCache, templateDetail } from './templates.js';
import { setStudioBot } from './bots.js';
import { configureGhost, ensureGhostSkillLink, ghostBotSkill, parseDoctor } from './ghost.js';
import { buildGhostSetupMessage } from './message.js';
import { _setFlowTemplatesDirForTests, flowPlanMarkdown, flowTemplates } from './flow-templates.js';
import { _setViralDirForTests, viralTemplates } from './viral.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const GHOST = path.resolve(import.meta.dirname, '../../../../vendor/ghost-editor');

const cipher = createCipher('test-secret');
const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const VENDOR = path.resolve(import.meta.dirname, '../../../../vendor/lumreels');

let tmp: string;
let ctx: ServerContext;
type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;
let engine: Handler;

beforeEach(() => {
  resetGate();
  resetTemplateCache();
  resetGenbotMcp();
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-studio-')));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
  addBotRow(ctx.db, { id: 'b1', name: 'Bot Video', role: 'noi-dung', bot_id: 'gb-1', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('secret-key-1234') });
  engine = () => j({ error: 'down' }, 500);
  configureGhost({ dir: GHOST, skillsDir: path.join(tmp, 'skills') });
  _setFlowTemplatesDirForTests(path.join(tmp, 'flow-templates')); // mặc định: chưa có mẫu Flow
  _setViralDirForTests(path.join(tmp, 'viral-prompts')); // mặc định: chưa nhập master prompt
  configureEngine({ dir: VENDOR, dataDir: tmp, port: 4400, noSpawn: true, fetch: (async (u: string, init?: RequestInit) => engine(new URL(u), init)) as typeof fetch });
});
afterEach(async () => {
  await ctx.db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const input = (over: Record<string, unknown> = {}) =>
  studioJobCreateSchema.parse({ kind: 'motion', templateRefs: ['009', '001'], title: 'Lãi kép', content: 'Mỗi tháng bỏ 2 triệu, 25 năm sau được bao nhiêu?', ...over });
const send = (reply: () => Response) => ({ fetch: (async () => reply()) as typeof fetch, cipher });

describe('mẫu', () => {
  it('đọc §3 Ô nội dung của guidance 009', async () => {
    const d = await templateDetail('motion', '009');
    expect(d?.slots.length).toBeGreaterThan(8);
    expect(d?.durationS).toBe(8);
    const nhan = d!.slots.find((s) => s.name === 'nhan_kenh')!;
    expect(nhan).toMatchObject({ required: true, limit: '≤ 14 ký tự, in hoa' });
    expect(d!.slots.find((s) => s.name === 'nhan_phu')?.required).toBe(false);
    expect(d!.slots.some((s) => s.name.startsWith('Ví dụ') || /^-+$/.test(s.name))).toBe(false);
    expect(d!.fits.length).toBeGreaterThan(2);
    expect(d!.summary).toContain('Bảng điều khiển');
  });
  it('parseGuidance chịu được file trống', () => {
    expect(parseGuidance('')).toEqual({ durationS: null, summary: '', fits: [], slots: [] });
  });
  it('bộ dựng tắt: rơi về đọc file (143 motion + edit)', async () => {
    const list = await listTemplates();
    expect(list.filter((t) => t.kind === 'motion')).toHaveLength(143);
    expect(list.filter((t) => t.kind === 'edit').length).toBeGreaterThanOrEqual(14);
    const t = list.find((x) => x.ref === '009')!;
    expect(t.thumbUrl).toBe('/api/studio/thumb?kind=motion&ref=009');
    expect(t.skill).toBe('MCP lumreels › create_video · guidance/009.md');
    expect(t.previewUrl).toMatch(/^(\/api\/studio\/preview\?kind=motion&ref=009|https:\/\/reels\.lumtek\.net\/media\/009\.mp4)$/);
    expect(list.find((x) => x.kind === 'edit')!.previewUrl).toBeNull();
    expect(list.find((x) => x.kind === 'ghost' && x.ref === 'clean-os')!.skill).toBe('ghost-editor › recipes/clean-os');
    expect((await templateDetail('edit', 'sach-gon'))?.guidance).toContain('Sạch và gọn');
  });
  it('route thumb: ảnh webp, chặn ref lạ', async () => {
    const app = studioRoutes(ctx);
    const ok = await app.request('/thumb?kind=motion&ref=009');
    expect(ok.status).toBe(200);
    expect(ok.headers.get('cache-control')).toContain('max-age=86400');
    expect((await app.request('/thumb?kind=motion&ref=..%2F..%2Fpackage')).status).toBe(404);
  });
  it('route preview: chỉ mã motion 3 chữ số, không có file thì 404', async () => {
    const app = studioRoutes(ctx);
    expect((await app.request('/preview?kind=motion&ref=..%2F..%2Fpackage')).status).toBe(404);
    expect((await app.request('/preview?kind=edit&ref=sach-gon')).status).toBe(404);
    const f = path.join(VENDOR, 'site', 'dist', 'media', '009.mp4');
    if (fs.existsSync(f)) {
      const r = await app.request('/preview?kind=motion&ref=009', { headers: { range: 'bytes=0-99' } });
      expect(r.status).toBe(206);
      expect(r.headers.get('content-type')).toBe('video/mp4');
    }
  });
});

describe('giao việc', () => {
  it('chưa chọn bot: giữ queued kèm lời nhắc', async () => {
    const jobs = await createJobs(ctx, input());
    expect(jobs).toHaveLength(2);
    expect(jobs.every((x) => x.status === 'queued' && x.error === NO_BOT_MSG && x.id.startsWith('sj_') && x.batchId.startsWith('sb_'))).toBe(true);
    expect(jobs[0]!.batchId).toBe(jobs[1]!.batchId);
  });
  it('mẫu không có thì từ chối, không ghi gì', async () => {
    await expect(createJobs(ctx, input({ templateRefs: ['999'] }))).rejects.toThrow('Không thấy mẫu');
    expect(await listJobs(ctx)).toHaveLength(0);
  });
  it('có bot: sent + task, một luồng cho cả lô; sửa nhắn tiếp cùng luồng', async () => {
    await setStudioBot(ctx, 'motion', 'b1', { ui: null });
    const jobs = await createJobs(ctx, input(), send(() => j({ thread: 'th-1', status: 'working' }, 202)));
    expect(jobs.every((x) => x.status === 'sent' && x.taskId && x.thread === 'th-1' && x.botName === 'Bot Video' && x.error === null)).toBe(true);
    expect(new Set(jobs.map((x) => x.taskId)).size).toBe(1);
    const bodies: string[] = [];
    const rev = await reviseJob(ctx, jobs[0]!.id, 'Đổi màu chữ sang vàng', {
      cipher, fetch: (async (_u: string, init?: RequestInit) => { bodies.push(String(init?.body)); return j({ thread: 'th-1', status: 'working' }, 202); }) as typeof fetch,
    });
    expect(rev.status).toBe('working');
    expect(bodies[0]).toContain('th-1');
    expect(bodies[0]).toContain('Đổi màu chữ sang vàng');
  });
  it('gửi lỗi: giữ queued kèm lỗi', async () => {
    await setStudioBot(ctx, 'motion', 'b1', { ui: null });
    const jobs = await createJobs(ctx, input({ templateRefs: ['009'] }), send(() => j({ error: 'x' }, 502)));
    expect(jobs[0]).toMatchObject({ status: 'queued' });
    expect(jobs[0]!.error).toContain('GenBot');
  });
  it('lời giao việc của lô 2 việc', async () => {
    const jobs = await createJobs(ctx, input());
    const msg = buildStudioMessage('motion', jobs, 'giọng vui');
    expect(msg).toContain(jobs[0]!.id);
    expect(msg).toContain('mcp__aios__studio_job_get');
    expect(msg).toContain('mcp__lumreels__create_video');
    expect(msg.length).toBeLessThan(4000);
    const many = await createJobs(ctx, input({ templateRefs: ['001', '002', '003', '004', '005', '006', '007', '008', '009', '010', '011', '012'] }));
    expect(buildStudioMessage('motion', many, '').length).toBeLessThan(4200);
  });
});

describe('MCP studio_job_update + theo dõi bộ dựng', () => {
  const call = async (name: string, args: unknown) => {
    const r = (await handleMessage(ctx, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })) as { result: { isError: boolean; content: Array<{ text: string }> } };
    return r.result;
  };
  it('chỉ nhận file có thật; done cần file', async () => {
    const [job] = await createJobs(ctx, input({ templateRefs: ['009'] }));
    expect((await call('studio_job_update', { id: job!.id, engineJobId: 'abc123', status: 'working' })).isError).toBe(false);
    expect(await getJob(ctx, job!.id)).toMatchObject({ status: 'working', engineJobId: 'abc123' });
    expect((await call('studio_job_update', { id: job!.id, outputPath: '/không/có/file.mp4' })).isError).toBe(true);
    expect((await call('studio_job_update', { id: job!.id, status: 'done' })).isError).toBe(true);
    const mp4 = path.join(tmp, 'out.mp4');
    fs.writeFileSync(mp4, 'x');
    const ok = await call('studio_job_update', { id: job!.id, status: 'done', outputPath: mp4, note: 'xong' });
    expect(ok.isError).toBe(false);
    expect(await getJob(ctx, job!.id)).toMatchObject({ status: 'done', outputPath: mp4, botNote: 'xong', videoUrl: `/api/studio/jobs/${job!.id}/video` });
    expect(await listVideos(ctx)).toMatchObject([{ source: 'studio', sourceId: job!.id, hasFile: true }]);
    const get = await call('studio_job_get', { id: job!.id });
    expect(get.content[0]!.text).toContain('"slots"');
    expect((await call('studio_templates', { q: 'lãi', limit: 5 })).isError).toBe(false);
  });
  it('poller: đánh dấu done từ job của bộ dựng và ghép nội dung', async () => {
    const [job] = await createJobs(ctx, input({ templateRefs: ['009'] }));
    const dir = path.join(tmp, 'ejob');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'out.mp4'), 'mp4');
    fs.writeFileSync(path.join(dir, 'preview.jpg'), 'jpg');
    await ctx.db.prepare("UPDATE studio_jobs SET status='working', engine_job_id='e1' WHERE id=?").run(job!.id);
    engine = (u) => (u.pathname === '/api/jobs/e1' ? j({ id: 'e1', status: 'done', paths: { dir } }) : j({}, 404));
    await ctx.db.prepare("INSERT INTO mkt_content (id, title, body, status, intent_json, source_json, channels_json, assets_json, tags_json, created_by, created_at, updated_at) VALUES ('c1','t','b','draft','{}',?,'[]','[]','[]','bot','x','x')")
            .run(JSON.stringify({ kind: 'studio-job', ref: job!.id }));
    await pollStudioJobs(ctx);
    expect(await getJob(ctx, job!.id)).toMatchObject({ status: 'done', outputPath: path.join(dir, 'out.mp4'), contentId: 'c1', previewUrl: `/api/studio/jobs/${job!.id}/preview` });
    expect(await listVideos(ctx)).toMatchObject([{ source: 'studio', sourceId: job!.id, hasFile: true }]);
  });
  it('poller: bộ dựng báo lỗi, và không ném khi bộ dựng tắt', async () => {
    const [job] = await createJobs(ctx, input({ templateRefs: ['009'] }));
    await ctx.db.prepare("UPDATE studio_jobs SET status='working', engine_job_id='e2' WHERE id=?").run(job!.id);
    await pollStudioJobs(ctx);
    expect((await getJob(ctx, job!.id)).status).toBe('working');
    engine = () => j({ status: 'error', error: 'hỏng cảnh' });
    await pollStudioJobs(ctx);
    expect(await getJob(ctx, job!.id)).toMatchObject({ status: 'error', error: 'hỏng cảnh' });
  });
});

describe('route', () => {
  it('video: 200 và Range 206, chỉ đuôi video', async () => {
    const [job] = await createJobs(ctx, input({ templateRefs: ['009'] }));
    const app = studioRoutes(ctx);
    const mp4 = path.join(tmp, 'v.mp4');
    fs.writeFileSync(mp4, '0123456789');
    await ctx.db.prepare('UPDATE studio_jobs SET output_path=? WHERE id=?').run(mp4, job!.id);
    const full = await app.request(`/jobs/${job!.id}/video`);
    expect(full.status).toBe(200);
    expect(full.headers.get('accept-ranges')).toBe('bytes');
    const part = await app.request(`/jobs/${job!.id}/video`, { headers: { range: 'bytes=2-5' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe('bytes 2-5/10');
    expect(await part.text()).toBe('2345');
    const txt = path.join(tmp, 'secret.txt');
    fs.writeFileSync(txt, 'bí mật');
    await ctx.db.prepare('UPDATE studio_jobs SET output_path=? WHERE id=?').run(txt, job!.id);
    expect((await app.request(`/jobs/${job!.id}/video`)).status).toBe(404);
  });
  it('tạo việc: lỗi zod trả 400 với câu đầu tiên', async () => {
    const res = await studioRoutes(ctx).request('/jobs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'motion', templateRefs: [], title: 'x' }) });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('Chọn ít nhất một mẫu');
  });
  it('tải lên: ghi file theo luồng, từ chối đuôi lạ', async () => {
    const app = studioRoutes(ctx);
    const ok = await app.request('/uploads?name=' + encodeURIComponent('../clip của tôi.MOV'), { method: 'POST', body: 'video-bytes' });
    expect(ok.status).toBe(200);
    const up = (await ok.json()) as { path: string; name: string; sizeBytes: number };
    expect(up.sizeBytes).toBe(11);
    expect(up.path.startsWith(path.join(tmp, 'studio', 'uploads'))).toBe(true);
    expect(path.basename(up.path)).toMatch(/^\d{8}-[0-9a-f]{6}-clip-của-tôi\.mov$/);
    expect(fs.readFileSync(up.path, 'utf8')).toBe('video-bytes');
    const bad = await app.request('/uploads?name=virus.exe', { method: 'POST', body: 'x' });
    expect(bad.status).toBe(400);
  });
  it('bots: lưu bot và bật Acts as me', async () => {
    const calls: string[] = [];
    const bot = await setStudioBot(ctx, 'edit', 'b1', { ui: 'http://127.0.0.1:8799', fetch: (async (u: string) => { calls.push(u); return j({ ok: true }); }) as typeof fetch });
    expect(bot).toMatchObject({ kind: 'edit', botId: 'b1', genbotBotId: 'gb-1', actsAsOwner: true });
    expect(calls[0]).toContain('/api/bots/gb-1/bot-api/acts-as-owner');
    const list = (await (await studioRoutes(ctx, { ui: null }).request('/bots')).json()) as Array<{ kind: string; botId: string | null }>;
    expect(list).toHaveLength(7); // motion, edit, ghost, flow, viral, higgsfield, topview
    expect(list.find((b) => b.kind === 'edit')?.botId).toBe('b1');
  });
});

describe('MCP lumreels trong GenBot', () => {
  it('chưa có: POST rồi PATCH bật', async () => {
    const calls: Array<{ m: string; u: string; b: unknown }> = [];
    const f = (async (u: string, init?: RequestInit) => {
      calls.push({ m: init?.method ?? 'GET', u, b: init?.body ? JSON.parse(String(init.body)) : null });
      return (init?.method ?? 'GET') === 'GET' ? j({ servers: [{ name: 'aios', type: 'http' }] }) : j({ ok: true });
    }) as typeof fetch;
    const s = await ensureLumreelsMcp(ctx, { ui: 'http://127.0.0.1:8799', fetch: f });
    expect(s).toMatchObject({ registered: true, enabled: true, error: null });
    expect(calls.map((c) => c.m)).toEqual(['GET', 'POST', 'PATCH']);
    const post = calls[1]!.b as { name: string; type: string; command: string; args: string[]; env: Record<string, string> };
    expect(post).toMatchObject({ name: 'lumreels', type: 'stdio', command: process.execPath });
    expect(post.args[0]).toBe(path.join(VENDOR, 'mcp', 'server.mjs'));
    expect(post.env).toMatchObject({ LUMREELS_HOME: path.join(tmp, 'lumreels'), LUMREELS_SKIP_UPDATE: '1' });
    expect(calls[2]!.b).toEqual({ enabled: true });
  });
  it('đã có nhưng lệch đường dẫn: PUT; GenBot tắt: không ném', async () => {
    const calls: string[] = [];
    const f = (async (u: string, init?: RequestInit) => {
      calls.push(init?.method ?? 'GET');
      return (init?.method ?? 'GET') === 'GET' ? j({ servers: [{ name: 'lumreels', type: 'stdio', command: '/old/node', args: ['/old/server.mjs'], enabled: true }] }) : j({ ok: true });
    }) as typeof fetch;
    expect(await ensureLumreelsMcp(ctx, { ui: 'http://x', fetch: f })).toMatchObject({ registered: true });
    expect(calls).toEqual(['GET', 'PUT']);
    expect(await ensureLumreelsMcp(ctx, { ui: null })).toMatchObject({ registered: false });
  });
});

describe('Talking Head Editor', () => {
  const ghost = (over: Record<string, unknown> = {}) => studioJobCreateSchema.parse({ kind: 'ghost', templateRefs: ['whiteboard'], title: 'Reel thử', ...over });
  it('26 kiểu trong thư viện, chi tiết đọc README của recipe', async () => {
    const list = (await listTemplates()).filter((t) => t.kind === 'ghost');
    expect(list).toHaveLength(26);
    expect(list.filter((t) => t.category === 'ghost-preset')).toHaveLength(7);
    expect(list.every((t) => t.ready)).toBe(true);
    const d = await templateDetail('ghost', 'whiteboard');
    expect(d?.guidance).toContain('marker board');
    expect(d?.fits.length).toBeGreaterThan(0);
    expect((await templateDetail('ghost', 'preset-meme'))?.guidance).toContain('meme');
  });
  it('cần clip (trừ Vector explainer có kịch bản); lưu ngôn ngữ + thư mục dự án', async () => {
    expect(studioJobCreateSchema.safeParse({ kind: 'ghost', templateRefs: ['whiteboard'], title: 'x' }).success).toBe(false);
    await expect(createJobs(ctx, ghost({ content: 'Một câu chuyện về cái cây mọc hai hướng' }))).rejects.toThrow('cần clip');
    const [e] = await createJobs(ctx, ghost({ templateRefs: ['explainer'], content: 'Một câu chuyện về cái cây mọc hai hướng', lang: 'en' }));
    expect(e).toMatchObject({ kind: 'ghost', lang: 'en', projectDir: path.join(tmp, 'studio', 'ghost', e!.id) });
    const clip = path.join(tmp, 'clip.mov');
    fs.writeFileSync(clip, 'x');
    const [w] = await createJobs(ctx, ghost({ sourcePath: clip }));
    expect(w).toMatchObject({ lang: 'vi', sourcePath: clip });
    const msg = buildStudioMessage('ghost', [w!], '');
    expect(msg).toContain('edit this in Whiteboard');
    expect(msg).toContain(path.join(tmp, 'skills', 'ghost-editor'));
    expect(msg).toContain(w!.projectDir!);
    expect(msg).toContain('status:"review"');
    expect(msg).not.toContain('mcp__lumreels');
  });
  it('bot báo done cần outputPath (không hỏi bộ dựng); poller bỏ qua ghost', async () => {
    const clip = path.join(tmp, 'clip.mov');
    fs.writeFileSync(clip, 'x');
    const [w] = await createJobs(ctx, ghost({ sourcePath: clip }));
    const r = (await handleMessage(ctx, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'studio_job_update', arguments: { id: w!.id, status: 'done' } } })) as { result: { isError: boolean } };
    expect(r.result.isError).toBe(true);
    const out = path.join(tmp, 'reel.mp4');
    fs.writeFileSync(out, 'mp4');
    const ok = (await handleMessage(ctx, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'studio_job_update', arguments: { id: w!.id, status: 'review', outputPath: out, note: 'xem thử' } } })) as { result: { isError: boolean } };
    expect(ok.result.isError).toBe(false);
    expect(await getJob(ctx, w!.id)).toMatchObject({ status: 'review', videoUrl: `/api/studio/jobs/${w!.id}/video` });
    let hit = 0;
    engine = () => { hit++; return j({}, 500); };
    await ctx.db.prepare("UPDATE studio_jobs SET engine_job_id = 'x' WHERE id = ?").run(w!.id);
    await pollStudioJobs(ctx);
    expect(hit).toBe(0);
  });
  it('liên kết skill: tạo symlink, không ghi đè thư mục có sẵn', () => {
    expect(ensureGhostSkillLink()).toMatchObject({ linked: true, note: null });
    expect(fs.realpathSync(path.join(tmp, 'skills', 'ghost-editor'))).toBe(fs.realpathSync(GHOST));
    expect(ensureGhostSkillLink().linked).toBe(true);
    configureGhost({ skillsDir: path.join(tmp, 'other') });
    fs.mkdirSync(path.join(tmp, 'other', 'ghost-editor'), { recursive: true });
    const r = ensureGhostSkillLink();
    expect(r.linked).toBe(false);
    expect(r.note).toContain('không ghi đè');
  });
  it('bật skill trên bot GenBot', async () => {
    const calls: string[] = [];
    const f = (async (u: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${u}`);
      return init?.method === 'PATCH' ? j({ ok: true }) : j({ skills: [{ name: 'ghost-editor', enabled: false }] });
    }) as typeof fetch;
    expect(await ghostBotSkill('http://127.0.0.1:8799', 'gb-1', false, { fetch: f })).toBe(false);
    expect(await ghostBotSkill('http://127.0.0.1:8799', 'gb-1', true, { fetch: f })).toBe(true);
    expect(calls.at(-1)).toBe('PATCH http://127.0.0.1:8799/api/bots/gb-1/skills/ghost-editor');
    expect(await ghostBotSkill(null, 'gb-1', true, { fetch: f })).toBeNull();
    // GenBot chưa có skill trên bot: cài bản SKILL.md qua skill-template
    const posts: Array<{ url: string; body: { name: string; text: string; enabled: boolean; description: string } }> = [];
    const g = (async (u: string, init?: RequestInit) => {
      if (init?.method === 'POST') { posts.push({ url: u, body: JSON.parse(String(init.body)) }); return j({ installed: {} }, 201) }
      return j({ skills: [] });
    }) as typeof fetch;
    expect(await ghostBotSkill('http://127.0.0.1:8799', 'gb-1', true, { fetch: g })).toBe(true);
    expect(posts[0]!.url).toBe('http://127.0.0.1:8799/api/bots/gb-1/skill-template');
    expect(posts[0]!.body).toMatchObject({ name: 'ghost-editor', enabled: true });
    expect(posts[0]!.body.text).toContain('# ghost-editor');
    expect(posts[0]!.body.description.length).toBeLessThanOrEqual(1024);
  });
  it('đọc kết quả doctor.sh; lời giao cài đặt', () => {
    const d = parseDoctor('tools\n  ok    ffmpeg 7.1\n  MISS  whisper  ->  pip install openai-whisper\n  opt   yt-dlp not installed -> brew install yt-dlp\n\n5 ok, 1 missing');
    expect(d.missing).toBe(1);
    expect(d.checks).toEqual([
      { id: 'c0', ok: true, label: 'ffmpeg 7.1', detail: '' },
      { id: 'c1', ok: false, label: 'whisper', detail: 'pip install openai-whisper' },
      { id: 'c2', ok: 'opt', label: 'yt-dlp not installed', detail: 'brew install yt-dlp' },
    ]);
    const m = buildGhostSetupMessage(['whisper -> pip install openai-whisper']);
    expect(m).toContain('doctor.sh');
    expect(m).toContain('library_restore.py');
    expect(m).toContain('- whisper');
  });
  it('route ghost: trạng thái, setup cần bot', async () => {
    const app = studioRoutes(ctx, { ui: null });
    const st = await (await app.request('/ghost')).json() as { installed: boolean; skill: { linked: boolean }; botSkillEnabled: unknown };
    expect(st).toMatchObject({ installed: true, skill: { linked: true }, botSkillEnabled: null });
    expect((await app.request('/ghost/setup', { method: 'POST' })).status).toBe(409);
    const th = await app.request('/thumb?kind=ghost&ref=..%2Fx');
    expect(th.status).toBe(404);
  });
});

describe('mẫu Google Flow', () => {
  const node = (key: string, kind: string, over: Record<string, unknown> = {}) => ({
    key, kind, title: key, prompt: '', model: '', aspect: '9:16', quality: 'standard', seconds: 8, audio: false, inputs: [], x: 0, y: 0, ...over,
  });
  const tpl = (over: Record<string, unknown> = {}) => ({
    id: 'qt01', code: 'QT1', order: 1, title: 'Storyboard thời trang', titleEn: 'Fashion storyboard', category: 'fashion', tagline: 'Một ảnh thành lookbook.',
    description: 'Tách trang phục rồi dựng video.', steps: ['Tách nền', 'Video'], aspect: '9:16', outputSeconds: 44,
    inputs: [
      { key: 'trang-phuc', nodeKey: 'n1', label: 'Ảnh trang phục', kind: 'image', hint: 'rõ logo', required: true },
      { key: 'loi-thoai', nodeKey: 'n5', label: 'Lời thoại', kind: 'text', hint: '', required: false },
    ],
    counts: {}, source: { driveFolderId: 'x', version: 'V10.6' },
    nodes: [
      node('n3', 'video', { model: 'gemini-omni-1.1-flash', inputs: ['n2', 'n4'], audio: true, prompt: 'Model walks, says {{n4}}' }),
      node('n1', 'reference'),
      node('n2', 'image', { model: 'gemini-3-pro-image', inputs: ['n1'], prompt: 'Extract only the garment' }),
      node('n4', 'agent', { model: 'auto:text', inputs: ['n5'], system: 'Bạn là đạo diễn', prompt: 'Viết lại {{n5}}' }),
      node('n5', 'reference'),
    ],
    ...over,
  });
  const write = (rows: unknown[], extra: unknown[] = []) => {
    const d = path.join(tmp, 'flow-templates');
    fs.mkdirSync(path.join(d, 'media', 'qt01'), { recursive: true });
    fs.writeFileSync(path.join(d, 'catalog.json'), JSON.stringify({ version: 'V10.6', templates: rows }));
    fs.writeFileSync(path.join(d, 'kho-catalog.json'), JSON.stringify({ templates: extra }));
    fs.writeFileSync(path.join(d, 'media', 'qt01', 'cover.webp'), 'webp');
    fs.writeFileSync(path.join(d, 'media', 'qt01', 'preview.mp4'), 'mp4data');
    fs.writeFileSync(path.join(d, 'media', 'manifest.json'), JSON.stringify({ qt01: { cover: 'cover.webp', preview: 'preview.mp4' } }));
    resetTemplateCache();
  };
  const flow = (over: Record<string, unknown> = {}) => studioJobCreateSchema.parse({ kind: 'flow', templateRefs: ['qt01'], title: 'Lookbook áo dài', ...over });

  it('đọc catalog + kho mẫu, bỏ mẫu hỏng và id trùng; thẻ có mã, bước, media', async () => {
    write([tpl(), { id: 'bad' }], [tpl({ title: 'trùng id' }), tpl({ id: 'qt60', code: 'VN1', order: 60, category: 'motion',
      nodes: [node('n1', 'reference'), node('n2', 'video', { model: 'fal-ai/kling-video/v3/standard/motion-control', inputs: ['n1'] })],
      inputs: [{ key: 'mau', nodeKey: 'n1', label: 'Video mẫu', kind: 'video', hint: '', required: true }] })]);
    expect(flowTemplates().map((t) => t.id)).toEqual(['qt01', 'qt60']);
    const list = (await listTemplates()).filter((t) => t.kind === 'flow');
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ ref: 'qt01', category: 'flow-fashion', ready: true, narration: true, previewUrl: '/api/studio/preview?kind=flow&ref=qt01',
      flow: { code: 'QT1', steps: 3, outputS: 44, aspect: '9:16', blocker: null } });
    expect(list[1]).toMatchObject({ ready: false, category: 'flow-motion' });
    expect(list[1]!.flow!.blocker).toContain('fal.ai');
    expect(list[1]!.previewUrl).toBeNull();
  });

  it('kế hoạch chạy: node theo thứ tự phụ thuộc, model Flow, đầu vào của việc', () => {
    write([tpl()]);
    const md = flowPlanMarkdown(flowTemplates()[0]!);
    const at = (k: string) => md.indexOf(`### ${k} `);
    expect(at('n1')).toBeLessThan(at('n2'));
    expect(at('n2')).toBeLessThan(at('n3'));
    expect(at('n4')).toBeLessThan(at('n3'));
    expect(md).not.toContain('Nano Banana Pro');
    expect(md).toContain('{type:"image", aspect_ratio:');
    expect(md).toContain('model:"Omni 1.2 Flash"');
    expect(md).toContain('job.inputs.trang-phuc');
    expect(md).toContain('Extract only the garment');
    expect(md).toContain('Bạn là đạo diễn');
  });

  it('tạo việc: một mẫu một lần, đủ đầu vào bắt buộc, file có thật; lời giao việc dùng MCP flow', async () => {
    write([tpl()]);
    expect(studioJobCreateSchema.safeParse({ kind: 'flow', templateRefs: ['qt01', 'qt02'], title: 'x' }).success).toBe(false);
    await expect(createJobs(ctx, flow())).rejects.toThrow('Thiếu "Ảnh trang phục"');
    await expect(createJobs(ctx, flow({ inputs: { 'trang-phuc': path.join(tmp, 'khong-co.jpg') } }))).rejects.toThrow('Không thấy file');
    await expect(createJobs(ctx, flow({ inputs: { 'la': 'x' } }))).rejects.toThrow('không có đầu vào');
    const img = path.join(tmp, 'ao.jpg');
    fs.writeFileSync(img, 'jpg');
    const [job] = await createJobs(ctx, flow({ inputs: { 'trang-phuc': img, 'loi-thoai': 'Xin chào' } }));
    expect(job).toMatchObject({ kind: 'flow', templateName: 'Storyboard thời trang', inputs: { 'trang-phuc': img, 'loi-thoai': 'Xin chào' }, status: 'queued' });
    const msg = buildStudioMessage('flow', [job!], '');
    expect(msg).toContain('mẫu Flow QT1 (qt01)');
    expect(msg).toContain('mcp__flow__flow_status');
    expect(msg).toContain('status:"review"');
    expect(msg).not.toContain('mcp__lumreels');
    const r = (await handleMessage(ctx, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'studio_job_get', arguments: { id: job!.id } } })) as { result: { isError: boolean; content: Array<{ text: string }> } };
    expect(r.result.isError).toBe(false);
    const got = JSON.parse(r.result.content[0]!.text) as { job: { inputs: Record<string, string> }; template: { code: string; plan: string }; next: string };
    expect(got.job.inputs['trang-phuc']).toBe(img);
    expect(got.template.code).toBe('QT1');
    expect(got.template.plan).toContain('### n2');
    expect(got.next).toContain('flow_status');
  });

  it('route: ảnh bìa, video xem trước (Range), trạng thái thư viện, tải ảnh lên', async () => {
    write([tpl()]);
    const app = studioRoutes(ctx);
    const th = await app.request('/thumb?kind=flow&ref=qt01');
    expect(th.status).toBe(200);
    expect(th.headers.get('content-type')).toBe('image/webp');
    expect((await app.request('/thumb?kind=flow&ref=..%2F..')).status).toBe(404);
    const pv = await app.request('/preview?kind=flow&ref=qt01', { headers: { range: 'bytes=0-2' } });
    expect(pv.status).toBe(206);
    expect(await pv.text()).toBe('mp4');
    const st = (await (await app.request('/flow-templates')).json()) as { templates: number; withMedia: number; files: string[] };
    expect(st).toMatchObject({ templates: 1, withMedia: 1 });
    expect(st.files).toContain('catalog.json');
    const up = await app.request('/uploads?name=ao.png&type=image', { method: 'POST', body: 'png' });
    expect(up.status).toBe(200);
    expect((await app.request('/uploads?name=ao.png', { method: 'POST', body: 'png' })).status).toBe(400);
  });
});

describe('mẫu Viral Shorts', () => {
  const entry = (over: Record<string, unknown> = {}) => ({
    id: 'vp002', code: 'VP2', productId: 'p-2', title: 'Biến tranh trẻ em thành sinh vật có thật', category: 'animals',
    headline: 'ULTRA MASTER PROMPT — CHILD DRAWING BECOMES REAL CREATURE', engine: 'seedance', aspect: '9:16', seconds: 15, chars: 21000,
    ideas: true, cover: 'vp002.webp', ...over,
  });
  const write = (rows: unknown[]) => {
    const d = path.join(tmp, 'viral-prompts');
    fs.mkdirSync(path.join(d, 'prompts'), { recursive: true });
    fs.mkdirSync(path.join(d, 'covers'), { recursive: true });
    fs.writeFileSync(path.join(d, 'catalog.json'), JSON.stringify({ source: 'test', importedAt: '2026-12-03T00:00:00.000Z', templates: rows }));
    fs.writeFileSync(path.join(d, 'prompts', 'vp002.md'), 'ULTRA MASTER PROMPT\nSTEP 1 — INSTANTLY GIVE 10 TOPIC IDEAS\n');
    fs.writeFileSync(path.join(d, 'covers', 'vp002.webp'), 'webp');
    resetTemplateCache();
  };
  const viral = (over: Record<string, unknown> = {}) => studioJobCreateSchema.parse({ kind: 'viral', templateRefs: ['vp002'], title: 'Khỉ đột con', lang: 'en', ...over });

  it('đọc catalog, bỏ mục hỏng; thẻ có mã, model gốc, nhóm', async () => {
    write([entry(), { id: 'xx' }, entry({ id: 'vp003', code: 'VP3', category: 'la-la', engine: 'midjourney', cover: '' })]);
    expect(viralTemplates().map((t) => t.id)).toEqual(['vp002', 'vp003']);
    const list = (await listTemplates()).filter((t) => t.kind === 'viral');
    expect(list[0]).toMatchObject({ ref: 'vp002', category: 'viral-animals', ready: true, previewUrl: null, genre: entry().headline,
      viral: { code: 'VP2', engine: 'seedance', aspect: '9:16', ideas: true } });
    expect(list[1]).toMatchObject({ category: 'viral-mixed', viral: { engine: 'other' } }); // giá trị lạ rơi về mặc định
    const d = await templateDetail('viral', 'vp002');
    expect(d?.guidance).toContain('Nano Banana 3');
    expect(d?.guidance).toContain('Seedance');
    expect(d?.durationS).toBe(15);
  });

  it('tạo việc, lời giao việc, MCP trả nguyên văn prompt, ý tưởng → chủ chọn', async () => {
    write([entry()]);
    await expect(createJobs(ctx, viral({ templateRefs: ['vp999'] }))).rejects.toThrow('Viral Shorts');
    await setStudioBot(ctx, 'viral', 'b1', { ui: null });
    const [job] = await createJobs(ctx, viral(), send(() => j({ thread: 'th-v', status: 'working' }, 202)));
    expect(job).toMatchObject({ kind: 'viral', status: 'sent', lang: 'en', ideaPick: 'ask', ideas: [], pickedIdea: null });
    expect(job!.projectDir).toBe(path.join(tmp, 'studio', 'viral', job!.id));
    const msg = buildStudioMessage('viral', [job!], '');
    expect(msg).toContain('master prompt VP2 (vp002)');
    expect(msg).toContain('studio_template_get {kind:"viral"');
    expect(msg).toContain('ideas:[');
    expect(msg).toContain('Seedance');
    expect(msg).not.toContain('mcp__lumreels');

    const call = async (name: string, args: unknown) => {
      const r = (await handleMessage(ctx, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })) as { result: { isError: boolean; content: Array<{ text: string }> } };
      expect(r.result.isError).toBe(false);
      return JSON.parse(r.result.content[0]!.text) as Record<string, unknown>;
    };
    const got = await call('studio_job_get', { id: job!.id });
    expect((got.template as { code: string; prompt?: string }).code).toBe('VP2');
    expect((got.template as { prompt?: string }).prompt).toBeUndefined();
    expect(got.next).toContain('studio_template_get');
    const tpl = await call('studio_template_get', { kind: 'viral', ref: 'VP2' });
    expect(tpl.prompt).toContain('10 TOPIC IDEAS');

    await expect(pickIdea(ctx, job!.id, { index: 1, note: '' })).rejects.toThrow('chưa gửi ý tưởng');
    const upd = await applyBotUpdate(ctx, job!.id, { status: 'review', ideas: ['Khỉ con khóc — mẹ cứu', 'Bé tập đi — khỉ đột dắt'], note: 'Chọn ý tưởng' });
    expect(upd).toMatchObject({ status: 'review', ideas: ['Khỉ con khóc — mẹ cứu', 'Bé tập đi — khỉ đột dắt'], pickedIdea: null });
    await expect(pickIdea(ctx, job!.id, { index: 3, note: '' })).rejects.toThrow('Chỉ có 2');
    const bodies: string[] = [];
    const picked = await pickIdea(ctx, job!.id, { index: 2, note: 'cho bé gái' }, {
      cipher, fetch: (async (_u: string, init?: RequestInit) => { bodies.push(String(init?.body)); return j({ thread: 'th-v', status: 'working' }, 202); }) as typeof fetch,
    });
    expect(picked).toMatchObject({ status: 'working', pickedIdea: 2, ideas: ['Khỉ con khóc — mẹ cứu', 'Bé tập đi — khỉ đột dắt'] });
    expect(bodies[0]).toContain('th-v');
    expect(bodies[0]).toContain('ý tưởng số 2');
    expect(bodies[0]).toContain('cho bé gái');
    // bot gửi danh sách mới: chủ chọn lại
    expect((await applyBotUpdate(ctx, job!.id, { ideas: ['Ý mới'] })).pickedIdea).toBeNull();
  });

  it('route: ảnh bìa, trạng thái thư viện, chọn ý tưởng sai loại', async () => {
    write([entry()]);
    const app = studioRoutes(ctx);
    const th = await app.request('/thumb?kind=viral&ref=vp002');
    expect(th.status).toBe(200);
    expect(th.headers.get('content-type')).toBe('image/webp');
    expect((await app.request('/thumb?kind=viral&ref=..%2F..')).status).toBe(404);
    const st = (await (await app.request('/viral-prompts')).json()) as { templates: number; withCover: number; importedAt: string };
    expect(st).toMatchObject({ templates: 1, withCover: 1, importedAt: '2026-12-03T00:00:00.000Z' });
    const [m] = await createJobs(ctx, input({ templateRefs: ['009'] }));
    const r = await app.request(`/jobs/${m!.id}/pick-idea`, { method: 'POST', body: JSON.stringify({ index: 1 }), headers: { 'content-type': 'application/json' } });
    expect(r.status).toBe(400);
  });
});

describe('mẫu Higgsfield AI & TopView AI (OAuth MCP)', () => {
  it('liệt kê đủ 6 mẫu, ảnh bìa SVG và chi tiết hướng dẫn', async () => {
    const list = await listTemplates();
    const hf = list.filter((t) => t.kind === 'higgsfield');
    const tv = list.filter((t) => t.kind === 'topview');
    expect(hf.map((t) => t.ref)).toEqual(['hf-cinematic-reel', 'hf-product-showcase', 'hf-visual-story']);
    expect(tv.map((t) => t.ref)).toEqual(['tv-avatar-ugc', 'tv-product-url', 'tv-ad-variants']);

    const dHf = await templateDetail('higgsfield', 'hf-cinematic-reel');
    expect(dHf?.guidance).toContain('higgsfield__*');
    expect(dHf?.slots.length).toBeGreaterThan(0);

    const app = studioRoutes(ctx);
    const thHf = await app.request('/thumb?kind=higgsfield&ref=hf-cinematic-reel');
    expect(thHf.status).toBe(200);
    expect(thHf.headers.get('content-type')).toContain('image/svg+xml');
    expect(await thHf.text()).toContain('HIGGSFIELD AI');

    const thTv = await app.request('/thumb?kind=topview&ref=tv-avatar-ugc');
    expect(thTv.status).toBe(200);
    expect(await thTv.text()).toContain('TOPVIEW AI');
  });

  it('tạo việc, lời giao việc, lời sửa và MCP studio_job_get cho higgsfield & topview', async () => {
    await setStudioBot(ctx, 'higgsfield', 'b1', { ui: null });
    await setStudioBot(ctx, 'topview', 'b1', { ui: null });

    const [hfJob] = await createJobs(
      ctx,
      studioJobCreateSchema.parse({ kind: 'higgsfield', templateRefs: ['hf-product-showcase'], title: 'Video sản phẩm A', content: 'Cận cảnh sản phẩm dưới ánh sáng studio', lang: 'vi' }),
      send(() => j({ thread: 'th-hf', status: 'working' }, 202)),
    );
    expect(hfJob).toMatchObject({ kind: 'higgsfield', status: 'sent', lang: 'vi' });
    expect(hfJob!.projectDir).toBe(path.join(tmp, 'studio', 'higgsfield', hfJob!.id));
    const hfMsg = buildStudioMessage('higgsfield', [hfJob!], '');
    expect(hfMsg).toContain('ket_noi_danh_sach');
    expect(hfMsg).toContain('higgsfield__*');
    expect(hfMsg).not.toContain('mcp__lumreels');

    const [tvJob] = await createJobs(
      ctx,
      studioJobCreateSchema.parse({ kind: 'topview', templateRefs: ['tv-avatar-ugc'], title: 'UGC bán hàng', content: 'Hook 3 giây + giới thiệu sản phẩm', lang: 'vi' }),
      send(() => j({ thread: 'th-tv', status: 'working' }, 202)),
    );
    expect(tvJob).toMatchObject({ kind: 'topview', status: 'sent' });
    expect(tvJob!.projectDir).toBe(path.join(tmp, 'studio', 'topview', tvJob!.id));
    const tvMsg = buildStudioMessage('topview', [tvJob!], '');
    expect(tvMsg).toContain('ket_noi_danh_sach');
    expect(tvMsg).toContain('topview__*');

    const call = async (name: string, args: unknown) => {
      const r = (await handleMessage(ctx, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })) as { result: { isError: boolean; content: Array<{ text: string }> } };
      expect(r.result.isError).toBe(false);
      return JSON.parse(r.result.content[0]!.text) as Record<string, unknown>;
    };
    const gotHf = await call('studio_job_get', { id: hfJob!.id });
    expect(gotHf.next).toContain('higgsfield__*');
    const gotTv = await call('studio_job_get', { id: tvJob!.id });
    expect(gotTv.next).toContain('topview__*');
  });
});
