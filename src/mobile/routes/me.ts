// GET /mobile/me (read): which device this is and which machine it talks to. The phone calls it to check a stored token.
// DELETE /mobile/me (read): the phone unpairs itself; its token stops working at once. Any paired phone may end its own
// pairing, so it only needs the lowest scope.
import type { MobileMeResponse } from '../../../packages/api-types/src/index.js';
import { mobileError } from '../auth.js';
import { deviceJson } from '../devices.js';
import type { MobileRouteContext, createMobileRouter } from './index.js';

export function meRoutes(r: ReturnType<typeof createMobileRouter>, ctx: MobileRouteContext): void {
  r.get('/mobile/me', 'read', (c) => {
    const me = ctx.identity();
    if (!me) return mobileError(c, 503, 'not_enabled', 'Máy chưa bật kết nối điện thoại.');
    return c.json({ device: deviceJson(c.var.device), machine: { id: me.machineId, label: me.machineLabel } } satisfies MobileMeResponse);
  });

  r.delete('/mobile/me', 'read', (c) => {
    ctx.devices.revoke(c.var.device.id);
    ctx.onUnpaired?.(c.var.device);
    return c.json({ ok: true });
  });
}
