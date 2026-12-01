// brain_usage counters: batched hits, misses with their questions, per-note totals, retention.
import { describe, expect, it } from 'vitest';
import { createBrainUsage, localDay } from './brain-usage.js';
import { memDb, testLog } from './test-kit.js';

const tick = () => new Promise((r) => setImmediate(r));

describe('brain usage', () => {
  it('writes hits on the next tick, one per note per run, and sums per note and agent', async () => {
    const db = memDb();
    const u = createBrainUsage({ db, log: testLog });
    const day = localDay();
    u.recordHits('bot-cskh', [
      { folderId: 'b', path: 'san-pham/tra.md' },
      { folderId: 'b', path: 'san-pham/tra.md' },
      { folderId: 'b', path: 'chinh-sach/dai-ly.md' },
    ]);
    // not written yet: the run never waits on it
    expect(db.prepare('SELECT COUNT(*) AS n FROM brain_usage').get()).toEqual({ n: 0 });
    await tick();
    u.recordHits('bot-cskh', [{ folderId: 'b', path: 'san-pham/tra.md' }]);
    u.recordHits('bot-noi-dung', [{ folderId: 'b', path: 'san-pham/tra.md' }, { folderId: 'b', path: '../thoat.md' }]);
    u.flush();
    const rows = u.byNote({ day, folderId: 'b' });
    expect(rows.map((r) => [r.path, r.hits])).toEqual([['san-pham/tra.md', 3], ['chinh-sach/dai-ly.md', 1]]);
    expect(rows[0]!.agents).toEqual([{ agentId: 'bot-cskh', hits: 2, misses: 0 }, { agentId: 'bot-noi-dung', hits: 1, misses: 0 }]);
    expect(u.byNote({ day: '2000-01-01' })).toEqual([]);
  });

  it('reportMiss counts a miss on the note (or on no note) and keeps the question', () => {
    const u = createBrainUsage({ db: memDb(), log: testLog });
    const day = localDay();
    u.reportMiss('b', 'san-pham/tra.md', 'bot-cskh', 'Có hộp   50 g không?');
    u.reportMiss('b', 'san-pham/tra.md', 'bot-cskh', 'Có hộp 50 g không?');
    u.reportMiss('b', 'san-pham/tra.md', 'bot-cskh', 'Giao Đà Nẵng mấy ngày?');
    u.reportMiss('b', null, 'bot-cskh', 'Có bán cà phê không?');
    const rows = u.byNote({ day, folderId: 'b' });
    expect(rows.find((r) => r.path === 'san-pham/tra.md')).toMatchObject({ hits: 0, misses: 3 });
    expect(rows.find((r) => r.path === '')).toMatchObject({ misses: 1 });
    expect(u.questions('b', 'san-pham/tra.md').map((q) => [q.question, q.count])).toEqual([['Có hộp 50 g không?', 2], ['Giao Đà Nẵng mấy ngày?', 1]]);
    expect(u.questions('b', null)[0]!.question).toBe('Có bán cà phê không?');
    expect(() => u.reportMiss('b', '../x.md', 'bot-cskh', 'x')).toThrow();
  });

  it('drops counters older than the retention window', () => {
    const db = memDb();
    db.prepare("INSERT INTO brain_usage (folder_id, path, agent_id, day, hits, misses) VALUES ('b', 'cu.md', 'a', '2001-01-01', 4, 0)").run();
    const u = createBrainUsage({ db, log: testLog });
    u.reportMiss('b', 'moi.md', 'a', 'q');
    expect((db.prepare('SELECT path FROM brain_usage').all() as { path: string }[]).map((r) => r.path)).toEqual(['moi.md']);
  });

  it('a failed write is logged, not thrown into the run', async () => {
    const db = memDb();
    const u = createBrainUsage({ db, log: testLog });
    db.exec('DROP TABLE brain_usage');
    expect(() => u.recordHits('a', [{ folderId: 'b', path: 'x.md' }])).not.toThrow();
    await tick();
  });

  it('localDay is the machine day', () => {
    expect(localDay(new Date(2026, 10, 27, 23, 59))).toBe('2026-11-27');
  });
});
