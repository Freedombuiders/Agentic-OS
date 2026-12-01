import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { ingestMessage, ingestReaction, ingestUndo } from './ingest.js';
import { ingestHistoryMessage, finalizeHistoryConversations } from './history.js';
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
      resolvePerson: (a, u) => mgr.queuePerson(a, u),
      lookupProfile: (a, p, k) => mgr.lookupProfile(a, p, k),
    }),
  );
  mgr.setHistoryHandler({
    ingest: (m) => ingestHistoryMessage(ctx, m),
    finalize: (a, ids) => finalizeHistoryConversations(ctx, a, ids, mgr.now().getTime()),
  });
  mgr.setEventHandler((accountId, kind, raw) => {
    if (kind === 'reaction') ingestReaction(ctx, accountId, raw);
    else ingestUndo(ctx, accountId, raw);
  });
}
