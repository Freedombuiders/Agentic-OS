// Video của việc Kane: bài đạt kiểm duyệt → tạo việc Video Studio (source kane-job); studio xong → ghi về Kane; tự quay chờ footage.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeKit, type Kit } from '../brain/testkit.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import { configureEngine } from '../studio/engine.js';
import { setStudioBot } from '../studio/bots.js';
import { applyBotUpdate as studioUpdate, listJobs as studioJobs } from '../studio/service.js';
import { resetTemplateCache } from '../studio/templates.js';
import { applyBotUpdate, getJob, type KaneDeps } from './jobs.js';
import { kaneRoutes } from './routes.js';
import { getKaneSettings, setKaneSettings } from './store.js';
import { CH, seedBrand } from './kane.testkit.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const cipher = createCipher('test-secret');
const VENDOR = path.resolve(import.meta.dirname, '../../../../vendor/lumreels');
let kit: Kit;
let deps: KaneDeps;
let n = 0;
let tmp: string;

beforeEach(async () => {
  kit = makeKit();
  await seedBrand(kit.ctx);
  resetGate();
  resetTemplateCache();
  n = 0;
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-kvid-')));
  configureEngine({ dir: VENDOR, dataDir: tmp, port: 4400, noSpawn: true, fetch: (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch });
  deps = {
    cipher,
    fetch: (async (_u: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body)) as { thread?: string };
      return new Response(JSON.stringify({ reply: 'ok', thread: b.thread ?? `th${++n}` }), { status: 200 });
    }) as unknown as typeof fetch,
  };
  for (const id of ['w1', 'v1']) {
    addBotRow(kit.ctx.db, { id: id, name: `Bot ${id}`, role: 'noi-dung', bot_id: `gb-${id}`, base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('khoa'), key_last4: 'test', max_runs_day: 500, paused: 0 });
  }
  setKaneSettings(kit.ctx, { ...getKaneSettings(kit.ctx), bots: { writer: 'w1', reviewer: null, strategist: null, publisher: null } });
  setStudioBot(kit.ctx, 'motion', 'v1');
});
afterEach(async () => {
  await kit.cleanup();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const api = async (method: string, url: string, body?: unknown) => {
  const res = await kaneRoutes(kit.ctx, deps).request(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as any };
};
const score = (total: number) => ({ total, drivers: { first3s: 4, generalist: 4, connection: 4, tension: 3, cleverness: 4, novelty: 3, eov: 4, cta: 5 }, mix: { feelings: 40, facts: 30, fun: 30 }, fixes: [] });

async function newJob(over: Record<string, unknown> = {}) {
  const f = (await api('POST', '/formats', { name: 'F', status: 'confirmed', media: 'short' })).json;
  const idea = (await api('POST', '/ideas', { title: 'Ý', formatId: f.id })).json;
  const r = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], steps: { write: true, review: true, video: true }, videoMode: 'studio', after: 'review', brandId: 'brand-1', channelIds: [CH.yt], ...over });
  expect(r.json.errors).toEqual([]);
  return r.json.jobs[0].id as string;
}
const written = (id: string) => applyBotUpdate(kit.ctx, { id, script: '# Kịch bản\nCảnh 1', step: 'write', stepState: 'done' }, deps);
const reviewed = (id: string, extra: object = {}) => applyBotUpdate(kit.ctx, { id, step: 'review', stepState: 'done', score: score(85), ...extra }, deps);
const mp4 = () => {
  const f = path.join(tmp, 'out.mp4');
  fs.writeFileSync(f, 'x');
  return f;
};

describe('video của việc Kane', () => {
  it('bài đạt kiểm duyệt → tạo việc Video Studio nguồn kane-job; studio xong → assetUrl, video done, sang Chờ duyệt', async () => {
    const id = await newJob();
    await written(id);
    let j = await reviewed(id);
    expect(j.stage).toBe('working');
    expect(j.steps.video).toBe('doing');
    expect(j.studioJobId).toBeTruthy();
    const sj = (await studioJobs(kit.ctx))[0]!;
    expect(sj).toMatchObject({ id: j.studioJobId, kind: 'motion', title: j.title, content: '# Kịch bản\nCảnh 1', source: { kind: 'kane-job', ref: id } });
    expect(j.events.some((e) => e.text.includes('Đã tạo việc Video Studio'))).toBe(true);

    await studioUpdate(kit.ctx, sj.id, { status: 'done', outputPath: mp4() });
    j = await getJob(kit.ctx, id);
    expect(j).toMatchObject({ stage: 'review', assetUrl: `/api/studio/jobs/${sj.id}/video`, steps: { write: 'done', review: 'done', video: 'done' } });
  });

  it('bot báo finished:true khi video chưa xong thì không bỏ qua video', async () => {
    const id = await newJob();
    await written(id);
    const j = await reviewed(id, { finished: true });
    expect(j.stage).toBe('working');
    expect(j.steps.video).toBe('doing');
    const again = await applyBotUpdate(kit.ctx, { id, finished: true }, deps);
    expect(again.stage).toBe('working');
  });

  it('tự quay: chờ chủ tải footage, không tạo việc studio và không sang Chờ duyệt', async () => {
    const id = await newJob({ videoMode: 'self-shot' });
    await written(id);
    const j = await reviewed(id, { finished: true });
    expect(j).toMatchObject({ stage: 'working', studioJobId: null, waitingFor: 'Chờ chủ tải footage tự quay' });
    expect(j.steps.video).toBe('doing');
    expect(await studioJobs(kit.ctx)).toHaveLength(0);
    expect((await api('POST', `/jobs/${id}/video`, {})).status).toBe(409);
  });

  it('studio báo lỗi → ghi sự kiện và waitingFor; dựng lại tạo việc mới', async () => {
    const id = await newJob();
    await written(id);
    const j = await reviewed(id);
    await studioUpdate(kit.ctx, j.studioJobId!, { status: 'error', error: 'hỏng' });
    expect((await getJob(kit.ctx, id)).waitingFor).toContain('Video Studio');
    const r = await api('POST', `/jobs/${id}/video`, {});
    expect(r.status).toBe(200);
    expect(r.json.studioJobId).not.toBe(j.studioJobId);
    expect(r.json.waitingFor).toBeNull();
  });

  it('tắt kiểm duyệt: viết xong là dựng video luôn', async () => {
    const id = await newJob({ steps: { write: true, review: false, video: true } });
    const j = await written(id);
    expect(j.studioJobId).toBeTruthy();
    expect(j.stage).toBe('working');
  });

  it('chế độ higgsfield và topview tự tạo việc Video Studio tương ứng sau khi đạt kiểm duyệt', async () => {
    await setStudioBot(kit.ctx, 'higgsfield', 'v1');
    await setStudioBot(kit.ctx, 'topview', 'v1');

    const idHf = await newJob({ videoMode: 'higgsfield' });
    await written(idHf);
    const jHf = await reviewed(idHf);
    expect(jHf.steps.video).toBe('doing');
    expect(jHf.studioJobId).toBeTruthy();
    const sjHf = (await studioJobs(kit.ctx)).find((x) => x.id === jHf.studioJobId);
    expect(sjHf).toMatchObject({ kind: 'higgsfield', templateRef: 'hf-cinematic-reel', status: 'sent' });

    const idTv = await newJob({ videoMode: 'topview' });
    await written(idTv);
    const jTv = await reviewed(idTv);
    expect(jTv.steps.video).toBe('doing');
    expect(jTv.studioJobId).toBeTruthy();
    const sjTv = (await studioJobs(kit.ctx)).find((x) => x.id === jTv.studioJobId);
    expect(sjTv).toMatchObject({ kind: 'topview', templateRef: 'tv-avatar-ugc', status: 'sent' });
  });
});
