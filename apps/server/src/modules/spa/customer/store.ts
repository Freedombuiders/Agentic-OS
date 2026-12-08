// Lenxy SMP — store của lát cắt Khách hàng: route gọi store, không gọi repo SQLite trực tiếp.
// Khuôn chung ở db/bind.ts; xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7.
//   - legacyCustomerStore: bọc repo.ts (SQLite). Production dùng bản này đến ngày cắt chuyển.
//   - pgCustomerStore:     pg.ts, cùng hợp đồng trên Postgres.
// Hai bản qua chung bộ test hợp đồng ở store.test.ts.
//
// Mọi lệnh ghi (tạo, sửa, gộp, hồ sơ y tế, ảnh) ghi audit TRONG cùng transaction với nghiệp vụ.
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { customerPgImpl } from './pg.js';
import * as repo from './repo.js';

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

export type CustomerOps = Pick<typeof repo, (typeof CUSTOMER_OPS)[number]>;
export type SpaCustomerStore = StoreOf<CustomerOps>;

export const legacyCustomerStore = (db: Database.Database): SpaCustomerStore => bindLegacy(pickFns(repo, CUSTOMER_OPS), db);
export const pgCustomerStore = (pg: SpaPg): SpaCustomerStore => bindPg<CustomerOps>(customerPgImpl, pg);
