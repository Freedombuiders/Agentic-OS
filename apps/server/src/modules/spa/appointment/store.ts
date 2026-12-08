// Lenxy SMP — store lịch hẹn: route gọi qua đây, không gọi repo SQLite trực tiếp.
//   - legacyAppointmentStore: bọc repo SQLite (./repo.ts). Production dùng bản này.
//   - pgAppointmentStore:     cùng hợp đồng trên Postgres (./pg.ts), có khoá KTV khi kiểm chồng giờ.
// Hai bản qua chung bộ test hợp đồng ở store.test.ts.
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import * as repo from './repo.js';
import { appointmentPgImpl } from './pg.js';

export const APPOINTMENT_OPS = [
  'listAppointments',
  'board',
  'slots',
  'getAppointment',
  'createAppointment',
  'updateAppointment',
  'setStatus',
  'assignStaff',
  'remind',
  'createOrderFromAppointment',
  'removeAppointment',
] as const;

export type AppointmentOps = Pick<typeof repo, (typeof APPOINTMENT_OPS)[number]>;
export type SpaAppointmentStore = StoreOf<AppointmentOps>;

export const legacyAppointmentStore = (db: Database.Database): SpaAppointmentStore =>
  bindLegacy(pickFns(repo, APPOINTMENT_OPS), db);
export const pgAppointmentStore = (pg: SpaPg): SpaAppointmentStore => bindPg<AppointmentOps>(appointmentPgImpl, pg);
