// /api/niches: ngách nghiên cứu dùng chung cho nhiều brand (docs/NICHES.md).
import { Hono } from 'hono';
import { nicheInputSchema, nichePatchSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createNiche, deleteNiche, listNiches, NicheError, updateNiche } from './service.js';

export function nicheRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.onError((e, c) => {
    if (e instanceof NicheError) return c.json({ error: e.message }, e.status);
    ctx.log(`niches: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  const body = async (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => null);

  r.get('/', async (c) => c.json({ niches: await listNiches(ctx) }));
  r.post('/', async (c) => {
    const p = nicheInputSchema.safeParse(await body(c));
    if (!p.success) throw new NicheError(p.error.issues[0]?.message ?? 'Thông tin ngách không hợp lệ.');
    return c.json({ niche: await createNiche(ctx, p.data) }, 201);
  });
  r.patch('/:id', async (c) => {
    const p = nichePatchSchema.safeParse(await body(c));
    if (!p.success) throw new NicheError(p.error.issues[0]?.message ?? 'Thông tin ngách không hợp lệ.');
    return c.json({ niche: await updateNiche(ctx, c.req.param('id'), p.data) });
  });
  r.delete('/:id', async (c) => {
    await deleteNiche(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });
  return r;
}
