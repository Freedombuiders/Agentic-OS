// Importer SQLite → Postgres: đổi kiểu, chép đủ, đối soát, chặn ghi đè nhầm.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../../../sqlite-legacy.js'; // tạo file SQLite cũ để thử lệnh chép
import { legacySpaStores, pgSpaStores } from '../stores.js';
import { importSqliteToPg, SpaImportError, sqliteDate, sqliteTimestamp } from './import-sqlite.js';
import type { SpaPg } from './pg.js';
import { createPgliteSpaDb } from './testkit.js';

describe('đổi kiểu thời gian SQLite', () => {
  it("datetime('now') là giờ UTC, ISO không offset là giờ VN, có offset giữ nguyên", () => {
    expect(sqliteTimestamp('2026-12-08 07:20:55')).toBe('2026-12-08T07:20:55Z');
    expect(sqliteTimestamp('2026-12-08T14:20:55')).toBe('2026-12-08T14:20:55+07:00');
    expect(sqliteTimestamp('2026-12-08T14:20:55+07:00')).toBe('2026-12-08T14:20:55+07:00');
    expect(sqliteTimestamp('2026-12-08T07:20:55.877Z')).toBe('2026-12-08T07:20:55.877Z');
    expect(sqliteTimestamp('2026-12-08')).toBe('2026-12-08T00:00:00+07:00');
    expect(sqliteTimestamp(null)).toBeNull();
    expect(() => sqliteTimestamp('hôm qua')).toThrow();
  });
  it('ngày: giữ YYYY-MM-DD, thời điểm thì lấy ngày theo giờ VN', () => {
    expect(sqliteDate('1990-05-02')).toBe('1990-05-02');
    expect(sqliteDate('2026-12-07T20:00:00Z')).toBe('2026-12-08');
    expect(sqliteDate('')).toBeNull();
  });
});

describe('importSqliteToPg', () => {
  let dir: string;
  let file: string;
  let pg: SpaPg;

  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'spa-import-'));
    file = path.join(dir, 'aios.db');
    const db = openDb(file);
    const s = legacySpaStores(db);
    await db.prepare(
            "INSERT INTO spa_staff (id, code, full_name, phone, email, joined_at) VALUES ('st_a', 'NV-09001', 'Thu ngân', '0900000001', 'a@lenxy.test', '2026-01-01')",
          ).run();
    const actor = { actorId: 'st_a' };
    await s.customers.createCustomer({ full_name: 'Chị Lan', phone: '0912345678' } as never, actor);
    await db.close();
    pg = await createPgliteSpaDb();
  });

  afterEach(async () => {
    await pg.destroy();
    rmSync(dir, { recursive: true, force: true });
  });

  it('chép đủ mọi bảng, đối soát từng hàng, dữ liệu đọc được qua store Postgres', async () => {
    const r = await importSqliteToPg(file, pg);
    expect(r.checks.join(' ')).toMatch(/so từng hàng/);
    const customers = r.tables.find((t) => t.name === 'spa_customer');
    expect(customers?.rows).toBe(1);
    const stores = pgSpaStores(pg);
    const list = await stores.customers.listCustomers({} as never);
    expect(JSON.stringify(list)).toContain('Chị Lan');
    // bộ đếm chép nguyên: khách kế tiếp không trùng mã
    const seq = (await pg.selectFrom('spa_seq').select(['name', 'next']).where('name', '=', 'customer').executeTakeFirst())?.next;
    expect(seq).toBeGreaterThan(1);
  });

  it('chạy thử thì cuộn lại, không để lại gì', async () => {
    const r = await importSqliteToPg(file, pg, { dryRun: true });
    expect(r.dryRun).toBe(true);
    const n = await pg.selectFrom('spa_customer').select((e) => e.fn.countAll<number>().as('n')).executeTakeFirst();
    expect(Number(n?.n)).toBe(0);
  });

  it('đích đã có dữ liệu nghiệp vụ thì từ chối, trừ khi --replace', async () => {
    await importSqliteToPg(file, pg);
    await expect(importSqliteToPg(file, pg)).rejects.toBeInstanceOf(SpaImportError);
    await expect(importSqliteToPg(file, pg, { replace: true })).resolves.toBeTruthy();
  });

  it('SQLite có cột mà Postgres không có → dừng trước khi chép', async () => {
    const db = openDb(file);
    await db.exec('ALTER TABLE spa_customer ADD COLUMN cot_la TEXT');
    await db.close();
    await expect(importSqliteToPg(file, pg)).rejects.toThrow(/cot_la/);
  });
});
