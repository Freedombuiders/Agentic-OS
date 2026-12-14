// Công cụ MCP Kho video: bot ghi video thành phẩm (thương hiệu + KOL) và ghi link bài đăng lên từng kênh.
import { z } from 'zod';
import { VL_KOL_ROLES, VL_PLATFORMS, vlBotPostSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { createVideo, recordBotPost, updatePostByUrl, videoGraph } from './service.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, a: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

export const VIDEO_LIBRARY_TOOLS: Tool[] = [
  tool('video_library_list',
    'Kho video: thương hiệu, KOL, kênh (mỗi kênh thuộc thương hiệu hoặc KOL), video (thương hiệu + KOL) và bài đăng (video × kênh + link). Lọc theo brandId/kolId/platform nếu cần.',
    z.object({ brandId: z.string().max(120).optional(), kolId: z.string().max(120).optional(), platform: z.enum(VL_PLATFORMS).optional() }),
    async (ctx, a) => {
      const g = await videoGraph(ctx);
      const videos = g.videos.filter((v) => (!a.brandId || v.brandId === a.brandId) && (!a.kolId || v.kols.some((k) => k.id === a.kolId)));
      const vids = new Set(videos.map((v) => v.id));
      const chans = new Map(g.channels.map((c) => [c.id, c]));
      const posts = g.posts.filter((p) => vids.has(p.videoId) && (!a.platform || chans.get(p.channelId)?.platform === a.platform));
      return { brands: g.brands, kols: g.kols, channels: g.channels, videos, posts };
    }),

  tool('video_register',
    'Ghi một video thành phẩm vào Kho video. Bắt buộc có brandId hoặc ít nhất một KOL (id nhân vật ch_…; lấy từ ref_resolve). Video đầu tiên của kols là người nói chính. sourceId giúp gọi lại không tạo trùng.',
    z.object({
      title: z.string().min(1).max(200), filePath: z.string().max(1000).optional(), brandId: z.string().max(120).optional(),
      kols: z.array(z.object({ id: z.string().max(120), role: z.enum(VL_KOL_ROLES).default('main') })).max(8).default([]),
      source: z.enum(['ugc', 'studio', 'kane', 'other']).default('other'), sourceId: z.string().max(120).optional(), note: z.string().max(2000).default(''),
    }),
    async (ctx, a) => createVideo(ctx, { ...a, filePath: a.filePath ?? null, brandId: a.brandId ?? null, sourceId: a.sourceId ?? null })),

  tool('video_post_add',
    'Ghi một bài đã đăng vào Kho video (gọi NGAY sau mỗi lần đăng thành công lên một kênh). Chỉ ra kênh bằng channelId, hoặc platform + handle (vd "@bella.a") / channelUrl: chưa có kênh thì AIOS tạo, chủ kênh mặc định là thương hiệu của video (không có thì KOL nói chính). ' +
    'Đăng qua brand_publish kèm videoId thì AIOS đã tự ghi, không cần gọi. Kênh không thuộc thương hiệu/KOL của video: AIOS từ chối (OWNER_MISMATCH), hỏi chủ, chỉ đặt force:true khi chủ đồng ý. Gửi kèm views/likes/comments nếu đọc được.',
    vlBotPostSchema,
    async (ctx, a) => recordBotPost(ctx, a)),

  tool('video_post_update',
    'Cập nhật số liệu một bài đã ghi trong Kho video (theo link bài): views, likes, comments, postedAt. Không bịa số.',
    z.object({ url: z.string().url().max(1000), views: z.number().int().min(0).optional(), likes: z.number().int().min(0).optional(), comments: z.number().int().min(0).optional(), postedAt: z.string().max(40).optional() }),
    async (ctx, a) => { const { url, ...rest } = a; return updatePostByUrl(ctx, url, rest); }),
];
