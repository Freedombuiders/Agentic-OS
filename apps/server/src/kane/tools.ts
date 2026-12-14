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
import { applyBotUpdate, getJob, setPublication, setVariant } from './jobs.js';
import { getBundle } from './bundle.js';
import { skillPath } from './messages.js';
import {
  addGsb, addGsbFromVideo, patchGsb, addHypothesis, createFormat, createIdeaChecked, findFormat, getFormat, listFormats, listGsb, listHypotheses, patchFormat, onlyPresent,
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
    async (ctx, a) => await kaneGuide(ctx, a.jobId)),

  tool('kane_formats_list',
    'Kho nội dung Kane: danh sách format (confirmed = lặp ≥5 lần vẫn ăn, watching = 2-4 lần, trend = nhất thời) kèm mức nền, ngưỡng Gold/Bronze, skill và kết quả bài của mình. Dùng trước khi đề xuất ý tưởng hoặc chọn format; chỉ dựng ý tưởng dài hạn trên format confirmed.',
    z.object({ status: z.enum(KANE_FORMAT_STATUSES).optional() }),
    async (ctx, a) => await listFormats(ctx, a.status)),

  tool('kane_format_get',
    'Kho nội dung Kane: một format đầy đủ: nhịp (beats), bảng Gold/Silver/Bronze (video, lượt xem, EOV, chiến thuật, điểm 5 yếu tố đẩy lên / 4 kéo xuống) và giả thuyết H1, H2…. Gọi khi viết hoặc chấm bài theo format đó.',
    z.object({ id: z.string().min(1).max(60) }),
    async (ctx, a) => ({ format: await getFormat(ctx, a.id), gsb: await listGsb(ctx, a.id), hypotheses: await listHypotheses(ctx, a.id) })),

  tool('kane_format_upsert',
    'Kho nội dung Kane: tạo format mới hoặc cập nhật format đã có (gửi id, hoặc trùng tên thì cập nhật). Chỉ gửi các trường cần đổi. Dùng sau khi nhận diện một format lặp lại ở nhiều creator (skill mkt-kane-viral-format-identifier). Không tự đổi status sang confirmed nếu chưa đủ 5 lần lặp có bằng chứng.',
    formatPatch.extend({ id: z.string().max(60).optional() }),
    async (ctx, a: z.infer<typeof formatPatch> & { id?: string }) => {
      const { id, ...rest } = a;
      const exist = id ? await getFormat(ctx, id) : (await listFormats(ctx)).find((f) => f.name.toLowerCase() === String((rest as { name?: string }).name ?? '').trim().toLowerCase());
      if (exist) return await patchFormat(ctx, exist.id, rest);
      return await createFormat(ctx, kaneFormatInputSchema.parse(rest));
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
    async (ctx, a) => {
      const { formatId, ...row } = a;
      // Video có trong Dream 100: luôn lấy tiêu đề, link, lượt xem từ video (bot hay gửi kèm title mà thiếu views).
      const inDream = row.videoId ? !!await ctx.db.prepare('SELECT 1 FROM dream_videos WHERE id = ?').get(row.videoId) : false;
      if (row.videoId && (inDream || !row.title)) {
        const { videoId, tier, title: _t, url: _u, views, ...rest } = row;
        const added = await addGsbFromVideo(ctx, videoId, formatId, tier);
        const extra = views != null ? { ...rest, views } : rest;
        const patch = onlyPresent(extra, extra);
        return Object.keys(patch).length ? await patchGsb(ctx, added.id, patch) : added;
      }
      return await addGsb(ctx, formatId, kaneGsbInputSchema.parse(onlyPresent(row, row)));
    }),

  tool('kane_hypothesis_add',
    'Kho nội dung Kane: thêm giả thuyết cho format (mã H1, H2… tự đánh số). Một giả thuyết là một điều cần kiểm bằng bài thật, vd "Hook bằng con số kéo xem hết tốt hơn hook câu hỏi". Gắn vào ý tưởng bằng trường hypothesis của kane_idea_create.',
    z.object({ formatId: z.string().min(1).max(60) }).extend(kaneHypothesisInputSchema.shape),
    async (ctx, a) => {
      const { formatId, ...h } = a;
      return await addHypothesis(ctx, formatId, kaneHypothesisInputSchema.parse(h));
    }),

  tool('kane_idea_create',
    'Kho nội dung Kane: lưu một ý tưởng bot đề xuất vào hộp thư ý tưởng (source "bot"; chủ chọn rồi mới giao sản xuất). Điền đủ: formatId (từ kane_formats_list), eov (cảm xúc chủ đích), angle (góc generalist), lastDab (câu chốt), rank 1-5 (1 mạnh nhất), hypothesis, media. Việc đề xuất cho kênh: điền brandId và channelIds (mkt_channels.id) của kênh đích. Gọi một lần cho mỗi ý tưởng, sau khi đã xem dream_ideas/content_learnings để không trùng. Ý tưởng từ video Dream (videoId): brand khác cùng ngách vừa lấy video đó với cùng góc thì AIOS từ chối; khác góc thì trả warning, giữ góc và hook khác họ.',
    kaneIdeaCreateSchema,
    async (ctx, a) => {
      const r = await createIdeaChecked(ctx, kaneIdeaCreateSchema.parse(a), 'bot');
      return r.warning ? { ...r.idea, warning: r.warning } : r.idea;
    }),

  tool('kane_job_get',
    'Kho nội dung Kane: đọc một việc sản xuất (mã kj_…): kịch bản hiện tại, bước nào xong, điểm, ý tưởng gốc, format kèm video Gold và giả thuyết, đường dẫn skill cần đọc. Gọi ngay sau kane_guide, và mỗi khi cần đọc lại bản mới nhất (vd để chấm điểm hoặc đăng).',
    z.object({ id: z.string().min(1).max(40) }),
    async (ctx, a) => {
      const job = await getJob(ctx, a.id);
      const idea = job.ideaId ? await findIdea(ctx, job.ideaId) : null;
      const f = job.formatId ? await findFormat(ctx, job.formatId) : null;
      return {
        job, idea,
        format: f ? { format: f, gsb: await listGsb(ctx, f.id), hypotheses: await listHypotheses(ctx, f.id) } : null,
        skill: skillPath(job.skill),
        next: job.stage === 'working' ? 'Viết (kane_job_update step write) → chấm (step review + score) → video nếu được giao → finished:true.' : `Việc đang ở cột "${job.stage}".`,
      };
    }),

  tool('job_bundle_get',
    'Kho nội dung Kane: GỌI ĐẦU TIÊN khi nhận việc sản xuất kj_… (trước kane_guide). Trả gói bối cảnh đã chốt lúc giao việc: brand (giọng, đối tượng, luật, CTA), từng kênh đích (chủ đề, đối tượng, ngôn ngữ, nhân vật, giọng, mức nền lượt xem), bài học đã kiểm chứng và công thức thắng của kênh, format (nhịp, video Gold), đề bài và cảnh báo (thiếu chủ đề, thiếu nhân vật…). Brand đã chọn sẵn: không tự chọn hay đổi brand. Ưu tiên khi mâu thuẫn: brand > kênh > bài học > format > đề bài.',
    z.object({ jobId: z.string().min(1).max(40) }),
    async (ctx, a) => await getBundle(ctx, await getJob(ctx, a.jobId))),

  tool('kane_variant_set',
    'Kho nội dung Kane: lưu bản riêng của MỘT kênh đích: hook (câu mở đầu) và caption hợp chủ đề, ngôn ngữ, nền tảng của kênh đó. Gọi một lần cho mỗi kênh trong gói bối cảnh sau khi viết kịch bản chung. Sửa sau khi chủ đã duyệt thì việc về Chờ duyệt để duyệt lại.',
    z.object({ id: z.string().min(1).max(40), channelId: z.string().min(1).max(200), hook: z.string().max(500).optional(), caption: z.string().max(5000).optional() }),
    async (ctx, a) => ({ job: await setVariant(ctx, a.id, a.channelId, { hook: a.hook, caption: a.caption }) })),

  tool('kane_job_update',
    'Kho nội dung Kane: báo tiến độ việc sản xuất cho AIOS. Gọi khi (1) viết xong: {script, step:"write", stepState:"done"}; (2) chấm xong: {step:"review", stepState:"done", score:{total 0-100, drivers, mix, fixes}}; (3) video xong: {step:"video", stepState:"done", assetUrl}; (4) mọi bước được giao xong: {finished:true}; (5) cần chủ trả lời: {waitingFor}. Điểm dưới ngưỡng thì AIOS tự nhắn viết lại. Bot KHÔNG tự chuyển bài sang đã duyệt hay đăng: server quyết định cột theo luật duyệt.',
    kaneJobBotUpdateSchema,
    async (ctx, a) => ({ job: await applyBotUpdate(ctx, a) })),

  tool('kane_publication_set',
    'Kho nội dung Kane: BẮT BUỘC ngay sau khi đăng (hoặc đăng lỗi) lên từng KÊNH của việc kane-publish: {id, channelId, status:"posted", url, account} hoặc {status:"failed", error}. Mỗi kênh gọi một lần, không bỏ kênh nào. Dùng channelId (ưu tiên); chỉ khi việc cũ chưa gán kênh mới dùng platform. Về sau gọi lại với metrics {h24, h72, d7} (lượt xem). AIOS so số d7 với mức nền của chính kênh đó để xếp hạng Gold/Silver/Bronze.',
    z.object({ id: z.string().min(1).max(40), channelId: z.string().min(1).max(200).optional(), platform: z.enum(KANE_PLATFORMS).optional() }).extend(kanePublicationInputSchema.shape),
    async (ctx, a) => {
      const { id, channelId, platform, ...input } = a;
      const target = channelId ?? platform;
      if (!target) throw new Error('Cần channelId (hoặc platform cho việc cũ chưa gán kênh).');
      return { job: await setPublication(ctx, id, target, onlyPresent(input, input), true) };
    }),
  tool('kane_task_done',
    'Kho nội dung Kane: GỌI CUỐI CÙNG khi làm xong việc tìm format (kind "kane-formats") hoặc đề xuất ý tưởng (kind "kane-ideas"; truyền taskId nếu biết mã việc để đóng đúng việc). AIOS đánh dấu việc đã xong và hiện ghi chú cho chủ. Không dùng cho việc sản xuất kj_… (dùng kane_job_update).',
    z.object({ kind: z.enum(['kane-formats', 'kane-ideas']), taskId: z.string().max(60).optional(), note: z.string().max(500).optional() }),
    async (ctx, a) => {
      // Có taskId thì đóng đúng việc đó (nhiều việc cùng loại có thể đang mở, vd đề xuất ý tưởng cho nhiều brand).
      const open = (a.taskId
        ? await ctx.db.prepare("SELECT id FROM agent_tasks WHERE id = ? AND kind = ? AND status IN ('sent', 'needs_approval')").get(a.taskId, a.kind)
        : await ctx.db.prepare("SELECT id FROM agent_tasks WHERE kind = ? AND status IN ('sent', 'needs_approval') ORDER BY created_at DESC LIMIT 1").get(a.kind)) as { id: string } | undefined;
      if (!open) return { ok: false, error: 'Không có việc nào đang mở cho loại này.' };
      await ctx.db.prepare("UPDATE agent_tasks SET status = 'done', note = COALESCE(?, note), error = NULL, updated_at = ? WHERE id = ?").run(a.note?.trim() || null, new Date().toISOString(), open.id);
      return { ok: true, taskId: open.id };
    }),
];
