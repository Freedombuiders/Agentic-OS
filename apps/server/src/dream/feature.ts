import type { Feature, ServerContext } from '../context.js';
import { getAnalysisQueue } from './analyze.js';
import { createIdeaFromAnalysis, runRules } from './library.js';
import { getDreamService, type DreamService } from './service.js';
import { kaneFeature } from '../kane/feature.js';
import { getThumbCache } from './thumbs.js';

let svc: DreamService | null = null;
let started: ServerContext | null = null;

/** Đưa một video vào hàng đợi phân tích do quy tắc tự động. Trả true khi thật sự có lượt mới cần chạy. */
export function enqueueAuto(ctx: ServerContext, videoId: string): boolean {
  const before = getAnalysisQueue(ctx).get(videoId);
  if (before && before.status !== 'error') return false;
  getAnalysisQueue(ctx).enqueue(videoId, 'auto');
  return true;
}

/**
 * Nối các phần Dream 100:
 * quét xong → chạy quy tắc tự động → hàng đợi phân tích → phân tích xong → tạo Ý tưởng.
 * Dán link video có "Phân tích ngay" → hàng đợi phân tích.
 */
export function wireDream(ctx: ServerContext): DreamService {
  const s = getDreamService(ctx);
  const queue = getAnalysisQueue(ctx);
  queue.onDone = (videoId, _result, trigger) => {
    createIdeaFromAnalysis(ctx, videoId, trigger);
  };
  s.onScanDone = () => {
    const n = runRules(ctx, (videoId) => enqueueAuto(ctx, videoId));
    if (n) ctx.log(`dream: quy tắc tự động đưa ${n} video đi phân tích`);
    // Lưu ảnh bìa mới quét được khi link còn hạn.
    prefetchThumbs(ctx);
  };
  s.onVideoAdded = (videoId, analyze) => {
    if (analyze) queue.enqueue(videoId, 'manual');
  };
  return s;
}

function prefetchThumbs(ctx: ServerContext): void {
  void getThumbCache(ctx).prefetchMissing()
    .then((n) => { if (n) ctx.log(`dream: đã lưu ${n} ảnh bìa video`); })
    .catch((e) => ctx.log(`dream: lưu ảnh bìa lỗi: ${(e as Error).message}`));
}

export const dreamFeature: Feature = {
  name: 'dream',
  start(ctx) {
    started = ctx;
    svc = wireDream(ctx);
    svc.startTimer();
    getAnalysisQueue(ctx).start();
    prefetchThumbs(ctx);
    // Kho nội dung Kane dùng chung nhịp lịch với Dream 100: chép skill + đề xuất ý tưởng hằng ngày.
    void kaneFeature.start(ctx);
  },
  stop() {
    svc?.stopTimer();
    void kaneFeature.stop();
    if (started) getAnalysisQueue(started).stop();
    svc = null;
    started = null;
  },
};
