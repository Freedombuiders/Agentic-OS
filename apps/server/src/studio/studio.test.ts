// Video Studio: mẫu, việc, giao bot, theo dõi bộ dựng, video Range, tải lên, đăng ký MCP lumreels.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCipher } from '../crypto.js';
import { openDb } from '../db.js';
import { resetGate } from '../genbot/client.js';
import { handleMessage } from '../mcp/protocol.js';
import { studioJobCreateSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { configureEngine } from './engine.js';
import { ensureLumreelsMcp, resetGenbotMcp } from './genbot-mcp.js';
import { buildStudioMessage } from './message.js';
import { studioRoutes } from './routes.js';
import { createJobs, getJob, listJobs, NO_BOT_MSG, pollStudioJobs, reviseJob } from './service.js';
import { listTemplates, parseGuidance, resetTemplateCache, templateDetail } from './templates.js';
import { setStudioBot } from './bots.js';
import { configureGhost, ensureGhostSkillLink, ghostBotSkill, parseDoctor } from './ghost.js';
import { buildGhostSetupMessage } from './message.js';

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
  ctx.db.prepare("INSERT INTO bots (id, name, role, bot_id, base_url, key_cipher) VALUES ('b1','Bot Video','noi-dung','gb-1','http://127.0.0.1:8800',?)").run(cipher.encrypt('secret-key-1234'));
  engine = () => j({ error: 'down' }, 500);
  configureGhost({ dir: GHOST, skillsDir: path.join(tmp, 'skills') });
  configureEngine({ dir: VENDOR, dataDir: tmp, port: 4400, noSpawn: true, fetch: (async (u: string, init?: RequestInit) => engine(new URL(u), init)) as typeof fetch });
});
afterEach(() => {
  ctx.db.close();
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
    expect(listJobs(ctx)).toHaveLength(0);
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
    expect(getJob(ctx, job!.id)).toMatchObject({ status: 'working', engineJobId: 'abc123' });
    expect((await call('studio_job_update', { id: job!.id, outputPath: '/không/có/file.mp4' })).isError).toBe(true);
    expect((await call('studio_job_update', { id: job!.id, status: 'done' })).isError).toBe(true);
    const mp4 = path.join(tmp, 'out.mp4');
    fs.writeFileSync(mp4, 'x');
    const ok = await call('studio_job_update', { id: job!.id, status: 'done', outputPath: mp4, note: 'xong' });
    expect(ok.isError).toBe(false);
    expect(getJob(ctx, job!.id)).toMatchObject({ status: 'done', outputPath: mp4, botNote: 'xong', videoUrl: `/api/studio/jobs/${job!.id}/video` });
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
    ctx.db.prepare("UPDATE studio_jobs SET status='working', engine_job_id='e1' WHERE id=?").run(job!.id);
    engine = (u) => (u.pathname === '/api/jobs/e1' ? j({ id: 'e1', status: 'done', paths: { dir } }) : j({}, 404));
    ctx.db.prepare("INSERT INTO mkt_content (id, title, body, status, intent_json, source_json, channels_json, assets_json, tags_json, created_by, created_at, updated_at) VALUES ('c1','t','b','draft','{}',?,'[]','[]','[]','bot','x','x')")
      .run(JSON.stringify({ kind: 'studio-job', ref: job!.id }));
    await pollStudioJobs(ctx);
    expect(getJob(ctx, job!.id)).toMatchObject({ status: 'done', outputPath: path.join(dir, 'out.mp4'), contentId: 'c1', previewUrl: `/api/studio/jobs/${job!.id}/preview` });
  });
  it('poller: bộ dựng báo lỗi, và không ném khi bộ dựng tắt', async () => {
    const [job] = await createJobs(ctx, input({ templateRefs: ['009'] }));
    ctx.db.prepare("UPDATE studio_jobs SET status='working', engine_job_id='e2' WHERE id=?").run(job!.id);
    await pollStudioJobs(ctx);
    expect(getJob(ctx, job!.id).status).toBe('working');
    engine = () => j({ status: 'error', error: 'hỏng cảnh' });
    await pollStudioJobs(ctx);
    expect(getJob(ctx, job!.id)).toMatchObject({ status: 'error', error: 'hỏng cảnh' });
  });
});

describe('route', () => {
  it('video: 200 và Range 206, chỉ đuôi video', async () => {
    const [job] = await createJobs(ctx, input({ templateRefs: ['009'] }));
    const app = studioRoutes(ctx);
    const mp4 = path.join(tmp, 'v.mp4');
    fs.writeFileSync(mp4, '0123456789');
    ctx.db.prepare('UPDATE studio_jobs SET output_path=? WHERE id=?').run(mp4, job!.id);
    const full = await app.request(`/jobs/${job!.id}/video`);
    expect(full.status).toBe(200);
    expect(full.headers.get('accept-ranges')).toBe('bytes');
    const part = await app.request(`/jobs/${job!.id}/video`, { headers: { range: 'bytes=2-5' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe('bytes 2-5/10');
    expect(await part.text()).toBe('2345');
    const txt = path.join(tmp, 'secret.txt');
    fs.writeFileSync(txt, 'bí mật');
    ctx.db.prepare('UPDATE studio_jobs SET output_path=? WHERE id=?').run(txt, job!.id);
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
    expect(list).toHaveLength(3);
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
    expect(getJob(ctx, w!.id)).toMatchObject({ status: 'review', videoUrl: `/api/studio/jobs/${w!.id}/video` });
    let hit = 0;
    engine = () => { hit++; return j({}, 500); };
    ctx.db.prepare("UPDATE studio_jobs SET engine_job_id = 'x' WHERE id = ?").run(w!.id);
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
