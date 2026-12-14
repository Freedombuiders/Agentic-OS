// Kane nhiều kênh: publication theo kênh, duyệt gắn mã băm, khung giờ, hạng theo mức nền từng kênh, gói bối cảnh, lịch, tăng trưởng.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nextSlots } from '@aios/shared';
import { makeKit, type Kit } from '../brain/testkit.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import { TOOLS } from '../mcp/tools.js';
import type { KaneDeps } from './jobs.js';
import { applyBotUpdate, defaultSchedule, dispatchChannelIdeas, getJob, publishJob, setPublication } from './jobs.js';
import { kaneRoutes } from './routes.js';
import { tickKaneSchedule } from './schedule.js';
import { CH, seedBrand, setProfile } from './kane.testkit.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const cipher = createCipher('test-secret');
let kit: Kit;
let calls: Array<{ url: string; body: { message: string; thread?: string } }>;
let deps: KaneDeps;
let n = 0;

beforeEach(async () => {
  kit = makeKit();
  await seedBrand(kit.ctx);
  resetGate();
  calls = [];
  n = 0;
  deps = {
    cipher,
    fetch: (async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { message: string; thread?: string };
      calls.push({ url: String(url), body });
      return new Response(JSON.stringify({ reply: 'ok', thread: body.thread ?? `th${++n}` }), { status: 200 });
    }) as unknown as typeof fetch,
  };
  for (const id of ['w1', 'p1']) {
    addBotRow(kit.ctx.db, { id: id, name: `Bot ${id}`, role: 'noi-dung', bot_id: `gb-${id}`, base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('k'), key_last4: 'test', max_runs_day: 500, paused: 0 });
  }
});
afterEach(async () => await kit.cleanup());

const api = async (method: string, url: string, body?: unknown) => {
  const res = await kaneRoutes(kit.ctx, deps).request(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as any };
};
const DAILY = [0, 1, 2, 3, 4, 5, 6].flatMap((dow) => [{ dow, time: '09:00' }, { dow, time: '18:00' }]);

/** Giao một việc cho các kênh, bot viết xong (có script) → Chờ duyệt. */
async function reviewJob(channelIds: string[], over: Record<string, unknown> = {}, script = '# Kịch bản chung') {
  const idea = (await api('POST', '/ideas', { title: `Ý ${Math.random()}` })).json;
  const r = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], steps: { write: true, review: false, video: false }, videoMode: 'studio', after: 'review', brandId: 'brand-1', channelIds, ...over });
  expect(r.json.errors).toEqual([]);
  const id = r.json.jobs[0].id as string;
  await applyBotUpdate(kit.ctx, { id, script, step: 'write', stepState: 'done' }, deps);
  expect((await getJob(kit.ctx, id)).stage).toBe('review');
  return id;
}
const approved = async (channelIds: string[]) => {
  const id = await reviewJob(channelIds);
  expect((await api('POST', `/jobs/${id}/approve`)).status).toBe(200);
  return id;
};
const iso = (ms: number) => new Date(ms).toISOString();

describe('publication theo kênh', () => {
  it('một việc đăng hai kênh Facebook: hai publication, URL và số đo riêng', async () => {
    const id = await approved([CH.fb, CH.fb2]);
    const job = await getJob(kit.ctx, id);
    expect(job.publications.map((p) => p.channelId)).toEqual([CH.fb, CH.fb2]);
    expect(job.publications.map((p) => p.channelName)).toEqual(['Page FB 1', 'Page FB 2']);
    expect(job.platforms).toEqual(['facebook']);

    // đường cũ theo nền tảng mà việc có 2 kênh Facebook: đòi channelId
    const old = await api('PUT', `/jobs/${id}/publications/facebook`, { url: 'https://fb/x' });
    expect(old.status).toBe(409);
    expect(old.json.error).toContain('channelId');

    const a = await api('PUT', `/jobs/${id}/channels/${CH.fb}`, { url: 'https://fb/1', hook: 'Hook A', metrics: { d7: 120 } });
    expect(a.status).toBe(200);
    const b = await api('PUT', `/jobs/${id}/channels/${CH.fb2}`, { url: 'https://fb/2', metrics: { h24: 40 } });
    const [p1, p2] = b.json.publications;
    expect(p1).toMatchObject({ channelId: CH.fb, url: 'https://fb/1', status: 'posted', hook: 'Hook A', metrics: { d7: 120, h24: null } });
    expect(p2).toMatchObject({ channelId: CH.fb2, url: 'https://fb/2', status: 'posted', metrics: { h24: 40, d7: null } });
    expect(b.json.stage).toBe('published');

    // MCP: channelId ưu tiên; platform duy nhất vẫn dùng được cho việc một kênh
    const out = (await TOOLS.find((t) => t.name === 'kane_publication_set')!.run(kit.ctx, { id, channelId: CH.fb2, metrics: { d7: 80 } } as never)) as { job: { publications: Array<{ metrics: { d7: number } }> } };
    expect(out.job.publications[1]!.metrics.d7).toBe(80);
    const single = await approved([CH.yt]);
    const viaPlatform = (await TOOLS.find((t) => t.name === 'kane_publication_set')!.run(kit.ctx, { id: single, platform: 'youtube', status: 'posted', url: 'https://yt/1' } as never)) as { job: { publications: Array<{ channelId: string }> } };
    expect(viaPlatform.job.publications[0]!.channelId).toBe(CH.yt);
  });

  it('dispatch bắt buộc brand có trong Brain và kênh thuộc brand đó', async () => {
    const idea = (await api('POST', '/ideas', { title: 'Ý' })).json;
    const base = { ideaIds: [idea.id], steps: { write: true, review: true, video: true }, videoMode: 'studio', after: 'review' };
    const noBrand = await api('POST', '/jobs/dispatch', { ...base, brandId: 'khong-co', channelIds: [CH.fb] });
    expect(noBrand.status).toBe(409);
    expect(noBrand.json.error).toContain('khong-co');
    await kit.ctx.db.prepare("INSERT INTO mkt_channels (id,platform,name,external_id) VALUES ('facebook:la','facebook','Page lạ','la')").run();
    const stray = await api('POST', '/jobs/dispatch', { ...base, brandId: 'brand-1', channelIds: ['facebook:la'] });
    expect(stray.status).toBe(409);
    expect(stray.json.error).toContain('không thuộc');
    expect((await api('POST', '/jobs/dispatch', { ...base, brandId: 'brand-1', channelIds: [] })).status).toBe(400);
    expect(await kit.ctx.db.prepare('SELECT COUNT(*) n FROM kane_jobs').get()).toEqual({ n: 0 });
  });
});

describe('chuyển cột và duyệt gắn mã băm', () => {
  it('PATCH stage chỉ nhận bước hợp lệ: working→approved bị từ chối', async () => {
    const idea = (await api('POST', '/ideas', { title: 'Ý' })).json;
    const r = await api('POST', '/jobs/dispatch', { ideaIds: [idea.id], steps: { write: true, review: true, video: true }, videoMode: 'studio', after: 'review', brandId: 'brand-1', channelIds: [CH.fb] });
    const id = r.json.jobs[0].id as string;
    const bad = await api('PATCH', `/jobs/${id}`, { stage: 'approved' });
    expect(bad.status).toBe(409);
    expect(bad.json.error).toContain('Không chuyển được');
    expect((await api('PATCH', `/jobs/${id}`, { stage: 'ranked', tier: 'gold' })).status).toBe(409);
    expect((await getJob(kit.ctx, id)).stage).toBe('working');
    expect((await api('PATCH', `/jobs/${id}`, { stage: 'discarded' })).json.stage).toBe('discarded');
  });

  it('duyệt cần script và video xong; duyệt/bỏ duyệt qua PATCH; bulk-approve báo lỗi từng việc', async () => {
    const empty = await reviewJob([CH.fb], {}, '');
    const err = await api('POST', `/jobs/${empty}/approve`);
    expect(err.status).toBe(409);
    expect(err.json.error).toContain('kịch bản');
    const withVideo = await reviewJob([CH.fb]);
    await kit.ctx.db.prepare("UPDATE kane_jobs SET steps_json = '{\"write\":\"done\",\"review\":\"off\",\"video\":\"doing\"}' WHERE id = ?").run(withVideo);
    expect((await api('POST', `/jobs/${withVideo}/approve`)).json.error).toContain('Video');

    const ok1 = await reviewJob([CH.fb]);
    const ok2 = await reviewJob([CH.yt]);
    const r = await api('POST', '/jobs/bulk-approve', { ids: [ok1, ok2, empty] });
    expect(r.json.jobs.map((j: any) => j.id)).toEqual([ok1, ok2]);
    expect(r.json.errors).toHaveLength(1);
    expect(r.json.errors[0]).toContain(empty);
    const j = await getJob(kit.ctx, ok1);
    expect(j.approval).toMatchObject({ by: 'owner', auto: false });
    expect(j.approval!.hash).toMatch(/^[0-9a-f]{64}$/);

    const back = await api('PATCH', `/jobs/${ok1}`, { stage: 'review' });
    expect(back.json).toMatchObject({ stage: 'review', approval: null });
    expect((await api('PATCH', `/jobs/${ok1}`, { stage: 'approved' })).json.stage).toBe('approved');
    const d = await api('POST', '/jobs/bulk-discard', { ids: [ok1, ok2] });
    expect(d.json.jobs).toHaveLength(2);
    expect(d.json.jobs[0].stage).toBe('discarded');
  });

  it('sửa script, hook hoặc video sau khi duyệt: xoá duyệt, về Chờ duyệt, ghi sự kiện', async () => {
    const id = await approved([CH.fb, CH.yt]);
    expect((await getJob(kit.ctx, id)).approval).not.toBeNull();
    const edited = await api('PATCH', `/jobs/${id}`, { script: 'Bản sửa' });
    expect(edited.json).toMatchObject({ stage: 'review', approval: null });
    expect(edited.json.events.some((e: any) => e.text === 'Đã sửa sau khi duyệt, cần duyệt lại')).toBe(true);

    await api('POST', `/jobs/${id}/approve`);
    const v = (await TOOLS.find((t) => t.name === 'kane_variant_set')!.run(kit.ctx, { id, channelId: CH.fb, hook: 'Hook mới', caption: 'Caption mới' } as never)) as { job: { stage: string; publications: Array<{ channelId: string; hook: string }> } };
    expect(v.job.stage).toBe('review');
    expect(v.job.publications.find((p) => p.channelId === CH.fb)!.hook).toBe('Hook mới');

    await api('POST', `/jobs/${id}/approve`);
    const bot = await applyBotUpdate(kit.ctx, { id, assetUrl: 'https://v/new.mp4' }, deps);
    expect(bot.stage).toBe('review');
  });

  it('đăng và lịch từ chối khi mã băm không còn khớp lần duyệt, kéo việc về Chờ duyệt', async () => {
    const id = await approved([CH.fb]);
    await kit.ctx.db.prepare('UPDATE kane_jobs SET script = ? WHERE id = ?').run('Bị sửa ngầm trong DB', id);
    const r = await api('POST', `/jobs/${id}/publish`);
    expect(r.status).toBe(409);
    expect(r.json.error).toContain('đã đổi');
    expect(await getJob(kit.ctx, id)).toMatchObject({ stage: 'review', approval: null });
    expect(calls.filter((c) => c.body.message.includes('Đăng và đo'))).toHaveLength(0);

    const id2 = await approved([CH.fb]);
    await kit.ctx.db.prepare("UPDATE kane_publications SET slot_at = ? WHERE job_id = ?").run(iso(Date.now() - 60_000), id2);
    await kit.ctx.db.prepare('UPDATE kane_jobs SET script = ? WHERE id = ?').run('Sửa ngầm 2', id2);
    await tickKaneSchedule(kit.ctx, new Date(), deps);
    expect((await getJob(kit.ctx, id2)).stage).toBe('review');
    expect(calls.filter((c) => c.body.message.includes('Đăng và đo'))).toHaveLength(0);
  });
});

describe('khung giờ theo kênh', () => {
  it('duyệt xếp khung kế tiếp của kênh, việc sau lấy khung sau; kênh không có khung dùng giờ mặc định', async () => {
    await setProfile(kit.ctx, CH.fb, { slots: DAILY });
    const before = new Date();
    const a = await approved([CH.fb, CH.yt]);
    const b = await approved([CH.fb]);
    const expected = nextSlots(DAILY, before, 3).map((d) => d.toISOString());
    const pa = (await getJob(kit.ctx, a)).publications;
    expect(pa.find((p) => p.channelId === CH.fb)!.slotAt).toBe(expected[0]);
    expect((await getJob(kit.ctx, b)).publications[0]!.slotAt).toBe(expected[1]);
    expect((await getJob(kit.ctx, a)).scheduledAt).toBe([pa[0]!.slotAt, pa[1]!.slotAt].sort()[0]);
    const yt = pa.find((p) => p.channelId === CH.yt)!;
    expect(new Date(yt.slotAt!).getHours()).toBe(19);
    expect(yt.slotAt).toBe(defaultSchedule('19:00'));
  });

  it('lịch tự đăng giao từng kênh khi tới khung của kênh đó, không giao lại khi bot chưa báo', async () => {
    const id = await approved([CH.fb, CH.yt]);
    const now = new Date();
    await kit.ctx.db.prepare('UPDATE kane_publications SET slot_at = ? WHERE job_id = ? AND channel_id = ?').run(iso(now.getTime() - 1000), id, CH.fb);
    await kit.ctx.db.prepare('UPDATE kane_publications SET slot_at = ? WHERE job_id = ? AND channel_id = ?').run(iso(now.getTime() + 3_600_000), id, CH.yt);
    await tickKaneSchedule(kit.ctx, now, deps);
    const msgs = calls.filter((c) => c.body.message.includes('Đăng và đo'));
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.body.message).toContain(CH.fb);
    expect(msgs[0]!.body.message).toContain('Page FB 1');
    expect(msgs[0]!.body.message).toContain('https://facebook.example/fb1');
    expect(msgs[0]!.body.message).not.toContain(`channelId "${CH.yt}"`);
    expect(msgs[0]!.body.message).toContain('kane_publication_set');
    await tickKaneSchedule(kit.ctx, new Date(now.getTime() + 120_000), deps);
    expect(calls.filter((c) => c.body.message.includes('Đăng và đo'))).toHaveLength(1);
    // một giờ sau tới khung của YouTube: chỉ giao kênh đó
    await tickKaneSchedule(kit.ctx, new Date(now.getTime() + 3_700_000), deps);
    const later = calls.filter((c) => c.body.message.includes('Đăng và đo'));
    expect(later).toHaveLength(2);
    expect(later[1]!.body.message).toContain(`channelId "${CH.yt}"`);
  });
});

describe('xếp hạng theo mức nền từng kênh', () => {
  async function seedPosts(channel: string, d7: number, count = 5) {
    for (let i = 0; i < count; i++) {
      const jid = `kj_${channel.replace(':', '_')}_${i}`;
      const at = new Date(Date.now() - (i + 10) * 86_400_000).toISOString();
      await kit.ctx.db.prepare("INSERT INTO kane_jobs (id,title,media,stage,created_at,updated_at) VALUES (?,?,?,?,?,?)").run(jid, jid, 'short', 'ranked', at, at);
      await kit.ctx.db.prepare("INSERT INTO kane_publications (job_id,channel_id,platform,status,url,d7,posted_at) VALUES (?,?,?,?,?,?,?)").run(jid, channel, channel.split(':')[0], 'posted', `https://x/${jid}`, d7, at);
    }
  }

  it('cùng 300 lượt xem: Gold ở kênh nền 100, Bronze ở kênh nền 1000; việc lấy hạng tốt nhất và ranked khi mọi bài có hạng', async () => {
    await seedPosts(CH.yt, 100);
    await seedPosts(CH.fb, 1000);
    const id = await approved([CH.yt, CH.fb]);
    await api('PUT', `/jobs/${id}/channels/${CH.yt}`, { url: 'https://yt/n', metrics: { d7: 300 } });
    let j = await getJob(kit.ctx, id);
    expect(j.stage).toBe('published'); // Facebook chưa đăng
    await api('PUT', `/jobs/${id}/channels/${CH.fb}`, { url: 'https://fb/n', metrics: { d7: 300 } });
    j = await getJob(kit.ctx, id);
    const yt = j.publications.find((p) => p.channelId === CH.yt)!;
    const fb = j.publications.find((p) => p.channelId === CH.fb)!;
    expect(yt).toMatchObject({ tier: 'gold', ratio: 3 });
    expect(fb).toMatchObject({ tier: 'bronze', ratio: 0.3 });
    expect(j).toMatchObject({ stage: 'ranked', tier: 'gold', ratio: 3 });
  });

  it('kênh chưa đủ 5 bài thì lấy trung vị số đo 7 ngày của bài đồng bộ; không đủ thì không có hạng', async () => {
    const fbNoData = await approved([CH.fb2]);
    await api('PUT', `/jobs/${fbNoData}/channels/${CH.fb2}`, { url: 'https://fb/z', metrics: { d7: 50 } });
    expect(await getJob(kit.ctx, fbNoData)).toMatchObject({ stage: 'published', tier: null });
    for (let i = 0; i < 5; i++) {
      await kit.ctx.db.prepare("INSERT INTO mkt_posts (id,channel_id,channel_name,platform,source,status,sort_at) VALUES (?,?,?,?,?,?,?)").run(`${CH.tt}#${i}`, CH.tt, 'TT', 'tiktok', 'page', 'published', iso(Date.now() - i * 86_400_000));
      await kit.ctx.db.prepare("INSERT INTO mkt_post_metrics (post_id,captured_at,milestone,views) VALUES (?,?,?,?)").run(`${CH.tt}#${i}`, iso(Date.now()), '7d', 200);
    }
    const tt = await approved([CH.tt]);
    const r = await api('PUT', `/jobs/${tt}/channels/${CH.tt}`, { url: 'https://tt/1', metrics: { d7: 1000 } });
    expect(r.json).toMatchObject({ stage: 'ranked', tier: 'gold', ratio: 5 });
  });
});

describe('gói bối cảnh', () => {
  it('đóng băng lúc giao, trả qua route và MCP job_bundle_get; thiếu chủ đề/nhân vật vào warnings', async () => {
    await setProfile(kit.ctx, CH.fb, { topic: 'Phối đồ sneaker', slots: DAILY });
    const id = await reviewJob([CH.fb, CH.yt]);
    expect((await getJob(kit.ctx, id)).bundleAt).toBeTruthy();
    const b = (await api('GET', `/jobs/${id}/bundle`)).json;
    expect(b).toMatchObject({ jobId: id, brand: { id: 'brand-1', name: 'Brand Một' } });
    expect(b.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(b.channels.map((c: any) => c.id)).toEqual([CH.fb, CH.yt]);
    expect(b.channels[0]).toMatchObject({ topic: 'Phối đồ sneaker', platform: 'facebook' });
    expect(b.warnings.some((w: string) => w.includes('Kênh YT') && w.includes('chủ đề'))).toBe(true);
    expect(b.warnings.some((w: string) => w.includes('nhân vật'))).toBe(true);
    const viaMcp = (await TOOLS.find((t) => t.name === 'job_bundle_get')!.run(kit.ctx, { jobId: id } as never)) as { hash: string };
    expect(viaMcp.hash).toBe(b.hash);
    // lời giao việc bảo bot gọi job_bundle_get trước và không còn bảo chọn brand
    const msg = calls[0]!.body.message;
    expect(msg.indexOf('job_bundle_get')).toBeLessThan(msg.indexOf('kane_guide {'));
    expect(msg).toContain(`channelId "${CH.fb}"`);
    expect(msg).not.toContain('để chọn brand');
  });
});

describe('lịch, tăng trưởng, nhân bài', () => {
  it('calendar trả bài đã xếp giờ, bài chờ duyệt, bài đồng bộ và khung trống', async () => {
    await setProfile(kit.ctx, CH.fb, { slots: DAILY, ownerId: 'lan@x.vn' });
    const id = await approved([CH.fb]);
    const review = await reviewJob([CH.fb]);
    await kit.ctx.db.prepare("INSERT INTO mkt_posts (id,channel_id,channel_name,platform,source,status,title,permalink,published_at,sort_at) VALUES ('s1',?,?,?,?,?,?,?,?,?)")
            .run(CH.fb, 'Page FB 1', 'facebook', 'page', 'published', 'Bài đồng bộ', 'https://fb/sync', iso(Date.now() + 3600_000 * 30), iso(Date.now()));
    const today = new Date();
    const from = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const cal = (await api('GET', `/calendar?from=${from}`)).json;
    const ch = cal.channels.find((c: any) => c.channelId === CH.fb);
    expect(cal.channels).toHaveLength(5); // mọi kênh đều thuộc brand
    expect(ch).toMatchObject({ brandId: 'brand-1', ownerId: 'lan@x.vn' });
    const statuses = ch.items.map((i: any) => `${i.source}:${i.status}`);
    expect(statuses).toContain('kane:scheduled');
    expect(statuses).toContain('kane:review');
    expect(statuses).toContain('synced:posted');
    expect(statuses).toContain('slot:open');
    expect(cal.openSlots).toBeGreaterThan(10);
    expect(ch.slots).toBeGreaterThanOrEqual(26);
    const scheduled = ch.items.find((i: any) => i.status === 'scheduled');
    expect(scheduled.jobId).toBe(id);
    expect(ch.items.some((i: any) => i.status === 'open' && i.at === scheduled.at)).toBe(false);
    expect(review).toBeTruthy();
    expect((await api('GET', '/calendar?ownerId=khac')).json.channels).toHaveLength(0);
    expect((await api('GET', '/calendar?from=xxx')).status).toBe(400);
  });

  it('growth: bài ≥3× mức nền kênh vào winners kèm kênh nhân bài; leaderboard mỗi kênh một dòng; remix tạo ý tưởng shortlist', async () => {
    for (let i = 0; i < 5; i++) {
      const jid = `kj_base${i}`;
      const at = new Date(Date.now() - (i + 10) * 86_400_000).toISOString();
      await kit.ctx.db.prepare("INSERT INTO kane_jobs (id,title,media,stage,created_at,updated_at) VALUES (?,?,?,?,?,?)").run(jid, jid, 'short', 'ranked', at, at);
      await kit.ctx.db.prepare("INSERT INTO kane_publications (job_id,channel_id,platform,status,url,d7,posted_at) VALUES (?,?,?,?,?,?,?)").run(jid, CH.fb, 'facebook', 'posted', `https://x/${i}`, 100, at);
    }
    await setProfile(kit.ctx, CH.yt, { slots: DAILY });
    const id = await approved([CH.fb]);
    await api('PUT', `/jobs/${id}/channels/${CH.fb}`, { url: 'https://fb/win', hook: 'Hook thắng', metrics: { h24: 500 } });
    const g = (await api('GET', `/growth?brandId=brand-1&days=7`)).json;
    expect(g.winners).toHaveLength(1);
    expect(g.winners[0]).toMatchObject({ jobId: id, channelId: CH.fb, views: 500, ratio: 5, milestone: 'h24', hook: 'Hook thắng' });
    expect(g.winners[0].remixChannelIds).toEqual(expect.arrayContaining([CH.yt, CH.fb2]));
    expect(g.winners[0].remixChannelIds).not.toContain(CH.fb);
    const row = g.leaderboard.find((r: any) => r.channelId === CH.fb);
    expect(row).toMatchObject({ baseline: 100, views7d: 500, lift: 5, postsDone: 1 });
    expect(g.leaderboard.find((r: any) => r.channelId === CH.yt).postsPlanned).toBeGreaterThanOrEqual(13);
    expect(g.leaderboard.filter((r: any) => r.channelId === CH.fb)).toHaveLength(1);

    const ideas = await api('POST', `/jobs/${id}/remix`, { channelIds: [CH.yt, CH.tt], note: 'Làm cho khán giả khác' });
    expect(ideas.status).toBe(200);
    expect(ideas.json).toHaveLength(1);
    expect(ideas.json[0]).toMatchObject({ status: 'shortlist', brandId: 'brand-1', channelIds: [CH.yt, CH.tt] });
    expect(ideas.json[0].title.startsWith('Remix: ')).toBe(true);
    expect((await api('GET', `/ideas?channelId=${CH.tt}`)).json).toHaveLength(1);
    expect((await api('GET', '/ideas?brandId=khac')).json).toHaveLength(0);
    expect((await api('POST', `/jobs/${id}/remix`, { channelIds: ['facebook:khong'] })).status).toBe(409);
  });
});

describe('ý tưởng cho kênh và kane_task_done', () => {
  it('dispatchChannelIdeas đưa hồ sơ kênh vào tin nhắn; kênh không có brand → 409; ý tưởng lưu brand/kênh', async () => {
    addBotRow(kit.ctx.db, { id: 's1', name: 'Bot s1', role: 'noi-dung', bot_id: 'gb-s1', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('k'), key_last4: 'test', max_runs_day: 500, paused: 0 });
    await setProfile(kit.ctx, CH.fb, { topic: 'Phối đồ sneaker' });
    const task = await dispatchChannelIdeas(kit.ctx, [CH.fb, CH.yt], 4, deps);
    expect(task).toMatchObject({ kind: 'kane-ideas' });
    const msg = calls.at(-1)!.body.message;
    expect(msg).toContain('Phối đồ sneaker');
    expect(msg).toContain(`channelId "${CH.yt}"`);
    expect(msg).toContain('brandId "brand-1"');
    expect(msg).toContain('ĐÚNG 4 ý tưởng');
    await kit.ctx.db.prepare("INSERT INTO mkt_channels (id,platform,name,external_id) VALUES ('facebook:la','facebook','Page lạ','la')").run();
    await expect(dispatchChannelIdeas(kit.ctx, [CH.fb, 'facebook:la'], 2, deps)).rejects.toMatchObject({ status: 409 });

    const gen = await api('POST', '/ideas/generate', { brandId: 'brand-1', count: 2 });
    expect(gen.json).toMatchObject({ kind: 'kane-ideas' });
    const idea = (await TOOLS.find((t) => t.name === 'kane_idea_create')!.run(kit.ctx, { title: 'Ý cho FB', brandId: 'brand-1', channelIds: [CH.fb] } as never)) as { brandId: string; channelIds: string[] };
    expect(idea).toMatchObject({ brandId: 'brand-1', channelIds: [CH.fb] });
    expect((await api('GET', `/ideas?brandId=brand-1&channelId=${CH.fb}`)).json).toHaveLength(1);
  });

  it('kane_task_done có taskId đóng đúng việc đó', async () => {
    const at = new Date().toISOString();
    for (const id of ['at_a', 'at_b']) {
      await kit.ctx.db.prepare("INSERT INTO agent_tasks (id, kind, subject_id, bot_id, genbot_bot_id, bot_name, status, note, message, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(id, 'kane-ideas', id, 'w1', 'gb-w1', 'Bot w1', 'sent', '', 'm', at, at);
    }
    const run = TOOLS.find((t) => t.name === 'kane_task_done')!.run;
    expect(await run(kit.ctx, { kind: 'kane-ideas', taskId: 'at_a' } as never)).toMatchObject({ ok: true, taskId: 'at_a' });
    expect(await kit.ctx.db.prepare("SELECT id, status FROM agent_tasks ORDER BY id").all()).toEqual([{ id: 'at_a', status: 'done' }, { id: 'at_b', status: 'sent' }]);
    expect(await run(kit.ctx, { kind: 'kane-ideas', taskId: 'at_a' } as never)).toMatchObject({ ok: false });
  });
});

describe('chưa gán kênh (việc cũ)', () => {
  it('đường cũ theo nền tảng ghi vào dòng unassigned và vẫn xếp hạng; publishJob giao đúng', async () => {
    const at = new Date().toISOString();
    await kit.ctx.db.prepare("INSERT INTO kane_jobs (id,title,media,stage,platforms_json,script,created_at,updated_at) VALUES ('kj_old','Cũ','short','review','[\"youtube\"]','x',?,?)").run(at, at);
    await kit.ctx.db.prepare("INSERT INTO kane_publications (job_id,channel_id,platform,status) VALUES ('kj_old','unassigned:youtube','youtube','pending')").run();
    expect((await getJob(kit.ctx, 'kj_old')).publications[0]).toMatchObject({ channelId: 'unassigned:youtube', channelName: null, platform: 'youtube' });
    expect((await getJob(kit.ctx, 'kj_old')).platforms).toEqual(['youtube']);
    await api('POST', '/jobs/kj_old/approve');
    await publishJob(kit.ctx, 'kj_old', deps);
    expect(calls.at(-1)!.body.message).toContain('unassigned:youtube');
    const j = await setPublication(kit.ctx, 'kj_old', 'youtube', { url: 'https://yt/old' }, true);
    expect(j.stage).toBe('published');
    expect(j.publications[0]).toMatchObject({ channelId: 'unassigned:youtube', status: 'posted' });
  });
});
