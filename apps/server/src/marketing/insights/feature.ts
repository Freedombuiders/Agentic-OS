import type { Feature, ServerContext } from '../../context.js';
import { getComposioService } from '../../composio/service.js';
import { runInsightsSync } from './sync.js';

const EVERY_MS = 30 * 60_000;
let timer: NodeJS.Timeout | null = null;
let first: NodeJS.Timeout | null = null;

export const insightsFeature: Feature = {
  name: 'marketing-insights',
  start(ctx: ServerContext) {
    const tick = () => {
      if (!getComposioService(ctx).client()) return;
      void runInsightsSync(ctx).catch((e) => ctx.log(`insights: ${(e as Error).message}`));
    };
    first = setTimeout(tick, 10_000);
    timer = setInterval(tick, EVERY_MS);
    first.unref?.(); timer.unref?.();
  },
  stop() {
    if (first) clearTimeout(first);
    if (timer) clearInterval(timer);
    first = timer = null;
  },
};
