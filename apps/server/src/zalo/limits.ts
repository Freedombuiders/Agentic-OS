// Bộ chống khoá nick. Con số lấy từ bản cũ (old/modules/zalo/README.md): 1000 tin/ngày, 20 tin/30 giây,
// giờ nghỉ 22:00-07:00 (chỉ chặn gửi tự động), nuôi nick tuần 1/2/3 = 30/80/150, khoá khi Zalo từ chối 3 lần liên tiếp trên >=2 hội thoại.
import type { AiosDb } from '../db.js';
import type { ZaloSendCode } from '@aios/shared';

export const LIMITS = {
  dailyMessages: 1000,
  burstMax: 20,
  burstWindowMs: 30_000,
  quietStartHour: 22,
  quietEndHour: 7,
  warmupSchedule: [30, 80, 150],
  rejectStreak: 3,
  rejectThreads: 2,
} as const;

export type SendActor = 'manual' | 'approved' | 'auto';

export interface AccountLimitRow {
  id: string;
  send_enabled: number;
  locked_reason: string | null;
  warmup_enabled: number;
  warmup_started_at: string;
}

export function dayKey(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function isQuietHour(now: Date): boolean {
  const h = now.getHours();
  return h >= LIMITS.quietStartHour || h < LIMITS.quietEndHour;
}

/** Tuần nuôi nick (1-based), 0 nếu đã hết hoặc tắt nuôi nick. */
export function warmupWeek(a: Pick<AccountLimitRow, 'warmup_enabled' | 'warmup_started_at'>, now: Date): number {
  if (!a.warmup_enabled) return 0;
  const started = Date.parse(a.warmup_started_at.replace(' ', 'T') + 'Z');
  if (Number.isNaN(started)) return 0;
  const days = Math.max(0, Math.floor((now.getTime() - started) / 86_400_000));
  const week = Math.floor(days / 7) + 1;
  return week <= LIMITS.warmupSchedule.length ? week : 0;
}

export function dailyCap(a: AccountLimitRow, now: Date): number {
  const w = warmupWeek(a, now);
  return w > 0 ? Math.min(LIMITS.dailyMessages, LIMITS.warmupSchedule[w - 1]!) : LIMITS.dailyMessages;
}

export async function sentToday(db: AiosDb, accountId: string, now: Date): Promise<number> {
  const r = (await db.prepare("SELECT count FROM zalo_usage WHERE account_id=? AND day=? AND op='message'").get(accountId, dayKey(now))) as { count: number } | undefined;
  return r?.count ?? 0;
}

export type SendCheck = { ok: true } | { ok: false; code: ZaloSendCode; message: string };

export async function checkSend(
  db: AiosDb,
  a: AccountLimitRow,
  threadId: number,
  actor: SendActor,
  now: Date = new Date(),
): Promise<SendCheck> {
  if (a.locked_reason) return { ok: false, code: 'LOCKED', message: `Nick đang bị khoá gửi: ${a.locked_reason}` };
  if (!a.send_enabled) return { ok: false, code: 'SEND_OFF', message: 'Nick đang tắt "Cho phép gửi tin". Bật lại ở phần nick Zalo.' };
  if (await db.prepare('SELECT 1 FROM zalo_optouts WHERE account_id=? AND thread_id=?').get(a.id, threadId)) {
    return { ok: false, code: 'OPTOUT', message: 'Khách đã nhờ không nhắn nữa. Bỏ dấu từ chối nếu chắc chắn muốn nhắn.' };
  }
  // Không chặn gửi tự động theo giờ: giờ nghỉ của bot chỉnh ở Quy tắc chăm sóc (mặc định tắt).
  const cap = dailyCap(a, now);
  if (await sentToday(db, a.id, now) >= cap) {
    const w = warmupWeek(a, now);
    return { ok: false, code: 'LIMIT', message: w > 0 ? `Đã đủ ${cap} tin hôm nay (nick đang nuôi, tuần ${w}).` : `Đã đủ ${cap} tin hôm nay.` };
  }
  const recent = (await db
      .prepare('SELECT COUNT(*) AS n FROM zalo_send_log WHERE account_id=? AND at_ms > ?')
      .get(a.id, now.getTime() - LIMITS.burstWindowMs)) as { n: number };
  if (recent.n >= LIMITS.burstMax) return { ok: false, code: 'RATE', message: 'Gửi quá nhanh (tối đa 20 tin trong 30 giây). Chờ một chút.' };
  return { ok: true };
}

export async function recordSent(db: AiosDb, accountId: string, threadId: number, now: Date = new Date()): Promise<void> {
  await db.transaction(async () => {
        await db.prepare(
                "INSERT INTO zalo_usage (account_id, day, op, count) VALUES (?, ?, 'message', 1) ON CONFLICT(account_id, day, op) DO UPDATE SET count = count + 1",
              ).run(accountId, dayKey(now));
        await db.prepare('INSERT INTO zalo_send_log (account_id, at_ms) VALUES (?, ?)').run(accountId, now.getTime());
        await db.prepare('DELETE FROM zalo_send_log WHERE at_ms < ?').run(now.getTime() - 10 * LIMITS.burstWindowMs);
        await db.prepare('DELETE FROM zalo_rejects WHERE account_id=? AND thread_id=?').run(accountId, threadId);
      })();
}

/** Ghi một lần Zalo từ chối. Trả lý do khoá nếu vừa tự khoá nick. */
export async function recordReject(db: AiosDb, accountId: string, threadId: number): Promise<string | null> {
  await db.prepare(
        'INSERT INTO zalo_rejects (account_id, thread_id, consecutive) VALUES (?, ?, 1) ON CONFLICT(account_id, thread_id) DO UPDATE SET consecutive = consecutive + 1',
      ).run(accountId, threadId);
  const n = ((await db
      .prepare('SELECT COUNT(*) AS n FROM zalo_rejects WHERE account_id=? AND consecutive >= ?')
      .get(accountId, LIMITS.rejectStreak)) as { n: number }).n;
  if (n >= LIMITS.rejectThreads) {
    const reason = `Zalo từ chối liên tiếp ${LIMITS.rejectStreak} lần trên ${n} hội thoại`;
    await db.prepare('UPDATE zalo_accounts SET locked_reason=?, send_enabled=0 WHERE id=?').run(reason, accountId);
    return reason;
  }
  return null;
}

/** Kiểm cho thao tác không phải tin (cảm xúc, thu hồi): không tính vào hạn mức ngày, chỉ chặn khi nick khoá/tắt gửi/khách từ chối và gửi dồn quá nhanh. */
export async function checkAction(db: AiosDb, a: AccountLimitRow, threadId: number, now: Date = new Date()): Promise<SendCheck> {
  if (a.locked_reason) return { ok: false, code: 'LOCKED', message: `Nick đang bị khoá gửi: ${a.locked_reason}` };
  if (!a.send_enabled) return { ok: false, code: 'SEND_OFF', message: 'Nick đang tắt "Cho phép gửi tin". Bật lại ở phần nick Zalo.' };
  if (await db.prepare('SELECT 1 FROM zalo_optouts WHERE account_id=? AND thread_id=?').get(a.id, threadId)) {
    return { ok: false, code: 'OPTOUT', message: 'Khách đã nhờ không nhắn nữa. Bỏ dấu từ chối nếu chắc chắn muốn thao tác.' };
  }
  const recent = (await db.prepare('SELECT COUNT(*) AS n FROM zalo_send_log WHERE account_id=? AND at_ms > ?').get(a.id, now.getTime() - LIMITS.burstWindowMs)) as { n: number };
  if (recent.n >= LIMITS.burstMax) return { ok: false, code: 'RATE', message: 'Thao tác quá nhanh (tối đa 20 lần trong 30 giây). Chờ một chút.' };
  return { ok: true };
}

/** Ghi một thao tác vào bộ đếm gửi dồn (không tính vào số tin trong ngày). */
export async function recordAction(db: AiosDb, accountId: string, now: Date = new Date()): Promise<void> {
  await db.prepare('INSERT INTO zalo_send_log (account_id, at_ms) VALUES (?, ?)').run(accountId, now.getTime());
}
