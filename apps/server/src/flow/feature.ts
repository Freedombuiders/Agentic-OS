// Việc nền của Google Flow: bật tiến trình chủ flow-mcp, đăng ký MCP "flow" vào GenBot (thử lại mỗi phút đến khi được, rồi 10 phút/lần).
import type { Feature } from '../context.js';
import { initFlowConfig, startFlow, stopFlow } from './engine.js';
import { ensureFlowMcp } from './genbot-mcp.js';

let reg: NodeJS.Timeout | null = null;
let stopped = true;

export const flowFeature: Feature = {
  name: 'flow',
  start(ctx) {
    stopped = false;
    initFlowConfig(ctx.dataDir);
    void startFlow().catch(() => {});
    const scheduleReg = (ms: number) => {
      if (stopped) return;
      reg = setTimeout(async () => {
        const s = await ensureFlowMcp(ctx).catch(() => null);
        scheduleReg(s?.registered ? 10 * 60_000 : 60_000);
      }, ms);
      reg.unref();
    };
    scheduleReg(8_000); // chờ GenBot bật xong
  },
  stop() {
    stopped = true;
    if (reg) clearTimeout(reg);
    reg = null;
    stopFlow();
  },
};
