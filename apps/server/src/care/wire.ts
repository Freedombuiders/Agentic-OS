import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { ingestMessage } from './ingest.js';
import { scheduleBotTurn } from './bot.js';

const wired = new WeakSet<ServerContext>();

/** Nối tin đến của Zalo vào hộp thư care. Gọi nhiều lần vẫn chỉ nối một lần. */
export function wireCare(ctx: ServerContext): void {
  if (wired.has(ctx)) return;
  wired.add(ctx);
  const mgr = getZaloManager(ctx);
  mgr.setMessageHandler((m) =>
    ingestMessage(ctx, m, {
      onCustomerMessage: (id) => scheduleBotTurn(ctx, id),
      lookupProfile: (a, p) => mgr.lookupProfile(a, p),
    }),
  );
}
