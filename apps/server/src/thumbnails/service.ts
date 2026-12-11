// AI Thumbnail Studio: việc giao bot thumbnail + ảnh Codex tạo ra, theo skill mkt-thumbnail-youtube (công thức Kallaway).
// Luồng: chủ nhập tiêu đề + vòng mong muốn + chọn khuôn → AIOS giao bot GenBot (agent_tasks kind 'thumbnail')
// → bot viết cảnh theo khuôn, gọi MCP thumbnail_generate → AIOS chạy Codex image_gen với ảnh 1 = chân dung đã duyệt,
// ảnh 2 = ô khuôn → PNG gốc + JPG 1280×720 ở data/thumbnails/<job>/, hiện ở tab Thư viện.
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  personaPhotos, thumbnailBriefSchema, type ThumbnailAspect, type ThumbnailBrief, type ThumbnailImage, type ThumbnailReference, type ThumbnailTemplateId, type ThumbnailUpload, THUMBNAIL_UPLOAD_MAX_BYTES, type ThumbnailImageStatus, type ThumbnailJob, type ThumbnailJobCreate, type ThumbnailJobStatus,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { dispatchAgentTask, followUpAgentTask, getAgentTask } from '../agent-tasks/service.js';
import { getFolder } from '../brain/folders.js';
import type { Cipher } from '../crypto.js';
import { runCodexImage } from '../codex/image.js';
import { getDreamService } from '../dream/service.js';
import { workspace } from '../marketing/workspace/store.js';
import { getThumbnailBotId } from './bot.js';
import { buildThumbnailMessage } from './message.js';
import { templateById } from './skill.js';
import { seqMap } from "../lib/seq.js";

export class ThumbnailError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 | 502 = 400) {
    super(message);
  }
}

export const MAX_RUNNING = 2;
const IMAGE_EXT = /\.(png|jpe?g|webp)$/i;
const MAX_REF_BYTES = 15 * 1024 * 1024;

interface JobRow {
  id: string; source_video_id: string | null; source_title: string | null; source_thumb: string | null; source_file: string | null;
  prompt: string; use_face: number; aspect: string; variants: number; task_id: string | null; error: string | null; created_at: string; updated_at: string;
  brief_json: string; templates_json: string; refs_json: string;
}

/** Ảnh tham chiếu đã chép vào thư mục việc. */
export interface JobRef { file: string; name: string; note: string }
export function jobRefs(r: Pick<JobRow, 'refs_json'>): JobRef[] {
  try {
    const v = JSON.parse(r.refs_json || '[]') as unknown;
    return Array.isArray(v) ? (v as JobRef[]).filter((x) => x && typeof x.file === 'string') : [];
  } catch {
    return [];
  }
}
interface ImageRow {
  id: string; job_id: string; status: string; prompt: string; aspect: string; file: string | null; error: string | null; created_at: string; finished_at: string | null;
  template: string | null; jpg_file: string | null;
}

export function jobBrief(r: Pick<JobRow, 'brief_json'>): ThumbnailBrief {
  try {
    return thumbnailBriefSchema.parse(JSON.parse(r.brief_json || '{}'));
  } catch {
    return thumbnailBriefSchema.parse({});
  }
}
export function jobTemplates(r: Pick<JobRow, 'templates_json'>): ThumbnailTemplateId[] {
  try {
    const v = JSON.parse(r.templates_json || '[]') as unknown;
    return Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as ThumbnailTemplateId[]) : [];
  } catch {
    return [];
  }
}

export const thumbsDir = (ctx: ServerContext, jobId?: string) => (jobId ? path.join(ctx.dataDir, 'thumbnails', jobId) : path.join(ctx.dataDir, 'thumbnails'));
const newId = (p: string) => `${p}_${crypto.randomBytes(6).toString('hex')}`;

function toImage(r: ImageRow): ThumbnailImage {
  return {
    id: r.id, jobId: r.job_id, status: r.status as ThumbnailImageStatus, prompt: r.prompt, aspect: r.aspect as ThumbnailAspect,
    url: r.status === 'done' && r.file ? `/api/thumbnails/images/${r.id}/file` : null,
    path: r.status === 'done' ? r.file : null,
    jpgUrl: r.status === 'done' && r.jpg_file ? `/api/thumbnails/images/${r.id}/jpg` : null,
    template: r.template, error: r.error, createdAt: r.created_at, finishedAt: r.finished_at,
  };
}

async function toJob(ctx: ServerContext, r: JobRow): Promise<ThumbnailJob> {
  const images = ((await ctx.db.prepare('SELECT * FROM thumbnail_images WHERE job_id = ? ORDER BY created_at, rowid').all(r.id)) as ImageRow[]).map(toImage);
  const task = r.task_id ? await getAgentTask(ctx, r.task_id) : null;
  let status: ThumbnailJobStatus;
  if (images.some((i) => i.status === 'running')) status = 'working';
  else if (images.some((i) => i.status === 'done')) status = 'done';
  else if (!task || task.status === 'error') status = 'error';
  else status = images.length ? 'working' : 'sent';
  return {
    id: r.id, sourceVideoId: r.source_video_id, sourceTitle: r.source_title, sourceThumb: r.source_thumb, prompt: r.prompt, brief: jobBrief(r),
    references: jobRefs(r).map((f, i): ThumbnailReference => ({ name: f.name, note: f.note, url: `/api/thumbnails/jobs/${r.id}/refs/${i + 1}` })),
    useFace: !!r.use_face, aspect: r.aspect as ThumbnailAspect, status,
    taskId: r.task_id, genbotBotId: task?.genbotBotId ?? null, botName: task?.botName ?? null, thread: task?.thread ?? null,
    error: r.error ?? (task?.status === 'error' ? task.error : null), images, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

async function jobRow(ctx: ServerContext, id: string): Promise<JobRow> {
  const r = (await ctx.db.prepare('SELECT * FROM thumbnail_jobs WHERE id = ?').get(id)) as JobRow | undefined;
  if (!r) throw new ThumbnailError('Không thấy việc thumbnail này.', 404);
  return r;
}

export async function getThumbnailJob(ctx: ServerContext, id: string): Promise<ThumbnailJob> {
  return await toJob(ctx, await jobRow(ctx, id));
}

export async function listThumbnailJobs(ctx: ServerContext, limit = 60): Promise<ThumbnailJob[]> {
  return await seqMap(((await ctx.db.prepare('SELECT * FROM thumbnail_jobs ORDER BY created_at DESC, rowid DESC LIMIT ?').all(limit)) as JobRow[]), async (r) => await toJob(ctx, r));
}

// ---- Ảnh khuôn mặt: nhân vật mặc định của brand (Brain › BRAIN_PATHS.brandProfile) ----

export interface FaceRefs { name: string | null; identity: string; files: string[] }

export async function faceRefs(ctx: ServerContext): Promise<FaceRefs> {
  try {
    const { catalog } = await workspace(ctx);
    const brand = catalog.brands.find((b) => b.defaultPersonaId && b.status !== 'paused') ?? null;
    const persona = catalog.personas.find((p) => p.id === brand?.defaultPersonaId) ?? catalog.personas[0] ?? null;
    if (!persona) return { name: null, identity: '', files: [] };
    const files: string[] = [];
    for (const ref of personaPhotos(persona)) {
      try {
        const abs = path.resolve(getFolder(ctx, ref.folderId).absPath, ref.path);
        if (IMAGE_EXT.test(abs) && fs.statSync(abs).isFile() && fs.statSync(abs).size <= MAX_REF_BYTES) files.push(abs);
      } catch {
        /* ảnh thiếu trên đĩa: bỏ qua */
      }
      if (files.length >= 3) break;
    }
    return { name: persona.name, identity: persona.identity ?? '', files };
  } catch {
    return { name: null, identity: '', files: [] };
  }
}

// ---- Tạo việc + giao bot ----

async function downloadSource(url: string, dir: string, fetchFn: typeof fetch): Promise<string | null> {
  try {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    const ext = /png/.test(type) ? 'png' : /webp/.test(type) ? 'webp' : 'jpg';
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > MAX_REF_BYTES) return null;
    const file = path.join(dir, `mau.${ext}`);
    fs.writeFileSync(file, buf);
    return file;
  } catch {
    return null;
  }
}

// ---- Ảnh tham chiếu chủ kéo thả vào (tải lên trước, gắn vào việc khi giao) ----

const UPLOAD_EXT: Record<string, string> = { '.png': '.png', '.jpg': '.jpg', '.jpeg': '.jpg', '.webp': '.webp' };
const uploadsDir = (ctx: ServerContext) => path.join(thumbsDir(ctx), '_uploads');

export async function saveThumbnailUpload(ctx: ServerContext, name: string, body: ArrayBuffer | null): Promise<ThumbnailUpload> {
  const clean = path.basename((name || 'anh').replace(/\\/g, '/')).normalize('NFC').slice(-120);
  const ext = UPLOAD_EXT[path.extname(clean).toLowerCase()];
  if (!ext) throw new ThumbnailError('Chỉ nhận ảnh png, jpg, webp.');
  if (!body || body.byteLength === 0) throw new ThumbnailError('Ảnh trống.');
  if (body.byteLength > THUMBNAIL_UPLOAD_MAX_BYTES) throw new ThumbnailError('Ảnh quá lớn (tối đa 15 MB).');
  const buf = Buffer.from(body);
  const magicOk = ext === '.png' ? buf.subarray(0, 4).toString('hex') === '89504e47'
    : ext === '.jpg' ? buf.subarray(0, 2).toString('hex') === 'ffd8'
      : buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP';
  if (!magicOk) throw new ThumbnailError('File không phải ảnh hợp lệ.');
  const id = newId('up');
  fs.mkdirSync(uploadsDir(ctx), { recursive: true });
  fs.writeFileSync(path.join(uploadsDir(ctx), `${id}${ext}`), buf);
  fs.writeFileSync(path.join(uploadsDir(ctx), `${id}.name`), clean);
  return { id, name: clean, sizeBytes: buf.length, url: `/api/thumbnails/uploads/${id}` };
}

export function uploadFile(ctx: ServerContext, id: string): string | null {
  if (!/^up_[0-9a-f]{12}$/.test(id)) return null;
  for (const ext of ['.png', '.jpg', '.webp']) {
    const f = path.join(uploadsDir(ctx), `${id}${ext}`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

export async function jobRefFile(ctx: ServerContext, jobId: string, n: number): Promise<string | null> {
  const r = (await ctx.db.prepare('SELECT refs_json FROM thumbnail_jobs WHERE id = ?').get(jobId)) as { refs_json: string } | undefined;
  const f = r ? jobRefs(r)[n - 1]?.file : undefined;
  if (!f) return null;
  const abs = path.resolve(f);
  return abs.startsWith(`${path.resolve(thumbsDir(ctx))}${path.sep}`) && fs.existsSync(abs) ? abs : null;
}

export const mimeOf = (f: string) => (/\.png$/i.test(f) ? 'image/png' : /\.webp$/i.test(f) ? 'image/webp' : 'image/jpeg');

export interface ThumbDeps { fetch?: typeof fetch; cipher?: Cipher }

export async function createThumbnailJob(ctx: ServerContext, input: ThumbnailJobCreate, deps: ThumbDeps = {}): Promise<ThumbnailJob> {
  const botId = getThumbnailBotId(ctx);
  if (!botId) throw new ThumbnailError('Chưa chọn bot thumbnail. Chọn hoặc tạo bot ở khung bên phải.', 409);
  const video = input.sourceVideoId ? await getDreamService(ctx).getVideo(input.sourceVideoId) : null;
  if (input.sourceVideoId && !video) throw new ThumbnailError('Không thấy video mẫu này trong Dream 100.', 404);

  const id = newId('th');
  const dir = thumbsDir(ctx, id);
  fs.mkdirSync(dir, { recursive: true });
  // ảnh tham chiếu chủ tải lên: chép vào thư mục việc (ref-N.*), xoá bản tạm
  const refs: JobRef[] = [];
  for (const [i, r] of input.references.slice(0, 4).entries()) {
    const src = uploadFile(ctx, r.uploadId);
    if (!src) throw new ThumbnailError('Ảnh tham chiếu đã tải lên không còn. Kéo thả lại ảnh.', 404);
    const file = path.join(dir, `ref-${i + 1}${path.extname(src)}`);
    fs.copyFileSync(src, file);
    let name = path.basename(file);
    try { name = fs.readFileSync(src.replace(/\.[a-z]+$/, '.name'), 'utf8').trim() || name; } catch { /* không có tên gốc */ }
    refs.push({ file, name, note: r.note });
  }
  const sourceFile = video?.thumbnail ? await downloadSource(video.thumbnail, dir, deps.fetch ?? fetch) : null;
  const now = new Date().toISOString();
  await ctx.db
        .prepare('INSERT INTO thumbnail_jobs (id, source_video_id, source_title, source_thumb, source_file, prompt, use_face, aspect, variants, task_id, error, created_at, updated_at, brief_json, templates_json, refs_json) VALUES (?,?,?,?,?,?,?,?,?,NULL,NULL,?,?,?,?,?)')
        .run(id, video?.id ?? null, video?.title ?? null, video?.thumbnail ?? null, sourceFile, input.prompt, input.useFace ? 1 : 0, input.aspect, input.variants, now, now,
          JSON.stringify(input.brief), JSON.stringify([...new Set(input.templates)]), JSON.stringify(refs));
  for (const r of input.references) {
    const src = uploadFile(ctx, r.uploadId);
    if (src) { fs.rmSync(src, { force: true }); fs.rmSync(src.replace(/\.[a-z]+$/, '.name'), { force: true }); }
  }

  const face = input.useFace ? await faceRefs(ctx) : null;
  const templates = [...new Set(input.templates)].map((t) => templateById(ctx, t)).filter((t) => t !== null);
  const message = buildThumbnailMessage({
    jobId: id, video, hasSource: !!sourceFile, prompt: input.prompt, brief: input.brief, templates, refs, aspect: input.aspect, variants: input.variants, face,
  });
  const note = input.brief.title || input.prompt;
  const task = await dispatchAgentTask(ctx, { kind: 'thumbnail', subjectId: id, botId, note: note.slice(0, 2000), message }, { fetch: deps.fetch, cipher: deps.cipher });
  await ctx.db.prepare('UPDATE thumbnail_jobs SET task_id = ?, updated_at = ? WHERE id = ?').run(task.id, new Date().toISOString(), id);
  return await getThumbnailJob(ctx, id);
}

export async function followUpThumbnailJob(ctx: ServerContext, id: string, message: string, deps: ThumbDeps = {}): Promise<ThumbnailJob> {
  const r = await jobRow(ctx, id);
  if (!r.task_id) throw new ThumbnailError('Việc này chưa giao cho bot.', 409);
  await followUpAgentTask(ctx, r.task_id, `Anh Hoàng nhắn về việc thumbnail ${id} (sửa xong thì gọi lại mcp__aios__thumbnail_generate với jobId này):\n${message}`, { fetch: deps.fetch, cipher: deps.cipher });
  await ctx.db.prepare('UPDATE thumbnail_jobs SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return await getThumbnailJob(ctx, id);
}

/** Đánh dấu việc agent_tasks xong khi việc có ảnh. */
async function markTaskDone(ctx: ServerContext, jobId: string): Promise<void> {
  const r = (await ctx.db.prepare('SELECT task_id FROM thumbnail_jobs WHERE id = ?').get(jobId)) as { task_id: string | null } | undefined;
  if (r?.task_id) await ctx.db.prepare("UPDATE agent_tasks SET status = 'done', error = NULL, updated_at = ? WHERE id = ? AND status != 'done'").run(new Date().toISOString(), r.task_id);
}

// ---- Tạo ảnh bằng Codex (bot gọi qua MCP) ----

export interface GenerateInput {
  jobId: string;
  /** Đoạn cảnh: bố cục theo khuôn + toạ độ tỉ lệ 0–1 + chữ chính xác (tiếng Anh, chữ tiếng Việt để nguyên). */
  prompt: string;
  /** Chữ chính trên ảnh, đúng từng dấu. */
  text?: string;
  aspect?: ThumbnailAspect;
  /** Khuôn làm ảnh 2: "k01".."k06" (khuôn Kallaway), "source" (thumbnail Dream 100 của việc), hoặc bỏ trống = không khuôn. */
  template?: string;
  useFace?: boolean;
  references?: string[];
}

const SIZE: Record<ThumbnailAspect, { size: string; orient: string }> = {
  '16:9': { size: '1536x1024', orient: 'horizontal' },
  '9:16': { size: '1024x1536', orient: 'vertical' },
  '1:1': { size: '1024x1024', orient: 'square' },
};

/** Prompt nền theo khuôn (skill mkt-thumbnail-youtube › prompts/khuon-mau.md, bộ v02 Hoàng duyệt 12/11/2026) + đoạn cảnh của bot. */
export function buildCodexPrompt(a: { prompt: string; text?: string; aspect: ThumbnailAspect; hasFace: boolean; hasTemplate: boolean; extra: number; identity: string }): string {
  const s = SIZE[a.aspect];
  const faceN = a.hasFace ? 1 : 0;
  const tplN = a.hasTemplate ? faceN + 1 : 0;
  const parts = [
    a.hasFace ? 'Use case: identity-preserve / compositing.' : '',
    `Use your image generation tool to create ONE finished ${a.aspect === '16:9' ? 'YouTube thumbnail' : 'video cover'}, ${s.orient} ${s.size}.`,
    a.aspect === '16:9'
      ? 'It will be center-cropped to 1536x864 (top 80 px and bottom 80 px cut off): keep ALL text including accent marks and faces at least 110 px from the top and bottom edges.'
      : a.aspect === '9:16'
        ? 'It will be center-cropped to 864x1536 (left 80 px and right 80 px cut off): keep ALL text and faces at least 110 px from the left and right edges.'
        : '',
  ];
  if (a.hasFace) {
    parts.push(`Reference image ${faceN} is the ONLY identity reference: real Vietnamese Tony Hoang, preserve his exact facial structure, eyes, eyelids, nose, lips, eyebrows, hair and recognisable age, natural skin.${a.identity ? ` ${a.identity.slice(0, 300)}` : ''}`);
  }
  if (a.hasTemplate) {
    parts.push(
      `Reference image ${tplN} is ONE thumbnail layout template to study closely. Rebuild its visual structure faithfully: same relative face scale and location, camera crop, expression, hand pose, typography placement and proportions, lighting and background density.`,
      a.hasFace ? 'The template person must not appear: no template person\'s facial identity may remain; the subject is Tony from image 1.' : 'Do not copy any real person from the template.',
      'This is an original AI-for-business adaptation. Invent new graphic details and use only the Vietnamese headline specified below, never the original English words, logos, app UI or timestamp.',
      'Do NOT apply a generic purple block headline layout from other thumbnails: follow this template\'s typographic hierarchy.',
    );
  }
  if (a.extra) parts.push(`The last ${a.extra} reference image(s) are extra references described in the scene below.`);
  parts.push(
    'All image AND text rendered by you, no text will be added later. Correct Vietnamese accents, clear even at 320 px.',
    'Keep bottom-right 12%x12% unoccupied by essential text/graphics (YouTube duration badge). No watermark, branding labels or extra captions.',
    a.hasFace ? 'Photorealistic real face, not cartoon, no beauty-model face.' : '',
    a.prompt.trim().slice(0, 4000),
  );
  if (a.text?.trim()) parts.push(`EXACT MAIN TEXT, spelled exactly with every Vietnamese accent: "${a.text.trim().replace(/"/g, "'").slice(0, 80)}".`);
  parts.push('After generating, reply only with DONE.');
  return parts.filter(Boolean).join('\n');
}

export function checkReference(p: string): string {
  const abs = path.resolve(p.replace(/^~(?=$|\/)/, process.env.HOME ?? '~'));
  if (!IMAGE_EXT.test(abs)) throw new ThumbnailError(`Ảnh tham chiếu phải là png/jpg/webp: ${p}`);
  let st: fs.Stats;
  try {
    st = fs.statSync(abs);
  } catch {
    throw new ThumbnailError(`Không thấy ảnh tham chiếu: ${p}`, 404);
  }
  if (!st.isFile() || st.size > MAX_REF_BYTES) throw new ThumbnailError(`Ảnh tham chiếu không hợp lệ hoặc quá 15 MB: ${p}`);
  return abs;
}

export type ImageRunner = (ctx: ServerContext, prompt: string, images: string[]) => Promise<{ file: string; cleanup: () => void }>;
let runner: ImageRunner = (ctx, prompt, images) => runCodexImage(ctx, prompt, { images });
/** Dùng cho test. */
export function setThumbnailRunner(fn: ImageRunner | null): void {
  runner = fn ?? ((ctx, prompt, images) => runCodexImage(ctx, prompt, { images }));
}

const waiters = new Map<string, Promise<void>>();

/** Cắt giữa ảnh về đúng tỉ lệ (sips, có sẵn trên macOS). Lỗi thì giữ nguyên ảnh. */
function cropTo(file: string, aspect: ThumbnailAspect): Promise<void> {
  if (aspect === '1:1' || process.platform !== 'darwin') return Promise.resolve();
  return new Promise((resolve) => {
    execFile('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], (err, out) => {
      const w = Number(/pixelWidth: (\d+)/.exec(out ?? '')?.[1]);
      const h = Number(/pixelHeight: (\d+)/.exec(out ?? '')?.[1]);
      if (err || !w || !h) return resolve();
      const [tw, th] = aspect === '16:9' ? [w, Math.round((w * 9) / 16)] : [Math.round((h * 9) / 16), h];
      if (tw > w || th > h || (tw === w && th === h)) return resolve();
      execFile('sips', ['-c', String(th), String(tw), file, '--out', file], () => resolve());
    });
  });
}

/** Bản đăng YouTube: JPG 1280×720, chất lượng 92, dưới 2 MB (skill luật 11). Lỗi thì null. */
function exportJpg(png: string): Promise<string | null> {
  if (process.platform !== 'darwin') return Promise.resolve(null);
  const out = png.replace(/\.png$/, '.jpg');
  return new Promise((resolve) => {
    execFile('sips', ['-z', '720', '1280', '-s', 'format', 'jpeg', '-s', 'formatOptions', '92', png, '--out', out], (err) => {
      try {
        if (err || !fs.existsSync(out)) return resolve(null);
        if (fs.statSync(out).size > 2 * 1024 * 1024) {
          execFile('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', out, '--out', out], () => resolve(fs.existsSync(out) ? out : null));
          return;
        }
        resolve(out);
      } catch {
        resolve(null);
      }
    });
  });
}

export async function runningImages(ctx: ServerContext): Promise<number> {
  return ((await ctx.db.prepare("SELECT COUNT(*) AS n FROM thumbnail_images WHERE status = 'running'").get()) as { n: number }).n;
}

/** Bắt đầu tạo một ảnh (chạy nền). Trả ảnh ở trạng thái running. */
export async function startThumbnailImage(ctx: ServerContext, input: GenerateInput): Promise<ThumbnailImage> {
  const job = await jobRow(ctx, input.jobId);
  if (await runningImages(ctx) >= MAX_RUNNING) throw new ThumbnailError(`Đang tạo ${MAX_RUNNING} ảnh cùng lúc. Chờ ảnh trước xong (thumbnail_wait) rồi gọi lại.`, 409);
  const aspect = input.aspect ?? (job.aspect as ThumbnailAspect);
  // ảnh 2 = ô khuôn: khuôn Kallaway trong skill, hoặc thumbnail Dream 100 đã tải về
  let tplFile: string | null = null;
  const tpl = input.template?.trim() || null;
  if (tpl === 'source') {
    if (!job.source_file || !fs.existsSync(job.source_file)) throw new ThumbnailError('Việc này không có thumbnail Dream 100 đã tải về. Chọn khuôn k01–k06.', 400);
    tplFile = job.source_file;
  } else if (tpl) {
    const t = templateById(ctx, tpl);
    if (!t) throw new ThumbnailError(`Không thấy khuôn "${tpl}". Dùng k01–k06 hoặc "source".`, 400);
    tplFile = t.file;
  }
  // ảnh 1 = chân dung đã duyệt (ảnh tham chiếu mặt DUY NHẤT, theo skill)
  const face = (input.useFace ?? !!job.use_face) ? await faceRefs(ctx) : { name: null, identity: '', files: [] };
  const faceFile = face.files[0] ?? null;
  const extra = (input.references ?? []).slice(0, 3).map(checkReference);
  const refs = [...(faceFile ? [faceFile] : []), ...(tplFile ? [tplFile] : []), ...extra];
  const prompt = buildCodexPrompt({ prompt: input.prompt, text: input.text, aspect, hasFace: !!faceFile, hasTemplate: !!tplFile, extra: extra.length, identity: face.identity });

  const id = newId('ti');
  const now = new Date().toISOString();
  await ctx.db.prepare("INSERT INTO thumbnail_images (id, job_id, status, prompt, aspect, file, error, created_at, finished_at, template) VALUES (?,?,'running',?,?,NULL,NULL,?,NULL,?)")
        .run(id, job.id, input.text?.trim() ? `${input.text.trim()} · ${input.prompt}` : input.prompt, aspect, now, tpl);
  await ctx.db.prepare('UPDATE thumbnail_jobs SET updated_at = ? WHERE id = ?').run(now, job.id);

  const p = (async () => {
    let cleanup: (() => void) | null = null;
    try {
      const out = await runner(ctx, prompt, refs);
      cleanup = out.cleanup;
      const dest = path.join(thumbsDir(ctx, job.id), `${id}.png`);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(out.file, dest);
      // giữ bản gốc chưa cắt (cắt lỡ chạm chữ thì vẫn còn bản đủ)
      if (aspect !== '1:1') fs.copyFileSync(out.file, dest.replace(/\.png$/, '-goc.png'));
      await cropTo(dest, aspect);
      const jpg = aspect === '16:9' ? await exportJpg(dest) : null;
      await ctx.db.prepare("UPDATE thumbnail_images SET status = 'done', file = ?, jpg_file = ?, finished_at = ? WHERE id = ?").run(dest, jpg, new Date().toISOString(), id);
      await markTaskDone(ctx, job.id);
      ctx.log(`[thumbnails] ${id}: xong`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Không tạo được ảnh.';
      await ctx.db.prepare("UPDATE thumbnail_images SET status = 'error', error = ?, finished_at = ? WHERE id = ?").run(msg.slice(0, 300), new Date().toISOString(), id);
      ctx.log(`[thumbnails] ${id}: lỗi ${msg.slice(0, 120)}`);
    } finally {
      try { cleanup?.(); } catch { /* bỏ qua */ }
      waiters.delete(id);
    }
  })();
  waiters.set(id, p);
  return await imageById(ctx, id);
}

export async function imageById(ctx: ServerContext, id: string): Promise<ThumbnailImage> {
  const r = (await ctx.db.prepare('SELECT * FROM thumbnail_images WHERE id = ?').get(id)) as ImageRow | undefined;
  if (!r) throw new ThumbnailError('Không thấy ảnh này.', 404);
  return toImage(r);
}

export async function imageFile(ctx: ServerContext, id: string, kind: 'png' | 'jpg' = 'png'): Promise<string | null> {
  const r = (await ctx.db.prepare('SELECT file, jpg_file, status FROM thumbnail_images WHERE id = ?').get(id)) as { file: string | null; jpg_file: string | null; status: string } | undefined;
  const f = kind === 'jpg' ? r?.jpg_file : r?.file;
  if (!f || r?.status !== 'done') return null;
  const root = path.resolve(thumbsDir(ctx));
  const abs = path.resolve(f);
  return abs.startsWith(`${root}${path.sep}`) && fs.existsSync(abs) ? abs : null;
}

/** Chờ ảnh xong, tối đa maxMs. Trả trạng thái hiện tại. */
export async function waitThumbnailImage(ctx: ServerContext, id: string, maxMs = 120_000): Promise<ThumbnailImage> {
  const p = waiters.get(id);
  if (p) await Promise.race([p, new Promise((r) => setTimeout(r, maxMs))]);
  return await imageById(ctx, id);
}

export async function deleteThumbnailImage(ctx: ServerContext, id: string): Promise<void> {
  const r = (await ctx.db.prepare('SELECT file, status FROM thumbnail_images WHERE id = ?').get(id)) as { file: string | null; status: string } | undefined;
  if (!r) throw new ThumbnailError('Không thấy ảnh này.', 404);
  if (r.status === 'running') throw new ThumbnailError('Ảnh đang tạo, chờ xong rồi xoá.', 409);
  const f = await imageFile(ctx, id);
  if (f) {
    fs.rmSync(f, { force: true });
    fs.rmSync(f.replace(/\.png$/, '-goc.png'), { force: true });
    fs.rmSync(f.replace(/\.png$/, '.jpg'), { force: true });
  }
  await ctx.db.prepare('DELETE FROM thumbnail_images WHERE id = ?').run(id);
}

/** Khởi động lại máy chủ: ảnh đang tạo dở không còn tiến trình nào chạy. */
export async function recoverThumbnails(ctx: ServerContext): Promise<void> {
  try {
    await ctx.db.prepare("UPDATE thumbnail_images SET status = 'error', error = 'Máy chủ AIOS khởi động lại khi đang tạo ảnh. Tạo lại.', finished_at = ? WHERE status = 'running'").run(new Date().toISOString());
  } catch {
    /* bảng chưa có */
  }
}
