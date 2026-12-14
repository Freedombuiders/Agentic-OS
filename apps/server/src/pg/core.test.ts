import { describe, expect, it } from 'vitest';
import { openScratchSqlite } from './legacy-sqlite.js';
import { createPgliteCoreDb } from './core.js';
import { importCoreFromSqlite } from './import-sqlite.js';
import { loadSettings } from './settings.js';

describe('settings trên Postgres (đọc đồng bộ từ bộ nhớ)', () => {
  it('ghi thấy ngay, xuống Postgres theo thứ tự; nạp lại thấy đúng; xoá theo tiền tố không coi "_" là ký tự đại diện', async () => {
    const pg = await createPgliteCoreDb();
    const s = await loadSettings(pg);
    expect(s.get('a')).toBeNull();
    void s.set('a', '1');
    expect(s.get('a')).toBe('1'); // thấy ngay, chưa cần chờ DB
    void s.set('a', '2');
    void s.set('dream.rule_used.1.x', 'u');
    void s.set('dream.rule_usedX1', 'khac'); // "_" trong tiền tố không được khớp ký tự bất kỳ
    await s.deletePrefix('dream.rule_used.');
    await s.flush();
    const again = await loadSettings(pg);
    expect(again.get('a')).toBe('2');
    expect(again.get('dream.rule_used.1.x')).toBeNull();
    expect(again.get('dream.rule_usedX1')).toBe('khac');
    await s.set('a', null);
    expect((await loadSettings(pg)).get('a')).toBeNull();
    expect(again.entries('dream.')).toEqual([{ key: 'dream.rule_usedX1', value: 'khac' }]);
  });

  it('ghi hỏng: báo cho nơi await, ghi log, hàng đợi vẫn chạy tiếp', async () => {
    const pg = await createPgliteCoreDb();
    const logs: string[] = [];
    const s = await loadSettings(pg, (m) => logs.push(m));
    await pg.destroy();
    await expect(s.set('x', '1')).rejects.toThrow();
    expect(logs.some((l) => l.includes('"x"'))).toBe(true);
    await expect(s.flush()).resolves.toBeUndefined();
  });
});

/** Lược đồ SQLite cũ của các bảng lõi (đúng như data/aios.db trước khi bỏ SQLite). */
const OLD_SQLITE_DDL = `
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE auth_passcodes (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT NOT NULL, code_hash TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, last_used_at INTEGER);
CREATE TABLE auth_sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, token_hash TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, email TEXT, name TEXT,
  role TEXT NOT NULL, sso_handle TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  checked_at INTEGER NOT NULL, ip TEXT, user_agent TEXT, method TEXT NOT NULL DEFAULT 'sso', passcode_id INTEGER);
CREATE TABLE auth_pending (state TEXT PRIMARY KEY, verifier TEXT NOT NULL, next TEXT NOT NULL, redirect_uri TEXT NOT NULL,
  genbot_base TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE connections (id TEXT PRIMARY KEY, connector_id TEXT, name TEXT NOT NULL, account_label TEXT, slug TEXT NOT NULL UNIQUE,
  transport TEXT NOT NULL, url TEXT, command TEXT, args_json TEXT NOT NULL DEFAULT '[]', auth_type TEXT NOT NULL, secret_enc TEXT,
  oauth_enc TEXT, perm TEXT NOT NULL DEFAULT 'readonly', enabled INTEGER NOT NULL DEFAULT 1, is_default INTEGER NOT NULL DEFAULT 0,
  blocked_json TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'unknown', last_error TEXT, checked_at TEXT,
  tools_json TEXT NOT NULL DEFAULT '[]', expires_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE connection_calls (id INTEGER PRIMARY KEY AUTOINCREMENT, connection_id TEXT NOT NULL, tool TEXT NOT NULL, cls TEXT NOT NULL,
  allowed INTEGER NOT NULL, ok INTEGER NOT NULL, error TEXT, ms INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL DEFAULT 'bot', at TEXT NOT NULL);
CREATE TABLE bots (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, bot_id TEXT NOT NULL, base_url TEXT NOT NULL,
  key_cipher TEXT, key_last4 TEXT, max_runs_day INTEGER NOT NULL DEFAULT 50, created_at TEXT NOT NULL DEFAULT (datetime('now')),
  paused INTEGER NOT NULL DEFAULT 0);
CREATE TABLE bot_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, bot_id TEXT NOT NULL, at TEXT NOT NULL, day TEXT NOT NULL,
  ok INTEGER NOT NULL, error TEXT, chars INTEGER NOT NULL DEFAULT 0);
`;

describe('chép bảng lõi từ SQLite sang Postgres', () => {
  const seed = async () => {
    const db = openScratchSqlite(); // SQLite cũ: nguồn chép
    db.exec(OLD_SQLITE_DDL);
    db.prepare("INSERT INTO settings (key, value) VALUES ('mcp.token', 'abc'), ('dài', ?)").get('x'.repeat(5000));
    db.prepare("INSERT INTO auth_passcodes (id, name, role, code_hash, enabled, created_at, updated_at, last_used_at) VALUES (7, 'Lan', 'member', 'h7', 1, 1, 2, NULL), (9, 'Minh', 'admin', 'h9', 0, 3, 4, 5)").get();
    db.prepare("INSERT INTO auth_sessions (id, token_hash, kind, email, name, role, sso_handle, created_at, last_seen_at, expires_at, checked_at, ip, user_agent, method, passcode_id) VALUES (3, 't3', 'person', NULL, 'Lan', 'member', '', 1, 1, 99, 1, NULL, NULL, 'passcode', 7)").get();
    db.prepare("INSERT INTO bots (id, name, role, bot_id, base_url, key_cipher, key_last4, max_runs_day, created_at, paused) VALUES ('b1', 'Bot A', 'cskh', 'g1', 'http://x', 'v1:k', 'abcd', 50, '2026-01-02 03:04:05', 1)").get();
    db.prepare("INSERT INTO bot_runs (id, bot_id, at, day, ok, error, chars) VALUES (41, 'b1', '2026-01-02 03:04:05', '2026-01-02', 1, NULL, 9), (42, 'b1', '2026-01-02 03:05:05', '2026-01-02', 0, 'lỗi', 0)").get();
    return db;
  };

  it('chép đủ, đối soát, ghi dấu; chạy lại thì bỏ qua; id mới nối tiếp id cũ', async () => {
    const sqlite = await seed();
    const pg = await createPgliteCoreDb();
    const rep = await importCoreFromSqlite(sqlite, pg);
    expect(rep.map((r) => [r.table, r.status, r.rows])).toEqual([
      ['settings', 'imported', 2],
      ['auth_passcodes', 'imported', 2],
      ['auth_sessions', 'imported', 1],
      ['auth_pending', 'imported', 0],
      ['connections', 'imported', 0],
      ['connection_calls', 'imported', 0],
      ['bots', 'imported', 1],
      ['bot_runs', 'imported', 2],
    ]);
    const bots = await pg.selectFrom('bots').selectAll().execute();
    expect(bots.map((b) => [b.id, b.paused, b.max_runs_day, b.created_at])).toEqual([['b1', 1, 50, '2026-01-02 03:04:05']]);
    const nextRun = await pg.insertInto('bot_runs').values({ bot_id: 'b1', at: 'x', day: 'y', ok: 1, error: null }).returning('id').executeTakeFirstOrThrow();
    expect(nextRun.id).toBe(43);
    const pcs = await pg.selectFrom('auth_passcodes').selectAll().orderBy('id').execute();
    expect(pcs.map((p) => [p.id, p.name, p.enabled, p.last_used_at])).toEqual([[7, 'Lan', true, null], [9, 'Minh', false, 5]]);
    expect((await importCoreFromSqlite(sqlite, pg)).every((r) => r.status === 'already')).toBe(true);
    const next = await pg.insertInto('auth_passcodes').values({ name: 'Mới', role: 'member', code_hash: 'hn', created_at: 1, updated_at: 1 }).returning('id').executeTakeFirstOrThrow();
    expect(next.id).toBe(10);
  });

  it('dry-run: đối soát xong cuộn lại, Postgres không có gì', async () => {
    const pg = await createPgliteCoreDb();
    await importCoreFromSqlite(await seed(), pg, { dryRun: true });
    expect(await pg.selectFrom('settings').selectAll().execute()).toEqual([]);
    expect(await pg.selectFrom('aios_sqlite_import').selectAll().execute()).toEqual([]);
  });

  it('Postgres đã có hàng mà chưa có dấu → dừng, không trộn, không ghi gì', async () => {
    const pg = await createPgliteCoreDb();
    await pg.insertInto('auth_passcodes').values({ name: 'Ghi tay', role: 'member', code_hash: 'x', created_at: 1, updated_at: 1 }).execute();
    await expect(importCoreFromSqlite(await seed(), pg)).rejects.toThrow(/auth_passcodes.*đã có 1 hàng/);
    expect(await pg.selectFrom('settings').selectAll().execute()).toEqual([]); // cả transaction cuộn lại
  });
});
