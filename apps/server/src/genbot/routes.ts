import { Hono } from 'hono';
import type { ServerContext } from '../context.js';
import { GenbotLinkError, getGenbotBotProfile, linkGenbotBot, listGenbotBots, type GenbotDeps } from './bots.js';
import { genbotActivity } from './activity.js';
import { genbotDeviceStatus, GenbotPairError, loadGenbotDevice, pairGenbot, startGenbotLogin, unpairGenbot } from './device.js';

/** Mount tại /api/genbot (xem app.ts). Không bao giờ trả khoá ra ngoài. */
export function genbotBotsRoutes(ctx: ServerContext, deps: GenbotDeps = {}): Hono {
  const r = new Hono();
  loadGenbotDevice(ctx);
  const fail = (c: { json: (b: unknown, s: number) => Response }, e: unknown) => {
    if (e instanceof GenbotLinkError) return c.json({ error: e.message, code: e.code }, e.status);
    return c.json({ error: 'Lỗi không rõ khi gọi GenBot.', code: 'GENBOT_ERROR' }, 500);
  };
  r.get('/bots', async (c) => {
    try {
      return c.json(await listGenbotBots(ctx, deps));
    } catch (e) {
      return fail(c, e);
    }
  });
  // Thẻ hover trên sơ đồ Founder Agentic OS: bot làm gì, skills đang bật, kết nối MCP.
  r.get('/bots/:id/profile', async (c) => {
    try {
      return c.json(await getGenbotBotProfile(c.req.param('id'), deps));
    } catch (e) {
      return fail(c, e);
    }
  });
  // Bot nào đang làm / chờ duyệt ngay lúc này (Bot City). Lần gọi đầu mở kết nối SSE tới GenBot.
  r.get('/activity', (c) => c.json(genbotActivity.snapshot()));
  r.post('/bots/:id/link', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { replaceKey?: unknown; key?: unknown } | null;
    const key = typeof body?.key === 'string' ? body.key.trim().slice(0, 500) : undefined;
    try {
      return c.json(await linkGenbotBot(ctx, c.req.param('id'), { replaceKey: body?.replaceKey === true, key }, deps));
    } catch (e) {
      return fail(c, e);
    }
  });
  // Ghép đôi AIOS với GenBot như một thiết bị (mã tạo ở GenBot › Settings › Devices). Không trả token ra ngoài.
  r.get('/device', (c) => c.json(genbotDeviceStatus(ctx)));
  r.post('/device', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { code?: unknown } | null;
    if (typeof body?.code !== 'string' || !body.code.trim()) return c.json({ error: 'Nhập mã ghép đôi.' }, 400);
    try {
      return c.json(await pairGenbot(ctx, body.code.slice(0, 200), { fetch: deps.fetch, ui: deps.ui }));
    } catch (e) {
      if (e instanceof GenbotPairError) return c.json({ error: e.message }, e.status);
      throw e;
    }
  });
  r.delete('/device', async (c) => c.json(await unpairGenbot(ctx)));
  // Cách dễ hơn mã: app GenBot hiện thẻ kèm mã, chủ bấm Allow.
  r.post('/device/login', async (c) => {
    try {
      return c.json(await startGenbotLogin(ctx, { fetch: deps.fetch, ui: deps.ui }));
    } catch (e) {
      if (e instanceof GenbotPairError) return c.json({ error: e.message }, e.status);
      throw e;
    }
  });
  return r;
}
