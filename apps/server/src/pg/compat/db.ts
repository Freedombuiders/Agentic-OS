// AiosDb: CSDL của AIOS trên Postgres với cách gọi gần như better-sqlite3, nhưng BẤT ĐỒNG BỘ.
//
//   await db.prepare(sql).get(...p) / .all(...p) / .run(...p)   → .run trả { changes, lastInsertRowid }
//   await db.exec(sql)                                           → nhiều câu, cách nhau bằng ;
//   await db.transaction(async (...a) => {...})(...a)            → transaction; lồng nhau thì chạy chung transaction ngoài
//
// SQL viết kiểu SQLite được dịch sang Postgres (translate.ts). Mỗi lời gọi trong một transaction tự dùng đúng kết nối
// của transaction đó (AsyncLocalStorage), nên mã cũ không phải truyền trx đi khắp nơi.
// Kysely bên dưới: Postgres thật (pool chung với spa) hoặc PGlite (test).
import { AsyncLocalStorage } from 'node:async_hooks';
import { CompiledQuery, type Kysely, type Transaction } from 'kysely';
import { bindParams, splitStatements, translateSql } from './translate.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type K = Kysely<any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface Statement {
  get<T = Row>(...params: unknown[]): Promise<T | undefined>;
  all<T = Row>(...params: unknown[]): Promise<T[]>;
  run(...params: unknown[]): Promise<RunResult>;
}

export class SqlError extends Error {
  constructor(
    message: string,
    public sql: string,
    public code?: string,
  ) {
    super(message);
  }
}

export class AiosDb {
  private als = new AsyncLocalStorage<Transaction<unknown>>();
  private closed = false;

  constructor(private readonly base: K, private onClose?: () => Promise<void>) {}

  /** Kysely gốc (đồng bộ), KHÔNG theo transaction đang chạy: cho store viết bằng Kysely (spa, lõi). */
  get kysely(): K {
    return this.base;
  }

  /** Kysely bên dưới (trong transaction thì là trx đó) — cho mã mới viết bằng Kysely. */
  async k(): Promise<K> {
    return (this.als.getStore() as K | undefined) ?? this.base;
  }

  /** Kysely gốc, KHÔNG theo transaction đang chạy. */
  async root(): Promise<K> {
    return this.base;
  }

  get inTransaction(): boolean {
    return !!this.als.getStore();
  }

  private async exec1(text: string, params: unknown[]) {
    const k = await this.k();
    try {
      return await k.executeQuery(CompiledQuery.raw(text, params));
    } catch (e) {
      const err = e as { message?: string; code?: string };
      // Thông báo giữ dạng gần SQLite để các chỗ bắt lỗi cũ (/UNIQUE constraint/) vẫn nhận ra.
      const msg = err.code === '23505' ? `UNIQUE constraint failed: ${err.message}` : err.code === '23503' ? `FOREIGN KEY constraint failed: ${err.message}` : err.code === '23502' ? `NOT NULL constraint failed: ${err.message}` : (err.message ?? String(e));
      throw new SqlError(`${msg}\n  SQL: ${text.slice(0, 500)}`, text, err.code);
    }
  }

  prepare(sql: string): Statement {
    const t = translateSql(sql);
    const strip = (rows: Row[]) => {
      if (t.keepsRowid) return rows;
      for (const r of rows) if (r && typeof r === 'object' && 'rowid' in r) delete r.rowid;
      return rows;
    };
    const fix = (rows: Row[]) => {
      for (const r of rows) for (const key in r) if (r[key] instanceof Uint8Array && !Buffer.isBuffer(r[key])) r[key] = Buffer.from(r[key]);
      return strip(rows);
    };
    return {
      get: async (...p) => fix((await this.exec1(t.text, bindParams(t, p))).rows as Row[])[0],
      all: async (...p) => fix((await this.exec1(t.text, bindParams(t, p))).rows as Row[]),
      run: async (...p) => {
        const r = await this.exec1(t.text, bindParams(t, p));
        const first = (r.rows as Row[])[0];
        return {
          changes: Number(r.numAffectedRows ?? r.rows.length ?? 0),
          lastInsertRowid: t.returningAdded && first ? Number(first[t.returningAdded]) : 0,
        };
      },
    };
  }

  /** Chạy một hoặc nhiều câu không tham số. */
  async exec(sql: string): Promise<void> {
    for (const q of splitStatements(sql)) await this.exec1(translateSql(q).text, []);
  }

  /** Giữ API pragma của better-sqlite3 cho mã cũ: không làm gì trên Postgres. */
  pragma(_s: string): void {}

  /**
   * Như better-sqlite3: trả về hàm, gọi hàm đó mới chạy. Đang ở trong transaction thì chạy luôn trong transaction đó.
   * Lỗi trong fn → cuộn lại toàn bộ và ném tiếp.
   */
  transaction<A extends unknown[], R>(fn: (...a: A) => R | Promise<R>): (...a: A) => Promise<R> {
    return async (...a: A) => {
      if (this.als.getStore()) return await fn(...a);
      const k = this.base;
      return await k.transaction().execute((trx) => this.als.run(trx as Transaction<unknown>, async () => await fn(...a)));
    };
  }

  get open(): boolean {
    return !this.closed;
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await this.onClose?.();
  }
}
