import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { jarvisLiveUpdateSchema, jarvisScreenSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { GenbotLinkError } from '../genbot/bots.js';
import { buildBrief } from './brief.js';
import { emitJarvis, setScreen, subscribeJarvis } from './events.js';
import { endJarvisCall, ensureJarvisBot, fetchTranscript, JarvisCallError, jarvisStatus, setCeoBot, startJarvisCall, updateLive, type JarvisGenbotDeps } from './genbot.js';

export function jarvisRoutes(ctx: ServerContext, deps: JarvisGenbotDeps = {}) {
  const app = new Hono();
  const fail = (c: import('hono').Context, e: unknown) => {
    if (e instanceof GenbotLinkError) {
      const status = (e.code === 'GENBOT_DOWN' ? 503 : e.status) as 400 | 502 | 503;
      return c.json({ error: e.code === 'GENBOT_DOWN' ? 'Chưa thấy GenBot đang chạy. Mở app GenBot rồi thử lại.' : e.message }, status);
    }
    return c.json({ error: e instanceof Error ? e.message : 'Lỗi không rõ.' }, 500);
  };

  app.get('/status', async (c) => c.json(await jarvisStatus(ctx, deps)));
  app.post('/setup', async (c) => {
    try {
      return c.json(await ensureJarvisBot(ctx, deps));
    } catch (e) {
      return fail(c, e);
    }
  });
  app.put('/live', async (c) => {
    const parsed = jarvisLiveUpdateSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    try {
      return c.json(await updateLive(ctx, parsed.data, deps));
    } catch (e) {
      return fail(c, e);
    }
  });
  app.put('/ceo', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { botId?: unknown } | null;
    if (typeof body?.botId !== 'string' || !/^[\w-]{1,128}$/.test(body.botId)) return c.json({ error: 'Cần botId.' }, 400);
    try {
      return c.json(await setCeoBot(ctx, body.botId, deps));
    } catch (e) {
      return fail(c, e);
    }
  });
  // Gọi Jarvis bằng nút của AIOS: body {sdp} (lời mời WebRTC của trình duyệt) → {callId, sdp} (lời đáp).
  app.post('/call/start', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { sdp?: unknown } | null;
    if (typeof body?.sdp !== 'string' || !body.sdp.startsWith('v=0') || body.sdp.length > 100_000) return c.json({ error: 'Missing a valid SDP offer.' }, 400);
    try {
      return c.json(await startJarvisCall(ctx, body.sdp, deps));
    } catch (e) {
      if (e instanceof JarvisCallError) return c.json({ error: e.message, fallback: e.fallback }, e.status);
      return fail(c, e);
    }
  });
  app.post('/call/end', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { callId?: unknown } | null;
    if (typeof body?.callId !== 'string' || !/^[\w-]{1,128}$/.test(body.callId)) return c.json({ error: 'Missing callId.' }, 400);
    try {
      await endJarvisCall(body.callId, deps);
      return c.json({ ok: true });
    } catch (e) {
      return fail(c, e);
    }
  });
  app.get('/brief', async (c) => c.json(await buildBrief(ctx)));
  // Phụ đề cuộc gọi: ?thread=<id luồng GenBot>&since=<ms>
  app.get('/transcript', async (c) => {
    const thread = c.req.query('thread') ?? '';
    if (!/^[\w-]{1,128}$/.test(thread)) return c.json({ error: 'Thiếu hoặc sai thread.' }, 400);
    const since = Number(c.req.query('since') ?? 0) || 0;
    try {
      return c.json({ lines: await fetchTranscript(thread, since, deps) });
    } catch (e) {
      return fail(c, e);
    }
  });
  app.post('/screen', async (c) => {
    const parsed = jarvisScreenSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    setScreen(parsed.data);
    return c.json({ ok: true });
  });
  app.get('/events', (c) =>
    streamSSE(c, async (stream) => {
      let open = true;
      const unsub = subscribeJarvis((e) => void stream.writeSSE({ event: 'jarvis', data: JSON.stringify(e) }).catch(() => {}));
      stream.onAbort(() => {
        open = false;
        unsub();
      });
      await stream.write(': hello\n\n');
      while (open) {
        await stream.sleep(20_000);
        if (open) await stream.write(': ping\n\n').catch(() => (open = false));
      }
    }),
  );
  return app;
}
export { emitJarvis };
