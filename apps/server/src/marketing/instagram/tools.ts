// Công cụ MCP "aios" cho Instagram: xem tài khoản, đăng Reel/ảnh/story, theo dõi lần đăng. Đăng qua Composio của chủ,
// bot không cần (và không được xin) khoá Composio. docs/INSTAGRAM.md
import { z } from 'zod';
import { kanePostBlocker } from '../../channels/approval.js';
import type { Tool } from '../../mcp/tools.js';
import { IG_CAPTION_MAX, IG_KINDS, InstagramError, listAccounts, listPosts, startPublish, waitPost, type IgKind, type IgPost } from './publish.js';

const approved = z.literal(true).describe('Chỉ đặt true khi chủ đã duyệt đúng video/ảnh và nguyên văn caption này (trong chat, hoặc việc kane-publish đã duyệt).');
const WAIT_MS = 100_000;

const out = (p: IgPost, duplicate = false) => ({
  ok: p.status !== 'failed',
  id: p.id, status: p.status, step: p.step, account: p.username ? `@${p.username}` : p.igUserId, kind: p.kind,
  url: p.permalink, mediaId: p.mediaId, error: p.error, warnings: p.warnings,
  note: duplicate ? 'Bài này (cùng tài khoản, file, caption) đã/đang được đăng trong 24 giờ qua, AIOS KHÔNG đăng lại. Trạng thái bên dưới là của lần đăng đó.'
    : p.status === 'running' ? `Instagram đang xử lý (bước ${p.step}). Gọi instagram_post_status {id:"${p.id}"} để chờ tiếp; KHÔNG gọi instagram_post lần nữa.`
    : p.status === 'posted' ? 'Đã đăng. Báo chủ link bài.'
    : 'Đăng lỗi. Báo đúng lỗi cho chủ; chỉ đăng lại khi chủ bảo.',
});

const guard = async <T>(f: () => Promise<T>): Promise<T | { ok: false; error: string }> => {
  try { return await f(); } catch (e) {
    if (e instanceof InstagramError) return { ok: false, error: e.message };
    throw e;
  }
};

export const INSTAGRAM_TOOLS: Tool[] = [
  {
    name: 'instagram_accounts',
    description: 'Instagram: AIOS ĐĂNG ĐƯỢC Reel, ảnh và story lên các tài khoản Instagram Business/Creator chủ đã nối Composio trong AIOS (khoá Composio nằm ở server AIOS, KHÔNG xin chủ khoá Composio). Gọi trước khi đăng để xem tài khoản (channelId, username, trạng thái kết nối) và các lần đăng gần đây.',
    schema: z.object({}),
    run: (async (ctx) => guard(async () => {
      const r = await listAccounts(ctx);
      return {
        ok: true,
        accounts: r.accounts.map((a) => ({ channelId: a.channelId, username: a.username, name: a.name, status: a.status ?? 'không kiểm được' })),
        errors: r.errors,
        recentPosts: (await listPosts(ctx, 10)).map((p) => ({ id: p.id, status: p.status, account: p.username, kind: p.kind, url: p.permalink, createdAt: p.createdAt, caption: p.caption.slice(0, 100), error: p.error })),
      };
    })) as Tool['run'],
  },
  {
    name: 'instagram_post',
    description: `Đăng THẬT một Reel (video .mp4/.mov), ảnh (.jpg) hoặc story lên Instagram của chủ qua Composio, công khai ngay. Quy trình: instagram_accounts → đưa chủ xem file + nguyên văn caption + tài khoản → chủ đồng ý mới gọi với ownerApproved:true; với kaneJobId thì AIOS tự kiểm việc đã được chủ duyệt (cột approved/published, có bản duyệt) và lần đăng chưa xong, không thì từ chối, cờ ownerApproved một mình không đủ. file: đường dẫn tuyệt đối trên máy (AIOS tự đưa lên cho Meta tải), hoặc url https công khai. account: channelId "instagram:<id>" hoặc @username; bắt buộc khi có nhiều tài khoản. Video cần vài phút xử lý: lệnh chờ tối đa ~100 giây, chưa xong thì trả status "running" kèm id, gọi instagram_post_status {id} để chờ tiếp; TUYỆT ĐỐI không gọi instagram_post lần hai cho cùng bài (AIOS cũng tự chặn bài trùng trong 24 giờ). Có contentId thì AIOS tự ghi permalink + đã đăng vào Kho nội dung; có kaneJobId (kj_…) thì AIOS tự ghi publication instagram, KHÔNG cần content_update / kane_publication_set. Caption tối đa ${IG_CAPTION_MAX} ký tự, 30 hashtag; hashtag viết #tag bình thường.`,
    schema: z.object({
      file: z.string().min(1).max(2000).optional().describe('Đường dẫn tuyệt đối tới video .mp4/.mov hoặc ảnh .jpg trên máy'),
      url: z.string().url().max(2000).optional().describe('Hoặc link https công khai tới file (Meta tải trực tiếp)'),
      caption: z.string().max(IG_CAPTION_MAX).default('').describe('Nguyên văn caption chủ đã duyệt (story bỏ trống được)'),
      kind: z.enum(IG_KINDS).optional().describe('reel (mặc định cho video) | image (mặc định cho ảnh) | story'),
      account: z.string().max(120).optional().describe('channelId "instagram:<id>" hoặc @username từ instagram_accounts'),
      shareToFeed: z.boolean().optional().describe('Reel: hiện cả ở lưới bài (mặc định true)'),
      coverUrl: z.string().url().max(2000).optional().describe('Reel: link https công khai tới ảnh bìa'),
      thumbOffsetMs: z.number().int().min(0).max(900_000).optional().describe('Reel: lấy khung hình ở mili-giây này làm bìa'),
      contentId: z.string().max(100).optional().describe('id nội dung trong Kho nội dung (content_create trả về)'),
      kaneJobId: z.string().max(40).optional().describe('mã việc Kane kj_… khi đang làm việc kane-publish'),
      ownerApproved: approved,
    }),
    run: (async (ctx, a: { file?: string; url?: string; caption: string; kind?: IgKind; account?: string; shareToFeed?: boolean; coverUrl?: string; thumbOffsetMs?: number; contentId?: string; kaneJobId?: string }) => guard(async () => {
      // Việc Kane: máy chủ tự kiểm đã duyệt, cờ ownerApproved của bot không đủ.
      if (a.kaneJobId) {
        const why = await kanePostBlocker(ctx, a.kaneJobId, 'instagram', a.account);
        if (why) return { ok: false as const, error: why };
      }
      const r = await startPublish(ctx, { ...a }, 'bot', { waitMs: WAIT_MS });
      return r.ok ? out(r.post, r.duplicate) : r;
    })) as Tool['run'],
  },
  {
    name: 'instagram_post_status',
    description: 'Chờ và xem kết quả một lần đăng Instagram (id igp_… do instagram_post trả về). Chờ tối đa ~100 giây; còn "running" thì gọi lại. posted: có url bài. failed: báo đúng lỗi cho chủ.',
    schema: z.object({ id: z.string().regex(/^igp_[0-9a-f]{12}$/) }),
    run: (async (ctx, a: { id: string }) => {
      const p = await waitPost(ctx, a.id, WAIT_MS);
      return p ? out(p) : { ok: false, error: `Không có lần đăng ${a.id}.` };
    }) as Tool['run'],
  },
];

