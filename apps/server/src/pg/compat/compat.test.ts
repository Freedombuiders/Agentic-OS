import { describe, expect, it } from 'vitest';
import { openDb } from '../../db.js';
import { translateSql } from './translate.js';

describe('translateSql', () => {
  it('tham số, camelCase, LIKE, IFNULL, hàm ngày', () => {
    const t = translateSql("SELECT bot_id botId, IFNULL(x,0) n FROM t WHERE a LIKE ? AND b = @b AND c = 'x?y' AND d >= datetime('now','-7 days')");
    expect(t.text).toBe(`SELECT bot_id "botId", COALESCE(x,0) n FROM t WHERE a ILIKE $1 AND b = $2 AND c = 'x?y' AND d >= sqlite_datetime('now','-7 days')`);
    expect(t.params).toEqual([0, 'b']);
  });
  it('INSERT OR IGNORE / OR REPLACE / RETURNING', () => {
    expect(translateSql('INSERT OR IGNORE INTO crm_settings (key, value) VALUES (?, ?)').text).toBe('INSERT INTO crm_settings (key, value) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING "rowid"');
    expect(translateSql('INSERT OR REPLACE INTO crm_settings (key, value) VALUES (?, ?)').text).toContain('ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value"');
  });
  it('max/min hai đối số, group_concat, IS NULL', () => {
    expect(translateSql('SELECT max(a, b), max(c), group_concat(id, ?) FROM t WHERE ? IS NULL').text).toBe('SELECT GREATEST(a, b), max(c), group_concat((id)::text,  $1) FROM t WHERE $2::text IS NULL');
  });
});

describe('AiosDb trên PGlite', () => {
  it('chạy được, lastInsertRowid, transaction cuộn lại, hàm ngày', async () => {
    const db = openDb(':memory:');
    const r = await db.prepare("INSERT INTO crm_companies (name, created_at, updated_at) VALUES (?, datetime('now'), datetime('now'))").run('A');
    expect(r.lastInsertRowid).toBe(1);
    expect(await db.prepare('SELECT id, name FROM crm_companies').all()).toEqual([{ id: 1, name: 'A' }]);
    await expect(db.transaction(async () => {
      await db.prepare('INSERT INTO crm_companies (name, created_at, updated_at) VALUES (?, ?, ?)').run('B', 'x', 'x');
      throw new Error('hỏng');
    })()).rejects.toThrow('hỏng');
    expect((await db.prepare('SELECT COUNT(*) n FROM crm_companies').get())).toEqual({ n: 1 });
    expect(await db.prepare("SELECT date('2026-01-31 23:00:00', '+1 day') d, strftime('%Y-%m', '2026-03-05') m, SUM(1=1) s").get()).toEqual({ d: '2026-02-01', m: '2026-03', s: 1 });
    await db.close();
  });
});
