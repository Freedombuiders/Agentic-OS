import type { Feature } from '../../context.js';
import { getAnalyzer } from './run.js';

const TICK_MS = 30 * 60_000;
const RECENT_PER_TICK = 20;
let timer: NodeJS.Timeout | null = null;
let first: NodeJS.Timeout | null = null;

/** Mỗi 30 phút: phân tích bài sắp đăng (rẻ), rồi tối đa 20 bài đã đăng chưa phân tích (lấp dần trong hạn mức GenBot). */
export const analysisFeature: Feature = {
  name: 'marketing-analysis',
  start(ctx) {
    const tick = async () => {
      const a = getAnalyzer(ctx);
      if (a.running) return;
      try {
        await a.run({ scope: 'upcoming' });
        if (!a.lastError) await a.run({ scope: 'recent', limit: RECENT_PER_TICK });
      } catch (e) {
        ctx.log(`analysis tick: ${(e as Error).message}`);
      }
    };
    first = setTimeout(() => void tick(), 90_000);
    timer = setInterval(() => void tick(), TICK_MS);
    first.unref();
    timer.unref();
  },
  stop() {
    if (timer) clearInterval(timer);
    if (first) clearTimeout(first);
    timer = first = null;
  },
};
