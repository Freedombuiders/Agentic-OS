// Tiến trình nền Daily Ops: nạp đội mặc định lần đầu, đọc tin bot Telegram (long-poll), nhắc check-in/out và gửi báo cáo.
import type { Feature } from '../context.js';
import { dailyOps } from './service.js';

let current: ReturnType<typeof dailyOps> | null = null;

export const dailyOpsFeature: Feature = {
  name: 'daily-ops',
  start(ctx) {
    current = dailyOps(ctx);
    current.start();
  },
  stop() {
    current?.stop();
    current = null;
  },
};
