// Quản trị agent chăm sóc: agent ngoài (khoá, webhook), định tuyến theo page, cửa hàng Pancake POS.
// Mount tại /api/care-agents (chỉ quản trị: có khoá và token, xem auth/policy.ts).
import { Hono } from 'hono';
import { CareAgentCreateSchema, CareAgentUpdateSchema, CareRouteSchema, PosShopCreateSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createAgent, deleteAgent, envAgent, listAgents, listRoutes, rotateAgentKey, RouteError, setRoute, updateAgent } from './agents.js';
import { addShop, availableShops, listShops, posProducts, removeShop } from '../pos/service.js';
import { PosError } from '../pos/client.js';

const bad = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'Dữ liệu không hợp lệ.';

export function careAgentAdminRoutes(ctx: ServerContext, env: NodeJS.ProcessEnv = process.env): Hono {
  const r = new Hono();

  // Địa chỉ agent cần (để hiện trên giao diện): AIOS_PUBLIC_URL nếu mở ra ngoài, không thì localhost.
  r.get('/info', (c) => {
    const base = (env.AIOS_PUBLIC_URL || '').trim().replace(/\/+$/, '') || `http://127.0.0.1:${env.PORT || 4480}`;
    const e = envAgent(env);
    return c.json({ restBase: `${base}/api/hooks/agent`, mcpUrl: `${base}/api/hooks/agent/mcp`, publicUrl: !!env.AIOS_PUBLIC_URL, envAgent: e ? { hasWebhook: !!e.webhookUrl } : null });
  });

  r.get('/agents', async (c) => c.json({ agents: await listAgents(ctx) }));
  r.post('/agents', async (c) => {
    const p = CareAgentCreateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    return c.json(await createAgent(ctx, p.data), 201);
  });
  r.patch('/agents/:id', async (c) => {
    const p = CareAgentUpdateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    const a = await updateAgent(ctx, c.req.param('id'), p.data);
    return a ? c.json({ agent: a }) : c.json({ error: 'Không có agent này.' }, 404);
  });
  r.post('/agents/:id/rotate', async (c) => {
    const res = await rotateAgentKey(ctx, c.req.param('id'));
    return res ? c.json(res) : c.json({ error: 'Không có agent này.' }, 404);
  });
  r.delete('/agents/:id', async (c) => (await deleteAgent(ctx, c.req.param('id'))) ? c.json({ ok: true }) : c.json({ error: 'Không có agent này.' }, 404));

  r.get('/routes', async (c) => c.json({ routes: await listRoutes(ctx) }));
  r.put('/routes/:accountId', async (c) => {
    const p = CareRouteSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    try {
      return c.json({ route: await setRoute(ctx, c.req.param('accountId'), p.data) });
    } catch (e) {
      if (e instanceof RouteError) return c.json({ error: e.message }, 400);
      throw e;
    }
  });

  r.get('/pos/shops', async (c) => c.json({ shops: await listShops(ctx) }));
  r.get('/pos/available', async (c) => {
    const res = await availableShops(ctx);
    return res.ok ? c.json({ shops: res.shops }) : c.json({ error: res.error }, res.status);
  });
  r.post('/pos/shops', async (c) => {
    const p = PosShopCreateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    const res = await addShop(ctx, p.data);
    return res.ok ? c.json({ shop: res.shop }, 201) : c.json({ error: res.error }, res.status);
  });
  r.delete('/pos/shops/:id', async (c) => (await removeShop(ctx, c.req.param('id'))) ? c.json({ ok: true }) : c.json({ error: 'Không có shop này.' }, 404));
  // Thử tra như agent: ?conversation=<id>&q=<tên sản phẩm>
  r.get('/pos/try', async (c) => {
    const id = Number(c.req.query('conversation'));
    const q = (c.req.query('q') ?? '').trim();
    if (!Number.isInteger(id) || !q) return c.json({ error: 'Cần conversation và q.' }, 400);
    try { return c.json(await posProducts(ctx, id, q, 5)); } catch (e) {
      if (e instanceof PosError) return c.json({ error: e.message }, e.status >= 500 ? 502 : 400);
      throw e;
    }
  });
  return r;
}
