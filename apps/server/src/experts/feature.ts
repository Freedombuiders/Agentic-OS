import type { Feature, ServerContext } from '../context.js';
import { getExpertsService } from './service.js';

let started: ServerContext | null = null;

/** Lịch quét hằng ngày của "Theo dõi chuyên gia": cứ 5 phút xem đã đến giờ chủ chọn chưa (mặc định tắt). */
export const expertsFeature: Feature = {
  name: 'experts',
  start(ctx) {
    started = ctx;
    getExpertsService(ctx).start();
  },
  async stop() {
    if (started) await getExpertsService(started).stop();
    started = null;
  },
};
