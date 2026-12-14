// Công nợ phải thu (đợt thanh toán CRM), phải trả (khoản định kỳ sắp đến hạn) và nháp tin nhắc nợ.
import type { AiosDb } from '../db.js';
import {
  KT_AGING_BUCKETS, KT_AGING_LABEL,
  type KtAgingBucket, type KtCategory, type KtPayable, type KtReceivableItem, type KtReceivables, type KtReminder, type KtReminderInput, type KtReminderStatus,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { logActivity } from '../care/settings.js';
import { listRecurring } from './ledger.js';
import { occurrences } from './schedule.js';
import { KtError, addDays, diffDays, todayStr } from './util.js';

export const bucketOf = (daysOverdue: number): KtAgingBucket =>
  daysOverdue <= 0 ? 'trong-han' : daysOverdue <= 30 ? '1-30' : daysOverdue <= 60 ? '31-60' : daysOverdue <= 90 ? '61-90' : 'tren-90';

interface RemRow { id: number; payment_id: number; contact_id: number | null; level: number; text: string; status: string; care_draft_id: number | null; created_by: string; created_at: string }
const toReminder = (r: RemRow): KtReminder => ({
  id: r.id, paymentId: r.payment_id, contactId: r.contact_id, level: r.level as 1 | 2 | 3, text: r.text, status: r.status as KtReminderStatus,
  careDraftId: r.care_draft_id, createdBy: r.created_by, createdAt: r.created_at,
});

export async function receivables(db: AiosDb, today: string = todayStr()): Promise<KtReceivables> {
  const rows = (await db
      .prepare(
        `SELECT p.id AS pid, p.contract_id, p.label, p.due_date, p.amount_vnd, p.paid_at, p.paid_vnd,
              c.code, c.title, c.contact_id AS contract_contact, c.company_id AS contract_company,
              k.id AS contact_id, k.name AS contact_name, k.company_id AS contact_company,
              COALESCE(cc.name, kc.name, '') AS company_name,
              EXISTS (SELECT 1 FROM crm_contact_links l
                        JOIN zalo_threads t ON t.peer_id = l.peer_id AND (l.account_id = '' OR l.account_id = t.account_id)
                        JOIN care_conversations cv ON cv.thread_id = t.id
                      WHERE l.contact_id = k.id AND l.channel = 'zalo') AS has_zalo
       FROM crm_payments p
       JOIN crm_contracts c ON c.id = p.contract_id
       LEFT JOIN crm_contacts k ON k.id = c.contact_id
       LEFT JOIN crm_companies cc ON cc.id = c.company_id
       LEFT JOIN crm_companies kc ON kc.id = k.company_id
       WHERE c.deleted_at IS NULL AND c.status IN ('da-ky','dang-thuc-hien','hoan-thanh')`,
      )
      .all()) as {
    pid: number; contract_id: number; label: string; due_date: string; amount_vnd: number; paid_at: string | null; paid_vnd: number | null; code: string; title: string;
    contact_id: number | null; contact_name: string | null; company_name: string; has_zalo: number;
  }[];
  const rems = new Map<number, KtReminder>();
  for (const r of (await db.prepare('SELECT * FROM kt_reminders ORDER BY id').all()) as RemRow[]) rems.set(r.payment_id, toReminder(r));
  const items: KtReceivableItem[] = [];
  for (const r of rows) {
    const paid = r.paid_vnd ?? (r.paid_at ? r.amount_vnd : 0);
    const remaining = r.amount_vnd - paid;
    if (remaining <= 0) continue;
    const hasDue = /^\d{4}-\d{2}-\d{2}$/.test(r.due_date);
    const daysOverdue = hasDue ? diffDays(today, r.due_date) : 0;
    items.push({
      paymentId: r.pid, contractId: r.contract_id, contractCode: r.code, contractTitle: r.title, contactId: r.contact_id, contactName: r.contact_name ?? '',
      companyName: r.company_name, label: r.label, dueDate: hasDue ? r.due_date : '', amountVnd: r.amount_vnd, paidVnd: paid, remainingVnd: remaining,
      daysOverdue, bucket: hasDue ? bucketOf(daysOverdue) : 'trong-han', hasZalo: !!r.has_zalo, reminder: rems.get(r.pid) ?? null,
    });
  }
  items.sort((a, b) => b.daysOverdue - a.daysOverdue || b.remainingVnd - a.remainingVnd);
  const buckets = KT_AGING_BUCKETS.map((id) => {
    const xs = items.filter((i) => i.bucket === id);
    return { id, label: KT_AGING_LABEL[id], amountVnd: xs.reduce((s, i) => s + i.remainingVnd, 0), count: xs.length };
  });
  return {
    totalVnd: items.reduce((s, i) => s + i.remainingVnd, 0),
    overdueVnd: items.filter((i) => i.daysOverdue > 0).reduce((s, i) => s + i.remainingVnd, 0),
    buckets,
    items,
  };
}

export async function payables(db: AiosDb, days = 30, today: string = todayStr()): Promise<KtPayable[]> {
  const to = addDays(today, Math.max(1, Math.min(365, Math.round(days))));
  const out: KtPayable[] = [];
  for (const r of await listRecurring(db, true)) {
    if (r.direction !== 'chi') continue;
    for (const d of occurrences(r, today, to)) out.push({ recurringId: r.id, label: r.label, category: r.category as KtCategory, amountVnd: r.amountVnd, dueDate: d });
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.amountVnd - a.amountVnd);
}

// ---------- nháp nhắc nợ ----------

export async function listReminders(db: AiosDb, status?: string): Promise<KtReminder[]> {
  const rows = (status
    ? await db.prepare('SELECT * FROM kt_reminders WHERE status = ? ORDER BY id DESC').all(status)
    : await db.prepare('SELECT * FROM kt_reminders ORDER BY id DESC').all()) as RemRow[];
  return rows.map(toReminder);
}

export async function getReminder(db: AiosDb, id: number): Promise<KtReminder> {
  const r = (await db.prepare('SELECT * FROM kt_reminders WHERE id = ?').get(id)) as RemRow | undefined;
  if (!r) throw new KtError('Không thấy nháp nhắc nợ này.', 404);
  return toReminder(r);
}

export async function createReminder(db: AiosDb, input: KtReminderInput, createdBy = 'chu'): Promise<KtReminder> {
  const p = (await db
      .prepare('SELECT p.id, c.contact_id FROM crm_payments p JOIN crm_contracts c ON c.id = p.contract_id WHERE p.id = ? AND c.deleted_at IS NULL')
      .get(input.paymentId)) as { id: number; contact_id: number | null } | undefined;
  if (!p) throw new KtError('Không thấy đợt thanh toán này trong CRM.', 404);
  const id = Number(
    (await db.prepare('INSERT INTO kt_reminders (payment_id, contact_id, level, text, created_by) VALUES (?,?,?,?,?)').run(p.id, p.contact_id, input.level, input.text, createdBy)).lastInsertRowid,
  );
  return await getReminder(db, id);
}

export async function discardReminder(db: AiosDb, id: number): Promise<KtReminder> {
  const r = await getReminder(db, id);
  if (r.status !== 'nhap') throw new KtError('Nháp này đã được xử lý.', 409);
  await db.prepare("UPDATE kt_reminders SET status = 'bo-qua' WHERE id = ?").run(id);
  return await getReminder(db, id);
}

/** Hội thoại Chăm sóc nối với khách của đợt thanh toán (qua crm_contact_links kênh zalo). */
export async function careConversationFor(db: AiosDb, contactId: number | null): Promise<number | null> {
  if (!contactId) return null;
  const r = (await db
      .prepare(
        `SELECT cv.id FROM crm_contact_links l
         JOIN zalo_threads t ON t.peer_id = l.peer_id AND (l.account_id = '' OR l.account_id = t.account_id)
         JOIN care_conversations cv ON cv.thread_id = t.id
       WHERE l.contact_id = ? AND l.channel = 'zalo'
       ORDER BY t.last_message_at DESC, cv.id DESC LIMIT 1`,
      )
      .get(contactId)) as { id: number } | undefined;
  return r?.id ?? null;
}

export const NO_CONVERSATION = 'Khách chưa nối hội thoại Zalo ở Chăm sóc. Nối khách trong CRM hoặc sao chép tin nhắn để gửi tay.';

/** Chuyển nháp nhắc nợ thành nháp trả lời ở Chăm sóc Zalo (chủ duyệt và gửi ở đó). Không gửi gì ra ngoài. */
export async function sendReminderToCare(ctx: ServerContext, id: number): Promise<KtReminder> {
  const db = ctx.db;
  const rem = await getReminder(db, id);
  if (rem.status !== 'nhap') throw new KtError('Nháp này đã được xử lý.', 409);
  const contactId = rem.contactId ?? ((await db.prepare('SELECT c.contact_id FROM crm_payments p JOIN crm_contracts c ON c.id = p.contract_id WHERE p.id = ?').get(rem.paymentId)) as { contact_id: number | null } | undefined)?.contact_id ?? null;
  const convId = await careConversationFor(db, contactId);
  if (!convId) throw new KtError(NO_CONVERSATION, 409);
  await db.transaction(async () => {
        // Giống Chăm sóc: nháp đang mở cũ bị thay bằng nháp mới.
        await db.prepare("UPDATE care_drafts SET status = 'superseded' WHERE conversation_id = ? AND status = 'open'").run(convId);
        const draftId = Number((await db.prepare("INSERT INTO care_drafts (conversation_id, text, source) VALUES (?, ?, 'ke-toan')").run(convId, rem.text)).lastInsertRowid);
        await logActivity(ctx, convId, 'reply-draft', 'Kế toán: nháp nhắc nợ');
        await db.prepare("UPDATE kt_reminders SET status = 'da-chuyen', care_draft_id = ? WHERE id = ?").run(draftId, id);
      })();
  return await getReminder(db, id);
}
