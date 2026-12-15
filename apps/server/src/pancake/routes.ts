import { Hono } from 'hono';
import { PancakePageCreateSchema, PancakeUserConnectSchema, PancakeUserTokenSaveSchema } from '@aios/shared';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import { getPancake } from './service.js';

/** Quản lý page Pancake. Mount tại /api/pancake (chỉ quản trị, xem auth/policy.ts). */
export function pancakeRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => getPancake(ctx);

  r.get('/pages', async (c) => c.json({ pages: await svc().list() }));

  r.post('/pages', async (c) => {
    const p = PancakePageCreateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: p.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' }, 400);
    const res = await svc().addPage(p.data);
    return res.ok ? c.json({ page: res.page }, 201) : c.json({ error: res.error }, res.status);
  });

  // Token tài khoản (PANCAKE_USER_ACCESS_TOKEN hoặc dán vào): xem các page có quyền, rồi nối nhiều page một lần.
  r.get('/user/status', (c) => { const st = svc().userTokenStatus(); return c.json({ envToken: !!st.source, ...st }); });
  r.put('/user/token', async (c) => {
    const p = PancakeUserTokenSaveSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Token tài khoản Pancake không hợp lệ.' }, 400);
    const res = await svc().saveUserToken(p.data.token);
    return res.ok ? c.json(svc().userTokenStatus()) : c.json({ error: res.error }, res.status);
  });
  r.delete('/user/token', async (c) => { await svc().saveUserToken(null); return c.json(svc().userTokenStatus()); });
  r.post('/user/pages', async (c) => {
    const b = z.object({ token: z.string().trim().max(2000).optional() }).safeParse(await c.req.json().catch(() => ({})));
    const res = await svc().userPages(b.success ? b.data.token : undefined);
    return res.ok ? c.json({ pages: res.pages }) : c.json({ error: res.error }, res.status);
  });
  r.post('/user/connect', async (c) => {
    const p = PancakeUserConnectSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Chọn ít nhất một page.' }, 400);
    const res = await svc().addUserPages(p.data.pageIds, p.data.token, { readOnly: p.data.readOnly });
    return res.ok ? c.json(res) : c.json({ error: res.error }, res.status);
  });

  // Đọc lại thẻ, mẫu trả lời nhanh, nhân viên của page ngay.
  r.post('/pages/:id/meta', async (c) => {
    const ok = await svc().syncMeta(c.req.param('id'));
    const page = (await svc().list()).find((p) => p.accountId === c.req.param('id'));
    if (!page) return c.json({ error: 'Không tìm thấy page.' }, 404);
    return ok ? c.json({ ok: true, page }) : c.json({ error: page.metaError ?? 'Không đồng bộ được.', page }, 502);
  });

  r.patch('/pages/:id/token', async (c) => {
    const p = z.object({ token: z.string().trim().min(10).max(500) }).safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Token không hợp lệ.' }, 400);
    const res = await svc().updateToken(c.req.param('id'), p.data.token);
    return res.ok ? c.json({ ok: true }) : c.json({ error: res.error }, res.status);
  });

  r.post('/pages/:id/sync', async (c) => {
    const s = await svc().syncHistory(c.req.param('id'));
    if (s === 'not_found') return c.json({ error: 'Không tìm thấy page.' }, 404);
    return c.json({ ok: true, started: s === 'started' });
  });

  r.delete('/pages/:id', async (c) => (await svc().remove(c.req.param('id')) ? c.json({ ok: true }) : c.json({ error: 'Không tìm thấy page.' }, 404)));

  return r;
}

/**
 * Webhook công khai: /api/hooks/pancake/<mã bí mật>. Không cần đăng nhập (auth bỏ qua /api/hooks/*).
 * Luôn trả 200 nhanh với mã đúng (Pancake treo webhook nếu lỗi nhiều); việc đọc tin chạy nền.
 */
export function pancakeHookRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  // Pancake kiểm URL khi lưu cài đặt: GET hay POST rỗng đều trả 200.
  r.get('/pancake/:secret', async (c) => (await getPancake(ctx).webhook(c.req.param('secret'), null) ? c.json({ ok: true }) : c.json({ error: 'not found' }, 404)));
  r.post('/pancake/:secret', async (c) => {
    const body = await c.req.json().catch(() => null);
    return await getPancake(ctx).webhook(c.req.param('secret'), body) ? c.json({ ok: true }) : c.json({ error: 'not found' }, 404);
  });
  return r;
}
