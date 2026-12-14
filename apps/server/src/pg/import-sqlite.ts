// Chép dữ liệu từ SQLite cũ (data/aios.db) sang Postgres — mỗi bảng đúng MỘT lần (bảng lõi, rồi mọi bảng module).
//
// - Chạy lúc server khởi động (pg/runtime.ts) và bằng lệnh tay `npm run db:core -- import [--dry-run]`.
// - Mỗi bảng: chép hết hàng → đọc lại từ Postgres và so TỪNG hàng với SQLite → ghi dấu vào aios_sqlite_import.
//   Tất cả trong MỘT transaction: lệch một hàng là cuộn lại toàn bộ, server không khởi động (không chạy nửa vời).
// - Bảng đã có dấu thì bỏ qua (dữ liệu Postgres là bản thật từ đó). Bảng Postgres đã có hàng mà chưa có dấu
//   (ai đó ghi tay) → dừng, không trộn.
// - KHÔNG xoá hay sửa gì ở SQLite: file cũ giữ nguyên làm bản đối chiếu.
import type { LegacySqlite } from './legacy-sqlite.js';
import { sql, type Transaction } from 'kysely';
import type { CorePg } from './core.js';
import type { CoreDatabase } from './schema.js';
import { TABLES, type TableInfo } from './compat/registry.js';

type Row = Record<string, unknown>;

interface TableSpec {
  name: keyof CoreDatabase & string;
  /** Cột theo thứ tự; khoá để so hàng. */
  cols: string[];
  key: string;
  /** Cột boolean ở Postgres (0/1 ở SQLite). */
  bools?: string[];
  /** Cột identity: sau khi chép phải đẩy sequence lên quá id lớn nhất. */
  identity?: string;
  /** Cột lấy từ biểu thức SQLite thay vì cột cùng tên (vd ord ← rowid để giữ thứ tự thêm vào). */
  from?: Record<string, string>;
}

/** Thứ tự chép: bảng được tham chiếu trước. */
export const CORE_IMPORT_TABLES: TableSpec[] = [
  { name: 'settings', cols: ['key', 'value'], key: 'key' },
  {
    name: 'auth_passcodes',
    cols: ['id', 'name', 'role', 'code_hash', 'enabled', 'created_at', 'updated_at', 'last_used_at'],
    key: 'id',
    bools: ['enabled'],
    identity: 'id',
  },
  {
    name: 'auth_sessions',
    cols: ['id', 'token_hash', 'kind', 'email', 'name', 'role', 'sso_handle', 'created_at', 'last_seen_at', 'expires_at', 'checked_at', 'ip', 'user_agent', 'method', 'passcode_id'],
    key: 'id',
    identity: 'id',
  },
  { name: 'auth_pending', cols: ['state', 'verifier', 'next', 'redirect_uri', 'genbot_base', 'created_at'], key: 'state' },
  // Giai đoạn 2a
  {
    name: 'connections',
    cols: ['id', 'connector_id', 'name', 'account_label', 'slug', 'transport', 'url', 'command', 'args_json', 'auth_type', 'secret_enc', 'oauth_enc', 'perm', 'enabled', 'is_default', 'blocked_json', 'status', 'last_error', 'checked_at', 'tools_json', 'expires_at', 'created_at', 'updated_at'],
    key: 'id',
  },
  { name: 'connection_calls', cols: ['id', 'connection_id', 'tool', 'cls', 'allowed', 'ok', 'error', 'ms', 'by', 'at'], key: 'id', identity: 'id' },
  // ord ← rowid: nhiều bot tạo cùng một giây, mã cũ chọn "bot đầu tiên của vai" theo (created_at, rowid).
  { name: 'bots', cols: ['id', 'name', 'role', 'bot_id', 'base_url', 'key_cipher', 'key_last4', 'max_runs_day', 'created_at', 'paused', 'ord'], key: 'id', identity: 'ord', from: { ord: 'rowid' } },
  { name: 'bot_runs', cols: ['id', 'bot_id', 'at', 'day', 'ok', 'error', 'chars'], key: 'id', identity: 'id' },
];

export interface ImportReport {
  table: string;
  status: 'imported' | 'already' | 'missing_in_sqlite';
  rows: number;
}

const sqliteHas = (db: LegacySqlite, t: string) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);

/** Giá trị SQLite → giá trị ghi vào Postgres. */
function toPg(spec: TableSpec, r: Row): Row {
  const out: Row = {};
  for (const c of spec.cols) {
    const v = r[c];
    out[c] = spec.bools?.includes(c) ? v === 1 || v === true : typeof v === 'bigint' ? Number(v) : v;
  }
  return out;
}

/** Hàng Postgres đọc lại → dạng so được với toPg(SQLite). */
function norm(spec: TableSpec, r: Row): string {
  return JSON.stringify(spec.cols.map((c) => (r[c] === undefined ? null : r[c])));
}

async function importTable(trx: Transaction<CoreDatabase>, sqlite: LegacySqlite, spec: TableSpec): Promise<ImportReport> {
  const done = await trx.selectFrom('aios_sqlite_import').select('rows').where('tbl', '=', spec.name).executeTakeFirst();
  if (done) return { table: spec.name, status: 'already', rows: Number(done.rows) };
  if (!sqliteHas(sqlite, spec.name)) {
    await trx.insertInto('aios_sqlite_import').values({ tbl: spec.name, rows: 0 }).execute();
    return { table: spec.name, status: 'missing_in_sqlite', rows: 0 };
  }
  const existing = await sql<{ n: number }>`SELECT count(*)::int AS n FROM ${sql.table(spec.name)}`.execute(trx);
  if (existing.rows[0]!.n > 0) {
    throw new Error(`Bảng ${spec.name} trên Postgres đã có ${existing.rows[0]!.n} hàng nhưng chưa ghi dấu chép từ SQLite. Dừng để không trộn dữ liệu.`);
  }
  const rows = (sqlite.prepare(`SELECT ${spec.cols.map((c) => (spec.from?.[c] ? `${spec.from[c]} AS "${c}"` : `"${c}"`)).join(', ')} FROM ${spec.name} ORDER BY "${spec.key}"`).all() as Row[]).map((r) => toPg(spec, r));
  for (let i = 0; i < rows.length; i += 500) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await trx.insertInto(spec.name as any).values(rows.slice(i, i + 500) as any).execute();
  }
  if (spec.identity) {
    await sql`SELECT setval(pg_get_serial_sequence(${spec.name}, ${spec.identity}), GREATEST((SELECT COALESCE(MAX(${sql.ref(spec.identity)}), 0) FROM ${sql.table(spec.name)}), 1), (SELECT COUNT(*) > 0 FROM ${sql.table(spec.name)}))`.execute(trx);
  }
  // Đối soát từng hàng.
  const back = (await sql<Row>`SELECT ${sql.join(spec.cols.map((c) => sql.ref(c)))} FROM ${sql.table(spec.name)} ORDER BY ${sql.ref(spec.key)}`.execute(trx)).rows;
  if (back.length !== rows.length) throw new Error(`Đối soát ${spec.name}: SQLite ${rows.length} hàng, Postgres ${back.length} hàng.`);
  const want = new Map(rows.map((r) => [String(r[spec.key]), norm(spec, r)]));
  for (const r of back) {
    if (want.get(String(r[spec.key])) !== norm(spec, r)) throw new Error(`Đối soát ${spec.name}: hàng ${String(r[spec.key])} khác SQLite.`);
  }
  await trx.insertInto('aios_sqlite_import').values({ tbl: spec.name, rows: rows.length }).execute();
  return { table: spec.name, status: 'imported', rows: rows.length };
}

/**
 * Chép mọi bảng lõi chưa chép. dryRun: chạy hết kể cả đối soát rồi cuộn lại.
 * Ném lỗi nếu đối soát lệch hoặc Postgres đã có dữ liệu lạ — người gọi (khởi động server) phải dừng.
 */
export async function importCoreFromSqlite(sqlite: LegacySqlite, pg: CorePg, opts: { dryRun?: boolean } = {}): Promise<ImportReport[]> {
  const ROLLBACK = Symbol('dry-run');
  let out: ImportReport[] = [];
  try {
    await pg.transaction().execute(async (trx) => {
      out = [];
      for (const spec of CORE_IMPORT_TABLES) out.push(await importTable(trx, sqlite, spec));
      if (opts.dryRun) throw ROLLBACK;
    });
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
  return out;
}

// ---------- Mọi bảng còn lại của AIOS (bỏ SQLite toàn bộ) ----------
// Danh sách bảng/cột lấy từ pg/compat/registry.ts (sinh cùng migration 0004). Bảng không có khoá số nguyên giữ thứ tự
// thêm vào bằng cột rowid (chép từ rowid SQLite). Khoá ngoại tạm hoãn tới cuối transaction nên thứ tự bảng không quan trọng.

const pgTypes = async (trx: Transaction<CoreDatabase>, table: string): Promise<Map<string, string>> =>
  new Map(
    (await sql<{ column_name: string; data_type: string }>`SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ${table}`.execute(trx)).rows.map(
      (r) => [r.column_name, r.data_type],
    ),
  );

/** Giá trị SQLite → kiểu cột Postgres (SQLite cho lưu số trong cột text và ngược lại). */
function coerce(v: unknown, type: string | undefined): unknown {
  if (v === null || v === undefined) return null;
  if (typeof v === 'bigint') v = Number(v);
  if (type === 'text') return v instanceof Uint8Array ? Buffer.from(v).toString('utf8') : String(v);
  if (v instanceof Uint8Array && !Buffer.isBuffer(v)) return Buffer.from(v);
  if ((type === 'bigint' || type === 'double precision') && typeof v === 'string') {
    const n = Number(v);
    if (v.trim() === '' || !Number.isFinite(n)) throw new Error(`giá trị "${v.slice(0, 40)}" không phải số`);
    return n;
  }
  return v;
}

const normAll = (cols: string[], r: Row): string =>
  JSON.stringify(cols.map((c) => {
    const v = r[c];
    return v instanceof Uint8Array ? `b64:${Buffer.from(v).toString('base64')}` : v === undefined ? null : v;
  }));

/** Hàng mặc định của migration Postgres (0006_seed_rows) — xoá trước khi chép bảng đó từ SQLite. */
const SEED_ROWS: Record<string, string> = { dream_channels: "id = '_manual'" };

async function importAnyTable(trx: Transaction<CoreDatabase>, sqlite: LegacySqlite, name: string, info: TableInfo): Promise<ImportReport> {
  const done = await trx.selectFrom('aios_sqlite_import').select('rows').where('tbl', '=', name).executeTakeFirst();
  if (done) return { table: name, status: 'already', rows: Number(done.rows) };
  if (!sqliteHas(sqlite, name)) {
    await trx.insertInto('aios_sqlite_import').values({ tbl: name, rows: 0 }).execute();
    return { table: name, status: 'missing_in_sqlite', rows: 0 };
  }
  // Hàng mặc định do migration Postgres thêm (SQLite cũ cũng có): xoá để chép bản của SQLite.
  if (SEED_ROWS[name]) await sql.raw(`DELETE FROM "${name}" WHERE ${SEED_ROWS[name]}`).execute(trx);
  const existing = await sql<{ n: number }>`SELECT count(*)::int AS n FROM ${sql.table(name)}`.execute(trx);
  if (existing.rows[0]!.n > 0) throw new Error(`Bảng ${name} trên Postgres đã có ${existing.rows[0]!.n} hàng nhưng chưa ghi dấu chép từ SQLite. Dừng để không trộn dữ liệu.`);

  const sqliteCols = new Set((sqlite.prepare(`SELECT name FROM pragma_table_info(?)`).all(name) as { name: string }[]).map((r) => r.name));
  const types = await pgTypes(trx, name);
  // Cột có ở cả hai bên; cột Postgres mới (không có ở SQLite) để giá trị mặc định.
  const cols = info.cols.filter((c) => sqliteCols.has(c));
  const key = info.intpk ? info.pk[0]! : 'rowid';
  const all = info.intpk ? cols : [...cols, 'rowid'];
  const src = sqlite.prepare(`SELECT ${cols.map((c) => `"${c}"`).join(', ')}${info.intpk ? '' : ', rowid AS "rowid"'} FROM "${name}" ORDER BY ${info.intpk ? `"${key}"` : 'rowid'}`).all() as Row[];
  const rows = src.map((r, i) => {
    const out: Row = {};
    for (const c of all) {
      try {
        out[c] = c === 'rowid' ? Number(r[c]) : coerce(r[c], types.get(c));
      } catch (e) {
        throw new Error(`Bảng ${name}, hàng ${i + 1}, cột ${c}: ${(e as Error).message}`);
      }
    }
    return out;
  });
  for (let i = 0; i < rows.length; i += 200) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await trx.insertInto(name as any).values(rows.slice(i, i + 200) as any).execute();
  }
  // Đẩy sequence của cột identity lên quá giá trị lớn nhất (id mới nối tiếp id cũ).
  const idCol = info.intpk ? key : 'rowid';
  await sql`SELECT setval(pg_get_serial_sequence(${name}, ${idCol}), GREATEST((SELECT COALESCE(MAX(${sql.ref(idCol)}), 0) FROM ${sql.table(name)}), 1), (SELECT COUNT(*) > 0 FROM ${sql.table(name)}))`.execute(trx);
  // Đối soát từng hàng.
  const back = (await sql<Row>`SELECT ${sql.join(all.map((c) => sql.ref(c)))} FROM ${sql.table(name)} ORDER BY ${sql.ref(key)}`.execute(trx)).rows;
  if (back.length !== rows.length) throw new Error(`Đối soát ${name}: SQLite ${rows.length} hàng, Postgres ${back.length} hàng.`);
  const want = new Map(rows.map((r) => [String(r[key]), normAll(all, r)]));
  for (const r of back) {
    if (want.get(String(r[key])) !== normAll(all, r)) throw new Error(`Đối soát ${name}: hàng ${String(r[key])} khác SQLite.`);
  }
  await trx.insertInto('aios_sqlite_import').values({ tbl: name, rows: rows.length }).execute();
  return { table: name, status: 'imported', rows: rows.length };
}

/**
 * Chép mọi bảng module (CRM, chăm sóc, Zalo, marketing, kế toán, Brain, Dream…) chưa chép, trong MỘT transaction.
 * dryRun: chạy hết kể cả đối soát rồi cuộn lại. Lệch → ném lỗi, không ghi gì.
 */
export async function importAllFromSqlite(sqlite: LegacySqlite, pg: CorePg, opts: { dryRun?: boolean; tables?: string[] } = {}): Promise<ImportReport[]> {
  const ROLLBACK = Symbol('dry-run');
  let out: ImportReport[] = [];
  const names = (opts.tables ?? Object.keys(TABLES)).filter((t) => TABLES[t]);
  try {
    await pg.transaction().execute(async (trx) => {
      out = [];
      await sql`SET CONSTRAINTS ALL DEFERRED`.execute(trx);
      for (const name of names) out.push(await importAnyTable(trx, sqlite, name, TABLES[name]!));
      if (opts.dryRun) throw ROLLBACK;
    });
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
  return out;
}
