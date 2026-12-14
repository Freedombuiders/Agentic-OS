// Vòng nền: mỗi ~15 giây bắt đầu các lượt gửi nhóm đến hạn và gửi tối đa một người cho mỗi chiến dịch 1-1 đang chạy.
import type { ServerContext } from '../context.js';
import { activeBroadcastIds, claimDueRun, dueBroadcasts, recoverBroadcastRuns, stopAllBroadcasts } from './broadcasts.js';
import { activeCampaignIds, advanceCampaign } from './campaigns.js';

export const TICK_MS = 15_000;

let timer: Awaited<ReturnType<typeof setInterval>> | null = null;
let ticking = false;

/** Một nhịp. Export để test gọi thẳng; trả khi các bước gửi của nhịp này xong (lượt gửi nhóm vẫn chạy nền). */
export async function outreachTick(ctx: ServerContext): Promise<void> {
  if (ticking) return;
  ticking = true;
  try {
    const running = new Set(activeBroadcastIds());
    for (const b of await dueBroadcasts(ctx)) {
      if (running.has(b.id)) continue; // mỗi chiến dịch tối đa một lượt cùng lúc
      try { await claimDueRun(ctx, b); } catch (e) { ctx.log(`[zalo-outreach] không bắt đầu được lượt #${b.id}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    for (const id of await activeCampaignIds(ctx)) {
      try { await advanceCampaign(ctx, id); } catch (e) { ctx.log(`[zalo-outreach] chiến dịch #${id} lỗi: ${e instanceof Error ? e.message : String(e)}`); }
    }
  } finally {
    ticking = false;
  }
}

/**
 * Khởi động vòng nền. Lượt gửi nhóm bị bỏ dở do server tắt/sập: chạy tiếp nếu chiến dịch còn bật và lượt bắt đầu trong 6 giờ qua
 * (bước đã gửi được bỏ qua nhờ sent_steps + requestId), còn lại đóng 'failed' (skip_reason SERVER_RESTART).
 */
export async function startOutreachScheduler(ctx: ServerContext, tickMs = TICK_MS): Promise<void> {
  if (timer) return;
  try { await recoverBroadcastRuns(ctx); } catch (e) { ctx.log(`[zalo-outreach] khôi phục lượt gửi lỗi: ${e instanceof Error ? e.message : String(e)}`); }
  timer = setInterval(() => { void outreachTick(ctx); }, tickMs);
  timer.unref?.();
}

export function stopOutreachScheduler(): Promise<void> {
  if (timer) { clearInterval(timer); timer = null; }
  return stopAllBroadcasts();
}
