// Lenxy SMP — store kho: route gọi qua đây, không gọi truy vấn trực tiếp.
// - pgStockStore:     pg.ts (Postgres) cùng hợp đồng — test/staging.
// Hai bản qua chung bộ test hợp đồng ở store.test.ts. Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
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
export type StockOps = typeof stockPgImpl;
export type SpaStockStore = StoreOf<StockOps>;

export const pgStockStore = (pg: SpaPg): SpaStockStore => bindPg(stockPgImpl, pg);
