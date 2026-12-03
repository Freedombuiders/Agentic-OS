import type { Feature } from '../../context.js';
import { weeklyAudit } from './runner.js';

const EVERY_MS = 10 * 60_000;
let timer: NodeJS.Timeout | null = null;
let first: NodeJS.Timeout | null = null;

/** Mỗi 10 phút kiểm đến hạn audit hằng tuần (Thứ Hai 08:30 giờ Việt Nam, sau Analyst). */
export const contentAuditFeature: Feature = {
  name: 'content-audit',
  start(ctx) {
    const tick = async () => {
      try { await weeklyAudit(ctx); } catch (e) { ctx.log(`content-audit tick: ${(e as Error).message}`); }
    };
    first = setTimeout(() => void tick(), 150_000);
    timer = setInterval(() => void tick(), EVERY_MS);
    first.unref?.(); timer.unref?.();
  },
  stop() {
    if (first) clearTimeout(first);
    if (timer) clearInterval(timer);
    first = timer = null;
  },
};
