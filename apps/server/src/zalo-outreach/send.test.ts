import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ZgCampaignInputSchema, ZgGroupBroadcastInputSchema } from '@aios/shared';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import type { ZaloApiLike, ZaloLibLike } from '../zalo/types.js';
import { getZaloManager } from '../zalo/registry.js';
import { inWindow, nextRunAt, vnDayKey } from './schedule.js';
import { resetOutreachRuntime, setOutreachRuntime } from './runtime.js';
import { saveMedia } from './media.js';
import * as bc from './broadcasts.js';
import * as cp from './campaigns.js';
import { outreachTick } from './scheduler.js';
import { outreachSendRoutes } from './routes-send.js';

class FakeApi implements ZaloApiLike {
  listener = Object.assign(new EventEmitter(), { start: () => { setTimeout(() => (this.listener as unknown as EventEmitter).emit('connected'), 0); }, stop: () => {} }) as unknown as ZaloApiLike['listener'];
  sent: { text: string; to: string; type?: number; attachments?: number; mentions?: unknown }[] = [];
  failTo = new Set<string>();
  friendReqs: { msg: string; uid: string }[] = [];
  phones: Record<string, string | null> = {};
  getOwnId() { return 'u-self'; }
  async sendMessage(msg: Parameters<ZaloApiLike['sendMessage']>[0], to: string, type?: number) {
    if (this.failTo.has(to)) throw new Error('boom');
    if (typeof msg === 'string') this.sent.push({ text: msg, to, type });
    else this.sent.push({ text: msg.msg, to, type, attachments: msg.attachments?.length, mentions: msg.mentions });
    return { message: null, attachment: [{ msgId: 1000 + this.sent.length }, { msgId: 2000 + this.sent.length }] };
  }
  async getUserInfo() { return {}; }
  async findUser(phone: string) { const uid = this.phones[phone]; return uid ? { uid, display_name: 'Tên ' + phone } : null; }
  async sendFriendRequest(msg: string, uid: string) { this.friendReqs.push({ msg, uid }); return {}; }
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const until = async (fn: () => boolean | Promise<boolean>, ms = 2000) => { const t = Date.now(); while (!(await fn())) { if (Date.now() - t > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 10)); } };

let clock = new Date('2026-12-02T03:00:00Z'); // 10:00 giờ VN
async function setup() {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zo-'));
  const ctx: ServerContext = { db: openDb(':memory:'), dataDir, log: () => {} };
  const api = new FakeApi();
  const lib: ZaloLibLike = {
    async loginQR(onEvent) {
      const h = { abort() {}, retry() {} };
      onEvent({ type: 'scanned', displayName: 'Nick' }, h);
      onEvent({ type: 'credentials', creds: { imei: 'I', cookie: [], userAgent: 'UA' } }, h);
      return api;
    },
    async login() { return api; },
  };
  const mgr = getZaloManager(ctx, { lib, echoDelayMs: 0 });
  const sid = mgr.startLogin();
  await until(() => mgr.getLogin(sid)?.phase === 'ok');
  await until(async () => (await mgr.listAccounts())[0]?.connection === 'connected');
  await ctx.db.prepare('UPDATE zalo_accounts SET send_enabled=1, warmup_enabled=0').run();
  const ins = ctx.db.prepare('INSERT INTO zalo_groups (account_id, group_id, name) VALUES (?, ?, ?)');
  await ins.run('u-self', 'g1', 'Nhóm Một'); await ins.run('u-self', 'g2', 'Nhóm Hai'); await ins.run('u-self', 'g3', 'Nhóm Ba');
  return { ctx, api, mgr };
}
const bInput = (o: Record<string, unknown> = {}) => ZgGroupBroadcastInputSchema.parse({ name: 'T', accountId: 'u-self', text: 'Xin chào cả nhóm', groupIds: ['g1', 'g2'], minDelaySec: 5, maxDelaySec: 5, ...o });
const cInput = (o: Record<string, unknown> = {}) => ZgCampaignInputSchema.parse({ name: 'C', kind: 'message', accountId: 'u-self', text: 'Chào {ten}!', minDelaySec: 15, maxDelaySec: 15, ...o });
const created = <T,>(r: T | bc.Fail): T => { if (bc.isFail(r)) throw new Error(r.error); return r; };

beforeEach(() => { clock = new Date('2026-12-02T03:00:00Z'); setOutreachRuntime({ now: () => new Date(clock), sleep: async () => { clock = new Date(clock.getTime() + 1000); }, random: () => 0 }); });
afterEach(() => { resetOutreachRuntime(); });

describe('lịch gửi', () => {
  const d = (s: string) => new Date(s);
  it('vnDayKey và inWindow theo giờ VN', () => {
    expect(vnDayKey(d('2026-12-01T18:00:00Z'))).toBe('2026-12-02'); // 01:00 VN
    expect(inWindow(d('2026-12-02T01:00:00Z'), '08:00', '21:00')).toBe(true); // 08:00 VN
    expect(inWindow(d('2026-12-02T14:00:00Z'), '08:00', '21:00')).toBe(false); // 21:00 VN, loại trừ cuối
    expect(inWindow(d('2026-12-01T20:00:00Z'), '08:00', '21:00')).toBe(false); // 03:00 VN
  });
  it('now: không có mốc lặp; once chỉ khi còn ở tương lai', () => {
    expect(nextRunAt({ kind: 'now' }, d('2026-12-02T00:00:00Z'))).toBeNull();
    const once = { kind: 'once' as const, runAt: '2026-12-02T05:00:00Z' };
    expect(nextRunAt(once, d('2026-12-02T04:00:00Z'))?.toISOString()).toBe('2026-12-02T05:00:00.000Z');
    expect(nextRunAt(once, d('2026-12-02T05:00:00Z'))).toBeNull();
  });
  it('daily: nhiều giờ, qua ngày, endDate tính cả ngày cuối', () => {
    const s = { kind: 'daily' as const, timesOfDay: ['20:00', '08:00'], endDate: '2026-12-03' };
    expect(nextRunAt(s, d('2026-12-02T00:00:00Z'))?.toISOString()).toBe('2026-12-02T01:00:00.000Z'); // 08:00 VN
    expect(nextRunAt(s, d('2026-12-02T01:00:00Z'))?.toISOString()).toBe('2026-12-02T13:00:00.000Z'); // 20:00 VN
    expect(nextRunAt(s, d('2026-12-02T13:00:00Z'))?.toISOString()).toBe('2026-12-03T01:00:00.000Z');
    expect(nextRunAt(s, d('2026-12-03T13:00:00Z'))).toBeNull(); // sau 20:00 ngày cuối
    expect(nextRunAt({ ...s, timesOfDay: ['23:30'] }, d('2026-12-03T10:00:00Z'))?.toISOString()).toBe('2026-12-03T16:30:00.000Z');
  });
  it('weekly: chỉ các thứ đã chọn', () => {
    // 2026-12-02 là Thứ Tư (3). Chọn T2 (1) và T6 (5).
    const s = { kind: 'weekly' as const, timesOfDay: ['09:00'], daysOfWeek: [1, 5] };
    expect(nextRunAt(s, d('2026-12-02T03:00:00Z'))?.toISOString()).toBe('2026-12-04T02:00:00.000Z'); // T6 04/12 09:00 VN
    expect(nextRunAt(s, d('2026-12-04T02:00:00Z'))?.toISOString()).toBe('2026-12-07T02:00:00.000Z'); // T2 07/12
    expect(nextRunAt({ ...s, endDate: '2026-12-05' }, d('2026-12-04T02:00:00Z'))).toBeNull();
  });
});

describe('gửi nhóm theo lịch', () => {
  it('2 nhóm, một nhóm lỗi → partial; album ảnh rồi chữ; @All', async () => {
    const { ctx, api } = await setup();
    const m = await saveMedia(ctx, PNG, 'a.png', 'image/png');
    expect(m.ok).toBe(true);
    const mediaId = m.ok ? m.media.id : '';
    api.failTo.add('g2');
    const b = created(await bc.createBroadcast(ctx, bInput({ mediaIds: [mediaId], mentionAll: true, activate: true })));
    expect(b.groups).toEqual([{ id: 'g1', name: 'Nhóm Một' }, { id: 'g2', name: 'Nhóm Hai' }]);
    const run = created(await bc.runBroadcastNow(ctx, b.id));
    await run.done;
    const d = created(await bc.runDetail(ctx, run.runId));
    expect(d.run.state).toBe('partial');
    expect(d.run.sent).toBe(1);
    expect(d.run.failed).toBe(1);
    expect(d.targets.map((t) => t.state)).toEqual(['sent', 'failed']);
    const toG1 = api.sent.filter((s) => s.to === 'g1');
    expect(toG1[0]!.attachments).toBe(1); // ảnh duy nhất đi như ảnh thường
    expect(toG1[1]!.text).toBe('@All Xin chào cả nhóm');
    expect(toG1[1]!.mentions).toEqual([{ uid: '-1', pos: 0, len: 4 }]);
    expect(toG1[1]!.type).toBe(1);
    // hiện trong hộp thư care
    expect(await ctx.db.prepare("SELECT COUNT(*) AS n FROM zalo_messages WHERE sender='operator'").get()).toEqual({ n: 2 });
  });

  it('chạy tiếp bỏ qua bước đã xong; khoá UNIQUE chống trùng; lượt trước còn chạy thì bỏ qua', async () => {
    const { ctx, api } = await setup();
    const m = await saveMedia(ctx, PNG, 'a.png', 'image/png');
    const mediaId = m.ok ? m.media.id : '';
    const b = created(await bc.createBroadcast(ctx, bInput({ mediaIds: [mediaId], groupIds: ['g1', 'g2'] })));
    // Giả lập tiến trình trước sập: g1 đã gửi ảnh (bước 1), g2 chưa gì.
    await ctx.db.prepare("INSERT INTO zalo_group_broadcast_runs (broadcast_id, scheduled_for, triggered_by, state, total, started_at) VALUES (?, '2026-12-02T02:00:00.000Z', 'schedule', 'running', 2, '2026-12-02T02:00:00.000Z')").run(b.id);
    const runId = ((await ctx.db.prepare('SELECT id FROM zalo_group_broadcast_runs').get()) as { id: number }).id;
    await ctx.db.prepare("INSERT INTO zalo_group_broadcast_targets (run_id, group_id, group_name, sent_steps) VALUES (?, 'g1', 'Nhóm Một', 1), (?, 'g2', 'Nhóm Hai', 0)").run(runId, runId);
    // trùng giờ → từ chối
    expect(await bc.startRun(ctx, b.id, '2026-12-02T02:00:00.000Z', 'schedule')).toBeNull();
    // chạy bù một lượt khác trong lúc lượt cũ 'running' → bị bỏ qua
    const dup = await bc.startRun(ctx, b.id, '2026-12-02T02:30:00.000Z', 'schedule');
    expect(dup?.skipped).toBe(true);
    expect((created(await bc.runDetail(ctx, dup!.runId))).run.skipReason).toBe('PREVIOUS_RUN_ACTIVE');
    await bc.recoverBroadcastRuns(ctx); // lượt dở của chiến dịch 'draft' vẫn chạy tiếp (xem tài liệu)
    await until(async () => ((await ctx.db.prepare('SELECT state FROM zalo_group_broadcast_runs WHERE id=?').get(runId)) as { state: string }).state === 'completed');
    const g1 = api.sent.filter((s) => s.to === 'g1');
    expect(g1.map((s) => s.attachments)).toEqual([undefined]); // chỉ gửi chữ, không gửi lại ảnh
    expect(g1[0]!.text).toBe('Xin chào cả nhóm');
    const g2 = api.sent.filter((s) => s.to === 'g2');
    expect(g2.length).toBe(2); // ảnh + chữ
    expect(g2[0]!.attachments).toBe(1);
  });

  it('nick offline → skipped NICK_OFFLINE; 3 nhóm lỗi LOCKED liên tiếp → dừng và tạm dừng chiến dịch', async () => {
    const { ctx, api } = await setup();
    const b = created(await bc.createBroadcast(ctx, bInput({ groupIds: ['g1', 'g2', 'g3'] })));
    await ctx.db.prepare("UPDATE zalo_accounts SET locked_reason='test'").run();
    const run = created(await bc.runBroadcastNow(ctx, b.id));
    await run.done;
    const d = created(await bc.runDetail(ctx, run.runId));
    expect(d.run.state).toBe('failed');
    expect(d.run.failed).toBe(3);
    expect(api.sent.length).toBe(0);
    expect(created(await bc.broadcastDetail(ctx, b.id)).item.state).toBe('paused');
    // thêm 4 nhóm: nhóm thứ 4 bị bỏ qua khi dừng
    ctx.db.prepare("UPDATE zalo_groups SET group_id=group_id");
    await ctx.db.prepare('UPDATE zalo_accounts SET locked_reason=NULL').run();
    const b2 = created(await bc.createBroadcast(ctx, bInput({ groupIds: ['g1', 'g2', 'g3', 'g4'] })));
    await ctx.db.prepare("UPDATE zalo_accounts SET locked_reason='x'").run();
    const r2 = created(await bc.runBroadcastNow(ctx, b2.id));
    await r2.done;
    expect(created(await bc.runDetail(ctx, r2.runId)).targets.map((t) => t.state)).toEqual(['failed', 'failed', 'failed', 'skipped']);
  });

  it('scheduler: daily đến hạn thì chạy và dời mốc; once xong thì completed', async () => {
    const { ctx, api } = await setup();
    const daily = created(await bc.createBroadcast(ctx, bInput({ scheduleKind: 'daily', timesOfDay: ['10:30'], activate: true })));
    expect(daily.nextRunAt).toBe('2026-12-02T03:30:00.000Z');
    const once = created(await bc.createBroadcast(ctx, bInput({ scheduleKind: 'once', runAt: '2026-12-02T03:10:00.000Z', groupIds: ['g3'], activate: true })));
    clock = new Date('2026-12-02T03:31:00Z');
    await outreachTick(ctx);
    await until(() => bc.activeBroadcastIds().length === 0);
    const d1 = created(await bc.broadcastDetail(ctx, daily.id));
    expect(d1.runs[0]!.state).toBe('completed');
    expect(d1.item.nextRunAt).toBe('2026-12-03T03:30:00.000Z');
    expect(d1.item.state).toBe('active');
    expect(created(await bc.broadcastDetail(ctx, once.id)).item.state).toBe('completed');
    expect(api.sent.map((s) => s.to).sort()).toEqual(['g1', 'g2', 'g3']);
  });
});

describe('chiến dịch 1-1', () => {
  const addScan = async (ctx: ServerContext, rows: [string, string, string][]) => {
    const st = ctx.db.prepare('INSERT INTO zalo_scan_members (account_id, group_id, uid, name) VALUES (?, ?, ?, ?)');
    for (const [g, u, n] of rows) await st.run('u-self', g, u, n);
  };

  it('người nhận: gộp, bỏ trùng, bỏ chính nick, chuẩn hoá SĐT, loại bạn bè', async () => {
    const { ctx } = await setup();
    await addScan(ctx, [['g1', 'u1', 'Lan'], ['g1', 'u2', 'Mai'], ['g2', 'u2', 'Mai'], ['g1', 'u-self', 'Tôi'], ['g1', 'u3', '']]);
    await ctx.db.prepare("INSERT INTO zalo_friends (account_id, uid, name) VALUES ('u-self', 'u2', 'Mai')").run();
    const c = created(await cp.createCampaign(ctx, cInput({ recipients: { fromScanGroupIds: ['g1', 'g2'], onlyNonFriends: true, phones: ['+84 901 234 567, Hoa', '0901234567', 'abc'], uids: ['u1'] } })));
    expect(c.counts.total).toBe(3); // u1, u3, phone
    const det = created(await cp.campaignDetail(ctx, c.id));
    expect(det.targets.map((t) => [t.uid, t.phone, t.name])).toEqual([['u1', null, 'Lan'], ['u3', null, ''], [null, '0901234567', 'Hoa']]);
    const r = created(await cp.addTargets(ctx, c.id, { uids: ['u1', 'u9'] }));
    expect(r).toEqual({ added: 1, duplicate: 1 });
  });

  it('khung giờ, hạn mức ngày, {ten}, nghỉ giữa các người', async () => {
    const { ctx, api } = await setup();
    await addScan(ctx, [['g1', 'u1', 'Lan'], ['g1', 'u2', ''], ['g1', 'u3', 'Mai']]);
    const c = created(await cp.createCampaign(ctx, cInput({ dailyCap: 2, windowStart: '09:00', windowEnd: '12:00', recipients: { fromScanGroupIds: ['g1'] }, activate: true })));
    clock = new Date('2026-12-01T20:00:00Z'); // 03:00 VN, ngoài khung
    expect(await cp.advanceCampaign(ctx, c.id)).toBe('window');
    expect(api.sent.length).toBe(0);
    clock = new Date('2026-12-02T03:00:00Z'); // 10:00 VN
    expect(await cp.advanceCampaign(ctx, c.id)).toBe('sent');
    expect(await cp.advanceCampaign(ctx, c.id)).toBe('wait'); // chưa đủ thời gian nghỉ
    clock = new Date('2026-12-02T03:01:00Z');
    expect(await cp.advanceCampaign(ctx, c.id)).toBe('sent');
    clock = new Date('2026-12-02T03:02:00Z');
    expect(await cp.advanceCampaign(ctx, c.id)).toBe('cap'); // đủ 2/ngày
    expect(api.sent.map((s) => [s.to, s.text])).toEqual([['u1', 'Chào Lan!'], ['u2', 'Chào bạn!']]);
    expect(created(await cp.campaignDetail(ctx, c.id)).item.counts.sentToday).toBe(2);
    // sang ngày mới (VN) thì gửi tiếp và xong
    clock = new Date('2026-12-03T03:00:00Z');
    expect(await cp.advanceCampaign(ctx, c.id)).toBe('sent');
    const after = created(await cp.campaignDetail(ctx, c.id)).item;
    expect(after.state).toBe('completed');
    expect(api.sent.at(-1)!.text).toBe('Chào Mai!');
    expect(api.sent.at(-1)!.type).toBe(0);
  });

  it('kết bạn: tra SĐT, không có Zalo → failed, bỏ qua người đã là bạn', async () => {
    const { ctx, api } = await setup();
    api.phones['0901111111'] = 'p1';
    api.phones['0902222222'] = 'uf'; // đã là bạn
    await ctx.db.prepare("INSERT INTO zalo_friends (account_id, uid, name) VALUES ('u-self', 'uf', 'Bạn cũ'), ('u-self', 'ub', 'Bạn B')").run();
    const c = created(await cp.createCampaign(ctx, cInput({ kind: 'friend_request', text: 'Chào {ten}, mình kết bạn nhé', recipients: { phones: ['0901111111, Lan', '0909999999', '0902222222'], uids: ['ub', 'u5'] }, activate: true })));
    const step = async () => { const r = await cp.advanceCampaign(ctx, c.id); clock = new Date(clock.getTime() + 60_000); return r; };
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) { seen.push(await step()); if (created(await cp.campaignDetail(ctx, c.id)).item.state === 'completed') break; }
    const det = created(await cp.campaignDetail(ctx, c.id));
    expect(det.item.state).toBe('completed');
    const by = (k: 'phone' | 'uid', v: string) => det.targets.find((t) => t[k] === v)!;
    expect(by('phone', '0901111111')).toMatchObject({ state: 'sent', uid: 'p1', name: 'Lan' });
    expect(by('phone', '0909999999')).toMatchObject({ state: 'failed', error: 'Số này chưa có Zalo' });
    expect(by('phone', '0902222222')).toMatchObject({ state: 'skipped' });
    expect(by('uid', 'ub')).toMatchObject({ state: 'skipped' });
    expect(by('uid', 'u5')).toMatchObject({ state: 'sent' });
    expect([...api.friendReqs].sort((a, b) => a.uid.localeCompare(b.uid))).toEqual([{ msg: 'Chào Lan, mình kết bạn nhé', uid: 'p1' }, { msg: 'Chào bạn, mình kết bạn nhé', uid: 'u5' }]);
    expect(api.sent.length).toBe(0); // kết bạn không gửi tin
  });

  it('nick bị khoá → chiến dịch tự tạm dừng, người nhận vẫn chờ', async () => {
    const { ctx } = await setup();
    await addScan(ctx, [['g1', 'u1', 'Lan']]);
    const c = created(await cp.createCampaign(ctx, cInput({ recipients: { fromScanGroupIds: ['g1'] }, activate: true })));
    await ctx.db.prepare("UPDATE zalo_accounts SET locked_reason='Zalo khoá'").run();
    expect(await cp.advanceCampaign(ctx, c.id)).toBe('paused');
    const it = created(await cp.campaignDetail(ctx, c.id));
    expect(it.item.state).toBe('paused');
    expect(it.item.pausedReason).toContain('khoá');
    expect(it.item.counts.pending).toBe(1);
  });
});

describe('API', () => {
  it('tải ảnh, tạo chiến dịch, lỗi tiếng Việt', async () => {
    const { ctx } = await setup();
    const app = outreachSendRoutes(ctx);
    const fd = new FormData();
    fd.set('file', new File([PNG], 'x.png', { type: 'image/png' }));
    const up = await app.request('/media', { method: 'POST', body: fd });
    expect(up.status).toBe(201);
    const { media } = (await up.json()) as { media: { id: string; url: string } };
    expect(media.url).toBe(`/api/zalo-outreach/media/${media.id}`);
    const got = await app.request(`/media/${media.id}`);
    expect(got.headers.get('content-type')).toBe('image/png');
    const bad = new FormData();
    bad.set('file', new File(['x'], 'x.txt', { type: 'text/plain' }));
    expect((await app.request('/media', { method: 'POST', body: bad })).status).toBe(400);
    const post = await app.request('/group-broadcasts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'A', accountId: 'u-self', text: 'hi', groupIds: ['g1'], mediaIds: [media.id] }) });
    expect(post.status).toBe(201);
    const list = (await (await app.request('/group-broadcasts')).json()) as { items: { id: number; media: unknown[] }[] };
    expect(list.items[0]!.media.length).toBe(1);
    expect((await app.request('/group-broadcasts/999')).status).toBe(404);
    const e = await app.request('/campaigns', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: '', kind: 'message', accountId: 'u-self' }) });
    expect(e.status).toBe(400);
    expect(((await e.json()) as { error: string }).error).toContain('Đặt tên');
  });
});
