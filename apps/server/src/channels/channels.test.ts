// Vận hành nhiều kênh: tổng quan kênh (runway, mức nền), hồ sơ + chuyển brand, hàng đợi giao việc bot, phạm vi "kênh của mình", chặn đăng việc Kane chưa duyệt.
import { createCast } from '../cast/service.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { marketingBrandSchema, marketingPersonaSchema, type ChannelOverview } from '@aios/shared';
import { makeKit, type Kit } from '../brain/testkit.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import { dispatchAgentTask, followUpAgentTask, getAgentTask, pumpAgentTasks, refreshAgentTasksDone } from '../agent-tasks/service.js';
import { agentTasksRoutes } from '../agent-tasks/routes.js';
import { scopeChannels, isScope } from '../marketing/audit/store.js';
import { TOOLS } from '../mcp/tools.js';
import { saveCatalog } from '../marketing/workspace/store.js';
import { channelsRoutes } from './routes.js';
import { channelsOverview } from './service.js';
import { saveProfile } from './profiles.js';
import { channelProfileSchema } from '@aios/shared';
import { addBotRow, patchAllBots } from '../bots/testkit.js';
import { seqEach } from "../lib/seq.js";

let kit: Kit;
const NOW = new Date(2026, 11, 4, 12, 0, 0);
const at = (d: number, h: number) => new Date(2026, 11, 4 + d, h, 0, 0).toISOString();
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6].flatMap((dow) => [{ dow, time: '09:00' }, { dow, time: '18:00' }]);

beforeEach(async () => {
  kit = makeKit();
  await kit.ctx.db.prepare("INSERT INTO mkt_channels(id,platform,name,external_id) VALUES ('instagram:1','instagram','Kênh Tony Hoang','1'),('facebook:2','facebook','Page Rocket','2')").run();
});
afterEach(async () => await kit.cleanup());

async function seedCatalog() {
  const tony = marketingBrandSchema.parse({ id: 'tony', name: 'Tony', status: 'active', channelIds: ['instagram:1'], personaIds: ['hoang'], defaultPersonaId: 'hoang' });
  const rocket = marketingBrandSchema.parse({ id: 'rocket', name: 'Rocket', status: 'active', channelIds: [] });
  const persona = marketingPersonaSchema.parse({ id: 'hoang', name: 'Hoàng', looks: [{ id: 'comic', name: 'Truyện tranh', kind: 'comic', aspect: '9:16', description: 'x' }], voices: [{ id: 'voice', name: 'Giọng', provider: 'elevenlabs', voiceId: 'v1' }] });
  return await saveCatalog(kit.ctx, 'chinh', null, { version: 1, brands: [tony, rocket], personas: [persona] });
}
const job = async (id: string, stage: string, extra: { hash?: string | null } = {}) =>
  await kit.ctx.db.prepare('INSERT INTO kane_jobs (id,title,media,stage,approved_hash,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run(id, `Bài ${id}`, 'short', stage, extra.hash ?? null, at(-1, 9), at(-1, 9));
const pub = async (jobId: string, ch: string, status: string, o: { slot?: string; posted?: string; d7?: number; ratio?: number } = {}) =>
  await kit.ctx.db.prepare('INSERT INTO kane_publications (job_id,channel_id,platform,status,slot_at,posted_at,d7,ratio) VALUES (?,?,?,?,?,?,?,?)').run(jobId, ch, ch.split(':')[0], status, o.slot ?? null, o.posted ?? null, o.d7 ?? null, o.ratio ?? null);

describe('GET /api/channels', () => {
  it('biểu đồ giữ số 0, ngày thiếu dữ liệu, và đếm bài khi kênh chưa có insights', async () => {
    await kit.ctx.db.prepare(`INSERT INTO mkt_channel_daily (channel_id, day, reach, views) VALUES
      ('instagram:1','2026-12-02',0,30),('instagram:1','2026-12-04',12,45),('instagram:1','2026-11-10',99,100)`).run();
    await job('kj_trend', 'published');
    await pub('kj_trend', 'facebook:2', 'posted', { posted: '2026-12-03T18:15:00.000Z' });
    const { channels } = await channelsOverview(kit.ctx, NOW);
    const ig = channels.find(c => c.channel.id === 'instagram:1')!.stats;
    expect(ig.reach7d).toBe(12);
    expect(ig.trend.metric).toBe('reach');
    expect(ig.trend.points).toHaveLength(30);
    expect(ig.trend.points.slice(-3).map(p => p.value)).toEqual([0, null, 12]);
    const fb = channels.find(c => c.channel.id === 'facebook:2')!.stats;
    expect(fb.trend.metric).toBe('posts');
    expect(fb.trend.points.at(-1)).toEqual({ day: '2026-12-04', value: 1 });
  });

  it('runway theo khung giờ và mức nền từ 5 bài đã đăng', async () => {
    await seedCatalog();
    await saveProfile(kit.ctx, 'instagram:1', channelProfileSchema.parse({ slots: ALL_DAYS, topic: 'Phối đồ' }));
    await job('kj_a', 'approved', { hash: 'h' });
    await pub('kj_a', 'instagram:1', 'pending', { slot: at(1, 9) });
    await job('kj_b', 'approved', { hash: 'h' });
    await pub('kj_b', 'instagram:1', 'pending');
    await job('kj_w', 'working');
    await pub('kj_w', 'instagram:1', 'pending');
    await seqEach([100, 200, 300, 400, 900], async (d7, i) => {
                  await job(`kj_p${i}`, 'ranked');
                  await pub(`kj_p${i}`, 'instagram:1', 'posted', { posted: at(-2 - i, 9), d7, ratio: d7 / 300 });
                });
    const res = await channelsOverview(kit.ctx, NOW);
    const ig = res.channels.find((c) => c.channel.id === 'instagram:1') as ChannelOverview;
    expect(ig.brandId).toBe('tony');
    expect(ig.configured).toBe(true);
    expect(ig.runway.slots).toBe(14);
    expect(ig.runway.filled).toBe(1);
    expect(ig.runway.daysLeft).toBe(1);
    expect(ig.runway.nextAt).toBe(at(1, 9));
    expect(ig.runway.approvedUnscheduled).toBe(1);
    expect(ig.runway.inProduction).toBe(1);
    expect(ig.stats.baseline).toBe(300);
    expect(ig.stats.posts30d).toBe(5);
    expect(ig.stats.winRate).toBe(0.2); // chỉ bài 900 (3×)
    expect(ig.canPublishApi).toBe(true);
    const fb = res.channels.find((c) => c.channel.id === 'facebook:2') as ChannelOverview;
    expect(fb.runway.daysLeft).toBeNull();
    expect(fb.brandId).toBeNull();
    expect(res.summary.total).toBe(2);
    expect(res.summary.low).toBe(1); // ig còn 1 ngày
  });
});

describe('PUT /api/channels/:id/profile', () => {
  const put = (app: Hono, id: string, body: unknown) => app.request(`/${encodeURIComponent(id)}/profile`, { method: 'PUT', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });

  it('hợp nhất hồ sơ, chuyển brand và kiểm mã nhân vật', async () => {
    await seedCatalog();
    const app = new Hono().route('/', channelsRoutes(kit.ctx));
    let r = await put(app, 'instagram:1', { topic: 'Chủ đề mới', mode: 'auto', slots: [{ dow: 1, time: '09:00' }] });
    expect(r.status).toBe(200);
    const o = (await r.json()) as ChannelOverview;
    expect(o.profile.topic).toBe('Chủ đề mới');
    expect(o.profile.mode).toBe('auto');
    r = await put(app, 'instagram:1', { notes: 'ghi chú' });
    expect(((await r.json()) as ChannelOverview).profile.topic).toBe('Chủ đề mới'); // giữ trường cũ

    r = await put(app, 'instagram:1', { brandId: 'rocket' });
    expect(((await r.json()) as ChannelOverview).brandId).toBe('rocket');
    r = await put(app, 'instagram:1', { brandId: null });
    expect(((await r.json()) as ChannelOverview).brandId).toBeNull();

    r = await put(app, 'instagram:1', { personaId: 'khong-co' });
    expect(r.status).toBe(400);
    r = await put(app, 'instagram:1', { personaId: 'hoang', lookId: 'comic', voiceId: 'voice' });
    expect(r.status).toBe(200);
    expect((await put(app, 'nope', { topic: 'x' })).status).toBe(404);
  });

  it('thành viên không đổi được brand', async () => {
    await seedCatalog();
    const app = new Hono();
    app.use('*', async (c, next) => { (c as unknown as { set: (k: string, v: unknown) => void }).set('principal', { role: 'member' }); await next(); });
    app.route('/', channelsRoutes(kit.ctx));
    expect((await put(app, 'instagram:1', { brandId: 'rocket' })).status).toBe(403);
    expect((await put(app, 'instagram:1', { topic: 'ok' })).status).toBe(200);
  });
});

describe('hàng đợi giao việc bot', () => {
  const cipher = createCipher('test-secret');
  let statusSeq: number[];
  let sent: number;
  const fetchMock = (async (_u: string, init: RequestInit) => {
    sent++;
    const s = statusSeq.shift() ?? 200;
    const body = JSON.parse(String(init.body)) as { thread?: string };
    return new Response(JSON.stringify(s === 200 ? { reply: 'ok', thread: body.thread ?? 'th1' } : { error: 'limit' }), { status: s });
  }) as unknown as typeof fetch;
  beforeEach(() => {
    resetGate();
    sent = 0;
    statusSeq = [];
    addBotRow(kit.ctx.db, { id: 'b1', name: 'Bot 1', role: 'noi-dung', bot_id: 'gb-1', base_url: 'http://127.0.0.1:8800', key_cipher: cipher.encrypt('k'), key_last4: 'k', max_runs_day: 500, paused: 0 });
  });
  const deps = (now: Date) => ({ fetch: fetchMock, cipher, now: () => now });

  it('bị giới hạn tốc độ thì giữ queued, pump gửi lại khi tới hạn', async () => {
    statusSeq = [429];
    const t = await dispatchAgentTask(kit.ctx, { kind: 'kane-ideas', subjectId: 's', botId: 'b1', note: '', message: 'làm đi' }, deps(NOW));
    expect(t.status).toBe('queued');
    expect((await getAgentTask(kit.ctx, t.id))?.message).toBe('làm đi');
    expect(await kit.ctx.db.prepare('SELECT attempts, next_at FROM agent_tasks WHERE id = ?').get(t.id)).toEqual({ attempts: 1, next_at: new Date(NOW.getTime() + 20_000).toISOString() });

    // Nhắn thêm khi còn xếp hàng: nối vào lời giao.
    const f = await followUpAgentTask(kit.ctx, t.id, 'thêm ý', deps(NOW));
    expect(f.status).toBe('queued');
    expect((await getAgentTask(kit.ctx, t.id))?.message).toBe('làm đi\n\n---\n\nthêm ý');

    expect(await pumpAgentTasks(kit.ctx, deps(new Date(NOW.getTime() + 5_000)))).toBe(0); // chưa tới hạn
    const calls = sent;
    expect(await pumpAgentTasks(kit.ctx, deps(new Date(NOW.getTime() + 21_000)))).toBe(1);
    expect(sent).toBe(calls + 1);
    const done = (await getAgentTask(kit.ctx, t.id))!;
    expect(done.status).toBe('sent');
    expect(done.thread).toBe('th1');
  });

  it('quá 10 lần bị từ chối thì báo error; lỗi khác báo error ngay', async () => {
    statusSeq = Array(20).fill(409);
    const t = await dispatchAgentTask(kit.ctx, { kind: 'kane-ideas', subjectId: 's', botId: 'b1', note: '', message: 'x' }, deps(NOW));
    let now = NOW.getTime();
    for (let i = 0; i < 12; i++) { now += 25_000; await pumpAgentTasks(kit.ctx, deps(new Date(now))); }
    expect((await getAgentTask(kit.ctx, t.id))?.status).toBe('error');
    statusSeq = [500];
    const e = await dispatchAgentTask(kit.ctx, { kind: 'kane-ideas', subjectId: 's2', botId: 'b1', note: '', message: 'x' }, deps(NOW));
    expect(e.status).toBe('error');
  });

  it('đóng việc theo trạng thái đối tượng và thống kê có queued + reviewTotal', async () => {
    const mk = async (kind: string, subject: string, status = 'sent') =>
      await kit.ctx.db.prepare("INSERT INTO agent_tasks (id,kind,subject_id,bot_id,genbot_bot_id,bot_name,status,note,message,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(`at_${kind}${subject}`, kind, subject, 'b1', 'gb-1', 'Bot 1', status, '', 'm', at(-1, 9), at(-1, 9));
    await job('kj_x', 'review');
    await job('kj_y', 'working');
    await mk('kane-produce', 'kj_x');
    await mk('kane-produce', 'kj_y');
    await mk('kane-queued', 'q', 'queued');
    await refreshAgentTasksDone(kit.ctx);
    const st = async (id: string) => ((await kit.ctx.db.prepare('SELECT status FROM agent_tasks WHERE id = ?').get(id)) as { status: string }).status;
    expect(await st('at_kane-producekj_x')).toBe('done');
    expect(await st('at_kane-producekj_y')).toBe('sent');
    const app = agentTasksRoutes(kit.ctx);
    const { stats } = (await (await app.request('/stats')).json()) as { stats: { queued: number; running: number; reviewTotal: number } };
    expect(stats.queued).toBe(1);
    expect(stats.running).toBe(1);
    expect(stats.reviewTotal).toBe(1); // kj_x đang review
  });
});

describe('phạm vi kênh của mình', () => {
  it('mine theo brand, brand:<id> và quay về tên cũ khi chưa có brand', async () => {
    // Chưa có hồ sơ brand: rơi về quy ước tên cũ.
    expect((await scopeChannels(kit.ctx, 'mine')).map((c) => c.id)).toEqual(['instagram:1']);
    await seedCatalog();
    await kit.ctx.db.prepare("UPDATE mkt_channels SET name = 'Kênh khác' WHERE id = 'instagram:1'").run();
    expect((await scopeChannels(kit.ctx, 'mine')).map((c) => c.id)).toEqual(['instagram:1']);
    expect((await scopeChannels(kit.ctx, 'brand:tony')).map((c) => c.id)).toEqual(['instagram:1']);
    expect(await scopeChannels(kit.ctx, 'brand:rocket')).toEqual([]);
    expect(await isScope(kit.ctx, 'brand:tony')).toBe(true);
    expect(await isScope(kit.ctx, 'brand:rocket')).toBe(false);
  });
});

describe('đăng việc Kane chưa duyệt', () => {
  const run = (name: string, args: Record<string, unknown>) => (TOOLS.find((t) => t.name === name)!.run as (c: unknown, a: unknown) => Promise<{ ok: boolean; error?: string }>)(kit.ctx, args);
  it('instagram_post và linkedin_post từ chối khi việc chưa duyệt, hoặc đã đăng', async () => {
    await job('kj_r', 'review');
    await job('kj_nohash', 'approved');
    await job('kj_done', 'published', { hash: 'h' });
    await pub('kj_done', 'instagram:1', 'posted', { posted: at(-1, 9) });
    await pub('kj_done', 'linkedin:1', 'posted', { posted: at(-1, 9) });
    for (const [tool, args] of [['instagram_post', { url: 'https://x.test/a.mp4', caption: 'c', ownerApproved: true }], ['linkedin_post', { text: 'c', ownerApproved: true }]] as const) {
      const a = await run(tool, { ...args, kaneJobId: 'kj_r' });
      expect(a.ok).toBe(false);
      expect(a.error).toContain('chưa được duyệt');
      expect((await run(tool, { ...args, kaneJobId: 'kj_nohash' })).error).toContain('approved_hash');
      expect((await run(tool, { ...args, kaneJobId: 'kj_done' })).error).toContain('đã đăng');
      expect((await run(tool, { ...args, kaneJobId: 'kj_none' })).error).toContain('Không có việc Kane');
    }
  });
});

describe('channel content and KOLs', () => {
  it('keeps portrait metadata without post_type and recognizes Shorts and Reels without media', async () => {
    const db = kit.ctx.db;
    for (const [id, type] of [['vertical', null], ['landscape', 'video'], ['reel', 'reel'], ['short', 'short'], ['photo', 'photo']] as const) {
      await db.prepare(`INSERT INTO mkt_posts (id,channel_id,channel_name,platform,source,status,text,post_type,sort_at)
        VALUES (?,'facebook:2','Test','facebook','page','published','test',?,'2026-12-10')`).run(id, type);
    }
    await db.prepare("INSERT INTO mkt_post_media (post_id,is_vertical) VALUES ('vertical',1),('landscape',0)").run();
    const response = await channelsRoutes(kit.ctx).request('/facebook%3A2/feed');
    const feed = await response.json() as import('@aios/shared').ChannelFeed;
    expect(feed.entries.filter(e => e.isVertical).map(e => [e.id, e.kind])).toEqual([
      ['post:reel', 'video'], ['post:short', 'video'], ['post:vertical', 'video'],
    ]);
  });


  it('keeps old posts, merges library links and separates channel tags from post tags', async () => {
    const db = kit.ctx.db;
    const kol = await createCast(kit.ctx, { name: 'Test KOL' });
    await db.prepare(`INSERT INTO mkt_posts (id,channel_id,channel_name,platform,source,status,text,permalink,sort_at)
      VALUES ('a','instagram:1','Test','instagram','page','published','A','https://instagram.com/reel/ABC123/','2020-01-02'),
      ('b','instagram:1','Test','instagram','page','failed','B',null,'2020-01-01'),
      ('c','facebook:2','Other','facebook','page','published','C',null,'2020-01-01')`).run();
    await db.prepare("INSERT INTO vl_channels (id,platform,name,owner_kind,owner_id,created_at,mkt_channel_id) VALUES ('c1','instagram','Test','brand','brand','2020','instagram:1')").run();
    await db.prepare("INSERT INTO vl_videos (id,title,created_at,updated_at) VALUES ('v1','Test','2020','2020')").run();
    await db.prepare("INSERT INTO vl_posts (id,video_id,channel_id,url,posted_at,created_at) VALUES ('vpost','v1','c1','https://www.instagram.com/p/ABC123/?tracking=1','2020','2020')").run();
    await db.prepare("INSERT INTO vl_video_kols (video_id,kol_id,role,position) VALUES ('v1',?,'main',0)").run(kol.id);
    const app = channelsRoutes(kit.ctx);
    const url = '/instagram%3A1/feed';
    const tag = (entry: string, ids: string[]) => app.request(url + '/kols', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entry, ids }) });
    const read = async () => await (await app.request(url)).json() as import('@aios/shared').ChannelFeed;
    expect((await tag('post:c', [kol.id])).status).toBe(404);
    expect((await tag('post:b', ['unknown'])).status).toBe(400);
    expect((await tag('channel', [kol.id])).status).toBe(200);
    const feed = await read();
    expect(feed.channelKols).toEqual([kol.id]);
    expect(feed.entries).toMatchObject([{ id: 'post:a', libraryKols: [kol.id] }, { id: 'post:b', taggedKols: [] }]);
    expect((await tag('post:b', [kol.id])).status).toBe(200);
    expect((await read()).entries[1]?.taggedKols).toEqual([kol.id]);
    expect((await tag('post:b', [])).status).toBe(200);
    expect((await read()).entries[1]?.taggedKols).toEqual([]);
    expect(await (await app.request('/by-kol/' + kol.id)).json()).toMatchObject([{ id: 'instagram:1' }]);
  });
});
