// Lenxy SMP — store của lát cắt Bán hàng: route gọi store, không gọi truy vấn trực tiếp.
// Khuôn chung ở db/bind.ts; xem docs/lenxy-smp/11-backend-postgres-s3.md mục 5 và 7.
// - pgOrderStore:     pg.ts, cùng hợp đồng trên Postgres; khoá spa_order FOR UPDATE trước mọi kiểm tiền.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { orderPgImpl } from './pg.js';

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

export type OrderOps = typeof orderPgImpl;
export type SpaOrderStore = StoreOf<OrderOps>;

export const pgOrderStore = (pg: SpaPg): SpaOrderStore => bindPg(orderPgImpl, pg);
