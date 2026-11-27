// Keeps crm_scores in line with the orders, the owner's "dễ phục vụ" ratings, the referrals written in the notes and
// the weights. Recomputed after every order or rating change, after a weights change, and when customer notes change
// (a new `gioi_thieu_boi`). A customer whose rank changed is queued so its note's `hang` follows.
import type Database from 'better-sqlite3';
import type { NotesService } from '../../../src/shared/notes.js';
import type { CrmOrders, Order } from './orders.js';
import { DEFAULT_WEIGHTS, scoreCustomers, weightsProblem, type Rank, type ScoreRow, type Weights } from './score.js';
import { NOTE_DIR } from './note.js';

export interface NoteFacts {
  /** customer id -> how many other customers name it in gioi_thieu_boi */
  referrals: Map<string, number>;
  /** customers whose note has a gioi_thieu_boi that points at a known customer */
  referred: Set<string>;
  /** customer id -> the owner's `nguon` */
  nguon: Map<string, string>;
  /** false when no notes folder is set: referrals are unknown, not zero */
  known: boolean;
}

/** `[[chi-lan]]`, `[[khach-hang/chi-lan|Chị Lan]]`, `[[chi-lan#a]]` -> "chi-lan"; anything else -> null */
export function linkTarget(v: unknown): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  if (typeof s !== 'string') return null;
  const m = /^\s*\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]\s*$/.exec(s);
  if (!m) return null;
  const last = m[1]!.trim().split('/').pop()!.replace(/\.md$/i, '').trim().toLowerCase();
  return last || null;
}

const baseName = (rel: string) => rel.split('/').pop()!.replace(/\.md$/i, '').toLowerCase();

/** Read every customer note of the folder once: referrals (gioi_thieu_boi) and nguon. */
export function readNoteFacts(notes: NotesService, folderId: string | undefined): NoteFacts {
  const facts: NoteFacts = { referrals: new Map(), referred: new Set(), nguon: new Map(), known: !!folderId };
  if (!folderId) return facts;
  let list: Array<{ relPath: string; data: Record<string, unknown> }>;
  try {
    list = notes.list<Record<string, unknown>>(folderId, NOTE_DIR, { loai: 'khach-hang' });
  } catch {
    return { ...facts, known: false };
  }
  const idOf = new Map<string, string>();
  for (const n of list) {
    const id = n.data.id;
    if (typeof id === 'string' || typeof id === 'number') idOf.set(baseName(n.relPath), String(id));
  }
  const referrers = new Map<string, Set<string>>();
  for (const n of list) {
    const self = n.data.id;
    if (typeof self !== 'string' && typeof self !== 'number') continue;
    const me = String(self);
    if (typeof n.data.nguon === 'string' && n.data.nguon.trim()) facts.nguon.set(me, n.data.nguon.trim());
    const target = linkTarget(n.data.gioi_thieu_boi);
    const to = target ? idOf.get(target) : undefined;
    if (!to || to === me) continue;
    facts.referred.add(me);
    referrers.set(to, (referrers.get(to) ?? new Set()).add(me));
  }
  for (const [id, s] of referrers) facts.referrals.set(id, s.size);
  return facts;
}

export interface RankingDeps {
  db: Database.Database;
  orders: CrmOrders;
  notes: NotesService;
  folderId(): string | undefined;
  /** stored weights (crm_weights); invalid or missing -> defaults */
  weights(): unknown;
  /** customer still exists in care (orders of a deleted customer are not ranked); undefined = do not filter */
  exists?(customerId: string): boolean;
  now?: () => number;
}

export function createRanking(deps: RankingDeps) {
  const { db } = deps;
  const now = deps.now ?? Date.now;
  const q = {
    all: db.prepare('SELECT customer_id, ease, rank FROM crm_scores'),
    upsert: db.prepare(
      `INSERT INTO crm_scores (customer_id, ease, revenue, on_time, referral, total, rank, computed_at)
       VALUES (@customer_id, NULL, @revenue, @on_time, @referral, @total, @rank, @at)
       ON CONFLICT(customer_id) DO UPDATE SET revenue = excluded.revenue, on_time = excluded.on_time, referral = excluded.referral,
         total = excluded.total, rank = excluded.rank, computed_at = excluded.computed_at`,
    ),
    clear: db.prepare('UPDATE crm_scores SET revenue = NULL, on_time = NULL, referral = NULL, total = NULL, rank = NULL, computed_at = ? WHERE customer_id = ?'),
    dropEmpty: db.prepare('DELETE FROM crm_scores WHERE ease IS NULL AND total IS NULL AND revenue IS NULL'),
    setEase: db.prepare(
      'INSERT INTO crm_scores (customer_id, ease) VALUES (?, ?) ON CONFLICT(customer_id) DO UPDATE SET ease = excluded.ease',
    ),
    queue: db.prepare('INSERT INTO crm_export_queue (customer_id, queued_at) VALUES (?, ?) ON CONFLICT(customer_id) DO UPDATE SET queued_at = excluded.queued_at'),
  };

  const weights = (): Weights => {
    const w = deps.weights();
    return weightsProblem(w) ? DEFAULT_WEIGHTS : (w as Weights);
  };

  /** Score every customer with orders. Pure read: nothing is written. */
  function compute(facts = readNoteFacts(deps.notes, deps.folderId())): { rows: ScoreRow[]; facts: NoteFacts; weights: Weights } {
    const byCustomer = new Map<string, Order[]>();
    for (const o of deps.orders.all()) {
      if (deps.exists && !deps.exists(o.customerId)) continue;
      byCustomer.set(o.customerId, [...(byCustomer.get(o.customerId) ?? []), o]);
    }
    const ease = new Map((q.all.all() as Array<{ customer_id: string; ease: number | null }>).map((r) => [r.customer_id, r.ease]));
    const w = weights();
    const rows = scoreCustomers(
      [...byCustomer].map(([id, orders]) => ({
        id,
        orders: orders.map((o) => ({ amount: o.amount, dueAtMs: o.dueAtMs, paidAtMs: o.paidAtMs })),
        ease: ease.get(id) ?? null,
        referrals: facts.referrals.get(id) ?? 0,
      })),
      w,
      now(),
    );
    return { rows, facts, weights: w };
  }

  /** Recompute and store; customers whose rank changed are queued for a note rewrite. Returns their ids. */
  function recompute(): string[] {
    const { rows } = compute();
    const at = now();
    const changed: string[] = [];
    db.transaction(() => {
      const before = new Map((q.all.all() as Array<{ customer_id: string; rank: Rank | null }>).map((r) => [r.customer_id, r.rank]));
      const seen = new Set<string>();
      for (const r of rows) {
        seen.add(r.id);
        q.upsert.run({ customer_id: r.id, revenue: r.revenue, on_time: r.onTime, referral: r.referral, total: r.total, rank: r.rank, at });
        if ((before.get(r.id) ?? null) !== r.rank) changed.push(r.id);
      }
      for (const [id, rank] of before) {
        if (seen.has(id)) continue;
        q.clear.run(at, id);
        if (rank !== null) changed.push(id);
      }
      q.dropEmpty.run();
      for (const id of changed) q.queue.run(id, at);
    })();
    return changed;
  }

  return {
    weights,
    compute,
    recompute,
    /** owner's 0..10 rating, null to clear; recompute afterwards */
    setEase(customerId: string, ease: number | null) {
      q.setEase.run(customerId, ease);
    },
    ease(customerId: string): number | null {
      return (db.prepare('SELECT ease FROM crm_scores WHERE customer_id = ?').get(customerId) as { ease: number | null } | undefined)?.ease ?? null;
    },
    rankOf(customerId: string): Rank | null {
      return (db.prepare('SELECT rank FROM crm_scores WHERE customer_id = ?').get(customerId) as { rank: Rank | null } | undefined)?.rank ?? null;
    },
  };
}

export type CrmRanking = ReturnType<typeof createRanking>;
