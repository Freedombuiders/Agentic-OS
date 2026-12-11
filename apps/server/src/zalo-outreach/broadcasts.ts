// Gửi một tin vào nhiều nhóm Zalo, ngay hoặc theo lịch ("gửi nhóm theo lịch").
import { ZgGroupBroadcastInputSchema, type ZgGroupBroadcast, type ZgGroupBroadcastDetail, type ZgRun, type ZgRunDetail, type ZgRunTarget, type ZgBroadcastState } from '@aios/shared';
import type { z } from 'zod';
import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { mediaList } from './media.js';
import { rt, randomDelayMs } from './runtime.js';
import { nextRunAt, type ScheduleSpec } from './schedule.js';
import { deliver, ensureConversation, FATAL_CODES } from './send-core.js';
import { seqMap } from "../lib/seq.js";

export type BroadcastInput = z.output<typeof ZgGroupBroadcastInputSchema>;

interface BRow {
  id: number; name: string; account_id: string; text: string; media_ids: string; mention_all: number; group_ids: string; group_names: string;
  schedule_kind: ZgGroupBroadcast['scheduleKind']; run_at: string | null; times_of_day: string; days_of_week: string; end_date: string | null;
  min_delay_sec: number; max_delay_sec: number; state: ZgBroadcastState; next_run_at: string | null; last_run_at: string | null; created_at: string;
}
interface RRow {
  id: number; broadcast_id: number; scheduled_for: string; triggered_by: 'schedule' | 'manual'; state: ZgRun['state'];
  total: number; sent: number; failed: number; skip_reason: string | null; started_at: string | null; finished_at: string | null;
}

export type Fail = { error: string; status: 400 | 404 | 409 };
const fail = (status: Fail['status'], error: string): Fail => ({ status, error });
export const isFail = (x: unknown): x is Fail => !!x && typeof x === 'object' && 'error' in x && 'status' in x;

const parse = <T,>(s: string, fb: T): T => { try { return JSON.parse(s) as T; } catch { return fb; } };
const specOf = (b: BRow): ScheduleSpec => ({ kind: b.schedule_kind, runAt: b.run_at, timesOfDay: parse<string[]>(b.times_of_day, []), daysOfWeek: parse<number[]>(b.days_of_week, []), endDate: b.end_date });
const iso = (d: Date) => d.toISOString();

const toRun = (r: RRow): ZgRun => ({
  id: r.id, broadcastId: r.broadcast_id, scheduledFor: r.scheduled_for, triggeredBy: r.triggered_by, state: r.state,
  total: r.total, sent: r.sent, failed: r.failed, skipReason: r.skip_reason, startedAt: r.started_at, finishedAt: r.finished_at,
});

async function toBroadcast(ctx: ServerContext, b: BRow): Promise<ZgGroupBroadcast> {
  const names = parse<Record<string, string>>(b.group_names, {});
  const last = (await ctx.db.prepare('SELECT * FROM zalo_group_broadcast_runs WHERE broadcast_id=? ORDER BY id DESC LIMIT 1').get(b.id)) as RRow | undefined;
  return {
    id: b.id, name: b.name, accountId: b.account_id, text: b.text, media: await mediaList(ctx, parse<string[]>(b.media_ids, [])), mentionAll: !!b.mention_all,
    groups: parse<string[]>(b.group_ids, []).map((id) => ({ id, name: names[id] ?? '' })),
    scheduleKind: b.schedule_kind, runAt: b.run_at, timesOfDay: parse<string[]>(b.times_of_day, []), daysOfWeek: parse<number[]>(b.days_of_week, []), endDate: b.end_date,
    minDelaySec: b.min_delay_sec, maxDelaySec: b.max_delay_sec, state: b.state, nextRunAt: b.next_run_at, lastRunAt: b.last_run_at,
    lastRun: last ? toRun(last) : null, createdAt: b.created_at,
  };
}

const getRow = async (ctx: ServerContext, id: number) => (await ctx.db.prepare('SELECT * FROM zalo_group_broadcasts WHERE id=?').get(id)) as BRow | undefined;

// ---------- tiến trình đang chạy (trong bộ nhớ) ----------
interface ActiveRun { runId: number; abort: AbortController; reason: 'pause' | 'stop' | null; promise: Promise<void> }
const active = new Map<number, ActiveRun>();
export const isBroadcastRunning = (id: number): boolean => active.has(id);

/** Dừng lượt đang chạy của chiến dịch. 'pause' = đánh dấu huỷ; 'stop' = server tắt, giữ trạng thái chạy dở để chạy tiếp lần sau. */
export function abortBroadcast(id: number, reason: 'pause' | 'stop'): void {
  const a = active.get(id);
  if (!a) return;
  a.reason = reason;
  a.abort.abort();
}
export async function stopAllBroadcasts(): Promise<void> {
  const all = [...active.values()];
  for (const id of [...active.keys()]) abortBroadcast(id, 'stop');
  await Promise.allSettled(all.map((a) => a.promise));
}
export const activeBroadcastIds = (): number[] => [...active.keys()];

// ---------- CRUD ----------
async function validate(ctx: ServerContext, v: BroadcastInput): Promise<Fail | null> {
  if (!await ctx.db.prepare('SELECT 1 FROM zalo_accounts WHERE id=? AND channel=\'zalo\'').get(v.accountId)) return fail(400, 'Không tìm thấy nick Zalo.');
  if ((await mediaList(ctx, v.mediaIds)).length !== v.mediaIds.length) return fail(400, 'Có ảnh không còn tồn tại, hãy tải lại ảnh.');
  return null;
}
async function groupNames(ctx: ServerContext, accountId: string, ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const q = ctx.db.prepare('SELECT name FROM zalo_groups WHERE account_id=? AND group_id=?');
  for (const id of ids) out[id] = ((await q.get(accountId, id)) as { name: string } | undefined)?.name ?? '';
  return out;
}

export async function createBroadcast(ctx: ServerContext, v: BroadcastInput): Promise<ZgGroupBroadcast | Fail> {
  const bad = await validate(ctx, v);
  if (bad) return bad;
  const ids = [...new Set(v.groupIds)];
  const r = await ctx.db.prepare(
      `INSERT INTO zalo_group_broadcasts (name, account_id, text, media_ids, mention_all, group_ids, group_names, schedule_kind, run_at, times_of_day, days_of_week, end_date, min_delay_sec, max_delay_sec)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(v.name, v.accountId, v.text, JSON.stringify(v.mediaIds), v.mentionAll ? 1 : 0, JSON.stringify(ids), JSON.stringify(await groupNames(ctx, v.accountId, ids)), v.scheduleKind,
      v.scheduleKind === 'once' ? v.runAt : null, JSON.stringify(v.scheduleKind === 'daily' || v.scheduleKind === 'weekly' ? v.timesOfDay : []),
      JSON.stringify(v.scheduleKind === 'weekly' ? v.daysOfWeek : []), v.scheduleKind === 'daily' || v.scheduleKind === 'weekly' ? v.endDate : null, v.minDelaySec, v.maxDelaySec);
  const id = Number(r.lastInsertRowid);
  if (v.activate) {
    const a = await activateBroadcast(ctx, id);
    if (isFail(a)) return a;
    return a;
  }
  return await toBroadcast(ctx, (await getRow(ctx, id))!);
}

export async function updateBroadcast(ctx: ServerContext, id: number, v: BroadcastInput): Promise<ZgGroupBroadcast | Fail> {
  const cur = await getRow(ctx, id);
  if (!cur) return fail(404, 'Không tìm thấy chiến dịch gửi nhóm.');
  if (active.has(id)) return fail(409, 'Chiến dịch đang chạy, đợi chạy xong hoặc tạm dừng rồi sửa.');
  const bad = await validate(ctx, v);
  if (bad) return bad;
  const ids = [...new Set(v.groupIds)];
  const weekly = v.scheduleKind === 'weekly';
  const repeat = v.scheduleKind === 'daily' || weekly;
  await ctx.db.prepare(
        `UPDATE zalo_group_broadcasts SET name=?, account_id=?, text=?, media_ids=?, mention_all=?, group_ids=?, group_names=?, schedule_kind=?, run_at=?, times_of_day=?, days_of_week=?, end_date=?, min_delay_sec=?, max_delay_sec=?, updated_at=? WHERE id=?`,
      ).run(v.name, v.accountId, v.text, JSON.stringify(v.mediaIds), v.mentionAll ? 1 : 0, JSON.stringify(ids), JSON.stringify(await groupNames(ctx, v.accountId, ids)), v.scheduleKind,
        v.scheduleKind === 'once' ? v.runAt : null, JSON.stringify(repeat ? v.timesOfDay : []), JSON.stringify(weekly ? v.daysOfWeek : []), repeat ? v.endDate : null, v.minDelaySec, v.maxDelaySec, iso(rt.now()), id);
  if (cur.state === 'active') {
    const a = await activateBroadcast(ctx, id);
    if (isFail(a)) {
      await ctx.db.prepare("UPDATE zalo_group_broadcasts SET state='paused', next_run_at=NULL WHERE id=?").run(id);
      return a;
    }
    return a;
  }
  return await toBroadcast(ctx, (await getRow(ctx, id))!);
}

export async function listBroadcasts(ctx: ServerContext): Promise<ZgGroupBroadcast[]> {
  return await seqMap(((await ctx.db.prepare('SELECT * FROM zalo_group_broadcasts ORDER BY id DESC').all()) as BRow[]), async (b) => await toBroadcast(ctx, b));
}

export async function broadcastDetail(ctx: ServerContext, id: number): Promise<ZgGroupBroadcastDetail | Fail> {
  const b = await getRow(ctx, id);
  if (!b) return fail(404, 'Không tìm thấy chiến dịch gửi nhóm.');
  const runs = ((await ctx.db.prepare('SELECT * FROM zalo_group_broadcast_runs WHERE broadcast_id=? ORDER BY id DESC LIMIT 20').all(id)) as RRow[]).map(toRun);
  return { item: await toBroadcast(ctx, b), runs };
}

export async function runDetail(ctx: ServerContext, runId: number): Promise<ZgRunDetail | Fail> {
  const r = (await ctx.db.prepare('SELECT * FROM zalo_group_broadcast_runs WHERE id=?').get(runId)) as RRow | undefined;
  if (!r) return fail(404, 'Không tìm thấy lượt gửi.');
  const targets = ((await ctx.db.prepare('SELECT group_id, group_name, state, error, sent_at FROM zalo_group_broadcast_targets WHERE run_id=? ORDER BY rowid').all(runId)) as { group_id: string; group_name: string; state: ZgRunTarget['state']; error: string | null; sent_at: string | null }[])
    .map((t) => ({ groupId: t.group_id, groupName: t.group_name, state: t.state, error: t.error, sentAt: t.sent_at }));
  return { run: toRun(r), targets };
}

export async function deleteBroadcast(ctx: ServerContext, id: number): Promise<true | Fail> {
  if (!await getRow(ctx, id)) return fail(404, 'Không tìm thấy chiến dịch gửi nhóm.');
  abortBroadcast(id, 'pause');
  await ctx.db.prepare('DELETE FROM zalo_group_broadcasts WHERE id=?').run(id);
  return true;
}

export async function activateBroadcast(ctx: ServerContext, id: number): Promise<ZgGroupBroadcast | Fail> {
  const b = await getRow(ctx, id);
  if (!b) return fail(404, 'Không tìm thấy chiến dịch gửi nhóm.');
  const now = rt.now();
  let next: Date | null;
  if (b.schedule_kind === 'now') next = now;
  else if (b.schedule_kind === 'once') {
    const t = b.run_at ? Date.parse(b.run_at) : NaN;
    if (Number.isNaN(t)) return fail(400, 'Chưa chọn thời điểm gửi.');
    next = new Date(Math.max(t, now.getTime())); // đã quá giờ thì gửi ngay
  } else {
    next = nextRunAt(specOf(b), now);
    if (!next) return fail(409, 'Lịch này đã hết hạn (quá ngày kết thúc), hãy sửa lịch.');
  }
  await ctx.db.prepare("UPDATE zalo_group_broadcasts SET state='active', next_run_at=?, updated_at=? WHERE id=?").run(iso(next), iso(now), id);
  return await toBroadcast(ctx, (await getRow(ctx, id))!);
}

export async function pauseBroadcast(ctx: ServerContext, id: number): Promise<ZgGroupBroadcast | Fail> {
  const b = await getRow(ctx, id);
  if (!b) return fail(404, 'Không tìm thấy chiến dịch gửi nhóm.');
  abortBroadcast(id, 'pause');
  await ctx.db.prepare("UPDATE zalo_group_broadcasts SET state='paused', next_run_at=NULL, updated_at=? WHERE id=? AND state IN ('active','draft')").run(iso(rt.now()), id);
  return await toBroadcast(ctx, (await getRow(ctx, id))!);
}

// ---------- chạy ----------
export interface StartedRun { runId: number; /** Hoàn tất khi lượt chạy xong (test dùng để chờ). */ done: Promise<void>; skipped: boolean }

/** Tạo lượt chạy rồi chạy nền. null = đã có lượt trùng giờ (khoá UNIQUE). */
export async function startRun(ctx: ServerContext, broadcastId: number, scheduledFor: string, triggeredBy: 'schedule' | 'manual'): Promise<StartedRun | null> {
  const b = await getRow(ctx, broadcastId);
  if (!b) return null;
  const ins = await ctx.db.prepare('INSERT OR IGNORE INTO zalo_group_broadcast_runs (broadcast_id, scheduled_for, triggered_by, total) VALUES (?, ?, ?, ?)')
      .run(broadcastId, scheduledFor, triggeredBy, parse<string[]>(b.group_ids, []).length);
  if (ins.changes === 0) return null;
  const runId = Number(ins.lastInsertRowid);
  const nowIso = iso(rt.now());
  const finish = async (reason: string) => {
    await ctx.db.prepare("UPDATE zalo_group_broadcast_runs SET state='skipped', skip_reason=?, finished_at=? WHERE id=?").run(reason, nowIso, runId);
  };
  const mgr = getZaloManager(ctx);
  if (active.has(broadcastId) || await ctx.db.prepare("SELECT 1 FROM zalo_group_broadcast_runs WHERE broadcast_id=? AND state='running' AND id<>?").get(broadcastId, runId)) {
    await finish('PREVIOUS_RUN_ACTIVE');
    return { runId, done: Promise.resolve(), skipped: true };
  }
  if (!mgr.isConnected(b.account_id)) {
    await finish('NICK_OFFLINE');
    return { runId, done: Promise.resolve(), skipped: true };
  }
  // Tạo danh sách đích một lần; chạy tiếp (resume) dùng lại đúng danh sách này.
  const names = parse<Record<string, string>>(b.group_names, {});
  const ins2 = ctx.db.prepare('INSERT OR IGNORE INTO zalo_group_broadcast_targets (run_id, group_id, group_name) VALUES (?, ?, ?)');
  for (const g of parse<string[]>(b.group_ids, [])) await ins2.run(runId, g, names[g] ?? '');
  return { runId, done: launch(ctx, broadcastId, runId), skipped: false };
}

function launch(ctx: ServerContext, broadcastId: number, runId: number): Promise<void> {
  const abort = new AbortController();
  const entry: ActiveRun = { runId, abort, reason: null, promise: Promise.resolve() };
  active.set(broadcastId, entry);
  entry.promise = executeRun(ctx, broadcastId, runId, entry)
    .catch((e) => { ctx.log(`[zalo-outreach] lượt gửi nhóm #${runId} lỗi: ${e instanceof Error ? e.message : String(e)}`); })
    .finally(() => { if (active.get(broadcastId) === entry) active.delete(broadcastId); });
  return entry.promise;
}

/** Chạy tiếp một lượt dở dang (sau khi server khởi động lại). */
export function resumeRun(ctx: ServerContext, broadcastId: number, runId: number): Promise<void> | null {
  if (active.has(broadcastId)) return null;
  return launch(ctx, broadcastId, runId);
}

/** Chạy ngay một lần theo yêu cầu người dùng. */
export async function runBroadcastNow(ctx: ServerContext, id: number): Promise<StartedRun | Fail> {
  const b = await getRow(ctx, id);
  if (!b) return fail(404, 'Không tìm thấy chiến dịch gửi nhóm.');
  if (active.has(id)) return fail(409, 'Chiến dịch đang chạy.');
  if (b.state === 'cancelled') return fail(409, 'Chiến dịch đã huỷ.');
  const sf = iso(rt.now());
  const r = await startRun(ctx, id, sf, 'manual');
  if (!r) return fail(409, 'Vừa có một lượt chạy cùng thời điểm, thử lại sau giây lát.');
  return r;
}

/** Scheduler gọi khi next_run_at đến hạn: dời mốc kế tiếp NGAY (để tick sau không bắt lại), rồi chạy. */
export async function claimDueRun(ctx: ServerContext, b: { id: number }): Promise<StartedRun | null> {
  const row = await getRow(ctx, b.id);
  if (!row || row.state !== 'active' || !row.next_run_at) return null;
  const now = rt.now();
  const scheduledFor = row.next_run_at;
  const next = nextRunAt(specOf(row), now);
  await ctx.db.prepare('UPDATE zalo_group_broadcasts SET next_run_at=?, last_run_at=? WHERE id=?').run(next ? iso(next) : null, iso(now), b.id);
  const started = await startRun(ctx, b.id, scheduledFor, 'schedule');
  if (started?.skipped) await afterRun(ctx, b.id);
  return started;
}

/** Sau mỗi lượt theo lịch: hết mốc kế tiếp thì chiến dịch xong. */
async function afterRun(ctx: ServerContext, broadcastId: number): Promise<void> {
  await ctx.db.prepare("UPDATE zalo_group_broadcasts SET state='completed', updated_at=? WHERE id=? AND state='active' AND next_run_at IS NULL").run(iso(rt.now()), broadcastId);
}

async function executeRun(ctx: ServerContext, broadcastId: number, runId: number, entry: ActiveRun): Promise<void> {
  const db = ctx.db;
  const b = await getRow(ctx, broadcastId);
  if (!b) return;
  const mgr = getZaloManager(ctx);
  const run0 = (await db.prepare('SELECT triggered_by FROM zalo_group_broadcast_runs WHERE id=?').get(runId)) as { triggered_by: string } | undefined;
  if (!run0) return;
  await db.prepare("UPDATE zalo_group_broadcast_runs SET state='running', started_at=COALESCE(started_at, ?) WHERE id=?").run(iso(rt.now()), runId);
  // Chạy tiếp sau khi khởi động lại: nick có thể đang kết nối lại, chờ tối đa ~1 phút.
  for (let i = 0; i < 12 && !mgr.isConnected(b.account_id) && !entry.abort.signal.aborted; i++) await rt.sleep(5000, entry.abort.signal);
  const mediaIds = parse<string[]>(b.media_ids, []);
  const targets = (await db.prepare("SELECT group_id, group_name, sent_steps FROM zalo_group_broadcast_targets WHERE run_id=? AND state='pending' ORDER BY rowid").all(runId)) as { group_id: string; group_name: string; sent_steps: number }[];
  const upd = {
    sent: db.prepare("UPDATE zalo_group_broadcast_targets SET state='sent', error=NULL, sent_at=?, sent_steps=2 WHERE run_id=? AND group_id=?"),
    failed: db.prepare("UPDATE zalo_group_broadcast_targets SET state='failed', error=? WHERE run_id=? AND group_id=?"),
    step: db.prepare('UPDATE zalo_group_broadcast_targets SET sent_steps=? WHERE run_id=? AND group_id=?'),
    skip: db.prepare("UPDATE zalo_group_broadcast_targets SET state='skipped', error=? WHERE run_id=? AND group_id=? AND state='pending'"),
  };
  const recount = async () => await db.prepare("UPDATE zalo_group_broadcast_runs SET sent=(SELECT COUNT(*) FROM zalo_group_broadcast_targets WHERE run_id=? AND state='sent'), failed=(SELECT COUNT(*) FROM zalo_group_broadcast_targets WHERE run_id=? AND state='failed') WHERE id=?").run(runId, runId, runId);

  let fatalStreak = 0;
  let stopMsg: string | null = null;
  let first = true;
  for (const t of targets) {
    if (entry.abort.signal.aborted) break;
    if (!first) {
      await rt.sleep(randomDelayMs(b.min_delay_sec, b.max_delay_sec), entry.abort.signal);
      if (entry.abort.signal.aborted) break;
    }
    first = false;
    const conv = await ensureConversation(ctx, b.account_id, t.group_id, 'group', t.group_name);
    const res = await deliver(ctx, mgr, {
      conversationId: conv.conversationId, text: b.text, mediaIds, mentionAll: !!b.mention_all, requestPrefix: `gb:${runId}:${t.group_id}`, doneSteps: t.sent_steps,
      onStep: async (s) => { await upd.step.run(s, runId, t.group_id); },
    });
    if (res.ok) {
      await upd.sent.run(iso(rt.now()), runId, t.group_id);
      fatalStreak = 0;
    } else {
      await upd.failed.run(res.error, runId, t.group_id);
      fatalStreak = FATAL_CODES.has(res.code) ? fatalStreak + 1 : 0;
      if (fatalStreak >= 3) stopMsg = res.error;
    }
    await recount();
    if (stopMsg) break;
  }

  // Server tắt giữa chừng: giữ nguyên 'running' + mục còn chờ để chạy tiếp khi khởi động lại.
  if (entry.abort.signal.aborted && entry.reason === 'stop') return;

  const reasonText = stopMsg ? `Đã dừng vì nick không gửi được: ${stopMsg}` : 'Đã dừng (tạm dừng hoặc huỷ chiến dịch).';
  if (stopMsg || entry.abort.signal.aborted) {
    for (const t of targets) await upd.skip.run(reasonText, runId, t.group_id);
  }
  await recount();
  const c = (await db.prepare("SELECT sent, failed, (SELECT COUNT(*) FROM zalo_group_broadcast_targets WHERE run_id=? AND state='skipped') AS skipped FROM zalo_group_broadcast_runs WHERE id=?").get(runId, runId)) as { sent: number; failed: number; skipped: number } | undefined;
  if (!c) return; // chiến dịch đã bị xoá giữa chừng
  const state = entry.abort.signal.aborted && !stopMsg ? 'cancelled' : c.sent === 0 ? 'failed' : c.failed === 0 && c.skipped === 0 ? 'completed' : 'partial';
  await db.prepare('UPDATE zalo_group_broadcast_runs SET state=?, finished_at=? WHERE id=?').run(state, iso(rt.now()), runId);
  await db.prepare('UPDATE zalo_group_broadcasts SET last_run_at=? WHERE id=?').run(iso(rt.now()), broadcastId);
  if (stopMsg) {
    await db.prepare("UPDATE zalo_group_broadcasts SET state='paused', next_run_at=NULL, updated_at=? WHERE id=?").run(iso(rt.now()), broadcastId);
    ctx.log(`[zalo-outreach] chiến dịch gửi nhóm #${broadcastId} tạm dừng: ${stopMsg}`);
  } else if (run0.triggered_by === 'schedule' || b.schedule_kind === 'now') {
    await afterRun(ctx, broadcastId);
  }
}

/** Khi server khởi động: lượt đang 'running'/'pending' do tiến trình trước bỏ dở. Chạy tiếp nếu chiến dịch còn bật và lượt mới bắt đầu trong 6 giờ qua; không thì đóng lại. */
export async function recoverBroadcastRuns(ctx: ServerContext): Promise<void> {
  const rows = (await ctx.db.prepare("SELECT r.id, r.broadcast_id, r.started_at, r.scheduled_for, b.state AS bstate FROM zalo_group_broadcast_runs r JOIN zalo_group_broadcasts b ON b.id=r.broadcast_id WHERE r.state IN ('running','pending')").all()) as { id: number; broadcast_id: number; started_at: string | null; scheduled_for: string; bstate: string }[];
  const now = rt.now().getTime();
  for (const r of rows) {
    const t = Date.parse(r.started_at ?? r.scheduled_for);
    if ((r.bstate === 'active' || r.bstate === 'draft' || r.bstate === 'completed') && now - t < 6 * 3600_000) {
      resumeRun(ctx, r.broadcast_id, r.id);
    } else {
      await ctx.db.prepare("UPDATE zalo_group_broadcast_targets SET state='skipped', error='Server khởi động lại, lượt này bị bỏ.' WHERE run_id=? AND state='pending'").run(r.id);
      await ctx.db.prepare("UPDATE zalo_group_broadcast_runs SET state='failed', skip_reason='SERVER_RESTART', finished_at=? WHERE id=?").run(iso(rt.now()), r.id);
    }
  }
}

/** Chiến dịch đến hạn chạy. */
export async function dueBroadcasts(ctx: ServerContext): Promise<{ id: number }[]> {
  return (await ctx.db.prepare("SELECT id FROM zalo_group_broadcasts WHERE state='active' AND next_run_at IS NOT NULL AND next_run_at<=? ORDER BY next_run_at").all(iso(rt.now()))) as { id: number }[];
}
