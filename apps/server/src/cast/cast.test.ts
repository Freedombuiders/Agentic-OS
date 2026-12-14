// Thư viện nhân vật: CRUD, ảnh tham chiếu, Codex vẽ chân dung (giả), công cụ MCP cho bot.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { castRoutes } from './routes.js';
import { castForBot, createCast, drawCastPortrait, findCast, getCast, importCastImage, portraitPrompt, syncCastFlow } from './service.js';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fe0dc7d9b60000000049454e44ae426082', 'hex');
let tmp: string;
let ctx: ServerContext;
type Drawn = { prompt: string; images: string[] };
let drawn: Drawn[];
let cleaned = 0;
const fakeCodex = async (_ctx: ServerContext, prompt: string, images: string[]) => {
  drawn.push({ prompt, images });
  const file = path.join(tmp, `drawn-${drawn.length}.png`);
  fs.writeFileSync(file, PNG);
  return { file, cleanup: () => { cleaned++; } };
};

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-cast-')));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
  drawn = [];
  cleaned = 0;
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const girl = {
  name: 'Ngọc Anh', role: 'con gái', look: 'Vietnamese young woman aged 22, long black hair with see-through bangs.',
  voiceBase: 'Achernar', voiceStyle: 'a young Northern Vietnamese (Hanoi) woman, clear, bright, speaking FAST', voiceSample: 'Bố ơi!',
};

describe('cast routes', () => {
  it('creates, uploads an image, edits, serves and deletes', async () => {
    const app = castRoutes(ctx, { image: fakeCodex });
    const made = await app.request('/', { method: 'POST', body: JSON.stringify(girl), headers: { 'content-type': 'application/json' } });
    expect(made.status).toBe(201);
    const { character } = (await made.json()) as { character: { id: string; hasImage: boolean; voiceBase: string } };
    expect(character.voiceBase).toBe('Achernar');
    expect(character.hasImage).toBe(false);

    const dup = await app.request('/', { method: 'POST', body: JSON.stringify({ name: 'ngọc anh' }) });
    expect(dup.status).toBe(409);

    const up = await app.request(`/${character.id}/image`, { method: 'PUT', body: PNG });
    expect(((await up.json()) as { character: { hasImage: boolean } }).character.hasImage).toBe(true);
    const img = await app.request(`/${character.id}/image`);
    expect(img.headers.get('content-type')).toBe('image/png');

    const bad = await app.request(`/${character.id}/image`, { method: 'PUT', body: Buffer.from('not an image') });
    expect(bad.status).toBe(400);

    const patched = await app.request(`/${character.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'con gái út' }) });
    const p = ((await patched.json()) as { character: { role: string; look: string; voiceStyle: string } }).character;
    expect(p.role).toBe('con gái út');
    expect(p.look).toBe(girl.look); // trường không gửi lên giữ nguyên
    expect(p.voiceStyle).toBe(girl.voiceStyle);

    const badVoice = await app.request(`/${character.id}`, { method: 'PATCH', body: JSON.stringify({ voiceBase: 'Leda' }) });
    expect(badVoice.status).toBe(400);

    const file = (await getCast(ctx, character.id)).imagePath!;
    expect((await app.request(`/${character.id}`, { method: 'DELETE' })).status).toBe(200);
    expect(fs.existsSync(file)).toBe(false);
    expect((await app.request(`/${character.id}`)).status).toBe(404);
  });
});

describe('drawCastPortrait', () => {
  it('draws from the look, then redraws keeping the current face as reference', async () => {
    const c = await createCast(ctx, girl);
    const first = await drawCastPortrait(ctx, c.id, undefined, { image: fakeCodex });
    expect(first.hasImage).toBe(true);
    expect(drawn[0]!.images).toEqual([]);
    expect(drawn[0]!.prompt).toContain(girl.look);
    expect(drawn[0]!.prompt).not.toContain('attached reference');

    const app = castRoutes(ctx, { image: fakeCodex });
    const res = await app.request(`/${c.id}/portrait`, { method: 'POST', body: JSON.stringify({ note: 'smiling, pink spa uniform' }) });
    expect(res.status).toBe(200);
    expect(drawn[1]!.images).toEqual([first.imagePath]);
    expect(drawn[1]!.prompt).toContain('smiling, pink spa uniform.');
    expect(drawn[1]!.prompt).toContain('attached reference image');
    // Ảnh chuẩn cũ không bị xoá mà chuyển sang "rejected" trong bộ ảnh (vẫn khôi phục được).
    const after = await getCast(ctx, c.id);
    expect(after.imagePath).not.toBe(first.imagePath);
    expect(after.images.filter((i) => i.role === 'front').map((i) => i.status)).toEqual(['approved', 'rejected']);
    expect(after.images.find((i) => i.status === 'rejected')!.path).toBe(first.imagePath);
    expect(cleaned).toBe(2);
  });

  it('needs a look and reports Codex failures', async () => {
    const empty = await createCast(ctx, { name: 'Trống' });
    await expect(drawCastPortrait(ctx, empty.id, undefined, { image: fakeCodex })).rejects.toThrow(/mô tả ngoại hình/);
    const c = await createCast(ctx, { name: 'Ai đó', look: 'someone' });
    const broken = async () => { throw new Error('Chưa đăng nhập Codex.'); };
    await expect(drawCastPortrait(ctx, c.id, undefined, { image: broken })).rejects.toThrow('Codex không vẽ được: Chưa đăng nhập Codex.');
    expect(portraitPrompt({ look: 'a man', hasImage: false })).toMatch(/^Photorealistic reference portrait photo of exactly one person: a man\./);
  });
});

describe('bot view', () => {
  it('finds by name and gives the prompt voice block', async () => {
    await createCast(ctx, girl);
    const c = await findCast(ctx, 'ngọc anh');
    const b = castForBot(c);
    expect(b.voiceBlock).toMatch(/^VOICE LOCK: .+ VOICE \(/);
    expect(b.voiceBlock).toContain(girl.voiceStyle.replace(/[.\s]+$/, ''));
    expect(b.voiceBlock).toMatch(/same voice across all clips\)\.$/);
    expect(b.voice).toEqual({ base: 'Achernar', style: girl.voiceStyle, sample: 'Bố ơi!' });
    await expect((async () => await findCast(ctx, 'Không có'))()).rejects.toThrow(/Không thấy/);
  });

  it('gắn 1 project Google Flow riêng và đăng ký nhân vật + giọng cố định', async () => {
    const c = await createCast(ctx, girl);
    const calls: Array<{ method: string; args: unknown }> = [];
    const flow = async <T = unknown>(method: string, args?: unknown): Promise<T> => {
      calls.push({ method, args });
      if (method === 'new_project') return { id: 'proj-123', url: 'https://flow.google.com/project/proj-123', title: 'Cast · Ngọc Anh' } as T;
      return { name: 'Ngọc Anh', use_as: 'asset:Ngọc Anh' } as T;
    };
    const synced = await syncCastFlow(ctx, c.id, { registerCharacter: true }, { flow });
    expect(synced).toMatchObject({
      flowProjectId: 'proj-123',
      flowProjectUrl: 'https://flow.google.com/project/proj-123',
      flowProjectTitle: 'Cast · Ngọc Anh',
      flowCharacterName: 'Ngọc Anh',
    });
    expect(calls.map((x) => x.method)).toEqual(['new_project', 'character']);
    expect(calls[1]?.args).toMatchObject({ name: 'Ngọc Anh', voice: 'Achernar', voice_style: girl.voiceStyle, voice_name: 'Ngọc Anh Voice' });
    expect(castForBot(synced).flowProject).toEqual({
      id: 'proj-123',
      url: 'https://flow.google.com/project/proj-123',
      title: 'Cast · Ngọc Anh',
      characterAsset: 'asset:Ngọc Anh',
    });
  });
});
