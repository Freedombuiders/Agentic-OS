import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { ingestMessage, ingestReaction, ingestUndo } from './ingest.js';
import { ingestHistoryMessage, finalizeHistoryConversations } from './history.js';
import { catchUpBotTurns, scheduleBotTurn, type BotDeliver } from './bot.js';
import { sendImagesInConversation, sendInConversation } from './outbox.js';

const wired = new WeakSet<ServerContext>();
const delivers = new WeakMap<ServerContext, BotDeliver>();

/** Đường gửi của bot (qua ZaloManager; nick Pancake được ZaloManager chuyển sang kênh Pancake). Có sau wireCare. */
export function careDeliver(ctx: ServerContext): BotDeliver | undefined {
  return delivers.get(ctx);
}

/** Nối tin đến của Zalo vào hộp thư care. Gọi nhiều lần vẫn chỉ nối một lần. */
export function wireCare(ctx: ServerContext): void {
  if (wired.has(ctx)) return;
  wired.add(ctx);
  const mgr = getZaloManager(ctx);
  const deliver: BotDeliver = {
    typing: (accountId, threadId) => mgr.typing(accountId, threadId),
    send: (id, text, requestId, attachment, extras) => sendInConversation(ctx, mgr, id, text, 'auto', requestId, attachment, extras),
    sendImages: (id, images, requestId) => sendImagesInConversation(ctx, mgr, id, images, 'auto', requestId),
  };
  delivers.set(ctx, deliver);
  mgr.setMessageHandler(async (m) =>
    await ingestMessage(ctx, m, {
            onCustomerMessage: (id) => scheduleBotTurn(ctx, id, deliver),
            resolvePerson: async (a, u) => await mgr.queuePerson(a, u),
            lookupProfile: (a, p, k) => mgr.lookupProfile(a, p, k),
          }),
  );
  mgr.setHistoryHandler({
    ingest: async (m) => await ingestHistoryMessage(ctx, m),
    finalize: async (a, ids) => {
      await finalizeHistoryConversations(ctx, a, ids, mgr.now().getTime());
      // Tin vào trong lúc server khởi động lại chỉ về qua lịch sử: trả lời bù nếu còn mới.
      const n = await catchUpBotTurns(ctx, a, deliver, mgr.now().getTime());
      if (n) ctx.log(`[care] trả lời bù ${n} hội thoại của nick ${a}`);
    },
  });
  mgr.setEventHandler(async (accountId, kind, raw) => {
    if (kind === 'reaction') await ingestReaction(ctx, accountId, raw);
    else await ingestUndo(ctx, accountId, raw);
  });
}
