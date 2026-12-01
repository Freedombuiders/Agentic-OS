import type { ServerContext } from '../context.js';
import { ZaloManager } from './manager.js';
import { createZcaLib } from './zca-adapter.js';
import type { ZaloLibLike } from './types.js';

const managers = new WeakMap<ServerContext, ZaloManager>();

/** Một ZaloManager cho mỗi ServerContext. Test truyền `lib` giả ở lần gọi đầu. */
export function getZaloManager(ctx: ServerContext, opts?: { lib?: ZaloLibLike; echoDelayMs?: number; profileDelayMs?: number; now?: () => Date }): ZaloManager {
  let m = managers.get(ctx);
  if (!m) {
    m = new ZaloManager(ctx, opts?.lib ?? createZcaLib(), opts);
    managers.set(ctx, m);
  }
  return m;
}
