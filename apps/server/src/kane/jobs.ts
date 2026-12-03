// Việc sản xuất Kane: bảng cột, luật chuyển cột, giao GenBot, URL đã đăng, xếp hạng theo số đo 7 ngày.
// Luật chuyển cột (docs/CONTENT-KANE.md):
//   giao → working (ý tưởng → assigned) → bot viết xong → (bot Kiểm duyệt riêng chấm | bot viết tự chấm)
//   điểm < reviewMinScore → viết lại tối đa maxRewrites lần, quá thì vẫn sang review kèm cờ điểm thấp
//   xong → approved nếu after=auto + autoPublish + điểm đạt + format confirmed (rồi tự giao kane-publish), không thì review
//   có publication posted → published; đủ số d7 và ≥5 bài đã xếp hạng → ranked.
import type {
  AgentTask, KaneDispatch, KaneJob, KaneJobBotUpdate, KaneMedia, KanePlatform, KanePublication, KanePublicationInput, KaneScore, KaneStage, KaneStepState, KaneTier,
} from '@aios/shared';
import { KANE_PLATFORMS } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError, dispatchAgentTask, followUpAgentTask, type AgentTaskDeps } from '../agent-tasks/service.js';
import { DEFAULT_FOLDER_ID } from '../brain/folders.js';
import { learnFolder } from '../mcp/settings.js';
import { resolveBot, separateReviewerId } from './bots.js';
import { ideasMessage, recipeIdeasMessage, type RecipeIdeasInput, pickWritingSkill, produceMessage, publishMessage, redoMessage, reviewMessage, rewriteMessage, type JobMessageCtx } from './messages.js';
import { beginKaneVideo } from './video.js';
import { findFormat, getFormat, getIdea, getKaneSettings, hex, KaneError, listFormats, listGsb, listHypotheses, nowIso, parseJson, patchIdea, recomputeFormat } from './store.js';

export type KaneDeps = AgentTaskDeps;

interface JobRow {
  id: string; title: string; idea_id: number | null; format_id: string | null; brand_id: string | null; media: KaneMedia; skill: string; stage: KaneStage;
  steps_json: string; video_mode: KaneJob['videoMode']; after: KaneJob['after']; platforms_json: string; score_json: string | null; script: string; asset_url: string | null;
  studio_job_id: string | null; content_id: string | null; agent_task_id: string | null; review_task_id: string | null; publish_task_id: string | null; bot_name: string | null; waiting_for: string | null;
  scheduled_at: string | null; published_at: string | null; tier: KaneTier | null; ratio: number | null; rewrites: number; events_json: string; intent_json: string;
  created_at: string; updated_at: string; f_name?: string | null;
}
interface PubRow { platform: KanePlatform; status: KanePublication['status']; url: string | null; account: string | null; auto: number; posted_at: string | null; error: string | null; h24: number | null; h72: number | null; d7: number | null }

const SELECT = 'SELECT j.*, f.name AS f_name FROM kane_jobs j LEFT JOIN kane_formats f ON f.id = j.format_id';

export function listPublications(ctx: ServerContext, jobId: string): KanePublication[] {
  const rows = ctx.db.prepare('SELECT platform, status, url, account, auto, posted_at, error, h24, h72, d7 FROM kane_publications WHERE job_id = ?').all(jobId) as PubRow[];
  const order = (p: string) => KANE_PLATFORMS.indexOf(p as KanePlatform);
  return rows.sort((a, b) => order(a.platform) - order(b.platform)).map((r) => ({
    platform: r.platform, status: r.status, url: r.url, account: r.account, auto: !!r.auto, postedAt: r.posted_at, error: r.error, metrics: { h24: r.h24, h72: r.h72, d7: r.d7 },
  }));
}

/** Link mở luồng chat GenBot của việc (giống Dream 100 › Clone video). */
function chatUrl(ctx: ServerContext, taskId: string | null): string | null {
  if (!taskId) return null;
  const t = ctx.db.prepare('SELECT genbot_bot_id, thread FROM agent_tasks WHERE id = ?').get(taskId) as { genbot_bot_id: string; thread: string | null } | undefined;
  if (!t) return null;
  const q = new URLSearchParams({ bot: t.genbot_bot_id });
  if (t.thread) q.set('thread', t.thread);
  return `/genbot?${q.toString()}`;
}

function toJob(ctx: ServerContext, r: JobRow): KaneJob {
  const steps = { write: 'off', review: 'off', video: 'off', ...parseJson<Record<string, string>>(r.steps_json, {}) } as KaneJob['steps'];
  const intent = parseJson<Partial<KaneJob['intent']>>(r.intent_json, {});
  return {
    id: r.id, title: r.title, ideaId: r.idea_id, formatId: r.f_name ? r.format_id : null, formatName: r.f_name ?? null, brandId: r.brand_id, media: r.media, skill: r.skill, stage: r.stage,
    steps, videoMode: r.video_mode, after: r.after, platforms: parseJson(r.platforms_json, []), score: parseJson<KaneScore | null>(r.score_json, null), script: r.script,
    assetUrl: r.asset_url, studioJobId: r.studio_job_id ?? null, contentId: r.content_id, agentTaskId: r.agent_task_id, botName: r.bot_name, chatUrl: chatUrl(ctx, r.agent_task_id), waitingFor: r.waiting_for, scheduledAt: r.scheduled_at, publishedAt: r.published_at,
    tier: r.tier, ratio: r.ratio, publications: listPublications(ctx, r.id), events: parseJson(r.events_json, []),
    intent: { eov: intent.eov ?? null, angle: intent.angle ?? null, lastDab: intent.lastDab ?? '', hypothesis: intent.hypothesis ?? '' }, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export function getJob(ctx: ServerContext, id: string): KaneJob {
  const r = ctx.db.prepare(`${SELECT} WHERE j.id = ?`).get(id) as JobRow | undefined;
  if (!r) throw new KaneError('Không thấy việc sản xuất này.', 404);
  return toJob(ctx, r);
}
export function listJobs(ctx: ServerContext): KaneJob[] {
  return (ctx.db.prepare(`${SELECT} ORDER BY j.created_at DESC, j.rowid DESC`).all() as JobRow[]).map((r) => toJob(ctx, r));
}

const COLS: Record<string, string> = {
  title: 'title', stage: 'stage', steps: 'steps_json', platforms: 'platforms_json', score: 'score_json', script: 'script', assetUrl: 'asset_url', studioJobId: 'studio_job_id', contentId: 'content_id',
  agentTaskId: 'agent_task_id', reviewTaskId: 'review_task_id', publishTaskId: 'publish_task_id', botName: 'bot_name', waitingFor: 'waiting_for', scheduledAt: 'scheduled_at',
  publishedAt: 'published_at', tier: 'tier', ratio: 'ratio', rewrites: 'rewrites', events: 'events_json',
};
const JSON_COLS = new Set(['steps', 'platforms', 'score', 'events']);

export function save(ctx: ServerContext, id: string, patch: Record<string, unknown>): void {
  const sets: string[] = [];
  const args: unknown[] = [];
  for (const [k, v] of Object.entries(patch)) {
    const col = COLS[k];
    if (!col || v === undefined) continue;
    sets.push(`${col} = ?`);
    args.push(JSON_COLS.has(k) && v !== null ? JSON.stringify(v) : v);
  }
  if (sets.length) ctx.db.prepare(`UPDATE kane_jobs SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).run(...args, nowIso(), id);
}

export function addEvents(ctx: ServerContext, id: string, ...texts: string[]): void {
  const r = ctx.db.prepare('SELECT events_json FROM kane_jobs WHERE id = ?').get(id) as { events_json: string } | undefined;
  if (!r || !texts.length) return;
  const at = nowIso();
  const events = [...parseJson<{ at: string; text: string }[]>(r.events_json, []), ...texts.map((text) => ({ at, text: text.slice(0, 500) }))].slice(-100);
  save(ctx, id, { events });
}

// ── Bối cảnh cho lời giao việc ─────────────────────────────────────────────
function messageCtx(ctx: ServerContext, job: KaneJob): JobMessageCtx {
  const idea = job.ideaId ? ((): ReturnType<typeof getIdea> | null => { try { return getIdea(ctx, job.ideaId!); } catch { return null; } })() : null;
  const f = job.formatId ? findFormat(ctx, job.formatId) : null;
  return {
    job, idea, settings: getKaneSettings(ctx), folderId: learnFolder(ctx) || DEFAULT_FOLDER_ID,
    format: f ? { format: f, gsb: listGsb(ctx, f.id), hypotheses: listHypotheses(ctx, f.id) } : null,
    separateReviewer: !!separateReviewerId(ctx, taskBotId(ctx, job.agentTaskId)),
  };
}
const taskBotId = (ctx: ServerContext, taskId: string | null): string | null =>
  taskId ? ((ctx.db.prepare('SELECT bot_id FROM agent_tasks WHERE id = ?').get(taskId) as { bot_id: string } | undefined)?.bot_id ?? null) : null;

export async function send(ctx: ServerContext, kind: AgentTask['kind'], subjectId: string, botId: string, message: string, note: string, deps: KaneDeps): Promise<AgentTask> {
  try {
    const t = await dispatchAgentTask(ctx, { kind, subjectId, botId, note, message }, deps);
    if (t.status === 'error') throw new KaneError(t.error ?? 'Gửi cho bot không được.', 409);
    return t;
  } catch (e) {
    if (e instanceof AgentTaskError) throw new KaneError(e.message, e.status === 404 ? 404 : 409);
    throw e;
  }
}
async function follow(ctx: ServerContext, taskId: string, message: string, deps: KaneDeps): Promise<void> {
  try {
    await followUpAgentTask(ctx, taskId, message, deps);
  } catch (e) {
    if (e instanceof AgentTaskError) throw new KaneError(e.message, 409);
    throw e;
  }
}

// ── Giao việc ──────────────────────────────────────────────────────────────
export async function dispatchJobs(ctx: ServerContext, input: KaneDispatch, deps: KaneDeps = {}): Promise<{ jobs: KaneJob[]; errors: string[] }> {
  const errors: string[] = [];
  const jobs: KaneJob[] = [];
  const writer = resolveBot(ctx, 'writer', input.botId);
  if ('error' in writer) return { jobs, errors: [writer.error] };
  const insert = ctx.db.prepare(
    `INSERT INTO kane_jobs (id, title, idea_id, format_id, brand_id, media, skill, stage, steps_json, video_mode, after, platforms_json, events_json, intent_json, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,'working',?,?,?,?,?,?,?,?)`,
  );
  for (const ideaId of [...new Set(input.ideaIds)]) {
    let idea;
    try {
      idea = getIdea(ctx, ideaId);
    } catch {
      errors.push(`Ý tưởng #${ideaId}: không còn trong kho.`);
      continue;
    }
    if (idea.status === 'discarded') { errors.push(`Ý tưởng "${idea.title}": đã bỏ, không giao được.`); continue; }
    const format = idea.formatId ? findFormat(ctx, idea.formatId) : null;
    const media: KaneMedia = idea.media ?? format?.media ?? 'short';
    const skill = pickWritingSkill(format?.skill, media);
    const noVideo = media === 'post' || input.videoMode === 'none';
    const state = (on: boolean): KaneStepState => (on ? 'todo' : 'off');
    const steps = { write: state(input.steps.write), review: state(input.steps.review), video: state(input.steps.video && !noVideo) };
    const id = `kj_${hex(6)}`;
    const at = nowIso();
    const intent = { eov: idea.eov, angle: idea.angle, lastDab: idea.lastDab, hypothesis: idea.hypothesis };
    insert.run(id, idea.title, idea.id, format?.id ?? null, input.brandId ?? null, media, skill, JSON.stringify(steps), noVideo ? 'none' : input.videoMode, input.after, JSON.stringify(input.platforms),
      JSON.stringify([{ at, text: 'Giao cho GenBot' }]), JSON.stringify(intent), at, at);
    try {
      const msgCtx = messageCtx(ctx, getJob(ctx, id));
      const task = await send(ctx, 'kane-produce', id, writer.id, produceMessage(msgCtx), idea.title, deps);
      save(ctx, id, { agentTaskId: task.id, botName: task.botName });
      patchIdea(ctx, idea.id, { status: 'assigned' });
      jobs.push(getJob(ctx, id));
    } catch (e) {
      ctx.db.prepare('DELETE FROM kane_jobs WHERE id = ?').run(id);
      errors.push(`Ý tưởng "${idea.title}": ${e instanceof KaneError ? e.message : 'không giao được cho bot.'}`);
    }
  }
  return { jobs, errors };
}

// ── Ngày giờ đăng ──────────────────────────────────────────────────────────
/** Giờ publishTime hôm nay, hoặc ngày mai nếu đã qua. */
export function defaultSchedule(publishTime: string, now = new Date()): string {
  const [h, m] = publishTime.split(':').map(Number) as [number, number];
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

// ── Duyệt, sửa, đăng ───────────────────────────────────────────────────────
export function approveJob(ctx: ServerContext, id: string): KaneJob {
  const j = getJob(ctx, id);
  if (j.stage !== 'review') throw new KaneError('Chỉ duyệt được việc đang ở cột Chờ duyệt.', 409);
  save(ctx, id, { stage: 'approved', scheduledAt: j.scheduledAt ?? defaultSchedule(getKaneSettings(ctx).publishTime), waitingFor: null });
  addEvents(ctx, id, 'Chủ đã duyệt');
  return getJob(ctx, id);
}

export async function redoJob(ctx: ServerContext, id: string, message: string, deps: KaneDeps = {}): Promise<KaneJob> {
  const j = getJob(ctx, id);
  if (!j.agentTaskId) throw new KaneError('Việc này chưa giao cho bot nên chưa có luồng để nhắn tiếp.', 409);
  if (j.stage === 'ranked' || j.stage === 'discarded') throw new KaneError('Việc đã xếp hạng hoặc đã bỏ, không yêu cầu sửa được.', 409);
  await follow(ctx, j.agentTaskId, redoMessage(j, message), deps);
  const steps = { ...j.steps, write: 'doing' as KaneStepState, review: j.steps.review === 'off' ? 'off' as KaneStepState : 'todo' as KaneStepState };
  save(ctx, id, { stage: 'working', steps, waitingFor: null });
  addEvents(ctx, id, `Chủ yêu cầu sửa: ${message.slice(0, 200)}`);
  return getJob(ctx, id);
}

function ensurePending(ctx: ServerContext, id: string, platforms: KanePlatform[]): void {
  const ins = ctx.db.prepare("INSERT OR IGNORE INTO kane_publications (job_id, platform, status) VALUES (?,?,'pending')");
  for (const p of platforms) ins.run(id, p);
}

/** Giao kane-publish cho bot Đăng & Đo với các nền tảng đã chọn (chưa đăng xong). Dùng cho nút Đăng và chế độ tự đăng. */
export async function publishJob(ctx: ServerContext, id: string, deps: KaneDeps = {}): Promise<KaneJob> {
  const j = getJob(ctx, id);
  if (j.stage !== 'approved' && j.stage !== 'published') throw new KaneError('Duyệt bài trước khi đăng.', 409);
  if (!j.platforms.length) throw new KaneError('Chưa chọn nền tảng nào để đăng.', 409);
  const bot = resolveBot(ctx, 'publisher');
  if ('error' in bot) throw new KaneError(bot.error, 409);
  ensurePending(ctx, id, j.platforms);
  const todo = j.platforms.filter((p) => j.publications.find((x) => x.platform === p)?.status !== 'posted');
  if (!todo.length) throw new KaneError('Mọi nền tảng đã chọn đều đã đăng.', 409);
  const task = await send(ctx, 'kane-publish', id, bot.id, publishMessage(messageCtx(ctx, j), todo), j.title, deps);
  save(ctx, id, { publishTaskId: task.id });
  addEvents(ctx, id, `Giao bot ${task.botName} đăng: ${todo.join(', ')}`);
  return getJob(ctx, id);
}

// ── Cập nhật của chủ (kéo thả, sửa chữ) ────────────────────────────────────
export function patchJob(ctx: ServerContext, id: string, p: { stage?: KaneStage; title?: string; script?: string; platforms?: KanePlatform[]; scheduledAt?: string | null; tier?: KaneTier | null; ratio?: number | null }): KaneJob {
  const j = getJob(ctx, id);
  const patch: Record<string, unknown> = { title: p.title, script: p.script, platforms: p.platforms, scheduledAt: p.scheduledAt, tier: p.tier, ratio: p.ratio };
  let stage = p.stage ?? j.stage;
  if (p.stage === 'approved' && !(p.scheduledAt ?? j.scheduledAt)) patch.scheduledAt = defaultSchedule(getKaneSettings(ctx).publishTime);
  // Chưa đủ 5 bài để tính mức nền: chủ tự chọn hạng, bài đã đăng thì sang Đã xếp hạng.
  if (p.tier && stage === 'published') stage = 'ranked';
  if (stage !== j.stage) patch.stage = stage;
  save(ctx, id, patch);
  if (stage === 'ranked' && p.tier) feedGsb(ctx, id);
  if (p.platforms) ensurePending(ctx, id, p.platforms.filter((x) => j.stage === 'published' || j.stage === 'approved'));
  return getJob(ctx, id);
}

// ── Bot báo tiến độ ────────────────────────────────────────────────────────
const hasReviewTask = (ctx: ServerContext, id: string): boolean =>
  !!(ctx.db.prepare('SELECT review_task_id FROM kane_jobs WHERE id = ?').get(id) as { review_task_id: string | null } | undefined)?.review_task_id;
const allDone = (steps: KaneJob['steps']) => Object.values(steps).every((s) => s === 'off' || s === 'done');

/** Hoàn tất việc: chọn cột kế theo after/ngưỡng điểm/format. Chỉ gọi khi stage đang là working. */
async function finalize(ctx: ServerContext, job: KaneJob, steps: KaneJob['steps'], score: KaneScore | null, deps: KaneDeps, lowFlag: boolean): Promise<void> {
  const s = getKaneSettings(ctx);
  // Điểm thấp mà video chưa làm: giữ trạng thái video thật, không đánh dấu xong.
  const done = Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v === 'off' ? 'off' : k === 'video' && lowFlag && v !== 'done' ? v : 'done'])) as KaneJob['steps'];
  const format = job.formatId ? findFormat(ctx, job.formatId) : null;
  const auto = job.after === 'auto' && s.autoPublish && !lowFlag && !!score && score.total >= s.autoMinScore && score.total >= s.reviewMinScore && format?.status === 'confirmed';
  if (!auto) {
    save(ctx, job.id, { steps: done, stage: 'review', waitingFor: null });
    const why = job.after === 'auto'
      ? !s.autoPublish ? 'tự đăng đang tắt' : !score ? 'chưa có điểm' : lowFlag || score.total < s.autoMinScore ? 'điểm chưa đủ ngưỡng tự đăng' : 'format chưa xác nhận'
      : null;
    addEvents(ctx, job.id, `Xong, chuyển Chờ duyệt${why ? ` (${why})` : ''}${lowFlag ? ' · CỜ ĐIỂM THẤP' : ''}`);
    return;
  }
  save(ctx, job.id, { steps: done, stage: 'approved', waitingFor: null, scheduledAt: job.scheduledAt ?? defaultSchedule(s.publishTime) });
  addEvents(ctx, job.id, `Tự duyệt: điểm ${score!.total} ≥ ${s.autoMinScore}, format đã xác nhận`);
  try {
    await publishJob(ctx, job.id, deps);
  } catch (e) {
    addEvents(ctx, job.id, `Chưa giao được cho bot Đăng & Đo: ${e instanceof KaneError ? e.message : 'lỗi không rõ'}. Bấm Đăng để thử lại.`);
  }
}

export async function applyBotUpdate(ctx: ServerContext, u: KaneJobBotUpdate, deps: KaneDeps = {}): Promise<KaneJob> {
  const job = getJob(ctx, u.id);
  const s = getKaneSettings(ctx);
  const steps = { ...job.steps };
  const patch: Record<string, unknown> = {};
  const events: string[] = [];
  const working = job.stage === 'working';
  if (u.step && u.stepState) steps[u.step] = u.stepState;
  if (u.script !== undefined) patch.script = u.script;
  if (u.assetUrl !== undefined) patch.assetUrl = u.assetUrl;
  if (u.contentId !== undefined) patch.contentId = u.contentId;
  if (u.waitingFor !== undefined) patch.waitingFor = u.waitingFor;
  if (u.note) events.push(u.note);
  if (u.step && u.stepState) events.push(`Bước ${u.step}: ${u.stepState}`);

  let score = job.score;
  let rewrites = (ctx.db.prepare('SELECT rewrites FROM kane_jobs WHERE id = ?').get(job.id) as { rewrites: number }).rewrites;
  let lowFlag = false;
  let rewrite: { score: KaneScore } | null = null;
  if (u.score) {
    score = { ...u.score, rewrites };
    if (steps.review === 'todo' || steps.review === 'doing') steps.review = 'done';
    events.push(`Điểm Kane ${u.score.total}/100`);
    if (working && u.score.total < s.reviewMinScore) {
      if (rewrites < s.maxRewrites) {
        rewrites += 1;
        score = { ...u.score, rewrites };
        rewrite = { score };
        steps.write = 'doing';
        steps.review = steps.review === 'off' ? 'off' : 'todo';
      } else {
        lowFlag = true;
        events.push(`Điểm thấp hơn ngưỡng ${s.reviewMinScore} sau ${rewrites} lần viết lại`);
      }
    }
    patch.score = score;
    patch.rewrites = rewrites;
  }

  const writeDone = working && u.step === 'write' && u.stepState === 'done';
  let reviewDispatch: string | null = null;
  if (writeDone && steps.review !== 'off' && !rewrite) {
    reviewDispatch = separateReviewerId(ctx, taskBotId(ctx, job.agentTaskId));
    steps.review = reviewDispatch ? 'doing' : 'todo';
  }
  patch.steps = steps;
  save(ctx, job.id, patch);
  if (events.length) addEvents(ctx, job.id, ...events);

  if (rewrite && job.agentTaskId) {
    try {
      await follow(ctx, job.agentTaskId, rewriteMessage(job, rewrite.score, s.reviewMinScore, rewrites, s.maxRewrites), deps);
      addEvents(ctx, job.id, `Nhắn bot viết lại lần ${rewrites}/${s.maxRewrites}`);
    } catch (e) {
      addEvents(ctx, job.id, `Không nhắn được bot viết lại: ${e instanceof KaneError ? e.message : 'lỗi không rõ'}`);
      save(ctx, job.id, { waitingFor: 'Cần viết lại nhưng chưa nhắn được bot. Bấm Sửa lại để nhắn tay.' });
    }
    return getJob(ctx, job.id);
  }
  if (reviewDispatch) {
    try {
      const fresh = getJob(ctx, job.id);
      const task = await send(ctx, 'kane-review', job.id, reviewDispatch, reviewMessage(messageCtx(ctx, fresh)), job.title, deps);
      save(ctx, job.id, { reviewTaskId: task.id });
      addEvents(ctx, job.id, `Giao bot ${task.botName} kiểm duyệt`);
    } catch (e) {
      // Không giao được bot Kiểm duyệt riêng: bot viết tự chấm.
      save(ctx, job.id, { steps: { ...steps, review: 'todo' } });
      addEvents(ctx, job.id, `Không giao được bot Kiểm duyệt (${e instanceof KaneError ? e.message : 'lỗi không rõ'}): bot viết tự chấm.`);
    }
    return getJob(ctx, job.id);
  }
  // Bài đạt kiểm duyệt (bot Kiểm duyệt riêng chấm đạt, bot tự chấm đạt, hoặc tắt kiểm duyệt và viết xong): AIOS tự lo video.
  const scriptOk = !!u.score && !lowFlag && !rewrite;
  const writtenNoReview = writeDone && steps.review === 'off';
  if (working && steps.video === 'todo' && (scriptOk || writtenNoReview || (u.finished && !lowFlag))) {
    await beginKaneVideo(ctx, getJob(ctx, job.id), deps);
    steps.video = getJob(ctx, job.id).steps.video;
  }
  const latest = getJob(ctx, job.id);
  // Còn video chưa xong thì chưa sang Chờ duyệt (trừ khi điểm thấp sau khi hết lượt viết lại: vẫn sang review kèm cờ, video để nguyên).
  const videoPending = steps.video === 'todo' || steps.video === 'doing';
  const low = lowFlag || (!!score && score.total < s.reviewMinScore);
  if (working && latest.stage === 'working' && (u.finished || allDone(steps)) && !(videoPending && !low)) await finalize(ctx, latest, steps, score, deps, low);
  return getJob(ctx, job.id);
}

// ── URL đã đăng và xếp hạng ────────────────────────────────────────────────
/** Tổng d7 của các nền tảng đã đăng; null nếu chưa đăng nơi nào hoặc còn nơi đã đăng chưa có số d7. */
export function totalD7(pubs: KanePublication[]): number | null {
  const posted = pubs.filter((p) => p.status === 'posted');
  if (!posted.length || posted.some((p) => p.metrics.d7 === null)) return null;
  return posted.reduce((a, p) => a + (p.metrics.d7 ?? 0), 0);
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Mức nền = trung vị tổng d7 của các bài đã xếp hạng (cần ≥ 5 bài); chưa đủ thì null. */
export function rankedBaseline(ctx: ServerContext, excludeId?: string): number | null {
  const ids = ctx.db.prepare("SELECT id FROM kane_jobs WHERE stage = 'ranked' AND id != ?").all(excludeId ?? '') as { id: string }[];
  const totals = ids.map((r) => totalD7(listPublications(ctx, r.id))).filter((t): t is number => t !== null);
  return totals.length >= 5 ? median(totals) : null;
}

export function tierFromTotal(total: number, baseline: number): KaneTier {
  return total >= baseline * 5 ? 'gold' : total < baseline ? 'bronze' : 'silver';
}

/** Gọi sau mỗi lần publication đổi: có bài posted thì published; đủ d7 và có mức nền thì ranked. */
function settleStage(ctx: ServerContext, id: string): void {
  const j = getJob(ctx, id);
  if (j.stage === 'discarded' || j.stage === 'ranked') return;
  const posted = j.publications.filter((p) => p.status === 'posted');
  if (!posted.length) return;
  if (j.stage !== 'published') {
    const first = posted.map((p) => p.postedAt).filter((x): x is string => !!x).sort()[0];
    save(ctx, id, { stage: 'published', publishedAt: j.publishedAt ?? first ?? nowIso(), waitingFor: null });
    addEvents(ctx, id, `Đã đăng: ${posted.map((p) => p.platform).join(', ')}`);
  }
  const total = totalD7(j.publications);
  if (total === null) return;
  const base = rankedBaseline(ctx, id);
  if (base === null || base <= 0) return;
  const tier = tierFromTotal(total, base);
  save(ctx, id, { stage: 'ranked', tier, ratio: Math.round((total / base) * 100) / 100 });
  addEvents(ctx, id, `Xếp hạng ${tier}: tổng d7 ${total} so với mức nền ${base}`);
  feedGsb(ctx, id);
}

/** Bài của mình đã xếp hạng thì thêm (hoặc cập nhật) một dòng Gold/Silver/Bronze của format, đánh dấu video_id = "own:<jobId>" để không trùng, rồi tính lại ngưỡng. */
export function feedGsb(ctx: ServerContext, id: string): void {
  const j = getJob(ctx, id);
  if (!j.formatId || !j.tier) return;
  const posted = j.publications.filter((p) => p.status === 'posted');
  const views = totalD7(j.publications) ?? (posted.some((p) => p.metrics.d7 !== null) ? posted.reduce((a, p) => a + (p.metrics.d7 ?? 0), 0) : null);
  const vid = `own:${id}`;
  const exist = ctx.db.prepare('SELECT id FROM kane_gsb WHERE format_id = ? AND video_id = ?').get(j.formatId, vid) as { id: string } | undefined;
  const url = posted.find((p) => p.url)?.url ?? '';
  const tactics = j.intent.hypothesis ? `Bài của mình · giả thuyết: ${j.intent.hypothesis}` : 'Bài của mình';
  if (exist) {
    ctx.db.prepare('UPDATE kane_gsb SET title = ?, url = ?, views = ?, tier = ?, eov = ?, tactics = ? WHERE id = ?').run(j.title, url, views, j.tier, j.intent.eov ?? '', tactics, exist.id);
  } else {
    ctx.db.prepare('INSERT INTO kane_gsb (id, format_id, video_id, title, url, views, tier, eov, tactics, up_json, down_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(`kg_${hex(6)}`, j.formatId, vid, j.title, url, views, j.tier, j.intent.eov ?? '', tactics, '[0,0,0,0,0]', '[0,0,0,0]', nowIso());
  }
  try { recomputeFormat(ctx, j.formatId); } catch { /* chưa có dòng nào có lượt xem */ }
  addEvents(ctx, id, 'Đã ghi bài vào bảng Gold/Silver/Bronze của format');
}

/** Lưu URL/trạng thái một nền tảng. auto: true khi do bot (MCP) ghi, false khi chủ dán tay. */
export function setPublication(ctx: ServerContext, id: string, platform: KanePlatform, input: KanePublicationInput, auto: boolean): KaneJob {
  const j = getJob(ctx, id);
  const cur = j.publications.find((p) => p.platform === platform);
  const url = input.url !== undefined ? (input.url || null) : cur?.url ?? null;
  const status = input.status ?? (url ? 'posted' : cur?.status ?? 'pending');
  if (status === 'posted' && !url) throw new KaneError('Đã đăng thì cần có link bài.');
  const postedAt = status === 'posted' ? (input.postedAt ?? cur?.postedAt ?? nowIso()) : input.postedAt ?? cur?.postedAt ?? null;
  const m = { h24: input.metrics?.h24 ?? cur?.metrics.h24 ?? null, h72: input.metrics?.h72 ?? cur?.metrics.h72 ?? null, d7: input.metrics?.d7 ?? cur?.metrics.d7 ?? null };
  const error = status === 'failed' ? (input.error ?? cur?.error ?? 'Đăng lỗi.') : (input.error ?? null);
  ctx.db.prepare(
    `INSERT INTO kane_publications (job_id, platform, status, url, account, auto, posted_at, error, h24, h72, d7) VALUES (?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(job_id, platform) DO UPDATE SET status=excluded.status, url=excluded.url, account=excluded.account, auto=excluded.auto, posted_at=excluded.posted_at, error=excluded.error, h24=excluded.h24, h72=excluded.h72, d7=excluded.d7`,
  ).run(id, platform, status, url, input.account !== undefined ? input.account : cur?.account ?? null, (url && input.url !== undefined ? auto : cur ? cur.auto : auto) ? 1 : 0, postedAt, error, m.h24, m.h72, m.d7);
  if (status === 'failed') addEvents(ctx, id, `Đăng ${platform} lỗi: ${error}`);
  if (!j.platforms.includes(platform)) save(ctx, id, { platforms: [...j.platforms, platform] });
  settleStage(ctx, id);
  return getJob(ctx, id);
}

// ── Ý tưởng hằng ngày ──────────────────────────────────────────────────────
/** Giao kane-ideas cho bot Chiến lược: một format (formatId) hoặc mọi format đã xác nhận. */
export async function dispatchIdeas(ctx: ServerContext, formatId: string | null, deps: KaneDeps = {}): Promise<AgentTask> {
  let formats = formatId ? [getFormat(ctx, formatId)] : listFormats(ctx, 'confirmed');
  // Chưa có format nào xác nhận: dùng format đang theo dõi (tin nhắn nói rõ là chưa xác nhận).
  if (!formats.length && !formatId) formats = listFormats(ctx, 'watching');
  if (!formats.length) throw new KaneError('Chưa có format nào để đề xuất ý tưởng. Bấm "Bot tìm format từ Dream 100" ở tab Format trước.', 409);
  const bot = resolveBot(ctx, 'strategist');
  if ('error' in bot) throw new KaneError(bot.error, 409);
  const s = getKaneSettings(ctx);
  const message = ideasMessage({
    formats: formats.map((f) => ({ format: f, gsb: listGsb(ctx, f.id), hypotheses: listHypotheses(ctx, f.id) })),
    perDay: s.ideasPerDay, folderId: learnFolder(ctx) || DEFAULT_FOLDER_ID, settings: s,
  });
  return send(ctx, 'kane-ideas', formatId ?? 'all', bot.id, message, formats.map((f) => f.name).join(', ').slice(0, 300), deps);
}


/** Giao kane-ideas theo công thức thắng của audit nội dung (subjectId 'recipe'). */
export async function dispatchRecipeIdeas(ctx: ServerContext, input: RecipeIdeasInput, deps: KaneDeps = {}): Promise<AgentTask> {
  const bot = resolveBot(ctx, 'strategist');
  if ('error' in bot) throw new KaneError(bot.error, 409);
  const message = recipeIdeasMessage({ input, formats: listFormats(ctx).map((f) => ({ id: f.id, name: f.name })), folderId: learnFolder(ctx) || DEFAULT_FOLDER_ID });
  return send(ctx, 'kane-ideas', 'recipe', bot.id, message, `Công thức: ${input.topic.label} × ${input.storyFormat.label} × ${input.hook.label}`.slice(0, 300), deps);
}
