// Lenxy SMP — store của lát cắt Thu chi & báo cáo: route gọi store, không gọi repo SQLite trực tiếp.
// Khuôn chung ở db/bind.ts; xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7.
//   - legacyFinanceStore: bọc repo.ts (SQLite). Production dùng bản này đến ngày cắt chuyển.
//   - pgFinanceStore:     pg.ts, cùng hợp đồng trên Postgres.
// Hai bản qua chung bộ test hợp đồng ở store.test.ts.
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { financePgImpl } from './pg.js';
import * as repo from './repo.js';

export const FINANCE_OPS = [
  'listCategories',
  'listCash',
  'createCash',
  'getCash',
  'revenueReport',
  'monthlySeries',
  'debtReport',
  'serviceReport',
  'productReport',
  'commissionReport',
  'customerReport',
  'sourceReport',
  'cardReport',
] as const;

export type FinanceOps = Pick<typeof repo, (typeof FINANCE_OPS)[number]>;
export type SpaFinanceStore = StoreOf<FinanceOps>;

export const legacyFinanceStore = (db: Database.Database): SpaFinanceStore => bindLegacy(pickFns(repo, FINANCE_OPS), db);
export const pgFinanceStore = (pg: SpaPg): SpaFinanceStore => bindPg<FinanceOps>(financePgImpl, pg);
