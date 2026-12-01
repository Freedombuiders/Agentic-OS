import type { Feature, ServerContext } from '../../context.js';
import { getComposioService } from '../../composio/service.js';
import { weeklyAnalyst } from './analyst.js';
import { runExtraSync } from './extra-sync.js';

const EVERY_MS = 60 * 60_000;
let timer: NodeJS.Timeout | null = null;
let first: NodeJS.Timeout | null = null;

/** Mỗi 60 phút: đồng bộ số đo phụ; kiểm đến hạn Analyst hằng tuần (Thứ Hai 08:00 giờ Việt Nam). */
export const channelFeature: Feature = {
  name: 'marketing-channel',
  start(ctx: ServerContext) {
    const tick = async () => {
      try {
        if (getComposioService(ctx).client()) await runExtraSync(ctx);
        await weeklyAnalyst(ctx);
      } catch (e) { ctx.log(`channel tick: ${(e as Error).message}`); }
    };
    first = setTimeout(() => void tick(), 120_000);
    timer = setInterval(() => void tick(), EVERY_MS);
    first.unref?.(); timer.unref?.();
  },
  stop() {
    if (first) clearTimeout(first);
    if (timer) clearInterval(timer);
    first = timer = null;
  },
};
