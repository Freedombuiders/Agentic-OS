// /api/branding: GET công khai (trang đăng nhập cần tên app trước khi đăng nhập), PUT chỉ quản trị (auth/policy.ts).
import { Hono } from 'hono';
import { brandingUpdateSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getBranding, setAppName } from './service.js';

export function brandingRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.get('/', (c) => c.json(getBranding(ctx.db)));
  r.put('/', async (c) => {
    const parsed = brandingUpdateSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Tên ứng dụng không hợp lệ (tối đa 60 ký tự).', issues: parsed.error.issues }, 400);
    return c.json(setAppName(ctx.db, parsed.data.appName));
  });
  return r;
}
