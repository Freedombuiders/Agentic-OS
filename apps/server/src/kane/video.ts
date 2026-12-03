// Video của việc sản xuất Kane: AIOS tự tạo việc Video Studio (studio_jobs) từ kịch bản đã đạt kiểm duyệt,
// rồi nhận kết quả về khi việc studio xong. Bot viết chỉ viết kịch bản.
// Chọn mẫu: createJobs bắt buộc ≥ 1 mẫu, nên AIOS chọn mẫu mặc định theo loại (đầu danh sách, Flow chọn mẫu không đòi đầu vào bắt buộc);
// chủ đổi bằng templateRef ở POST /jobs/:id/video, bot Video Studio vẫn đọc nội dung và có thể đề xuất mẫu khác trong chat.
import type { KaneJob, KaneVideoMode, StudioJob, StudioKind } from '@aios/shared';
import { studioJobCreateSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { cancelJob, createJobs, findJob } from '../studio/service.js';
import { StudioError } from '../studio/errors.js';
import { findFlowTemplate, flowStudioTemplates } from '../studio/flow-templates.js';
import { ghostTemplates } from '../studio/ghost.js';
import { listTemplates } from '../studio/templates.js';
import { viralStudioTemplates } from '../studio/viral.js';
import { addEvents, applyBotUpdate, getJob, save, type KaneDeps } from './jobs.js';
import { KaneError } from './store.js';

/** Chế độ video của Kane → loại việc Video Studio. */
export const VIDEO_KIND: Partial<Record<KaneVideoMode, StudioKind>> = { studio: 'motion', flow: 'flow', viral: 'viral', ghost: 'ghost', 'self-shot': 'ghost' };
/** Chế độ chờ chủ tải footage trước khi dựng. */
export const needsFootage = (mode: KaneVideoMode): boolean => mode === 'self-shot' || mode === 'ghost';
export const FOOTAGE_WAIT = 'Chờ chủ tải footage tự quay';
/** Chế độ AIOS tự dựng ngay khi bài đạt kiểm duyệt. */
export const autoVideo = (mode: KaneVideoMode): boolean => mode === 'studio' || mode === 'flow' || mode === 'viral';

async function defaultTemplate(kind: StudioKind): Promise<string> {
  let ref: string | undefined;
  if (kind === 'flow') ref = flowStudioTemplates().find((t) => !findFlowTemplate(t.ref)?.inputs.some((i) => i.required))?.ref ?? flowStudioTemplates()[0]?.ref;
  else if (kind === 'viral') ref = viralStudioTemplates()[0]?.ref;
  else if (kind === 'ghost') ref = ghostTemplates().find((t) => t.ref === 'clean-os')?.ref ?? ghostTemplates()[0]?.ref;
  else ref = (await listTemplates()).find((t) => t.kind === kind)?.ref;
  if (!ref) throw new KaneError(`Chưa có mẫu nào cho loại video "${kind}" trong Video Studio.`, 409);
  return ref;
}

export interface StartVideoOpts { kind?: StudioKind; templateRef?: string; sourcePath?: string }

/** Tạo việc Video Studio cho việc Kane, lưu studioJobId. Việc studio cũ còn chạy thì huỷ. Ném KaneError nếu không tạo được. */
export async function startKaneVideo(ctx: ServerContext, jobId: string, opts: StartVideoOpts = {}, deps: KaneDeps = {}): Promise<StudioJob> {
  const job = getJob(ctx, jobId);
  const kind = opts.kind ?? VIDEO_KIND[job.videoMode];
  if (!kind) throw new KaneError('Việc này không làm video.', 409);
  if (!job.script.trim()) throw new KaneError('Chưa có kịch bản để dựng video. Chờ bot viết xong.', 409);
  if (kind === 'ghost' && !opts.sourcePath) throw new KaneError('Talking Head Editor cần footage: tải footage lên trước.', 409);
  const templateRef = opts.templateRef ?? await defaultTemplate(kind);
  if (job.studioJobId) {
    const old = findJob(ctx, job.studioJobId);
    if (old && old.status !== 'done' && old.status !== 'cancelled' && old.status !== 'error') {
      save(ctx, jobId, { studioJobId: null }); // huỷ việc cũ không được ghi lỗi về việc Kane
      cancelJob(ctx, old.id);
    }
  }
  let created: StudioJob[];
  try {
    created = await createJobs(ctx, studioJobCreateSchema.parse({
      kind, templateRefs: [templateRef], title: job.title, content: job.script.slice(0, 4000), source: { kind: 'kane-job', ref: job.id },
      folderId: undefined, brandId: job.brandId ?? undefined, sourcePath: opts.sourcePath,
      note: `Từ Kho nội dung Kane, việc ${job.id}. Nội dung là kịch bản đã đạt kiểm duyệt; mẫu "${templateRef}" do AIOS chọn mặc định, đổi sang mẫu hợp hơn nếu cần.`,
    }), deps);
  } catch (e) {
    if (e instanceof StudioError) throw new KaneError(e.message, 409);
    throw e;
  }
  const sj = created[0]!;
  const steps = { ...getJob(ctx, jobId).steps, video: 'doing' as const };
  save(ctx, jobId, { studioJobId: sj.id, steps, waitingFor: null });
  addEvents(ctx, jobId, `Đã tạo việc Video Studio ${sj.id} (${kind} · ${sj.templateName})${sj.error ? `. Chưa giao được bot: ${sj.error}` : ''}`);
  return sj;
}

/** Bài đạt kiểm duyệt: tự dựng (studio/flow/viral) hoặc chờ footage (tự quay). Không ném. */
export async function beginKaneVideo(ctx: ServerContext, job: KaneJob, deps: KaneDeps = {}): Promise<void> {
  if (job.steps.video !== 'todo' || job.videoMode === 'none') return;
  if (needsFootage(job.videoMode)) {
    save(ctx, job.id, { steps: { ...job.steps, video: 'doing' }, waitingFor: FOOTAGE_WAIT });
    addEvents(ctx, job.id, 'Bài đạt kiểm duyệt. Chờ chủ tải footage để dựng bằng Talking Head Editor.');
    return;
  }
  try {
    await startKaneVideo(ctx, job.id, {}, deps);
  } catch (e) {
    const msg = e instanceof KaneError ? e.message : 'lỗi không rõ';
    save(ctx, job.id, { waitingFor: `Chưa tạo được việc Video Studio: ${msg} Bấm Dựng video để thử lại.` });
    addEvents(ctx, job.id, `Không tạo được việc Video Studio: ${msg}`);
  }
}

/** Việc studio kết thúc (xong/lỗi/huỷ): ghi về việc Kane. Gọi từ studio/service.ts. Không ném. */
export async function onStudioJobDone(ctx: ServerContext, sj: StudioJob, deps: KaneDeps = {}): Promise<void> {
  try {
    if (sj.source?.kind !== 'kane-job' || !sj.source.ref) return;
    const job = getJob(ctx, sj.source.ref);
    if (job.studioJobId !== sj.id) return; // việc studio cũ đã bị thay bằng bản dựng lại
    if (sj.status === 'done') {
      if (!sj.videoUrl) return;
      addEvents(ctx, job.id, `Video Studio ${sj.id} đã dựng xong`);
      await applyBotUpdate(ctx, { id: job.id, step: 'video', stepState: 'done', assetUrl: sj.videoUrl, waitingFor: null }, deps);
    } else if (sj.status === 'error' || sj.status === 'cancelled') {
      const why = sj.status === 'cancelled' ? 'đã bị huỷ' : `báo lỗi${sj.error ? `: ${sj.error}` : ''}`;
      addEvents(ctx, job.id, `Việc Video Studio ${sj.id} ${why}`);
      save(ctx, job.id, { waitingFor: `Video Studio ${why.slice(0, 200)}. Bấm Dựng lại để thử lại.` });
    }
  } catch (e) {
    ctx.log(`kane: ghi kết quả video lỗi: ${e instanceof Error ? e.message : e}`);
  }
}
