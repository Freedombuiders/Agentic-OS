// API "@ tham chiếu" cho giao diện (ô gợi ý @, nút "Chép @mã") và công cụ ngoài.
import { Hono } from 'hono';
import type { ServerContext } from '../context.js';
import { refKinds, resolveRefs, searchRefs } from './registry.js';
import { ensureRefsSoul, RefsSoulError } from './soul.js';

export function refsRoutes(ctx: ServerContext) {
  const r = new Hono();
  r.get('/', async (c) => {
    const kinds = c.req.query('kinds')?.split(',').map((s) => s.trim()).filter(Boolean);
    const limit = Math.min(Math.max(Number(c.req.query('limit')) || 30, 1), 200);
    return c.json({ items: await searchRefs(ctx, c.req.query('q') ?? '', kinds, limit), kinds: refKinds() });
  });
  r.post('/resolve', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { text?: unknown } | null;
    if (typeof body?.text !== 'string' || !body.text.trim()) return c.json({ error: 'Thiếu text.' }, 400);
    return c.json(await resolveRefs(ctx, body.text.slice(0, 20000)));
  });
  /** Chèn khối "@ tham chiếu" vào SOUL một bot GenBot (chỉ quản trị: sửa cấu hình bot). */
  r.post('/bots/:botId/soul', async (c) => {
    try {
      return c.json(await ensureRefsSoul(c.req.param('botId')));
    } catch (e) {
      if (e instanceof RefsSoulError) return c.json({ error: e.message }, e.status);
      throw e;
    }
  });
  return r;
}
