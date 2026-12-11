// Công cụ MCP "aios" cho bot thumbnail: đọc việc, tạo ảnh bằng Codex, chờ ảnh.
import { z } from 'zod';
import { thumbnailAspectSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { workspace } from '../marketing/workspace/store.js';
import path from 'node:path';
import { faceRefs, getThumbnailJob, jobRefs, jobTemplates, startThumbnailImage, waitThumbnailImage } from './service.js';
import { loadTemplates, thumbSkillDir } from './skill.js';
import { codexReady } from '../codex/image.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, a: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

const jobId = z.string().regex(/^th_[0-9a-f]{12}$/);
const imageId = z.string().regex(/^ti_[0-9a-f]{12}$/);
const WAIT_MS = 110_000;

const brandLook = async (ctx: ServerContext) => {
  try {
    const b = (await workspace(ctx)).catalog.brands.find((x) => x.defaultPersonaId && x.status !== 'paused');
    return b ? { brand: b.name, colors: b.colors, font: b.font || null } : null;
  } catch {
    return null;
  }
};

export const THUMBNAIL_TOOLS: Tool[] = [
  tool('thumbnail_job_get',
    'AI Thumbnail Studio: đọc việc thumbnail mã th_…: đóng gói video (tiêu đề, vòng mong muốn, chữ, câu mở đầu), khuôn chủ chọn, đường dẫn skill mkt-thumbnail-youtube (SKILL.md, khuon-mau.md, kinh-nghiem.md), 6 khuôn Kallaway kèm ô mẫu (file), bản Tony đã duyệt (exampleFile) và cảnh mẫu (scene), thumbnail Dream 100 đã tải (source.file), ảnh tham chiếu chủ kéo thả vào (references), ảnh mặt, màu/font brand và các ảnh đã tạo. Gọi đầu tiên khi nhận việc thumbnail.',
    z.object({ jobId }),
    async (ctx, a) => {
      const job = await getThumbnailJob(ctx, a.jobId);
      const row = (await ctx.db.prepare('SELECT source_file, variants, templates_json, refs_json FROM thumbnail_jobs WHERE id = ?').get(a.jobId)) as { source_file: string | null; variants: number; templates_json: string; refs_json: string };
      const face = job.useFace ? await faceRefs(ctx) : null;
      const dir = thumbSkillDir(ctx);
      return {
        id: job.id, brief: job.brief, prompt: job.prompt, aspect: job.aspect, variants: row.variants, useFace: job.useFace,
        chosenTemplates: jobTemplates(row),
        skill: dir ? { dir, files: ['SKILL.md', 'prompts/khuon-mau.md', 'references/kinh-nghiem.md', 'references/kallaway-thumbnail.md'].map((f) => path.join(dir, f)) } : null,
        templates: loadTemplates(ctx).map((t) => ({ id: t.id, name: t.name, fits: t.fits, file: t.file, exampleFile: t.exampleFile, exampleText: t.exampleText, scene: t.scene })),
        source: job.sourceVideoId ? { template: 'source', title: job.sourceTitle, file: row.source_file } : null,
        references: jobRefs(row).map((r) => ({ name: r.name, note: r.note, path: r.file })),
        face: face ? { name: face.name, identity: face.identity, portrait: face.files[0] ?? null } : null,
        brand: await brandLook(ctx), codexReady: codexReady(),
        images: job.images.map((i) => ({ id: i.id, status: i.status, template: i.template, prompt: i.prompt, path: i.path, error: i.error })),
      };
    }),

  tool('thumbnail_generate',
    'AI Thumbnail Studio: tạo MỘT bản thumbnail bằng Codex image_gen (gói ChatGPT của chủ) cho việc th_…, theo cách làm THEO KHUÔN của skill mkt-thumbnail-youtube. AIOS tự ghép prompt nền của skill, gửi ảnh 1 = chân dung Hoàng đã duyệt (useFace), ảnh 2 = ô khuôn (template "k01".."k06" hoặc "source" = thumbnail Dream 100 của việc), cắt đúng tỉ lệ, xuất JPG 1280×720 và lưu vào Thư viện. prompt: CHỈ đoạn cảnh bằng tiếng Anh (bố cục theo khuôn + toạ độ tỉ lệ 0–1 + mô tả chữ); text: chữ chính đúng từng dấu; references: tối đa 3 đường dẫn ảnh tham chiếu thêm (vd ảnh chủ kéo thả vào). Mất 2–4 phút: công cụ chờ tối đa ~2 phút, còn "running" thì gọi thumbnail_wait {imageId}. Tối đa 2 ảnh cùng lúc. Xong thì Read path để soi chữ, dấu, mặt.',
    z.object({
      jobId,
      template: z.string().regex(/^(k0[1-6]|source)$/).optional(),
      prompt: z.string().trim().min(10).max(4000),
      text: z.string().trim().max(80).optional(),
      aspect: thumbnailAspectSchema.optional(),
      useFace: z.boolean().optional(),
      references: z.array(z.string().min(1).max(1000)).max(3).optional(),
    }),
    async (ctx, a) => {
      const img = await startThumbnailImage(ctx, a);
      return waitThumbnailImage(ctx, img.id, WAIT_MS);
    }),

  tool('thumbnail_wait',
    'AI Thumbnail Studio: chờ ảnh đang tạo (mã ti_…) tối đa ~2 phút rồi trả trạng thái: running (gọi lại), done (path = PNG trên máy), error (lý do).',
    z.object({ imageId }),
    (ctx, a) => waitThumbnailImage(ctx, a.imageId, WAIT_MS)),
];
