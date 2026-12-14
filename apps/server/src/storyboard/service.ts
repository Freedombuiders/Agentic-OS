// Storyboard Video (/storyboard-video): việc video nhiều cảnh bằng Google Flow, mỗi cảnh minh hoạ đúng cụm từ đang nói.
// Luồng: Brief → bot viết kịch bản (storyboard_save) → chủ duyệt → AIOS vẽ tờ storyboard bằng Codex → chủ duyệt từng tờ
// → tạo clip Flow Omni 1.2 Flash (tờ là ảnh tham chiếu 3) → tự kiểm → dựng → phụ đề. Chi tiết: docs/STORYBOARD-VIDEO.md.
// CỔNG CREDIT: generateClip chỉ chạy khi storyboard đã duyệt + tờ của clip đã duyệt. Clip lỗi không bao giờ tự tạo lại.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  omniCredits, storyboardBriefSchema, storyboardDocSchema, storyboardFixesSchema, timeClip,
  type StoryboardBrief, type StoryboardCheck, type StoryboardClipState, type StoryboardClipTiming, type StoryboardDoc, type StoryboardFixes,
  type StoryboardGenStatus, type StoryboardIssue, type StoryboardJob, type StoryboardJobSummary, type StoryboardSheetStatus, type StoryboardStatus, type StoryboardStep,
} from '@aios/shared';
import { dispatchAgentTask, followUpAgentTask, getAgentTask, type AgentTaskDeps } from '../agent-tasks/service.js';
import { classifyCodexError, codexReady, runCodexImage } from '../codex/image.js';
import type { ServerContext } from '../context.js';
import { ROOT } from '../env.js';
import { flowCall, flowOutputDir } from '../flow/engine.js';
import { GHOST_VENV, ghostPathEnv } from '../studio/ghost.js';
import { getStoryboardBot, getStoryboardBotId, type BotDeps } from './bot.js';
import { buildStoryboardMessage, storyboardFollowUpText } from './message.js';
import { buildClipPrompt, buildSheetPrompt, castInClip, clipOutfit, clipReferences, sheetAngleNote, sheetReferenceImages } from './prompt.js';
import { findCast } from '../cast/service.js';
import { seqMap } from "../lib/seq.js";

export class StoryboardError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 | 502 = 400) {
    super(message);
  }
}

export const MAX_SHEETS_AT_ONCE = 2;
const POLL_MS = 20_000;
const CHECK_TIMEOUT_MS = 5 * 60_000;
const RENDER_TIMEOUT_MS = 10 * 60_000;

/* ---------- Phụ thuộc ngoài (thay được trong test) ---------- */

export interface PyResult { code: number | null; stdout: string; stderr: string }
export interface SbDeps {
  flow: <T = unknown>(method: string, args?: unknown, timeoutMs?: number) => Promise<T>;
  image: (ctx: ServerContext, prompt: string, images: string[]) => Promise<{ file: string; cleanup: () => void }>;
  /** Chạy python của venv media với tham số cho sẵn. */
  py: (args: string[], timeoutMs: number) => Promise<PyResult>;
  pythonExists: () => boolean;
  /** Thư mục Flow tải video về (gốc). */
  flowOut: () => string;
}

const pyBin = () => path.join(GHOST_VENV, 'bin', 'python');
const defaultPy: SbDeps['py'] = (args, timeoutMs) =>
  new Promise((resolve) => {
    let out = '';
    let err = '';
    const c = spawn(pyBin(), args, { cwd: ROOT, env: { ...process.env, PATH: ghostPathEnv() }, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => c.kill('SIGKILL'), timeoutMs);
    c.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    c.stderr.on('data', (d: Buffer) => { err = (err + d.toString()).slice(-4000); });
    c.on('error', (e) => { clearTimeout(timer); resolve({ code: null, stdout: out, stderr: e.message }); });
    c.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout: out, stderr: err }); });
  });

const realDeps = (): SbDeps => ({
  flow: flowCall,
  image: (ctx, prompt, images) => runCodexImage(ctx, prompt, { images }),
  py: defaultPy,
  pythonExists: () => fs.existsSync(pyBin()),
  flowOut: flowOutputDir,
});
let deps: SbDeps = realDeps();
/** Dùng cho test: ghi đè từng phần; null = trả về thật. */
export function setStoryboardDeps(p: Partial<SbDeps> | null): void {
  deps = p ? { ...realDeps(), ...p } : realDeps();
}

/* ---------- Đường dẫn ---------- */

export const sbRoot = (ctx: ServerContext): string => path.join(ctx.dataDir, 'storyboard');
export const sbDir = (ctx: ServerContext, id: string): string => path.join(sbRoot(ctx), id);
export const sbPyScript = (name: string): string => path.join(ROOT, 'apps', 'server', 'src', 'storyboard', 'py', name);
const newId = () => `sb_${crypto.randomBytes(6).toString('hex')}`;
const nowIso = () => new Date().toISOString();

/* ---------- Hàng DB ---------- */

interface JobRow {
  id: string; title: string; brief_json: string; step: string; doc_json: string | null; is_template: number;
  script_approved_at: string | null; storyboard_approved_at: string | null; final_file: string | null; captioned_file: string | null;
  captions_text: string; task_id: string | null; error: string | null; created_at: string; updated_at: string;
}
interface ClipRow {
  job_id: string; clip_id: string; sheet_status: string; sheet_file: string | null; sheet_error: string | null; approved_at: string | null;
  gen_status: string; flow_job_id: string | null; video_file: string | null; credits: number | null; gen_error: string | null;
  check_json: string | null; verdict: string | null; bot_note: string; fixes_json: string; updated_at: string;
}

async function jobRow(ctx: ServerContext, id: string): Promise<JobRow> {
  const r = (await ctx.db.prepare('SELECT * FROM storyboard_jobs WHERE id = ?').get(id)) as JobRow | undefined;
  if (!r) throw new StoryboardError('Không thấy việc Storyboard Video này.', 404);
  return r;
}
const clipRows = async (ctx: ServerContext, id: string) => (await ctx.db.prepare('SELECT * FROM storyboard_clips WHERE job_id = ? ORDER BY rowid').all(id)) as ClipRow[];
const clipRow = async (ctx: ServerContext, id: string, clipId: string): Promise<ClipRow> => {
  const r = (await ctx.db.prepare('SELECT * FROM storyboard_clips WHERE job_id = ? AND clip_id = ?').get(id, clipId)) as ClipRow | undefined;
  if (!r) throw new StoryboardError(`Không thấy clip ${clipId} trong việc này.`, 404);
  return r;
};

async function touch(ctx: ServerContext, id: string): Promise<void> {
  await ctx.db.prepare('UPDATE storyboard_jobs SET updated_at = ? WHERE id = ?').run(nowIso(), id);
}
async function setClip(ctx: ServerContext, id: string, clipId: string, patch: Record<string, string | number | null>): Promise<void> {
  const keys = Object.keys(patch);
  if (!keys.length) return;
  await ctx.db.prepare(`UPDATE storyboard_clips SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE job_id = ? AND clip_id = ?`).run(...keys.map((k) => patch[k]!), nowIso(), id, clipId);
  await touch(ctx, id);
}

export function parseBrief(raw: string): StoryboardBrief {
  try {
    return storyboardBriefSchema.parse(JSON.parse(raw || '{}'));
  } catch {
    return storyboardBriefSchema.parse({ title: 'Không tên' });
  }
}
export function parseDoc(raw: string | null): StoryboardDoc | null {
  if (!raw) return null;
  try {
    const r = storyboardDocSchema.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
const parseFixes = (raw: string): StoryboardFixes => {
  try {
    return storyboardFixesSchema.parse(JSON.parse(raw || '{}'));
  } catch {
    return storyboardFixesSchema.parse({});
  }
};
const parseCheck = (raw: string | null): StoryboardCheck | null => {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoryboardCheck;
  } catch {
    return null;
  }
};

const fileUrl = (id: string, file: string | null, v?: string): string | null =>
  file ? `/api/storyboard/jobs/${id}/file?path=${encodeURIComponent(file)}${v ? `&v=${encodeURIComponent(v)}` : ''}` : null;
const exists = (f: string | null): f is string => !!f && fs.existsSync(f);

function toClipState(id: string, r: ClipRow): StoryboardClipState {
  const check = parseCheck(r.check_json);
  const sheetOk = r.sheet_status === 'done' && exists(r.sheet_file);
  const videoOk = r.gen_status === 'done' && exists(r.video_file);
  return {
    clipId: r.clip_id, sheetStatus: r.sheet_status as StoryboardSheetStatus,
    sheetUrl: sheetOk ? fileUrl(id, r.sheet_file, r.updated_at) : null, sheetPath: sheetOk ? r.sheet_file : null, sheetError: r.sheet_error,
    approvedAt: r.approved_at, genStatus: r.gen_status as StoryboardGenStatus, flowJobId: r.flow_job_id,
    videoUrl: videoOk ? fileUrl(id, r.video_file) : null, videoPath: videoOk ? r.video_file : null, credits: r.credits, genError: r.gen_error,
    check: check ? { ...check, frames: (check.frames ?? []).map((f) => fileUrl(id, f, check.checkedAt) ?? f), firstFrame: check.firstFrame ? fileUrl(id, check.firstFrame, check.checkedAt) : null } : null,
    verdict: (r.verdict as StoryboardClipState['verdict']) ?? null, botNote: r.bot_note, fixes: parseFixes(r.fixes_json), updatedAt: r.updated_at,
  };
}

async function toJob(ctx: ServerContext, r: JobRow): Promise<StoryboardJob> {
  const doc = parseDoc(r.doc_json);
  const rows = await clipRows(ctx, r.id);
  const byId = new Map(rows.map((c) => [c.clip_id, c]));
  const order = doc ? doc.clips.map((c) => c.id) : rows.map((c) => c.clip_id);
  const timings: StoryboardClipTiming[] = doc ? doc.clips.map((c) => timeClip(c)) : [];
  const task = r.task_id ? await getAgentTask(ctx, r.task_id) : null;
  return {
    id: r.id, title: r.title, brief: parseBrief(r.brief_json), step: r.step as StoryboardStep, doc, timings,
    clips: order.map((cid) => byId.get(cid)).filter((c): c is ClipRow => !!c).map((c) => toClipState(r.id, c)),
    isTemplate: !!r.is_template, scriptApprovedAt: r.script_approved_at, storyboardApprovedAt: r.storyboard_approved_at,
    finalUrl: exists(r.final_file) ? fileUrl(r.id, r.final_file, r.updated_at) : null, finalPath: exists(r.final_file) ? r.final_file : null,
    captionedUrl: exists(r.captioned_file) ? fileUrl(r.id, r.captioned_file, r.updated_at) : null, captionedPath: exists(r.captioned_file) ? r.captioned_file : null,
    captionsText: r.captions_text, taskId: r.task_id, thread: task?.thread ?? null, botName: task?.botName ?? null,
    estimatedCredits: doc ? doc.clips.reduce((s, c) => s + omniCredits(c.duration), 0) : 0,
    error: r.error ?? (task?.status === 'error' ? task.error : null), createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export const getJob = async (ctx: ServerContext, id: string): Promise<StoryboardJob> => await toJob(ctx, await jobRow(ctx, id));

export async function listJobs(ctx: ServerContext, limit = 80): Promise<StoryboardJobSummary[]> {
  const rows = (await ctx.db.prepare('SELECT * FROM storyboard_jobs ORDER BY is_template, updated_at DESC, rowid DESC LIMIT ?').all(limit)) as JobRow[];
  return await seqMap(rows, async (r) => {
        const clips = await clipRows(ctx, r.id);
        const sheet = clips.find((c) => c.sheet_status === 'done' && exists(c.sheet_file));
        return { id: r.id, title: r.title, step: r.step as StoryboardStep, isTemplate: !!r.is_template, clips: clips.length, thumbUrl: sheet ? fileUrl(r.id, sheet.sheet_file, sheet.updated_at) : null, updatedAt: r.updated_at };
      });
}

function editable(r: JobRow): void {
  if (r.is_template) throw new StoryboardError('Việc mẫu chỉ để xem và để bot học theo, không sửa được.', 409);
}

/* ---------- Kịch bản (doc) ---------- */

/** Cảnh báo clip quá trần âm tiết. */
export function docWarnings(doc: StoryboardDoc): string[] {
  return doc.clips.map((c) => timeClip(c)).filter((t) => t.over).map((t) => `Clip ${t.clipId}: ${t.syllables} âm tiết, quá trần ${t.cap}. Cắt bớt lời, nếu không Flow sẽ mất chữ cuối clip.`);
}

function validateDoc(doc: StoryboardDoc): void {
  const ids = new Set<string>();
  for (const c of doc.clips) {
    if (ids.has(c.id)) throw new StoryboardError(`Mã clip ${c.id} bị trùng.`);
    ids.add(c.id);
  }
  const keys = new Set(doc.cast.map((c) => c.key));
  const locs = new Set(doc.locations.map((l) => l.id));
  for (const c of doc.clips) {
    for (const [i, s] of c.shots.entries()) {
      if (!keys.has(s.who)) throw new StoryboardError(`Clip ${c.id}, cảnh ${i + 1}: người nói "${s.who}" không có trong cast.`);
      if (!locs.has(s.where)) throw new StoryboardError(`Clip ${c.id}, cảnh ${i + 1}: bối cảnh "${s.where}" không có trong locations.`);
    }
  }
}

/** Tạo/đồng bộ hàng clip theo doc: bỏ clip không còn, reset duyệt + tờ của clip đổi nội dung. */
async function syncClips(ctx: ServerContext, id: string, doc: StoryboardDoc, prev: StoryboardDoc | null): Promise<void> {
  const ctxChanged = !prev || JSON.stringify([prev.style, prev.cast, prev.locations]) !== JSON.stringify([doc.style, doc.cast, doc.locations]);
  const prevClips = new Map((prev?.clips ?? []).map((c) => [c.id, JSON.stringify(c)]));
  const have = new Set((await clipRows(ctx, id)).map((c) => c.clip_id));
  const keep = new Set(doc.clips.map((c) => c.id));
  for (const cid of have) if (!keep.has(cid)) await ctx.db.prepare('DELETE FROM storyboard_clips WHERE job_id = ? AND clip_id = ?').run(id, cid);
  for (const c of doc.clips) {
    if (!have.has(c.id)) {
      await ctx.db.prepare('INSERT INTO storyboard_clips (job_id, clip_id, updated_at) VALUES (?,?,?)').run(id, c.id, nowIso());
    } else if (prevClips.get(c.id) !== JSON.stringify(c) || (ctxChanged && prev)) {
      await setClip(ctx, id, c.id, { sheet_status: 'none', sheet_file: null, sheet_error: null, approved_at: null });
    }
  }
}

/** Lưu kịch bản + storyboard (chủ sửa hoặc bot storyboard_save). Chỉ khi chưa duyệt storyboard. */
export async function saveDoc(ctx: ServerContext, id: string, input: unknown): Promise<{ job: StoryboardJob; warnings: string[] }> {
  const r = await jobRow(ctx, id);
  editable(r);
  if (r.storyboard_approved_at) throw new StoryboardError('Storyboard đã được duyệt, không sửa kịch bản nữa. Muốn đổi thì vẽ lại tờ của clip đó trước.', 409);
  const parsed = storyboardDocSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw new StoryboardError(`Kịch bản không hợp lệ${i ? ` (${i.path.join('.')}: ${i.message})` : ''}.`);
  }
  validateDoc(parsed.data);
  const prev = parseDoc(r.doc_json);
  await ctx.db.prepare('UPDATE storyboard_jobs SET doc_json = ?, step = CASE WHEN step = \'brief\' THEN \'script\' ELSE step END, updated_at = ? WHERE id = ?').run(JSON.stringify(parsed.data), nowIso(), id);
  await syncClips(ctx, id, parsed.data, prev);
  return { job: await getJob(ctx, id), warnings: docWarnings(parsed.data) };
}

/* ---------- Vẽ tờ storyboard (Codex, tối đa 2 cùng lúc) ---------- */

interface DrawTask { ctx: ServerContext; jobId: string; clipId: string; note?: string }
const drawQueue: DrawTask[] = [];
let drawing = 0;
/** Dùng cho test. */
export function resetStoryboardState(): void {
  drawQueue.length = 0;
  drawing = 0;
  checking.clear();
  rendering.clear();
  statusCache = null;
}

function pump(): void {
  while (drawing < MAX_SHEETS_AT_ONCE && drawQueue.length) {
    const t = drawQueue.shift()!;
    drawing += 1;
    void drawSheet(t).finally(() => {
      drawing -= 1;
      pump();
    });
  }
}

async function drawSheet(t: DrawTask): Promise<void> {
  const { ctx, jobId, clipId } = t;
  let cleanup: () => void = () => {};
  try {
    const r = (await ctx.db.prepare('SELECT * FROM storyboard_jobs WHERE id = ?').get(jobId)) as JobRow | undefined;
    const c = (await ctx.db.prepare('SELECT sheet_status FROM storyboard_clips WHERE job_id = ? AND clip_id = ?').get(jobId, clipId)) as { sheet_status: string } | undefined;
    if (!r || !c || c.sheet_status !== 'drawing') return;
    const doc = parseDoc(r.doc_json);
    const clip = doc?.clips.find((x) => x.id === clipId);
    if (!doc || !clip) return await setClip(ctx, jobId, clipId, { sheet_status: 'error', sheet_error: 'Clip không còn trong kịch bản.' });
    let prompt = buildSheetPrompt(doc, clip, timeClip(clip), t.note);
    const images = sheetReferenceImages(doc, clip).filter((f) => fs.existsSync(f));
    // Tờ storyboard vẽ bằng ChatGPT (nhận nhiều ảnh): thêm ảnh góc 3/4 đã duyệt của nhân vật trong Thư viện để mặt giữ khi quay đầu.
    const angles: Array<{ name: string; index: number; role: string }> = [];
    for (const c of castInClip(doc, clip)) {
      if (!c.castId || !c.image || !images.includes(c.image)) continue;
      try {
        const hit = (await findCast(ctx, c.castId)).images.find((i) => i.role === 'three_quarter' && i.status === 'approved' && i.path);
        if (hit?.path && !images.includes(hit.path)) {
          images.push(hit.path);
          angles.push({ name: c.name, index: images.length, role: hit.role });
        }
      } catch { /* nhân vật đã xoá */ }
    }
    prompt += sheetAngleNote(angles);
    const out = await deps.image(ctx, prompt, images);
    cleanup = out.cleanup;
    const dest = path.join(sbDir(ctx, jobId), 'sheets', `${clipId}.png`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(out.file, dest);
    const still = (await ctx.db.prepare('SELECT sheet_status FROM storyboard_clips WHERE job_id = ? AND clip_id = ?').get(jobId, clipId)) as { sheet_status: string } | undefined;
    if (still?.sheet_status === 'drawing') await setClip(ctx, jobId, clipId, { sheet_status: 'done', sheet_file: dest, sheet_error: null });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const exact = /Codex|codex/.test(msg) ? msg : classifyCodexError(msg);
    try {
      await setClip(ctx, jobId, clipId, { sheet_status: 'error', sheet_error: exact.slice(0, 300) });
    } catch {
      /* việc đã bị xoá */
    }
  } finally {
    try { cleanup(); } catch { /* bỏ qua */ }
  }
}

async function queueSheets(ctx: ServerContext, id: string, clipIds: string[], note?: string): Promise<void> {
  for (const cid of clipIds) {
    await setClip(ctx, id, cid, { sheet_status: 'drawing', sheet_error: null, approved_at: null });
    drawQueue.push({ ctx, jobId: id, clipId: cid, note });
  }
  pump();
}

/** Chủ duyệt kịch bản: khoá, chuyển sang bước storyboard và vẽ mọi tờ ở nền. */
export async function approveScript(ctx: ServerContext, id: string): Promise<StoryboardJob> {
  const r = await jobRow(ctx, id);
  editable(r);
  const doc = parseDoc(r.doc_json);
  if (!doc) throw new StoryboardError('Chưa có kịch bản để duyệt. Chờ bot viết xong (storyboard_save).', 409);
  const warn = docWarnings(doc);
  if (warn.length) throw new StoryboardError(`Chưa duyệt được: ${warn.join(' ')}`, 409);
  if (r.storyboard_approved_at) throw new StoryboardError('Storyboard đã được duyệt rồi.', 409);
  await ctx.db.prepare("UPDATE storyboard_jobs SET script_approved_at = COALESCE(script_approved_at, ?), step = 'storyboard', error = NULL, updated_at = ? WHERE id = ?").run(nowIso(), nowIso(), id);
  const todo = (await clipRows(ctx, id)).filter((c) => c.sheet_status !== 'drawing' && !(c.sheet_status === 'done' && exists(c.sheet_file))).map((c) => c.clip_id);
  await queueSheets(ctx, id, todo);
  return await getJob(ctx, id);
}

/** Vẽ (lại) tờ của các clip: bỏ duyệt clip đó, bỏ duyệt storyboard. Chỉ sau khi kịch bản được duyệt. */
export async function drawClips(ctx: ServerContext, id: string, clipIds: string[] | undefined, note?: string): Promise<StoryboardJob> {
  const r = await jobRow(ctx, id);
  editable(r);
  if (!r.script_approved_at) throw new StoryboardError('Chủ chưa duyệt kịch bản nên chưa vẽ storyboard được.', 409);
  const rows = await clipRows(ctx, id);
  const ids = clipIds?.length ? clipIds : rows.filter((c) => c.sheet_status === 'none' || c.sheet_status === 'error').map((c) => c.clip_id);
  for (const cid of ids) {
    const c = await clipRow(ctx, id, cid);
    if (c.sheet_status === 'drawing') throw new StoryboardError(`Clip ${cid} đang được vẽ, chờ xong đã.`, 409);
    if (c.gen_status === 'queued' || c.gen_status === 'running') throw new StoryboardError(`Clip ${cid} đang tạo trên Flow, không vẽ lại tờ lúc này.`, 409);
  }
  await ctx.db.prepare("UPDATE storyboard_jobs SET storyboard_approved_at = NULL, step = CASE WHEN step IN ('generate','edit','done') THEN 'storyboard' ELSE step END, updated_at = ? WHERE id = ?").run(nowIso(), id);
  await queueSheets(ctx, id, ids, note);
  return await getJob(ctx, id);
}
export const redraw = async (ctx: ServerContext, id: string, clipId: string, note?: string): Promise<StoryboardJob> => await drawClips(ctx, id, [clipId], note);

/** Chủ duyệt tờ của một clip; duyệt đủ mọi clip thì mở khoá bước Generate. */
export async function approveClip(ctx: ServerContext, id: string, clipId: string): Promise<StoryboardJob> {
  const r = await jobRow(ctx, id);
  editable(r);
  const c = await clipRow(ctx, id, clipId);
  if (c.sheet_status !== 'done' || !exists(c.sheet_file)) throw new StoryboardError(`Tờ storyboard của clip ${clipId} chưa vẽ xong, chưa duyệt được.`, 409);
  await setClip(ctx, id, clipId, { approved_at: nowIso() });
  const all = await clipRows(ctx, id);
  if (all.length && all.every((x) => x.approved_at)) {
    await ctx.db.prepare("UPDATE storyboard_jobs SET storyboard_approved_at = ?, step = 'generate', updated_at = ? WHERE id = ?").run(nowIso(), nowIso(), id);
  }
  return await getJob(ctx, id);
}

/* ---------- Tạo clip trên Flow ---------- */

interface FlowJobView { id: string; status: string; scene?: string; credits?: number; files?: string[]; error?: string | null; note?: string | null }

/** Tên ô trong lưới Flow đã có clip của việc này chưa (chống trả tiền hai lần). Lỗi đọc lưới thì coi như chưa biết (null). */
async function flowHasTile(id: string, flowJobId: string | null): Promise<string | null> {
  try {
    let stem: string | null = null;
    if (flowJobId) {
      const st = await deps.flow<{ jobs?: FlowJobView[] }>('status', { detailed: false }, 30_000).catch(() => null);
      stem = st?.jobs?.find((j) => j.id === flowJobId)?.scene ?? null;
    }
    const assets = (await deps.flow<Array<{ name: string }>>('assets', {}, 60_000)) ?? [];
    const prefix = `storyboard-${id}`.toLowerCase();
    const hit = assets.find((a) => typeof a.name === 'string' && a.name.toLowerCase().includes(prefix) && (!stem || a.name.toLowerCase().includes(stem.toLowerCase())));
    return hit?.name ?? null;
  } catch {
    return null;
  }
}

/** Tạo một clip trên Flow. CỔNG: storyboard đã duyệt + tờ clip đã duyệt + tờ vẽ xong + chưa đang chạy. Tốn credit thật. */
export async function generateClip(ctx: ServerContext, id: string, clipId: string, opts: { again?: boolean } = {}): Promise<StoryboardJob> {
  const r = await jobRow(ctx, id);
  editable(r);
  if (!r.storyboard_approved_at) throw new StoryboardError('Chủ chưa duyệt storyboard (duyệt từng tờ ở bước Storyboard) nên chưa tạo video được: mỗi clip tốn credit thật.', 409);
  const c = await clipRow(ctx, id, clipId);
  if (!c.approved_at) throw new StoryboardError(`Chủ chưa duyệt tờ storyboard của clip ${clipId}, chưa tạo video được.`, 409);
  if (c.sheet_status !== 'done' || !exists(c.sheet_file)) throw new StoryboardError(`Tờ storyboard của clip ${clipId} chưa có (vẽ lại tờ trước).`, 409);
  if (c.gen_status === 'queued' || c.gen_status === 'running') throw new StoryboardError(`Clip ${clipId} đang được tạo trên Flow, chờ xong đã.`, 409);
  if (c.gen_status === 'done' && !opts.again) throw new StoryboardError(`Clip ${clipId} đã có video. Tạo lại sẽ tốn credit lần nữa: chỉ làm khi chủ yêu cầu rõ.`, 409);
  const doc = parseDoc(r.doc_json);
  const clip = doc?.clips.find((x) => x.id === clipId);
  if (!doc || !clip) throw new StoryboardError(`Clip ${clipId} không còn trong kịch bản.`, 409);
  const timing = timeClip(clip);
  if (timing.over) throw new StoryboardError(`Clip ${clipId} quá trần âm tiết (${timing.syllables}/${timing.cap}), sửa kịch bản trước.`, 409);

  // Thử lại sau lỗi = hành động rõ ràng của chủ, và phải kiểm lưới Flow để không trả tiền hai lần.
  if (c.gen_status === 'failed' || c.gen_status === 'done') {
    const tile = await flowHasTile(id, c.flow_job_id);
    if (tile && !opts.again) {
      throw new StoryboardError(`Flow có thể đã tạo clip này (ô "${tile}" trong lưới Flow). Mở Flow xem trước; nếu chắc là chưa có thì chọn "tạo lại" để bỏ qua kiểm tra này.`, 409);
    }
  }

  const sheet = c.sheet_file!;
  const outfit = clipOutfit(doc, clip);
  const scene = {
    id: clip.id, type: 'video', model: 'Omni 1.2 Flash', aspect_ratio: '9:16', duration: clip.duration, resolution: '720p',
    max_credits: omniCredits(clip.duration), prompt: buildClipPrompt(doc, clip, timing), reference_images: clipReferences(doc, clip, sheet),
    ...(outfit ? { outfit } : {}),
  };
  const reset = { video_file: null, credits: null, check_json: null, verdict: null, bot_note: '', fixes_json: '{}' };
  let res: { jobs?: FlowJobView[] };
  try {
    res = await deps.flow<{ jobs?: FlowJobView[] }>('generate', { project: `storyboard-${id}`, scenes: [scene] }, 90_000);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await setClip(ctx, id, clipId, { ...reset, gen_status: 'failed', flow_job_id: null, gen_error: `${msg} Xem lưới Flow trước khi tạo lại để không trả tiền hai lần.`.slice(0, 500) });
    throw new StoryboardError(msg, 502);
  }
  const fj = res.jobs?.[0];
  if (!fj?.id) {
    await setClip(ctx, id, clipId, { ...reset, gen_status: 'failed', flow_job_id: null, gen_error: 'Flow không trả mã việc. Xem lưới Flow trước khi tạo lại.' });
    throw new StoryboardError('Flow không trả mã việc cho clip này.', 502);
  }
  const failed = fj.status === 'failed';
  await setClip(ctx, id, clipId, {
        ...reset, flow_job_id: fj.id, gen_status: failed ? 'failed' : fj.status === 'running' ? 'running' : 'queued', gen_error: failed ? (fj.error ?? 'Flow báo lỗi.') : null,
      });
  await ctx.db.prepare("UPDATE storyboard_jobs SET step = 'generate', error = NULL, updated_at = ? WHERE id = ? AND step IN ('storyboard','generate')").run(nowIso(), id);
  return await getJob(ctx, id);
}

/* ---------- Theo dõi Flow + tự kiểm ---------- */

const checking = new Set<string>();
let polling = false;
let timer: NodeJS.Timeout | null = null;

const resolveFlowFile = (id: string, f: string): string => (path.isAbsolute(f) ? f : path.join(deps.flowOut(), `storyboard-${id}`, f));

/** Một vòng theo dõi: hỏi Flow các clip đang queued/running. Không bao giờ tạo lại clip. */
export async function pollOnce(ctx: ServerContext): Promise<void> {
  if (polling) return;
  polling = true;
  try {
    const rows = (await ctx.db.prepare("SELECT * FROM storyboard_clips WHERE gen_status IN ('queued','running') AND flow_job_id IS NOT NULL").all()) as ClipRow[];
    if (!rows.length) return;
    let res: { jobs?: FlowJobView[] };
    try {
      res = await deps.flow<{ jobs?: FlowJobView[] }>('wait', { job_ids: [...new Set(rows.map((r) => r.flow_job_id!))], timeout_seconds: 5 }, 60_000);
    } catch {
      return; // Flow đang bận hoặc tắt: vòng sau hỏi lại
    }
    const byId = new Map((res.jobs ?? []).map((j) => [j.id, j]));
    for (const r of rows) {
      const j = byId.get(r.flow_job_id!);
      if (!j) continue;
      if (j.status === 'done') {
        const f = j.files?.[0] ? resolveFlowFile(r.job_id, j.files[0]) : null;
        if (!f) {
          await setClip(ctx, r.job_id, r.clip_id, { gen_status: 'failed', gen_error: 'Flow báo xong nhưng không có file video. Xem lưới Flow trước khi tạo lại.' });
          continue;
        }
        const doc = parseDoc(((await ctx.db.prepare('SELECT doc_json FROM storyboard_jobs WHERE id = ?').get(r.job_id)) as { doc_json: string | null } | undefined)?.doc_json ?? null);
        const dur = doc?.clips.find((c) => c.id === r.clip_id)?.duration ?? 15;
        await setClip(ctx, r.job_id, r.clip_id, { gen_status: 'done', video_file: f, credits: omniCredits(dur), gen_error: null });
        void runCheck(ctx, r.job_id, r.clip_id).catch((e) => ctx.log(`storyboard: kiểm clip lỗi: ${(e as Error).message}`));
      } else if (j.status === 'failed' || j.status === 'cancelled') {
        await setClip(ctx, r.job_id, r.clip_id, { gen_status: 'failed', gen_error: `${j.error ?? j.note ?? 'Flow báo lỗi.'} Không tự tạo lại: xem lưới Flow rồi chọn tạo lại nếu cần.`.slice(0, 500) });
      } else if (j.status !== r.gen_status && (j.status === 'running' || j.status === 'queued')) {
        await setClip(ctx, r.job_id, r.clip_id, { gen_status: j.status });
      }
    }
  } finally {
    polling = false;
  }
}

/** Khởi động lại máy chủ: tờ đang vẽ dở không còn tiến trình Codex nào. Clip Flow đang chạy thì vòng theo dõi tiếp tục. */
export async function recoverStoryboard(ctx: ServerContext): Promise<void> {
  try {
    await ctx.db.prepare("UPDATE storyboard_clips SET sheet_status = 'error', sheet_error = 'Máy chủ AIOS khởi động lại khi đang vẽ. Vẽ lại tờ này.', updated_at = ? WHERE sheet_status = 'drawing'").run(nowIso());
  } catch {
    /* bảng chưa có */
  }
}

/** Bật vòng theo dõi ~20 s (gọi một lần, bỏ qua nếu đã bật). */
export async function startStoryboardPoller(ctx: ServerContext, everyMs = POLL_MS): Promise<void> {
  if (timer) return;
  await recoverStoryboard(ctx);
  timer = setInterval(() => void pollOnce(ctx).catch(() => {}), everyMs);
  timer.unref();
  void pollOnce(ctx).catch(() => {});
}
export function stopStoryboardPoller(): void {
  if (timer) clearInterval(timer);
  timer = null;
}

const lastWords = (text: string, n = 6) => text.trim().split(/\s+/).slice(-n);
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Chạy check_clip.py cho clip đã có video. Thiếu python/script thì ghi chú "Chưa kiểm được", trạng thái vẫn done. */
export async function runCheck(ctx: ServerContext, id: string, clipId: string): Promise<StoryboardClipState> {
  const key = `${id}/${clipId}`;
  const r = await jobRow(ctx, id);
  const c = await clipRow(ctx, id, clipId);
  if (!exists(c.video_file)) throw new StoryboardError(`Clip ${clipId} chưa có video để kiểm.`, 409);
  if (checking.has(key)) return toClipState(id, c);
  checking.add(key);
  try {
    const doc = parseDoc(r.doc_json);
    const clip = doc?.clips.find((x) => x.id === clipId);
    if (!doc || !clip) throw new StoryboardError(`Clip ${clipId} không còn trong kịch bản.`, 409);
    const timing = timeClip(clip);
    const script = sbPyScript('check_clip.py');
    if (!deps.pythonExists() || !fs.existsSync(script)) {
      await setClip(ctx, id, clipId, { gen_error: `Chưa kiểm được: ${!deps.pythonExists() ? 'chưa có Python ~/.venvs/media (xem Video Studio › Settings)' : 'thiếu check_clip.py'}.`, check_json: null });
      return toClipState(id, await clipRow(ctx, id, clipId));
    }
    const outDir = path.join(sbDir(ctx, id), 'check');
    fs.mkdirSync(outDir, { recursive: true });
    const expected = clip.shots.map((s) => s.say.trim()).join(' ');
    const planned = timing.shots.slice(0, -1).map((s) => s.end);
    const plan = { duration: clip.duration, plannedCuts: planned, mids: timing.shots.map((s) => Math.round(((s.start + s.end) / 2) * 10) / 10), expected, lastWords: lastWords(expected) };
    const planFile = path.join(outDir, `${clipId}-plan.json`);
    fs.writeFileSync(planFile, JSON.stringify(plan, null, 2));
    const res = await deps.py([script, '--clip', c.video_file, '--plan', planFile, '--out', outDir], CHECK_TIMEOUT_MS);
    const a = res.stdout.indexOf('{');
    const b = res.stdout.lastIndexOf('}');
    let j: Record<string, unknown> | null = null;
    try {
      j = a >= 0 && b > a ? (JSON.parse(res.stdout.slice(a, b + 1)) as Record<string, unknown>) : null;
    } catch {
      j = null;
    }
    if (!j || res.code !== 0) {
      const why = (typeof j?.error === 'string' ? j.error : (res.stderr || res.stdout).replace(/\s+/g, ' ').trim().slice(-200)) || 'không có kết quả';
      await setClip(ctx, id, clipId, { gen_error: `Chưa kiểm được: ${why}`, check_json: null });
      return toClipState(id, await clipRow(ctx, id, clipId));
    }
    const abs = (f: unknown) => (typeof f === 'string' && f ? (path.isAbsolute(f) ? f : path.join(outDir, f)) : null);
    const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
    const check: StoryboardCheck = {
      cuts: arr(j.cuts).map((x) => num(x)), plannedCuts: planned, heard: typeof j.heard === 'string' ? j.heard : '', expected,
      syllables: num(j.syllables), rate: num(j.rate), startsAt: num(j.startsAt), gaps: arr(j.gaps).map((x) => num(x)),
      frames: arr(j.frames).map(abs).filter((f): f is string => !!f), firstFrame: abs(j.firstFrame),
      issues: arr(j.issues).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').map((x): StoryboardIssue => ({
        kind: String(x.kind ?? 'issue'), text: String(x.text ?? ''), ...(x.from !== undefined ? { from: num(x.from) } : {}), ...(x.to !== undefined ? { to: num(x.to) } : {}),
        ...(x.fix && typeof x.fix === 'object' ? { fix: x.fix as Partial<StoryboardFixes> } : {}),
      })),
      checkedAt: nowIso(),
    };
    await setClip(ctx, id, clipId, { check_json: JSON.stringify(check), gen_error: null });
    return toClipState(id, await clipRow(ctx, id, clipId));
  } finally {
    checking.delete(key);
  }
}

/* ---------- Sửa lúc dựng, nhận xét của bot ---------- */

export async function setFixes(ctx: ServerContext, id: string, clipId: string, input: unknown): Promise<StoryboardJob> {
  editable(await jobRow(ctx, id));
  await clipRow(ctx, id, clipId);
  const p = storyboardFixesSchema.safeParse(input);
  if (!p.success) throw new StoryboardError(`Cách sửa không hợp lệ: ${p.error.issues[0]?.message ?? ''}`);
  await setClip(ctx, id, clipId, { fixes_json: JSON.stringify(p.data) });
  return await getJob(ctx, id);
}

export interface ReportInput { clipId: string; verdict: 'ok' | 'fix' | 'redo'; note: string; issues?: StoryboardIssue[]; fixes?: Partial<StoryboardFixes> }

/** Bot ghi nhận xét sau khi xem khung: kết luận, ghi chú, lỗi hình (kind 'visual') và cách sửa đề xuất. */
export async function report(ctx: ServerContext, id: string, input: ReportInput): Promise<StoryboardJob> {
  editable(await jobRow(ctx, id));
  const c = await clipRow(ctx, id, input.clipId);
  const patch: Record<string, string | number | null> = { verdict: input.verdict, bot_note: input.note.slice(0, 2000) };
  if (input.issues) {
    const check: StoryboardCheck = parseCheck(c.check_json) ?? {
      cuts: [], plannedCuts: [], heard: '', expected: '', syllables: 0, rate: 0, startsAt: 0, gaps: [], frames: [], firstFrame: null, issues: [], checkedAt: nowIso(),
    };
    check.issues = [...check.issues.filter((i) => i.kind !== 'visual'), ...input.issues.map((i) => ({ ...i, kind: 'visual' }))];
    patch.check_json = JSON.stringify(check);
  }
  if (input.fixes) {
    const merged = storyboardFixesSchema.safeParse({ ...parseFixes(c.fixes_json), ...input.fixes });
    if (!merged.success) throw new StoryboardError(`Cách sửa không hợp lệ: ${merged.error.issues[0]?.message ?? ''}`);
    patch.fixes_json = JSON.stringify(merged.data);
  }
  await setClip(ctx, id, input.clipId, patch);
  return await getJob(ctx, id);
}

/* ---------- Dựng + phụ đề ---------- */

const rendering = new Set<string>();

export async function renderJob(ctx: ServerContext, id: string): Promise<StoryboardJob> {
  const r = await jobRow(ctx, id);
  editable(r);
  const doc = parseDoc(r.doc_json);
  if (!doc) throw new StoryboardError('Chưa có kịch bản.', 409);
  if (rendering.has(id)) throw new StoryboardError('Đang dựng phim, chờ xong đã.', 409);
  const rows = new Map((await clipRows(ctx, id)).map((c) => [c.clip_id, c]));
  const missing = doc.clips.filter((c) => !exists(rows.get(c.id)?.video_file ?? null) || rows.get(c.id)?.gen_status !== 'done').map((c) => c.id);
  if (missing.length) throw new StoryboardError(`Chưa dựng được: clip ${missing.join(', ')} chưa có video.`, 409);
  const script = sbPyScript('render.py');
  if (!deps.pythonExists() || !fs.existsSync(script)) throw new StoryboardError('Chưa dựng được: thiếu Python ~/.venvs/media hoặc render.py (xem Video Studio › Settings).', 409);

  const dir = sbDir(ctx, id);
  const out = path.join(dir, 'final.mp4');
  const spec = {
    clips: doc.clips.map((c) => {
      const f = parseFixes(rows.get(c.id)!.fixes_json);
      return { file: rows.get(c.id)!.video_file, endAfter: f.endAfter, cover: f.cover, crops: f.crops, overlays: c.overlays };
    }),
    logo: null, brand: parseBrief(r.brief_json).brand, out, workDir: path.join(dir, 'render'), loudness: -14, size: '720x1280',
  };
  fs.mkdirSync(spec.workDir, { recursive: true });
  const specFile = path.join(dir, 'spec.json');
  fs.writeFileSync(specFile, JSON.stringify(spec, null, 2));
  rendering.add(id);
  await ctx.db.prepare('UPDATE storyboard_jobs SET error = NULL, updated_at = ? WHERE id = ?').run(nowIso(), id);
  void (async () => {
    try {
      const res = await deps.py([script, '--spec', specFile], RENDER_TIMEOUT_MS);
      let produced = out;
      try {
        const a = res.stdout.indexOf('{');
        const j = JSON.parse(res.stdout.slice(a, res.stdout.lastIndexOf('}') + 1)) as { out?: string };
        if (typeof j.out === 'string' && j.out) produced = j.out;
      } catch { /* dùng đường dẫn mặc định */ }
      if (res.code !== 0 || !fs.existsSync(produced)) {
        let perr: string | null = null;
        try { const e = (JSON.parse(res.stdout.slice(res.stdout.indexOf('{'), res.stdout.lastIndexOf('}') + 1)) as { error?: unknown }).error; perr = typeof e === 'string' ? e : null; } catch { /* không phải JSON */ }
        const why = perr ?? ((res.stderr || res.stdout).replace(/\s+/g, ' ').trim().slice(-250) || 'không ra file');
        await ctx.db.prepare('UPDATE storyboard_jobs SET error = ?, updated_at = ? WHERE id = ?').run(`Dựng phim lỗi: ${why}`, nowIso(), id);
        return;
      }
      await ctx.db.prepare("UPDATE storyboard_jobs SET final_file = ?, step = 'edit', error = NULL, updated_at = ? WHERE id = ?").run(produced, nowIso(), id);
    } catch (e) {
      await ctx.db.prepare('UPDATE storyboard_jobs SET error = ?, updated_at = ? WHERE id = ?').run(`Dựng phim lỗi: ${(e as Error).message}`.slice(0, 400), nowIso(), id);
    } finally {
      rendering.delete(id);
    }
  })();
  return await getJob(ctx, id);
}

export const isRendering = (id: string): boolean => rendering.has(id);

/** Đốt phụ đề bằng flow captions với chữ đã sửa. */
export async function captionsJob(ctx: ServerContext, id: string, input: { text: string; style: string; color?: string }): Promise<StoryboardJob> {
  const r = await jobRow(ctx, id);
  editable(r);
  if (!exists(r.final_file)) throw new StoryboardError('Chưa có phim đã dựng để đốt phụ đề. Dựng phim trước.', 409);
  let res: { output?: string };
  try {
    res = await deps.flow<{ output?: string }>('captions', { video: r.final_file, text: input.text, style: input.style, ...(input.color ? { color: input.color } : {}), project: `storyboard-${id}` }, 10 * 60_000);
  } catch (e) {
    throw new StoryboardError(e instanceof Error ? e.message : 'Flow không đốt được phụ đề.', 502);
  }
  const out = res.output ? resolveFlowFile(id, res.output) : null;
  if (!out || !fs.existsSync(out)) throw new StoryboardError('Flow không trả file phim có phụ đề.', 502);
  await ctx.db.prepare("UPDATE storyboard_jobs SET captioned_file = ?, captions_text = ?, step = 'done', updated_at = ? WHERE id = ?").run(out, input.text, nowIso(), id);
  return await getJob(ctx, id);
}

/* ---------- Tạo việc, nhắn bot, xoá ---------- */

export type SbJobDeps = AgentTaskDeps;

async function castNames(ctx: ServerContext, ids: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const cid of ids) {
    const r = (await ctx.db.prepare('SELECT name FROM cast_characters WHERE id = ?').get(cid)) as { name: string } | undefined;
    if (r) out.push(r.name);
  }
  return out;
}

/** dispatch=false: bot tự tạo việc khi anh Hoàng giao trong chat (bot đang làm rồi, không giao lại cho chính nó). */
export async function createJob(ctx: ServerContext, input: unknown, d: SbJobDeps = {}, opts: { dispatch?: boolean } = {}): Promise<StoryboardJob> {
  const p = storyboardBriefSchema.safeParse(input);
  if (!p.success) throw new StoryboardError(p.error.issues[0]?.message ?? 'Brief không hợp lệ.');
  const brief = p.data;
  if (!brief.templateJobId) {
    const t = (await ctx.db.prepare('SELECT id FROM storyboard_jobs WHERE is_template = 1 ORDER BY created_at, rowid LIMIT 1').get()) as { id: string } | undefined;
    brief.templateJobId = t?.id ?? null;
  }
  const id = newId();
  fs.mkdirSync(sbDir(ctx, id), { recursive: true });
  const now = nowIso();
  await ctx.db.prepare("INSERT INTO storyboard_jobs (id, title, brief_json, step, created_at, updated_at) VALUES (?,?,?,'script',?,?)").run(id, brief.title, JSON.stringify(brief), now, now);

  if (opts.dispatch === false) return await getJob(ctx, id);
  const botId = getStoryboardBotId(ctx);
  if (!botId) {
    await ctx.db.prepare('UPDATE storyboard_jobs SET error = ? WHERE id = ?').run('Chưa có bot. Gọi POST /api/storyboard/bot/setup rồi nhắn bot oanh-flow-video trong GenBot.', id);
    return await getJob(ctx, id);
  }
  const message = buildStoryboardMessage({ jobId: id, brief, castNames: await castNames(ctx, brief.castIds), templateJobId: brief.templateJobId });
  try {
    const task = await dispatchAgentTask(ctx, { kind: 'storyboard', subjectId: id, botId, note: `${brief.title}${brief.topic ? ` · ${brief.topic}` : ''}`.slice(0, 2000), message }, d);
    await ctx.db.prepare('UPDATE storyboard_jobs SET task_id = ?, updated_at = ? WHERE id = ?').run(task.id, nowIso(), id);
  } catch (e) {
    await ctx.db.prepare('UPDATE storyboard_jobs SET error = ? WHERE id = ?').run(e instanceof Error ? e.message.slice(0, 300) : 'Không giao được việc cho bot.', id);
  }
  return await getJob(ctx, id);
}

export async function followUp(ctx: ServerContext, id: string, message: string, d: SbJobDeps = {}): Promise<StoryboardJob> {
  const r = await jobRow(ctx, id);
  editable(r);
  if (!r.task_id) throw new StoryboardError('Việc này chưa giao cho bot.', 409);
  await followUpAgentTask(ctx, r.task_id, storyboardFollowUpText(id, message), d);
  await touch(ctx, id);
  return await getJob(ctx, id);
}

export async function deleteJob(ctx: ServerContext, id: string): Promise<void> {
  const r = await jobRow(ctx, id);
  editable(r);
  const busy = (await clipRows(ctx, id)).some((c) => c.gen_status === 'queued' || c.gen_status === 'running' || c.sheet_status === 'drawing');
  if (busy) throw new StoryboardError('Việc đang vẽ hoặc đang tạo clip trên Flow, chờ xong rồi xoá.', 409);
  await ctx.db.prepare('DELETE FROM storyboard_clips WHERE job_id = ?').run(id);
  await ctx.db.prepare('DELETE FROM storyboard_jobs WHERE id = ?').run(id);
  fs.rmSync(sbDir(ctx, id), { recursive: true, force: true });
}

/* ---------- File ---------- */

export const mimeOfFile = (f: string): string => {
  const e = path.extname(f).toLowerCase();
  return e === '.png' ? 'image/png' : e === '.webp' ? 'image/webp' : e === '.jpg' || e === '.jpeg' ? 'image/jpeg' : e === '.mp4' ? 'video/mp4' : e === '.mov' ? 'video/quicktime' : e === '.json' ? 'application/json' : 'application/octet-stream';
};

const within = (root: string, f: string): boolean => {
  const rel = path.relative(root, f);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
};
const real = (f: string): string | null => {
  try {
    return fs.realpathSync(f);
  } catch {
    return null;
  }
};

/** Đường dẫn file của việc, nếu nằm trong thư mục của việc (hoặc là file việc mẫu tham chiếu). Không thì null. */
export async function jobFile(ctx: ServerContext, id: string, p: string): Promise<string | null> {
  const r = await jobRow(ctx, id);
  if (!p || p.includes('\0') || !path.isAbsolute(p)) return null;
  const resolved = path.resolve(p);
  const target = real(resolved);
  if (!target || !fs.statSync(target).isFile()) return null;
  const roots = [sbDir(ctx, id), path.join(deps.flowOut(), `storyboard-${id}`)].map((x) => real(x)).filter((x): x is string => !!x);
  if (roots.some((root) => within(root, target))) return target;
  if (r.is_template) {
    const refs = new Set<string>();
    for (const c of await clipRows(ctx, id)) for (const f of [c.sheet_file, c.video_file]) if (f) refs.add(f);
    for (const f of [r.final_file, r.captioned_file]) if (f) refs.add(f);
    for (const c of await clipRows(ctx, id)) for (const f of parseCheck(c.check_json)?.frames ?? []) refs.add(f);
    const doc = parseDoc(r.doc_json);
    for (const c of doc?.cast ?? []) if (c.image) refs.add(c.image);
    for (const f of refs) if (path.resolve(f) === resolved || real(f) === target) return target;
  }
  return null;
}

/* ---------- Trạng thái ---------- */

let statusCache: { at: number; ok: boolean } | null = null;
async function pythonReady(): Promise<boolean> {
  if (statusCache && Date.now() - statusCache.at < 5 * 60_000) return statusCache.ok;
  let ok = false;
  if (deps.pythonExists()) {
    const r = await deps.py(['-c', 'import whisper'], 30_000).catch(() => null);
    ok = r?.code === 0;
  }
  statusCache = { at: Date.now(), ok };
  return ok;
}

export async function getStatus(ctx: ServerContext, botDeps: BotDeps = {}): Promise<StoryboardStatus> {
  let flowReady = false;
  let credits: number | null = null;
  try {
    const st = await deps.flow<{ flow?: { signedIn?: boolean; inProject?: boolean; credits_remaining?: number } }>('status', { detailed: true }, 20_000);
    flowReady = !!st.flow?.signedIn && !!st.flow?.inProject;
    credits = typeof st.flow?.credits_remaining === 'number' ? st.flow.credits_remaining : null;
  } catch {
    flowReady = false;
  }
  return { bot: await getStoryboardBot(ctx, botDeps), flowReady, credits, codexReady: codexReady(), pythonReady: await pythonReady() };
}
