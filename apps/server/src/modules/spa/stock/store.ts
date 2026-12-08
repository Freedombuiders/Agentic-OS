// Lenxy SMP — store kho: route gọi qua đây, không gọi repo SQLite trực tiếp.
//   - legacyStockStore: bọc repo.ts (SQLite) — production dùng bản này đến ngày cắt chuyển.
//   - pgStockStore:     pg.ts (Postgres) cùng hợp đồng — test/staging.
// Hai bản qua chung bộ test hợp đồng ở store.test.ts. Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7.
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import * as repo from './repo.js';
import { stockPgImpl } from './pg.js';

export const STOCK_OPS = [
  'listWarehouses',
  'getWarehouse',
  'listStock',
  'listDocs',
  'getDoc',
  'createDoc',
  'postDoc',
  'voidDoc',
  'listMoves',
  'checkStockInvariant',
  'consumeForService',
  'currentQty',
] as const;
export type StockOps = Pick<typeof repo, (typeof STOCK_OPS)[number]>;
export type SpaStockStore = StoreOf<StockOps>;

export const legacyStockStore = (db: Database.Database): SpaStockStore => bindLegacy(pickFns(repo, STOCK_OPS), db);
export const pgStockStore = (pg: SpaPg): SpaStockStore => bindPg<StockOps>(stockPgImpl, pg);
