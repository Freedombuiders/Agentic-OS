// Việc dựng video: tạo (mỗi mẫu một dòng), giao cho bot GenBot, nhận cập nhật từ bot, theo dõi bộ dựng.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { StudioJob, StudioJobCreate, StudioJobStatus, StudioJobUpdate, StudioKind, StudioLang, StudioPickIdea, StudioRatio, StudioAudio, StudioWriter, ViralIdeaPick } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { dispatchAgentTask, followUpAgentTask, AgentTaskError, type AgentTaskDeps } from '../agent-tasks/service.js';
import { getStudioBotId } from './bots.js';
import { engineJson } from './engine.js';
import { StudioError } from './errors.js';
import { buildReviseMessage, buildStudioMessage } from './message.js';
import { viralPickMessage, viralProjectDir } from './viral.js';
import { findTemplate } from './templates.js';
import { ghostNeedsClip, ghostProjectDir } from './ghost.js';
import { findFlowTemplate } from './flow-templates.js';
import { externalMcpProjectDir, isExternalMcpKind } from './external-mcp.js';
import { registerRender } from '../video-library/service.js';
import { seqEach } from '../lib/seq.js';

export type StudioDeps = AgentTaskDeps;

interface Row {
  id: string; batch_id: string; kind: string; template_ref: string; template_name: string; title: string; content: string; options_json: string;
  source_path: string | null; source_json: string | null; note: string; status: string; task_id: string | null; engine_job_id: string | null;
  engine_status: string | null; output_path: string | null; preview_path: string | null; bot_note: string; error: string | null; content_id: string | null;
  created_at: string; updated_at: string;
  t_bot_name?: string | null; t_genbot_bot_id?: string | null; t_thread?: string | null;
}

interface Options {
  durationS?: number; ratio?: StudioRatio; audio?: StudioAudio; writer?: StudioWriter; folderId?: string | null; brandId?: string | null; personaId?: string | null;
  lang?: StudioLang; projectDir?: string | null; inputs?: Record<string, string>;
  /** viral */
  ideaPick?: ViralIdeaPick; ideas?: string[]; pickedIdea?: number | null;
}

const SELECT = `SELECT j.*, t.bot_name AS t_bot_name, t.genbot_bot_id AS t_genbot_bot_id, t.thread AS t_thread
  FROM studio_jobs j LEFT JOIN agent_tasks t ON t.id = j.task_id`;
const hex = (n: number) => crypto.randomBytes(n).toString('hex');
const now = () => new Date().toISOString();
export const NO_BOT_MSG = 'Chưa chọn bot GenBot cho loại mẫu này (Video Studio › Cài đặt).';

const isFile = (p: string | null): p is string => {
  if (!p) return false;
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};
const json = <T>(s: string | null, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
};

export function toJob(r: Row): StudioJob {
  const o = json<Options>(r.options_json, {});
  return {
    id: r.id, batchId: r.batch_id, kind: r.kind as StudioKind, templateRef: r.template_ref, templateName: r.template_name, title: r.title, content: r.content,
    durationS: o.durationS ?? 30, ratio: o.ratio ?? '9:16', audio: o.audio ?? { music: 'auto', voice: 'auto', sfx: true }, writer: o.writer ?? 'agent',
    folderId: o.folderId ?? null, brandId: o.brandId ?? null, personaId: o.personaId ?? null, sourcePath: r.source_path,
    lang: o.lang ?? 'vi', projectDir: o.projectDir ?? null, inputs: o.inputs ?? {},
    ideaPick: o.ideaPick ?? 'ask', ideas: o.ideas ?? [], pickedIdea: o.pickedIdea ?? null,
    source: json<{ kind: string; ref?: string } | null>(r.source_json, null), note: r.note, status: r.status as StudioJobStatus,
    taskId: r.task_id, botName: r.t_bot_name ?? null, genbotBotId: r.t_genbot_bot_id ?? null, thread: r.t_thread ?? null,
    engineJobId: r.engine_job_id, engineStatus: r.engine_status,
    videoUrl: isFile(r.output_path) ? `/api/studio/jobs/${r.id}/video` : null,
    previewUrl: isFile(r.preview_path) ? `/api/studio/jobs/${r.id}/preview` : null,
    outputPath: r.output_path, botNote: r.bot_note, error: r.error, contentId: r.content_id, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

const getRow = async (ctx: ServerContext, id: string) => (await ctx.db.prepare(`${SELECT} WHERE j.id = ?`).get(id)) as Row | undefined;
export async function getJob(ctx: ServerContext, id: string): Promise<StudioJob> {
  const r = await getRow(ctx, id);
  if (!r) throw new StudioError('Không thấy video này.', 404);
  return toJob(r);
}
export async function findJob(ctx: ServerContext, id: string): Promise<StudioJob | null> {
  const r = await getRow(ctx, id);
  return r ? toJob(r) : null;
}
export async function listJobs(ctx: ServerContext, limit = 300): Promise<StudioJob[]> {
  return ((await ctx.db.prepare(`${SELECT} ORDER BY j.created_at DESC, j.rowid DESC LIMIT ?`).all(limit)) as Row[]).map(toJob);
}
const batchJobs = async (ctx: ServerContext, batchId: string) => ((await ctx.db.prepare(`${SELECT} WHERE j.batch_id = ? ORDER BY j.rowid`).all(batchId)) as Row[]).map(toJob);

async function setRows(ctx: ServerContext, ids: string[], patch: { status?: StudioJobStatus; task_id?: string | null; error?: string | null }): Promise<void> {
  const sets = Object.keys(patch).map((k) => `${k} = ?`);
  const st = ctx.db.prepare(`UPDATE studio_jobs SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`);
  for (const id of ids) await st.run(...Object.values(patch), now(), id);
}

/** Việc studio xong/lỗi/huỷ có nguồn kane-job: báo về Kho nội dung Kane. Nạp muộn để tránh vòng import studio ↔ kane. Không ném. */
async function onStudioFinished(ctx: ServerContext, id: string): Promise<void> {
  try {
    const j = await findJob(ctx, id);
    if (j?.status === 'done') await registerRender(ctx, 'studio', j);
    if (!j || j.source?.kind !== 'kane-job') return;
    if (j.status !== 'done' && j.status !== 'error' && j.status !== 'cancelled') return;
    const { onStudioJobDone } = await import('../kane/video.js');
    await onStudioJobDone(ctx, j);
  } catch (e) {
    ctx.log(`studio: báo về Kane lỗi: ${e instanceof Error ? e.message : e}`);
  }
}

/** Giao cả lô (cùng một luồng GenBot). Không ném: lỗi nằm ở cột error để màn hình hiển thị. */
export async function dispatchBatch(ctx: ServerContext, batchId: string, deps: StudioDeps = {}): Promise<StudioJob[]> {
  const jobs = (await batchJobs(ctx, batchId)).filter((j) => j.status === 'queued' || j.status === 'error');
  if (!jobs.length) return await batchJobs(ctx, batchId);
  const ids = jobs.map((j) => j.id);
  const kind = jobs[0]!.kind;
  const botId = getStudioBotId(ctx, kind);
  if (!botId) {
    await setRows(ctx, ids, { status: 'queued', error: NO_BOT_MSG });
    return await batchJobs(ctx, batchId);
  }
  await setRows(ctx, ids, { status: 'queued', error: null });
  const fresh = (await batchJobs(ctx, batchId)).filter((j) => ids.includes(j.id));
  try {
    const task = await dispatchAgentTask(ctx, { kind: 'studio-video', subjectId: batchId, botId, note: fresh[0]!.note, message: buildStudioMessage(kind, fresh, fresh[0]!.note) }, deps);
    if (task.status === 'error') await setRows(ctx, ids, { status: 'queued', task_id: task.id, error: task.error ?? 'Gửi cho bot không được.' });
    else await setRows(ctx, ids, { status: 'sent', task_id: task.id, error: null });
  } catch (e) {
    await setRows(ctx, ids, { status: 'queued', error: e instanceof AgentTaskError ? e.message : 'Không giao được cho bot.' });
  }
  return await batchJobs(ctx, batchId);
}

/** Mẫu Flow: đủ đầu vào bắt buộc, khoá đúng của mẫu, ảnh/clip là file có thật trên máy. */
function checkFlowInputs(ref: string, inputs: Record<string, string>): void {
  const t = findFlowTemplate(ref);
  if (!t) throw new StudioError(`Không thấy mẫu Flow "${ref}".`, 400);
  const known = new Map(t.inputs.map((i) => [i.key, i]));
  for (const k of Object.keys(inputs)) if (!known.has(k)) throw new StudioError(`Mẫu ${t.code} không có đầu vào "${k}".`, 400);
  for (const i of t.inputs) {
    const v = inputs[i.key]?.trim();
    if (!v) {
      if (i.required) throw new StudioError(`Thiếu "${i.label}" (${t.code}).`, 400);
      continue;
    }
    if ((i.kind === 'image' || i.kind === 'video') && !isFile(v)) throw new StudioError(`Không thấy file "${i.label}" trên máy. Tải lại.`, 400);
  }
}

export async function createJobs(ctx: ServerContext, input: StudioJobCreate, deps: StudioDeps = {}): Promise<StudioJob[]> {
  const refs = [...new Set(input.templateRefs)];
  const found: { ref: string; name: string }[] = [];
  for (const ref of refs) {
    const t = await findTemplate(input.kind, ref);
    if (!t) throw new StudioError(`Không thấy mẫu "${ref}" (${input.kind === 'motion' ? 'video chữ/đồ hoạ' : input.kind === 'ghost' ? 'Talking Head Editor' : input.kind === 'flow' ? 'Google Flow' : input.kind === 'viral' ? 'Viral Shorts' : input.kind === 'higgsfield' ? 'Higgsfield AI' : input.kind === 'topview' ? 'TopView AI' : 'edit video'}).`, 400);
    if (input.kind === 'ghost' && !input.sourcePath && ghostNeedsClip(ref)) throw new StudioError(`Kiểu "${t.name}" cần clip: tải clip lên trước.`, 400);
    if (input.kind === 'flow') checkFlowInputs(ref, input.inputs);
    found.push({ ref, name: t.name });
  }
  if (input.kind !== 'motion' && input.sourcePath && !isFile(input.sourcePath)) throw new StudioError('Không thấy clip đã tải lên. Tải lại clip.', 400);
  const batchId = `sb_${hex(6)}`;
  const at = now();
  const options: Options = {
    durationS: input.durationS, ratio: input.ratio, audio: input.audio, writer: input.writer,
    folderId: input.folderId ?? null, brandId: input.brandId ?? null, personaId: input.personaId ?? null,
    ...(input.kind === 'ghost' || input.kind === 'viral' || isExternalMcpKind(input.kind) ? { lang: input.lang } : {}),
    ...(input.kind === 'viral' ? { ideaPick: input.ideaPick } : {}),
    ...(input.kind === 'flow' ? { inputs: input.inputs } : {}),
  };
  const ins = ctx.db.prepare(
    `INSERT INTO studio_jobs (id, batch_id, kind, template_ref, template_name, title, content, options_json, source_path, source_json, note, status, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,'queued',?,?)`,
  );
  await ctx.db.transaction(async () => {
        (await seqEach(found, async (t, i) => {
          const title = found.length > 1 ? `${input.title} (${t.name})` : input.title;
          // created_at tăng dần theo thứ tự chọn để danh sách giữ đúng thứ tự
          const stamp = new Date(Date.parse(at) + i).toISOString();
          const id = `sj_${hex(6)}`;
          const opts: Options = input.kind === 'ghost' ? { ...options, projectDir: ghostProjectDir(ctx.dataDir, id) }
            : input.kind === 'viral' ? { ...options, projectDir: viralProjectDir(ctx.dataDir, id) }
            : isExternalMcpKind(input.kind) ? { ...options, projectDir: externalMcpProjectDir(ctx.dataDir, input.kind, id) }
            : options;
          await ins.run(id, batchId, input.kind, t.ref, t.name, title.slice(0, 200), input.content, JSON.stringify(opts), input.sourcePath ?? null,
                    input.source ? JSON.stringify(input.source) : null, input.note, stamp, stamp);
        }));
      })();
  return dispatchBatch(ctx, batchId, deps);
}

export async function redispatch(ctx: ServerContext, id: string, deps: StudioDeps = {}): Promise<StudioJob[]> {
  const j = await getJob(ctx, id);
  return dispatchBatch(ctx, j.batchId, deps);
}

/** Chủ nhắn thêm yêu cầu sửa: gửi tiếp vào luồng GenBot của việc này. */
export async function reviseJob(ctx: ServerContext, id: string, message: string, deps: StudioDeps = {}): Promise<StudioJob> {
  const j = await getJob(ctx, id);
  if (!j.taskId) throw new StudioError('Video này chưa giao cho bot. Giao cho bot trước khi nhờ sửa.', 409);
  try {
    await followUpAgentTask(ctx, j.taskId, buildReviseMessage(j, message), deps);
  } catch (e) {
    if (e instanceof AgentTaskError) throw new StudioError(e.message, e.status === 404 ? 404 : 409);
    throw e;
  }
  const note = `${j.note}${j.note ? '\n' : ''}[Sửa] ${message}`.slice(-4000);
  // engine_status 'revising': bộ theo dõi không coi bản dựng cũ (đã xong) là kết quả của lần sửa này
  await ctx.db.prepare("UPDATE studio_jobs SET status = 'working', note = ?, error = NULL, engine_status = CASE WHEN engine_job_id IS NULL THEN engine_status ELSE 'revising' END, updated_at = ? WHERE id = ?").run(note, now(), id);
  return await getJob(ctx, id);
}

/** Viral Shorts: chủ chọn một ý tưởng bot đề xuất → gửi vào luồng bot, việc quay lại "đang làm". */
export async function pickIdea(ctx: ServerContext, id: string, input: StudioPickIdea, deps: StudioDeps = {}): Promise<StudioJob> {
  const j = await getJob(ctx, id);
  if (j.kind !== 'viral') throw new StudioError('Chỉ việc Viral Shorts mới có bước chọn ý tưởng.', 400);
  if (!j.taskId) throw new StudioError('Video này chưa giao cho bot. Giao cho bot trước.', 409);
  if (!j.ideas.length) throw new StudioError('Bot chưa gửi ý tưởng nào.', 409);
  if (input.index > j.ideas.length) throw new StudioError(`Chỉ có ${j.ideas.length} ý tưởng.`, 400);
  try {
    await followUpAgentTask(ctx, j.taskId, viralPickMessage(j, input.index, input.note), deps);
  } catch (e) {
    if (e instanceof AgentTaskError) throw new StudioError(e.message, e.status === 404 ? 404 : 409);
    throw e;
  }
  const o = json<Options>((await getRow(ctx, id))?.options_json ?? null, {});
  const note = `${j.note}${j.note ? '\n' : ''}[Chọn ý tưởng ${input.index}]${input.note ? ` ${input.note}` : ''}`.slice(-4000);
  await ctx.db.prepare("UPDATE studio_jobs SET status = 'working', options_json = ?, note = ?, error = NULL, updated_at = ? WHERE id = ?")
        .run(JSON.stringify({ ...o, pickedIdea: input.index }), note, now(), id);
  return await getJob(ctx, id);
}

export async function cancelJob(ctx: ServerContext, id: string): Promise<StudioJob> {
  const j = await getJob(ctx, id);
  if (j.status === 'done' || j.status === 'cancelled') return j;
  await setRows(ctx, [id], { status: 'cancelled' });
  void onStudioFinished(ctx, id);
  return await getJob(ctx, id);
}

export async function deleteJob(ctx: ServerContext, id: string): Promise<void> {
  await getJob(ctx, id);
  await ctx.db.prepare('DELETE FROM studio_jobs WHERE id = ?').run(id);
}

/** Tìm file MP4 của job bên bộ dựng (motion: out.mp4 trong thư mục job; edit: files.out). */
async function engineView(kind: StudioKind, engineJobId: string) {
  if (kind === 'ghost' || kind === 'flow' || kind === 'viral' || isExternalMcpKind(kind)) return null; // không có bộ dựng chạy nền: bot tự báo outputPath
  const v = await engineJson<Record<string, unknown>>(`/api/${kind === 'motion' ? 'jobs' : 'edits'}/${encodeURIComponent(engineJobId)}`, 6000);
  if (!v) return null;
  const status = String(v.status ?? '');
  const dir = kind === 'motion' ? (v.paths as { dir?: string } | undefined)?.dir : (v.files as { dir?: string } | undefined)?.dir;
  const out = kind === 'motion' ? (dir ? path.join(dir, 'out.mp4') : null) : ((v.files as { out?: string | null } | undefined)?.out ?? null);
  const prev = kind === 'motion' ? (dir ? path.join(dir, 'preview.jpg') : null) : (dir ? path.join(dir, 'preview.jpg') : null);
  const error = typeof v.error === 'string' && v.error ? v.error : null;
  return { status, out: isFile(out) ? out : null, preview: isFile(prev) ? prev : null, error, updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : null };
}

/** Bot báo tiến độ (MCP studio_job_update). */
export async function applyBotUpdate(ctx: ServerContext, id: string, u: StudioJobUpdate): Promise<StudioJob> {
  const j = await getJob(ctx, id);
  if (u.outputPath !== undefined && !isFile(u.outputPath)) throw new StudioError(`Không thấy file "${u.outputPath}" trên máy. Truyền đường dẫn MP4 đã dựng xong.`);
  const engineJobId = u.engineJobId ?? j.engineJobId;
  let output = u.outputPath ?? j.outputPath;
  let preview: string | null = null;
  if (u.status === 'done' && !isFile(output)) {
    const v = engineJobId ? await engineView(j.kind, engineJobId) : null;
    output = v?.out ?? null;
    preview = v?.preview ?? null;
    if (!output) throw new StudioError('Chưa có file MP4: dựng xong rồi truyền outputPath (đường dẫn MP4 trên máy).');
  }
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (c: string, v: unknown) => { sets.push(`${c} = ?`); vals.push(v); };
  if (u.status) {
    set('status', u.status);
    if (u.status === 'done') set('error', null);
  }
  if (u.engineJobId) set('engine_job_id', u.engineJobId);
  if (output && output !== j.outputPath) set('output_path', output);
  if (preview) set('preview_path', preview);
  if (u.note !== undefined) set('bot_note', u.note);
  if (u.error !== undefined) set('error', u.error || null);
  if (u.contentId) set('content_id', u.contentId);
  if (u.status === 'error' && u.error === undefined) set('error', u.note || 'Bot báo lỗi.');
  if (u.ideas) {
    // danh sách ý tưởng mới: chủ chọn lại từ đầu
    const o = json<Options>((await getRow(ctx, id))?.options_json ?? null, {});
    set('options_json', JSON.stringify({ ...o, ideas: u.ideas, pickedIdea: null }));
  }
  if (sets.length) await ctx.db.prepare(`UPDATE studio_jobs SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).run(...vals, now(), id);
  if (u.status === 'done' || u.status === 'error') await onStudioFinished(ctx, id);
  return await getJob(ctx, id);
}

/** Theo dõi bộ dựng cho các việc có engine_job_id + ghép với nội dung trong Kho nội dung. Không ném. */
export async function pollStudioJobs(ctx: ServerContext): Promise<void> {
  try {
    const open = (await ctx.db.prepare("SELECT id, kind, engine_job_id, engine_status, status, updated_at FROM studio_jobs WHERE status IN ('sent','working','review') AND engine_job_id IS NOT NULL AND kind NOT IN ('ghost','flow','viral','higgsfield','topview')").all()) as
      Array<{ id: string; kind: StudioKind; engine_job_id: string; engine_status: string | null; status: string; updated_at: string }>;
    const finished: string[] = [];
    for (const r of open) {
      try {
        const v = await engineView(r.kind, r.engine_job_id);
        if (!v) continue;
        if (r.engine_status === 'revising' && (!v.updatedAt || v.updatedAt <= r.updated_at)) continue; // đang chờ bot chạy lại
        if (v.status === 'done' && v.out) {
          await ctx.db.prepare("UPDATE studio_jobs SET status = 'done', engine_status = 'done', output_path = ?, preview_path = COALESCE(?, preview_path), error = NULL, updated_at = ? WHERE id = ?").run(v.out, v.preview, now(), r.id);
          finished.push(r.id);
        } else if (v.status === 'error') {
          await ctx.db.prepare("UPDATE studio_jobs SET status = 'error', engine_status = 'error', error = ?, updated_at = ? WHERE id = ?").run(v.error ?? 'Bộ dựng báo lỗi.', now(), r.id);
          finished.push(r.id);
        } else if (v.status && (v.status !== r.engine_status || r.status === 'sent')) {
          await ctx.db.prepare("UPDATE studio_jobs SET engine_status = ?, status = CASE WHEN status = 'sent' THEN 'working' ELSE status END, preview_path = COALESCE(?, preview_path), updated_at = ? WHERE id = ?").run(v.status, v.preview, now(), r.id);
        }
      } catch {
        /* việc này lỗi thì bỏ qua, các việc khác vẫn chạy */
      }
    }
    for (const id of finished) await onStudioFinished(ctx, id);
    const pending = (await ctx.db.prepare("SELECT id FROM studio_jobs WHERE content_id IS NULL AND status != 'cancelled'").all()) as { id: string }[];
    const find = ctx.db.prepare("SELECT id FROM mkt_content WHERE json_extract(source_json,'$.kind') = 'studio-job' AND json_extract(source_json,'$.ref') = ? ORDER BY created_at DESC LIMIT 1");
    for (const p of pending) {
      const c = (await find.get(p.id)) as { id: string } | undefined;
      if (c) await ctx.db.prepare('UPDATE studio_jobs SET content_id = ?, updated_at = ? WHERE id = ?').run(c.id, now(), p.id);
    }
  } catch (e) {
    ctx.log(`studio: theo dõi lỗi: ${e instanceof Error ? e.message : e}`);
  }
}
