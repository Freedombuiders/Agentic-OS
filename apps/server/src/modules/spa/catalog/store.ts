// Lenxy SMP — store của lát cắt Catalog: route gọi store, không gọi truy vấn trực tiếp.
// Khuôn chung ở db/bind.ts; xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7.
// - pgCatalogStore:     pg.ts, cùng hợp đồng trên Postgres.
// Hai bản qua chung bộ test hợp đồng ở store.test.ts. Mã DV-/SP- sinh bên trong createService/createProduct.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { catalogPgImpl } from './pg.js';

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

export type CatalogOps = typeof catalogPgImpl;
export type SpaCatalogStore = StoreOf<CatalogOps>;

export const pgCatalogStore = (pg: SpaPg): SpaCatalogStore => bindPg(catalogPgImpl, pg);
