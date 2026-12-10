// Lenxy SMP — store báo cáo tình trạng theo buổi: report.ts (SQLite) hoặc report-pg.ts (Postgres), cùng hợp đồng.
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import * as repo from './report.js';
import { reportPgImpl } from './report-pg.js';

export const REPORT_OPS = ['listReports', 'saveReport', 'addReportPhotos', 'deleteReportPhoto'] as const;

export type ReportOps = Pick<typeof repo, (typeof REPORT_OPS)[number]>;
export type SpaReportStore = StoreOf<ReportOps>;

export const legacyReportStore = (db: Database.Database): SpaReportStore => bindLegacy(pickFns(repo, REPORT_OPS), db);
export const pgReportStore = (pg: SpaPg): SpaReportStore => bindPg<ReportOps>(reportPgImpl, pg);
