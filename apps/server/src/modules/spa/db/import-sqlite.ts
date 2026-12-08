// Chép dữ liệu spa từ SQLite (AIOS) sang Postgres cho ngày cắt chuyển (docs/lenxy-smp/11-backend-postgres-s3.md mục 7, bước 4).
//
//   npm run spa:db -- import <file-sqlite> [postgres-url] [--replace] [--dry-run]
//
// Cách làm (một transaction, lỗi ở đâu cũng cuộn lại hết):
//   1. Danh sách bảng TƯỜNG MINH = mọi bảng spa_* / ba_* có trên Postgres (trừ bảng migration). Thiếu bảng hoặc thừa cột bên
//      SQLite → dừng (không để mất dữ liệu âm thầm). Cột chỉ Postgres có (vd `ord`) để mặc định.
//   2. Xoá dữ liệu đích (seed của migration) rồi chép từng bảng theo rowid — cột `ord` (identity) vì thế giữ thứ tự chèn cũ.
//      Bộ đếm spa_seq chép nguyên (SQLite là nguồn đúng).
//   3. Đổi kiểu theo cột Postgres: 0/1 → boolean; chuỗi giờ SQLite `datetime('now')` (UTC, không offset) → UTC;
//      ISO không offset → giờ VN; JSON text → jsonb; tiền phải là số nguyên.
//   4. Đối soát TRONG transaction: so từng hàng của từng bảng (theo khoá chính) giữa SQLite và Postgres sau khi chuẩn hoá,
//      kiểm mọi khoá ngoại không mồ côi, chạy bất biến tiền/thẻ/kho. Lệch → cuộn lại, báo chi tiết.
// Đích đã có dữ liệu nghiệp vụ (khách/đơn) thì từ chối, trừ khi --replace (ghi đè toàn bộ).
import Database from 'better-sqlite3';
import { sql, type Kysely } from 'kysely';
import { spaCheckInvariants } from '../order/invariants.js';
import { checkStockInvariant as sqliteStockInvariant } from '../stock/repo.js';
import { spaCheckInvariants as pgInvariants } from '../order/pg.js';
import { checkStockInvariant as pgStockInvariant } from '../stock/pg.js';
import { toIsoVn } from './codec.js';
import type { SpaPg, SpaPgTrx } from './pg.js';

type Row = Record<string, unknown>;
type Col = { name: string; type: string; nullable: boolean; identity: boolean; hasDefault: boolean };
type Table = { name: string; cols: Col[]; pk: string[] };
type Fk = { name: string; table: string; cols: string[]; ref: string; refCols: string[] };

export interface ImportReport {
  tables: { name: string; rows: number }[];
  warnings: string[];
  checks: string[];
  dryRun: boolean;
}

export class SpaImportError extends Error {
  constructor(message: string, readonly problems: string[] = []) {
    super(problems.length ? `${message}\n  - ${problems.slice(0, 50).join('\n  - ')}${problems.length > 50 ? `\n  … và ${problems.length - 50} lỗi khác` : ''}` : message);
  }
}

class DryRunRollback extends Error {}

// ---------- đổi kiểu ----------

const SQLITE_UTC = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/;
const ISO_NO_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
const HAS_TZ = /(Z|[+-]\d{2}:?\d{2})$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** Giá trị SQLite → thời điểm ISO có múi giờ (Postgres hiểu không mơ hồ). */
export function sqliteTimestamp(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return new Date(v > 1e11 ? v : v * 1000).toISOString();
  const s = String(v).trim();
  if (SQLITE_UTC.test(s)) return `${s.replace(' ', 'T')}Z`; // datetime('now') của SQLite là giờ UTC
  if (ISO_NO_TZ.test(s)) return `${s}+07:00`; // app ghi giờ VN
  if (YMD.test(s)) return `${s}T00:00:00+07:00`;
  if (HAS_TZ.test(s) && !Number.isNaN(Date.parse(s))) return s;
  throw new Error(`thời điểm không đọc được: ${JSON.stringify(v)}`);
}

export function sqliteDate(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  if (YMD.test(s)) return s;
  const ts = sqliteTimestamp(s);
  return ts ? toIsoVn(new Date(ts)).slice(0, 10) : null;
}

function convert(v: unknown, col: Col): unknown {
  if (v === null || v === undefined) return null;
  switch (col.type) {
    case 'boolean':
      if (typeof v === 'string') return v === '1' || v.toLowerCase() === 'true';
      return Number(v) !== 0;
    case 'timestamp with time zone':
      return sqliteTimestamp(v);
    case 'date':
      return sqliteDate(v);
    case 'jsonb': {
      if (typeof v !== 'string') return JSON.stringify(v);
      if (v === '') return null;
      JSON.parse(v); // ném nếu hỏng
      return v;
    }
    case 'bigint':
    case 'integer':
    case 'smallint': {
      const n = typeof v === 'bigint' ? Number(v) : Number(v);
      if (!Number.isSafeInteger(n)) throw new Error(`cần số nguyên, gặp ${JSON.stringify(v)}`);
      return n;
    }
    case 'double precision':
    case 'numeric':
    case 'real': {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`cần số, gặp ${JSON.stringify(v)}`);
      return n;
    }
    default:
      return typeof v === 'string' ? v : typeof v === 'object' ? JSON.stringify(v) : String(v);
  }
}

/** Chuẩn hoá một giá trị để so hai bên (đã đổi kiểu bên SQLite, đọc lại bên Postgres). */
function norm(v: unknown, col: Col): string {
  if (v === null || v === undefined) return '∅';
  switch (col.type) {
    case 'boolean':
      return v ? '1' : '0';
    case 'timestamp with time zone':
      return String(typeof v === 'number' ? v : Date.parse(String(v)));
    case 'jsonb':
      return canon(typeof v === 'string' ? JSON.parse(v) : v);
    case 'bigint':
    case 'integer':
    case 'smallint':
    case 'double precision':
    case 'numeric':
    case 'real':
      return String(Number(v));
    default:
      return String(v);
  }
}

function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as Row)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canon((v as Row)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

// ---------- đọc cấu trúc Postgres ----------

async function pgTables(x: Kysely<any>): Promise<Table[]> {
  const cols = (
    await sql<{ table_name: string; column_name: string; data_type: string; is_nullable: string; is_identity: string; column_default: string | null }>`
      SELECT table_name, column_name, data_type, is_nullable, is_identity, column_default
        FROM information_schema.columns
       WHERE table_schema = current_schema()
         AND (table_name LIKE 'spa\\_%' OR table_name LIKE 'ba\\_%') AND table_name NOT LIKE 'spa\\_kysely\\_migration%'
       ORDER BY table_name, ordinal_position`.execute(x)
  ).rows;
  const pks = (
    await sql<{ table_name: string; column_name: string }>`
      SELECT tc.table_name, kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
       WHERE tc.table_schema = current_schema() AND tc.constraint_type = 'PRIMARY KEY'
       ORDER BY tc.table_name, kcu.ordinal_position`.execute(x)
  ).rows;
  const map = new Map<string, Table>();
  for (const c of cols) {
    const t = map.get(c.table_name) ?? { name: c.table_name, cols: [], pk: [] };
    t.cols.push({
      name: c.column_name,
      type: c.data_type,
      nullable: c.is_nullable === 'YES',
      identity: c.is_identity === 'YES',
      hasDefault: c.column_default !== null || c.is_identity === 'YES',
    });
    map.set(c.table_name, t);
  }
  for (const p of pks) map.get(p.table_name)?.pk.push(p.column_name);
  return [...map.values()];
}

async function pgForeignKeys(x: Kysely<any>): Promise<Fk[]> {
  const rows = (
    await sql<{ conname: string; tbl: string; cols: string[]; ref: string; refcols: string[] }>`
      SELECT c.conname, t.relname AS tbl, r.relname AS ref,
             ARRAY(SELECT a.attname FROM unnest(c.conkey) WITH ORDINALITY k(n, i)
                    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.n ORDER BY k.i)::text[] AS cols,
             ARRAY(SELECT a.attname FROM unnest(c.confkey) WITH ORDINALITY k(n, i)
                    JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.n ORDER BY k.i)::text[] AS refcols
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_class r ON r.oid = c.confrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE c.contype = 'f' AND n.nspname = current_schema()`.execute(x)
  ).rows;
  return rows.map((r) => ({ name: r.conname, table: r.tbl, cols: r.cols, ref: r.ref, refCols: r.refcols }));
}

/** Thứ tự chép: bảng được tham chiếu trước (bỏ qua tự tham chiếu; vòng thì giữ thứ tự tên). */
function topoOrder(tables: Table[], fks: Fk[]): Table[] {
  const names = new Set(tables.map((t) => t.name));
  const deps = new Map(tables.map((t) => [t.name, new Set<string>()]));
  for (const f of fks) if (f.table !== f.ref && names.has(f.ref) && names.has(f.table)) deps.get(f.table)!.add(f.ref);
  const out: Table[] = [];
  const done = new Set<string>();
  const byName = new Map(tables.map((t) => [t.name, t]));
  const sorted = [...names].sort();
  while (out.length < tables.length) {
    const next = sorted.find((n) => !done.has(n) && [...deps.get(n)!].every((d) => done.has(d)))
      ?? sorted.find((n) => !done.has(n))!;
    done.add(next);
    out.push(byName.get(next)!);
  }
  return out;
}

// ---------- chép ----------

const BUSINESS_TABLES = ['spa_customer', 'spa_order', 'spa_payment', 'spa_card'];

export async function importSqliteToPg(
  sqlitePath: string,
  pg: SpaPg,
  opts: { replace?: boolean; dryRun?: boolean; log?: (m: string) => void } = {},
): Promise<ImportReport> {
  const log = opts.log ?? (() => {});
  const src = new Database(sqlitePath, { readonly: true, fileMustExist: true });
  src.defaultSafeIntegers(false);
  const report: ImportReport = { tables: [], warnings: [], checks: [], dryRun: !!opts.dryRun };
  try {
    const srcTables = new Set(
      (src.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name),
    );
    const tables = await pgTables(pg);
    const fks = await pgForeignKeys(pg);
    const problems: string[] = [];
    for (const t of tables) if (!srcTables.has(t.name)) problems.push(`SQLite thiếu bảng ${t.name}`);
    for (const s of srcTables) {
      if ((s.startsWith('spa_') || s.startsWith('ba_')) && !tables.some((t) => t.name === s)) {
        problems.push(`Postgres không có bảng ${s} (dữ liệu sẽ mất) — thêm vào migration Postgres trước`);
      }
    }
    // Cột: SQLite có mà Postgres không → dừng; Postgres có mà SQLite không → để mặc định (phải có default hoặc cho NULL).
    const srcCols = new Map<string, string[]>();
    for (const t of tables) {
      if (!srcTables.has(t.name)) continue;
      const sc = (src.prepare(`PRAGMA table_info("${t.name}")`).all() as { name: string }[]).map((c) => c.name);
      srcCols.set(t.name, sc);
      for (const c of sc) if (!t.cols.some((pc) => pc.name === c)) problems.push(`${t.name}.${c} có ở SQLite, Postgres không có`);
      for (const pc of t.cols) {
        if (sc.includes(pc.name)) continue;
        if (!pc.hasDefault && !pc.nullable) problems.push(`${t.name}.${pc.name} bắt buộc trên Postgres nhưng SQLite không có`);
        else if (!pc.identity) report.warnings.push(`${t.name}.${pc.name}: chỉ Postgres có, để mặc định`);
      }
    }
    if (problems.length) throw new SpaImportError('Cấu trúc hai bên không khớp, chưa chép gì.', problems);

    const ordered = topoOrder(tables, fks);
    const superuser = (await sql<{ s: boolean }>`SELECT rolsuper AS s FROM pg_roles WHERE rolname = current_user`.execute(pg)).rows[0]?.s;

    try {
      await pg.transaction().execute(async (trx) => {
        if (!opts.replace) {
          for (const b of BUSINESS_TABLES) {
            const n = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM ${sql.table(b)}`.execute(trx)).rows[0]!.n;
            if (n > 0) throw new SpaImportError(`Postgres đích đã có dữ liệu (${b}: ${n} hàng). Chạy lại với --replace để ghi đè toàn bộ.`);
          }
        }
        // Chép theo thứ tự phụ thuộc; superuser thì tạm bỏ kiểm FK trong transaction (tự tham chiếu), kiểm lại đầy đủ ở bước 4.
        if (superuser) await sql`SET LOCAL session_replication_role = replica`.execute(trx);
        await sql.raw(`TRUNCATE ${ordered.map((t) => `"${t.name}"`).join(', ')} RESTART IDENTITY CASCADE`).execute(trx);

        for (const t of ordered) {
          const sc = srcCols.get(t.name)!;
          const cols = t.cols.filter((c) => sc.includes(c.name));
          const rows = selectAll(src, t.name, cols.map((c) => c.name));
          const converted = rows.map((r, i) => {
            const o: Row = {};
            for (const c of cols) {
              try {
                o[c.name] = convert(r[c.name], c);
              } catch (e) {
                throw new SpaImportError(`${t.name} hàng ${i + 1}, cột ${c.name}: ${(e as Error).message}`);
              }
            }
            return o;
          });
          for (let i = 0; i < converted.length; i += 200) {
            await (trx as Kysely<any>).insertInto(t.name).values(converted.slice(i, i + 200)).execute();
          }
          report.tables.push({ name: t.name, rows: converted.length });
          if (converted.length) log(`  ${t.name}: ${converted.length}`);
        }
        if (superuser) await sql`SET LOCAL session_replication_role = origin`.execute(trx);

        await reconcile(src, trx, ordered, srcCols, fks, report);
        if (opts.dryRun) throw new DryRunRollback();
      });
    } catch (e) {
      if (!(e instanceof DryRunRollback)) throw e;
    }
    return report;
  } finally {
    src.close();
  }
}

function selectAll(src: Database.Database, table: string, cols: string[]): Row[] {
  const list = cols.map((c) => `"${c}"`).join(', ');
  try {
    return src.prepare(`SELECT ${list} FROM "${table}" ORDER BY rowid`).all() as Row[];
  } catch {
    return src.prepare(`SELECT ${list} FROM "${table}"`).all() as Row[]; // bảng WITHOUT ROWID
  }
}

// ---------- đối soát ----------

async function reconcile(
  src: Database.Database,
  x: SpaPgTrx,
  tables: Table[],
  srcCols: Map<string, string[]>,
  fks: Fk[],
  report: ImportReport,
): Promise<void> {
  const problems: string[] = [];
  // (a) từng hàng, từng cột chung
  for (const t of tables) {
    const sc = srcCols.get(t.name)!;
    const cols = t.cols.filter((c) => sc.includes(c.name));
    const key = t.pk.length ? t.pk : cols.map((c) => c.name);
    const sig = (r: Row, fromSqlite: boolean) =>
      cols.map((c) => norm(fromSqlite ? convert(r[c.name], c) : r[c.name], c)).join('\u0001');
    const keyOf = (r: Row, fromSqlite: boolean) =>
      key.map((k) => norm(fromSqlite ? convert(r[k], cols.find((c) => c.name === k)!) : r[k], cols.find((c) => c.name === k)!)).join('\u0001');
    const a = selectAll(src, t.name, cols.map((c) => c.name));
    // Thời điểm đọc dạng epoch mili-giây: parser của app cắt tới giây, đối soát phải thấy cả phần mili-giây.
    const select = cols.map((c) =>
      c.type === 'timestamp with time zone'
        ? sql`round(extract(epoch from ${sql.ref(c.name)}) * 1000)::float8 AS ${sql.ref(c.name)}`
        : sql.ref(c.name),
    );
    const b = (await sql<Row>`SELECT ${sql.join(select)} FROM ${sql.table(t.name)}`.execute(x)).rows;
    if (a.length !== b.length) {
      problems.push(`${t.name}: SQLite ${a.length} hàng, Postgres ${b.length} hàng`);
      continue;
    }
    const want = new Map<string, string[]>();
    for (const r of a) {
      const k = keyOf(r, true);
      want.set(k, [...(want.get(k) ?? []), sig(r, true)]);
    }
    let diff = 0;
    for (const r of b) {
      const k = keyOf(r, false);
      const list = want.get(k);
      const s = sig(r, false);
      const at = list?.indexOf(s) ?? -1;
      if (!list || at < 0) {
        if (diff++ < 3) problems.push(`${t.name}: hàng khoá ${k.replaceAll('\u0001', '|')} lệch giá trị`);
        continue;
      }
      list.splice(at, 1);
    }
    if (diff > 3) problems.push(`${t.name}: … tổng ${diff} hàng lệch`);
  }
  report.checks.push(`so từng hàng ${tables.length} bảng`);

  // (b) khoá ngoại không mồ côi (lúc chép đã tạm tắt kiểm FK)
  for (const f of fks) {
    const on = sql.join(
      f.cols.map((c, i) => sql`r.${sql.ref(f.refCols[i]!)} = t.${sql.ref(c)}`),
      sql` AND `,
    );
    const notNull = sql.join(f.cols.map((c) => sql`t.${sql.ref(c)} IS NOT NULL`), sql` AND `);
    const n = (
      await sql<{ n: number }>`SELECT count(*)::int AS n FROM ${sql.table(f.table)} t
        WHERE ${notNull} AND NOT EXISTS (SELECT 1 FROM ${sql.table(f.ref)} r WHERE ${on})`.execute(x)
    ).rows[0]!.n;
    if (n) problems.push(`${f.table}(${f.cols.join(',')}) → ${f.ref}: ${n} hàng mồ côi (${f.name})`);
  }
  report.checks.push(`kiểm ${fks.length} khoá ngoại`);

  // (c) bất biến nghiệp vụ (tiền đơn, thẻ, kho): Postgres không được có vi phạm nào mà SQLite nguồn không có.
  //     Dữ liệu cũ đã lệch sẵn thì vẫn lệch y như vậy (báo trong checks), không tự sửa lúc chép.
  const vKey = (v: { rule: number; entity: string; entityId: string }) => `${v.rule}:${v.entity}:${v.entityId}`;
  const before = new Set(spaCheckInvariants(src).violations.map(vKey));
  const after = (await pgInvariants(x)).violations;
  const fresh = after.filter((v) => !before.has(vKey(v)));
  if (fresh.length) problems.push(`bất biến đơn/tiền: ${fresh.length} vi phạm mới — ${JSON.stringify(fresh.slice(0, 3))}`);
  if (after.length) report.checks.push(`bất biến đơn/tiền: ${after.length} vi phạm có sẵn từ SQLite (giữ nguyên)`);
  const sKey = (r: { warehouse_id: string; product_id: string }) => `${r.warehouse_id}:${r.product_id}`;
  const stockBefore = new Set(sqliteStockInvariant(src).map(sKey));
  const stockAfter = await pgStockInvariant(x);
  const stockFresh = stockAfter.filter((r) => !stockBefore.has(sKey(r)));
  if (stockFresh.length) problems.push(`bất biến kho: ${stockFresh.length} lệch mới — ${JSON.stringify(stockFresh.slice(0, 3))}`);
  report.checks.push('bất biến đơn/tiền và kho');

  if (problems.length) throw new SpaImportError('Đối soát không khớp, đã cuộn lại.', problems);
}
