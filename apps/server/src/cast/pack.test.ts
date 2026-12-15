// Bộ ảnh nhân vật, chọn ảnh tham chiếu theo cảnh, cổng chấm độ giống, thư viện bối cảnh, công cụ MCP.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as engines from './engines.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pickRefs, refsPromptLine, shotKindOf, type CastImageEngine } from '@aios/shared';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { castRoutes } from './routes.js';
import { createCast, getCast, saveCastImage } from './service.js';
import { addPackImage, deletePackImage, generatePack, packPrompt, setPackImageStatus } from './pack.js';
import { judgePrompt, parseVerdict } from './judge.js';
import { createLocation, generateLocation, getLocation, locationImageFor, locationPrompt } from './locations.js';
import { CAST_TOOLS } from './tools.js';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fe0dc7d9b60000000049454e44ae426082', 'hex');
let tmp: string;
let ctx: ServerContext;
let made: Array<{ engine: CastImageEngine; prompt: string; refs: string[]; aspect: string }>;
let scores: number[];
let judged: Array<{ prompt: string; images: string[] }>;

const fakeImage = async (_c: ServerContext, engine: CastImageEngine, prompt: string, refs: string[], aspect: string) => {
  made.push({ engine, prompt, refs, aspect });
  const file = path.join(tmp, `gen-${made.length}.png`);
  fs.writeFileSync(file, PNG);
  return { file, cleanup: () => {} };
};
const fakeJudge = async (_c: ServerContext, prompt: string, images: string[]) => {
  judged.push({ prompt, images });
  const s = scores.shift() ?? 9;
  return `Sure: {"score": ${s}, "same_person": ${s >= 7}, "issues": ${s >= 7 ? '[]' : '["nose is wider"]'}}`;
};
const deps = { packImage: fakeImage, judge: fakeJudge, locationImage: fakeImage };

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-pack-')));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
  made = [];
  scores = [];
  judged = [];
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const girl = { name: 'Ngọc Anh', look: 'Vietnamese young woman aged 22, long black hair.' };
const tool = (name: string) => CAST_TOOLS.find((t) => t.name === name)!;

describe('KOL Studio', () => {
  const request = { roles: ['studio'], count: 2, aspect: '16:9', prompt: 'Pose: seated. Setting: beach.' };

  it('uses identity then composition and saves separate photos without replacing the front', async () => {
    const c = await saveCastImage(ctx, (await createCast(ctx, girl)).id, PNG);
    const composition = path.join(tmp, 'studio', 'uploads', 'scene.png');
    fs.mkdirSync(path.dirname(composition), { recursive: true });
    fs.writeFileSync(composition, PNG);
    const { done } = await generatePack(ctx, c, { ...request, composition }, deps);
    await done;
    expect(made).toHaveLength(2);
    expect(made[0]).toMatchObject({ refs: [c.imagePath, composition], aspect: '16:9', prompt: expect.stringContaining(request.prompt) });
    expect(judged).toHaveLength(0);
    const after = await getCast(ctx, c.id);
    expect(after.imagePath).toBe(c.imagePath);
    expect(after.images.filter(i => i.role === 'studio' && i.status === 'draft' && i.path)).toHaveLength(2);
  });

  it('lets a chat agent generate once and retrieve only this KOL’s finished files', async () => {
    const c = await saveCastImage(ctx, (await createCast(ctx, girl)).id, PNG);
    const generate = tool('cast_studio_generate');
    const status = tool('cast_studio_status');
    const runner = vi.spyOn(engines, 'defaultImageRunner').mockImplementation(fakeImage);
    try {
      const args = generate.schema.parse({ character: c.name, prompt: 'Cười nhẹ bên cửa sổ' });
      const job = await generate.run(ctx, args as never) as { character: string; ids: string[] };
      expect(job.character).toBe(c.id);
      expect(job.ids).toHaveLength(1);
      const result = await status.run(ctx, status.schema.parse(job) as never);
      expect(result).toMatchObject({ done: true, images: [{ id: job.ids[0], status: 'ready', file: expect.stringContaining(c.id) }] });
      expect(runner).toHaveBeenCalledTimes(1);
      expect(made[0]).toMatchObject({ aspect: '3:4', prompt: expect.stringContaining('Cười nhẹ bên cửa sổ') });
      await expect(status.run(ctx, { character: c.id, ids: [c.images[0]!.id], waitSeconds: 0 } as never)).rejects.toThrow(/Studio/);
    } finally {
      runner.mockRestore();
    }
  });

  it('requires a front and rejects invalid counts and non-upload references', async () => {
    const initial = await createCast(ctx, girl);
    await expect(generatePack(ctx, initial, request, deps)).rejects.toThrow(/front/);
    const c = await saveCastImage(ctx, initial.id, PNG);
    await expect(generatePack(ctx, c, { ...request, count: 5 }, deps)).rejects.toThrow();
    await expect(generatePack(ctx, c, { ...request, composition: c.imagePath }, deps)).rejects.toThrow(/bố cục/);
    expect(made).toHaveLength(0);
  });
});

describe('identity pack', () => {
  it('needs an approved front before other angles', async () => {
    const c = await createCast(ctx, girl);
    await expect(generatePack(ctx, await getCast(ctx, c.id), { roles: ['profile'] }, deps)).rejects.toThrow(/ảnh chuẩn \(front\)/);
    await expect(generatePack(ctx, await getCast(ctx, c.id), { roles: ['outfit'] }, deps)).rejects.toThrow(/bộ đồ/);
  });

  it('draws the first front from the look without judging, as a draft', async () => {
    const c = await createCast(ctx, girl);
    const { images, done } = await generatePack(ctx, await getCast(ctx, c.id), { roles: ['front'], engine: 'nano-banana-3' }, deps);
    expect(images[0]).toMatchObject({ role: 'front', status: 'generating', source: 'nano-banana-3' });
    await done;
    const after = await getCast(ctx, c.id);
    expect(made[0]).toMatchObject({ engine: 'nano-banana-3', refs: [], aspect: '3:4' });
    expect(made[0]!.prompt).toContain(girl.look);
    expect(judged).toHaveLength(0);
    expect(after.images[0]).toMatchObject({ status: 'draft' });
    expect(after.imagePath).toBeNull(); // chưa duyệt thì chưa là ảnh chuẩn
    await setPackImageStatus(ctx, c.id, after.images[0]!.id, 'approved');
    expect((await getCast(ctx, c.id)).imagePath).toBe(after.images[0]!.path);
  });

  it('generates angles from the front, judges them and retries below the threshold', async () => {
    const c = await saveCastImage(ctx, (await createCast(ctx, girl)).id, PNG);
    scores = [9, 4, 5, 9]; // three_quarter qua ngay; profile trượt 2 lần rồi qua
    const { done } = await generatePack(ctx, c, { roles: ['three_quarter', 'profile'] }, deps);
    await done;
    expect(made).toHaveLength(4);
    expect(made.every((m) => m.engine === 'chatgpt' && m.refs[0] === c.imagePath)).toBe(true);
    expect(made[2]!.prompt).toContain('nose is wider'); // lỗi lần trước vào prompt lần sau
    expect(judged[0]!.images).toEqual([c.imagePath, expect.stringContaining(path.join('cast', c.id))]);
    const after = await getCast(ctx, c.id);
    const p = after.images.find((i) => i.role === 'profile')!;
    expect(p).toMatchObject({ status: 'draft', score: 9 });
    expect(fs.readdirSync(path.join(tmp, 'cast', c.id))).toHaveLength(3); // front + 3/4 + profile: file của 2 lần trượt đã xoá
  });

  it('keeps the last attempt as a draft with its low score after 3 tries, and marks failures', async () => {
    const c = await saveCastImage(ctx, (await createCast(ctx, girl)).id, PNG);
    scores = [3, 3, 3];
    await (await generatePack(ctx, c, { roles: ['smile'] }, deps)).done;
    expect((await getCast(ctx, c.id)).images.find((i) => i.role === 'smile')).toMatchObject({ status: 'draft', score: 3 });
    const broken = async () => { throw new Error('Codex đang hết lượt, thử lại sau.'); };
    await (await generatePack(ctx, await getCast(ctx, c.id), { roles: ['neutral'] }, { packImage: broken, judge: fakeJudge })).done;
    expect((await getCast(ctx, c.id)).images.find((i) => i.role === 'neutral')).toMatchObject({ status: 'failed', note: 'Codex đang hết lượt, thử lại sau.' });
  });

  it('approving one image rejects the previous approved one of the same role; pack is complete with 4 roles', async () => {
    const c = await saveCastImage(ctx, (await createCast(ctx, girl)).id, PNG);
    const a = await addPackImage(ctx, c.id, 'profile', PNG, { source: 'upload', status: 'approved' });
    const b = await addPackImage(ctx, c.id, 'profile', PNG, { source: 'upload' });
    await setPackImageStatus(ctx, c.id, b.id, 'approved');
    let now = await getCast(ctx, c.id);
    expect(now.images.find((i) => i.id === a.id)!.status).toBe('rejected');
    expect(now.packComplete).toBe(false);
    await addPackImage(ctx, c.id, 'three_quarter', PNG, { source: 'upload', status: 'approved' });
    await addPackImage(ctx, c.id, 'full_body', PNG, { source: 'upload', status: 'approved' });
    now = await getCast(ctx, c.id);
    expect(now.packComplete).toBe(true);
    // Xoá ảnh front duy nhất → nhân vật mất ảnh chuẩn.
    const front = now.images.find((i) => i.role === 'front')!;
    await deletePackImage(ctx, c.id, front.id);
    expect((await getCast(ctx, c.id)).imagePath).toBeNull();
  });

  it('routes: upload a role image, list, approve, serve, settings', async () => {
    const app = castRoutes(ctx, deps);
    const c = await createCast(ctx, girl);
    const up = await app.request(`/${c.id}/images/full_body`, { method: 'PUT', body: PNG });
    const img = ((await up.json()) as { character: { images: Array<{ id: string; status: string }> } }).character.images[0]!;
    expect(img.status).toBe('draft');
    const ok = await app.request(`/${c.id}/images/${img.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) });
    expect(ok.status).toBe(200);
    expect((await app.request(`/${c.id}/images/${img.id}/file`)).headers.get('content-type')).toBe('image/png');
    expect((await app.request(`/${c.id}/images/nope`, { method: 'PUT', body: PNG })).status).toBe(400);
    const gen = await app.request(`/${c.id}/images/generate`, { method: 'POST', body: JSON.stringify({ roles: ['profile'] }) });
    expect(gen.status).toBe(400); // chưa có front
    const s = await app.request('/settings', { method: 'PUT', body: JSON.stringify({ engine: 'nano-banana-3', threshold: 8 }) });
    expect(await s.json()).toMatchObject({ engine: 'nano-banana-3', threshold: 8 });
    expect((await app.request('/settings', { method: 'PUT', body: JSON.stringify({ engine: 'flux' }) })).status).toBe(400);
  });

  it('prompt keeps the face from references and never re-describes it', () => {
    const p = packPrompt('profile', girl, { hasRefs: true });
    expect(p).toContain('SAME person');
    expect(p).toContain('side profile');
    expect(p).not.toContain(girl.look);
    expect(packPrompt('outfit', girl, { hasRefs: true, outfit: 'a navy suit.' })).toContain('Wearing a navy suit.');
  });
});

describe('pickRefs', () => {
  const img = (role: string, p: string, status = 'approved', outfit = '') => ({ role: role as never, path: p, status: status as never, outfit, createdAt: '2026-12-14' });
  const anh = { name: 'Anh', images: [img('front', '/a/front'), img('three_quarter', '/a/34'), img('profile', '/a/pro'), img('full_body', '/a/full'), img('outfit', '/a/suit', 'approved', 'navy suit'), img('smile', '/a/x', 'draft')] };
  const hung = { name: 'Hùng', images: [img('front', '/h/front')] };

  it('reads the shot kind', () => {
    expect(shotKindOf('Close-up on her face')).toBe('close');
    expect(shotKindOf('side profile, looking out the window')).toBe('profile');
    expect(shotKindOf('full body walking down the street')).toBe('full');
    expect(shotKindOf('medium two-shot at the table')).toBe('medium');
    expect(shotKindOf('cận cảnh khuôn mặt')).toBe('close');
  });

  it('one person: front + matching angle + location, max 3', () => {
    expect(pickRefs([anh], 'close-up', '/loc').images).toEqual(['/a/front', '/a/34', '/loc']);
    expect(pickRefs([anh], 'side profile').images).toEqual(['/a/front', '/a/pro']);
    expect(pickRefs([anh], 'full body walking', '/loc').images).toEqual(['/a/front', '/a/full', '/loc']);
    expect(pickRefs([{ ...anh, outfit: 'Navy Suit' }], 'medium', '/loc').images).toEqual(['/a/front', '/a/suit', '/loc']);
    expect(pickRefs([anh], 'close-up', '/loc').engine).toBe('nano-banana-3');
  });

  it('two people: both fronts + location; three people switch to ChatGPT', () => {
    expect(pickRefs([anh, hung], 'medium two-shot', '/loc').images).toEqual(['/a/front', '/h/front', '/loc']);
    const three = pickRefs([anh, hung, { name: 'Lan', images: [img('front', '/l/front')] }], 'wide', '/loc');
    expect(three).toMatchObject({ engine: 'chatgpt', images: ['/a/front', '/h/front', '/l/front', '/loc'] });
  });

  it('reports people with no approved image and writes the prompt line', () => {
    const p = pickRefs([anh, { name: 'Mới', images: [img('front', '/m', 'draft')] }], 'medium');
    expect(p.missing).toEqual(['Mới']);
    expect(refsPromptLine(p)).toBe('References: reference image 1 = Anh, front view. People must look exactly like their reference images (same face, hair, skin, build); do not redesign them.');
  });
});

describe('judge', () => {
  it('parses the JSON verdict and clamps the score', () => {
    expect(parseVerdict('ok {"score": 8.5, "same_person": true, "issues": []}')).toEqual({ score: 8.5, samePerson: true, issues: [] });
    expect(parseVerdict('{"score": 14, "issues": ["hair shorter", 3]}')).toEqual({ score: 10, samePerson: true, issues: ['hair shorter'] });
    expect(() => parseVerdict('no idea')).toThrow(/không trả điểm/);
    expect(judgePrompt(2, 'Anh')).toMatch(/^Images 1-2 are approved reference photos of one person \(Anh\)/);
  });

  it('cast_judge tool scores a frame against the front', async () => {
    const c = await saveCastImage(ctx, (await createCast(ctx, girl)).id, PNG);
    const frame = path.join(tmp, 'frame.png');
    fs.writeFileSync(frame, PNG);
    // Công cụ dùng Codex thật: chỉ kiểm phần lỗi khi không có ảnh chuẩn để so.
    const empty = await createCast(ctx, { name: 'Trống' });
    await expect(tool('cast_judge').run(ctx, { character: empty.id, file: frame } as never)).rejects.toThrow(/Chưa có ảnh chuẩn/);
    expect(c.imagePath).toBeTruthy();
  });
});

describe('locations', () => {
  it('creates, generates (Nano Banana 3 by default), approves and feeds cast_refs', async () => {
    const l = await createLocation(ctx, { name: 'Phòng khách', description: 'small Hanoi living room, green sofa, wooden shelf', lighting: 'warm window light from the left' });
    const { done } = await generateLocation(ctx, l.id, { ratios: ['9:16', '16:9'] }, fakeImage);
    await done;
    expect(made.map((m) => [m.engine, m.aspect])).toEqual([['nano-banana-3', '9:16'], ['nano-banana-3', '16:9']]);
    expect(made[0]!.prompt).toContain('NO people');
    let now = await getLocation(ctx, 'phòng khách');
    expect(now.images.map((i) => i.status)).toEqual(['draft', 'draft']);
    expect(locationImageFor(now)).toBeNull(); // chưa duyệt
    const app = castRoutes(ctx, deps);
    expect((await app.request(`/locations/${l.id}/image/9x16`, { method: 'PATCH', body: JSON.stringify({ approved: true }) })).status).toBe(200);
    now = await getLocation(ctx, l.id);
    expect(locationImageFor(now, '16:9')).toBe(now.images.find((i) => i.ratio === '9:16')!.path); // rơi về tỉ lệ đã duyệt

    const c = await saveCastImage(ctx, (await createCast(ctx, girl)).id, PNG);
    const r = (await tool('cast_refs').run(ctx, { characters: ['ngọc anh'], shot: 'close-up', location: 'Phòng khách', ratio: '9:16' } as never)) as { images: string[]; refsLine: string };
    expect(r.images).toEqual([c.imagePath, now.images.find((i) => i.ratio === '9:16')!.path]);
    expect(r.refsLine).toContain('reference image 2 = the location');
    expect(locationPrompt({ name: 'x', description: '', lighting: '', palette: '' })).toContain('clearly visible light source');
  });

  it('location_save tool and description guard', async () => {
    const l = await createLocation(ctx, { name: 'Trống' });
    await expect(generateLocation(ctx, l.id, {}, fakeImage)).rejects.toThrow(/Tả bối cảnh/);
    const shot = path.join(tmp, 'room.png');
    fs.writeFileSync(shot, PNG);
    const out = (await tool('location_save').run(ctx, { name: 'Quán cà phê', description: 'corner cafe', image: shot, ratio: '16:9' } as never)) as { saved: string; location: { images: Array<{ ratio: string }> } };
    expect(out).toMatchObject({ saved: 'created', location: { images: [{ ratio: '16:9' }] } });
  });
});
