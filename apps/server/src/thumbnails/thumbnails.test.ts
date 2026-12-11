import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { thumbnailJobCreateSchema } from '@aios/shared';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import { THUMBNAIL_BOT_SETTING } from './bot.js';
import {
  buildCodexPrompt, checkReference, createThumbnailJob, deleteThumbnailImage, getThumbnailJob, imageFile, jobRefFile, recoverThumbnails,
  saveThumbnailUpload, setThumbnailRunner, startThumbnailImage, uploadFile, waitThumbnailImage,
} from './service.js';
import { settingsOf } from '../pg/settings.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const cipher = createCipher('test-secret');
const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
/** Đầu vào tạo việc qua schema (điền mặc định brief/templates/references). */
const J = (v: Record<string, unknown>) => thumbnailJobCreateSchema.parse(v);

let tmp: string;
async function setup() {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-thumb-'));
  const ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
  addBotRow(ctx.db, { id: 'b1', name: 'thumbnail', role: 'noi-dung', bot_id: 'gb-1', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('k-1234') });
  await ctx.db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url) VALUES ('youtube:UC1','youtube','@kenh','Kênh Gốc','https://youtube.com/@kenh')").run();
  await ctx.db.prepare("INSERT INTO dream_videos (id, channel_id, title, url, posted_at, views, likes, comments, captured_at, ratio, thumbnail) VALUES ('youtube:v1','youtube:UC1','Video hay','https://youtube.com/watch?v=v1',1700000000000,50000,1000,50,1700000000000,8.5,'https://i.ytimg.com/vi/v1/hq.jpg')").run();
  void settingsOf(ctx.db).set(THUMBNAIL_BOT_SETTING, 'b1');
  return ctx;
}

/** GenBot nhận việc (202) và ảnh mẫu tải về được. */
const fetchOk = (calls: string[] = []) => (async (url: string | URL | Request) => {
  const u = String(url);
  calls.push(u);
  if (u.includes('ytimg')) return new Response(PNG, { status: 200, headers: { 'content-type': 'image/jpeg' } });
  return j({ thread: 'thr-1', status: 'working' }, 202);
}) as typeof fetch;

beforeEach(() => resetGate());
afterEach(() => {
  setThumbnailRunner(null);
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('createThumbnailJob', () => {
  it('tải ảnh mẫu, giao bot với lời giao việc có mã việc', async () => {
    const ctx = await setup();
    const calls: string[] = [];
    const job = await createThumbnailJob(ctx, J({ sourceVideoId: 'youtube:v1', prompt: 'Video về AI agent, chữ "AI LÀM THAY"', useFace: false, aspect: '16:9', variants: 2 }), { fetch: fetchOk(calls), cipher });
    expect(job).toMatchObject({ status: 'sent', sourceTitle: 'Video hay', thread: 'thr-1', botName: 'thumbnail', genbotBotId: 'gb-1' });
    expect(fs.existsSync(path.join(tmp, 'thumbnails', job.id, 'mau.jpg'))).toBe(true);
    const msg = ((await ctx.db.prepare('SELECT message FROM agent_tasks WHERE id = ?').get(job.taskId)) as { message: string }).message;
    expect(msg).toContain(job.id);
    expect(msg).toContain('thumbnail_generate');
    expect(msg).toContain('không dùng mặt');
  });

  it('chưa chọn bot → 409', async () => {
    const ctx = await setup();
    void settingsOf(ctx.db).deletePrefix('');
    await expect(createThumbnailJob(ctx, J({ sourceVideoId: null, prompt: 'x', useFace: true, aspect: '16:9', variants: 1 }), { fetch: fetchOk(), cipher })).rejects.toThrow('Chưa chọn bot');
  });

  it('GenBot lỗi → việc ở trạng thái error', async () => {
    const ctx = await setup();
    const job = await createThumbnailJob(ctx, J({ sourceVideoId: null, prompt: 'x', useFace: false, aspect: '9:16', variants: 1 }), { fetch: (async () => j({ error: 'down' }, 502)) as typeof fetch, cipher });
    expect(job.status).toBe('error');
    expect(job.error).toBeTruthy();
  });
});

describe('tạo ảnh', () => {
  it('gửi kèm ảnh mẫu, lưu PNG, việc done và agent task done', async () => {
    const ctx = await setup();
    const job = await createThumbnailJob(ctx, J({ sourceVideoId: 'youtube:v1', prompt: 'p', useFace: false, aspect: '1:1', variants: 1 }), { fetch: fetchOk(), cipher });
    let seen: { prompt: string; images: string[] } | null = null;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r)); // giữ ảnh ở trạng thái running tới khi kiểm xong
    setThumbnailRunner(async (_ctx, prompt, images) => {
      await gate;
      seen = { prompt, images };
      const f = path.join(tmp, 'out.png');
      fs.writeFileSync(f, PNG);
      return { file: f, cleanup: () => {} };
    });
    const img = await startThumbnailImage(ctx, { jobId: job.id, template: 'source', prompt: 'Man pointing at a glowing robot', text: 'AI LÀM THAY' });
    expect(img.status).toBe('running');
    expect((await getThumbnailJob(ctx, job.id)).status).toBe('working');
    release();
    const done = await waitThumbnailImage(ctx, img.id, 2000);
    expect(done.status).toBe('done');
    expect(done.url).toBe(`/api/thumbnails/images/${img.id}/file`);
    expect(seen!.images).toHaveLength(1);
    expect(seen!.prompt).toContain('"AI LÀM THAY"');
    expect(await imageFile(ctx, img.id)).toBe(done.path);
    expect((await getThumbnailJob(ctx, job.id)).status).toBe('done');
    expect(((await ctx.db.prepare('SELECT status FROM agent_tasks WHERE id = ?').get(job.taskId)) as { status: string }).status).toBe('done');
    await deleteThumbnailImage(ctx, img.id);
    expect(fs.existsSync(done.path!)).toBe(false);
  });

  it('runner lỗi → ảnh error; khởi động lại thì ảnh running thành error', async () => {
    const ctx = await setup();
    const job = await createThumbnailJob(ctx, J({ sourceVideoId: null, prompt: 'p', useFace: false, aspect: '16:9', variants: 1 }), { fetch: fetchOk(), cipher });
    setThumbnailRunner(async () => { throw new Error('Codex đang hết lượt, thử lại sau.'); });
    const img = await startThumbnailImage(ctx, { jobId: job.id, prompt: 'scene scene' });
    expect(await waitThumbnailImage(ctx, img.id, 2000)).toMatchObject({ status: 'error', error: 'Codex đang hết lượt, thử lại sau.' });

    setThumbnailRunner(() => new Promise(() => {}));
    const stuck = await startThumbnailImage(ctx, { jobId: job.id, prompt: 'scene two' });
    await recoverThumbnails(ctx);
    expect((await waitThumbnailImage(ctx, stuck.id, 10)).status).toBe('error');
  });

  it('giới hạn 2 ảnh cùng lúc', async () => {
    const ctx = await setup();
    const job = await createThumbnailJob(ctx, J({ sourceVideoId: null, prompt: 'p', useFace: false, aspect: '16:9', variants: 3 }), { fetch: fetchOk(), cipher });
    setThumbnailRunner(() => new Promise(() => {}));
    await startThumbnailImage(ctx, { jobId: job.id, prompt: 'one one' });
    await startThumbnailImage(ctx, { jobId: job.id, prompt: 'two two' });
    await expect((async () => await startThumbnailImage(ctx, { jobId: job.id, prompt: 'three' }))()).rejects.toThrow('cùng lúc');
  });
});

describe('prompt + tham chiếu', () => {
  it('đánh số ảnh mẫu rồi ảnh mặt, cắt theo tỉ lệ', () => {
    const p = buildCodexPrompt({ prompt: 'Scene', text: 'Chữ "lớn"', aspect: '16:9', hasFace: true, hasTemplate: true, extra: 1, identity: '' });
    expect(p).toContain('Reference image 1 is the ONLY identity reference');
    expect(p).toContain('Reference image 2 is ONE thumbnail layout template');
    expect(p).toContain('generic purple block');
    expect(p).toContain('bottom-right 12%x12%');
    expect(p).toContain('The last 1 reference image');
    expect(p).toContain('1536x864');
    expect(p).toContain(`"Chữ 'lớn'"`);
    const noFace = buildCodexPrompt({ prompt: 'Scene', aspect: '1:1', hasFace: false, hasTemplate: true, extra: 0, identity: '' });
    expect(noFace).toContain('Reference image 1 is ONE thumbnail layout template');
  });
  it('chặn file không phải ảnh', async () => {
    await setup();
    expect(() => checkReference('/etc/passwd')).toThrow('png/jpg/webp');
    expect(() => checkReference(path.join(tmp, 'nope.png'))).toThrow('Không thấy');
  });
});

describe('khuôn Kallaway + ảnh tham chiếu', () => {
  it('template "source" dùng ảnh Dream 100 làm ảnh 2; khuôn lạ bị từ chối', async () => {
    const ctx = await setup();
    const job = await createThumbnailJob(ctx, J({ sourceVideoId: 'youtube:v1', brief: { title: 'Tiêu đề' }, useFace: false, aspect: '16:9', variants: 1 }), { fetch: fetchOk(), cipher });
    let refs: string[] = [];
    setThumbnailRunner(async (_c, _p, images) => { refs = images; const f = path.join(tmp, 'o.png'); fs.writeFileSync(f, PNG); return { file: f, cleanup: () => {} }; });
    const img = await startThumbnailImage(ctx, { jobId: job.id, template: 'source', prompt: 'scene scene scene' });
    expect((await waitThumbnailImage(ctx, img.id, 2000)).template).toBe('source');
    expect(refs).toEqual([path.join(tmp, 'thumbnails', job.id, 'mau.jpg')]);
    await expect((async () => await startThumbnailImage(ctx, { jobId: job.id, template: 'k09', prompt: 'scene scene scene' }))()).rejects.toThrow('k01');
  });

  it('tải ảnh lên → gắn vào việc → bot thấy trong lời giao việc', async () => {
    const ctx = await setup();
    await expect(saveThumbnailUpload(ctx, 'x.gif', new ArrayBuffer(4))).rejects.toThrow('png, jpg, webp');
    await expect(saveThumbnailUpload(ctx, 'gia.png', new TextEncoder().encode('not png').buffer as ArrayBuffer)).rejects.toThrow('không phải ảnh');
    const up = await saveThumbnailUpload(ctx, 'logo rocket.png', PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.length) as ArrayBuffer);
    expect(uploadFile(ctx, up.id)).toBeTruthy();
    const job = await createThumbnailJob(ctx, J({ brief: { title: 'AI làm thay' }, references: [{ uploadId: up.id, note: 'logo góc trên' }], useFace: false }), { fetch: fetchOk(), cipher });
    expect(job.references).toEqual([{ name: 'logo rocket.png', note: 'logo góc trên', url: `/api/thumbnails/jobs/${job.id}/refs/1` }]);
    expect(await jobRefFile(ctx, job.id, 1)).toBe(path.join(tmp, 'thumbnails', job.id, 'ref-1.png'));
    expect(uploadFile(ctx, up.id)).toBeNull();
    const msg = ((await ctx.db.prepare('SELECT message FROM agent_tasks WHERE id = ?').get(job.taskId)) as { message: string }).message;
    expect(msg).toContain('logo rocket.png: logo góc trên');
    expect(msg).toContain('mkt-thumbnail-youtube');
    expect(job.brief.title).toBe('AI làm thay');
  });

  it('thiếu cả tiêu đề lẫn mô tả bị từ chối', () => {
    expect(thumbnailJobCreateSchema.safeParse({}).success).toBe(false);
  });
});
