import { Hono } from 'hono';
import { ZaloSettingsPatchSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getZaloManager } from './registry.js';

/** Mount tại /api/zalo (xem app.ts). */
export function zaloRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const mgr = () => getZaloManager(ctx);

  r.get('/accounts', (c) => c.json({ accounts: mgr().listAccounts() }));

  r.post('/accounts/login', (c) => c.json({ sessionId: mgr().startLogin() }, 201));
  r.get('/accounts/login/:sid', (c) => {
    const s = mgr().getLogin(c.req.param('sid'));
    return s ? c.json(s) : c.json({ error: 'Không có phiên đăng nhập này.' }, 404);
  });
  r.post('/accounts/login/:sid/cancel', (c) => (mgr().cancelLogin(c.req.param('sid')) ? c.json({ ok: true }) : c.json({ error: 'Không có phiên đăng nhập này.' }, 404)));

  r.patch('/accounts/:id', async (c) => {
    const p = ZaloSettingsPatchSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    return mgr().patchAccount(c.req.param('id'), p.data) ? c.json({ ok: true }) : c.json({ error: 'Không tìm thấy nick.' }, 404);
  });
  r.post('/accounts/:id/logout', (c) => (mgr().logout(c.req.param('id')) ? c.json({ ok: true }) : c.json({ error: 'Không tìm thấy nick.' }, 404)));

  return r;
}
