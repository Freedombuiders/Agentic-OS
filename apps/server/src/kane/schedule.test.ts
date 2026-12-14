// Lịch Kane: tự đăng tới giờ, nhắc/thu số đo theo mốc, bài xếp hạng ghi vào bảng GSB của format.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeKit, type Kit } from '../brain/testkit.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import type { KaneDeps } from './jobs.js';
import { contentHash, getJob, patchJob, setPublication } from './jobs.js';
import { CH, seedBrand } from './kane.testkit.js';
import { PUBLISH_RETRY_MS, tickKaneSchedule } from './schedule.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const cipher = createCipher('test-secret');
let kit: Kit;
let calls: Array<{ body: { message: string; thread?: string } }>;
let deps: KaneDeps;
let n = 0;
let fail = false;

function mockFetch(): typeof fetch {
  return (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { message: string; thread?: string };
    calls.push({ body });
    if (fail) return new Response('{}', { status: 500 });
    return new Response(JSON.stringify({ reply: 'ok', thread: body.thread ?? `th${++n}` }), { status: 200 });
  }) as unknown as typeof fetch;
}
function addBot(id: string, role: string) {
  addBotRow(kit.ctx.db, { id: id, name: `Bot ${id}`, role: role, bot_id: `gb-${id}`, base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('k'), key_last4: 'test', max_runs_day: 500, paused: 0 });
}
/** Việc một kênh. approved: có script, dòng pending với khung giờ slotAt và mã băm duyệt khớp. */
async function mkJob(id: string, stage: string, over: { slotAt?: string | null; formatId?: string | null; channel?: string } = {}) {
  const at = new Date().toISOString();
  const channel = over.channel ?? CH.yt;
  const platform = channel.split(':')[0]!;
  await kit.ctx.db.prepare('INSERT INTO kane_jobs (id,title,media,stage,platforms_json,channel_ids_json,script,format_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(id, `Việc ${id}`, 'short', stage, JSON.stringify([platform]), JSON.stringify([channel]), 'kịch bản', over.formatId ?? null, at, at);
  if (stage === 'approved') {
    await kit.ctx.db.prepare("INSERT INTO kane_publications (job_id, channel_id, platform, status, slot_at) VALUES (?,?,?,'pending',?)").run(id, channel, platform, over.slotAt ?? null);
    await kit.ctx.db.prepare('UPDATE kane_jobs SET approved_hash = ?, approved_by = ?, approved_at = ? WHERE id = ?').run(contentHash(await getJob(kit.ctx, id)), 'owner', at, id);
  }
}
const T0 = new Date('2026-12-03T10:00:00.000Z');
const plus = (ms: number) => new Date(T0.getTime() + ms);
const tries = async (id: string) => ((await kit.ctx.db.prepare('SELECT tries n FROM kane_publications WHERE job_id = ?').get(id)) as { n: number }).n;

beforeEach(async () => { kit = makeKit(); await seedBrand(kit.ctx); resetGate(); calls = []; n = 0; fail = false; deps = { fetch: mockFetch(), cipher }; addBot('p1', 'noi-dung'); });
afterEach(async () => await kit.cleanup());

describe('tự đăng', () => {
  it('tới giờ giao kane-publish đúng một lần; chưa tới giờ thì không', async () => {
    await mkJob('kj_a', 'approved', { slotAt: T0.toISOString() });
    await mkJob('kj_b', 'approved', { slotAt: plus(3_600_000).toISOString() });
    await mkJob('kj_c', 'approved');
    await tickKaneSchedule(kit.ctx, T0, deps);
    await tickKaneSchedule(kit.ctx, plus(60_000), deps);
    expect(calls).toHaveLength(1);
    expect((await getJob(kit.ctx, 'kj_a')).events.some((e) => e.text.includes('Tới giờ hẹn'))).toBe(true);
    expect(await kit.ctx.db.prepare('SELECT publish_task_id FROM kane_jobs WHERE id = ?').get('kj_a')).not.toEqual({ publish_task_id: null });
    expect(await tries('kj_c')).toBe(0);
    expect(await tries('kj_b')).toBe(0);
  });

  it('lỗi: lùi 30 phút, tối đa 3 lần', async () => {
    await mkJob('kj_a', 'approved', { slotAt: T0.toISOString() });
    fail = true;
    await tickKaneSchedule(kit.ctx, T0, deps);
    expect(await tries('kj_a')).toBe(1);
    await tickKaneSchedule(kit.ctx, plus(60_000), deps);
    expect(await tries('kj_a')).toBe(1);
    await tickKaneSchedule(kit.ctx, plus(PUBLISH_RETRY_MS + 1000), deps);
    expect(await tries('kj_a')).toBe(2);
    await tickKaneSchedule(kit.ctx, plus(2 * PUBLISH_RETRY_MS + 5000), deps);
    expect(await tries('kj_a')).toBe(3);
    await tickKaneSchedule(kit.ctx, plus(10 * PUBLISH_RETRY_MS), deps);
    expect(await tries('kj_a')).toBe(3);
    expect((await getJob(kit.ctx, 'kj_a')).stage).toBe('approved');
  });
});

describe('số đo', () => {
  async function posted(id: string, url = 'https://y/x', channel: string = CH.yt) {
    await mkJob(id, 'approved', { slotAt: T0.toISOString(), channel });
    return (async () => {
      await tickKaneSchedule(kit.ctx, T0, deps);
      await setPublication(kit.ctx, id, channel, { url, postedAt: T0.toISOString() }, true);
      calls.length = 0;
    })();
  }

  it('nhắc bot mỗi mốc một lần', async () => {
    await posted('kj_a');
    await tickKaneSchedule(kit.ctx, plus(23 * 3_600_000), deps);
    expect(calls).toHaveLength(0);
    await tickKaneSchedule(kit.ctx, plus(25 * 3_600_000), deps);
    await tickKaneSchedule(kit.ctx, plus(26 * 3_600_000), deps);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body.message).toContain('kane_publication_set');
    await tickKaneSchedule(kit.ctx, plus(8 * 24 * 3_600_000), deps);
    expect(calls).toHaveLength(2); // h72 và d7 gộp một tin
    expect(calls[1]!.body.message).toContain('h72');
    expect(calls[1]!.body.message).toContain('d7');
    await tickKaneSchedule(kit.ctx, plus(9 * 24 * 3_600_000), deps);
    expect(calls).toHaveLength(2);
  });

  it('lấy số từ Composio (mkt_post_metrics) rồi không nhắc nữa', async () => {
    const url = 'https://www.facebook.com/reel/123456789012';
    await posted('kj_a', url, CH.fb);
    await kit.ctx.db.prepare("INSERT INTO mkt_posts (id,channel_id,channel_name,platform,source,status,permalink,external_post_id,sort_at) VALUES ('c#1','facebook:fb1','C','facebook','page','published',?,?,?)")
            .run(url, '999_123456789012', T0.toISOString());
    await kit.ctx.db.prepare("INSERT INTO mkt_post_metrics (post_id,captured_at,age_hours,milestone,views) VALUES ('c#1',?,25,'24h',777)").run(plus(25 * 3_600_000).toISOString());
    await tickKaneSchedule(kit.ctx, plus(26 * 3_600_000), deps);
    expect((await getJob(kit.ctx, 'kj_a')).publications[0]!.metrics.h24).toBe(777);
    expect(await kit.ctx.db.prepare("SELECT external_id e FROM kane_publications WHERE job_id = 'kj_a'").get()).toEqual({ e: '999_123456789012' });
    expect(calls).toHaveLength(0);
  });
});

describe('xếp hạng → GSB', () => {
  it('chủ chọn hạng: ghi một dòng của mình, không trùng, tính lại ngưỡng', async () => {
    const at = new Date().toISOString();
    const f = { id: 'kf_t1' };
    await kit.ctx.db.prepare("INSERT INTO kane_formats (id,name,status,media,repeat_count,created_at,updated_at) VALUES ('kf_t1','F','confirmed','short',0,?,?)").run(at, at);
    await mkJob('kj_a', 'published', { formatId: f.id });
    await setPublication(kit.ctx, 'kj_a', 'youtube', { url: 'https://y/a', metrics: { d7: 500 } }, false);
    await patchJob(kit.ctx, 'kj_a', { tier: 'silver' });
    await patchJob(kit.ctx, 'kj_a', { tier: 'gold' });
    const rows = (await kit.ctx.db.prepare('SELECT * FROM kane_gsb WHERE format_id = ?').all(f.id)) as { video_id: string; tier: string; views: number; url: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ video_id: 'own:kj_a', tier: 'gold', views: 500, url: 'https://y/a' });
    expect(((await kit.ctx.db.prepare('SELECT baseline_views b FROM kane_formats WHERE id = ?').get(f.id)) as { b: number }).b).toBe(500);
  });
});
