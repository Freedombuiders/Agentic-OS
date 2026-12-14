// Công cụ MCP "aios" cho ngách nghiên cứu (docs/NICHES.md): bot đọc nghiên cứu theo ngách của brand, thấy brand khác đã lấy video nào.
import { z } from 'zod';
import type { DreamVideoFull } from '@aios/shared';
import type { Tool } from '../mcp/tools.js';
import { getDreamService } from '../dream/service.js';
import { safeCatalog } from '../channels/profiles.js';
import { ideaUses, listNiches, nichesOfBrand } from './service.js';

export const NICHE_TOOLS: Tool[] = [
  {
    name: 'niches_list',
    description: 'Ngách nghiên cứu Dream 100 (dùng chung cho nhiều brand): mã, tên, người phụ trách danh sách kênh, số kênh, số video, brand đang theo dõi, số ngày giãn cách khi hai brand lấy cùng video gốc.',
    schema: z.object({}),
    run: (async (ctx) => ({ ok: true, niches: await listNiches(ctx) })) as Tool['run'],
  },
  {
    name: 'dream_outliers',
    description: 'Video bùng nổ của đối thủ trong ngách (Dream 100): lượt xem gấp bao nhiêu lần mức thường của kênh (ratio). Truyền brandId để lấy đúng các ngách brand theo dõi (không dùng nghiên cứu của ngách khác), hoặc nicheId. Mỗi video kèm usedBy: brand khác đã lấy video này làm ý tưởng; conflict=true là còn trong khoảng giãn cách của ngách, khi đó phải chọn góc khác họ hoặc bỏ qua.',
    schema: z.object({
      brandId: z.string().max(100).optional(),
      nicheId: z.string().max(60).optional(),
      days: z.number().int().min(1).max(365).default(30).describe('Video đăng trong N ngày gần đây'),
      minRatio: z.number().min(0).default(2),
      limit: z.number().int().min(1).max(100).default(20),
    }),
    run: (async (ctx, a: { brandId?: string; nicheId?: string; days: number; minRatio: number; limit: number }) => {
      let niches: string[] = a.nicheId ? [a.nicheId] : [];
      if (!a.nicheId && a.brandId) {
        if (!(await safeCatalog(ctx)).catalog.brands.some((b) => b.id === a.brandId)) return { ok: false, error: `Không có brand "${a.brandId}". Gọi brands_list.` };
        niches = await nichesOfBrand(ctx, a.brandId);
        if (!niches.length) return { ok: true, videos: [], note: 'Brand chưa theo dõi ngách nào. Nhờ chủ chọn ngách ở AIOS › Thương hiệu › Định vị (hoặc tạo ngách ở Nghiên cứu › Ngách).' };
      }
      const svc = getDreamService(ctx);
      const seen = new Map<string, DreamVideoFull>();
      for (const v of await svc.searchVideos({ ...(niches.length ? { nicheIds: niches } : {}), minRatio: a.minRatio, days: a.days, sort: 'ratio', limit: a.limit })) seen.set(v.id, v);
      const videos = [...seen.values()].sort((x, y) => (y.ratio ?? 0) - (x.ratio ?? 0)).slice(0, a.limit);
      const uses = await ideaUses(ctx, videos.map((v) => v.id));
      return {
        ok: true,
        niches,
        videos: videos.map((v) => ({
          id: v.id, title: v.title, url: v.url, channel: v.channelName, platform: v.platform, kind: v.kind, postedAt: v.postedAt,
          views: v.views, ratio: v.ratio, engagement: v.engagement, analysis: v.analysisStatus,
          usedBy: (uses.get(v.id) ?? []).filter((u) => u.brandId !== a.brandId),
        })),
        next: 'Lấy một video làm ý tưởng: kane_idea_create {videoId, brandId, angle…}. Video có usedBy.conflict thì chọn góc khác.',
      };
    }) as Tool['run'],
  },
];
