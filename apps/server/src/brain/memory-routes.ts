import { Hono } from 'hono';
import { memoryAddSchema, memoryForgetSchema, memorySettingsSchema, memoryUpdateSchema } from '@aios/shared';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import { BrainError } from './errors.js';
import { forget, overview, remember, setLearning, undo, update } from './memory.js';

/** Không có Origin (curl, server gọi) hoặc origin loopback. */
function sameMachineOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  try {
    return /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i.test(new URL(origin).hostname);
  } catch {
    return false;
  }
}

/** Mount tại /api/memory (xem app.ts). Người ghi luôn là chủ. */
export function memoryRoutes(ctx: ServerContext): Hono {
  const r = new Hono();

  // Chống CSRF: lệnh ghi phải là JSON và không đến từ origin ngoài máy (như /api/connections).
  r.use('*', async (c, next) => {
    if (c.req.method === 'GET' || c.req.method === 'HEAD' || c.req.method === 'OPTIONS') return next();
    if (!sameMachineOrigin(c.req.header('origin')) || c.req.header('sec-fetch-site') === 'cross-site') return c.json({ error: 'Origin không được phép.' }, 403);
    if (!/^application\/json\b/i.test(c.req.header('content-type') ?? '')) return c.json({ error: 'Cần Content-Type: application/json.' }, 415);
    return next();
  });

  r.onError((e, c) => {
    if (e instanceof BrainError) return c.json({ error: e.message }, e.status);
    ctx.log(`bo-nho: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  async function body<T>(c: { req: { json(): Promise<unknown> } }, schema: z.ZodType<T>, optional = false): Promise<T> {
    const raw = await c.req.json().catch(() => (optional ? {} : null));
    const p = schema.safeParse(raw);
    if (!p.success) throw new BrainError(p.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.', 400);
    return p.data;
  }

  r.get('/', async (c) => c.json(await overview(ctx)));
  r.post('/', async (c) => c.json(await remember(ctx, await body(c, memoryAddSchema), 'owner')));
  r.patch('/', async (c) => c.json(await update(ctx, await body(c, memoryUpdateSchema), 'owner')));
  r.post('/forget', async (c) => c.json(await forget(ctx, (await body(c, memoryForgetSchema)).path, 'owner')));
  r.post('/events/:id/undo', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id < 1) throw new BrainError('Mã thay đổi không hợp lệ.', 400);
    await body(c, z.object({}).passthrough(), true);
    return c.json(await undo(ctx, id, 'owner'));
  });
  r.put('/settings', async (c) => c.json(await setLearning(ctx, (await body(c, memorySettingsSchema)).learning)));

  return r;
}
