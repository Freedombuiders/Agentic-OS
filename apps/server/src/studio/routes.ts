import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { Hono, type Context } from 'hono';
import { ZodError } from 'zod';
import { studioBotSetSchema, studioJobCreateSchema, studioKindSchema, studioPickIdeaSchema, studioReviseSchema, studioRewriteSchema } from '@aios/shared';
import type { StudioAudioOptions, StudioRewriteResult } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getStudioBots, setStudioBot, studioBotRow, studioUi, type BotDeps } from './bots.js';
import { dispatchAgentTask, AgentTaskError } from '../agent-tasks/service.js';
import type { GhostStatus } from '@aios/shared';
import { ensureGhostSkillLink, ghostBotSkill, ghostDir, ghostUpstreamCommit, lastGhostDoctor, runGhostDoctor } from './ghost.js';
import { buildGhostSetupMessage } from './message.js';
import { engineFetch, engineJson, engineStatus, restartEngine } from './engine.js';
import { StudioError } from './errors.js';
import { ensureLumreelsMcp, type McpDeps } from './genbot-mcp.js';
import { cancelJob, createJobs, deleteJob, getJob, listJobs, pickIdea, pollStudioJobs, redispatch, reviseJob, type StudioDeps } from './service.js';
import { demoFile, listTemplates, templateDetail, thumbFile } from './templates.js';
import { IMAGE_EXTS, MAX_IMAGE_BYTES, saveUpload } from './uploads.js';
import { flowDemo, flowPreview, flowTemplatesStatus } from './flow-templates.js';
import { viralStatus } from './viral.js';

export interface StudioRouteDeps extends StudioDeps, BotDeps, McpDeps {}

const VIDEO_TYPES: Record<string, string> = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };

function regularFile(p: string | null): fs.Stats | null {
  if (!p) return null;
  try {
    const st = fs.statSync(p);
    return st.isFile() ? st : null;
  } catch {
    return null;
  }
}

/** Phát file có hỗ trợ Range (xem trước/tua trong trình duyệt). */
function serveRanged(c: Context, file: string, size: number, type: string): Response {
  const range = c.req.header('range');
  const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=60' };
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
      let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...base, 'Content-Range': `bytes */${size}` } });
      end = Math.min(end, size - 1);
      start = Math.max(0, start);
      return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream, {
        status: 206, headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
      });
    }
  }
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, { status: 200, headers: { ...base, 'Content-Length': String(size) } });
}

/** Mount tại /api/studio. */
export function studioRoutes(ctx: ServerContext, deps: StudioRouteDeps = {}): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof StudioError) return c.json({ error: e.message }, e.status);
    if (e instanceof ZodError) return c.json({ error: e.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' }, 400);
    ctx.log(`studio: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  const parse = async <T>(c: Context, schema: { parse(x: unknown): T }): Promise<T> => schema.parse(await c.req.json().catch(() => ({})));
  const kindOf = (c: Context) => {
    const k = studioKindSchema.safeParse(c.req.query('kind'));
    if (!k.success) throw new StudioError('Loại mẫu không hợp lệ (motion, edit, ghost, flow hoặc viral).');
    return k.data;
  };

  r.get('/templates', async (c) => {
    const kind = c.req.query('kind');
    const category = c.req.query('category');
    const q = (c.req.query('q') ?? '').trim().toLowerCase();
    let list = await listTemplates();
    if (kind) list = list.filter((t) => t.kind === kind);
    if (category) list = list.filter((t) => t.category === category);
    if (q) list = list.filter((t) => `${t.ref} ${t.flow?.code ?? ''} ${t.viral?.code ?? ''} ${t.name} ${t.blurb} ${t.genre} ${t.technique.join(' ')}`.toLowerCase().includes(q));
    return c.json(list);
  });

  r.get('/template', async (c) => {
    const d = await templateDetail(kindOf(c), c.req.query('ref') ?? '');
    if (!d) throw new StudioError('Không thấy mẫu này.', 404);
    return c.json(d);
  });

  r.get('/thumb', async (c) => {
    const t = await thumbFile(kindOf(c), c.req.query('ref') ?? '');
    if (!t) throw new StudioError('Không thấy ảnh mẫu.', 404);
    const headers = { 'Cache-Control': 'public, max-age=86400' };
    if ('file' in t) return new Response(Readable.toWeb(fs.createReadStream(t.file)) as ReadableStream, { headers: { ...headers, 'Content-Type': t.type ?? 'image/webp' } });
    return new Response(t.res.body, { headers: { ...headers, 'Content-Type': t.res.headers.get('content-type') ?? 'image/webp' } });
  });

  // video demo của mẫu motion gốc (đã tải về bằng npm run studio:demos; demoFile chỉ nhận mã 3 chữ số) và mẫu Flow (data/flow-templates/media; ?full=1 lấy demo.mp4 có tiếng)
  r.get('/preview', (c) => {
    const kind = kindOf(c);
    const ref = c.req.query('ref') ?? '';
    const full = c.req.query('full') === '1';
    const f = kind === 'motion' ? demoFile(ref) : kind === 'flow' ? (full ? flowDemo(ref) : flowPreview(ref)) : null;
    const st = regularFile(f);
    if (!f || !st) throw new StudioError('Không có video demo của mẫu này.', 404);
    return serveRanged(c, f, st.size, 'video/mp4');
  });

  r.get('/audio-options', async (c) => {
    const o = await engineJson<{ music?: StudioAudioOptions['music']; voices?: StudioAudioOptions['voices'] }>('/api/audio/options', 6000);
    const out: StudioAudioOptions = {
      music: o?.music?.length ? o.music : [{ id: 'auto', name: 'Tự chọn theo mẫu' }, { id: 'none', name: 'Không nhạc' }],
      voices: o?.voices?.length ? o.voices : [{ id: 'auto', name: 'Theo mẫu' }, { id: 'none', name: 'Không lời đọc' }],
    };
    return c.json(out);
  });

  r.post('/rewrite', async (c) => {
    const b = await parse(c, studioRewriteSchema);
    let res: Response;
    try {
      res = await engineFetch('/api/rewrite', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ templateId: b.templateRef, content: b.content, durationS: b.durationS }) }, 150_000);
    } catch {
      throw new StudioError('Bộ dựng chưa chạy hoặc không trả lời. Xem Cài đặt › Bộ dựng.', 502);
    }
    const data = (await res.json().catch(() => null)) as { script?: string; notes?: string; error?: string } | null;
    if (!res.ok || !data?.script) throw new StudioError(data?.error ?? 'Không chia được nội dung theo mẫu.', 502);
    const out: StudioRewriteResult = { script: data.script, notes: data.notes ?? '' };
    return c.json(out);
  });

  // ?type=image: ảnh đầu vào của mẫu Flow (≤ 40 MB); mặc định clip video (≤ 4 GB)
  r.post('/uploads', async (c) => {
    const name = c.req.query('name') ?? '';
    if (c.req.query('type') === 'image') return c.json(await saveUpload(ctx.dataDir, name, c.req.raw.body, MAX_IMAGE_BYTES, IMAGE_EXTS));
    return c.json(await saveUpload(ctx.dataDir, name, c.req.raw.body));
  });

  r.get('/flow-templates', (c) => c.json(flowTemplatesStatus()));
  r.get('/viral-prompts', (c) => c.json(viralStatus()));

  r.get('/jobs', async (c) => {
    await pollStudioJobs(ctx);
    return c.json(listJobs(ctx));
  });
  r.post('/jobs', async (c) => c.json(await createJobs(ctx, await parse(c, studioJobCreateSchema), deps), 201));
  r.get('/jobs/:id', (c) => c.json(getJob(ctx, c.req.param('id'))));
  r.post('/jobs/:id/dispatch', async (c) => c.json(await redispatch(ctx, c.req.param('id'), deps)));
  r.post('/jobs/:id/revise', async (c) => c.json(await reviseJob(ctx, c.req.param('id'), (await parse(c, studioReviseSchema)).message, deps)));
  r.post('/jobs/:id/pick-idea', async (c) => c.json(await pickIdea(ctx, c.req.param('id'), await parse(c, studioPickIdeaSchema), deps)));
  r.post('/jobs/:id/cancel', (c) => c.json(cancelJob(ctx, c.req.param('id'))));
  r.delete('/jobs/:id', (c) => {
    deleteJob(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });

  r.get('/jobs/:id/video', (c) => {
    const j = getJob(ctx, c.req.param('id'));
    const type = j.outputPath ? VIDEO_TYPES[path.extname(j.outputPath).toLowerCase()] : undefined;
    const st = regularFile(j.outputPath);
    if (!j.outputPath || !st || !type) throw new StudioError('Chưa có video.', 404);
    return serveRanged(c, j.outputPath, st.size, type);
  });
  r.get('/jobs/:id/preview', (c) => {
    const row = ctx.db.prepare('SELECT preview_path FROM studio_jobs WHERE id = ?').get(c.req.param('id')) as { preview_path: string | null } | undefined;
    const st = regularFile(row?.preview_path ?? null);
    if (!row?.preview_path || !st) throw new StudioError('Chưa có ảnh xem thử.', 404);
    return serveRanged(c, row.preview_path, st.size, 'image/jpeg');
  });

  r.get('/bots', async (c) => c.json(await getStudioBots(ctx, deps)));
  r.put('/bots', async (c) => {
    const b = await parse(c, studioBotSetSchema);
    return c.json(await setStudioBot(ctx, b.kind, b.botId, deps));
  });

  // ─── Talking Head Editor: cài đặt + skill trên bot ───
  const ghostStatus = async (): Promise<GhostStatus> => {
    const skill = ensureGhostSkillLink();
    const bot = studioBotRow(ctx, 'ghost');
    const ui = bot ? await studioUi(deps).catch(() => null) : null;
    return {
      installed: fs.existsSync(path.join(ghostDir(), 'SKILL.md')), dir: ghostDir(), upstreamCommit: ghostUpstreamCommit(), skill,
      botSkillEnabled: bot ? await ghostBotSkill(ui, bot.bot_id, skill.linked, deps) : null, doctor: lastGhostDoctor(ctx),
    };
  };
  r.get('/ghost', async (c) => c.json(await ghostStatus()));
  r.post('/ghost/doctor', async (c) => {
    await runGhostDoctor(ctx);
    return c.json(await ghostStatus());
  });
  r.post('/ghost/setup', async (c) => {
    const bot = studioBotRow(ctx, 'ghost');
    if (!bot) throw new StudioError('Chưa chọn bot cho Talking Head Editor (Settings › Video bot).', 409);
    const missing = (lastGhostDoctor(ctx)?.checks ?? []).filter((x) => x.ok === false).map((x) => `${x.label}${x.detail ? ` -> ${x.detail}` : ''}`);
    try {
      const task = await dispatchAgentTask(ctx, { kind: 'studio-setup', subjectId: 'ghost-editor', botId: bot.id, note: '', message: buildGhostSetupMessage(missing) }, deps);
      if (task.status === 'error') throw new StudioError(task.error ?? 'Gửi cho bot không được.', 502);
      return c.json(task);
    } catch (e) {
      if (e instanceof AgentTaskError) throw new StudioError(e.message, 409);
      throw e;
    }
  });

  r.get('/engine', async (c) => c.json(await engineStatus()));
  r.post('/engine/restart', async (c) => {
    await restartEngine();
    return c.json(await engineStatus());
  });
  r.post('/engine/link', async (c) => {
    await ensureLumreelsMcp(ctx, deps);
    return c.json(await engineStatus());
  });

  return r;
}
