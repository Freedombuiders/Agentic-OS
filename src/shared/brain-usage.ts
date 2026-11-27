// Counters of brain use per note, agent and local day (table brain_usage, migration 006), for the graph's
// "AI dùng hôm nay" / "Còn thiếu" modes and the Files screen.
//
// - hits: the context builder reports the notes it put into a run's prompt. Queued in memory and written as one
//   transaction on the next tick, so a run never waits on these writes and a failed write never fails a run.
// - misses: a module that saw the bot lack knowledge calls brain.reportMiss(folderId, path | null, agentId, question).
//   Rare, so written at once; the question is kept (clipped) in brain_misses for the Files screen.
import type { DB } from '../core/db.js';
import type { Logger } from '../core/log.js';
import { normalizeRel } from './glob.js';

export interface BrainUse {
  folderId: string;
  path: string;
}

export interface BrainUsageAgent {
  agentId: string;
  hits: number;
  misses: number;
}

export interface BrainUsageRow {
  folderId: string;
  /** '' = misses that found no note at all */
  path: string;
  hits: number;
  misses: number;
  agents: BrainUsageAgent[];
}

export interface BrainMissQuestion {
  question: string;
  count: number;
  lastAt: string;
}

export interface BrainUsage {
  /** Count one hit per distinct note for this agent today. Non-blocking: written on the next tick. */
  recordHits(agentId: string, hits: BrainUse[]): void;
  /** A bot lacked knowledge: on a note (`path`) or nowhere in the brain (`null`). */
  reportMiss(folderId: string, path: string | null, agentId: string, question: string): void;
  /** Totals per note for one local day (YYYY-MM-DD), most used first. */
  byNote(opts: { day: string; folderId?: string; path?: string }): BrainUsageRow[];
  /** The questions behind a note's misses since `sinceDay` (inclusive), most frequent first. */
  questions(folderId: string, path: string | null, opts?: { sinceDay?: string; limit?: number }): BrainMissQuestion[];
  /** write queued hits now (tests, shutdown) */
  flush(): void;
}

const MAX_QUESTION = 500;
/** counters and questions older than this are dropped (checked once per day) */
const KEEP_DAYS = 180;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day of the machine, YYYY-MM-DD: "hôm nay" for the owner is their own day, not UTC's. */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function createBrainUsage(opts: { db: DB; log: Logger; now?: () => Date }): BrainUsage {
  const { db, log } = opts;
  const now = opts.now ?? (() => new Date());
  let pending: { agentId: string; hit: BrainUse; day: string }[] = [];
  let scheduled = false;
  let prunedDay = '';

  const upsertHit = db.prepare(`INSERT INTO brain_usage (folder_id, path, agent_id, day, hits, misses) VALUES (?, ?, ?, ?, ?, 0)
    ON CONFLICT(folder_id, path, agent_id, day) DO UPDATE SET hits = hits + excluded.hits`);
  const upsertMiss = db.prepare(`INSERT INTO brain_usage (folder_id, path, agent_id, day, hits, misses) VALUES (?, ?, ?, ?, 0, 1)
    ON CONFLICT(folder_id, path, agent_id, day) DO UPDATE SET misses = misses + 1`);
  const addQuestion = db.prepare('INSERT INTO brain_misses (folder_id, path, agent_id, question, day, at) VALUES (?, ?, ?, ?, ?, ?)');

  function prune(today: string): void {
    if (prunedDay === today) return;
    prunedDay = today;
    const d = now();
    d.setDate(d.getDate() - KEEP_DAYS);
    const cutoff = localDay(d);
    db.prepare('DELETE FROM brain_usage WHERE day < ?').run(cutoff);
    db.prepare('DELETE FROM brain_misses WHERE day < ?').run(cutoff);
  }

  function flush(): void {
    scheduled = false;
    if (!pending.length) return;
    const batch = pending;
    pending = [];
    const sums = new Map<string, { row: [string, string, string, string]; n: number }>();
    for (const { agentId, hit, day } of batch) {
      const key = JSON.stringify([hit.folderId, hit.path, agentId, day]);
      const cur = sums.get(key);
      if (cur) cur.n++;
      else sums.set(key, { row: [hit.folderId, hit.path, agentId, day], n: 1 });
    }
    try {
      db.transaction(() => {
        for (const { row, n } of sums.values()) upsertHit.run(...row, n);
        prune(localDay(now()));
      })();
    } catch (e) {
      log.warn({ err: (e as Error).message }, 'không ghi được số lần dùng ghi chú');
    }
  }

  return {
    recordHits(agentId, hits) {
      if (!agentId || !hits.length) return;
      const day = localDay(now());
      // one hit per note per run, whatever the builder passed
      const seen = new Set<string>();
      for (const h of hits) {
        const rel = normalizeRel(h.path);
        if (!h.folderId || !rel) continue;
        const k = `${h.folderId}\0${rel}`;
        if (seen.has(k)) continue;
        seen.add(k);
        pending.push({ agentId, hit: { folderId: h.folderId, path: rel }, day });
      }
      if (pending.length && !scheduled) {
        scheduled = true;
        setImmediate(flush);
      }
    },

    reportMiss(folderId, path, agentId, question) {
      if (!folderId || !agentId) throw new Error('reportMiss cần folderId và agentId.');
      const rel = path === null ? '' : normalizeRel(path);
      if (rel === null) throw new Error('Đường dẫn ghi chú không hợp lệ.');
      const at = now();
      const day = localDay(at);
      const text = question.replace(/\s+/g, ' ').trim().slice(0, MAX_QUESTION);
      db.transaction(() => {
        upsertMiss.run(folderId, rel, agentId, day);
        if (text) addQuestion.run(folderId, rel, agentId, text, day, at.toISOString());
        prune(day);
      })();
    },

    byNote({ day, folderId, path }) {
      const where = ['day = ?'];
      const params: unknown[] = [day];
      if (folderId) {
        where.push('folder_id = ?');
        params.push(folderId);
      }
      if (path !== undefined) {
        where.push('path = ?');
        params.push(path);
      }
      const rows = db
        .prepare(`SELECT folder_id, path, agent_id, hits, misses FROM brain_usage WHERE ${where.join(' AND ')}`)
        .all(...params) as { folder_id: string; path: string; agent_id: string; hits: number; misses: number }[];
      const byNote = new Map<string, BrainUsageRow>();
      for (const r of rows) {
        const key = `${r.folder_id}\0${r.path}`;
        let row = byNote.get(key);
        if (!row) byNote.set(key, (row = { folderId: r.folder_id, path: r.path, hits: 0, misses: 0, agents: [] }));
        row.hits += r.hits;
        row.misses += r.misses;
        row.agents.push({ agentId: r.agent_id, hits: r.hits, misses: r.misses });
      }
      const out = [...byNote.values()];
      for (const r of out) r.agents.sort((a, b) => b.hits + b.misses - (a.hits + a.misses) || a.agentId.localeCompare(b.agentId));
      return out.sort((a, b) => b.hits - a.hits || b.misses - a.misses || a.path.localeCompare(b.path));
    },

    questions(folderId, path, o = {}) {
      const rel = path === null ? '' : (normalizeRel(path) ?? '');
      const params: unknown[] = [folderId, rel];
      let where = 'folder_id = ? AND path = ?';
      if (o.sinceDay) {
        where += ' AND day >= ?';
        params.push(o.sinceDay);
      }
      params.push(Math.max(1, Math.min(50, o.limit ?? 5)));
      return (
        db
          .prepare(`SELECT question, COUNT(*) AS n, MAX(at) AS last_at FROM brain_misses WHERE ${where} GROUP BY question ORDER BY n DESC, last_at DESC LIMIT ?`)
          .all(...params) as { question: string; n: number; last_at: string }[]
      ).map((r) => ({ question: r.question, count: r.n, lastAt: r.last_at }));
    },

    flush,
  };
}
