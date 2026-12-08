// Lenxy SMP — lát cắt Lịch hẹn. Hợp đồng ở docs/lenxy-smp/03-api-spec.md mục 2.
// Gắn dưới /api/spa (modules/spa/routes.ts). Mọi thao tác ghi đều sinh spa_audit_log.
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { z } from 'zod';
import type { ServerContext } from '../../../context.js';
import {
  SpaAppointmentInputSchema,
  SpaAppointmentListQuerySchema,
  SpaAppointmentPatchSchema,
  SpaApptAssignInputSchema,
  SpaApptRemindInputSchema,
  SpaApptStatusInputSchema,
  SpaSlotQuerySchema,
} from '@aios/shared';
import { requirePerm } from '../perm.js';
import * as repo from './repo.js';
import { SpaApptError, type SpaActor } from './repo.js';
import { pathParam } from '../http.js';

/** Thân lỗi chung của module: { error: { code, message, field?, … } }. */
function errorBody(e: SpaApptError) {
  return { error: { code: e.code, message: e.message, ...(e.extra ?? {}) } };
}

export function spaAppointmentRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof SpaApptError) return c.json(errorBody(err), err.status);
    const msg = err instanceof Error ? err.message : '';
    if (/no such table/i.test(msg)) {
      // Lát cắt khác chưa chạy migration của nó (spa_service, spa_order…).
      ctx.log(`[spa/appointment] thiếu bảng: ${msg}`);
      return c.json({ error: { code: 'server', message: 'Dữ liệu nền chưa sẵn sàng (thiếu bảng).' } }, 500);
    }
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    ctx.log(`[spa/appointment] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });

  /** Người thao tác. Chưa có middleware auth cho module spa thì lùi về tài khoản hệ thống. */
  const actorOf = (c: Context): SpaActor => {
    const a = c.get('actor') as Partial<SpaActor> | undefined;
    return {
      id: a?.id ?? 'system',
      staffId: a?.staffId ?? null,
      perms: a?.perms,
      ip: c.req.header('x-forwarded-for') ?? undefined,
    };
  };

  const body = async (c: Context): Promise<unknown> => {
    const b = await c.req.json().catch(() => null);
    if (!b || typeof b !== 'object' || Array.isArray(b)) {
      throw new SpaApptError('invalid', 'Dữ liệu gửi lên không hợp lệ.', 400);
    }
    return b;
  };

  /** zod → lỗi 400 có tên trường, để web tô đúng ô nhập. */
  function parse<T>(schema: z.ZodType<T>, value: unknown): T {
    const r = schema.safeParse(value);
    if (r.success) return r.data;
    const first = r.error.issues[0];
    throw new SpaApptError('invalid', first?.message ?? 'Dữ liệu không hợp lệ.', 400, {
      field: first ? first.path.map(String).join('.') || undefined : undefined,
    });
  }

  // ---------- đọc ----------

  // GET /appointments?from=&to=&staff_id=&status=&kind=&unassigned=1
  app.get('/appointments', requirePerm('appointment.list'), (c) => {
    const q = parse(SpaAppointmentListQuerySchema, c.req.query());
    return c.json(repo.listAppointments(db, q, actorOf(c)));
  });

  // GET /appointments/board?date=YYYY-MM-DD — lịch ngày, cột là KTV.
  app.get('/appointments/board', requirePerm('appointment.list'), (c) => {
    const date = c.req.query('date') || repo.nowVn().slice(0, 10);
    return c.json(repo.board(db, date, actorOf(c)));
  });

  // GET /appointments/slots?service_ids=&date=&staff_id= — khung giờ trống theo KTV.
  app.get('/appointments/slots', requirePerm('appointment.create'), (c) => {
    const q = parse(SpaSlotQuerySchema, c.req.query());
    return c.json(repo.slots(db, q, actorOf(c)));
  });

  app.get('/appointments/:id', requirePerm('appointment.list'), (c) =>
    c.json(repo.getAppointment(db, pathParam(c), actorOf(c))),
  );

  // ---------- ghi ----------

  // POST /appointments — 422 nếu dịch vụ thiếu thời lượng, 409 staff_busy nếu KTV trùng giờ.
  app.post('/appointments', requirePerm('appointment.create'), async (c) => {
    const input = parse(SpaAppointmentInputSchema, await body(c));
    return c.json(repo.createAppointment(db, input, actorOf(c)), 201);
  });

  app.patch('/appointments/:id', requirePerm('appointment.edit'), async (c) => {
    const patch = parse(SpaAppointmentPatchSchema, await body(c));
    return c.json(repo.updateAppointment(db, pathParam(c), patch, actorOf(c)));
  });

  // POST /appointments/:id/status — { status }, theo máy trạng thái 04-business-rules.md mục 8.
  app.post('/appointments/:id/status', requirePerm('appointment.edit'), async (c) => {
    const { status } = parse(SpaApptStatusInputSchema, await body(c));
    return c.json(repo.setStatus(db, pathParam(c), status, actorOf(c)));
  });

  // POST /appointments/:id/assign — { staff_ids }; nhận lịch khách tự đặt cũng đi qua đây.
  app.post('/appointments/:id/assign', requirePerm('appointment.edit'), async (c) => {
    const { staff_ids } = parse(SpaApptAssignInputSchema, await body(c));
    return c.json(repo.assignStaff(db, pathParam(c), staff_ids, actorOf(c)));
  });

  // POST /appointments/:id/remind — bật/tắt nhắc SMS, ghi nhận lần gửi.
  app.post('/appointments/:id/remind', requirePerm('appointment.remind'), async (c) => {
    const input = parse(SpaApptRemindInputSchema, await c.req.json().catch(() => ({})));
    return c.json(repo.remind(db, pathParam(c), input, actorOf(c)));
  });

  // POST /appointments/:id/create-order — sinh đơn từ lịch, đặt trạng thái "đã đến".
  app.post('/appointments/:id/create-order', requirePerm('order.create'), (c) =>
    c.json(repo.createOrderFromAppointment(db, pathParam(c), actorOf(c)), 201),
  );

  app.delete('/appointments/:id', requirePerm('appointment.delete'), (c) => {
    repo.removeAppointment(db, pathParam(c), actorOf(c));
    return c.json({ ok: true });
  });

  return app;
}
