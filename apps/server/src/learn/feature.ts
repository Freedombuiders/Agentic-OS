import type { Feature } from '../context.js';
import { getLearnService, type LearnService } from './service.js';

let svc: LearnService | null = null;

/** Mỗi 30 phút: đồng bộ bài → ghi chú, xét sổ bài học, viết bù tổng kết tuần. Chưa chọn thư mục thì không làm gì. */
export const learnFeature: Feature = {
  name: 'learn',
  start(ctx) {
    svc = getLearnService(ctx);
    svc.startTimer();
  },
  stop() {
    svc?.stopTimer();
    svc = null;
  },
};
