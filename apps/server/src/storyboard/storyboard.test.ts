import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { storyboardDocSchema, timeClip, type StoryboardDoc } from '@aios/shared';
import { openDb } from '../db.js';
import { C1_DOC } from './fixture.js';
import { buildClipPrompt, buildSheetPrompt, clipOutfit, clipReferences, sheetReferenceImages } from './prompt.js';
import { storyboardRoutes } from './routes.js';
import {
  approveClip, approveScript, createJob, deleteJob, generateClip, getJob, pollOnce, redraw, renderJob, resetStoryboardState, saveDoc, setStoryboardDeps, StoryboardError,
} from './service.js';

const doc = (): StoryboardDoc => storyboardDocSchema.parse(JSON.parse(JSON.stringify(C1_DOC)));
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
let tmp: string;
const wait = async (f: () => boolean | Promise<boolean>, ms = 2000) => {
  const end = Date.now() + ms;
  while (!(await f()) && Date.now() < end) await new Promise((r) => setTimeout(r, 10));
};

function setup() {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-sb-'));
  return { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
}
type Ctx = Awaited<ReturnType<typeof setup>>;
const mkJob = async (ctx: Ctx) => (await createJob(ctx, { title: 'Sơn đón Tết' })).id;

/** Máy vẽ giả: ghi PNG và đếm số lần gọi. */
function fakes() {
  const calls = { flow: [] as Array<{ m: string; a: unknown }>, image: [] as Array<{ prompt: string; images: string[] }> };
  setStoryboardDeps({
    image: async (_c, prompt, images) => {
      calls.image.push({ prompt, images });
      const f = path.join(tmp, `o${calls.image.length}.png`);
      fs.writeFileSync(f, PNG);
      return { file: f, cleanup: () => {} };
    },
    flow: (async (m: string, a: unknown) => {
      calls.flow.push({ m, a });
      if (m === 'generate') return { jobs: [{ id: 'fj1', status: 'queued' }] };
      if (m === 'assets') return [];
      return {};
    }) as never,
    pythonExists: () => false,
    flowOut: () => path.join(tmp, 'flowout'),
  });
  return calls;
}

beforeEach(() => resetStoryboardState());
afterEach(() => {
  setStoryboardDeps(null);
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

describe('prompt', () => {
  const d = doc();
  const clip = d.clips[0]!;
  const t = timeClip(clip);

  it('C1 nằm trong trần âm tiết', () => {
    expect(t.over).toBe(false);
    expect(t.shots).toHaveLength(8);
    expect(t.shots.at(-1)!.end).toBe(15);
  });

  it('tờ storyboard: lưới 4 cột, tên nhân vật (không phải khoá), ảnh tham chiếu theo thứ tự', () => {
    const p = buildSheetPrompt(d, clip, t, 'sáng hơn');
    expect(p).toContain('8 panels laid out in 4 columns x 2 rows');
    expect(p).toContain('Chị Oanh (reference image 1)');
    expect(p).toContain('Chú Tư (reference image 2)');
    expect(p).toContain('Panel 3: [close-up, no faces] in');
    expect(p).not.toContain('INSERT:');
    expect(p).toContain('(transition out: end)');
    expect(p).toContain('Owner note for this redraw: sáng hơn');
    expect(p.trim().endsWith('Do not ask questions; just generate the image.')).toBe(true);
    expect(sheetReferenceImages(d, clip)).toEqual(['/tmp/oanh.png', '/tmp/tu.png']);
    expect(buildSheetPrompt(d, { ...clip, shots: clip.shots.slice(0, 2) }, t)).toContain('2 panels laid out in 2 columns x 1 rows');
  });

  it('prompt Flow: khối tờ, SHOT, cutaway, hard cut, giọng, lời thoại gộp theo người nói', () => {
    const p = buildClipPrompt(d, clip, t);
    expect(p.startsWith('REFERENCE IMAGE 3 is a STORYBOARD SHEET: a grid of 8 numbered panels')).toBe(true);
    expect(p).toContain('From the very first frame at 0.0 s the picture is already live-action SHOT 1');
    expect(p).toContain('This 15-second clip is 8 shots joined by cuts');
    expect(p).toContain('LOCATIONS: OLD ROOM = a half-renovated old Saigon townhouse');
    expect(p).toContain('SHOT 1 (0.0-');
    expect(p).toContain('SHOT 3 (');
    expect(p).toContain('close-up, no faces, OLD ROOM): Cutaway illustrating the words:');
    expect(p).toContain('Sound: Chị Oanh on camera, lips synced, words heard during this shot: "Khoan chú Tư!". Then HARD CUT.');
    expect(p).toContain('Chị Oanh voice continues off-screen');
    expect(p).toContain('Chú Tư on camera');
    expect(p.split('SHOT 8')[1]!.split('VOICE of')[0]).not.toContain('Then');
    expect(p).toContain('VOICE of Chị Oanh: a young Southern Vietnamese');
    expect(p).toContain('VOICE of Chú Tư: a Southern');
    expect(p).toMatch(/DIALOGUE, exact words, Vietnamese: 0\.0-[\d.]+ s Chị Oanh: "Khoan chú Tư! Sơn đón Tết[^"]*mảng!" [\d.]+-[\d.]+ s Chú Tư: "Sơn hai lớp cho dày là che hết mà cô!" [\d.]+-15\.0 s Chị Oanh: "Lớp sơn cũ/);
  });

  it('tham chiếu Flow = 2 nhân vật (flowAsset) + tờ; outfit nối "wears"', () => {
    expect(clipReferences(d, clip, '/x/C1.png')).toEqual(['asset:Chị Oanh', 'asset:Chú Tư', '/x/C1.png']);
    expect(clipOutfit(d, clip)).toMatch(/^Chị Oanh wears a navy-blue .*; Chú Tư wears a yellow hard hat/);
    const noAsset = { ...d, cast: d.cast.map((c) => ({ ...c, flowAsset: '' })) };
    expect(clipReferences(noAsset, clip, '/x/C1.png')).toEqual(['/tmp/oanh.png', '/tmp/tu.png', '/x/C1.png']);
  });

  const REF = '/Users/tonyhoang/Developer/GitHub/tony-brain/_ASSETS/Videos/Chi Oanh Son Toan Cau 01 son don Tet 2026-12-04/flow-scenes-v3.json';
  it.skipIf(!fs.existsSync(REF))('gần giống flow-scenes-v3.json (bản làm tay) khi bỏ mốc giây và tên người nói', () => {
    const ref = (JSON.parse(fs.readFileSync(REF, 'utf8')).scenes?.[0] ?? JSON.parse(fs.readFileSync(REF, 'utf8')).C1 ?? { prompt: '' }).prompt as string;
    if (!ref) return;
    const norm = (s: string) => s.replace(/\d+\.\d-\d+\.\d s/g, 'T s').replace(/Sound: (Chị |Chú )?(Oanh|Tư|Tu)/g, 'Sound: X').replace(/\s+/g, ' ');
    const mine = norm(buildClipPrompt(d, clip, t));
    // trùng đầu (khối tờ + phong cách + LOCATIONS) và trùng khối VOICE/DIALOGUE cuối
    expect(mine.slice(0, 900)).toBe(norm(ref).slice(0, 900));
  });
});

describe('kịch bản + cổng duyệt', () => {
  it('lưu kịch bản tạo hàng clip; bỏ clip thì xoá hàng; đổi nội dung thì reset tờ + duyệt', async () => {
    fakes();
    const ctx = setup();
    const id = await mkJob(ctx);
    expect((await getJob(ctx, id)).error).toContain('Chưa có bot');
    const { job, warnings } = await saveDoc(ctx, id, doc());
    expect(warnings).toEqual([]);
    expect(job.clips.map((c) => c.clipId)).toEqual(['C1']);
    expect(job.estimatedCredits).toBe(60);

    await approveScript(ctx, id);
    await wait(async () => (await getJob(ctx, id)).clips[0]!.sheetStatus === 'done');
    expect((await getJob(ctx, id)).clips[0]!.sheetStatus).toBe('done');
    await approveClip(ctx, id, 'C1');
    expect((await getJob(ctx, id)).step).toBe('generate');

    // sau khi duyệt storyboard thì không sửa kịch bản
    await expect((async () => await saveDoc(ctx, id, doc()))()).rejects.toThrow('đã được duyệt');
    // vẽ lại → bỏ duyệt, mở lại việc sửa
    await redraw(ctx, id, 'C1', 'sáng hơn');
    expect((await getJob(ctx, id)).storyboardApprovedAt).toBeNull();
    await wait(async () => (await getJob(ctx, id)).clips[0]!.sheetStatus === 'done');
    const d2 = doc();
    d2.clips[0]!.shots[0]!.say = 'Khoan đã chú Tư!';
    await saveDoc(ctx, id, d2);
    const c = (await getJob(ctx, id)).clips[0]!;
    expect(c).toMatchObject({ sheetStatus: 'none', approvedAt: null });
    const d3 = doc();
    d3.clips = [{ ...d3.clips[0]!, id: 'C2' }];
    expect((await saveDoc(ctx, id, d3)).job.clips.map((x) => x.clipId)).toEqual(['C2']);
  });

  it('không duyệt kịch bản khi clip quá trần âm tiết', async () => {
    fakes();
    const ctx = setup();
    const id = await mkJob(ctx);
    const d = doc();
    d.clips[0]!.duration = 7;
    await saveDoc(ctx, id, d);
    await expect((async () => await approveScript(ctx, id))()).rejects.toThrow(/Clip C1: \d+ âm tiết, quá trần 26/);
  });

  it('tạo clip bị từ chối cho tới khi duyệt storyboard + tờ; không gọi Flow', async () => {
    const calls = fakes();
    const ctx = setup();
    const id = await mkJob(ctx);
    await saveDoc(ctx, id, doc());
    await expect(generateClip(ctx, id, 'C1')).rejects.toThrow('chưa duyệt storyboard');
    await approveScript(ctx, id);
    await wait(async () => (await getJob(ctx, id)).clips[0]!.sheetStatus === 'done');
    await expect(generateClip(ctx, id, 'C1')).rejects.toThrow('chưa duyệt storyboard');
    await approveClip(ctx, id, 'C1');
    const j = await generateClip(ctx, id, 'C1');
    expect(j.clips[0]).toMatchObject({ genStatus: 'queued', flowJobId: 'fj1' });
    const gen = calls.flow.filter((c) => c.m === 'generate');
    expect(gen).toHaveLength(1);
    const scene = (gen[0]!.a as { scenes: Array<{ max_credits: number; reference_images: string[]; model: string }> }).scenes[0]!;
    expect(scene).toMatchObject({ max_credits: 60, model: 'Omni 1.2 Flash' });
    expect(scene.reference_images).toHaveLength(3);
    await expect(generateClip(ctx, id, 'C1')).rejects.toThrow('đang được tạo');
  });

  it('clip lỗi không tự tạo lại; thử lại thì kiểm lưới Flow trước', async () => {
    const calls = fakes();
    const ctx = setup();
    const id = await mkJob(ctx);
    await saveDoc(ctx, id, doc());
    await approveScript(ctx, id);
    await wait(async () => (await getJob(ctx, id)).clips[0]!.sheetStatus === 'done');
    await approveClip(ctx, id, 'C1');
    await generateClip(ctx, id, 'C1');
    setStoryboardDeps({
      flow: (async (m: string, a: unknown) => {
        calls.flow.push({ m, a });
        if (m === 'wait') return { jobs: [{ id: 'fj1', status: 'failed', error: 'Flow lỗi' }] };
        if (m === 'assets') return [{ name: `storyboard-${id}-scene-01`, kind: 'video' }];
        return { jobs: [{ id: 'fj2', status: 'queued' }] };
      }) as never,
    });
    await pollOnce(ctx);
    expect((await getJob(ctx, id)).clips[0]).toMatchObject({ genStatus: 'failed' });
    expect((await getJob(ctx, id)).clips[0]!.genError).toContain('Không tự tạo lại');
    expect(calls.flow.filter((c) => c.m === 'generate')).toHaveLength(1);
    await expect(generateClip(ctx, id, 'C1')).rejects.toThrow('Flow có thể đã tạo clip này');
    expect((await generateClip(ctx, id, 'C1', { again: true })).clips[0]!.flowJobId).toBe('fj2');
  });

  it('Flow xong → lưu video + credit; thiếu python thì ghi "Chưa kiểm được" mà vẫn done', async () => {
    fakes();
    const ctx = setup();
    const id = await mkJob(ctx);
    await saveDoc(ctx, id, doc());
    await approveScript(ctx, id);
    await wait(async () => (await getJob(ctx, id)).clips[0]!.sheetStatus === 'done');
    await approveClip(ctx, id, 'C1');
    await generateClip(ctx, id, 'C1');
    const video = path.join(tmp, 'flowout', `storyboard-${id}`, 'scene-01.mp4');
    fs.mkdirSync(path.dirname(video), { recursive: true });
    fs.writeFileSync(video, 'mp4');
    setStoryboardDeps({ flow: (async () => ({ jobs: [{ id: 'fj1', status: 'done', files: [video] }] })) as never, pythonExists: () => false, flowOut: () => path.join(tmp, 'flowout') });
    await pollOnce(ctx);
    await wait(async () => !!(await getJob(ctx, id)).clips[0]!.genError);
    const c = (await getJob(ctx, id)).clips[0]!;
    expect(c).toMatchObject({ genStatus: 'done', credits: 60, videoPath: video });
    expect(c.genError).toContain('Chưa kiểm được');
    await expect((async () => await renderJob(ctx, id))()).rejects.toThrow('thiếu Python');
  });
});

describe('việc mẫu + file', () => {
  async function template(ctx: Ctx) {
    const dir = path.join(tmp, 'elsewhere');
    fs.mkdirSync(dir, { recursive: true });
    const vid = path.join(dir, 'v.mp4');
    fs.writeFileSync(vid, '0123456789');
    fs.writeFileSync(path.join(dir, 'secret.txt'), 'x');
    await ctx.db.prepare("INSERT INTO storyboard_jobs (id, title, brief_json, step, doc_json, is_template, created_at, updated_at) VALUES ('sb_000000000001','Mẫu','{\"title\":\"Mẫu\"}','done',?,1,'t','t')").run(JSON.stringify(doc()));
    await ctx.db.prepare("INSERT INTO storyboard_clips (job_id, clip_id, gen_status, video_file, updated_at) VALUES ('sb_000000000001','C1','done',?,'t')").run(vid);
    return { vid, secret: path.join(dir, 'secret.txt') };
  }

  it('việc mẫu chỉ đọc', async () => {
    fakes();
    const ctx = setup();
    await template(ctx);
    await expect((async () => await saveDoc(ctx, 'sb_000000000001', doc()))()).rejects.toThrow(StoryboardError);
    await expect((async () => await approveScript(ctx, 'sb_000000000001'))()).rejects.toThrow('chỉ để xem');
    await expect(generateClip(ctx, 'sb_000000000001', 'C1')).rejects.toThrow('chỉ để xem');
    await expect((async () => await deleteJob(ctx, 'sb_000000000001'))()).rejects.toThrow('chỉ để xem');
  });

  it('route file: chặn đường dẫn ngoài, cho file việc mẫu tham chiếu, hỗ trợ Range', async () => {
    fakes();
    const ctx = setup();
    const t = await template(ctx);
    const id = await mkJob(ctx);
    const own = path.join(tmp, 'storyboard', id, 'sheets', 'C1.png');
    fs.mkdirSync(path.dirname(own), { recursive: true });
    fs.writeFileSync(own, PNG);
    const app = await storyboardRoutes(ctx, { poll: false });
    const get = (jid: string, p: string, h: Record<string, string> = {}) => app.request(`/jobs/${jid}/file?path=${encodeURIComponent(p)}`, { headers: h });

    expect((await get(id, own)).status).toBe(200);
    expect((await get(id, path.join(tmp, 'storyboard', id, '..', '..', 'secret'))).status).toBe(404);
    expect((await get(id, '/etc/passwd')).status).toBe(404);
    expect((await get(id, t.vid)).status).toBe(404); // việc thường không đọc file ngoài thư mục của nó
    const sb = path.join(tmp, 'storyboard', 'sb_000000000001');
    fs.mkdirSync(sb, { recursive: true });
    fs.symlinkSync(t.secret, path.join(sb, 'link.txt'));
    expect((await get('sb_000000000001', path.join(sb, 'link.txt'))).status).toBe(404); // symlink thoát ra ngoài
    expect((await get('sb_000000000001', t.secret)).status).toBe(404);
    const ok = await get('sb_000000000001', t.vid, { range: 'bytes=2-5' });
    expect(ok.status).toBe(206);
    expect(ok.headers.get('content-range')).toBe('bytes 2-5/10');
    expect(ok.headers.get('content-type')).toBe('video/mp4');
    expect(await ok.text()).toBe('2345');
  });
});

describe('bot tự tạo việc trong chat', () => {
  it('dispatch:false không giao lại cho bot, không ghi lỗi thiếu bot', async () => {
    const ctx = setup();
    const j = await createJob(ctx, { title: 'Tập 03' }, {}, { dispatch: false });
    expect(j.error).toBeFalsy();
    expect(j.taskId ?? null).toBeNull();
    expect(j.step).toBe('script');
  });
});
