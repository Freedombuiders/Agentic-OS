// T25 push routes.
//   PUT /mobile/push-token { token|null, quietHours?, utcOffsetMinutes? }  read   the phone registers (or drops) its Expo
//       push token and its quiet hours. Any paired phone may ask to be told about new items, so the lowest scope.
//   GET /mobile/push/:ref                                                   read   what a notification was about: the
//       notification itself carries only an opaque ref (push.ts), the details come over the tunnel.
import { z } from 'zod';
import type { MobilePushRefResponse } from '../../../packages/api-types/src/index.js';
import { mobileError } from '../auth.js';
import { isExpoPushToken, isHhmm } from '../push.js';
import { targetOf } from './attention.js';
import type { MobileRouteContext, createMobileRouter } from './index.js';

const input = z
  .object({
    token: z.string().max(256).nullable(),
    quietHours: z.object({ start: z.string().refine(isHhmm), end: z.string().refine(isHhmm) }).strict().nullable().optional(),
    utcOffsetMinutes: z.number().int().min(-14 * 60).max(14 * 60).optional(),
  })
  .strict();

export function pushRoutes(r: ReturnType<typeof createMobileRouter>, ctx: MobileRouteContext): void {
  r.put('/mobile/push-token', 'read', async (c) => {
    const push = ctx.push;
    if (!push) return mobileError(c, 503, 'unavailable', 'Máy chưa hỗ trợ thông báo.');
    const parsed = input.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success || (parsed.data.token !== null && !isExpoPushToken(parsed.data.token))) {
      return mobileError(c, 400, 'bad_request', 'Mã thông báo không hợp lệ.');
    }
    const { token, quietHours, utcOffsetMinutes } = parsed.data;
    ctx.devices.setPushToken(c.var.device.id, token);
    const prev = push.getPrefs(c.var.device.id);
    push.setPrefs(c.var.device.id, {
      quietHours: quietHours === undefined ? prev.quietHours : quietHours,
      utcOffsetMinutes: utcOffsetMinutes ?? prev.utcOffsetMinutes,
    });
    return c.json({ ok: true });
  });

  r.get('/mobile/push/:ref', 'read', (c) => {
    const ref = c.req.param('ref');
    const hit = ref && /^[A-Za-z0-9_-]{8,64}$/.test(ref) ? ctx.push?.resolveRef(ref) : null;
    if (!hit) return mobileError(c, 404, 'not_found', 'Thông báo này đã cũ. Mở Cần bạn để xem.');
    const target = hit.keys.length === 1 ? targetOf(ctx.attention.list().find((a) => a.key === hit.keys[0])) : { type: 'attention' as const };
    return c.json({ target, count: hit.keys.length } satisfies MobilePushRefResponse);
  });
}
