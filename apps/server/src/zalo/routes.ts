import { Hono } from 'hono';
import { ZaloSettingsPatchSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getZaloManager } from './registry.js';

/** Mount tại /api/zalo (xem app.ts). */
export function zaloRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const mgr = () => getZaloManager(ctx);

  r.get('/accounts', async (c) => c.json({ accounts: await mgr().listAccounts() }));

  r.post('/accounts/login', (c) => c.json({ sessionId: mgr().startLogin() }, 201));
  r.get('/accounts/login/:sid', (c) => {
    const s = mgr().getLogin(c.req.param('sid'));
    return s ? c.json(s) : c.json({ error: 'Không có phiên đăng nhập này.' }, 404);
  });
  r.post('/accounts/login/:sid/cancel', (c) => (mgr().cancelLogin(c.req.param('sid')) ? c.json({ ok: true }) : c.json({ error: 'Không có phiên đăng nhập này.' }, 404)));

  r.patch('/accounts/:id', async (c) => {
    const p = ZaloSettingsPatchSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    return await mgr().patchAccount(c.req.param('id'), p.data) ? c.json({ ok: true }) : c.json({ error: 'Không tìm thấy nick.' }, 404);
  });
  // Tra lại tên/ảnh của mọi hội thoại thuộc nick (chạy nền).
  r.post('/accounts/:id/refresh-profiles', async (c) => {
    const queued = await mgr().backfillProfiles(c.req.param('id'), true);
    if (queued !== null) await mgr().syncHistory(c.req.param('id')); // nút "Đồng bộ" kéo luôn tin cũ
    return queued === null ? c.json({ error: 'Không tìm thấy nick.' }, 404) : c.json({ ok: true, queued });
  });
  // Kéo tin/ảnh cũ từ Zalo về (chạy nền).
  r.post('/accounts/:id/sync-history', async (c) => {
    const s = await mgr().syncHistory(c.req.param('id'));
    if (s === 'not_found') return c.json({ error: 'Không tìm thấy nick.' }, 404);
    if (s === 'not_connected') return c.json({ error: 'Nick chưa kết nối.' }, 409);
    return c.json({ ok: true, started: true });
  });
  r.post('/accounts/:id/logout', async (c) => (await mgr().logout(c.req.param('id')) ? c.json({ ok: true }) : c.json({ error: 'Không tìm thấy nick.' }, 404)));

  return r;
}
