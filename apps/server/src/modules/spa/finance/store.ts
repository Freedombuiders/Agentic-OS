// Lenxy SMP — store của lát cắt Thu chi & báo cáo: route gọi store, không gọi truy vấn trực tiếp.
// Khuôn chung ở db/bind.ts; xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7.
// - pgFinanceStore:     pg.ts, cùng hợp đồng trên Postgres.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { financePgImpl } from './pg.js';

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

export type FinanceOps = typeof financePgImpl;
export type SpaFinanceStore = StoreOf<FinanceOps>;

export const pgFinanceStore = (pg: SpaPg): SpaFinanceStore => bindPg(financePgImpl, pg);
