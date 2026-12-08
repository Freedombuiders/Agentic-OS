// Lenxy SMP — store của lát cắt Bán hàng: route gọi store, không gọi repo SQLite trực tiếp.
// Khuôn chung ở db/bind.ts; xem docs/lenxy-smp/11-backend-postgres-s3.md mục 5 và 7.
//   - legacyOrderStore: bọc repo.ts (SQLite). Production dùng bản này đến ngày cắt chuyển.
//   - pgOrderStore:     pg.ts, cùng hợp đồng trên Postgres; khoá spa_order FOR UPDATE trước mọi kiểm tiền.
// Hai bản qua chung bộ test hợp đồng ở store.test.ts.
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { orderPgImpl } from './pg.js';
import * as repo from './repo.js';

export type { SpaActor } from './repo.js';

export const ORDER_OPS = [
  // đọc
  'getOrder',
  'listOrders',
  'customerSnapshot',
  'activeStaffId',
  'printOrder',
  'orderAudit',
  'listCommissions',
  // ghi tiền
  'createOrder',
  'updateOrder',
  'addPayment',
  'reversePayment',
  'refundOrder',
  'cancelOrder',
  'updateCommissions',
  // bảo trì / kiểm
  'recalcOrder',
  'generateCommissions',
  'spaCheckInvariants',
] as const;

export type OrderOps = Pick<typeof repo, (typeof ORDER_OPS)[number]>;
export type SpaOrderStore = StoreOf<OrderOps>;

export const legacyOrderStore = (db: Database.Database): SpaOrderStore => bindLegacy(pickFns(repo, ORDER_OPS), db);
export const pgOrderStore = (pg: SpaPg): SpaOrderStore => bindPg<OrderOps>(orderPgImpl, pg);
