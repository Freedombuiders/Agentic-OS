// Việc sản xuất Kane: bảng cột, luật chuyển cột, giao GenBot, URL đã đăng theo kênh, xếp hạng theo mức nền của từng kênh.
// Luật chuyển cột (docs/CONTENT-KANE.md):
//   giao (brand + kênh đích, gói bối cảnh đóng băng) → working → bot viết xong → (bot Kiểm duyệt riêng chấm | bot viết tự chấm)
//   điểm < reviewMinScore → viết lại tối đa maxRewrites lần, quá thì vẫn sang review kèm cờ điểm thấp
//   xong → approved nếu after=auto + autoPublish + điểm đạt + format confirmed, không thì review
//   duyệt gắn mã băm (kịch bản + thành phẩm + hook/caption từng kênh): sửa sau duyệt thì về review; đăng chỉ khi mã băm còn khớp
//   mỗi kênh một publication có khung giờ riêng; có publication posted → published; mọi bài đã đăng có d7 và hạng → ranked.
import crypto from 'node:crypto';
import type {
  AgentTask, KaneDispatch, KaneJob, KaneJobBotUpdate, KaneMedia, KanePlatform, KanePublication, KanePublicationInput, KaneScore, KaneStage, KaneStepState, KaneTier,
} from '@aios/shared';
import { KANE_PLATFORMS, KANE_TIERS, nextSlots, tierFromRatio } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError, dispatchAgentTask, followUpAgentTask, type AgentTaskDeps } from '../agent-tasks/service.js';
import { DEFAULT_FOLDER_ID } from '../brain/folders.js';
import { learnFolder } from '../mcp/settings.js';
import { brandOfChannels, channelBrief, getProfile, safeCatalog } from '../channels/profiles.js';
import { resolveBot, separateReviewerId } from './bots.js';
import { channelIdeasMessage, ideasMessage, recipeIdeasMessage, type RecipeIdeasInput, pickWritingSkill, produceMessage, publishMessage, redoMessage, reviewMessage, rewriteMessage, type JobMessageCtx } from './messages.js';
import { freezeBundle } from './bundle.js';
import { channelBaseline } from './ranking.js';
import { beginKaneVideo } from './video.js';
import { findFormat, getFormat, getIdea, getKaneSettings, hex, KaneError, listFormats, listGsb, listHypotheses, nowIso, parseJson, patchIdea, recomputeFormat } from './store.js';
import { seqMap, seqFilter } from '../lib/seq.js';

export type KaneDeps = AgentTaskDeps;

interface JobRow {
  id: string; title: string; idea_id: number | null; format_id: string | null; brand_id: string | null; media: KaneMedia; skill: string; stage: KaneStage;
  steps_json: string; video_mode: KaneJob['videoMode']; after: KaneJob['after']; platforms_json: string; score_json: string | null; script: string; asset_url: string | null;
  studio_job_id: string | null; content_id: string | null; agent_task_id: string | null; review_task_id: string | null; publish_task_id: string | null; bot_name: string | null; waiting_for: string | null;
  scheduled_at: string | null; published_at: string | null; tier: KaneTier | null; ratio: number | null; rewrites: number; events_json: string; intent_json: string;
  channel_ids_json: string; bundle_at: string | null; approved_hash: string | null; approved_by: string | null; approved_at: string | null; approved_auto: number;
  created_at: string; updated_at: string; f_name?: string | null;
}
interface PubRow {
  channel_id: string; platform: KanePlatform; status: KanePublication['status']; hook: string; caption: string; slot_at: string | null; url: string | null; account: string | null; auto: number;
  posted_at: string | null; error: string | null; h24: number | null; h72: number | null; d7: number | null; tier: KaneTier | null; ratio: number | null; tries: number; c_name: string | null;
}

const SELECT = 'SELECT j.*, f.name AS f_name FROM kane_jobs j LEFT JOIN kane_formats f ON f.id = j.format_id';
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const UNASSIGNED = 'unassigned:';
export const unassignedId = (platform: string): string => `${UNASSIGNED}${platform}`;
export const isUnassigned = (channelId: string): boolean => channelId.startsWith(UNASSIGNED);
/** Marker "đã giao bot đăng, chờ bot báo": lịch không giao lại. Bot báo posted/failed thì xoá. */
const HANDED = '9999-12-31T00:00:00.000Z';
const RETRY_MS = 30 * 60_000;

const toPlatform = (p: string | null | undefined): KanePlatform | null => ((KANE_PLATFORMS as readonly string[]).includes(p ?? '') ? (p as KanePlatform) : null);

/** Kênh trong mkt_channels (hoặc mã unassigned:<nền tảng>). platform null = nền tảng Kane chưa đăng được (zalo, other). */
export async function channelInfo(ctx: ServerContext, id: string): Promise<{ id: string; platform: KanePlatform | null; name: string | null } | null> {
  if (isUnassigned(id)) return { id, platform: toPlatform(id.slice(UNASSIGNED.length)), name: null };
  const r = (await ctx.db.prepare('SELECT platform, name FROM mkt_channels WHERE id = ?').get(id)) as { platform: string; name: string } | undefined;
  return r ? { id, platform: toPlatform(r.platform), name: r.name } : null;
}

export async function listPublications(ctx: ServerContext, jobId: string): Promise<KanePublication[]> {
  const rows = (await ctx.db.prepare(
      `SELECT p.channel_id, p.platform, p.status, p.hook, p.caption, p.slot_at, p.url, p.account, p.auto, p.posted_at, p.error, p.h24, p.h72, p.d7, p.tier, p.ratio, p.tries, c.name c_name
       FROM kane_publications p LEFT JOIN mkt_channels c ON c.id = p.channel_id WHERE p.job_id = ? ORDER BY p.rowid`,
    ).all(jobId)) as PubRow[];
  const order = (p: string) => KANE_PLATFORMS.indexOf(p as KanePlatform);
  return rows.sort((a, b) => order(a.platform) - order(b.platform)).map((r) => ({
    channelId: r.channel_id, channelName: isUnassigned(r.channel_id) ? null : r.c_name, platform: r.platform, hook: r.hook, caption: r.caption, slotAt: r.slot_at, tier: r.tier, ratio: r.ratio,
    status: r.status, url: r.url, account: r.account, auto: !!r.auto, postedAt: r.posted_at, error: r.error, metrics: { h24: r.h24, h72: r.h72, d7: r.d7 },
  }));
}

/** Link mở luồng chat GenBot của việc (giống Dream 100 › Clone video). */
async function chatUrl(ctx: ServerContext, taskId: string | null): Promise<string | null> {
  if (!taskId) return null;
  const t = (await ctx.db.prepare('SELECT genbot_bot_id, thread FROM agent_tasks WHERE id = ?').get(taskId)) as { genbot_bot_id: string; thread: string | null } | undefined;
  if (!t) return null;
  const q = new URLSearchParams({ bot: t.genbot_bot_id });
  if (t.thread) q.set('thread', t.thread);
  return `/genbot?${q.toString()}`;
}

async function toJob(ctx: ServerContext, r: JobRow): Promise<KaneJob> {
  const steps = { write: 'off', review: 'off', video: 'off', ...parseJson<Record<string, string>>(r.steps_json, {}) } as KaneJob['steps'];
  const intent = parseJson<Partial<KaneJob['intent']>>(r.intent_json, {});
  const channelIds = parseJson<string[]>(r.channel_ids_json, []);
  const publications = await listPublications(ctx, r.id);
  // Nền tảng suy từ kênh đích và các lần đăng; việc cũ chưa có kênh thì giữ danh sách cũ.
  const fromChannels = new Set<KanePlatform>([...(await seqMap(channelIds, async (id) => (await channelInfo(ctx, id))?.platform)).filter((p): p is KanePlatform => !!p), ...publications.map((p) => p.platform)]);
  const platforms = fromChannels.size ? KANE_PLATFORMS.filter((p) => fromChannels.has(p)) : parseJson<KanePlatform[]>(r.platforms_json, []);
  const ownerId = channelIds[0] && !isUnassigned(channelIds[0]) ? (await getProfile(ctx, channelIds[0])).profile.ownerId : null;
  return {
    id: r.id, title: r.title, ideaId: r.idea_id, formatId: r.f_name ? r.format_id : null, formatName: r.f_name ?? null, brandId: r.brand_id, media: r.media, skill: r.skill, stage: r.stage,
    steps, videoMode: r.video_mode, after: r.after, platforms, channelIds, score: parseJson<KaneScore | null>(r.score_json, null), script: r.script,
    assetUrl: r.asset_url, studioJobId: r.studio_job_id ?? null, contentId: r.content_id, agentTaskId: r.agent_task_id, botName: r.bot_name, chatUrl: await chatUrl(ctx, r.agent_task_id), waitingFor: r.waiting_for, scheduledAt: r.scheduled_at, publishedAt: r.published_at,
    tier: r.tier, ratio: r.ratio, publications, events: parseJson(r.events_json, []),
    intent: { eov: intent.eov ?? null, angle: intent.angle ?? null, lastDab: intent.lastDab ?? '', hypothesis: intent.hypothesis ?? '' },
    approval: r.approved_hash ? { hash: r.approved_hash, by: r.approved_by ?? 'owner', at: r.approved_at ?? r.updated_at, auto: !!r.approved_auto } : null,
    bundleAt: r.bundle_at, ownerId, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export async function getJob(ctx: ServerContext, id: string): Promise<KaneJob> {
  const r = (await ctx.db.prepare(`${SELECT} WHERE j.id = ?`).get(id)) as JobRow | undefined;
  if (!r) throw new KaneError('Không thấy việc sản xuất này.', 404);
  return await toJob(ctx, r);
}
export async function listJobs(ctx: ServerContext): Promise<KaneJob[]> {
  return await seqMap(((await ctx.db.prepare(`${SELECT} ORDER BY j.created_at DESC, j.rowid DESC`).all()) as JobRow[]), async (r) => await toJob(ctx, r));
}

const COLS: Record<string, string> = {
  title: 'title', stage: 'stage', steps: 'steps_json', platforms: 'platforms_json', channelIds: 'channel_ids_json', score: 'score_json', script: 'script', assetUrl: 'asset_url', studioJobId: 'studio_job_id', contentId: 'content_id',
  agentTaskId: 'agent_task_id', reviewTaskId: 'review_task_id', publishTaskId: 'publish_task_id', botName: 'bot_name', waitingFor: 'waiting_for', scheduledAt: 'scheduled_at',
  publishedAt: 'published_at', tier: 'tier', ratio: 'ratio', rewrites: 'rewrites', events: 'events_json',
  approvedHash: 'approved_hash', approvedBy: 'approved_by', approvedAt: 'approved_at', approvedAuto: 'approved_auto',
};
const JSON_COLS = new Set(['steps', 'platforms', 'channelIds', 'score', 'events']);

export async function save(ctx: ServerContext, id: string, patch: Record<string, unknown>): Promise<void> {
  const sets: string[] = [];
  const args: unknown[] = [];
  for (const [k, v] of Object.entries(patch)) {
    const col = COLS[k];
    if (!col || v === undefined) continue;
    sets.push(`${col} = ?`);
    args.push(JSON_COLS.has(k) && v !== null ? JSON.stringify(v) : v);
  }
  if (sets.length) await ctx.db.prepare(`UPDATE kane_jobs SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).run(...args, nowIso(), id);
}

export async function addEvents(ctx: ServerContext, id: string, ...texts: string[]): Promise<void> {
  const r = (await ctx.db.prepare('SELECT events_json FROM kane_jobs WHERE id = ?').get(id)) as { events_json: string } | undefined;
  if (!r || !texts.length) return;
  const at = nowIso();
  const events = [...parseJson<{ at: string; text: string }[]>(r.events_json, []), ...texts.map((text) => ({ at, text: text.slice(0, 500) }))].slice(-100);
  await save(ctx, id, { events });
}

// ── Duyệt gắn mã băm ───────────────────────────────────────────────────────
/** Mã băm của thứ chủ đã đọc khi duyệt: kịch bản, thành phẩm và bản riêng (hook/caption) của từng kênh. */
export function contentHash(j: KaneJob): string {
  const variants = j.publications.map((p) => `${p.channelId}|${p.hook}|${p.caption}`).sort().join('\n');
  return sha(`${j.script}\n${j.assetUrl ?? ''}\n${variants}`);
}

const EDITED_AFTER_APPROVAL = 'Đã sửa sau khi duyệt, cần duyệt lại';
const clearApproval = { approvedHash: null, approvedBy: null, approvedAt: null, approvedAuto: 0 };

/** Việc đã duyệt mà nội dung đổi so với lúc duyệt: bỏ duyệt, đang approved thì về review. Trả true nếu đã bỏ duyệt. */
async function recheckApproval(ctx: ServerContext, id: string): Promise<boolean> {
  const r = (await ctx.db.prepare('SELECT stage, approved_hash FROM kane_jobs WHERE id = ?').get(id)) as { stage: KaneStage; approved_hash: string | null } | undefined;
  if (!r?.approved_hash || (r.stage !== 'approved' && r.stage !== 'published')) return false;
  if (contentHash(await getJob(ctx, id)) === r.approved_hash) return false;
  await save(ctx, id, { ...clearApproval, ...(r.stage === 'approved' ? { stage: 'review' } : {}) });
  await addEvents(ctx, id, EDITED_AFTER_APPROVAL);
  return true;
}

// ── Kênh và bản riêng ──────────────────────────────────────────────────────
/** Tạo dòng pending cho từng kênh (nền tảng Kane chưa đăng được như zalo/other thì bỏ qua). */
async function ensurePending(ctx: ServerContext, id: string, channelIds: string[]): Promise<void> {
  const ins = ctx.db.prepare("INSERT OR IGNORE INTO kane_publications (job_id, channel_id, platform, status) VALUES (?,?,?,'pending')");
  for (const cid of channelIds) {
    const p = (await channelInfo(ctx, cid))?.platform;
    if (p) await ins.run(id, cid, p);
  }
}

/** Mã kênh hoặc tên nền tảng (đường cũ) → mã kênh của việc: một kênh duy nhất của nền tảng đó, không có thì dòng unassigned:<nền tảng>, nhiều kênh thì 409. */
export async function resolveChannel(ctx: ServerContext, j: KaneJob, target: string): Promise<string> {
  const platform = toPlatform(target);
  if (!platform) return target;
  const chans = await seqFilter(j.channelIds, async (cid) => (await channelInfo(ctx, cid))?.platform === platform);
  if (chans.length === 1) return chans[0]!;
  if (chans.length > 1) throw new KaneError(`Việc này đăng ${chans.length} kênh ${platform}: gửi channelId (${chans.join(', ')}).`, 409);
  return unassignedId(platform);
}

/** Bot viết bản riêng của một kênh: hook và caption. Đổi sau khi duyệt thì bỏ duyệt. */
export async function setVariant(ctx: ServerContext, id: string, target: string, v: { hook?: string; caption?: string }): Promise<KaneJob> {
  const j = await getJob(ctx, id);
  const channelId = await resolveChannel(ctx, j, target);
  if (!j.channelIds.includes(channelId) && !j.publications.some((p) => p.channelId === channelId)) throw new KaneError('Kênh này không thuộc việc sản xuất.', 409);
  await ensurePending(ctx, id, [channelId]);
  const cur = j.publications.find((p) => p.channelId === channelId);
  if (cur?.status === 'posted') throw new KaneError('Kênh này đã đăng, không sửa bản riêng được nữa.', 409);
  await ctx.db.prepare('UPDATE kane_publications SET hook = ?, caption = ? WHERE job_id = ? AND channel_id = ?').run(v.hook ?? cur?.hook ?? '', v.caption ?? cur?.caption ?? '', id, channelId);
  await recheckApproval(ctx, id);
  return await getJob(ctx, id);
}

// ── Ngày giờ đăng ──────────────────────────────────────────────────────────
/** Giờ publishTime hôm nay, hoặc ngày mai nếu đã qua. */
export function defaultSchedule(publishTime: string, now = new Date()): string {
  const [h, m] = publishTime.split(':').map(Number) as [number, number];
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

/** Xếp khung giờ cho mỗi publication pending chưa có giờ: khung kế tiếp của kênh chưa bị bài khác của kênh chiếm; kênh không có khung thì giờ đăng mặc định. */
async function assignSlots(ctx: ServerContext, id: string, now = new Date()): Promise<void> {
  const publishTime = getKaneSettings(ctx).publishTime;
  const set = ctx.db.prepare('UPDATE kane_publications SET slot_at = ? WHERE job_id = ? AND channel_id = ?');
  for (const p of await listPublications(ctx, id)) {
    if (p.status !== 'pending' || p.slotAt) continue;
    const slots = isUnassigned(p.channelId) ? [] : (await getProfile(ctx, p.channelId)).profile.slots;
    const used = new Set(((await ctx.db.prepare("SELECT slot_at FROM kane_publications WHERE channel_id = ? AND slot_at IS NOT NULL AND status IN ('pending','posted')").all(p.channelId)) as { slot_at: string }[]).map((r) => r.slot_at));
    const free = nextSlots(slots, now, used.size + 1).map((d) => d.toISOString()).find((iso) => !used.has(iso));
    await set.run(free ?? defaultSchedule(publishTime, now), id, p.channelId);
  }
}
const earliestSlot = (pubs: KanePublication[]): string | null => pubs.filter((p) => p.status === 'pending' && p.slotAt).map((p) => p.slotAt!).sort()[0] ?? null;

// ── Bối cảnh cho lời giao việc ─────────────────────────────────────────────
async function messageCtx(ctx: ServerContext, job: KaneJob): Promise<JobMessageCtx> {
  const idea = job.ideaId ? await (async (): Promise<Awaited<ReturnType<typeof getIdea>> | null> => { try { return await getIdea(ctx, job.ideaId!); } catch { return null; } })() : null;
  const f = job.formatId ? await findFormat(ctx, job.formatId) : null;
  return {
    job, idea, settings: getKaneSettings(ctx), folderId: learnFolder(ctx) || DEFAULT_FOLDER_ID,
    format: f ? { format: f, gsb: await listGsb(ctx, f.id), hypotheses: await listHypotheses(ctx, f.id) } : null,
    separateReviewer: !!separateReviewerId(ctx, await taskBotId(ctx, job.agentTaskId)),
  };
}
const taskBotId = async (ctx: ServerContext, taskId: string | null): Promise<string | null> =>
  taskId ? (((await ctx.db.prepare('SELECT bot_id FROM agent_tasks WHERE id = ?').get(taskId)) as { bot_id: string } | undefined)?.bot_id ?? null) : null;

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
/** Brand phải có trong hồ sơ Brain và mọi kênh đích phải thuộc brand đó. Ném KaneError 409 tiếng Việt nếu sai. */
export async function checkBrandChannels(ctx: ServerContext, brandId: string, channelIds: string[]) {
  const { catalog } = await safeCatalog(ctx);
  const brand = catalog.brands.find((b) => b.id === brandId);
  if (!brand) throw new KaneError(`Thương hiệu "${brandId}" không có trong hồ sơ Brain. Chọn lại thương hiệu ở Marketing › Thương hiệu & nhân vật.`, 409);
  const ids = [...new Set(channelIds)];
  const stray = ids.filter((id) => !brand.channelIds.includes(id));
  if (stray.length) throw new KaneError(`Kênh ${stray.join(', ')} không thuộc thương hiệu "${brand.name}". Gán kênh vào thương hiệu trước hoặc chọn kênh khác.`, 409);
  const missing = await seqFilter(ids, async (id) => !await channelInfo(ctx, id));
  if (missing.length) throw new KaneError(`Không thấy kênh ${missing.join(', ')} trong danh sách kênh.`, 409);
  return { brand, ids };
}

export async function dispatchJobs(ctx: ServerContext, input: KaneDispatch, deps: KaneDeps = {}): Promise<{ jobs: KaneJob[]; errors: string[] }> {
  const errors: string[] = [];
  const jobs: KaneJob[] = [];
  const { ids: channelIds } = await checkBrandChannels(ctx, input.brandId, input.channelIds);
  const writer = resolveBot(ctx, 'writer', input.botId);
  if ('error' in writer) return { jobs, errors: [writer.error] };
  const firstProfile = (await getProfile(ctx, channelIds[0]!)).profile;
  const videoMode = firstProfile.videoMode ?? input.videoMode;
  const platforms = [...new Set((await seqMap(channelIds, async (c) => (await channelInfo(ctx, c))?.platform)).filter((p): p is KanePlatform => !!p))];
  const insert = ctx.db.prepare(
    `INSERT INTO kane_jobs (id, title, idea_id, format_id, brand_id, media, skill, stage, steps_json, video_mode, after, platforms_json, channel_ids_json, events_json, intent_json, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,'working',?,?,?,?,?,?,?,?,?)`,
  );
  for (const ideaId of [...new Set(input.ideaIds)]) {
    let idea;
    try {
      idea = await getIdea(ctx, ideaId);
    } catch {
      errors.push(`Ý tưởng #${ideaId}: không còn trong kho.`);
      continue;
    }
    if (idea.status === 'discarded') { errors.push(`Ý tưởng "${idea.title}": đã bỏ, không giao được.`); continue; }
    const format = idea.formatId ? await findFormat(ctx, idea.formatId) : null;
    const media: KaneMedia = idea.media ?? format?.media ?? 'short';
    const skill = pickWritingSkill(format?.skill, media);
    const noVideo = media === 'post' || videoMode === 'none';
    const state = (on: boolean): KaneStepState => (on ? 'todo' : 'off');
    const steps = { write: state(input.steps.write), review: state(input.steps.review), video: state(input.steps.video && !noVideo) };
    const id = `kj_${hex(6)}`;
    const at = nowIso();
    const intent = { eov: idea.eov, angle: idea.angle, lastDab: idea.lastDab, hypothesis: idea.hypothesis };
    await insert.run(id, idea.title, idea.id, format?.id ?? null, input.brandId, media, skill, JSON.stringify(steps), noVideo ? 'none' : videoMode, input.after, JSON.stringify(platforms), JSON.stringify(channelIds),
            JSON.stringify([{ at, text: 'Giao cho GenBot' }]), JSON.stringify(intent), at, at);
    try {
      await ensurePending(ctx, id, channelIds);
      await freezeBundle(ctx, await getJob(ctx, id));
      const msgCtx = await messageCtx(ctx, await getJob(ctx, id));
      const task = await send(ctx, 'kane-produce', id, writer.id, produceMessage(msgCtx), idea.title, deps);
      await save(ctx, id, { agentTaskId: task.id, botName: task.botName });
      await patchIdea(ctx, idea.id, { status: 'assigned', brandId: input.brandId, channelIds });
      jobs.push(await getJob(ctx, id));
    } catch (e) {
      await ctx.db.prepare('DELETE FROM kane_jobs WHERE id = ?').run(id);
      errors.push(`Ý tưởng "${idea.title}": ${e instanceof KaneError ? e.message : 'không giao được cho bot.'}`);
    }
  }
  return { jobs, errors };
}

// ── Duyệt, sửa, đăng ───────────────────────────────────────────────────────
/**
 * Duyệt một việc ở Chờ duyệt (hoặc việc đã đăng một phần mà nội dung kênh chưa đăng được sửa và cần duyệt lại).
 * Cần kịch bản khác rỗng và video xong (hoặc không làm video). Ghi mã băm nội dung, người duyệt, rồi xếp khung giờ cho từng kênh.
 */
export async function approveJob(ctx: ServerContext, id: string, by = 'owner', auto = false): Promise<KaneJob> {
  const j = await getJob(ctx, id);
  const reapprove = j.stage === 'published' && !j.approval && j.publications.some((p) => p.status === 'pending');
  if (j.stage !== 'review' && !reapprove) throw new KaneError('Chỉ duyệt được việc đang ở cột Chờ duyệt.', 409);
  if (!j.script.trim()) throw new KaneError('Việc chưa có kịch bản nên chưa duyệt được.', 409);
  if (j.steps.video !== 'off' && j.steps.video !== 'done') throw new KaneError('Video chưa dựng xong nên chưa duyệt được.', 409);
  await ensurePending(ctx, id, j.channelIds);
  await assignSlots(ctx, id);
  const fresh = await getJob(ctx, id);
  await save(ctx, id, {
        ...(reapprove ? {} : { stage: 'approved' }), approvedHash: contentHash(fresh), approvedBy: by, approvedAt: nowIso(), approvedAuto: auto ? 1 : 0,
        scheduledAt: earliestSlot(fresh.publications) ?? j.scheduledAt ?? defaultSchedule(getKaneSettings(ctx).publishTime), waitingFor: null,
      });
  await addEvents(ctx, id, auto ? 'Tự duyệt' : `Chủ đã duyệt (${by})`);
  return await getJob(ctx, id);
}

/** Bỏ duyệt: về Chờ duyệt, xoá mã băm; khung giờ chưa đăng được xếp lại khi duyệt lần sau. */
async function unapproveJob(ctx: ServerContext, id: string): Promise<KaneJob> {
  await ctx.db.prepare("UPDATE kane_publications SET slot_at = NULL, next_try_at = NULL WHERE job_id = ? AND status = 'pending'").run(id);
  await save(ctx, id, { ...clearApproval, stage: 'review', scheduledAt: null });
  await addEvents(ctx, id, 'Chủ bỏ duyệt, việc về Chờ duyệt');
  return await getJob(ctx, id);
}

export async function redoJob(ctx: ServerContext, id: string, message: string, deps: KaneDeps = {}): Promise<KaneJob> {
  const j = await getJob(ctx, id);
  if (!j.agentTaskId) throw new KaneError('Việc này chưa giao cho bot nên chưa có luồng để nhắn tiếp.', 409);
  if (j.stage === 'ranked' || j.stage === 'discarded') throw new KaneError('Việc đã xếp hạng hoặc đã bỏ, không yêu cầu sửa được.', 409);
  await follow(ctx, j.agentTaskId, redoMessage(j, message), deps);
  const steps = { ...j.steps, write: 'doing' as KaneStepState, review: j.steps.review === 'off' ? 'off' as KaneStepState : 'todo' as KaneStepState };
  await save(ctx, id, { stage: 'working', steps, waitingFor: null, ...clearApproval });
  await addEvents(ctx, id, `Chủ yêu cầu sửa: ${message.slice(0, 200)}`);
  return await getJob(ctx, id);
}

/**
 * Giao kane-publish cho bot Đăng & Đo với các kênh chưa đăng xong (mặc định mọi kênh của việc, hoặc chỉ channelIds).
 * Dùng cho nút Đăng, chế độ tự đăng và lịch. Chỉ đăng khi mã băm nội dung còn khớp lần duyệt.
 */
export async function publishJob(ctx: ServerContext, id: string, deps: KaneDeps = {}, channelIds?: string[]): Promise<KaneJob> {
  const j = await getJob(ctx, id);
  if (j.stage !== 'approved' && j.stage !== 'published') throw new KaneError('Duyệt bài trước khi đăng.', 409);
  if (!j.approval) {
    if (j.stage === 'approved') { await save(ctx, id, { stage: 'review' }); await addEvents(ctx, id, 'Chưa có lần duyệt hợp lệ, việc về Chờ duyệt'); }
    throw new KaneError('Việc chưa có lần duyệt hợp lệ. Duyệt lại trước khi đăng.', 409);
  }
  if (contentHash(j) !== j.approval.hash) {
    await recheckApproval(ctx, id);
    throw new KaneError('Nội dung đã đổi sau khi duyệt. Duyệt lại trước khi đăng.', 409);
  }
  const bot = resolveBot(ctx, 'publisher');
  if ('error' in bot) throw new KaneError(bot.error, 409);
  await ensurePending(ctx, id, j.channelIds);
  const pubs = await listPublications(ctx, id);
  if (!pubs.length) throw new KaneError('Chưa chọn kênh nào để đăng.', 409);
  const todo = pubs.filter((p) => p.status !== 'posted' && p.status !== 'skipped' && (!channelIds || channelIds.includes(p.channelId)));
  if (!todo.length) throw new KaneError('Mọi kênh đã chọn đều đã đăng.', 409);
  const urls = Object.fromEntries((await seqMap(todo, async (p) => [p.channelId, isUnassigned(p.channelId) ? null : ((await ctx.db.prepare('SELECT url FROM mkt_channels WHERE id = ?').get(p.channelId)) as { url: string | null } | undefined)?.url ?? null])));
  const task = await send(ctx, 'kane-publish', id, bot.id, publishMessage(await messageCtx(ctx, j), todo, urls), j.title, deps);
  const mark = ctx.db.prepare('UPDATE kane_publications SET next_try_at = ? WHERE job_id = ? AND channel_id = ?');
  for (const p of todo) await mark.run(HANDED, id, p.channelId);
  await save(ctx, id, { publishTaskId: task.id });
  await addEvents(ctx, id, `Giao bot ${task.botName} đăng: ${todo.map((p) => p.channelName ?? p.channelId).join(', ')}`);
  return await getJob(ctx, id);
}

// ── Cập nhật của chủ (kéo thả, sửa chữ) ────────────────────────────────────
const STAGE_LABEL: Record<KaneStage, string> = { working: 'GenBot đang làm', review: 'Chờ duyệt', approved: 'Đã duyệt', published: 'Đã đăng', ranked: 'Đã xếp hạng', discarded: 'Đã bỏ' };

export interface JobPatch { stage?: KaneStage; title?: string; script?: string; platforms?: KanePlatform[]; channelIds?: string[]; scheduledAt?: string | null; tier?: KaneTier | null; ratio?: number | null }

/** Chỉ cho các bước chuyển hợp lệ: review→approved, approved→review, (không phải ranked)→discarded, published→ranked kèm hạng. */
function checkTransition(j: KaneJob, p: JobPatch): void {
  if (!p.stage || p.stage === j.stage) return;
  const ok = (p.stage === 'approved' && j.stage === 'review')
    || (p.stage === 'review' && j.stage === 'approved')
    || (p.stage === 'discarded' && j.stage !== 'ranked')
    || (p.stage === 'ranked' && j.stage === 'published' && !!(p.tier ?? j.tier));
  if (!ok) throw new KaneError(`Không chuyển được việc từ "${STAGE_LABEL[j.stage]}" sang "${STAGE_LABEL[p.stage]}".${p.stage === 'ranked' ? ' Xếp hạng cần chọn hạng.' : ''}`, 409);
}

export async function patchJob(ctx: ServerContext, id: string, p: JobPatch, by = 'owner'): Promise<KaneJob> {
  const j = await getJob(ctx, id);
  checkTransition(j, p);
  if (p.channelIds) {
    const brandId = j.brandId;
    if (brandId && (await safeCatalog(ctx)).catalog.brands.some((b) => b.id === brandId)) await checkBrandChannels(ctx, brandId, p.channelIds);
    else for (const cid of p.channelIds) if (!await channelInfo(ctx, cid)) throw new KaneError(`Không thấy kênh ${cid}.`, 409);
  }
  const channelIds = p.channelIds ? [...new Set(p.channelIds)] : null;
  await save(ctx, id, { title: p.title, script: p.script, tier: p.tier, ratio: p.ratio, ...(channelIds ? { channelIds } : {}) });
  if (channelIds) {
    await ensurePending(ctx, id, channelIds);
    // Kênh bị gỡ: bỏ dòng chưa đăng (dòng đã đăng giữ làm lịch sử); kênh mới đã duyệt thì xếp giờ.
    for (const pub of j.publications) {
      if (pub.status === 'pending' && !channelIds.includes(pub.channelId) && !isUnassigned(pub.channelId)) await ctx.db.prepare('DELETE FROM kane_publications WHERE job_id = ? AND channel_id = ?').run(id, pub.channelId);
    }
    if (j.stage === 'approved') await assignSlots(ctx, id);
  }
  if (p.platforms) {
    // Đường cũ: danh sách nền tảng. Nền tảng chưa có kênh nào của việc thì dùng dòng unassigned:<nền tảng>; nền tảng bỏ ra thì bỏ dòng chưa đăng.
    const cur = await getJob(ctx, id);
    for (const pub of cur.publications) if (pub.status === 'pending' && !p.platforms.includes(pub.platform)) await ctx.db.prepare('DELETE FROM kane_publications WHERE job_id = ? AND channel_id = ?').run(id, pub.channelId);
    const have = new Set((await listPublications(ctx, id)).map((x) => x.platform));
    await ensurePending(ctx, id, p.platforms.filter((x) => !have.has(x)).map(unassignedId));
    await save(ctx, id, { platforms: p.platforms });
  }
  if (p.scheduledAt !== undefined) {
    await save(ctx, id, { scheduledAt: p.scheduledAt });
    if (p.scheduledAt) await ctx.db.prepare("UPDATE kane_publications SET slot_at = ? WHERE job_id = ? AND status = 'pending'").run(p.scheduledAt, id);
  }
  await recheckApproval(ctx, id);
  const now = await getJob(ctx, id);
  if (p.stage && p.stage !== now.stage) {
    if (p.stage === 'approved') return await approveJob(ctx, id, by);
    if (p.stage === 'review' && now.stage === 'approved') return await unapproveJob(ctx, id);
    if (p.stage === 'discarded') {
      await save(ctx, id, { stage: 'discarded' });
      await addEvents(ctx, id, 'Chủ đã bỏ việc');
      return await getJob(ctx, id);
    }
  }
  // Chưa đủ 5 bài để tính mức nền: chủ tự chọn hạng, bài đã đăng thì sang Đã xếp hạng.
  if (p.tier && (p.stage === 'ranked' || (!p.stage && (now.stage === 'published' || now.stage === 'ranked')))) {
    await save(ctx, id, { stage: 'ranked', tier: p.tier });
    await feedGsb(ctx, id);
  }
  return await getJob(ctx, id);
}

/** Duyệt hàng loạt: từng việc riêng, việc nào không duyệt được ghi vào errors. */
export async function bulkApprove(ctx: ServerContext, ids: string[], by = 'owner'): Promise<{ jobs: KaneJob[]; errors: string[] }> {
  const out = { jobs: [] as KaneJob[], errors: [] as string[] };
  for (const id of [...new Set(ids)]) {
    try { out.jobs.push(await approveJob(ctx, id, by)); } catch (e) { out.errors.push(`${id}: ${e instanceof KaneError ? e.message : 'không duyệt được.'}`); }
  }
  return out;
}
export async function bulkDiscard(ctx: ServerContext, ids: string[], by = 'owner'): Promise<{ jobs: KaneJob[]; errors: string[] }> {
  const out = { jobs: [] as KaneJob[], errors: [] as string[] };
  for (const id of [...new Set(ids)]) {
    try { out.jobs.push(await patchJob(ctx, id, { stage: 'discarded' }, by)); } catch (e) { out.errors.push(`${id}: ${e instanceof KaneError ? e.message : 'không bỏ được.'}`); }
  }
  return out;
}

// ── Bot báo tiến độ ────────────────────────────────────────────────────────
const hasReviewTask = async (ctx: ServerContext, id: string): Promise<boolean> =>
  !!((await ctx.db.prepare('SELECT review_task_id FROM kane_jobs WHERE id = ?').get(id)) as { review_task_id: string | null } | undefined)?.review_task_id;
const allDone = (steps: KaneJob['steps']) => Object.values(steps).every((s) => s === 'off' || s === 'done');

/** Hoàn tất việc: chọn cột kế theo after/ngưỡng điểm/format. Chỉ gọi khi stage đang là working. */
async function finalize(ctx: ServerContext, job: KaneJob, steps: KaneJob['steps'], score: KaneScore | null, deps: KaneDeps, lowFlag: boolean): Promise<void> {
  const s = getKaneSettings(ctx);
  // Điểm thấp mà video chưa làm: giữ trạng thái video thật, không đánh dấu xong.
  const done = Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v === 'off' ? 'off' : k === 'video' && lowFlag && v !== 'done' ? v : 'done'])) as KaneJob['steps'];
  const format = job.formatId ? await findFormat(ctx, job.formatId) : null;
  const auto = job.after === 'auto' && s.autoPublish && !lowFlag && !!score && score.total >= s.autoMinScore && score.total >= s.reviewMinScore && format?.status === 'confirmed';
  if (!auto) {
    await save(ctx, job.id, { steps: done, stage: 'review', waitingFor: null });
    const why = job.after === 'auto'
      ? !s.autoPublish ? 'tự đăng đang tắt' : !score ? 'chưa có điểm' : lowFlag || score.total < s.autoMinScore ? 'điểm chưa đủ ngưỡng tự đăng' : 'format chưa xác nhận'
      : null;
    await addEvents(ctx, job.id, `Xong, chuyển Chờ duyệt${why ? ` (${why})` : ''}${lowFlag ? ' · CỜ ĐIỂM THẤP' : ''}`);
    return;
  }
  await save(ctx, job.id, { steps: done, stage: 'review', waitingFor: null });
  try {
    await approveJob(ctx, job.id, 'tự động', true);
  } catch (e) {
    await addEvents(ctx, job.id, `Chưa tự duyệt được: ${e instanceof KaneError ? e.message : 'lỗi không rõ'}. Chuyển Chờ duyệt.`);
    return;
  }
  await addEvents(ctx, job.id, `Tự duyệt: điểm ${score!.total} ≥ ${s.autoMinScore}, format đã xác nhận`);
  // Kênh có khung giờ riêng chờ lịch; kênh chưa đặt khung thì đăng ngay như trước.
  const now = (await seqFilter((await getJob(ctx, job.id)).channelIds, async (cid) => isUnassigned(cid) || !(await getProfile(ctx, cid)).profile.slots.length));
  try {
    if (now.length) await publishJob(ctx, job.id, deps, now);
  } catch (e) {
    await addEvents(ctx, job.id, `Chưa giao được cho bot Đăng & Đo: ${e instanceof KaneError ? e.message : 'lỗi không rõ'}. Bấm Đăng để thử lại.`);
  }
}

export async function applyBotUpdate(ctx: ServerContext, u: KaneJobBotUpdate, deps: KaneDeps = {}): Promise<KaneJob> {
  const job = await getJob(ctx, u.id);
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
  let rewrites = ((await ctx.db.prepare('SELECT rewrites FROM kane_jobs WHERE id = ?').get(job.id)) as { rewrites: number }).rewrites;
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
    reviewDispatch = separateReviewerId(ctx, await taskBotId(ctx, job.agentTaskId));
    steps.review = reviewDispatch ? 'doing' : 'todo';
  }
  patch.steps = steps;
  await save(ctx, job.id, patch);
  await recheckApproval(ctx, job.id);
  if (events.length) await addEvents(ctx, job.id, ...events);

  if (rewrite && job.agentTaskId) {
    try {
      await follow(ctx, job.agentTaskId, rewriteMessage(job, rewrite.score, s.reviewMinScore, rewrites, s.maxRewrites), deps);
      await addEvents(ctx, job.id, `Nhắn bot viết lại lần ${rewrites}/${s.maxRewrites}`);
    } catch (e) {
      await addEvents(ctx, job.id, `Không nhắn được bot viết lại: ${e instanceof KaneError ? e.message : 'lỗi không rõ'}`);
      await save(ctx, job.id, { waitingFor: 'Cần viết lại nhưng chưa nhắn được bot. Bấm Sửa lại để nhắn tay.' });
    }
    return await getJob(ctx, job.id);
  }
  if (reviewDispatch) {
    try {
      const fresh = await getJob(ctx, job.id);
      const task = await send(ctx, 'kane-review', job.id, reviewDispatch, reviewMessage(await messageCtx(ctx, fresh)), job.title, deps);
      await save(ctx, job.id, { reviewTaskId: task.id });
      await addEvents(ctx, job.id, `Giao bot ${task.botName} kiểm duyệt`);
    } catch (e) {
      // Không giao được bot Kiểm duyệt riêng: bot viết tự chấm.
      await save(ctx, job.id, { steps: { ...steps, review: 'todo' } });
      await addEvents(ctx, job.id, `Không giao được bot Kiểm duyệt (${e instanceof KaneError ? e.message : 'lỗi không rõ'}): bot viết tự chấm.`);
    }
    return await getJob(ctx, job.id);
  }
  // Bài đạt kiểm duyệt (bot Kiểm duyệt riêng chấm đạt, bot tự chấm đạt, hoặc tắt kiểm duyệt và viết xong): AIOS tự lo video.
  const scriptOk = !!u.score && !lowFlag && !rewrite;
  const writtenNoReview = writeDone && steps.review === 'off';
  if (working && steps.video === 'todo' && (scriptOk || writtenNoReview || (u.finished && !lowFlag))) {
    await beginKaneVideo(ctx, await getJob(ctx, job.id), deps);
    steps.video = (await getJob(ctx, job.id)).steps.video;
  }
  const latest = await getJob(ctx, job.id);
  // Còn video chưa xong thì chưa sang Chờ duyệt (trừ khi điểm thấp sau khi hết lượt viết lại: vẫn sang review kèm cờ, video để nguyên).
  const videoPending = steps.video === 'todo' || steps.video === 'doing';
  const low = lowFlag || (!!score && score.total < s.reviewMinScore);
  if (working && latest.stage === 'working' && (u.finished || allDone(steps)) && !(videoPending && !low)) await finalize(ctx, latest, steps, score, deps, low);
  return await getJob(ctx, job.id);
}

// ── URL đã đăng và xếp hạng ────────────────────────────────────────────────
/** Tổng d7 của các kênh đã đăng; null nếu chưa đăng nơi nào hoặc còn nơi đã đăng chưa có số d7. */
export function totalD7(pubs: KanePublication[]): number | null {
  const posted = pubs.filter((p) => p.status === 'posted');
  if (!posted.length || posted.some((p) => p.metrics.d7 === null)) return null;
  return posted.reduce((a, p) => a + (p.metrics.d7 ?? 0), 0);
}

const TIER_RANK: Record<KaneTier, number> = { gold: 3, silver: 2, bronze: 1 };

/** Gọi sau mỗi lần publication đổi: có bài posted thì published; mỗi bài có d7 được hạng theo mức nền của chính kênh; mọi bài đã đăng có hạng thì ranked. */
async function settleStage(ctx: ServerContext, id: string): Promise<void> {
  const j = await getJob(ctx, id);
  if (j.stage === 'discarded' || j.stage === 'ranked') return;
  const posted = j.publications.filter((p) => p.status === 'posted');
  if (!posted.length) return;
  if (j.stage !== 'published') {
    const first = posted.map((p) => p.postedAt).filter((x): x is string => !!x).sort()[0];
    await save(ctx, id, { stage: 'published', publishedAt: j.publishedAt ?? first ?? nowIso(), waitingFor: null });
    await addEvents(ctx, id, `Đã đăng: ${posted.map((p) => p.channelName ?? p.platform).join(', ')}`);
  }
  const setTier = ctx.db.prepare('UPDATE kane_publications SET tier = ?, ratio = ? WHERE job_id = ? AND channel_id = ?');
  for (const p of posted) {
    if (p.metrics.d7 === null) continue;
    const base = await channelBaseline(ctx, p.channelId, id);
    if (base === null || base <= 0) continue;
    const ratio = Math.round((p.metrics.d7 / base) * 100) / 100;
    await setTier.run(tierFromRatio(ratio), ratio, id, p.channelId);
  }
  const after = (await listPublications(ctx, id)).filter((p) => p.status === 'posted');
  const tiered = after.filter((p) => p.tier && p.ratio !== null);
  if (!tiered.length) return;
  const best = tiered.reduce((a, p) => (TIER_RANK[p.tier!] > TIER_RANK[a.tier!] ? p : a));
  const ratio = Math.max(...tiered.map((p) => p.ratio!));
  await save(ctx, id, { tier: best.tier, ratio });
  // Còn kênh chưa đăng (pending) thì chưa xếp hạng cả việc, để lịch vẫn đăng nốt các kênh đó.
  if (!(await listPublications(ctx, id)).some((p) => p.status === 'pending') && after.every((p) => p.metrics.d7 !== null && p.tier)) {
    await save(ctx, id, { stage: 'ranked' });
    await addEvents(ctx, id, `Xếp hạng ${best.tier}: ${tiered.map((p) => `${p.channelName ?? p.platform} ×${p.ratio}`).join(', ')} so với mức nền từng kênh`);
    await feedGsb(ctx, id);
  }
}

/** Bài của mình đã xếp hạng thì thêm (hoặc cập nhật) một dòng Gold/Silver/Bronze của format, đánh dấu video_id = "own:<jobId>" để không trùng, rồi tính lại ngưỡng. */
export async function feedGsb(ctx: ServerContext, id: string): Promise<void> {
  const j = await getJob(ctx, id);
  if (!j.formatId || !j.tier) return;
  const posted = j.publications.filter((p) => p.status === 'posted');
  const views = totalD7(j.publications) ?? (posted.some((p) => p.metrics.d7 !== null) ? posted.reduce((a, p) => a + (p.metrics.d7 ?? 0), 0) : null);
  const vid = `own:${id}`;
  const exist = (await ctx.db.prepare('SELECT id FROM kane_gsb WHERE format_id = ? AND video_id = ?').get(j.formatId, vid)) as { id: string } | undefined;
  const url = posted.find((p) => p.url)?.url ?? '';
  const tactics = j.intent.hypothesis ? `Bài của mình · giả thuyết: ${j.intent.hypothesis}` : 'Bài của mình';
  if (exist) {
    await ctx.db.prepare('UPDATE kane_gsb SET title = ?, url = ?, views = ?, tier = ?, eov = ?, tactics = ? WHERE id = ?').run(j.title, url, views, j.tier, j.intent.eov ?? '', tactics, exist.id);
  } else {
    await ctx.db.prepare('INSERT INTO kane_gsb (id, format_id, video_id, title, url, views, tier, eov, tactics, up_json, down_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(`kg_${hex(6)}`, j.formatId, vid, j.title, url, views, j.tier, j.intent.eov ?? '', tactics, '[0,0,0,0,0]', '[0,0,0,0]', nowIso());
  }
  try { await recomputeFormat(ctx, j.formatId); } catch { /* chưa có dòng nào có lượt xem */ }
  await addEvents(ctx, id, 'Đã ghi bài vào bảng Gold/Silver/Bronze của format');
}

/** Lưu URL/trạng thái một kênh. target: mã kênh (kênh của việc) hoặc tên nền tảng (đường cũ, khớp kênh duy nhất của nền tảng đó). auto: true khi do bot (MCP) ghi, false khi chủ dán tay. */
export async function setPublication(ctx: ServerContext, id: string, target: string, input: KanePublicationInput, auto: boolean): Promise<KaneJob> {
  const j = await getJob(ctx, id);
  const channelId = await resolveChannel(ctx, j, target);
  const info = await channelInfo(ctx, channelId);
  if (!info) throw new KaneError('Không thấy kênh này.', 404);
  if (!info.platform) throw new KaneError('Nền tảng của kênh này chưa hỗ trợ đăng qua Kane.', 409);
  const cur = j.publications.find((p) => p.channelId === channelId);
  const raw = (await ctx.db.prepare('SELECT tries, next_try_at FROM kane_publications WHERE job_id = ? AND channel_id = ?').get(id, channelId)) as { tries: number; next_try_at: string | null } | undefined;
  const tries = raw?.tries ?? 0;
  const url = input.url !== undefined ? (input.url || null) : cur?.url ?? null;
  const status = input.status ?? (url ? 'posted' : cur?.status ?? 'pending');
  if (status === 'posted' && !url) throw new KaneError('Đã đăng thì cần có link bài.');
  const postedAt = status === 'posted' ? (input.postedAt ?? cur?.postedAt ?? nowIso()) : input.postedAt ?? cur?.postedAt ?? null;
  const m = { h24: input.metrics?.h24 ?? cur?.metrics.h24 ?? null, h72: input.metrics?.h72 ?? cur?.metrics.h72 ?? null, d7: input.metrics?.d7 ?? cur?.metrics.d7 ?? null };
  const error = status === 'failed' ? (input.error ?? cur?.error ?? 'Đăng lỗi.') : (input.error ?? null);
  const failedNow = status === 'failed' && cur?.status !== 'failed';
  await ctx.db.prepare(
        `INSERT INTO kane_publications (job_id, channel_id, platform, status, hook, caption, slot_at, url, account, auto, posted_at, error, h24, h72, d7, tries, next_try_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(job_id, channel_id) DO UPDATE SET status=excluded.status, hook=excluded.hook, caption=excluded.caption, slot_at=excluded.slot_at, url=excluded.url, account=excluded.account, auto=excluded.auto,
       posted_at=excluded.posted_at, error=excluded.error, h24=excluded.h24, h72=excluded.h72, d7=excluded.d7, tries=excluded.tries, next_try_at=excluded.next_try_at`,
      ).run(id, channelId, info.platform, status, input.hook ?? cur?.hook ?? '', input.caption ?? cur?.caption ?? '', input.slotAt !== undefined ? input.slotAt : cur?.slotAt ?? null, url,
        input.account !== undefined ? input.account : cur?.account ?? null, (url && input.url !== undefined ? auto : cur ? cur.auto : auto) ? 1 : 0, postedAt, error, m.h24, m.h72, m.d7,
        failedNow ? tries + 1 : tries, status === 'failed' ? new Date(Date.now() + RETRY_MS).toISOString() : status === 'pending' ? raw?.next_try_at ?? null : null);
  if (status === 'failed') await addEvents(ctx, id, `Đăng ${info.name ?? info.platform} lỗi: ${error}`);
  if (!j.channelIds.includes(channelId) && !isUnassigned(channelId)) await save(ctx, id, { channelIds: [...j.channelIds, channelId] });
  await recheckApproval(ctx, id);
  await settleStage(ctx, id);
  return await getJob(ctx, id);
}

// ── Ý tưởng hằng ngày ──────────────────────────────────────────────────────
/** Giao kane-ideas cho bot Chiến lược: một format (formatId) hoặc mọi format đã xác nhận. */
export async function dispatchIdeas(ctx: ServerContext, formatId: string | null, deps: KaneDeps = {}): Promise<AgentTask> {
  let formats = formatId ? [await getFormat(ctx, formatId)] : await listFormats(ctx, 'confirmed');
  // Chưa có format nào xác nhận: dùng format đang theo dõi (tin nhắn nói rõ là chưa xác nhận).
  if (!formats.length && !formatId) formats = await listFormats(ctx, 'watching');
  if (!formats.length) throw new KaneError('Chưa có format nào để đề xuất ý tưởng. Bấm "Bot tìm format từ Dream 100" ở tab Format trước.', 409);
  const bot = resolveBot(ctx, 'strategist');
  if ('error' in bot) throw new KaneError(bot.error, 409);
  const s = getKaneSettings(ctx);
  const message = ideasMessage({
    formats: (await seqMap(formats, async (f) => ({ format: f, gsb: await listGsb(ctx, f.id), hypotheses: await listHypotheses(ctx, f.id) }))),
    perDay: s.ideasPerDay, folderId: learnFolder(ctx) || DEFAULT_FOLDER_ID, settings: s,
  });
  return send(ctx, 'kane-ideas', formatId ?? 'all', bot.id, message, formats.map((f) => f.name).join(', ').slice(0, 300), deps);
}


/** Giao kane-ideas theo công thức thắng của audit nội dung (subjectId 'recipe'). */
export async function dispatchRecipeIdeas(ctx: ServerContext, input: RecipeIdeasInput, deps: KaneDeps = {}): Promise<AgentTask> {
  const bot = resolveBot(ctx, 'strategist');
  if ('error' in bot) throw new KaneError(bot.error, 409);
  const message = recipeIdeasMessage({ input, formats: (await listFormats(ctx)).map((f) => ({ id: f.id, name: f.name })), folderId: learnFolder(ctx) || DEFAULT_FOLDER_ID });
  return send(ctx, 'kane-ideas', 'recipe', bot.id, message, `Công thức: ${input.topic.label} × ${input.storyFormat.label} × ${input.hook.label}`.slice(0, 300), deps);
}

/**
 * Giao kane-ideas cho bot Chiến lược cho các kênh của MỘT brand: mỗi kênh `count` ý tưởng, mỗi ý tưởng gắn brandId + channelIds.
 * 409 nếu kênh không có brand hoặc thuộc nhiều brand.
 */
export async function dispatchChannelIdeas(ctx: ServerContext, channelIds: string[], count: number, deps: KaneDeps = {}): Promise<AgentTask> {
  const ids = [...new Set(channelIds)];
  if (!ids.length) throw new KaneError('Chọn ít nhất một kênh.', 409);
  const { catalog } = await safeCatalog(ctx);
  const owners = await brandOfChannels(ctx, catalog);
  const noBrand = ids.filter((id) => !owners.has(id));
  if (noBrand.length) throw new KaneError(`Kênh ${noBrand.join(', ')} chưa thuộc thương hiệu nào. Gán kênh vào thương hiệu trước.`, 409);
  const brands = [...new Set(ids.map((id) => owners.get(id)!.id))];
  if (brands.length > 1) throw new KaneError('Các kênh đã chọn thuộc nhiều thương hiệu. Chọn kênh của một thương hiệu mỗi lần.', 409);
  const brand = owners.get(ids[0]!)!;
  const briefs = (await seqMap(ids, async (id) => await channelBrief(ctx, id, catalog, await channelBaseline(ctx, id)))).filter((b): b is NonNullable<typeof b> => !!b);
  if (!briefs.length) throw new KaneError('Không thấy kênh nào trong danh sách kênh.', 409);
  const bot = resolveBot(ctx, 'strategist');
  if ('error' in bot) throw new KaneError(bot.error, 409);
  const message = channelIdeasMessage({
    brandId: brand.id, brandName: brand.name, channels: briefs, count: Math.max(1, Math.min(30, Math.round(count))),
    formats: (await listFormats(ctx)).map((f) => ({ id: f.id, name: f.name, status: f.status })), folderId: learnFolder(ctx) || DEFAULT_FOLDER_ID,
  });
  return send(ctx, 'kane-ideas', `channels:${brand.id}`, bot.id, message, briefs.map((b) => b.name).join(', ').slice(0, 300), deps);
}
