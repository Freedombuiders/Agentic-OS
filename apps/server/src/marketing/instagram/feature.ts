import type { Feature, ServerContext } from '../../context.js';
import { getComposioService } from '../../composio/service.js';
import { runInstagramSync } from './sync.js';

let timer: NodeJS.Timeout | null = null;
let first: NodeJS.Timeout | null = null;

export const instagramFeature: Feature = {
  name: 'marketing-instagram',
  start(ctx: ServerContext) {
    const tick = () => {
      if (!getComposioService(ctx).client()) return;
      void runInstagramSync(ctx).catch((e) => ctx.log(`instagram: ${(e as Error).message}`));
    };
    first = setTimeout(tick, 20_000);
    timer = setInterval(tick, 60 * 60_000);
    first.unref?.(); timer.unref?.();
  },
  stop() {
    if (first) clearTimeout(first);
    if (timer) clearInterval(timer);
    first = timer = null;
  },
};
