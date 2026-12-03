// Việc nền của Kết nối: kiểm sức khoẻ + làm mới token (lần đầu sau 30 giây, rồi 30 phút/lần).
import type { Feature, ServerContext } from '../context.js';
import { getConnectionsService } from './service.js';

export function createConnectionsFeature(): Feature {
  let first: NodeJS.Timeout | null = null;
  let timer: NodeJS.Timeout | null = null;
  let svcCtx: ServerContext | null = null;
  let busy = false;

  const run = async (ctx: ServerContext) => {
    if (busy) return;
    busy = true;
    try { await getConnectionsService(ctx).sweep(); } catch (e) { ctx.log(`connections: quét lỗi (${e instanceof Error ? e.message : e})`); } finally { busy = false; }
  };

  return {
    name: 'connections',
    start(ctx) {
      svcCtx = ctx;
      first = setTimeout(() => void run(ctx), 30_000);
      first.unref();
      timer = setInterval(() => void run(ctx), 30 * 60_000);
      timer.unref();
    },
    async stop() {
      if (first) clearTimeout(first);
      if (timer) clearInterval(timer);
      first = timer = null;
      if (svcCtx) await getConnectionsService(svcCtx).closeAll();
    },
  };
}

export const connectionsFeature = createConnectionsFeature();
