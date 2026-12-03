// Việc nền của Video Studio: bật bộ dựng LumReels, đăng ký MCP "lumreels" vào GenBot, theo dõi việc đang dựng (10 giây/lần).
import type { Feature } from '../context.js';
import { initEngineConfig, startEngine, stopEngine } from './engine.js';
import { ensureLumreelsMcp } from './genbot-mcp.js';
import { pollStudioJobs } from './service.js';

let poll: NodeJS.Timeout | null = null;
let reg: NodeJS.Timeout | null = null;
let stopped = true;

export const studioFeature: Feature = {
  name: 'studio',
  start(ctx) {
    stopped = false;
    initEngineConfig(ctx.dataDir);
    void startEngine().catch(() => {});
    const scheduleReg = (ms: number) => {
      if (stopped) return;
      reg = setTimeout(async () => {
        const s = await ensureLumreelsMcp(ctx).catch(() => null);
        scheduleReg(s?.registered ? 10 * 60_000 : 60_000);
      }, ms);
      reg.unref();
    };
    scheduleReg(6_000); // chờ GenBot bật xong
    let busy = false;
    poll = setInterval(() => {
      if (busy) return;
      busy = true;
      void pollStudioJobs(ctx).finally(() => {
        busy = false;
      });
    }, 10_000);
    poll.unref();
  },
  stop() {
    stopped = true;
    if (poll) clearInterval(poll);
    if (reg) clearTimeout(reg);
    poll = null;
    reg = null;
    stopEngine();
  },
};
