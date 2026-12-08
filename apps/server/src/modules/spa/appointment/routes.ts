// Lenxy SMP — appointment. Khung trống, do agent phụ trách lát cắt này điền.
import { Hono } from 'hono';
import type { ServerContext } from '../../../context.js';

export function spaAppointmentRoutes(_ctx: ServerContext): Hono {
  return new Hono();
}
