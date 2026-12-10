// Sổ đăng ký store của module spa: MỘT chỗ quyết định route đọc/ghi SQLite cũ hay Postgres.
// Mỗi lát cắt <slice>/store.ts export:
//   type Spa<Slice>Store, legacy<Slice>Store(db: Database), pg<Slice>Store(pg: SpaPg)
// và route của lát cắt nhận `stores` thay vì gọi repo trực tiếp.
// Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7 (bước 1).
import type Database from 'better-sqlite3';
import type { ServerContext } from '../../context.js';
import type { SpaPg } from './db/pg.js';
import { legacyIdempotency, pgIdempotency, type SpaIdempotency } from './db/idempotency.js';
import { legacyCustomerStore, pgCustomerStore, type SpaCustomerStore } from './customer/store.js';
import { legacyCatalogStore, pgCatalogStore, type SpaCatalogStore } from './catalog/store.js';
import { legacyImageStore, pgImageStore, type SpaImageStore } from './catalog/images-store.js';
import { legacyOrderStore, pgOrderStore, type SpaOrderStore } from './order/store.js';
import { legacyFinanceStore, pgFinanceStore, type SpaFinanceStore } from './finance/store.js';
import { legacyCardStore, pgCardStore, type SpaCardStore } from './card/store.js';
import { legacyReportStore, pgReportStore, type SpaReportStore } from './card/report-store.js';
import { legacyStockStore, pgStockStore, type SpaStockStore } from './stock/store.js';
import { legacyAppointmentStore, pgAppointmentStore, type SpaAppointmentStore } from './appointment/store.js';
import { legacyOpsStore, pgOpsStore, type SpaOpsStore } from './ops/store.js';
import { legacyTeamStore, pgTeamStore, type SpaTeamStore } from './team/store.js';
import { legacyBotStore, pgBotStore, type SpaBotStore } from './bots/store.js';

export interface SpaStores {
  backend: 'legacy' | 'postgres';
  customers: SpaCustomerStore;
  catalog: SpaCatalogStore;
  /** Ảnh minh hoạ sản phẩm & dịch vụ. */
  images: SpaImageStore;
  orders: SpaOrderStore;
  finance: SpaFinanceStore;
  cards: SpaCardStore;
  /** Báo cáo tình trạng da đầu theo từng buổi trừ thẻ. */
  reports: SpaReportStore;
  stock: SpaStockStore;
  appointments: SpaAppointmentStore;
  /** Truy vấn tổng hợp cho agent tools / MCP / báo cáo. */
  ops: SpaOpsStore;
  /** Nhân viên, quyền, dựng actor. */
  team: SpaTeamStore;
  bots: SpaBotStore;
  idempotency: SpaIdempotency;
}

export function legacySpaStores(db: Database.Database): SpaStores {
  return {
    backend: 'legacy',
    customers: legacyCustomerStore(db),
    catalog: legacyCatalogStore(db),
    images: legacyImageStore(db),
    orders: legacyOrderStore(db),
    finance: legacyFinanceStore(db),
    cards: legacyCardStore(db),
    reports: legacyReportStore(db),
    stock: legacyStockStore(db),
    appointments: legacyAppointmentStore(db),
    ops: legacyOpsStore(db),
    team: legacyTeamStore(db),
    bots: legacyBotStore(db),
    idempotency: legacyIdempotency(db),
  };
}

export function pgSpaStores(pg: SpaPg): SpaStores {
  return {
    backend: 'postgres',
    customers: pgCustomerStore(pg),
    catalog: pgCatalogStore(pg),
    images: pgImageStore(pg),
    orders: pgOrderStore(pg),
    finance: pgFinanceStore(pg),
    cards: pgCardStore(pg),
    reports: pgReportStore(pg),
    stock: pgStockStore(pg),
    appointments: pgAppointmentStore(pg),
    ops: pgOpsStore(pg),
    team: pgTeamStore(pg),
    bots: pgBotStore(pg),
    idempotency: pgIdempotency(pg),
  };
}

const legacyCache = new WeakMap<Database.Database, SpaStores>();

/** Store spa của một ServerContext: ctx.spa nếu đã gắn (test/staging Postgres), không thì SQLite cũ (có cache). */
export function spaStoresFor(ctx: ServerContext): SpaStores {
  if (ctx.spa) return ctx.spa;
  let s = legacyCache.get(ctx.db);
  if (!s) {
    s = legacySpaStores(ctx.db);
    legacyCache.set(ctx.db, s);
  }
  return s;
}
