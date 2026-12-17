import { bindPg, type StoreOf } from './db/bind.js';
import { sepay } from './order/sepay.js';
// Sổ đăng ký store của module spa (Postgres). Mỗi lát cắt <slice>/store.ts export
// type Spa<Slice>Store và pg<Slice>Store(pg: SpaPg); route của lát cắt nhận `stores`, không gọi SQL trực tiếp.
// Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 7 (bước 1).
import type { ServerContext } from '../../context.js';
import type { AiosDb } from '../../db.js';
import type { SpaPg } from './db/pg.js';
import { pgIdempotency, type SpaIdempotency } from './db/idempotency.js';
import { pgCustomerStore, type SpaCustomerStore } from './customer/store.js';
import { pgCatalogStore, type SpaCatalogStore } from './catalog/store.js';
import { pgImageStore, type SpaImageStore } from './catalog/images-store.js';
import { pgOrderStore, type SpaOrderStore } from './order/store.js';
import { pgFinanceStore, type SpaFinanceStore } from './finance/store.js';
import { pgCardStore, type SpaCardStore } from './card/store.js';
import { pgReportStore, type SpaReportStore } from './card/report-store.js';
import { pgStockStore, type SpaStockStore } from './stock/store.js';
import { pgAppointmentStore, type SpaAppointmentStore } from './appointment/store.js';
import { pgOpsStore, type SpaOpsStore } from './ops/store.js';
import { pgTeamStore, type SpaTeamStore } from './team/store.js';
import { pgBotStore, type SpaBotStore } from './bots/store.js';

export interface SpaStores {
  sepay: StoreOf<typeof sepay>;
  backend: 'postgres';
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

export function pgSpaStores(pg: SpaPg): SpaStores {
  return {
    backend: 'postgres',
    sepay: bindPg(sepay, pg),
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

const cache = new WeakMap<AiosDb, SpaStores>();

/** Store spa (Postgres) dựng trên CSDL chính: spa và lõi AIOS dùng chung một Postgres. Có cache theo db. */
export function spaStoresOfDb(db: AiosDb): SpaStores {
  let s = cache.get(db);
  if (!s) {
    s = pgSpaStores(db.kysely as SpaPg);
    cache.set(db, s);
  }
  return s;
}

/** Store spa của một ServerContext: ctx.spa nếu đã gắn, không thì Postgres trên ctx.db. */
export function spaStoresFor(ctx: ServerContext): SpaStores {
  return ctx.spa ?? spaStoresOfDb(ctx.db);
}
