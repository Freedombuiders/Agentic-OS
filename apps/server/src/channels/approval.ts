// Kiểm duyệt phía máy chủ trước khi đăng thật cho việc Kane: cờ ownerApproved của bot không đủ.
import type { ServerContext } from '../context.js';

/** Lỗi tiếng Việt khi việc Kane chưa được duyệt (hoặc lần đăng đã xong); null = được phép đăng. hint: channelId hoặc @tài khoản bot đưa vào. */
export async function kanePostBlocker(ctx: ServerContext, jobId: string, platform: string, hint?: string): Promise<string | null> {
  const job = (await ctx.db.prepare('SELECT stage, approved_hash FROM kane_jobs WHERE id = ?').get(jobId)) as { stage: string; approved_hash: string | null } | undefined;
  if (!job) return `Không có việc Kane ${jobId}. Kiểm lại mã kj_… rồi gọi lại; không đăng khi chưa rõ bài thuộc việc nào.`;
  if (job.stage !== 'approved' && job.stage !== 'published') {
    return `Việc Kane ${jobId} đang ở cột "${job.stage}", chưa được duyệt nên AIOS KHÔNG đăng. Chủ phải duyệt bài trong Kho nội dung trước.`;
  }
  if (!job.approved_hash) return `Việc Kane ${jobId} chưa có bản duyệt (approved_hash), AIOS KHÔNG đăng. Chủ duyệt lại bài trong Kho nội dung để chốt đúng nội dung.`;
  const pubs = (await ctx.db.prepare('SELECT channel_id, status, account FROM kane_publications WHERE job_id = ? AND platform = ?').all(jobId, platform)) as { channel_id: string; status: string; account: string | null }[];
  if (!pubs.length) return null;
  const h = hint?.trim().replace(/^@/, '').toLowerCase();
  const match = h ? pubs.filter((p) => p.channel_id.toLowerCase() === h || p.channel_id.toLowerCase() === `${platform}:${h}` || (p.account ?? '').replace(/^@/, '').toLowerCase() === h) : [];
  const rows = match.length ? match : pubs;
  if (rows.every((p) => p.status === 'posted')) return `Việc Kane ${jobId} đã đăng lên ${platform} rồi, AIOS KHÔNG đăng lần hai. Muốn đăng lại thì chủ phải yêu cầu rõ.`;
  return null;
}
