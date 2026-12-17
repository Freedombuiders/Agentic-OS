// Kết nối Postgres cho spa: pool, migrator, transaction có retry, map lỗi ràng buộc.
// Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 3–5.
import { AsyncLocalStorage } from 'node:async_hooks';
import { Kysely, PostgresDialect, type Transaction } from 'kysely';
import { Migrator, type Migration } from 'kysely/migration';
import pg from 'pg';
import { pgDateText, pgTimestamptzToIso, toSafeInt } from './codec.js';
import * as m0001 from './migrations/0001_foundation.js';
import * as m0002 from './migrations/0002_all_slices.js';
import * as m0003 from './migrations/0003_catalog_image.js';
import * as m0004 from './migrations/0004_session_report.js';
import * as m0005 from './migrations/0005_sepay.js';
import * as m0006 from './migrations/0006_sepay_sync.js';
import type { SpaPgDatabase } from './schema.js';

export type SpaPg = Kysely<SpaPgDatabase>;
export type SpaPgTrx = Transaction<SpaPgDatabase>;

/** Truy vấn chạy được trên pool hoặc trong transaction. */
export type SpaExec = SpaPg | SpaPgTrx;

/** OID kiểu int8 (bigint) trong Postgres. */
export const PG_INT8_OID = 20;
export const PG_DATE_OID = 1082;
export const PG_TIMESTAMPTZ_OID = 1184;
export const PG_NUMERIC_OID = 1700;

/**
 * Parser kiểu dùng chung cho pool `pg` và PGlite: hàng đọc ra đã là DTO, không có Date hay chuỗi bigint.
 *   bigint      → number an toàn (ném lỗi nếu vượt Number.MAX_SAFE_INTEGER)
 *   date        → "YYYY-MM-DD" nguyên văn (không qua Date để khỏi lệch ngày theo múi giờ máy chủ)
 *   timestamptz → "YYYY-MM-DDTHH:MM:SS+07:00" (03-api-spec.md)
 *   numeric     → number (số nguyên đi qua toSafeInt)
 */
export const SPA_PG_PARSERS: Record<number, (v: string) => unknown> = {
  [PG_INT8_OID]: (v) => toSafeInt(v),
  [PG_DATE_OID]: (v) => pgDateText(v),
  [PG_TIMESTAMPTZ_OID]: (v) => pgTimestamptzToIso(v),
  // SUM(bigint)/AVG trả numeric; mặc định driver đưa ra CHUỖI → dễ thành 0 ở code tính tiền. Số nguyên → toSafeInt.
  [PG_NUMERIC_OID]: (v) => (/^-?\d+$/.test(v) ? toSafeInt(v) : Number(v)),
};

/** Danh sách migration theo thứ tự. Thêm file mới thì thêm vào đây (không đọc thư mục lúc chạy để build không phải chép file). */
export const SPA_PG_MIGRATIONS: Record<string, Migration> = {
  '0001_foundation': m0001,
  '0002_all_slices': m0002,
  '0003_catalog_image': m0003,
  '0004_session_report': m0004,
  '0005_sepay': m0005,
  '0006_sepay_sync': m0006,
};

export interface SpaPgPoolOptions {
  /** Số kết nối tối đa của một instance. Tổng mọi instance phải nhỏ hơn max_connections của DB. */
  max?: number;
  /** Lệnh SQL chạy quá ngần này (ms) thì Postgres huỷ. */
  statementTimeoutMs?: number;
  /** search_path cho mọi kết nối của pool (test dùng mỗi lần một schema riêng). */
  searchPath?: string;
}

/** Tạo Kysely trên pool `pg`. bigint đọc ra là number an toàn (ném lỗi nếu vượt), không phải chuỗi. */
export function createSpaPg(url: string, opts: SpaPgPoolOptions = {}): SpaPg {
  const pool = new pg.Pool({
    connectionString: url,
    max: opts.max ?? 10,
    statement_timeout: opts.statementTimeoutMs ?? 15_000,
    // Múi giờ phiên = múi giờ tiến trình Node: hàm thời gian kiểu SQLite ('localtime', pg/compat) tính như trên SQLite cũ.
    options: [`-c TimeZone=${Intl.DateTimeFormat().resolvedOptions().timeZone}`, ...(opts.searchPath ? [`-c search_path=${opts.searchPath}`] : [])].join(' '),
    types: {
      getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
        SPA_PG_PARSERS[oid] ?? pg.types.getTypeParser(oid, format as 'text')) as typeof pg.types.getTypeParser,
    },
  });
  // Kết nối đang rảnh bị cắt (Postgres khởi động lại, mạng chập) → pool phát 'error'. Không có người nghe thì Node coi là
  // lỗi không bắt và tắt cả server AIOS. Pool tự bỏ kết nối hỏng và mở cái mới ở lần dùng sau, nên chỉ cần ghi log.
  pool.on('error', (err) => console.error(`[spa] kết nối Postgres rảnh bị lỗi (pool sẽ mở lại): ${err.message}`));
  return new Kysely<SpaPgDatabase>({ dialect: new PostgresDialect({ pool }) });
}

/**
 * Chạy mọi migration còn thiếu. Gọi từ đúng MỘT nơi (lệnh deploy), không phải mỗi instance lúc khởi động.
 * `schema`: ghim bảng migration vào schema này. Bắt buộc khi nhiều schema cùng một database (test): Kysely dò bảng
 * migration qua introspection trên MỌI schema, không ghim thì thấy bảng của schema khác rồi bỏ qua bước tạo.
 */
export async function migrateSpaPg(db: Kysely<unknown> | SpaPg, schema?: string): Promise<string[]> {
  const migrator = new Migrator({
    db: db as Kysely<unknown>,
    provider: { getMigrations: async () => SPA_PG_MIGRATIONS },
    migrationTableName: 'spa_kysely_migration',
    migrationLockTableName: 'spa_kysely_migration_lock',
    ...(schema ? { migrationTableSchema: schema } : {}),
  });
  const { error, results } = await migrator.migrateToLatest();
  if (error) throw error instanceof Error ? error : new Error(String(error));
  return (results ?? []).filter((r) => r.status === 'Success').map((r) => r.migrationName);
}

// ---------- lỗi Postgres ----------

export interface PgErrorInfo {
  code: string;
  constraint?: string;
}

/** Lấy SQLSTATE + tên ràng buộc từ lỗi của pg/PGlite. Không phải lỗi Postgres → null. */
export function pgError(err: unknown): PgErrorInfo | null {
  if (!err || typeof err !== 'object') return null;
  const e = err as { code?: unknown; constraint?: unknown };
  if (typeof e.code !== 'string' || !/^[0-9A-Z]{5}$/.test(e.code)) return null;
  return { code: e.code, constraint: typeof e.constraint === 'string' ? e.constraint : undefined };
}

export const PG_UNIQUE_VIOLATION = '23505';
export const PG_FK_VIOLATION = '23503';
const RETRYABLE = new Set(['40001', '40P01']); // serialization_failure, deadlock_detected

/** Transaction đang mở trong luồng async hiện tại (nếu có). */
const currentTx = new AsyncLocalStorage<SpaPgTrx>();

/**
 * Chạy fn trong một transaction; gặp lỗi tuần tự hoá/deadlock thì chạy lại CẢ transaction (tối đa `attempts` lần).
 * fn phải không có tác dụng phụ ngoài DB, vì có thể chạy nhiều lần.
 *
 * Lồng nhau: nếu luồng async hiện tại đã ở trong một inSpaTx thì dùng lại transaction đó (không mở mới, không retry
 * riêng). Nhờ vậy idempotency + nghiệp vụ, hay một service gọi nhiều store, đều nằm trong ĐÚNG MỘT transaction.
 */
export async function inSpaTx<T>(db: SpaPg, fn: (trx: SpaPgTrx) => Promise<T>, attempts = 3): Promise<T> {
  const outer = currentTx.getStore();
  if (outer) return fn(outer);
  for (let i = 1; ; i++) {
    try {
      return await db.transaction().execute((trx) => currentTx.run(trx, () => fn(trx)));
    } catch (err) {
      const pe = pgError(err);
      if (!pe || !RETRYABLE.has(pe.code) || i >= attempts) throw err;
      await new Promise((r) => setTimeout(r, 10 * i + Math.floor(Math.random() * 20)));
    }
  }
}

/**
 * Cấp mã kế tiếp của bộ đếm, nguyên tử. Trả giá trị TRƯỚC khi tăng — giữ đúng ngữ nghĩa ids.ts nextCode bản SQLite.
 * Khoá hàng spa_seq đến hết transaction nên hai request đồng thời không bao giờ nhận cùng một số.
 */
export async function nextCodePg(trx: SpaExec, name: string, format: (n: number) => string): Promise<string> {
  const row = await trx
    .updateTable('spa_seq')
    .set((eb) => ({ next: eb('next', '+', 1) }))
    .where('name', '=', name)
    .returning('next')
    .executeTakeFirst();
  if (!row) throw new Error(`spa_seq thiếu bộ đếm: ${name}`);
  return format(toSafeInt(row.next) - 1);
}
