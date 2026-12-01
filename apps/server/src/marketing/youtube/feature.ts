import type { Feature, ServerContext } from '../../context.js';
import { getComposioService } from '../../composio/service.js';
import { runYoutubeSync } from './sync.js';

let timer: NodeJS.Timeout | null = null;
let first: NodeJS.Timeout | null = null;

export const youtubeFeature: Feature = {
  name: 'marketing-youtube',
  start(ctx: ServerContext) {
    const tick = () => {
      if (!getComposioService(ctx).client()) return;
      void runYoutubeSync(ctx).catch((e) => ctx.log(`youtube: ${(e as Error).message}`));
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
