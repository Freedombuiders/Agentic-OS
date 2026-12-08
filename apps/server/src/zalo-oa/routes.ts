// [BW] /api/zalo-oa: cấu hình Zalo OA, kiểm kết nối, hỏi tin ngay, webhook (công khai, kiểm chữ ký).
// Lưu/xoá khoá (PUT/DELETE /config) chỉ quản trị: xem apps/server/src/auth/policy.ts.
import { Hono } from 'hono';
import type { ServerContext } from '../context.js';
import { OaError } from './client.js';
import { connect, disconnect, handleWebhook, oaStatus, pollOnce, saveConfig, type OaConfigInput } from './service.js';

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Lỗi không rõ.');

export function zaloOaRoutes(ctx: ServerContext): Hono {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof OaError) return c.json({ error: err.message }, 400);
    ctx.log(`[zalo-oa] lỗi: ${errMsg(err)}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  app.get('/status', (c) => c.json(oaStatus(ctx)));

  app.put('/config', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const str = (k: string) => (typeof b[k] === 'string' ? (b[k] as string).slice(0, 2000) : undefined);
    const input: OaConfigInput = {
      appId: str('appId'),
      secretKey: str('secretKey'),
      oaSecretKey: str('oaSecretKey'),
      accessToken: str('accessToken'),
      refreshToken: str('refreshToken'),
      pollEnabled: typeof b.pollEnabled === 'boolean' ? b.pollEnabled : undefined,
    };
    return c.json(await saveConfig(ctx, input));
  });

  app.delete('/config', (c) => c.json(disconnect(ctx)));

  app.post('/test', async (c) => c.json(await connect(ctx)));

  app.post('/poll', async (c) => {
    try {
      const r = await pollOnce(ctx);
      return c.json({ ...r, status: oaStatus(ctx) });
    } catch (e) {
      return c.json({ error: errMsg(e), status: oaStatus(ctx) }, 400);
    }
  });

  // Zalo gọi vào đây (cần địa chỉ công khai, ví dụ qua Cloudflare Tunnel). Không cần đăng nhập; chữ ký sai thì bỏ.
  app.post('/webhook', async (c) => {
    const raw = await c.req.text();
    const r = handleWebhook(ctx, raw, c.req.header('x-zevent-signature'));
    if (!r.ok) ctx.log(`[zalo-oa] webhook bị bỏ: ${r.reason}`);
    return c.json({ ok: r.ok }, r.ok ? 200 : 401);
  });

  return app;
}
