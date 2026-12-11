// Công cụ MCP "aios" cho LinkedIn: xem tài khoản, đăng bài, xoá bài do AIOS đăng. Đăng qua Composio của chủ.
import { z } from 'zod';
import { kanePostBlocker } from '../channels/approval.js';
import type { Tool } from '../mcp/tools.js';
import { LINKEDIN_MAX_CHARS, LINKEDIN_VISIBILITIES, LinkedInError, listAccounts, listPosts, publish, removePost } from './service.js';

const approved = z.literal(true).describe('Chỉ đặt true khi chủ đã duyệt đúng nguyên văn bài này (trong chat, hoặc việc kane-publish đã duyệt).');

const guard = async <T>(f: () => Promise<T>): Promise<T | { ok: false; error: string }> => {
  try { return await f(); } catch (e) {
    if (e instanceof LinkedInError) return { ok: false, error: e.message };
    throw e;
  }
};

export const LINKEDIN_TOOLS: Tool[] = [
  {
    name: 'linkedin_accounts',
    description: `LinkedIn: AIOS ĐĂNG ĐƯỢC bài lên LinkedIn cá nhân của chủ (qua Composio). Gọi trước khi đăng để xem tài khoản đang nối (id, tên, link hồ sơ), tài khoản mặc định và các bài AIOS đã đăng gần đây. Giới hạn: chỉ bài chữ, tối đa ${LINKEDIN_MAX_CHARS} ký tự, link dán thẳng trong bài; chưa đăng ảnh/video/trang công ty được.`,
    schema: z.object({}),
    run: (async (ctx) => guard(async () => {
      const r = await listAccounts(ctx);
      return {
        ok: true, accounts: r.accounts, defaultAccountId: r.defaultAccountId, errors: r.errors,
        recentPosts: (await listPosts(ctx, 10)).map((p) => ({ postUrn: p.postUrn, url: p.url, status: p.status, createdAt: p.createdAt, preview: p.text.slice(0, 120), error: p.error })),
      };
    })) as Tool['run'],
  },
  {
    name: 'linkedin_post',
    description: `Đăng NGAY một bài chữ lên LinkedIn cá nhân của chủ (đăng thật, công khai theo visibility). Quy trình: soạn bài → đưa chủ xem nguyên văn → chủ đồng ý mới gọi với ownerApproved:true; với kaneJobId thì AIOS tự kiểm việc đã được chủ duyệt (cột approved/published, có bản duyệt) và lần đăng chưa xong, không thì từ chối, cờ ownerApproved một mình không đủ. Có contentId (mkt_content) thì AIOS tự ghi permalink + trạng thái đã đăng; có kaneJobId (kj_…) thì AIOS tự ghi publication linkedin, KHÔNG cần gọi content_update / kane_publication_set nữa. Trả ok + url bài; ok:false thì báo đúng lỗi cho chủ, KHÔNG tự đăng lại (dễ trùng bài). Hashtag viết #tag; tối đa ${LINKEDIN_MAX_CHARS} ký tự; không đính kèm ảnh/video.`,
    schema: z.object({
      text: z.string().trim().min(1).max(LINKEDIN_MAX_CHARS).describe('Nguyên văn bài đăng (chữ thường, xuống dòng được)'),
      visibility: z.enum(LINKEDIN_VISIBILITIES).default('PUBLIC').describe('PUBLIC: mọi người; CONNECTIONS: chỉ kết nối'),
      accountId: z.string().max(64).optional().describe('ca_… từ linkedin_accounts; bỏ trống = tài khoản mặc định'),
      contentId: z.string().max(100).optional().describe('id nội dung trong Kho nội dung (content_create trả về)'),
      kaneJobId: z.string().max(40).optional().describe('mã việc Kane kj_… khi đang làm việc kane-publish'),
      ownerApproved: approved,
    }),
    run: (async (ctx, a: { text: string; visibility: 'PUBLIC' | 'CONNECTIONS'; accountId?: string; contentId?: string; kaneJobId?: string }) =>
      guard(async () => {
        if (a.kaneJobId) {
          const why = await kanePostBlocker(ctx, a.kaneJobId, 'linkedin');
          if (why) return { ok: false as const, error: why, warnings: [] as string[] };
        }
        return publish(ctx, { text: a.text, visibility: a.visibility, accountId: a.accountId, contentId: a.contentId, kaneJobId: a.kaneJobId }, 'bot');
      })) as Tool['run'],
  },
  {
    name: 'linkedin_delete_post',
    description: 'Xoá một bài LinkedIn do AIOS đăng (postUrn dạng urn:li:share:… lấy từ linkedin_post hoặc linkedin_accounts › recentPosts). Chỉ gọi khi chủ yêu cầu xoá đúng bài đó. Không xoá được bài chủ tự đăng ngoài AIOS.',
    schema: z.object({ postUrn: z.string().regex(/^urn:li:(share|ugcPost):\d+$/), ownerApproved: approved }),
    run: (async (ctx, a: { postUrn: string }) => guard(() => removePost(ctx, a.postUrn))) as Tool['run'],
  },
];
