// Xưởng UGC: tạo việc từ lời có @, giao bot, bot gửi keyframe, chủ duyệt / yêu cầu vẽ lại, báo xong, hàng chờ sản phẩm, API và công cụ MCP.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ugcJobCreateSchema } from '@aios/shared';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';
import { addBotRow } from '../bots/testkit.js';
import { createCast } from '../cast/service.js';
import { createLocation } from '../cast/locations.js';
import { setStudioBot } from '../studio/bots.js';
import {
  addHunt, applyUgcUpdate, approveUgcJob, createUgcJob, getUgcJob, listHunt, setHuntStatus, setUgcBot, submitKeyframes, ugcSettings,
} from './service.js';
import { buildUgcMessage } from './message.js';
import { ugcRoutes } from './routes.js';
import { UGC_TOOLS } from './tools.js';

const cipher = createCipher('test-secret');
let tmp: string;
let ctx: ServerContext;
let sent: { url: string; body: { message?: string } }[];

const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const deps = () => ({
  cipher,
  fetch: (async (u: string, init?: RequestInit) => {
    sent.push({ url: String(u), body: JSON.parse(String(init?.body ?? '{}')) });
    return j({ thread: 'th-1', status: 'working' }, 202);
  }) as typeof fetch,
});
const input = (over: Record<string, unknown> = {}) =>
  ugcJobCreateSchema.parse({ style: 'clone', brief: 'Clone video này với @bella-a ở @cop-xe', sourceUrl: 'https://www.tiktok.com/@x/video/1', ...over });
const img = (name: string) => { const p = path.join(tmp, name); fs.writeFileSync(p, 'png'); return p; };

beforeEach(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-ugc-')));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
  sent = [];
  addBotRow(ctx.db, { id: 'b1', name: 'Bot Clone', role: 'noi-dung', bot_id: 'gb-1', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('secret-key-1234') });
  await createCast(ctx, { name: 'Bella A', role: 'KOL thời trang' });
  await createCast(ctx, { name: 'Thiều Vân Anh', role: 'Dr Maya' });
  await createLocation(ctx, { name: 'Cốp xe SUV, bãi đỗ tuyết', description: 'snowy parking lot' });
});
afterEach(async () => {
  await ctx.db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('bot Xưởng UGC', () => {
  it('chưa chọn thì dùng bot mẫu Flow; chọn riêng thì thắng', async () => {
    expect(ugcSettings(ctx).botId).toBeNull();
    await setStudioBot(ctx, 'flow', 'b1', { ui: null });
    expect(ugcSettings(ctx)).toMatchObject({ botId: 'b1', fromStudio: true, botName: 'Bot Clone' });
    addBotRow(ctx.db, { id: 'b2', name: 'Bot UGC', role: 'noi-dung', bot_id: 'gb-2', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('k2') });
    expect((await setUgcBot(ctx, 'b2', { ui: null })).botName).toBe('Bot UGC');
    expect(ugcSettings(ctx).fromStudio).toBe(false);
  });
});

describe('tạo việc', () => {
  it('giải @, giao bot và hướng dẫn dựng tiếp khi keyframe đạt', async () => {
    await setUgcBot(ctx, 'b1', { ui: null });
    const job = await createUgcJob(ctx, input(), deps());
    expect(job.status).toBe('sent');
    expect(job.refs.map((r) => [r.kind, r.name])).toEqual([['nhan-vat', 'Bella A'], ['boi-canh', 'Cốp xe SUV, bãi đỗ tuyết']]);
    expect(job.title).toBe('Clone TikTok · Bella A');
    expect(job.botName).toBe('Bot Clone');
    expect(fs.existsSync(job.projectDir)).toBe(true);
    const msg = sent[0]!.body.message!;
    expect(msg).toContain(`ugc_job_get {id:"${job.id}"}`);
    expect(msg).toContain('ugc_keyframes_submit');
    expect(msg).toContain('Nếu AIOS trả status rendering, tiếp tục dựng ngay');
    expect(msg).toContain('https://www.tiktok.com/@x/video/1');
  });
  it('chưa có bot thì xếp hàng kèm lỗi', async () => {
    const job = await createUgcJob(ctx, input(), deps());
    expect(job.status).toBe('queued');
    expect(job.error).toMatch(/Chưa chọn bot/);
    expect(sent).toEqual([]);
  });
  it('kiểm đầu vào theo kiểu video', async () => {
    await expect(createUgcJob(ctx, input({ sourceUrl: undefined }), deps())).rejects.toThrow(/link video mẫu/);
    await expect(createUgcJob(ctx, input({ brief: 'Clone ở @cop-xe' }), deps())).rejects.toThrow(/nhân vật/);
    await expect(createUgcJob(ctx, input({ brief: 'Clone với @khong-ai' }), deps())).rejects.toThrow(/Không rõ @khong-ai/);
    await expect(createUgcJob(ctx, input({ style: 'two-people', brief: '@bella-a nói' }), deps())).rejects.toThrow(/cần 2 nhân vật/);
    await expect(createUgcJob(ctx, input({ style: 'front-cam', render: 'motion-copy' }), deps())).rejects.toThrow(/không dựng được/);
  });
  it('lời giao kiểu chép chuyển động nhắc hỏi giá trước', () => {
    const msg = buildUgcMessage({ id: 'ug_1', style: 'motion-copy', title: 't', brief: '@bella-a', sourceUrl: 'https://x', productUrl: null, lang: 'en', render: 'motion-copy', projectDir: '/tmp/x' } as never, 'Chép chuyển động');
    expect(msg).toMatch(/tốn tiền: báo chủ giá trước/);
  });
});

describe('keyframe và duyệt', () => {
  it('dựng Flow ngay khi đủ cảnh và khung hình đều đạt', async () => {
    await setUgcBot(ctx, 'b1', { ui: null });
    const job = await createUgcJob(ctx, input(), deps());
    const keyframes = [1, 2, 3].map((scene) => ({
      scene, label: `Cảnh ${scene}`, file: img(`auto-${scene}.png`),
      scores: [{ character: 'Bella A', score: 9, pass: true }],
    }));
    const submitted = await submitKeyframes(ctx, job.id, { keyframes });
    expect(submitted.status).toBe('rendering');
    expect(submitted.keyframes.map((k) => k.status)).toEqual(['approved', 'approved', 'approved']);
    expect(sent).toHaveLength(1);
  });

  it('bot gửi keyframe → chờ duyệt → chủ yêu cầu vẽ lại 1 cảnh → gửi lại → duyệt hết → xong', async () => {
    await setUgcBot(ctx, 'b1', { ui: null });
    const job = await createUgcJob(ctx, input(), deps());
    const k1 = img('k1.png'), k2 = img('k2.png'), k3 = img('k3.png');
    await expect(submitKeyframes(ctx, job.id, { keyframes: [{ scene: 1, label: 'Hook', file: path.join(tmp, 'nope.png'), scores: [] }] })).rejects.toThrow(/Không thấy file/);
    let j1 = await submitKeyframes(ctx, job.id, { note: 'kịch bản', keyframes: [
      { scene: 2, label: 'Proof', file: k2, scores: [{ character: 'Bella A', score: 8, pass: true }] },
      { scene: 1, label: 'Hook', file: k1, scores: [{ character: 'Bella A', score: 9, pass: true }] },
      { scene: 3, label: 'CTA', file: k3, scores: [{ character: 'Bella A', score: 6, pass: false, issues: ['mặt hẹp'] }] },
    ] });
    expect(j1.status).toBe('review');
    expect(j1.keyframes.map((k) => k.scene)).toEqual([1, 2, 3]);
    expect(j1.botNote).toBe('kịch bản');

    j1 = await approveUgcJob(ctx, job.id, { redo: [{ scene: 3, note: 'mặt chưa giống' }], note: '' }, deps());
    expect(j1.status).toBe('working');
    expect(j1.keyframes.map((k) => k.status)).toEqual(['approved', 'approved', 'redo']);
    expect(sent.at(-1)!.body.message).toMatch(/VẼ LẠI[\s\S]*Cảnh 3: mặt chưa giống/);

    const k3b = img('k3b.png');
    j1 = await submitKeyframes(ctx, job.id, { keyframes: [
      { scene: 1, label: 'Hook', file: k1, scores: [] }, { scene: 2, label: 'Proof', file: k2, scores: [] }, { scene: 3, label: 'CTA', file: k3b, scores: [] },
    ] });
    expect(j1.keyframes.map((k) => k.status)).toEqual(['approved', 'approved', 'pending']);

    j1 = await approveUgcJob(ctx, job.id, { redo: [], note: 'giữ nhạc nền nhẹ' }, deps());
    expect(j1.status).toBe('rendering');
    expect(sent.at(-1)!.body.message).toMatch(/ĐÃ DUYỆT[\s\S]*giữ nhạc nền nhẹ/);

    await expect(applyUgcUpdate(ctx, job.id, { status: 'done' })).rejects.toThrow(/outputPath/);
    const out = img('final.mp4');
    j1 = await applyUgcUpdate(ctx, job.id, { status: 'done', outputPath: out, note: 'xong' });
    expect(j1).toMatchObject({ status: 'done', outputPath: out, botNote: 'xong', error: null });
  });
  it('duyệt cảnh không có thì báo lỗi', async () => {
    await setUgcBot(ctx, 'b1', { ui: null });
    const job = await createUgcJob(ctx, input(), deps());
    await expect(approveUgcJob(ctx, job.id, { redo: [], note: '' }, deps())).rejects.toThrow(/chưa gửi keyframe/);
    await submitKeyframes(ctx, job.id, { keyframes: [{ scene: 1, label: 'Hook', file: img('a.png'), scores: [] }] });
    await expect(approveUgcJob(ctx, job.id, { redo: [{ scene: 4, note: '' }], note: '' }, deps())).rejects.toThrow(/Không có cảnh 4/);
  });
});

describe('săn sản phẩm', () => {
  it('thêm, bỏ trùng link, đổi trạng thái, đánh dấu đã dùng khi tạo việc', async () => {
    const r = await addHunt(ctx, [
      { title: 'Quần da báo', url: 'https://shop/1', price: '$34', commission: '$6', revenue7d: '$82k', creators: 176, hasAds: true },
      { title: 'Quần da báo (trùng)', url: 'https://shop/1', hasAds: false },
    ], 'kalodata');
    expect(r).toMatchObject({ skipped: 1 });
    const item = r.added[0]!;
    expect(item).toMatchObject({ source: 'kalodata', status: 'waiting', hasAds: true, creators: 176 });
    expect((await setHuntStatus(ctx, item.id, 'saved')).status).toBe('saved');
    expect(await listHunt(ctx, 'waiting')).toEqual([]);
    await setUgcBot(ctx, 'b1', { ui: null });
    await createUgcJob(ctx, input({ huntId: item.id, productUrl: 'https://shop/1' }), deps());
    expect((await listHunt(ctx))[0]!.status).toBe('used');
  });
});

describe('API và công cụ MCP', () => {
  it('tạo việc qua API, lỗi kiểm đầu vào trả 400, ảnh keyframe phục vụ được', async () => {
    await setUgcBot(ctx, 'b1', { ui: null });
    const app = ugcRoutes(ctx, deps());
    const bad = await app.request('/jobs', { method: 'POST', body: JSON.stringify({ style: 'clone', brief: '@bella-a' }) });
    expect(bad.status).toBe(400);
    const res = await app.request('/jobs', { method: 'POST', body: JSON.stringify({ style: 'mirror', brief: 'Soi gương @bella-a' }) });
    expect(res.status).toBe(201);
    const job = (await res.json()) as { id: string };
    await submitKeyframes(ctx, job.id, { keyframes: [{ scene: 1, label: 'Mirror', file: img('m.png'), scores: [] }] });
    const pic = await app.request(`/jobs/${job.id}/keyframes/1`);
    expect(pic.status).toBe(200);
    expect(pic.headers.get('content-type')).toBe('image/png');
    expect((await app.request(`/jobs/${job.id}/keyframes/9`)).status).toBe(404);
    expect((await app.request('/jobs/ug_khong')).status).toBe(404);
  });
  it('ugc_job_get trả refs đầy đủ; ugc_hunt_add đổ vào hàng chờ', async () => {
    await setUgcBot(ctx, 'b1', { ui: null });
    const job = await createUgcJob(ctx, input(), deps());
    const get = UGC_TOOLS.find((t) => t.name === 'ugc_job_get')!;
    const out = (await get.run(ctx, { id: job.id } as never)) as { refs: { name: string; howTo: string }[]; styleName: string };
    expect(out.styleName).toBe('Clone TikTok');
    expect(out.refs.map((r) => r.name)).toEqual(['Bella A', 'Cốp xe SUV, bãi đỗ tuyết']);
    expect(out.refs[0]!.howTo).toMatch(/cast_refs/);
    const add = UGC_TOOLS.find((t) => t.name === 'ugc_hunt_add')!;
    expect(await add.run(ctx, add.schema.parse({ items: [{ title: 'Giày', url: 'https://shop/2' }] }) as never)).toEqual({ added: 1, skipped: 0 });
    expect((await getUgcJob(ctx, job.id)).status).toBe('sent');
  });
});

describe('ghép đôi GenBot và tạo bot ugc-clone-video', () => {
  it('đổi mã lấy token, gửi kèm Bearer, tạo bot + SOUL + skill + liên kết, chọn cho Xưởng UGC', async () => {
    const { pairGenbot, genbotDeviceStatus, unpairGenbot } = await import('../genbot/device.js');
    const { ensureUgcBot } = await import('./bot.js');
    const UI = 'http://127.0.0.1:8799';
    const calls: { m: string; p: string; auth: string | null; body: Record<string, unknown> }[] = [];
    const bots: { id: string; name: string; soul: string; skills: { name: string; enabled: boolean }[]; api: boolean }[] = [];
    const f = (async (u: string, init?: RequestInit) => {
      const url = new URL(u); const m = init?.method ?? 'GET'; const p = url.pathname;
      const h = (init?.headers ?? {}) as Record<string, string>;
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      calls.push({ m, p, auth: h.Authorization ?? null, body });
      if (m === 'POST' && p === '/api/auth/pair') return body.code === 'ABC-123' ? j({ token: 'omb_sess_x' }) : j({ error: 'bad code' }, 400);
      if (!h.Authorization && m !== 'GET') return j({ error: 'forbidden: this change must come from the desktop app or a paired device' }, 403);
      if (m === 'GET' && p === '/api/bots') return j({ bots: bots.map((b) => ({ id: b.id, name: b.name })) });
      if (m === 'POST' && p === '/api/bots') { bots.push({ id: 'gb-ugc', name: body.name as string, soul: '', skills: [], api: false }); return j({ bot: { id: 'gb-ugc' } }); }
      const b = bots.find((x) => p.includes(x.id));
      if (b && m === 'GET' && p.endsWith('/soul')) return j({ soul: b.soul });
      if (b && m === 'PATCH' && p === `/api/bots/${b.id}`) { b.soul = body.soul as string; return j({ ok: true }); }
      if (b && m === 'GET' && p.endsWith('/skills')) return j({ skills: b.skills });
      if (b && m === 'POST' && p.endsWith('/skill-template')) { b.skills.push({ name: body.name as string, enabled: true }); return j({ ok: true }); }
      if (b && m === 'GET' && p.endsWith('/bot-api')) return j({ enabled: b.api, url: `${UI}/hooks/api/bots/${b.id}/messages` });
      if (b && m === 'POST' && p.endsWith('/bot-api')) { b.api = true; return j({ key: 'bot-key-1' }); }
      if (b && p.endsWith('/acts-as-owner')) return j({ ok: true });
      return j({ error: `unexpected ${m} ${p}` }, 404);
    }) as typeof fetch;

    await expect(ensureUgcBot(ctx, { fetch: f, ui: UI, cipher })).rejects.toThrow(/chưa ghép đôi/);
    await expect(pairGenbot(ctx, 'sai', { fetch: f, ui: UI, cipher })).rejects.toThrow(/không nhận mã/);
    expect((await pairGenbot(ctx, 'ABC-123', { fetch: f, ui: UI, cipher })).paired).toBe(true);
    expect(genbotDeviceStatus(ctx).paired).toBe(true);

    const r = await ensureUgcBot(ctx, { fetch: f, ui: UI, cipher });
    expect(r).toMatchObject({ genbotBotId: 'gb-ugc', created: true, soulUpdated: true, botName: 'ugc-clone-video', fromStudio: false });
    expect(bots[0]!.soul).toMatch(/ugc_keyframes_submit/);
    expect(calls.filter((c) => c.m !== 'GET' && c.p !== '/api/auth/pair').every((c) => c.auth === 'Bearer omb_sess_x')).toBe(true);
    expect(ugcSettings(ctx).botName).toBe('ugc-clone-video');

    const again = await ensureUgcBot(ctx, { fetch: f, ui: UI, cipher });
    expect(again).toMatchObject({ created: false, soulUpdated: false });
    expect(bots).toHaveLength(1);
    expect((await unpairGenbot(ctx)).paired).toBe(false);
  });
});
