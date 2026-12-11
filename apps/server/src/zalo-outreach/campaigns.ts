// Gửi 1-1 / kết bạn hàng loạt cho một danh sách người, rải đều trong khung giờ, có hạn mức mỗi ngày.
import type { z } from 'zod';
import { ZgRecipientsSchema, type ZgCampaignInputSchema, type ZgAddTargetsResult, type ZgCampaign, type ZgCampaignDetail, type ZgCampaignPatch, type ZgCampaignTarget, type ZgBroadcastState, type ZgRecipients } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { checkAction, recordAction, type AccountLimitRow } from '../zalo/limits.js';
import { mediaList } from './media.js';
import { rt, randomDelayMs } from './runtime.js';
import { inWindow, vnDayStart } from './schedule.js';
import { deliver, ensureConversation } from './send-core.js';
import type { Fail } from './broadcasts.js';
import { seqMap } from "../lib/seq.js";

interface CRow {
  id: number; name: string; kind: 'message' | 'friend_request'; account_id: string; text: string; media_ids: string; window_start: string; window_end: string;
  daily_cap: number; min_delay_sec: number; max_delay_sec: number; skip_friends: number; state: ZgBroadcastState; paused_reason: string | null; next_send_at: string | null; created_at: string;
}
interface TRow { id: number; campaign_id: number; uid: string | null; phone: string | null; name: string; state: ZgCampaignTarget['state']; error: string | null; sent_at: string | null }

const fail = (status: Fail['status'], error: string): Fail => ({ status, error });
const iso = (d: Date) => d.toISOString();
const parseIds = (s: string): string[] => { try { return JSON.parse(s) as string[]; } catch { return []; } };
export const NO_ZALO = 'Số này chưa có Zalo';

const getRow = async (ctx: ServerContext, id: number) => (await ctx.db.prepare('SELECT * FROM zalo_campaigns WHERE id=?').get(id)) as CRow | undefined;

async function counts(ctx: ServerContext, id: number): Promise<ZgCampaign['counts']> {
  const r = (await ctx.db.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(state='pending'),0) AS pending, COALESCE(SUM(state='sent'),0) AS sent, COALESCE(SUM(state='failed'),0) AS failed, COALESCE(SUM(state='skipped'),0) AS skipped,
       COALESCE(SUM(state='sent' AND sent_at>=?),0) AS sentToday FROM zalo_campaign_targets WHERE campaign_id=?`,
    ).get(iso(vnDayStart(rt.now())), id)) as ZgCampaign['counts'];
  return r;
}

async function toCampaign(ctx: ServerContext, c: CRow): Promise<ZgCampaign> {
  return {
    id: c.id, name: c.name, kind: c.kind, accountId: c.account_id, text: c.text, media: await mediaList(ctx, parseIds(c.media_ids)),
    windowStart: c.window_start, windowEnd: c.window_end, dailyCap: c.daily_cap, minDelaySec: c.min_delay_sec, maxDelaySec: c.max_delay_sec, skipFriends: !!c.skip_friends,
    state: c.state, pausedReason: c.paused_reason, nextSendAt: c.next_send_at, counts: await counts(ctx, c.id), createdAt: c.created_at,
  };
}
const toTarget = (t: TRow): ZgCampaignTarget => ({ id: t.id, uid: t.uid, phone: t.phone, name: t.name, state: t.state, error: t.error, sentAt: t.sent_at });

// ---------- người nhận ----------
/** "0901234567, Lan" → { phone: '0901234567', name: 'Lan' }. 84… → 0…; null nếu không giống số điện thoại. */
export function parsePhoneLine(line: string): { phone: string; name: string } | null {
  const m = line.match(/^([^,;\t]*)[,;\t]?(.*)$/s);
  let digits = (m?.[1] ?? '').replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length >= 11) digits = '0' + digits.slice(2);
  else if (digits.length === 9 && !digits.startsWith('0')) digits = '0' + digits;
  if (!/^0\d{8,10}$/.test(digits)) return null;
  return { phone: digits, name: (m?.[2] ?? '').trim() };
}

interface Cand { uid: string | null; phone: string | null; name: string }

async function resolveRecipients(ctx: ServerContext, accountId: string, input: ZgRecipients): Promise<{ cands: Cand[]; dupInInput: number }> {
  const r = ZgRecipientsSchema.parse(input ?? {});
  const db = ctx.db;
  const nameOf = async (uid: string): Promise<string> => {
    const s = (await db.prepare("SELECT COALESCE(NULLIF(name,''), zalo_name) AS n FROM zalo_scan_members WHERE account_id=? AND uid=? AND (name<>'' OR zalo_name<>'') LIMIT 1").get(accountId, uid)) as { n: string } | undefined;
    if (s?.n) return s.n;
    const f = (await db.prepare("SELECT COALESCE(NULLIF(name,''), zalo_name) AS n FROM zalo_friends WHERE account_id=? AND uid=?").get(accountId, uid)) as { n: string } | undefined;
    if (f?.n) return f.n;
    return ((await db.prepare('SELECT name FROM zalo_people WHERE account_id=? AND uid=?').get(accountId, uid)) as { name: string } | undefined)?.name ?? '';
  };
  const seenUid = new Set<string>([accountId]); // loại chính nick
  const seenPhone = new Set<string>();
  const cands: Cand[] = [];
  let dup = 0;
  const addUid = async (uid: string, name: string) => {
    if (uid === accountId) return;
    if (seenUid.has(uid)) { dup++; return; }
    seenUid.add(uid);
    cands.push({ uid, phone: null, name: name || await nameOf(uid) });
  };
  for (const uid of r.uids) await addUid(uid.trim(), '');
  if (r.fromScanGroupIds.length) {
    const rows = (await db.prepare(
          `SELECT m.uid, COALESCE(NULLIF(m.name,''), m.zalo_name) AS n FROM zalo_scan_members m WHERE m.account_id=? AND m.group_id IN (SELECT value FROM json_array_elements_text(?::json))
         ${r.onlyNonFriends ? 'AND m.uid NOT IN (SELECT uid FROM zalo_friends WHERE account_id=m.account_id)' : ''} ORDER BY m.uid`,
        ).all(accountId, JSON.stringify(r.fromScanGroupIds))) as { uid: string; n: string }[];
    for (const x of rows) await addUid(x.uid, x.n);
  }
  for (const line of r.phones) {
    const p = parsePhoneLine(line);
    if (!p) continue;
    if (seenPhone.has(p.phone)) { dup++; continue; }
    seenPhone.add(p.phone);
    // Số đã là bạn thì biết luôn uid.
    const fr = (await db.prepare('SELECT uid, COALESCE(NULLIF(name,\'\'), zalo_name) AS n FROM zalo_friends WHERE account_id=? AND phone=?').get(accountId, p.phone)) as { uid: string; n: string } | undefined;
    if (fr) {
      if (fr.uid === accountId || seenUid.has(fr.uid)) { dup++; continue; }
      seenUid.add(fr.uid);
      cands.push({ uid: fr.uid, phone: p.phone, name: p.name || fr.n });
    } else cands.push({ uid: null, phone: p.phone, name: p.name });
  }
  return { cands, dupInInput: dup };
}

async function insertTargets(ctx: ServerContext, campaignId: number, accountId: string, rec: ZgRecipients): Promise<ZgAddTargetsResult> {
  const { cands, dupInInput } = await resolveRecipients(ctx, accountId, rec);
  const ins = ctx.db.prepare('INSERT OR IGNORE INTO zalo_campaign_targets (campaign_id, uid, phone, name) VALUES (?, ?, ?, ?)');
  let added = 0;
  let duplicate = dupInInput;
  await ctx.db.transaction(async () => {
        for (const c of cands) { if ((await ins.run(campaignId, c.uid, c.phone, c.name)).changes) added++; else duplicate++; }
      })();
  return { added, duplicate };
}

// ---------- CRUD ----------
async function checkSettings(ctx: ServerContext, v: { kind: string; accountId?: string; text: string; mediaIds: string[]; windowStart: string; windowEnd: string; minDelaySec: number; maxDelaySec: number }): Promise<Fail | null> {
  if (v.accountId !== undefined && !await ctx.db.prepare('SELECT 1 FROM zalo_accounts WHERE id=? AND channel=\'zalo\'').get(v.accountId)) return fail(400, 'Không tìm thấy nick Zalo.');
  if (v.kind === 'message' && v.text.trim() === '' && v.mediaIds.length === 0) return fail(400, 'Nhập nội dung tin.');
  if (v.kind === 'friend_request' && v.text.length > 150) return fail(400, 'Lời mời kết bạn tối đa 150 ký tự.');
  if (v.minDelaySec > v.maxDelaySec) return fail(400, 'Nghỉ tối thiểu phải ≤ tối đa.');
  if (v.windowStart >= v.windowEnd) return fail(400, 'Giờ bắt đầu phải trước giờ kết thúc.');
  if (v.kind === 'message' && (await mediaList(ctx, v.mediaIds)).length !== v.mediaIds.length) return fail(400, 'Có ảnh không còn tồn tại, hãy tải lại ảnh.');
  return null;
}

/** `v` đã qua ZgCampaignInputSchema.parse (có đủ giá trị mặc định). */
export async function createCampaign(ctx: ServerContext, v: z.output<typeof ZgCampaignInputSchema>): Promise<ZgCampaign | Fail> {
  const bad = await checkSettings(ctx, v);
  if (bad) return bad;
  const mediaIds = v.kind === 'message' ? v.mediaIds : [];
  const r = await ctx.db.prepare(
      'INSERT INTO zalo_campaigns (name, kind, account_id, text, media_ids, window_start, window_end, daily_cap, min_delay_sec, max_delay_sec, skip_friends) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(v.name, v.kind, v.accountId, v.text, JSON.stringify(mediaIds), v.windowStart, v.windowEnd, v.dailyCap, v.minDelaySec, v.maxDelaySec, v.skipFriends ? 1 : 0);
  const id = Number(r.lastInsertRowid);
  await insertTargets(ctx, id, v.accountId, v.recipients);
  if (v.activate) return await activateCampaign(ctx, id);
  return await toCampaign(ctx, (await getRow(ctx, id))!);
}

export async function listCampaigns(ctx: ServerContext): Promise<ZgCampaign[]> {
  return await seqMap(((await ctx.db.prepare('SELECT * FROM zalo_campaigns ORDER BY id DESC').all()) as CRow[]), async (c) => await toCampaign(ctx, c));
}

export async function campaignDetail(ctx: ServerContext, id: number): Promise<ZgCampaignDetail | Fail> {
  const c = await getRow(ctx, id);
  if (!c) return fail(404, 'Không tìm thấy chiến dịch.');
  const targets = ((await ctx.db.prepare('SELECT * FROM zalo_campaign_targets WHERE campaign_id=? ORDER BY id LIMIT 500').all(id)) as TRow[]).map(toTarget);
  const total = ((await ctx.db.prepare('SELECT COUNT(*) AS n FROM zalo_campaign_targets WHERE campaign_id=?').get(id)) as { n: number }).n;
  return { item: await toCampaign(ctx, c), targets, targetsTotal: total };
}

export async function patchCampaign(ctx: ServerContext, id: number, p: ZgCampaignPatch): Promise<ZgCampaign | Fail> {
  const c = await getRow(ctx, id);
  if (!c) return fail(404, 'Không tìm thấy chiến dịch.');
  const m = {
    name: p.name ?? c.name, text: p.text ?? c.text, mediaIds: p.mediaIds ?? parseIds(c.media_ids), windowStart: p.windowStart ?? c.window_start, windowEnd: p.windowEnd ?? c.window_end,
    dailyCap: p.dailyCap ?? c.daily_cap, minDelaySec: p.minDelaySec ?? c.min_delay_sec, maxDelaySec: p.maxDelaySec ?? c.max_delay_sec, skipFriends: p.skipFriends ?? !!c.skip_friends,
  };
  if (c.kind === 'friend_request') m.mediaIds = [];
  const bad = await checkSettings(ctx, { kind: c.kind, ...m });
  if (bad) return bad;
  await ctx.db.prepare('UPDATE zalo_campaigns SET name=?, text=?, media_ids=?, window_start=?, window_end=?, daily_cap=?, min_delay_sec=?, max_delay_sec=?, skip_friends=?, updated_at=? WHERE id=?')
        .run(m.name, m.text, JSON.stringify(m.mediaIds), m.windowStart, m.windowEnd, m.dailyCap, m.minDelaySec, m.maxDelaySec, m.skipFriends ? 1 : 0, iso(rt.now()), id);
  return await toCampaign(ctx, (await getRow(ctx, id))!);
}

export async function addTargets(ctx: ServerContext, id: number, rec: ZgRecipients): Promise<ZgAddTargetsResult | Fail> {
  const c = await getRow(ctx, id);
  if (!c) return fail(404, 'Không tìm thấy chiến dịch.');
  const res = await insertTargets(ctx, id, c.account_id, rec);
  // Thêm người vào chiến dịch đã xong: chạy tiếp.
  if (res.added > 0 && c.state === 'completed') await ctx.db.prepare("UPDATE zalo_campaigns SET state='active', updated_at=? WHERE id=?").run(iso(rt.now()), id);
  return res;
}

export async function deleteCampaign(ctx: ServerContext, id: number): Promise<true | Fail> {
  if (!await getRow(ctx, id)) return fail(404, 'Không tìm thấy chiến dịch.');
  await ctx.db.prepare('DELETE FROM zalo_campaigns WHERE id=?').run(id);
  return true;
}

export async function activateCampaign(ctx: ServerContext, id: number): Promise<ZgCampaign | Fail> {
  const c = await getRow(ctx, id);
  if (!c) return fail(404, 'Không tìm thấy chiến dịch.');
  const pending = ((await ctx.db.prepare("SELECT COUNT(*) AS n FROM zalo_campaign_targets WHERE campaign_id=? AND state='pending'").get(id)) as { n: number }).n;
  if (pending === 0) return fail(409, 'Chưa có người nhận nào đang chờ gửi.');
  await ctx.db.prepare("UPDATE zalo_campaigns SET state='active', paused_reason=NULL, next_send_at=NULL, updated_at=? WHERE id=?").run(iso(rt.now()), id);
  return await toCampaign(ctx, (await getRow(ctx, id))!);
}

export async function pauseCampaign(ctx: ServerContext, id: number): Promise<ZgCampaign | Fail> {
  const c = await getRow(ctx, id);
  if (!c) return fail(404, 'Không tìm thấy chiến dịch.');
  await ctx.db.prepare("UPDATE zalo_campaigns SET state='paused', paused_reason=NULL, updated_at=? WHERE id=? AND state IN ('active','draft')").run(iso(rt.now()), id);
  return await toCampaign(ctx, (await getRow(ctx, id))!);
}

// ---------- gửi từng người ----------
export type StepResult = 'inactive' | 'wait' | 'offline' | 'window' | 'cap' | 'sent' | 'failed' | 'skipped' | 'paused' | 'done';

const fillName = (tpl: string, name: string): string => tpl.replace(/\{ten\}/gi, name.trim() || 'bạn');

async function setNext(ctx: ServerContext, c: CRow, extraMs = 0): Promise<void> {
  await ctx.db.prepare('UPDATE zalo_campaigns SET next_send_at=? WHERE id=?').run(iso(new Date(rt.now().getTime() + randomDelayMs(c.min_delay_sec, c.max_delay_sec) + extraMs)), c.id);
}
async function pauseWith(ctx: ServerContext, id: number, reason: string): Promise<void> {
  await ctx.db.prepare("UPDATE zalo_campaigns SET state='paused', paused_reason=?, updated_at=? WHERE id=?").run(reason, iso(rt.now()), id);
  ctx.log(`[zalo-outreach] chiến dịch #${id} tự tạm dừng: ${reason}`);
}
async function finishIfDone(ctx: ServerContext, id: number): Promise<boolean> {
  const left = await ctx.db.prepare("SELECT 1 FROM zalo_campaign_targets WHERE campaign_id=? AND state='pending' LIMIT 1").get(id);
  if (left) return false;
  await ctx.db.prepare("UPDATE zalo_campaigns SET state='completed', next_send_at=NULL, updated_at=? WHERE id=? AND state='active'").run(iso(rt.now()), id);
  return true;
}
/** Ba lần gửi thật gần nhất đều lỗi (không tính "số chưa có Zalo", đó là lỗi của dữ liệu chứ không phải của nick). */
async function threeFailures(ctx: ServerContext, id: number): Promise<boolean> {
  const last = (await ctx.db.prepare("SELECT state FROM zalo_campaign_targets WHERE campaign_id=? AND state IN ('sent','failed') AND COALESCE(error,'')<>? ORDER BY id DESC LIMIT 3").all(id, NO_ZALO)) as { state: string }[];
  return last.length === 3 && last.every((x) => x.state === 'failed');
}

/** Gửi tối đa MỘT người của chiến dịch (scheduler gọi mỗi tick). Người đã là bạn/không nhận tin thì bỏ qua không tốn lượt. */
export async function advanceCampaign(ctx: ServerContext, id: number): Promise<StepResult> {
  const mgr = getZaloManager(ctx);
  for (let guard = 0; guard < 1000; guard++) {
    const c = await getRow(ctx, id);
    if (!c || c.state !== 'active') return 'inactive';
    const now = rt.now();
    if (c.next_send_at && Date.parse(c.next_send_at) > now.getTime()) return 'wait';
    if (!mgr.isConnected(c.account_id)) return 'offline';
    if (!inWindow(now, c.window_start, c.window_end)) return 'window';
    if ((await counts(ctx, id)).sentToday >= c.daily_cap) return 'cap';
    const t = (await ctx.db.prepare("SELECT * FROM zalo_campaign_targets WHERE campaign_id=? AND state='pending' ORDER BY id LIMIT 1").get(id)) as TRow | undefined;
    if (!t) { await finishIfDone(ctx, id); return 'done'; }
    const res = await processTarget(ctx, mgr, c, t);
    if (res !== 'skipped') { await finishIfDone(ctx, id); return res; }
    if (await finishIfDone(ctx, id)) return 'skipped';
  }
  return 'skipped';
}

const setTarget = async (ctx: ServerContext, tid: number, state: TRow['state'], error: string | null, sentAt: string | null = null) =>
  await ctx.db.prepare('UPDATE zalo_campaign_targets SET state=?, error=?, sent_at=? WHERE id=?').run(state, error, sentAt, tid);

async function processTarget(ctx: ServerContext, mgr: Awaited<ReturnType<typeof getZaloManager>>, c: CRow, t: TRow): Promise<StepResult> {
  const db = ctx.db;
  let uid = t.uid;
  let name = t.name;
  const isFriend = async (u: string) => !!await db.prepare('SELECT 1 FROM zalo_friends WHERE account_id=? AND uid=?').get(c.account_id, u);

  if (c.kind === 'friend_request' && c.skip_friends && uid && await isFriend(uid)) { await setTarget(ctx, t.id, 'skipped', 'Đã là bạn bè'); return 'skipped'; }

  if (!uid) {
    if (!t.phone) { await setTarget(ctx, t.id, 'failed', 'Thiếu uid và số điện thoại'); return 'failed'; }
    const phone = t.phone;
    const f = await mgr.withApi(c.account_id, async (api) => {
      if (!api.findUser) throw new Error('Bản Zalo này chưa hỗ trợ tra số điện thoại.');
      return api.findUser(phone);
    }, { queue: true });
    if (!f.ok) {
      if (f.code === 'NOT_CONNECTED') return 'offline';
      await setTarget(ctx, t.id, 'failed', f.message);
      await setNext(ctx, c);
      if (await threeFailures(ctx, c.id)) await pauseWith(ctx, c.id, 'Ba lần gửi liên tiếp đều lỗi, kiểm tra nick rồi bật lại.');
      return 'failed';
    }
    const found = f.value;
    if (!found?.uid) { await setTarget(ctx, t.id, 'failed', NO_ZALO); await setNext(ctx, c); return 'failed'; }
    uid = String(found.uid);
    name = name || found.display_name || found.zalo_name || '';
    if (uid === c.account_id) { await setTarget(ctx, t.id, 'skipped', 'Đây là chính nick gửi'); return 'skipped'; }
    const clash = await db.prepare('SELECT id FROM zalo_campaign_targets WHERE campaign_id=? AND uid=? AND id<>?').get(c.id, uid, t.id);
    if (clash) { await setTarget(ctx, t.id, 'skipped', 'Trùng người nhận khác trong danh sách'); await setNext(ctx, c); return 'skipped'; }
    await db.prepare('UPDATE zalo_campaign_targets SET uid=?, name=? WHERE id=?').run(uid, name, t.id);
    await setNext(ctx, c); // tra số cũng là một lần gọi Zalo, nghỉ trước khi gửi thật
    if (c.kind === 'friend_request' && c.skip_friends && await isFriend(uid)) { await setTarget(ctx, t.id, 'skipped', 'Đã là bạn bè'); return 'skipped'; }
    return 'wait';
  }

  const conv = await ensureConversation(ctx, c.account_id, uid, 'dm', name);
  const text = fillName(c.text, name);

  if (c.kind === 'message') {
    const r = await deliver(ctx, mgr, { conversationId: conv.conversationId, text, mediaIds: parseIds(c.media_ids), requestPrefix: `cp:${c.id}:${t.id}` });
    if (r.ok) { await setTarget(ctx, t.id, 'sent', null, iso(rt.now())); await setNext(ctx, c); return 'sent'; }
    return await afterFail(ctx, c, t, r.code, r.error);
  }

  // Kết bạn: qua kiểm tra chống khoá (không tính vào hạn mức tin), xếp hàng chung với tin của nick.
  const acc = (await db.prepare('SELECT * FROM zalo_accounts WHERE id=?').get(c.account_id)) as AccountLimitRow | undefined;
  if (!acc) { await pauseWith(ctx, c.id, 'Không tìm thấy nick Zalo.'); return 'paused'; }
  const chk = await checkAction(db, acc, conv.threadId, rt.now());
  if (!chk.ok) return await afterFail(ctx, c, t, chk.code, chk.message);
  const target = uid;
  const msg = text.slice(0, 150);
  const res = await mgr.withApi(c.account_id, async (api) => {
    if (!api.sendFriendRequest) throw new Error('Bản Zalo này chưa hỗ trợ kết bạn.');
    return api.sendFriendRequest(msg, target);
  }, { queue: true });
  if (res.ok) { await recordAction(db, c.account_id, rt.now()); await setTarget(ctx, t.id, 'sent', null, iso(rt.now())); await setNext(ctx, c); return 'sent'; }
  if (res.code === 'NOT_CONNECTED') return 'offline';
  return await afterFail(ctx, c, t, 'ERROR', res.message);
}

/** Xử lý một lần gửi không thành công theo mã lỗi. */
async function afterFail(ctx: ServerContext, c: CRow, t: TRow, code: string, error: string): Promise<StepResult> {
  if (code === 'LOCKED' || code === 'SEND_OFF') { await pauseWith(ctx, c.id, error); return 'paused'; }
  if (code === 'NOT_CONNECTED') return 'offline';
  if (code === 'LIMIT') { await ctx.db.prepare('UPDATE zalo_campaigns SET next_send_at=? WHERE id=?').run(iso(new Date(rt.now().getTime() + 10 * 60_000)), c.id); return 'cap'; }
  if (code === 'RATE') { await ctx.db.prepare('UPDATE zalo_campaigns SET next_send_at=? WHERE id=?').run(iso(new Date(rt.now().getTime() + 30_000)), c.id); return 'wait'; }
  if (code === 'OPTOUT') { await setTarget(ctx, t.id, 'skipped', 'Người này đã nhờ không nhắn nữa'); return 'skipped'; }
  await setTarget(ctx, t.id, 'failed', error);
  await setNext(ctx, c);
  if (await threeFailures(ctx, c.id)) await pauseWith(ctx, c.id, 'Ba lần gửi liên tiếp đều lỗi, kiểm tra nick rồi bật lại.');
  return 'failed';
}

export const activeCampaignIds = async (ctx: ServerContext): Promise<number[]> => ((await ctx.db.prepare("SELECT id FROM zalo_campaigns WHERE state='active' ORDER BY id").all()) as { id: number }[]).map((r) => r.id);
