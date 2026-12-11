// Lenxy SMP — store của lát cắt Khách hàng: route gọi store, không gọi truy vấn trực tiếp.
// Khuôn chung ở db/bind.ts; xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7.
// - pgCustomerStore:     pg.ts, cùng hợp đồng trên Postgres.
//
// Mọi lệnh ghi (tạo, sửa, gộp, hồ sơ y tế, ảnh) ghi audit TRONG cùng transaction với nghiệp vụ.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { customerPgImpl } from './pg.js';

export type { SpaActorRef } from './repo.js';

export const CUSTOMER_OPS = [
  'customerMeta',
  'listCustomers',
  'checkPhone',
  'getCustomer',
  'createCustomer',
  'updateCustomer',
  'customerOverview',
  'customerTimeline',
  'getMedical',
  'saveMedical',
  'listPhotos',
  'addPhoto',
  'mergeCustomers',
] as const;

export type CustomerOps = typeof customerPgImpl;
export type SpaCustomerStore = StoreOf<CustomerOps>;

export const pgCustomerStore = (pg: SpaPg): SpaCustomerStore => bindPg(customerPgImpl, pg);
