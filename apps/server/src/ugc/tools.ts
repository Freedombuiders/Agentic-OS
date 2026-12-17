// Công cụ MCP Xưởng UGC: bot lấy việc, gửi keyframe chờ chủ duyệt, báo tiến độ, đổ sản phẩm săn được vào hàng chờ.
import { z } from 'zod';
import { ugcHuntItemInputSchema, ugcJobUpdateSchema, ugcKeyframesSubmitSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { resolveRefs } from '../refs/registry.js';
import { addHunt, applyUgcUpdate, getUgcJob, listUgcJobs, submitKeyframes, UGC_STYLE_NAMES } from './service.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, a: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

const id = z.string().min(1).max(40).describe('Mã việc Xưởng UGC (ug_…)');

export const UGC_TOOLS: Tool[] = [
  tool('ugc_job_get',
    'Lấy một việc Xưởng UGC: kiểu video, lời chủ, link video mẫu/sản phẩm, keyframe đã gửi + trạng thái duyệt, và refs = các @ đã giải đầy đủ (nhân vật: ảnh đã duyệt, voiceBlock, flowProject; bối cảnh; sản phẩm: ảnh thật) kèm howTo.',
    z.object({ id }),
    async (ctx, a) => {
      const job = await getUgcJob(ctx, a.id);
      const refs = await resolveRefs(ctx, job.brief);
      return { job, styleName: UGC_STYLE_NAMES[job.style], refs: refs.resolved, unresolved: refs.unresolved, rule: refs.rule };
    }),

  tool('ugc_jobs_list', 'Liệt kê việc Xưởng UGC gần đây (lọc theo status nếu cần).',
    z.object({ status: z.string().max(20).optional(), limit: z.number().int().min(1).max(100).default(20) }),
    async (ctx, a) => (await listUgcJobs(ctx, 100)).filter((j) => !a.status || j.status === a.status).slice(0, a.limit)
      .map((j) => ({ id: j.id, title: j.title, style: j.style, status: j.status, updatedAt: j.updatedAt }))),

  tool('ugc_keyframes_submit',
    'Lưu khung hình các cảnh trên AIOS (file ảnh tuyệt đối có thật, kèm điểm cast_judge từng nhân vật). ' +
    'Nếu status là rendering, tiếp tục dựng ngay. Nếu thiếu cảnh hoặc điểm chưa đạt, bổ sung rồi gửi lại đủ bộ. Status review có thể cần chủ duyệt.',
    ugcKeyframesSubmitSchema.extend({ id, requireReview: z.boolean().optional().describe('Bật khi chủ yêu cầu duyệt thủ công') }),
    async (ctx, a) => { const { id: jid, requireReview, ...rest } = a; return await submitKeyframes(ctx, jid, rest, requireReview); }),

  tool('ugc_job_update',
    'Báo tiến độ việc Xưởng UGC: status working | rendering | done | error, note ngắn cho chủ, outputPath (file video có thật, bắt buộc khi done), error. Báo done: AIOS ghi video vào Kho video và trả libraryVideoId (dùng cho brand_publish videoId / video_post_add).',
    ugcJobUpdateSchema.extend({ id }),
    async (ctx, a) => { const { id: jid, ...rest } = a; return await applyUgcUpdate(ctx, jid, rest); }),

  tool('ugc_hunt_add',
    'Thêm sản phẩm săn được (vd từ Kalodata) vào hàng chờ "Săn sản phẩm" của Xưởng UGC để chủ vuốt duyệt. Link đã có thì bỏ qua. Không bịa số liệu.',
    z.object({ items: z.array(ugcHuntItemInputSchema).min(1).max(50), source: z.enum(['kalodata', 'bot']).default('kalodata') }),
    async (ctx, a) => { const r = await addHunt(ctx, a.items, a.source); return { added: r.added.length, skipped: r.skipped }; }),
];
