// Việc nền của MCP "aios": tự đăng ký vào GenBot khi GenBot chạy (60 giây/lần tới khi xong, rồi 10 phút/lần kiểm lại)
// và ghép nội dung với bài đã đăng mỗi 5 phút.
import type { Feature, ServerContext } from '../context.js';
import { linkPending } from './content.js';
import { ensureRegistered } from './genbot-link.js';
import { autoRegister } from './settings.js';

export function createMcpFeature(): Feature {
  let linkTimer: NodeJS.Timeout | null = null;
  let regTimer: NodeJS.Timeout | null = null;
  let stopped = false;

  const scheduleReg = (ctx: ServerContext, ms: number) => {
    if (stopped) return;
    regTimer = setTimeout(async () => {
      let next = 60_000;
      if (autoRegister(ctx)) {
        const s = await ensureRegistered(ctx);
        if (s.registered) next = 10 * 60_000;
      } else next = 10 * 60_000;
      scheduleReg(ctx, next);
    }, ms);
    regTimer.unref();
  };

  return {
    name: 'mcp',
    start(ctx) {
      stopped = false;
      scheduleReg(ctx, 5_000); // chờ GenBot supervisor bật GenBot trước
      linkTimer = setInterval(() => {
        try {
          const n = linkPending(ctx);
          if (n) ctx.log(`mcp: đã ghép ${n} nội dung với bài đã đăng`);
        } catch (e) {
          ctx.log(`mcp: ghép nội dung lỗi (${e instanceof Error ? e.message : e})`);
        }
      }, 5 * 60_000);
      linkTimer.unref();
    },
    stop() {
      stopped = true;
      if (linkTimer) clearInterval(linkTimer);
      if (regTimer) clearTimeout(regTimer);
    },
  };
}

export const mcpFeature = createMcpFeature();
