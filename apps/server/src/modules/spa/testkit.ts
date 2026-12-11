// Dựng backend spa cho test: Postgres trong tiến trình (PGlite), chung CSDL với phần lõi AIOS như máy thật.
//
//   describe.each(SPA_BACKENDS)('… — %s', (_n, make) => { let b: SpaTestBackend; beforeEach(async () => { b = await make(); }) … })
//
// Seed/kiểm dữ liệu qua b.insert / b.rows / b.one không viết SQL riêng cho từng backend.
// Postgres thật nhiều kết nối: db/testkit.ts createRealPgSpaDb (cần SPA_TEST_PG_URL).
import type { AiosDb } from '../../db.js';
import { Hono } from 'hono';
import { sql } from 'kysely';
import { openDb } from '../../db.js';
import type { ServerContext } from '../../context.js';
import type { SpaPg } from './db/pg.js';
import { pgSpaStores, type SpaStores } from './stores.js';

type Row = Record<string, unknown>;

export interface SpaTestBackend {
  name: 'postgres';
  ctx: ServerContext;
  stores: SpaStores;
  /** CSDL chính (AiosDb), cùng Postgres với spa. */
  sqlite: AiosDb;
  pg: SpaPg;
  /** Chèn một hàng vào bảng spa của backend đang thử. */
  insert(table: string, row: Row): Promise<void>;
  /** Đọc mọi hàng khớp điều kiện bằng (cột = giá trị). Boolean của SQLite trả về 0/1 như cũ. */
  rows(table: string, where?: Row, orderBy?: string): Promise<Row[]>;
  one(table: string, where: Row): Promise<Row | undefined>;
  /** Hono app gắn actor có đủ quyền `perms` (null = chưa đăng nhập), mount route của lát cắt. */
  app(mount: (a: Hono) => void, perms: string[] | null, staffId?: string): Hono;
  close(): Promise<void>;
}

function testApp(mount: (a: Hono) => void, perms: string[] | null, staffId = 'st_test'): Hono {
  const a = new Hono();
  a.use('*', async (c, next) => {
    if (perms) c.set('actor' as never, { staffId, id: staffId, perms: new Set(perms) } as never);
    await next();
  });
  mount(a);
  return a;
}

export async function makePgliteBackend(): Promise<SpaTestBackend> {
  // Một CSDL như máy thật: bảng spa + bảng lõi AIOS chung một Postgres (PGlite).
  const db = openDb(':memory:');
  const pg = db.kysely as SpaPg;
  const stores = pgSpaStores(pg);
  return {
    name: 'postgres',
    ctx: { db, dataDir: '', log: () => {}, spa: stores },
    stores,
    sqlite: db,
    pg,
    async insert(table, row) {
      const keys = Object.keys(row);
      const vals = keys.map((k) => {
        const v = row[k];
        return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
      });
      await sql`INSERT INTO ${sql.table(table)} (${sql.join(keys.map((k) => sql.ref(k)))}) VALUES (${sql.join(vals)})`.execute(pg);
    },
    async rows(table, w = {}, orderBy) {
      const keys = Object.keys(w);
      const cond = keys.length ? sql`WHERE ${sql.join(keys.map((k) => sql`${sql.ref(k)} = ${w[k]}`), sql` AND `)}` : sql``;
      const ord = orderBy ? sql`ORDER BY ${sql.raw(orderBy)}` : sql``;
      return (await sql<Row>`SELECT * FROM ${sql.table(table)} ${cond} ${ord}`.execute(pg)).rows;
    },
    async one(table, w) {
      return (await (this as SpaTestBackend).rows(table, w))[0];
    },
    app: testApp,
    async close() {
      await db.close();
    },
  };
}

/** Dùng với describe.each. Spa trên SQLite đã bỏ (bỏ SQLite giai đoạn 1): chỉ còn Postgres (PGlite). */
export const SPA_BACKENDS: ReadonlyArray<readonly [string, () => Promise<SpaTestBackend>]> = [['postgres (PGlite)', makePgliteBackend]];

/** Nhân viên mẫu cho test (cột tối thiểu, chạy được trên cả hai backend). */
export async function seedStaff(b: SpaTestBackend, id = 'st_test', code = 'NV-09001', name = 'Nhân viên test'): Promise<void> {
  await b.insert('spa_staff', { id, code, full_name: name, phone: '0900000000', email: `${id}@lenxy.test`, joined_at: '2026-01-01' });
}
