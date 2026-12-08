// Lenxy SMP — store của lát cắt Catalog: route gọi store, không gọi repo SQLite trực tiếp.
// Khuôn chung ở db/bind.ts; xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7.
//   - legacyCatalogStore: bọc repo.ts (SQLite). Production dùng bản này đến ngày cắt chuyển.
//   - pgCatalogStore:     pg.ts, cùng hợp đồng trên Postgres.
// Hai bản qua chung bộ test hợp đồng ở store.test.ts. Mã DV-/SP- sinh bên trong createService/createProduct.
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { catalogPgImpl } from './pg.js';
import * as repo from './repo.js';

export const CATALOG_OPS = [
  'serviceSummary',
  'listServices',
  'getService',
  'createService',
  'updateService',
  'listConsumables',
  'putConsumables',
  'listCommission',
  'putCommission',
  'productSummary',
  'listProducts',
  'getProduct',
  'productCost',
  'createProduct',
  'updateProduct',
  'listTerms',
  'createTerm',
  'updateTerm',
  'deleteTerm',
] as const;

export type CatalogOps = Pick<typeof repo, (typeof CATALOG_OPS)[number]>;
export type SpaCatalogStore = StoreOf<CatalogOps>;

export const legacyCatalogStore = (db: Database.Database): SpaCatalogStore => bindLegacy(pickFns(repo, CATALOG_OPS), db);
export const pgCatalogStore = (pg: SpaPg): SpaCatalogStore => bindPg<CatalogOps>(catalogPgImpl, pg);
