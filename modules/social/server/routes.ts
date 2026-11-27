// HTTP routes under /api/m/social. Read-only towards the platforms: nothing here posts or writes to a channel.
import type { Context, Hono } from 'hono';

import { SOCIAL_PLATFORMS, type SocialPlatform } from '../../_lib/social-stats/index.js';
import { channelPage, overview } from './dashboard.js';
import { SocialError, type Social } from './service.js';

const CODES: Record<number, string> = { 400: 'bad_request', 404: 'not_found', 409: 'conflict', 412: 'precondition_failed', 429: 'rate_limited', 502: 'upstream' };

function fail(c: Context, err: unknown) {
  if (err instanceof SocialError) {
    return c.json({ error: { code: CODES[err.status] ?? 'error', message: err.message } }, err.status as 400);
  }
  throw err;
}

const notReady = (c: Context) => c.json({ error: { code: 'not_ready', message: 'Module Mạng xã hội chưa chạy.' } }, 503);

export function registerRoutes(app: Hono, social: () => Social | null): void {
  app.get('/overview', (c) => {
    const s = social();
    return s ? c.json(overview(s, c.req.query('days'))) : notReady(c);
  });

  app.get('/channel/:platform', (c) => {
    const s = social();
    if (!s) return notReady(c);
    const platform = c.req.param('platform') as SocialPlatform;
    if (!SOCIAL_PLATFORMS.includes(platform)) return c.json({ error: { code: 'not_found', message: 'Chỉ có YouTube và Instagram.' } }, 404);
    return c.json(channelPage(s, platform, c.req.query('days'), c.req.query('milestone')));
  });

  app.get('/connections', async (c) => {
    const s = social();
    return s ? c.json(await s.connections()) : notReady(c);
  });

  app.post('/accounts', async (c) => {
    const s = social();
    if (!s) return notReady(c);
    const body = (await c.req.json().catch(() => ({}))) as { platform?: SocialPlatform; connectionId?: string };
    try {
      return c.json(await s.link(body.platform as SocialPlatform, String(body.connectionId ?? '')), 201);
    } catch (err) {
      return fail(c, err);
    }
  });

  app.delete('/accounts/:id', (c) => {
    const s = social();
    if (!s) return notReady(c);
    try {
      s.unlink(c.req.param('id'));
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err);
    }
  });

  app.post('/refresh', async (c) => {
    const s = social();
    if (!s) return notReady(c);
    try {
      return c.json(await s.refresh());
    } catch (err) {
      return fail(c, err);
    }
  });
}
