// /api/spa — gom mọi lát cắt của module Lenxy SMP.
import { Hono } from 'hono';
import type { ServerContext } from '../../context.js';
import { spaCustomerRoutes } from './customer/routes.js';
import { spaCatalogRoutes } from './catalog/routes.js';
import { spaOrderRoutes } from './order/routes.js';
import { spaCardRoutes } from './card/routes.js';
import { spaAppointmentRoutes } from './appointment/routes.js';
import { spaStockRoutes } from './stock/routes.js';
import { spaFinanceRoutes } from './finance/routes.js';
import { spaTeamRoutes } from './team/routes.js';
import { spaActorMiddleware } from './team/actor.js';

export function spaRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  // Dựng actor cho MỌI route /api/spa trước khi requirePerm chạy.
  // Phải đứng trước app.route(...) bên dưới, nếu không requirePerm luôn thấy actor rỗng và trả 401.
  app.use('*', spaActorMiddleware(ctx));
  app.onError((err, c) => {
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    ctx.log(`[spa] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });
  app.route('/', spaCustomerRoutes(ctx));
  app.route('/', spaCatalogRoutes(ctx));
  app.route('/', spaOrderRoutes(ctx));
  app.route('/', spaCardRoutes(ctx));
  app.route('/', spaAppointmentRoutes(ctx));
  app.route('/', spaStockRoutes(ctx));
  app.route('/', spaFinanceRoutes(ctx));
  app.route('/', spaTeamRoutes(ctx));
  return app;
}
