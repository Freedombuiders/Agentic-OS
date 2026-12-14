// Sổ thu chi (kt_transactions) và khoản định kỳ (kt_recurring).
import type { AiosDb } from '../db.js';
import {
  ktRecurringInputSchema, ktTransactionInputSchema, ktTransactionQuerySchema,
  type KtCadence, type KtCategory, type KtRecurring, type KtRecurringInput, type KtTransaction, type KtTransactionInput, type KtTransactionList, type KtTransactionQuery, type KtTxSource,
} from '@aios/shared';
import { KtError } from './util.js';

interface TxRow {
  id: number; date: string; direction: 'thu' | 'chi'; amount_vnd: number; category: string; counterparty: string; description: string; doc_no: string;
  account: string; source: string; import_id: number | null; crm_payment_id: number | null; created_at: string;
}

const toTx = (r: TxRow): KtTransaction => ({
  id: r.id, date: r.date, direction: r.direction, amountVnd: r.amount_vnd, category: r.category as KtCategory, counterparty: r.counterparty,
  description: r.description, docNo: r.doc_no, account: r.account, source: r.source as KtTxSource, importId: r.import_id, crmPaymentId: r.crm_payment_id, createdAt: r.created_at,
});

export async function getTransaction(db: AiosDb, id: number): Promise<KtTransaction> {
  const r = (await db.prepare('SELECT * FROM kt_transactions WHERE id = ? AND deleted_at IS NULL').get(id)) as TxRow | undefined;
  if (!r) throw new KtError('Không thấy khoản thu chi này.', 404);
  return toTx(r);
}

export async function listTransactions(db: AiosDb, raw: Partial<KtTransactionQuery> | Record<string, unknown> = {}): Promise<KtTransactionList> {
  const q = ktTransactionQuerySchema.parse(raw);
  const where: string[] = ['deleted_at IS NULL'];
  const args: unknown[] = [];
  if (q.from) { where.push('date >= ?'); args.push(q.from); }
  if (q.to) { where.push('date <= ?'); args.push(q.to); }
  if (q.direction) { where.push('direction = ?'); args.push(q.direction); }
  if (q.category) { where.push('category = ?'); args.push(q.category); }
  if (q.q?.trim()) {
    const like = `%${q.q.trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push("(description LIKE ? ESCAPE '\\' OR counterparty LIKE ? ESCAPE '\\' OR doc_no LIKE ? ESCAPE '\\')");
    args.push(like, like, like);
  }
  const w = where.join(' AND ');
  const sums = (await db
      .prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN direction='thu' THEN amount_vnd END),0) AS thu, COALESCE(SUM(CASE WHEN direction='chi' THEN amount_vnd END),0) AS chi FROM kt_transactions WHERE ${w}`)
      .get(...args)) as { n: number; thu: number; chi: number };
  const rows = (await db.prepare(`SELECT * FROM kt_transactions WHERE ${w} ORDER BY date DESC, id DESC LIMIT ? OFFSET ?`).all(...args, q.limit, q.offset)) as TxRow[];
  return { items: rows.map(toTx), total: sums.n, sumThuVnd: sums.thu, sumChiVnd: sums.chi };
}

export async function createTransaction(db: AiosDb, raw: unknown): Promise<KtTransaction> {
  const i: KtTransactionInput = ktTransactionInputSchema.parse(raw);
  const id = Number(
    (await db
            .prepare("INSERT INTO kt_transactions (date, direction, amount_vnd, category, counterparty, description, doc_no, account, source) VALUES (?,?,?,?,?,?,?,?, 'tay')")
            .run(i.date, i.direction, i.amountVnd, i.category, i.counterparty, i.description, i.docNo, i.account)).lastInsertRowid,
  );
  return await getTransaction(db, id);
}

const PATCH_SCHEMA = ktTransactionInputSchema.pick({ category: true, counterparty: true, description: true, account: true });

/** Chỉ sửa nhóm, đối tác, diễn giải, tài khoản đối ứng. Trường không gửi thì giữ nguyên. */
export async function patchTransaction(db: AiosDb, id: number, raw: Record<string, unknown>): Promise<KtTransaction> {
  const cur = await getTransaction(db, id);
  const merged = { category: cur.category, counterparty: cur.counterparty, description: cur.description, account: cur.account };
  for (const k of ['category', 'counterparty', 'description', 'account'] as const) if (raw[k] !== undefined) (merged as Record<string, unknown>)[k] = raw[k];
  const p = PATCH_SCHEMA.parse(merged);
  await db.prepare('UPDATE kt_transactions SET category = ?, counterparty = ?, description = ?, account = ? WHERE id = ?').run(p.category, p.counterparty, p.description, p.account, id);
  return await getTransaction(db, id);
}

export async function deleteTransaction(db: AiosDb, id: number): Promise<void> {
  await getTransaction(db, id);
  await db.prepare("UPDATE kt_transactions SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(id);
}

// ---------- định kỳ ----------

interface RecRow {
  id: number; label: string; direction: 'thu' | 'chi'; category: string; amount_vnd: number; cadence: string; day: number; start_date: string; end_date: string; active: number; created_at: string;
}
const toRec = (r: RecRow): KtRecurring => ({
  id: r.id, label: r.label, direction: r.direction, category: r.category as KtCategory, amountVnd: r.amount_vnd, cadence: r.cadence as KtCadence, day: r.day,
  startDate: r.start_date, endDate: r.end_date, active: !!r.active, createdAt: r.created_at,
});

export async function listRecurring(db: AiosDb, onlyActive = false): Promise<KtRecurring[]> {
  const rows = (await db.prepare(`SELECT * FROM kt_recurring WHERE deleted_at IS NULL ${onlyActive ? 'AND active = 1' : ''} ORDER BY direction DESC, id`).all()) as RecRow[];
  return rows.map(toRec);
}

export async function getRecurring(db: AiosDb, id: number): Promise<KtRecurring> {
  const r = (await db.prepare('SELECT * FROM kt_recurring WHERE id = ? AND deleted_at IS NULL').get(id)) as RecRow | undefined;
  if (!r) throw new KtError('Không thấy khoản định kỳ này.', 404);
  return toRec(r);
}

export async function createRecurring(db: AiosDb, raw: unknown): Promise<KtRecurring> {
  const i = ktRecurringInputSchema.parse(raw);
  const id = Number(
    (await db
            .prepare('INSERT INTO kt_recurring (label, direction, category, amount_vnd, cadence, day, start_date, end_date, active) VALUES (?,?,?,?,?,?,?,?,?)')
            .run(i.label, i.direction, i.category, i.amountVnd, i.cadence, i.day, i.startDate, i.endDate, i.active ? 1 : 0)).lastInsertRowid,
  );
  return await getRecurring(db, id);
}

export async function patchRecurring(db: AiosDb, id: number, raw: Record<string, unknown>): Promise<KtRecurring> {
  const cur = await getRecurring(db, id);
  const { id: _id, createdAt: _c, ...input } = cur;
  const i: KtRecurringInput = ktRecurringInputSchema.parse({ ...input, ...raw });
  await db.prepare('UPDATE kt_recurring SET label=?, direction=?, category=?, amount_vnd=?, cadence=?, day=?, start_date=?, end_date=?, active=? WHERE id=?').run(
        i.label, i.direction, i.category, i.amountVnd, i.cadence, i.day, i.startDate, i.endDate, i.active ? 1 : 0, id,
      );
  return await getRecurring(db, id);
}

export async function deleteRecurring(db: AiosDb, id: number): Promise<void> {
  await getRecurring(db, id);
  await db.prepare("UPDATE kt_recurring SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(id);
}
