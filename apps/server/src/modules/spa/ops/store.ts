// Lenxy SMP — store của các truy vấn ĐỌC cho agent/MCP/báo cáo (agent-tools.ts, agent-tools-ops.ts).
// Tool lấy store qua spaStoresFor(ctx): bọc ops/pg.ts.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { opsPgImpl } from './pg.js';

export const OPS_OPS = [
  'spa_customers_needing_care',
  'spa_cards_with_remaining_sessions',
  'spa_open_debts',
  'spa_revenue_summary',
  'spa_appointments_day',
  'spa_free_slots',
  'spa_aftercare_due',
  'spa_low_stock',
  'spa_data_quality_issues',
  'spa_customer_sources',
  'spa_staff_kpi',
  'spa_service_catalog',
] as const;

export type OpsOps = typeof opsPgImpl;
export type SpaOpsStore = StoreOf<OpsOps>;

export const pgOpsStore = (pg: SpaPg): SpaOpsStore => bindPg(opsPgImpl, pg);
