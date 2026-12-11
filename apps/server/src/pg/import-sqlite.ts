// Chép dữ liệu bảng lõi từ SQLite cũ (data/aios.db) sang Postgres lõi — mỗi bảng đúng MỘT lần.
//
// - Chạy lúc server khởi động (pg/runtime.ts) và bằng lệnh tay `npm run db:core -- import [--dry-run]`.
// - Mỗi bảng: chép hết hàng → đọc lại từ Postgres và so TỪNG hàng với SQLite → ghi dấu vào aios_sqlite_import.
//   Tất cả trong MỘT transaction: lệch một hàng là cuộn lại toàn bộ, server không khởi động (không chạy nửa vời).
// - Bảng đã có dấu thì bỏ qua (dữ liệu Postgres là bản thật từ đó). Bảng Postgres đã có hàng mà chưa có dấu
//   (ai đó ghi tay) → dừng, không trộn.
// - KHÔNG xoá hay sửa gì ở SQLite: file cũ giữ nguyên làm bản đối chiếu.
import type Database from 'better-sqlite3';
import { sql, type Transaction } from 'kysely';
import type { CorePg } from './core.js';
import type { CoreDatabase } from './schema.js';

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

const sqliteHas = (db: Database.Database, t: string) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);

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

async function importTable(trx: Transaction<CoreDatabase>, sqlite: Database.Database, spec: TableSpec): Promise<ImportReport> {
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
export async function importCoreFromSqlite(sqlite: Database.Database, pg: CorePg, opts: { dryRun?: boolean } = {}): Promise<ImportReport[]> {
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
