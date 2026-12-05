// Vòng gửi lại việc đang xếp hàng (agent_tasks.status = 'queued') mỗi 10 giây. main.ts: features.push(agentTasksFeature).
import type { Feature } from '../context.js';
import { pumpAgentTasks } from './service.js';

export const PUMP_EVERY_MS = 10_000;
let timer: NodeJS.Timeout | null = null;
let busy = false;

export const agentTasksFeature: Feature = {
  name: 'agent-tasks',
  start(ctx) {
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      if (busy) return;
      busy = true;
      pumpAgentTasks(ctx)
        .catch((e) => ctx.log(`agent-tasks: hàng đợi lỗi: ${(e as Error).message}`))
        .finally(() => { busy = false; });
    }, PUMP_EVERY_MS);
    timer.unref();
  },
  stop() {
    if (timer) clearInterval(timer);
    timer = null;
  },
};
