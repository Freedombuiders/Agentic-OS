// Giới hạn trả lời, hàm thuần; bộ xử lý đưa vào số đếm đọc từ SQLite.
import type { MktCommentRules } from '@aios/shared';

/** Bình luận chưa quyết quá lâu thì thôi, không trả lời nữa. */
export const STALE_SECONDS = 48 * 3600;

export interface LimitUsage {
  /** Số trả lời (nháp + đã gửi) của Page trong 1 giờ qua. */
  pageRepliesLastHour: number;
  /** Số trả lời (nháp + đã gửi) cho người này ở bài này. */
  authorRepliesOnPost: number;
}

export type LimitVerdict =
  | { ok: true }
  | { ok: false; kind: 'defer'; reason: string }  // để dành, xét lại lượt sau
  | { ok: false; kind: 'skip'; reason: string };  // bỏ hẳn

export function checkLimits(rules: Pick<MktCommentRules, 'maxPerHour' | 'maxPerUserPerPost'>, u: LimitUsage): LimitVerdict {
  if (u.authorRepliesOnPost >= rules.maxPerUserPerPost) {
    return { ok: false, kind: 'skip', reason: `Đã trả lời người này ${u.authorRepliesOnPost} lần ở bài này (tối đa ${rules.maxPerUserPerPost})` };
  }
  if (u.pageRepliesLastHour >= rules.maxPerHour) {
    return { ok: false, kind: 'defer', reason: `Đủ ${rules.maxPerHour} trả lời trong giờ này` };
  }
  return { ok: true };
}

export const isStale = (createdSec: number, nowSec: number) => nowSec - createdSec > STALE_SECONDS;
