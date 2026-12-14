// Đếm lượt dùng Kho kiến thức theo ghi chú, bot và ngày địa phương (bảng brain_usage), cho chế độ đồ thị
// "AI dùng hôm nay" / "Còn thiếu" và cột thông tin ghi chú.
//
// - hits: khối ngữ cảnh báo những ghi chú đã đưa vào prompt. Xếp hàng trong bộ nhớ, ghi một transaction ở lượt kế,
//   nên lượt chạy bot không bao giờ chờ và ghi lỗi không bao giờ làm hỏng lượt chạy.
// - misses: nơi thấy bot thiếu kiến thức gọi reportMiss(folderId, path | null, botId, question). Hiếm nên ghi ngay.
import type { ServerContext } from '../context.js';
import { normalizeRel } from './text.js';

export interface BrainUse {
  folderId: string;
  path: string;
}
export interface BrainUsageBot {
  botId: string;
  hits: number;
  misses: number;
}
export interface BrainUsageNote {
  folderId: string;
  path: string;
  hits: number;
  misses: number;
  bots: BrainUsageBot[];
}
export interface BrainMissQuestion {
  question: string;
  count: number;
  lastAt: string;
}

export interface BrainUsage {
  recordHits(botId: string, hits: BrainUse[]): void;
  reportMiss(folderId: string, path: string | null, botId: string, question: string): Promise<void>;
  byNote(opts: { day: string; folderId?: string; path?: string }): Promise<BrainUsageNote[]>;
  questions(folderId: string, path: string | null, opts?: { sinceDay?: string; limit?: number }): Promise<BrainMissQuestion[]>;
  /** ghi các hit đang chờ ngay (test, tắt máy) */
  flush(): void;
}

const MAX_QUESTION = 500;
/** số đếm và câu hỏi cũ hơn thế này bị xoá (kiểm một lần mỗi ngày) */
const KEEP_DAYS = 180;
const pad = (n: number) => String(n).padStart(2, '0');

/** Ngày lịch địa phương của máy, YYYY-MM-DD: "hôm nay" của chủ là ngày của chủ, không phải UTC. */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function createBrainUsage(ctx: Pick<ServerContext, 'db' | 'log'>, now: () => Date = () => new Date()): BrainUsage {
  const { db } = ctx;
  let pending: { botId: string; hit: BrainUse; day: string }[] = [];
  let scheduled = false;
  let prunedDay = '';

  const upsertHit = db.prepare(`INSERT INTO brain_usage (folder_id, path, bot_id, day, hits, misses) VALUES (?, ?, ?, ?, ?, 0)
    ON CONFLICT(folder_id, path, bot_id, day) DO UPDATE SET hits = hits + excluded.hits`);
  const upsertMiss = db.prepare(`INSERT INTO brain_usage (folder_id, path, bot_id, day, hits, misses) VALUES (?, ?, ?, ?, 0, 1)
    ON CONFLICT(folder_id, path, bot_id, day) DO UPDATE SET misses = misses + 1`);
  const addQuestion = db.prepare('INSERT INTO brain_misses (folder_id, path, bot_id, question, day, at) VALUES (?, ?, ?, ?, ?, ?)');

  async function prune(today: string): Promise<void> {
    if (prunedDay === today) return;
    prunedDay = today;
    const d = now();
    d.setDate(d.getDate() - KEEP_DAYS);
    const cutoff = localDay(d);
    await db.prepare('DELETE FROM brain_usage WHERE day < ?').run(cutoff);
    await db.prepare('DELETE FROM brain_misses WHERE day < ?').run(cutoff);
  }

  async function flush(): Promise<void> {
    scheduled = false;
    if (!pending.length) return;
    const batch = pending;
    pending = [];
    const sums = new Map<string, { row: [string, string, string, string]; n: number }>();
    for (const { botId, hit, day } of batch) {
      const key = JSON.stringify([hit.folderId, hit.path, botId, day]);
      const cur = sums.get(key);
      if (cur) cur.n++;
      else sums.set(key, { row: [hit.folderId, hit.path, botId, day], n: 1 });
    }
    try {
      await db.transaction(async () => {
                for (const { row, n } of sums.values()) await upsertHit.run(...row, n);
                await prune(localDay(now()));
              })();
    } catch (e) {
      ctx.log(`brain: không ghi được số lần dùng ghi chú (${e instanceof Error ? e.message : e})`);
    }
  }

  return {
    recordHits(botId, hits) {
      if (!botId || !hits.length) return;
      const day = localDay(now());
      const seen = new Set<string>(); // mỗi lượt chạy chỉ đếm một hit cho mỗi ghi chú
      for (const h of hits) {
        const rel = normalizeRel(h.path);
        if (!h.folderId || !rel) continue;
        const k = `${h.folderId}\0${rel}`;
        if (seen.has(k)) continue;
        seen.add(k);
        pending.push({ botId, hit: { folderId: h.folderId, path: rel }, day });
      }
      if (pending.length && !scheduled) {
        scheduled = true;
        setImmediate(flush);
      }
    },

    async reportMiss(folderId, path, botId, question) {
      if (!folderId || !botId) throw new Error('reportMiss cần folderId và botId.');
      const rel = path === null ? '' : normalizeRel(path);
      if (rel === null) throw new Error('Đường dẫn ghi chú không hợp lệ.');
      const at = now();
      const day = localDay(at);
      const text = question.replace(/\s+/g, ' ').trim().slice(0, MAX_QUESTION);
      await db.transaction(async () => {
                await upsertMiss.run(folderId, rel, botId, day);
                if (text) await addQuestion.run(folderId, rel, botId, text, day, at.toISOString());
                await prune(day);
              })();
    },

    async byNote({ day, folderId, path }) {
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
      const rows = (await db
              .prepare(`SELECT folder_id, path, bot_id, hits, misses FROM brain_usage WHERE ${where.join(' AND ')}`)
              .all(...params)) as { folder_id: string; path: string; bot_id: string; hits: number; misses: number }[];
      const byNote = new Map<string, BrainUsageNote>();
      for (const r of rows) {
        const key = `${r.folder_id}\0${r.path}`;
        let row = byNote.get(key);
        if (!row) byNote.set(key, (row = { folderId: r.folder_id, path: r.path, hits: 0, misses: 0, bots: [] }));
        row.hits += r.hits;
        row.misses += r.misses;
        row.bots.push({ botId: r.bot_id, hits: r.hits, misses: r.misses });
      }
      const out = [...byNote.values()];
      for (const r of out) r.bots.sort((a, b) => b.hits + b.misses - (a.hits + a.misses) || a.botId.localeCompare(b.botId));
      return out.sort((a, b) => b.hits - a.hits || b.misses - a.misses || a.path.localeCompare(b.path));
    },

    async questions(folderId, path, o = {}) {
      const rel = path === null ? '' : (normalizeRel(path) ?? '');
      const params: unknown[] = [folderId, rel];
      let where = 'folder_id = ? AND path = ?';
      if (o.sinceDay) {
        where += ' AND day >= ?';
        params.push(o.sinceDay);
      }
      params.push(Math.max(1, Math.min(50, o.limit ?? 5)));
      return (
        (await db
                    .prepare(`SELECT question, COUNT(*) AS n, MAX(at) AS last_at FROM brain_misses WHERE ${where} GROUP BY question ORDER BY n DESC, last_at DESC LIMIT ?`)
                    .all(...params)) as { question: string; n: number; last_at: string }[]
      ).map((r) => ({ question: r.question, count: r.n, lastAt: r.last_at }));
    },

    flush,
  };
}
