// Lenxy SMP — store báo cáo tình trạng theo buổi: bọc report-pg.ts.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { reportPgImpl } from './report-pg.js';

export const REPORT_OPS = ['listReports', 'saveReport', 'addReportPhotos', 'deleteReportPhoto'] as const;

export type ReportOps = typeof reportPgImpl;
export type SpaReportStore = StoreOf<ReportOps>;

export const pgReportStore = (pg: SpaPg): SpaReportStore => bindPg(reportPgImpl, pg);
