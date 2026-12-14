// Công cụ MCP "aios" cho bot Storyboard Video: đọc việc, ghi kịch bản, vẽ tờ, tạo clip Flow, chờ, nhận xét, dựng.
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { STORYBOARD_CLIP_MAX_SEC, STORYBOARD_MAX_CAST_PER_CLIP, STORYBOARD_SYLLABLES_PER_SEC, type StoryboardJob } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { findCast } from '../cast/service.js';
import { storyboardSkillDir } from './bot.js';
import { approveClip, approveScript, captionsJob, createJob, drawClips, generateClip, getJob, listJobs, renderJob, report, saveDoc, sbRoot } from './service.js';
import { storyboardBriefSchema } from '@aios/shared';
import { seqMap } from "../lib/seq.js";

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, a: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

const jobId = z.string().regex(/^sb_[0-9a-f]{12}$/);
const clipId = z.string().regex(/^C\d{1,2}$/);
const WAIT_MS = 40_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Bản cho bot: đường dẫn file thay cho url. */
function botView(j: StoryboardJob) {
  return {
    id: j.id, title: j.title, step: j.step, scriptApproved: !!j.scriptApprovedAt, storyboardApproved: !!j.storyboardApprovedAt, error: j.error,
    timings: j.timings, estimatedCredits: j.estimatedCredits,
    clips: j.clips.map((c) => ({
      clipId: c.clipId, sheetStatus: c.sheetStatus, sheetPath: c.sheetPath, sheetError: c.sheetError, approved: !!c.approvedAt,
      genStatus: c.genStatus, videoPath: c.videoPath, genError: c.genError, verdict: c.verdict, botNote: c.botNote, fixes: c.fixes,
      check: c.check ? { ...c.check, frames: c.check.frames.map(localPath), firstFrame: c.check.firstFrame ? localPath(c.check.firstFrame) : null } : null,
    })),
    finalPath: j.finalPath, captionedPath: j.captionedPath,
  };
}
/** url /api/storyboard/jobs/:id/file?path=… → đường dẫn trên máy. */
function localPath(u: string): string {
  const m = /[?&]path=([^&]+)/.exec(u);
  return m ? decodeURIComponent(m[1]!) : u;
}

/** kinh-nghiem.md nằm ở data/storyboard/; lần đầu chép từ skill/kinh-nghiem.md. */
function lessonsFile(ctx: ServerContext): string {
  const dest = path.join(sbRoot(ctx), 'kinh-nghiem.md');
  try {
    if (!fs.existsSync(dest)) {
      const seed = path.join(storyboardSkillDir(), 'kinh-nghiem.md');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      if (fs.existsSync(seed)) fs.copyFileSync(seed, dest);
    }
  } catch { /* bot tự tạo khi cần */ }
  return dest;
}

async function templates(ctx: ServerContext) {
  const rows = (await ctx.db.prepare('SELECT id FROM storyboard_jobs WHERE is_template = 1 ORDER BY created_at, rowid LIMIT 3').all()) as Array<{ id: string }>;
  return await seqMap(rows, async (r) => {
        const j = await getJob(ctx, r.id);
        return { id: j.id, title: j.title, doc: j.doc, sheets: j.clips.map((c) => ({ clipId: c.clipId, path: c.sheetPath })), videos: j.clips.map((c) => ({ clipId: c.clipId, path: c.videoPath })), finalPath: j.finalPath };
      });
}

async function castEntries(ctx: ServerContext, ids: string[]) {
  const out: unknown[] = [];
  for (const id of ids) {
    try {
      const c = await findCast(ctx, id);
      out.push({ id: c.id, name: c.name, imagePath: c.imagePath, look: c.look, voiceBase: c.voiceBase, voiceStyle: c.voiceStyle || null,
        angles: c.images.filter((i) => i.status === 'approved' && i.path && i.role !== 'front').map((i) => ({ role: i.role, outfit: i.outfit || undefined, path: i.path })) });
    } catch { /* nhân vật đã xoá */ }
  }
  return out;
}

export const STORYBOARD_TOOLS: Tool[] = [
  tool('storyboard_job_get',
    'Storyboard Video: đọc việc mã sb_…: brief, kịch bản (doc) + mốc giây + trần âm tiết từng clip, trạng thái tờ/clip/kiểm (kèm đường dẫn khung ảnh để Read), việc mẫu (kịch bản + tờ storyboard + phim để học theo), đường dẫn skill storyboard-video + kinh-nghiem.md, nhân vật trong Thư viện của brief (ảnh, look, giọng) và giới hạn. Gọi đầu tiên khi nhận việc.',
    z.object({ jobId }),
    async (ctx, a) => {
      const j = await getJob(ctx, a.jobId);
      const dir = storyboardSkillDir();
      return {
        ...botView(j), brief: j.brief, doc: j.doc, isTemplate: j.isTemplate,
        templates: (await templates(ctx)).filter((t) => t.id !== j.id),
        skill: { dir, files: [path.join(dir, 'SKILL.md'), lessonsFile(ctx)] },
        cast: await castEntries(ctx, j.brief.castIds),
        limits: { syllablesPerSec: STORYBOARD_SYLLABLES_PER_SEC, maxClipSec: STORYBOARD_CLIP_MAX_SEC, maxCastPerClip: STORYBOARD_MAX_CAST_PER_CLIP },
      };
    }),

  tool('storyboard_save',
    'Storyboard Video: ghi kịch bản + storyboard (doc: style, locations, cast, clips[shots]) cho việc sb_…. Chỉ khi storyboard chưa được duyệt. Trả mốc giây từng clip và cảnh báo clip quá trần âm tiết: sửa tới khi hết cảnh báo.',
    z.object({ jobId, doc: z.unknown() }),
    async (ctx, a) => {
      const { job, warnings } = await saveDoc(ctx, a.jobId, a.doc);
      return { ok: true, timings: job.timings, warnings, estimatedCredits: job.estimatedCredits, next: 'Gửi anh Hoàng kịch bản trong chat (từng clip: cảnh · lời · hình), chờ anh trả lời đồng ý rồi mới storyboard_approve {what:"script"}.' };
    }),

  tool('storyboard_draw',
    'Storyboard Video: nhờ AIOS vẽ (lại) tờ storyboard bằng Codex cho clipIds (mặc định mọi clip chưa có tờ), chỉ sau khi kịch bản được duyệt (storyboard_approve script). note = chỉnh sửa cho lần vẽ lại. Chạy nền, dùng storyboard_wait để chờ. Vẽ lại sẽ bỏ duyệt clip đó.',
    z.object({ jobId, clipIds: z.array(clipId).max(8).optional(), note: z.string().trim().max(600).optional() }),
    async (ctx, a) => botView(await drawClips(ctx, a.jobId, a.clipIds, a.note))),

  tool('storyboard_generate',
    'Storyboard Video: tạo MỘT clip trên Google Flow (Omni 1.2 Flash, tốn credit thật). AIOS TỪ CHỐI nếu anh Hoàng chưa duyệt (storyboard_approve) storyboard và tờ của clip đó, hoặc clip đang chạy/đã có video. Không tự tạo lại clip lỗi: hỏi chủ trước. Chạy nền, dùng storyboard_wait.',
    z.object({ jobId, clipId }),
    async (ctx, a) => botView(await generateClip(ctx, a.jobId, a.clipId))),

  tool('storyboard_wait',
    'Storyboard Video: chờ tối đa ~40 s tới khi tờ vẽ xong / clip Flow xong (và tự kiểm xong) rồi trả trạng thái; còn đang chạy thì gọi lại. Khi clip xong có check (cú cắt, lời nghe được, lỗi tự dò, khung ảnh để Read).',
    z.object({ jobId, clipId: clipId.optional() }),
    async (ctx, a) => {
      const pending = async () => {
        const j = await getJob(ctx, a.jobId);
        const cs = a.clipId ? j.clips.filter((c) => c.clipId === a.clipId) : j.clips;
        return cs.some((c) => c.sheetStatus === 'drawing' || c.genStatus === 'queued' || c.genStatus === 'running' || (c.genStatus === 'done' && !c.check && !c.genError));
      };
      const end = Date.now() + WAIT_MS;
      while (await pending() && Date.now() < end) await sleep(2000);
      return { ...botView(await getJob(ctx, a.jobId)), stillRunning: await pending() };
    }),

  tool('storyboard_report',
    'Storyboard Video: ghi nhận xét sau khi Read khung ảnh của clip: verdict ok | fix | redo, note, issues (lỗi hình: tờ giấy/ô chữ lạ… kind "visual", from/to giây) và fixes đề xuất (endAfter, cover, crops) áp lúc dựng, không tốn credit.',
    z.object({
      jobId, clipId, verdict: z.enum(['ok', 'fix', 'redo']), note: z.string().trim().max(2000),
      issues: z.array(z.object({ kind: z.string().max(30).default('visual'), text: z.string().max(400), from: z.number().optional(), to: z.number().optional(), fix: z.record(z.string(), z.unknown()).optional() })).max(10).optional(),
      fixes: z.object({
        endAfter: z.string().max(40).nullable().optional(),
        cover: z.object({ from: z.number().min(0), to: z.number().min(0), takeFrom: z.number().min(0), zoom: z.number().min(1).max(2).default(1.2) }).nullable().optional(),
        crops: z.array(z.object({ from: z.number().min(0), to: z.number().min(0), keep: z.number().min(0.5).max(0.99) })).max(6).optional(),
      }).optional(),
    }),
    async (ctx, a) => botView(await report(ctx, a.jobId, { clipId: a.clipId, verdict: a.verdict, note: a.note, issues: a.issues as never, fixes: a.fixes as never }))),

  tool('storyboard_render',
    'Storyboard Video: dựng phim từ các clip đã có video (cắt theo fixes, chữ vàng, -14 LUFS) → final.mp4. Chạy nền vài phút; xem finalPath qua storyboard_job_get. Sau đó đề xuất chữ phụ đề trong chat, anh Hoàng đồng ý thì storyboard_captions.',
    z.object({ jobId }),
    async (ctx, a) => ({ ...botView(await renderJob(ctx, a.jobId)), note: 'Đang dựng ở nền; gọi storyboard_job_get sau 1–3 phút để lấy finalPath.' })),

  tool('storyboard_list',
    'Storyboard Video: danh sách việc sb_… (mới nhất trước, việc mẫu đánh dấu isTemplate). Dùng khi anh Hoàng nhắc tới một video cũ.',
    z.object({}),
    async (ctx) => ({ jobs: await listJobs(ctx) })),

  tool('storyboard_create',
    'Storyboard Video: tạo việc mới khi anh Hoàng giao video trong chat. brief: title (bắt buộc), brand (vd "son-toan-cau"), topic, pillar, length "2x15" | "3x15+7" | "4x15", castIds (id Thư viện nhân vật, vd chị Oanh ch_962c9dfa114d, chú Tư ch_55d9b45e8990), modelVideo {title,url,file}, notes, templateJobId (mặc định việc mẫu đầu tiên). Trả jobId; rồi storyboard_job_get và làm theo skill storyboard-video.',
    z.object({ brief: storyboardBriefSchema }),
    async (ctx, a) => {
      const j = await createJob(ctx, a.brief, {}, { dispatch: false });
      return { jobId: j.id, title: j.title, step: j.step, next: 'Gọi storyboard_job_get {jobId} rồi viết kịch bản.' };
    }),

  tool('storyboard_approve',
    'Storyboard Video: ghi lại việc anh Hoàng ĐÃ ĐỒNG Ý trong chat. CHỈ gọi khi tin nhắn mới nhất của anh Hoàng nói rõ đồng ý đúng phần đó (vd "ok kịch bản", "duyệt C1 C2", "tạo đi"); im lặng, câu hỏi hay góp ý KHÔNG phải đồng ý. ownerQuote = chép nguyên văn câu anh Hoàng. what "script": khoá kịch bản, AIOS tự vẽ mọi tờ storyboard (storyboard_wait rồi gửi ảnh cho anh xem). what "clips": duyệt tờ storyboard của clipIds (mặc định mọi clip đã vẽ xong); duyệt đủ thì mới storyboard_generate được.',
    z.object({ jobId, what: z.enum(['script', 'clips']), clipIds: z.array(clipId).max(8).optional(), ownerQuote: z.string().trim().min(2).max(500) }),
    async (ctx, a) => {
      ctx.log(`[storyboard] ${a.jobId} duyệt ${a.what}${a.clipIds?.length ? ` ${a.clipIds.join(',')}` : ''} theo lời anh Hoàng: "${a.ownerQuote}"`);
      if (a.what === 'script') return botView(await approveScript(ctx, a.jobId));
      const j = await getJob(ctx, a.jobId);
      const ids = a.clipIds?.length ? a.clipIds : j.clips.filter((c) => c.sheetStatus === 'done' && !c.approvedAt).map((c) => c.clipId);
      let last = j;
      for (const id of ids) last = await approveClip(ctx, a.jobId, id);
      return botView(last);
    }),

  tool('storyboard_captions',
    'Storyboard Video: đốt phụ đề vào phim đã dựng (finalPath) với chữ anh Hoàng đã đồng ý (đã sửa chỗ máy nghe sai). style bold | highlight | reveal | clean | boxed (mặc định bold), color #RRGGBB tuỳ chọn. Vài phút; trả captionedPath. Gửi file cho anh bằng attach_file.',
    z.object({ jobId, text: z.string().trim().min(1).max(5000), style: z.enum(['bold', 'highlight', 'reveal', 'clean', 'boxed']).default('bold'), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() }),
    async (ctx, a) => botView(await captionsJob(ctx, a.jobId, { text: a.text, style: a.style, color: a.color }))),
];
