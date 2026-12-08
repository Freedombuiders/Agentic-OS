// Lenxy SMP — store thẻ liệu trình / gói / ví trả trước: route gọi qua đây, không gọi repo SQLite trực tiếp.
//   - legacyCardStore: bọc repo.ts (SQLite) — production dùng bản này đến ngày cắt chuyển.
//   - pgCardStore:     pg.ts (Postgres) cùng hợp đồng — test/staging.
// Hai bản qua chung bộ test hợp đồng ở store.test.ts. Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7.
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import * as repo from './repo.js';
import { cardPgImpl } from './pg.js';

export const CARD_OPS = [
  'resolveActor',
  'listPackages',
  'getPackage',
  'createPackage',
  'updatePackage',
  'issueCardsForOrder',
  'getCard',
  'listCards',
  'cardItems',
  'cardUsages',
  'cardDetail',
  'useCard',
  'markCardExpiredIfDue',
  'voidUsage',
  'extendCard',
  'revokeCard',
  'unusedValue',
  'listPrepaidValues',
  'createPrepaidValue',
  'updatePrepaidValue',
  'listPrepaidCards',
  'getPrepaidCard',
  'sellPrepaidCard',
  'prepaidTxns',
  // spendPrepaid / creditPrepaid KHÔNG là op của store: tiêu/cộng ví chỉ đi qua phiếu thu của lát đơn hàng (mục 6.2).
  'markPrepaidExpiredIfDue',
] as const;
export type CardOps = Pick<typeof repo, (typeof CARD_OPS)[number]>;
export type SpaCardStore = StoreOf<CardOps>;

export const legacyCardStore = (db: Database.Database): SpaCardStore => bindLegacy(pickFns(repo, CARD_OPS), db);
export const pgCardStore = (pg: SpaPg): SpaCardStore => bindPg<CardOps>(cardPgImpl, pg);
