// Bảng cấu hình NHỎ trên Postgres, đọc ĐỒNG BỘ từ bộ nhớ — cùng cách với settings.ts.
//
// Dùng cho bảng vài chục dòng mà hàng chục chỗ đọc ở giữa mã đồng bộ (connections, bots). Khởi động nạp cả bảng;
// đọc lấy từ Map; ghi đổi Map ngay rồi ghi xuống Postgres theo đúng thứ tự gọi (hàng đợi một luồng).
// Lệnh ghi trả Promise: nơi async nên await để biết lỗi; nơi đồng bộ bỏ qua thì lỗi vẫn được ghi log.
// Giả định MỘT tiến trình AIOS. Không dùng cho bảng lớn hay bảng nhật ký (đọc/ghi thẳng Postgres).
import type Database from 'better-sqlite3';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';

type Row = Record<string, unknown>;

export interface CachedTable<R extends Row> {
  /** Mọi dòng, theo thứ tự nạp/chèn. Trả bản sao nông để nơi gọi sửa không đụng vào bộ nhớ. */
  all(): R[];
  get(key: string): R | undefined;
  insert(row: R): Promise<void>;
  /** Sửa vài cột của một dòng (không có dòng thì bỏ qua). */
  patch(key: string, p: Partial<R>): Promise<void>;
  remove(key: string): Promise<void>;
  flush(): Promise<void>;
}

interface Writer<R> {
  insert(row: R): Promise<void>;
  patch(key: string, p: Partial<R>): Promise<void>;
  remove(key: string): Promise<void>;
}

function make<R extends Row>(keyCol: keyof R & string, rows: R[], writer: Writer<R> | null, log: (m: string) => void, name: string): CachedTable<R> {
  const map = new Map<string, R>(rows.map((r) => [String(r[keyCol]), r]));
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (what: string, op: () => Promise<void>): Promise<void> => {
    if (!writer) return Promise.resolve();
    const run = queue.then(op);
    queue = run.catch((e) => {
      log(`[${name}] ${what} xuống Postgres hỏng: ${e instanceof Error ? e.message : String(e)}`);
    });
    return run;
  };
  return {
    all: () => [...map.values()].map((r) => ({ ...r })),
    get: (key) => {
      const r = map.get(key);
      return r ? { ...r } : undefined;
    },
    insert(row) {
      const k = String(row[keyCol]);
      if (map.has(k)) return Promise.reject(new Error(`[${name}] trùng khoá ${k}`));
      map.set(k, { ...row });
      return enqueue(`thêm ${k}`, () => writer!.insert(row));
    },
    patch(key, p) {
      const cur = map.get(key);
      if (!cur) return Promise.resolve();
      map.set(key, { ...cur, ...p });
      return enqueue(`sửa ${key}`, () => writer!.patch(key, p));
    },
    remove(key) {
      map.delete(key);
      return enqueue(`xoá ${key}`, () => writer!.remove(key));
    },
    flush: () => queue,
  };
}

export function memoryTable<R extends Row>(keyCol: keyof R & string, rows: R[] = [], name = 'bảng'): CachedTable<R> {
  return make(keyCol, rows, null, () => {}, name);
}

/** Nạp cả bảng (theo orderBy) từ Postgres; ghi về sau đi xuống đúng bảng đó. */
export async function loadTable<R extends Row>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pg: Kysely<any>,
  table: string,
  keyCol: keyof R & string,
  orderBy: string[],
  log: (m: string) => void = console.error,
): Promise<CachedTable<R>> {
  const rows = (await sql<R>`SELECT * FROM ${sql.table(table)} ORDER BY ${sql.join(orderBy.map((c) => sql.ref(c)))}`.execute(pg)).rows;
  return make(
    keyCol,
    rows,
    {
      insert: async (row) => {
        await pg.insertInto(table).values(row).execute();
      },
      patch: async (key, p) => {
        if (Object.keys(p).length) await pg.updateTable(table).set(p).where(sql.ref(keyCol), '=', key).execute();
      },
      remove: async (key) => {
        await pg.deleteFrom(table).where(sql.ref(keyCol), '=', key).execute();
      },
    },
    log,
    table,
  );
}

// ---------- tra theo db (như settingsOf) ----------

const byDb = new WeakMap<Database.Database, Map<string, CachedTable<Row>>>();

export function attachTable(db: Database.Database, table: string, t: CachedTable<Row>): void {
  let m = byDb.get(db);
  if (!m) byDb.set(db, (m = new Map()));
  m.set(table, t);
}

/**
 * Bảng `table` gắn với db này (main.ts gắn bản Postgres). Đang chạy test mà chưa gắn thì dùng bảng rỗng trong bộ
 * nhớ riêng cho db đó. Ngoài test mà chưa gắn → ném lỗi.
 */
export function tableOf<R extends Row>(db: Database.Database, table: string, keyCol: keyof R & string): CachedTable<R> {
  let m = byDb.get(db);
  if (!m) byDb.set(db, (m = new Map()));
  let t = m.get(table);
  if (!t) {
    if (!process.env.VITEST) throw new Error(`Chưa nạp bảng ${table} từ Postgres (main.ts › openCoreRuntime).`);
    t = memoryTable<R>(keyCol, [], table) as unknown as CachedTable<Row>;
    m.set(table, t);
  }
  return t as unknown as CachedTable<R>;
}

/** Chờ mọi bảng đã gắn ghi xong (tắt server). */
export async function flushTables(db: Database.Database): Promise<void> {
  for (const t of byDb.get(db)?.values() ?? []) await t.flush();
}
