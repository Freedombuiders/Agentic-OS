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
import { spaBotRoutes } from './bots/routes.js';
import { spaActorMiddleware } from './team/actor.js';
import { SpaDbConfigError } from './db/config.js';
import { SpaIdempotencyError } from './db/idempotency.js';
import { spaStoresFor, type SpaStores } from './stores.js';

/**
 * @param stores Nguồn dữ liệu của mọi lát cắt. Bỏ trống = ctx.spa (main.ts mở). Test truyền pgSpaStores(...).
 */
export function spaRoutes(ctx: ServerContext, stores?: SpaStores): Hono {
  // ctx.spa phải có (main.ts mở Postgres trước khi dựng route). Riêng test dựng app không có spa thì
  // spaStoresFor(ctx) dựng store trên chính ctx.db.
  if (!stores && !ctx.spa && !process.env.VITEST) {
    throw new SpaDbConfigError('Postgres của spa chưa được mở trước khi dựng route (main.ts › openSpaRuntime).');
  }
  const s = stores ?? spaStoresFor(ctx);
  const app = new Hono();
  // Dựng actor cho MỌI route /api/spa trước khi requirePerm chạy.
  // Phải đứng trước app.route(...) bên dưới, nếu không requirePerm luôn thấy actor rỗng và trả 401.
  app.use('*', spaActorMiddleware(ctx, s));
  app.onError((err, c) => {
    if (err instanceof SpaIdempotencyError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    ctx.log(`[spa] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });
  app.route('/', spaCustomerRoutes(ctx, s));
  app.route('/', spaCatalogRoutes(ctx, s));
  app.route('/', spaOrderRoutes(ctx, s));
  app.route('/', spaCardRoutes(ctx, s));
  app.route('/', spaAppointmentRoutes(ctx, s));
  app.route('/', spaStockRoutes(ctx, s));
  app.route('/', spaFinanceRoutes(ctx, s));
  app.route('/', spaTeamRoutes(ctx, s));
  app.route('/', spaBotRoutes(ctx, s));
  return app;
}
