// Việc dựng video: tạo (mỗi mẫu một dòng), giao cho bot GenBot, nhận cập nhật từ bot, theo dõi bộ dựng.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { StudioJob, StudioJobCreate, StudioJobStatus, StudioJobUpdate, StudioKind, StudioLang, StudioRatio, StudioAudio, StudioWriter } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { dispatchAgentTask, followUpAgentTask, AgentTaskError, type AgentTaskDeps } from '../agent-tasks/service.js';
import { getStudioBotId } from './bots.js';
import { engineJson } from './engine.js';
import { StudioError } from './errors.js';
import { buildReviseMessage, buildStudioMessage } from './message.js';
import { findTemplate } from './templates.js';
import { ghostNeedsClip, ghostProjectDir } from './ghost.js';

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
  lang?: StudioLang; projectDir?: string | null;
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
    lang: o.lang ?? 'vi', projectDir: o.projectDir ?? null,
    source: json<{ kind: string; ref?: string } | null>(r.source_json, null), note: r.note, status: r.status as StudioJobStatus,
    taskId: r.task_id, botName: r.t_bot_name ?? null, genbotBotId: r.t_genbot_bot_id ?? null, thread: r.t_thread ?? null,
    engineJobId: r.engine_job_id, engineStatus: r.engine_status,
    videoUrl: isFile(r.output_path) ? `/api/studio/jobs/${r.id}/video` : null,
    previewUrl: isFile(r.preview_path) ? `/api/studio/jobs/${r.id}/preview` : null,
    outputPath: r.output_path, botNote: r.bot_note, error: r.error, contentId: r.content_id, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

const getRow = (ctx: ServerContext, id: string) => ctx.db.prepare(`${SELECT} WHERE j.id = ?`).get(id) as Row | undefined;
export function getJob(ctx: ServerContext, id: string): StudioJob {
  const r = getRow(ctx, id);
  if (!r) throw new StudioError('Không thấy video này.', 404);
  return toJob(r);
}
export function findJob(ctx: ServerContext, id: string): StudioJob | null {
  const r = getRow(ctx, id);
  return r ? toJob(r) : null;
}
export function listJobs(ctx: ServerContext, limit = 300): StudioJob[] {
  return (ctx.db.prepare(`${SELECT} ORDER BY j.created_at DESC, j.rowid DESC LIMIT ?`).all(limit) as Row[]).map(toJob);
}
const batchJobs = (ctx: ServerContext, batchId: string) => (ctx.db.prepare(`${SELECT} WHERE j.batch_id = ? ORDER BY j.rowid`).all(batchId) as Row[]).map(toJob);

function setRows(ctx: ServerContext, ids: string[], patch: { status?: StudioJobStatus; task_id?: string | null; error?: string | null }): void {
  const sets = Object.keys(patch).map((k) => `${k} = ?`);
  const st = ctx.db.prepare(`UPDATE studio_jobs SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`);
  for (const id of ids) st.run(...Object.values(patch), now(), id);
}

/** Giao cả lô (cùng một luồng GenBot). Không ném: lỗi nằm ở cột error để màn hình hiển thị. */
export async function dispatchBatch(ctx: ServerContext, batchId: string, deps: StudioDeps = {}): Promise<StudioJob[]> {
  const jobs = batchJobs(ctx, batchId).filter((j) => j.status === 'queued' || j.status === 'error');
  if (!jobs.length) return batchJobs(ctx, batchId);
  const ids = jobs.map((j) => j.id);
  const kind = jobs[0]!.kind;
  const botId = getStudioBotId(ctx, kind);
  if (!botId) {
    setRows(ctx, ids, { status: 'queued', error: NO_BOT_MSG });
    return batchJobs(ctx, batchId);
  }
  setRows(ctx, ids, { status: 'queued', error: null });
  const fresh = batchJobs(ctx, batchId).filter((j) => ids.includes(j.id));
  try {
    const task = await dispatchAgentTask(ctx, { kind: 'studio-video', subjectId: batchId, botId, note: fresh[0]!.note, message: buildStudioMessage(kind, fresh, fresh[0]!.note) }, deps);
    if (task.status === 'error') setRows(ctx, ids, { status: 'queued', task_id: task.id, error: task.error ?? 'Gửi cho bot không được.' });
    else setRows(ctx, ids, { status: 'sent', task_id: task.id, error: null });
  } catch (e) {
    setRows(ctx, ids, { status: 'queued', error: e instanceof AgentTaskError ? e.message : 'Không giao được cho bot.' });
  }
  return batchJobs(ctx, batchId);
}

export async function createJobs(ctx: ServerContext, input: StudioJobCreate, deps: StudioDeps = {}): Promise<StudioJob[]> {
  const refs = [...new Set(input.templateRefs)];
  const found: { ref: string; name: string }[] = [];
  for (const ref of refs) {
    const t = await findTemplate(input.kind, ref);
    if (!t) throw new StudioError(`Không thấy mẫu "${ref}" (${input.kind === 'motion' ? 'video chữ/đồ hoạ' : input.kind === 'ghost' ? 'Talking Head Editor' : 'edit video'}).`, 400);
    if (input.kind === 'ghost' && !input.sourcePath && ghostNeedsClip(ref)) throw new StudioError(`Kiểu "${t.name}" cần clip: tải clip lên trước.`, 400);
    found.push({ ref, name: t.name });
  }
  if (input.kind !== 'motion' && input.sourcePath && !isFile(input.sourcePath)) throw new StudioError('Không thấy clip đã tải lên. Tải lại clip.', 400);
  const batchId = `sb_${hex(6)}`;
  const at = now();
  const options: Options = {
    durationS: input.durationS, ratio: input.ratio, audio: input.audio, writer: input.writer,
    folderId: input.folderId ?? null, brandId: input.brandId ?? null, personaId: input.personaId ?? null,
    ...(input.kind === 'ghost' ? { lang: input.lang } : {}),
  };
  const ins = ctx.db.prepare(
    `INSERT INTO studio_jobs (id, batch_id, kind, template_ref, template_name, title, content, options_json, source_path, source_json, note, status, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,'queued',?,?)`,
  );
  ctx.db.transaction(() => {
    found.forEach((t, i) => {
      const title = found.length > 1 ? `${input.title} (${t.name})` : input.title;
      // created_at tăng dần theo thứ tự chọn để danh sách giữ đúng thứ tự
      const stamp = new Date(Date.parse(at) + i).toISOString();
      const id = `sj_${hex(6)}`;
      const opts: Options = input.kind === 'ghost' ? { ...options, projectDir: ghostProjectDir(ctx.dataDir, id) } : options;
      ins.run(id, batchId, input.kind, t.ref, t.name, title.slice(0, 200), input.content, JSON.stringify(opts), input.sourcePath ?? null,
        input.source ? JSON.stringify(input.source) : null, input.note, stamp, stamp);
    });
  })();
  return dispatchBatch(ctx, batchId, deps);
}

export async function redispatch(ctx: ServerContext, id: string, deps: StudioDeps = {}): Promise<StudioJob[]> {
  const j = getJob(ctx, id);
  return dispatchBatch(ctx, j.batchId, deps);
}

/** Chủ nhắn thêm yêu cầu sửa: gửi tiếp vào luồng GenBot của việc này. */
export async function reviseJob(ctx: ServerContext, id: string, message: string, deps: StudioDeps = {}): Promise<StudioJob> {
  const j = getJob(ctx, id);
  if (!j.taskId) throw new StudioError('Video này chưa giao cho bot. Giao cho bot trước khi nhờ sửa.', 409);
  try {
    await followUpAgentTask(ctx, j.taskId, buildReviseMessage(j, message), deps);
  } catch (e) {
    if (e instanceof AgentTaskError) throw new StudioError(e.message, e.status === 404 ? 404 : 409);
    throw e;
  }
  const note = `${j.note}${j.note ? '\n' : ''}[Sửa] ${message}`.slice(-4000);
  // engine_status 'revising': bộ theo dõi không coi bản dựng cũ (đã xong) là kết quả của lần sửa này
  ctx.db.prepare("UPDATE studio_jobs SET status = 'working', note = ?, error = NULL, engine_status = CASE WHEN engine_job_id IS NULL THEN engine_status ELSE 'revising' END, updated_at = ? WHERE id = ?").run(note, now(), id);
  return getJob(ctx, id);
}

export function cancelJob(ctx: ServerContext, id: string): StudioJob {
  const j = getJob(ctx, id);
  if (j.status === 'done' || j.status === 'cancelled') return j;
  setRows(ctx, [id], { status: 'cancelled' });
  return getJob(ctx, id);
}

export function deleteJob(ctx: ServerContext, id: string): void {
  getJob(ctx, id);
  ctx.db.prepare('DELETE FROM studio_jobs WHERE id = ?').run(id);
}

/** Tìm file MP4 của job bên bộ dựng (motion: out.mp4 trong thư mục job; edit: files.out). */
async function engineView(kind: StudioKind, engineJobId: string) {
  if (kind === 'ghost') return null; // Talking Head Editor không có bộ dựng chạy nền: bot tự báo outputPath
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
  const j = getJob(ctx, id);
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
  if (sets.length) ctx.db.prepare(`UPDATE studio_jobs SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).run(...vals, now(), id);
  return getJob(ctx, id);
}

/** Theo dõi bộ dựng cho các việc có engine_job_id + ghép với nội dung trong Kho nội dung. Không ném. */
export async function pollStudioJobs(ctx: ServerContext): Promise<void> {
  try {
    const open = ctx.db.prepare("SELECT id, kind, engine_job_id, engine_status, status, updated_at FROM studio_jobs WHERE status IN ('sent','working','review') AND engine_job_id IS NOT NULL AND kind != 'ghost'").all() as
      Array<{ id: string; kind: StudioKind; engine_job_id: string; engine_status: string | null; status: string; updated_at: string }>;
    for (const r of open) {
      try {
        const v = await engineView(r.kind, r.engine_job_id);
        if (!v) continue;
        if (r.engine_status === 'revising' && (!v.updatedAt || v.updatedAt <= r.updated_at)) continue; // đang chờ bot chạy lại
        if (v.status === 'done' && v.out) {
          ctx.db.prepare("UPDATE studio_jobs SET status = 'done', engine_status = 'done', output_path = ?, preview_path = COALESCE(?, preview_path), error = NULL, updated_at = ? WHERE id = ?").run(v.out, v.preview, now(), r.id);
        } else if (v.status === 'error') {
          ctx.db.prepare("UPDATE studio_jobs SET status = 'error', engine_status = 'error', error = ?, updated_at = ? WHERE id = ?").run(v.error ?? 'Bộ dựng báo lỗi.', now(), r.id);
        } else if (v.status && (v.status !== r.engine_status || r.status === 'sent')) {
          ctx.db.prepare("UPDATE studio_jobs SET engine_status = ?, status = CASE WHEN status = 'sent' THEN 'working' ELSE status END, preview_path = COALESCE(?, preview_path), updated_at = ? WHERE id = ?").run(v.status, v.preview, now(), r.id);
        }
      } catch {
        /* việc này lỗi thì bỏ qua, các việc khác vẫn chạy */
      }
    }
    const pending = ctx.db.prepare("SELECT id FROM studio_jobs WHERE content_id IS NULL AND status != 'cancelled'").all() as { id: string }[];
    const find = ctx.db.prepare("SELECT id FROM mkt_content WHERE json_extract(source_json,'$.kind') = 'studio-job' AND json_extract(source_json,'$.ref') = ? ORDER BY created_at DESC LIMIT 1");
    for (const p of pending) {
      const c = find.get(p.id) as { id: string } | undefined;
      if (c) ctx.db.prepare('UPDATE studio_jobs SET content_id = ?, updated_at = ? WHERE id = ?').run(c.id, now(), p.id);
    }
  } catch (e) {
    ctx.log(`studio: theo dõi lỗi: ${e instanceof Error ? e.message : e}`);
  }
}
