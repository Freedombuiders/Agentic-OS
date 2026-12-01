// Orders the owner records by hand (crm_orders). The only source of orders in the app: nothing imports them yet,
// and no agent action creates them (the HTTP routes are owner routes, src/api/owner.ts `/api/m/crm/*`).
//
// Every write also queues the customer for a note rewrite (crm_export_queue) in the same transaction, so the note's
// `da_mua` and order block follow even after a crash.
import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import { z } from 'zod';

export interface Order {
  id: string;
  customerId: string;
  amount: number;
  orderedAtMs: number;
  dueAtMs: number | null;
  paidAtMs: number | null;
  note: string | null;
  revision: number;
  createdAtMs: number;
  updatedAtMs: number;
}

interface OrderRow {
  id: string;
  customer_id: string;
  amount: number;
  ordered_at: number;
  due_at: number | null;
  paid_at: number | null;
  note: string | null;
  revision: number;
  created_at: number;
  updated_at: number;
}

const toOrder = (r: OrderRow): Order => ({
  id: r.id,
  customerId: r.customer_id,
  amount: Number(r.amount),
  orderedAtMs: Number(r.ordered_at),
  dueAtMs: r.due_at === null ? null : Number(r.due_at),
  paidAtMs: r.paid_at === null ? null : Number(r.paid_at),
  note: r.note,
  revision: Number(r.revision),
  createdAtMs: Number(r.created_at),
  updatedAtMs: Number(r.updated_at),
});

const ms = z.number().int().min(0).max(8_640_000_000_000);
const fields = {
  amount: z.number().int('Số tiền là số nguyên (đồng).').min(0, 'Số tiền không âm.').max(1_000_000_000_000, 'Số tiền quá lớn.'),
  orderedAtMs: ms,
  dueAtMs: ms.nullable().optional(),
  paidAtMs: ms.nullable().optional(),
  note: z.string().max(500, 'Ghi chú tối đa 500 ký tự.').nullable().optional(),
};
export const OrderInput = z.object({ customerId: z.string().min(1).max(200), ...fields }).strict();
export const OrderPatch = z
  .object({
    expectedRevision: z.number().int().min(1),
    amount: fields.amount.optional(),
    orderedAtMs: ms.optional(),
    dueAtMs: fields.dueAtMs,
    paidAtMs: fields.paidAtMs,
    note: fields.note,
  })
  .strict();

export class OrderError extends Error {
  constructor(
    readonly code: 'not_found' | 'conflict' | 'bad_request',
    message: string,
  ) {
    super(message);
    this.name = 'OrderError';
  }
}

const cleanNote = (s: string | null | undefined) => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim();
  return t || null;
};

export function createOrders(db: Database.Database, now: () => number = Date.now) {
  const q = {
    get: db.prepare('SELECT * FROM crm_orders WHERE id = ?'),
    byCustomer: db.prepare('SELECT * FROM crm_orders WHERE customer_id = ? ORDER BY ordered_at DESC, id DESC'),
    all: db.prepare('SELECT * FROM crm_orders ORDER BY customer_id, ordered_at DESC, id DESC'),
    count: db.prepare('SELECT COUNT(*) AS n FROM crm_orders'),
    insert: db.prepare(
      `INSERT INTO crm_orders (id, customer_id, amount, ordered_at, due_at, paid_at, note, revision, created_at, updated_at)
       VALUES (@id, @customer_id, @amount, @ordered_at, @due_at, @paid_at, @note, 1, @at, @at)`,
    ),
    update: db.prepare(
      `UPDATE crm_orders SET amount = @amount, ordered_at = @ordered_at, due_at = @due_at, paid_at = @paid_at, note = @note,
         revision = revision + 1, updated_at = @at WHERE id = @id AND revision = @revision`,
    ),
    delete: db.prepare('DELETE FROM crm_orders WHERE id = ? AND revision = ?'),
    queue: db.prepare('INSERT INTO crm_export_queue (customer_id, queued_at) VALUES (?, ?) ON CONFLICT(customer_id) DO UPDATE SET queued_at = excluded.queued_at'),
  };

  const mustGet = (id: string): OrderRow => {
    const r = q.get.get(id) as OrderRow | undefined;
    if (!r) throw new OrderError('not_found', 'Không tìm thấy đơn này.');
    return r;
  };
  const checkDates = (o: { orderedAtMs: number; dueAtMs?: number | null; paidAtMs?: number | null }) => {
    if (o.dueAtMs != null && o.dueAtMs < o.orderedAtMs) throw new OrderError('bad_request', 'Hạn trả không được trước ngày đặt.');
    if (o.paidAtMs != null && o.paidAtMs < o.orderedAtMs) throw new OrderError('bad_request', 'Ngày trả không được trước ngày đặt.');
  };

  return {
    get: (id: string): Order | undefined => {
      const r = q.get.get(id) as OrderRow | undefined;
      return r ? toOrder(r) : undefined;
    },
    forCustomer: (customerId: string): Order[] => (q.byCustomer.all(customerId) as OrderRow[]).map(toOrder),
    all: (): Order[] => (q.all.all() as OrderRow[]).map(toOrder),
    count: (): number => (q.count.get() as { n: number }).n,

    /** customerExists is checked by the caller against care (crm does not own customers) */
    add(input: z.infer<typeof OrderInput>): Order {
      checkDates(input);
      const id = crypto.randomUUID();
      const at = now();
      db.transaction(() => {
        q.insert.run({
          id,
          customer_id: input.customerId,
          amount: input.amount,
          ordered_at: input.orderedAtMs,
          due_at: input.dueAtMs ?? null,
          paid_at: input.paidAtMs ?? null,
          note: cleanNote(input.note),
          at,
        });
        q.queue.run(input.customerId, at);
      })();
      return toOrder(mustGet(id));
    },

    update(id: string, patch: z.infer<typeof OrderPatch>): Order {
      return db.transaction(() => {
        const cur = toOrder(mustGet(id));
        if (cur.revision !== patch.expectedRevision) throw new OrderError('conflict', 'Đơn vừa được sửa ở nơi khác. Tải lại rồi sửa tiếp.');
        const next = {
          amount: patch.amount ?? cur.amount,
          orderedAtMs: patch.orderedAtMs ?? cur.orderedAtMs,
          dueAtMs: patch.dueAtMs === undefined ? cur.dueAtMs : patch.dueAtMs,
          paidAtMs: patch.paidAtMs === undefined ? cur.paidAtMs : patch.paidAtMs,
          note: patch.note === undefined ? cur.note : cleanNote(patch.note),
        };
        checkDates(next);
        const at = now();
        q.update.run({ id, amount: next.amount, ordered_at: next.orderedAtMs, due_at: next.dueAtMs, paid_at: next.paidAtMs, note: next.note, at, revision: cur.revision });
        q.queue.run(cur.customerId, at);
        return toOrder(mustGet(id));
      })();
    },

    remove(id: string, expectedRevision: number): Order {
      return db.transaction(() => {
        const cur = toOrder(mustGet(id));
        if (cur.revision !== expectedRevision) throw new OrderError('conflict', 'Đơn vừa được sửa ở nơi khác. Tải lại rồi xoá.');
        q.delete.run(id, expectedRevision);
        q.queue.run(cur.customerId, now());
        return cur;
      })();
    },
  };
}

export type CrmOrders = ReturnType<typeof createOrders>;

/** what the note shows: count and total */
export function orderSummary(orders: Order[]): { count: number; total: number } {
  return { count: orders.length, total: orders.reduce((s, o) => s + o.amount, 0) };
}
