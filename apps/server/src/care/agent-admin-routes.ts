// Quản trị agent chăm sóc: agent ngoài (khoá, webhook), định tuyến theo page, cửa hàng Pancake POS.
// Mount tại /api/care-agents (chỉ quản trị: có khoá và token, xem auth/policy.ts).
import { z } from 'zod';
import { Hono } from 'hono';
import { resolveEffective } from './assignment.js';
import { CareAssignmentSchema, CareAgentCreateSchema, CareAgentDocCreateSchema, CareAgentDocUpdateSchema, CareAgentProfileUpdateSchema, CareAgentUpdateSchema, CareRouteSchema, PosShopCreateSchema } from '@aios/shared';
import { getRun, listRuns } from './agent-runs.js';
import { runnerSecret, runnerStatus } from './agent-runner.js';
import { agentExists, createDoc, deleteDoc, getProfile, importAgentDefaults, listDocs, resetProfile, saveProfile, updateDoc } from './agent-profile.js';
import type { ServerContext } from '../context.js';
import { getConnectionsService } from '../connections/service.js';
import { agentTarget, createAgent, deleteAgent, envAgent, listAgents, listRoutes, rotateAgentKey, RouteError, setRoute, updateAgent } from './agents.js';
import { addShop, availableShops, listShops, posProducts, removeShop } from '../pos/service.js';
import { PosError } from '../pos/client.js';

const bad = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'Dữ liệu không hợp lệ.';

export function careAgentAdminRoutes(ctx: ServerContext, env: NodeJS.ProcessEnv = process.env): Hono {
  const r = new Hono();

  // Địa chỉ agent cần (để hiện trên giao diện): AIOS_PUBLIC_URL nếu mở ra ngoài, không thì localhost.
  r.get('/info', async (c) => {
    const base = (env.AIOS_PUBLIC_URL || '').trim().replace(/\/+$/, '') || `http://127.0.0.1:${env.AIOS_PORT || 4580}`;
    const e = envAgent(env);
    runnerSecret(ctx.dataDir); // tạo sẵn để tiến trình agent có sẵn đọc được
    return c.json({ restBase: `${base}/api/hooks/agent`, mcpUrl: `${base}/api/hooks/agent/mcp`, publicUrl: !!env.AIOS_PUBLIC_URL, envAgent: e ? { hasWebhook: !!e.webhookUrl } : null, runner: await runnerStatus(env) });
  });

  r.get('/agents', async (c) => c.json({ agents: await listAgents(ctx) }));
  r.post('/agents', async (c) => {
    const p = CareAgentCreateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    if (p.data.webhookUrl || p.data.builtin === false) return c.json({ error: 'Chỉ hỗ trợ agent Vercel AI SDK.' }, 400);
    return c.json(await createAgent(ctx, { name: p.data.name, instructions: p.data.instructions, builtin: true }), 201);
  });
  r.patch('/agents/:id', async (c) => {
    const p = CareAgentUpdateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    if (p.data.webhookUrl !== undefined) return c.json({ error: 'Agent Vercel AI SDK dùng địa chỉ nội bộ.' }, 400);
    if (p.data.emailConnectionId && !getConnectionsService(ctx).canSendEmail(p.data.emailConnectionId)) {
      return c.json({ error: 'Chọn kết nối email đang bật và có quyền gửi thư.' }, 400);
    }
    const a = await updateAgent(ctx, c.req.param('id'), p.data);
    return a ? c.json({ agent: a }) : c.json({ error: 'Không có agent này.' }, 404);
  });
  r.post('/agents/:id/rotate', async (c) => {
    const res = await rotateAgentKey(ctx, c.req.param('id'));
    return res ? c.json(res) : c.json({ error: 'Không có agent này.' }, 404);
  });
  r.delete('/agents/:id', async (c) => (await deleteAgent(ctx, c.req.param('id'))) ? c.json({ ok: true }) : c.json({ error: 'Không có agent này.' }, 404));

  // Hồ sơ agent: lời dặn, nhóm hàng không tự chăm, mục kiến thức (agent đọc qua cổng, sửa xong có hiệu lực sau ≤ 1 phút).
  const NA = { error: 'Không có agent này.' };
  r.get('/agents/:id/profile', async (c) => {
    const id = c.req.param('id');
    if (!await agentExists(ctx, id)) return c.json(NA, 404);
    return c.json({ profile: await getProfile(ctx, id), docs: await listDocs(ctx, id) });
  });
  r.put('/agents/:id/profile', async (c) => {
    const id = c.req.param('id');
    if (!await agentExists(ctx, id)) return c.json(NA, 404);
    const p = CareAgentProfileUpdateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    return c.json({ profile: await saveProfile(ctx, id, p.data) });
  });
  r.delete('/agents/:id/profile', async (c) => {
    const id = c.req.param('id');
    if (!await agentExists(ctx, id)) return c.json(NA, 404);
    await resetProfile(ctx, id);
    return c.json({ ok: true });
  });
  r.post('/agents/:id/profile/import', async (c) => {
    const target = await agentTarget(ctx, c.req.param('id'), env);
    if (!target) return c.json({ error: 'Agent đang tắt hoặc chưa có webhook.' }, 400);
    try { return c.json(await importAgentDefaults(ctx, target)); } catch (e) { return c.json({ error: e instanceof Error ? e.message : String(e) }, 502); }
  });
  r.post('/agents/:id/docs', async (c) => {
    const id = c.req.param('id');
    if (!await agentExists(ctx, id)) return c.json(NA, 404);
    const p = CareAgentDocCreateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    return c.json({ doc: await createDoc(ctx, id, p.data) }, 201);
  });
  r.patch('/agents/:id/docs/:docId', async (c) => {
    const p = CareAgentDocUpdateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    const d = await updateDoc(ctx, c.req.param('id'), Number(c.req.param('docId')), p.data);
    return d ? c.json({ doc: d }) : c.json({ error: 'Không có mục này.' }, 404);
  });
  r.delete('/agents/:id/docs/:docId', async (c) => (await deleteDoc(ctx, c.req.param('id'), Number(c.req.param('docId')))) ? c.json({ ok: true }) : c.json({ error: 'Không có mục này.' }, 404));

  // Lịch sử chạy AI: ?before=<id>&limit=&conversationId=&action=&kind=live|simulate
  r.get('/agents/:id/runs', async (c) => {
    const n = (k: string) => { const v = Number(c.req.query(k)); return Number.isFinite(v) && v > 0 ? v : undefined; };
    return c.json({ runs: await listRuns(ctx, c.req.param('id'), { before: n('before'), limit: n('limit'), conversationId: n('conversationId'), action: c.req.query('action') || undefined, kind: c.req.query('kind') || undefined }) });
  });
  r.get('/agents/:id/runs/:runId', async (c) => {
    const run = await getRun(ctx, c.req.param('id'), Number(c.req.param('runId')));
    return run ? c.json({ run }) : c.json({ error: 'Không có lượt này.' }, 404);
  });

  // Only change POS grants on pages still assigned to this agent. Never rewrite routing or reply mode.
  r.put('/agents/:id/pos', async (c) => {
    const grant = CareRouteSchema.pick({ posShopId: true, posAccess: true }).extend({
      accountId: z.string().min(1), posShopId: z.string().min(1).max(40).nullable(),
    }).strict();
    const body = z.array(grant).min(1).max(500).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: bad(body.error) }, 400);
    const shop = ctx.db.prepare('SELECT 1 FROM pos_shops WHERE shop_id=?');
    const update = ctx.db.prepare(`UPDATE care_account_assignments SET pos_shop_id=?, pos_access=?
      WHERE account_id=? AND dm_engine='sdk' AND sdk_agent_id=?`);
    try {
      ctx.db.transaction(() => {
        for (const g of body.data) {
          if (g.posShopId && !shop.get(g.posShopId)) throw new RouteError('Cửa hàng POS không còn tồn tại.');
          const access = g.posShopId && g.posAccess === 'extended' ? 'extended' : 'products';
          if (!update.run(g.posShopId, access, g.accountId, c.req.param('id')).changes)
            throw new RouteError('Phân công fanpage đã thay đổi. Hãy mở lại quyền POS.');
        }
      })();
      return c.json({ ok: true });
    } catch (e) {
      if (e instanceof RouteError) return c.json({ error: e.message }, 409);
      throw e;
    }
  });

  r.get('/routes', async (c) => {
    const accounts = ctx.db.prepare('SELECT id FROM zalo_accounts').all() as { id: string }[];
    const direct = Object.fromEntries(accounts.map(({ id }) =>
      [id, resolveEffective(ctx, { bot_id: null, ai_mode_override: null }, id, 'dm')]));
    return c.json({ routes: await listRoutes(ctx), direct });
  });
  r.put('/routes/:accountId', async (c) => {
    const p = CareRouteSchema.extend({ assignment: CareAssignmentSchema.optional() }).safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: bad(p.error) }, 400);
    try {
      return c.json({ route: await setRoute(ctx, c.req.param('accountId'), p.data, p.data.assignment) });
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
