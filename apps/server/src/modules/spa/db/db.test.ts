import { describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { parseYmd, toSafeInt } from './codec.js';
import { assertSpaBackendMatches, readSpaDbConfig, SpaDbConfigError } from './config.js';
import { migrateSpaPg, nextCodePg } from './pg.js';
import { createPgliteSpaDb } from './testkit.js';

describe('codec', () => {
  it('toSafeInt đọc chuỗi bigint của pg, không biến tiền thành 0', () => {
    expect(toSafeInt('100000')).toBe(100000);
    expect(toSafeInt(' -5 ')).toBe(-5);
    expect(toSafeInt(7n)).toBe(7);
    expect(() => toSafeInt('9007199254740993')).toThrow();
    expect(() => toSafeInt(2n ** 60n)).toThrow();
    expect(() => toSafeInt('1.5')).toThrow();
    expect(() => toSafeInt(null)).toThrow();
  });

  it('parseYmd chỉ nhận ngày có thật', () => {
    expect(parseYmd('1990-05-01')).toEqual({ ok: true, value: '1990-05-01' });
    expect(parseYmd('')).toEqual({ ok: true, value: null });
    expect(parseYmd('2026-02-30').ok).toBe(false);
    expect(parseYmd('01/05/1990').ok).toBe(false);
  });
});

describe('config', () => {
  it('mặc định postgres và bắt buộc URL; legacy (SQLite) đã bỏ', () => {
    expect(() => readSpaDbConfig({})).toThrow(SpaDbConfigError);
    expect(() => readSpaDbConfig({ SPA_DB_BACKEND: 'legacy', SPA_DATABASE_URL: 'postgresql://u@h/db' })).toThrow(/đã bỏ/);
    expect(readSpaDbConfig({ SPA_DATABASE_URL: 'postgresql://u@h/db' })).toEqual({ backend: 'postgres', url: 'postgresql://u@h/db' });
    expect(readSpaDbConfig({ SPA_DB_BACKEND: 'postgres', SPA_DATABASE_URL: 'postgresql://u@h/db' })).toEqual({
      backend: 'postgres',
      url: 'postgresql://u@h/db',
    });
    expect(() => readSpaDbConfig({ SPA_DB_BACKEND: 'postgres' })).toThrow(SpaDbConfigError);
    expect(() => readSpaDbConfig({ SPA_DB_BACKEND: 'postgres', SPA_DATABASE_URL: 'mysql://h/db' })).toThrow(SpaDbConfigError);
    expect(() => readSpaDbConfig({ SPA_DB_BACKEND: 'pg' })).toThrow(SpaDbConfigError);
  });

  it('cấu hình Postgres mà route đang gắn SQLite (hoặc ngược lại) thì dừng, không âm thầm ghi nhầm DB', () => {
    expect(() => assertSpaBackendMatches({ backend: 'legacy' }, 'legacy')).not.toThrow();
    expect(() => assertSpaBackendMatches({ backend: 'postgres', url: 'postgres://h/db' }, 'postgres')).not.toThrow();
    expect(() => assertSpaBackendMatches({ backend: 'postgres', url: 'postgres://h/db' }, 'legacy')).toThrow(SpaDbConfigError);
    expect(() => assertSpaBackendMatches({ backend: 'legacy' }, 'postgres')).toThrow(SpaDbConfigError);
  });
});

// Mỗi test dựng PGlite + chạy đủ migration (~1–3 s; chạy cả bộ song song có lúc quá 5 s mặc định).
describe('Postgres nền (PGlite)', { timeout: 30_000 }, () => {
  it('migrate chạy lại không lỗi; nextCodePg trả số trước khi tăng như bản SQLite', async () => {
    const db = await createPgliteSpaDb();
    try {
      expect(await migrateSpaPg(db)).toEqual([]);
      const codes = await db.transaction().execute(async (trx) => [
        await nextCodePg(trx, 'order', (n) => `ĐH-${n}`),
        await nextCodePg(trx, 'order', (n) => `ĐH-${n}`),
      ]);
      expect(codes).toEqual(['ĐH-1', 'ĐH-2']);
      const row = await db.selectFrom('spa_seq').select('next').where('name', '=', 'order').executeTakeFirstOrThrow();
      expect(row.next).toBe(3);
      expect(typeof row.next).toBe('number');
    } finally {
      await db.destroy();
    }
  });

  it('bộ đếm bị rollback cùng transaction', async () => {
    const db = await createPgliteSpaDb();
    try {
      await expect(
        db.transaction().execute(async (trx) => {
          await nextCodePg(trx, 'customer', String);
          throw new Error('huỷ');
        }),
      ).rejects.toThrow('huỷ');
      const r = await sql<{ next: number }>`SELECT next FROM spa_seq WHERE name = 'customer'`.execute(db);
      expect(r.rows[0]?.next).toBe(1);
    } finally {
      await db.destroy();
    }
  });
});
