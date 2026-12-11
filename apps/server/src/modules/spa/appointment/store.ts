// Lenxy SMP — store lịch hẹn: route gọi qua đây, không gọi truy vấn trực tiếp.
// - pgAppointmentStore:     cùng hợp đồng trên Postgres (./pg.ts), có khoá KTV khi kiểm chồng giờ.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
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

export type AppointmentOps = typeof appointmentPgImpl;
export type SpaAppointmentStore = StoreOf<AppointmentOps>;

export const pgAppointmentStore = (pg: SpaPg): SpaAppointmentStore => bindPg(appointmentPgImpl, pg);
