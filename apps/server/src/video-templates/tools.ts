// Công cụ MCP cho Kho Template Video (rea-video): giúp GenBot / AI đọc ngay công thức đã phân tích mà không cần phân tích lại video gốc.
import { z } from 'zod';
import {
  VIDEO_TEMPLATE_CATEGORIES,
  videoTemplateCreateSchema,
  videoTemplateSampleSchema,
  videoTemplateUpdateSchema,
} from '@aios/shared';
import type { Tool } from '../mcp/tools.js';
import {
  addTemplateSample,
  analyzeVideoTemplate,
  createVideoTemplate,
  getVideoTemplate,
  listVideoTemplates,
  updateVideoTemplate,
} from './service.js';

export const VIDEO_TEMPLATE_TOOLS: Tool[] = [
  {
    name: 'video_templates_list',
    description:
      'Liệt kê Kho Template Video (đã lưu sẵn video gốc + phân tích công thức rea-video gồm mô tả hình, tiếng, shot-by-shot, VIDEO.md và video mẫu đã clone). Gọi đầu tiên khi cần tìm concept cũ để học theo hoặc remake cho sản phẩm mới.',
    schema: z.object({
      q: z.string().optional().describe('Từ khoá tìm kiếm theo tên, tag, công thức, hình hoặc tiếng'),
      category: z.enum(['all', ...VIDEO_TEMPLATE_CATEGORIES]).optional(),
    }),
    run: async (ctx, args: { q?: string; category?: string }) => {
      const templates = await listVideoTemplates(ctx, args);
      return {
        count: templates.length,
        templates: templates.map((t) => ({
          id: t.id,
          slug: t.slug,
          title: t.title,
          category: t.category,
          tags: t.tags,
          durationSec: t.durationSec,
          aspectRatio: t.aspectRatio,
          analysisStatus: t.analysisStatus,
          formulaSummary: t.formulaSummary,
          shotCount: t.shots.length,
          sampleCount: t.samples.length,
          templateDir: t.templateDir,
        })),
      };
    },
  },
  {
    name: 'video_template_get',
    description:
      'Đọc trọn bộ 1 Template Video đã phân tích sẵn (VIDEO.md chuẩn rea-video, mô tả hình ảnh, mô tả âm thanh/giọng/nhạc, bảng narrative & shot-by-shot, remake recipe, đường dẫn source.mp4 và các video mẫu đã clone). Dùng trực tiếp để làm video mới theo concept này mà KHÔNG CẦN tải lại hay phân tích lại video gốc.',
    schema: z.object({
      idOrSlug: z.string().min(1).describe('ID (vt_...) hoặc slug của template'),
    }),
    run: async (ctx, args: { idOrSlug: string }) => ({
      template: await getVideoTemplate(ctx, args.idOrSlug),
    }),
  },
  {
    name: 'video_template_save',
    description:
      'Lưu mới hoặc cập nhật phân tích rea-video (mô tả hình, tiếng, công thức, shot-by-shot, VIDEO.md, đường dẫn video gốc) vào Kho Template Video để các lần sau tái sử dụng ngay.',
    schema: z.object({
      idOrSlug: z.string().optional().describe('Bỏ trống để tạo mới; truyền id/slug để cập nhật template hiện có'),
      data: z.union([videoTemplateCreateSchema, videoTemplateUpdateSchema]),
    }),
    run: async (ctx, args: { idOrSlug?: string; data: unknown }) => {
      const template = args.idOrSlug
        ? await updateVideoTemplate(ctx, args.idOrSlug, args.data)
        : await createVideoTemplate(ctx, args.data);
      return { template };
    },
  },
  {
    name: 'video_template_analyze',
    description:
      'Chạy rea-video decompose trên file video gốc của một template để tự tách shot, contact-sheet và sinh VIDEO.md vào Kho Template.',
    schema: z.object({
      idOrSlug: z.string().min(1),
    }),
    run: async (ctx, args: { idOrSlug: string }) => ({
      template: await analyzeVideoTemplate(ctx, args.idOrSlug),
    }),
  },
  {
    name: 'video_template_add_sample',
    description:
      'Gắn thêm một video mẫu đã clone/remake thành công (đường dẫn final, nosub, ảnh QC, tên nhân vật & sản phẩm) vào template tương ứng trong Kho Template.',
    schema: z.object({
      idOrSlug: z.string().min(1),
      sample: videoTemplateSampleSchema,
    }),
    run: async (ctx, args: { idOrSlug: string; sample: unknown }) => ({
      template: await addTemplateSample(ctx, args.idOrSlug, args.sample),
    }),
  },
];
