import type { ZaloManager } from '../zalo/manager.js';
import type { ZaloApiLike } from '../zalo/types.js';
import type { ServerContext } from '../context.js';

/** Lỗi nghiệp vụ có mã HTTP, route đổi thành { error }. */
export class OutreachError extends Error {
  constructor(public status: 400 | 404 | 409 | 502, message: string) {
    super(message);
  }
}

export const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => { const t = setTimeout(r, ms); t.unref?.(); }) : Promise.resolve());

/** Gọi API Zalo qua manager, ném OutreachError nếu nick chưa kết nối / Zalo báo lỗi. */
export async function callApi<T>(mgr: ZaloManager, accountId: string, fn: (api: ZaloApiLike) => Promise<T>): Promise<T> {
  const r = await mgr.withApi(accountId, fn);
  if (!r.ok) throw new OutreachError(r.code === 'NOT_CONNECTED' ? 409 : 502, r.message);
  return r.value;
}

export async function requireAccount(ctx: ServerContext, accountId: string): Promise<void> {
  if (!await ctx.db.prepare('SELECT 1 FROM zalo_accounts WHERE id=? AND channel=\'zalo\'').get(accountId)) throw new OutreachError(404, 'Không tìm thấy nick Zalo.');
}
