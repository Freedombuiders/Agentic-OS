import type { Feature, ServerContext } from '../context.js';
import { getAnalysisQueue } from './analyze.js';
import { createIdeaFromAnalysis, runRules } from './library.js';
import { runCloneRules } from './clone-picks.js';
import { getDreamService, type DreamService } from './service.js';
import { kaneFeature } from '../kane/feature.js';

let svc: DreamService | null = null;
let started: ServerContext | null = null;

/** Đưa một video vào hàng đợi phân tích do quy tắc tự động. Trả true khi thật sự có lượt mới cần chạy. */
export async function enqueueAuto(ctx: ServerContext, videoId: string): Promise<boolean> {
  const before = await getAnalysisQueue(ctx).get(videoId);
  if (before && before.status !== 'error') return false;
  await getAnalysisQueue(ctx).enqueue(videoId, 'auto');
  return true;
}

/**
 * Nối các phần Dream 100:
 * quét xong → chạy quy tắc tự động → hàng đợi phân tích → phân tích xong → tạo Ý tưởng;
 * quét xong → rule clone → danh sách Đề xuất clone (chủ duyệt rồi giao bot).
 * Dán link video có "Phân tích ngay" → hàng đợi phân tích.
 */
export function wireDream(ctx: ServerContext): DreamService {
  const s = getDreamService(ctx);
  const queue = getAnalysisQueue(ctx);
  queue.onDone = async (videoId, _result, trigger) => {
    await createIdeaFromAnalysis(ctx, videoId, trigger);
  };
  s.onScanDone = async () => {
    const n = await runRules(ctx, async (videoId) => await enqueueAuto(ctx, videoId));
    if (n) ctx.log(`dream: quy tắc tự động đưa ${n} video đi phân tích`);
    const picks = await runCloneRules(ctx);
    if (picks) ctx.log(`dream: rule clone đề xuất thêm ${picks} video`);
  };
  s.onVideoAdded = async (videoId, analyze) => {
    if (analyze) await queue.enqueue(videoId, 'manual');
  };
  return s;
}

export const dreamFeature: Feature = {
  name: 'dream',
  async start(ctx) {
    started = ctx;
    svc = wireDream(ctx);
    svc.startTimer();
    await getAnalysisQueue(ctx).start();
    // Kho nội dung Kane dùng chung nhịp lịch với Dream 100: chép skill + đề xuất ý tưởng hằng ngày.
    await kaneFeature.start(ctx);
  },
  stop() {
    svc?.stopTimer();
    void kaneFeature.stop();
    if (started) getAnalysisQueue(started).stop();
    svc = null;
    started = null;
  },
};
