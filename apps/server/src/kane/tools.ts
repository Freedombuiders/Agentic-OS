// Công cụ MCP "aios" cho Kho nội dung Kane. Mô tả là thứ duy nhất bot đọc để biết khi nào dùng, nên nêu rõ thời điểm và thứ tự.
import { KANE_BRAIN_DIR } from '@aios/shared';
import { z } from 'zod';
import {
  kaneFormatInputSchema, kaneGsbInputSchema, kaneHypothesisInputSchema, kaneIdeaCreateSchema, kaneJobBotUpdateSchema, kanePublicationInputSchema,
  KANE_FORMAT_STATUSES, KANE_PLATFORMS, KANE_TIERS,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { kaneGuide } from './guide.js';
import { applyBotUpdate, getJob, setPublication } from './jobs.js';
import { skillPath } from './messages.js';
import {
  addGsb, addGsbFromVideo, patchGsb, addHypothesis, createFormat, createIdea, findFormat, getFormat, listFormats, listGsb, listHypotheses, patchFormat, onlyPresent,
} from './store.js';
import { findIdea } from './store.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, args: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

/** Schema PATCH không điền giá trị mặc định cho khoá bot không gửi. */
const noDefaults = (schema: z.ZodObject): z.ZodObject => {
  const shape: Record<string, z.ZodType> = {};
  for (const [k, v] of Object.entries(schema.shape)) {
    let inner = v as z.ZodType;
    while ((inner as unknown as { def: { type: string; innerType?: z.ZodType } }).def.type === 'default') inner = (inner as unknown as { def: { innerType: z.ZodType } }).def.innerType;
    shape[k] = inner.optional();
  }
  return z.object(shape);
};

const formatPatch = noDefaults(kaneFormatInputSchema);

export const KANE_TOOLS: Tool[] = [
  tool('kane_guide',
    `Kho nội dung Kane: GỌI ĐẦU TIÊN khi nhận việc có mã kj_… hoặc việc đề xuất ý tưởng/format. Trả vòng 6 bước, đường dẫn skill Kane trong Kho kiến thức (${KANE_BRAIN_DIR}/<skill>/SKILL.md, chỉ đọc), luật giọng của brand (brand.style: xưng hô, năng lượng, mix cảm xúc/dữ kiện/vui, CTA, từ tránh) và ngưỡng điểm. Truyền jobId để nhận brand và skill của việc đó.`,
    z.object({ jobId: z.string().max(40).optional() }),
    (ctx, a) => kaneGuide(ctx, a.jobId)),

  tool('kane_formats_list',
    'Kho nội dung Kane: danh sách format (confirmed = lặp ≥5 lần vẫn ăn, watching = 2-4 lần, trend = nhất thời) kèm mức nền, ngưỡng Gold/Bronze, skill và kết quả bài của mình. Dùng trước khi đề xuất ý tưởng hoặc chọn format; chỉ dựng ý tưởng dài hạn trên format confirmed.',
    z.object({ status: z.enum(KANE_FORMAT_STATUSES).optional() }),
    (ctx, a) => listFormats(ctx, a.status)),

  tool('kane_format_get',
    'Kho nội dung Kane: một format đầy đủ: nhịp (beats), bảng Gold/Silver/Bronze (video, lượt xem, EOV, chiến thuật, điểm 5 yếu tố đẩy lên / 4 kéo xuống) và giả thuyết H1, H2…. Gọi khi viết hoặc chấm bài theo format đó.',
    z.object({ id: z.string().min(1).max(60) }),
    (ctx, a) => ({ format: getFormat(ctx, a.id), gsb: listGsb(ctx, a.id), hypotheses: listHypotheses(ctx, a.id) })),

  tool('kane_format_upsert',
    'Kho nội dung Kane: tạo format mới hoặc cập nhật format đã có (gửi id, hoặc trùng tên thì cập nhật). Chỉ gửi các trường cần đổi. Dùng sau khi nhận diện một format lặp lại ở nhiều creator (skill mkt-kane-viral-format-identifier). Không tự đổi status sang confirmed nếu chưa đủ 5 lần lặp có bằng chứng.',
    formatPatch.extend({ id: z.string().max(60).optional() }),
    (ctx, a: z.infer<typeof formatPatch> & { id?: string }) => {
      const { id, ...rest } = a;
      const exist = id ? getFormat(ctx, id) : listFormats(ctx).find((f) => f.name.toLowerCase() === String((rest as { name?: string }).name ?? '').trim().toLowerCase());
      if (exist) return patchFormat(ctx, exist.id, rest);
      return createFormat(ctx, kaneFormatInputSchema.parse(rest));
    }),

  tool('kane_gsb_add',
    'Kho nội dung Kane: thêm một video vào bảng Gold/Silver/Bronze của format (tier gold/silver/bronze, lượt xem, EOV, chiến thuật, up = 5 yếu tố đẩy lên, down = 4 yếu tố kéo xuống, mỗi ô 0-2). Video có trong Dream 100: chỉ cần formatId + videoId (tiêu đề, link, lượt xem, hạng lấy từ video; tier bỏ trống thì tính từ ratio). Video ngoài: gửi title + tier. Dùng khi phân tích video (skill mkt-kane-gsb-research-builder). Sau đó chủ bấm tính lại ngưỡng.',
    z.object({ formatId: z.string().min(1).max(60) }).extend({
      videoId: kaneGsbInputSchema.shape.videoId.optional(),
      title: kaneGsbInputSchema.shape.title.optional(),
      url: z.string().trim().max(1000).optional(),
      views: kaneGsbInputSchema.shape.views.optional(),
      tier: z.enum(KANE_TIERS).optional(),
      eov: z.string().trim().max(80).optional(),
      tactics: z.string().trim().max(500).optional(),
      up: kaneGsbInputSchema.shape.up.optional(),
      down: kaneGsbInputSchema.shape.down.optional(),
    }),
    (ctx, a) => {
      const { formatId, ...row } = a;
      // Video có trong Dream 100: luôn lấy tiêu đề, link, lượt xem từ video (bot hay gửi kèm title mà thiếu views).
      const inDream = row.videoId ? !!ctx.db.prepare('SELECT 1 FROM dream_videos WHERE id = ?').get(row.videoId) : false;
      if (row.videoId && (inDream || !row.title)) {
        const { videoId, tier, title: _t, url: _u, views, ...rest } = row;
        const added = addGsbFromVideo(ctx, videoId, formatId, tier);
        const extra = views != null ? { ...rest, views } : rest;
        const patch = onlyPresent(extra, extra);
        return Object.keys(patch).length ? patchGsb(ctx, added.id, patch) : added;
      }
      return addGsb(ctx, formatId, kaneGsbInputSchema.parse(onlyPresent(row, row)));
    }),

  tool('kane_hypothesis_add',
    'Kho nội dung Kane: thêm giả thuyết cho format (mã H1, H2… tự đánh số). Một giả thuyết là một điều cần kiểm bằng bài thật, vd "Hook bằng con số kéo xem hết tốt hơn hook câu hỏi". Gắn vào ý tưởng bằng trường hypothesis của kane_idea_create.',
    z.object({ formatId: z.string().min(1).max(60) }).extend(kaneHypothesisInputSchema.shape),
    (ctx, a) => {
      const { formatId, ...h } = a;
      return addHypothesis(ctx, formatId, kaneHypothesisInputSchema.parse(h));
    }),

  tool('kane_idea_create',
    'Kho nội dung Kane: lưu một ý tưởng bot đề xuất vào hộp thư ý tưởng (source "bot"; chủ chọn rồi mới giao sản xuất). Điền đủ: formatId (từ kane_formats_list), eov (cảm xúc chủ đích), angle (góc generalist), lastDab (câu chốt), rank 1-5 (1 mạnh nhất), hypothesis, media. Gọi một lần cho mỗi ý tưởng, sau khi đã xem dream_ideas/content_learnings để không trùng.',
    kaneIdeaCreateSchema,
    (ctx, a) => createIdea(ctx, kaneIdeaCreateSchema.parse(a), 'bot')),

  tool('kane_job_get',
    'Kho nội dung Kane: đọc một việc sản xuất (mã kj_…): kịch bản hiện tại, bước nào xong, điểm, ý tưởng gốc, format kèm video Gold và giả thuyết, đường dẫn skill cần đọc. Gọi ngay sau kane_guide, và mỗi khi cần đọc lại bản mới nhất (vd để chấm điểm hoặc đăng).',
    z.object({ id: z.string().min(1).max(40) }),
    (ctx, a) => {
      const job = getJob(ctx, a.id);
      const idea = job.ideaId ? findIdea(ctx, job.ideaId) : null;
      const f = job.formatId ? findFormat(ctx, job.formatId) : null;
      return {
        job, idea,
        format: f ? { format: f, gsb: listGsb(ctx, f.id), hypotheses: listHypotheses(ctx, f.id) } : null,
        skill: skillPath(job.skill),
        next: job.stage === 'working' ? 'Viết (kane_job_update step write) → chấm (step review + score) → video nếu được giao → finished:true.' : `Việc đang ở cột "${job.stage}".`,
      };
    }),

  tool('kane_job_update',
    'Kho nội dung Kane: báo tiến độ việc sản xuất cho AIOS. Gọi khi (1) viết xong: {script, step:"write", stepState:"done"}; (2) chấm xong: {step:"review", stepState:"done", score:{total 0-100, drivers, mix, fixes}}; (3) video xong: {step:"video", stepState:"done", assetUrl}; (4) mọi bước được giao xong: {finished:true}; (5) cần chủ trả lời: {waitingFor}. Điểm dưới ngưỡng thì AIOS tự nhắn viết lại. Bot KHÔNG tự chuyển bài sang đã duyệt hay đăng: server quyết định cột theo luật duyệt.',
    kaneJobBotUpdateSchema,
    async (ctx, a) => ({ job: await applyBotUpdate(ctx, a) })),

  tool('kane_publication_set',
    'Kho nội dung Kane: BẮT BUỘC ngay sau khi đăng (hoặc đăng lỗi) lên từng nền tảng của việc kane-publish: {id, platform, status:"posted", url, account} hoặc {status:"failed", error}. Mỗi nền tảng gọi một lần, không bỏ nền tảng nào. Về sau gọi lại với metrics {h24, h72, d7} (lượt xem). AIOS dùng URL và số d7 để xếp hạng Gold/Silver/Bronze.',
    z.object({ id: z.string().min(1).max(40), platform: z.enum(KANE_PLATFORMS) }).extend(kanePublicationInputSchema.shape),
    (ctx, a) => {
      const { id, platform, ...input } = a;
      return { job: setPublication(ctx, id, platform, onlyPresent(input, input), true) };
    }),
  tool('kane_task_done',
    'Kho nội dung Kane: GỌI CUỐI CÙNG khi làm xong việc tìm format (kind "kane-formats") hoặc đề xuất ý tưởng (kind "kane-ideas"). AIOS đánh dấu việc đã xong và hiện ghi chú cho chủ. Không dùng cho việc sản xuất kj_… (dùng kane_job_update).',
    z.object({ kind: z.enum(['kane-formats', 'kane-ideas']), note: z.string().max(500).optional() }),
    (ctx, a) => {
      const open = ctx.db.prepare("SELECT id FROM agent_tasks WHERE kind = ? AND status IN ('sent', 'needs_approval') ORDER BY created_at DESC LIMIT 1").get(a.kind) as { id: string } | undefined;
      if (!open) return { ok: false, error: 'Không có việc nào đang mở cho loại này.' };
      ctx.db.prepare("UPDATE agent_tasks SET status = 'done', note = COALESCE(?, note), error = NULL, updated_at = ? WHERE id = ?").run(a.note?.trim() || null, new Date().toISOString(), open.id);
      return { ok: true, taskId: open.id };
    }),
];
