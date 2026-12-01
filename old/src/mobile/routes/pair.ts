// POST /mobile/pair { ticket, label, scopes? } → { token, device, machine }
// The phone got the ticket from the cloud (POST /machines/:id/pair-ticket). The machine checks it (tickets.ts), burns its
// jti and creates the device in one transaction, and returns a device token once. The cloud is not called again.
import { z } from 'zod';
import type { MobilePairResponse } from '../../../packages/api-types/src/index.js';
import { mobileError } from '../auth.js';
import { DEVICE_SCOPES, MAX_ACTIVE_DEVICES, TicketUsedError, TooManyDevicesError, deviceJson } from '../devices.js';
import { TicketError, type TicketFailure } from '../tickets.js';
import { MobileCloudError } from '../cloud.js';
import type { MobileRouteContext, createMobileRouter } from './index.js';

const TICKET_MESSAGES: Record<TicketFailure | 'used', string> = {
  malformed: 'Vé ghép máy không hợp lệ.',
  bad_signature: 'Vé ghép máy không có chữ ký đúng của cloud.',
  unknown_key: 'Vé ghép máy ký bằng khoá cloud không biết.',
  expired: 'Vé ghép máy đã hết hạn. Xin vé mới trên điện thoại.',
  not_yet_valid: 'Vé ghép máy chưa có hiệu lực. Kiểm tra đồng hồ của máy.',
  wrong_machine: 'Vé này dành cho máy khác.',
  wrong_user: 'Vé này của một tài khoản cloud khác với tài khoản đăng nhập trên máy.',
  wrong_issuer: 'Vé ghép máy không do AgenticOS Cloud cấp.',
  used: 'Vé ghép máy đã được dùng. Xin vé mới trên điện thoại.',
};

const input = z.object({
  ticket: z.string().min(10).max(4096),
  label: z.string().trim().min(1).max(80),
  scopes: z.array(z.enum(DEVICE_SCOPES as [string, ...string[]])).max(DEVICE_SCOPES.length).optional(),
});

export function pairRoutes(r: ReturnType<typeof createMobileRouter>, ctx: MobileRouteContext): void {
  r.pairing('/mobile/pair', async (c) => {
    const limited = ctx.pairLimiter.hit('pair');
    if (!limited.ok) {
      c.header('Retry-After', String(limited.retryAfterSec));
      return mobileError(c, 429, 'rate_limited', 'Quá nhiều lần ghép máy. Thử lại sau ít phút.');
    }
    const me = ctx.identity();
    if (!me) return mobileError(c, 503, 'not_enabled', 'Máy chưa bật kết nối điện thoại.');
    const parsed = input.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return mobileError(c, 400, 'bad_request', 'Cần vé ghép máy và tên điện thoại.');

    let ticket;
    try {
      ticket = await ctx.verifyTicket(parsed.data.ticket);
    } catch (e) {
      if (e instanceof TicketError) return mobileError(c, 401, 'invalid_ticket', TICKET_MESSAGES[e.reason], { reason: e.reason });
      if (e instanceof MobileCloudError) return mobileError(c, 503, 'cloud_unreachable', 'Máy không lấy được khoá của cloud để kiểm vé. Thử lại sau.');
      throw e;
    }
    try {
      const scopes = (parsed.data.scopes ?? DEVICE_SCOPES) as (typeof DEVICE_SCOPES)[number][];
      const { token, device } = ctx.devices.pair({ jti: ticket.jti, label: parsed.data.label, scopes, cloudUserId: ticket.sub });
      ctx.onPaired?.(device);
      return c.json({ token, device: deviceJson(device), machine: { id: me.machineId, label: me.machineLabel } } satisfies MobilePairResponse);
    } catch (e) {
      if (e instanceof TicketUsedError) return mobileError(c, 401, 'invalid_ticket', TICKET_MESSAGES.used, { reason: 'used' });
      if (e instanceof TooManyDevicesError) return mobileError(c, 409, 'too_many_devices', `Máy đã ghép đủ ${MAX_ACTIVE_DEVICES} điện thoại. Thu hồi bớt ở Cài đặt › Điện thoại trên máy tính.`);
      throw e;
    }
  });
}
