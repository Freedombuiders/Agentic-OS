import type { Feature } from '../context.js';
import { resumeScans } from './scan.js';
import { startOutreachScheduler, stopOutreachScheduler } from './scheduler.js';

/** Vòng nền của "Nhóm & gửi hàng loạt Zalo": lịch gửi nhóm, chiến dịch 1-1/kết bạn, và chạy tiếp các lần quét dở. */
export const outreachFeature: Feature = {
  name: 'zalo-outreach',
  async start(ctx) {
    await startOutreachScheduler(ctx);
    await resumeScans(ctx);
  },
  async stop() {
    await stopOutreachScheduler();
  },
};
