// Kho Template Video (rea-video): lưu bền vững video gốc + phân tích hình/tiếng/shot-by-shot/VIDEO.md + mẫu output.
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  VIDEO_TEMPLATE_CATEGORIES,
  VIDEO_TEMPLATE_STATUSES,
  videoTemplateCreateSchema,
  videoTemplateRemakeRecipeSchema,
  videoTemplateSampleSchema,
  videoTemplateUpdateSchema,
  type VideoTemplate,
  type VideoTemplateCategory,
  type VideoTemplateCreateInput,
  type VideoTemplateNarrativeStep,
  type VideoTemplateRemakeRecipe,
  type VideoTemplateSample,
  type VideoTemplateShot,
  type VideoTemplateStatus,
  type VideoTemplateUpdateInput,
} from '@aios/shared';
import type { ServerContext } from '../context.js';

const execFileAsync = promisify(execFile);

export class VideoTemplateError extends Error {
  constructor(message: string, public readonly status: 400 | 404 | 409 | 500 = 400) {
    super(message);
  }
}

interface Row {
  id: string;
  slug: string;
  title: string;
  category: string;
  tags_json: string;
  source_url: string | null;
  source_platform: string;
  source_video_path: string | null;
  contact_sheet_path: string | null;
  duration_sec: number | null;
  aspect_ratio: string;
  language: string;
  analysis_status: string;
  analyzer: string;
  formula_summary: string;
  visual_description: string;
  audio_description: string;
  narrative_json: string;
  shots_json: string;
  remake_recipe_json: string;
  video_md: string;
  report_md: string;
  samples_json: string;
  template_dir: string;
  error: string | null;
  created_at: string;
  updated_at: string;
}

const parseJson = <T>(raw: string | null | undefined, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

function slugify(input: string): string {
  const base = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base.length >= 2 ? base : `tpl-${crypto.randomBytes(3).toString('hex')}`;
}

function detectPlatform(url?: string | null): string {
  if (!url) return 'local';
  const u = url.toLowerCase();
  if (u.includes('tiktok.com')) return 'tiktok';
  if (u.includes('douyin.com')) return 'douyin';
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube';
  if (u.includes('instagram.com')) return 'instagram';
  if (u.includes('facebook.com') || u.includes('fb.watch')) return 'facebook';
  return 'web';
}

export function templatesRoot(ctx: ServerContext): string {
  const dir = path.join(ctx.dataDir, 'video-templates');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function toDto(row: Row): VideoTemplate {
  const hasSourceVideo = Boolean(row.source_video_path && fs.existsSync(row.source_video_path));
  const hasContactSheet = Boolean(row.contact_sheet_path && fs.existsSync(row.contact_sheet_path));
  const category = (VIDEO_TEMPLATE_CATEGORIES as readonly string[]).includes(row.category)
    ? (row.category as VideoTemplateCategory)
    : 'other';
  const analysisStatus = (VIDEO_TEMPLATE_STATUSES as readonly string[]).includes(row.analysis_status)
    ? (row.analysis_status as VideoTemplateStatus)
    : 'pending';
  const recipe = videoTemplateRemakeRecipeSchema.safeParse(parseJson(row.remake_recipe_json, {}));
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category,
    tags: parseJson<string[]>(row.tags_json, []),
    sourceUrl: row.source_url,
    sourcePlatform: row.source_platform || 'tiktok',
    sourceVideoPath: row.source_video_path,
    contactSheetPath: row.contact_sheet_path,
    durationSec: row.duration_sec,
    aspectRatio: row.aspect_ratio || '9:16',
    language: row.language || 'en',
    analysisStatus,
    analyzer: row.analyzer || 'rea-video',
    formulaSummary: row.formula_summary || '',
    visualDescription: row.visual_description || '',
    audioDescription: row.audio_description || '',
    narrative: parseJson<VideoTemplateNarrativeStep[]>(row.narrative_json, []),
    shots: parseJson<VideoTemplateShot[]>(row.shots_json, []),
    remakeRecipe: recipe.success ? recipe.data : videoTemplateRemakeRecipeSchema.parse({}),
    videoMd: row.video_md || '',
    reportMd: row.report_md || '',
    samples: parseJson<VideoTemplateSample[]>(row.samples_json, []),
    templateDir: row.template_dir,
    hasSourceVideo,
    hasContactSheet,
    sourceVideoUrl: hasSourceVideo ? `/api/video-templates/${row.id}/media/source` : null,
    contactSheetUrl: hasContactSheet ? `/api/video-templates/${row.id}/media/contact-sheet` : null,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Ghi đồng bộ VIDEO.md, report.md và template.json ra thư mục trên đĩa để mọi AI agent đọc trực tiếp không cần phân tích lại. */
export function syncTemplateFiles(tpl: VideoTemplate): void {
  if (!tpl.templateDir) return;
  fs.mkdirSync(tpl.templateDir, { recursive: true });
  const videoMd = tpl.videoMd.trim() || buildDefaultVideoMd(tpl);
  const reportMd = tpl.reportMd.trim() || buildDefaultReportMd(tpl);
  fs.writeFileSync(path.join(tpl.templateDir, 'VIDEO.md'), videoMd, 'utf8');
  fs.writeFileSync(path.join(tpl.templateDir, 'report.md'), reportMd, 'utf8');
  fs.writeFileSync(path.join(tpl.templateDir, 'template.json'), JSON.stringify(tpl, null, 2), 'utf8');
}

export function buildDefaultVideoMd(tpl: VideoTemplate): string {
  const lines: string[] = [
    '---',
    'format: VIDEO.md/1.2',
    `id: ${tpl.id}`,
    `slug: ${tpl.slug}`,
    `title: ${JSON.stringify(tpl.title)}`,
    `category: ${tpl.category}`,
    `source_url: ${JSON.stringify(tpl.sourceUrl ?? '')}`,
    `duration_sec: ${tpl.durationSec ?? 0}`,
    `aspect_ratio: ${tpl.aspectRatio}`,
    `language: ${tpl.language}`,
    `analyzer: ${tpl.analyzer}`,
    `tags: ${JSON.stringify(tpl.tags)}`,
    '---',
    '',
    `# ${tpl.title}`,
    '',
    '## Formula Summary',
    tpl.formulaSummary || '(Chưa có tóm tắt công thức)',
    '',
    '## Visual Description (Hình ảnh)',
    tpl.visualDescription || '(Chưa có mô tả hình ảnh)',
    '',
    '## Audio Description (Âm thanh / Giọng / Nhạc / SFX)',
    tpl.audioDescription || '(Chưa có mô tả âm thanh)',
    '',
  ];
  if (tpl.narrative.length) {
    lines.push('## Narrative Line', '', '| Time | Shots | Job | What it says |', '|---|---|---|---|');
    for (const step of tpl.narrative) {
      lines.push(`| ${step.time} | ${step.shots} | ${step.job} | ${step.whatItSays.replace(/\|/g, '\\|')} |`);
    }
    lines.push('');
  }
  if (tpl.shots.length) {
    lines.push('## Shot List', '', '| # | Time | Len | Job | Picture | Camera | Lighting | Overlays | Audio | Made with |', '|---|---|---|---|---|---|---|---|---|---|');
    for (const s of tpl.shots) {
      lines.push(
        `| ${s.index} | ${s.time} | ${s.durationSec}s | ${s.job} | ${s.picture.replace(/\|/g, '\\|')} | ${s.camera} | ${s.lighting || '-'} | ${s.overlays || '-'} | ${s.audio || '-'} | ${s.madeWith || '-'} |`,
      );
    }
    lines.push('');
  }
  if (tpl.remakeRecipe.requiredMaterials.length || tpl.remakeRecipe.pitfalls.length || tpl.remakeRecipe.voiceLock) {
    lines.push('## Remake Recipe (Codex + Google Flow)');
    lines.push(`- Blocks: ${tpl.remakeRecipe.blocks} × ${tpl.remakeRecipe.blockSeconds}s`);
    if (tpl.remakeRecipe.voiceLock) lines.push(`- Voice Lock: ${tpl.remakeRecipe.voiceLock}`);
    if (tpl.remakeRecipe.requiredMaterials.length) {
      lines.push('- Required Materials:');
      for (const m of tpl.remakeRecipe.requiredMaterials) lines.push(`  - ${m}`);
    }
    if (tpl.remakeRecipe.pitfalls.length) {
      lines.push('- Pitfalls to Avoid:');
      for (const p of tpl.remakeRecipe.pitfalls) lines.push(`  - ${p}`);
    }
    lines.push('');
  }
  if (tpl.samples.length) {
    lines.push('## Sample Outputs Built From This Template');
    for (const sm of tpl.samples) {
      lines.push(`- **${sm.title}** (${sm.character || 'Creator'} · ${sm.lang || tpl.language}): ${sm.finalVideoPath || sm.nosubVideoPath || ''}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function buildDefaultReportMd(tpl: VideoTemplate): string {
  return buildDefaultVideoMd(tpl);
}

async function probeVideo(filePath: string): Promise<{ durationSec: number | null; aspectRatio: string }> {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration:stream=width,height',
      '-of', 'json',
      filePath,
    ], { timeout: 15_000 });
    const parsed = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{ width?: number; height?: number }>;
    };
    const dur = parsed.format?.duration ? Math.round(Number(parsed.format.duration) * 100) / 100 : null;
    const vs = (parsed.streams ?? []).find((s) => s.width && s.height);
    let aspectRatio = '9:16';
    if (vs?.width && vs?.height) {
      const r = vs.width / vs.height;
      if (Math.abs(r - 9 / 16) < 0.08) aspectRatio = '9:16';
      else if (Math.abs(r - 16 / 9) < 0.08) aspectRatio = '16:9';
      else if (Math.abs(r - 1) < 0.08) aspectRatio = '1:1';
      else if (Math.abs(r - 4 / 5) < 0.08) aspectRatio = '4:5';
      else aspectRatio = `${vs.width}:${vs.height}`;
    }
    return { durationSec: Number.isFinite(dur) ? dur : null, aspectRatio };
  } catch {
    return { durationSec: null, aspectRatio: '9:16' };
  }
}

async function buildContactSheet(sourceVideo: string, outPath: string, durationSec: number | null): Promise<boolean> {
  try {
    const dur = durationSec && durationSec > 0 ? durationSec : 12;
    const interval = Math.max(0.5, dur / 8);
    await execFileAsync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', sourceVideo,
      '-vf', `fps=1/${interval.toFixed(2)},scale=420:-1,tile=4x2`,
      '-frames:v', '1',
      outPath,
    ], { timeout: 30_000 });
    return fs.existsSync(outPath);
  } catch {
    return false;
  }
}

export async function listVideoTemplates(
  ctx: ServerContext,
  filter: { q?: string; category?: string; status?: string; tag?: string; lang?: string } = {},
): Promise<VideoTemplate[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filter.category && filter.category !== 'all') {
    where.push('category = ?');
    params.push(filter.category);
  }
  if (filter.status && filter.status !== 'all') {
    where.push('analysis_status = ?');
    params.push(filter.status);
  }
  if (filter.lang && filter.lang !== 'all') {
    where.push('language = ?');
    params.push(filter.lang);
  }
  const sql = `SELECT * FROM video_templates ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY updated_at DESC`;
  const rows = await ctx.db.prepare(sql).all(...params) as Row[];
  let items = rows.map(toDto);
  const tagFilter = filter.tag?.trim().toLowerCase();
  if (tagFilter) {
    const wanted = tagFilter.split(',').map((s) => s.trim()).filter(Boolean);
    if (wanted.length) {
      items = items.filter((t) => wanted.every((w) => t.tags.some((tg) => tg.toLowerCase() === w)));
    }
  }
  const q = filter.q?.trim().toLowerCase();
  if (!q) return items;
  return items.filter((t) =>
    t.title.toLowerCase().includes(q)
    || t.slug.toLowerCase().includes(q)
    || t.formulaSummary.toLowerCase().includes(q)
    || t.visualDescription.toLowerCase().includes(q)
    || t.audioDescription.toLowerCase().includes(q)
    || t.tags.some((tag) => tag.toLowerCase().includes(q)),
  );
}

export async function getVideoTemplate(ctx: ServerContext, idOrSlug: string): Promise<VideoTemplate> {
  const row = await ctx.db.prepare('SELECT * FROM video_templates WHERE id = ? OR slug = ?').get(idOrSlug, idOrSlug) as Row | undefined;
  if (!row) throw new VideoTemplateError('Không tìm thấy template video.', 404);
  return toDto(row);
}

export async function createVideoTemplate(ctx: ServerContext, rawInput: unknown): Promise<VideoTemplate> {
  const parsed = videoTemplateCreateSchema.safeParse(rawInput);
  if (!parsed.success) throw new VideoTemplateError(parsed.error.issues[0]?.message || 'Dữ liệu template không hợp lệ.');
  const input: VideoTemplateCreateInput = parsed.data;

  const baseSlug = input.slug || slugify(input.title);
  let slug = baseSlug;
  let suffix = 2;
  while (await ctx.db.prepare('SELECT id FROM video_templates WHERE slug = ?').get(slug)) {
    slug = `${baseSlug}-${suffix++}`;
  }

  const id = `vt_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const dir = path.join(templatesRoot(ctx), slug);
  fs.mkdirSync(dir, { recursive: true });

  let sourceVideoPath: string | null = null;
  let contactSheetPath: string | null = null;
  let durationSec: number | null = input.durationSec ?? null;
  let aspectRatio = input.aspectRatio || '9:16';

  if (input.localSourcePath && fs.existsSync(input.localSourcePath)) {
    const dest = path.join(dir, 'source.mp4');
    fs.copyFileSync(input.localSourcePath, dest);
    sourceVideoPath = dest;
  } else if (input.sourceUrl && /^https?:\/\//i.test(input.sourceUrl) && input.autoAnalyze) {
    const dest = path.join(dir, 'source.mp4');
    try {
      await execFileAsync('yt-dlp', ['-f', 'bv*+ba/b', '--merge-output-format', 'mp4', '-o', dest, input.sourceUrl], { timeout: 90_000 });
      if (fs.existsSync(dest)) sourceVideoPath = dest;
    } catch (err) {
      ctx.log(`video-templates yt-dlp warn (${slug}): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (sourceVideoPath && (durationSec == null || !input.aspectRatio)) {
    const probed = await probeVideo(sourceVideoPath);
    if (durationSec == null) durationSec = probed.durationSec;
    if (!input.aspectRatio && probed.aspectRatio) aspectRatio = probed.aspectRatio;
  }

  if (input.contactSheetSourcePath && fs.existsSync(input.contactSheetSourcePath)) {
    const dest = path.join(dir, 'contact-sheet.jpg');
    fs.copyFileSync(input.contactSheetSourcePath, dest);
    contactSheetPath = dest;
  } else if (sourceVideoPath) {
    const dest = path.join(dir, 'contact-sheet.jpg');
    if (await buildContactSheet(sourceVideoPath, dest, durationSec)) {
      contactSheetPath = dest;
    }
  }

  const hasRichAnalysis = Boolean(
    input.formulaSummary.trim() || input.visualDescription.trim() || input.videoMd.trim() || input.shots.length,
  );
  const analysisStatus: VideoTemplateStatus = input.analysisStatus ?? (hasRichAnalysis ? 'ready' : 'pending');
  const remakeRecipe: VideoTemplateRemakeRecipe = input.remakeRecipe ?? videoTemplateRemakeRecipeSchema.parse({});

  await ctx.db.prepare(
    `INSERT INTO video_templates (
      id, slug, title, category, tags_json, source_url, source_platform, source_video_path, contact_sheet_path,
      duration_sec, aspect_ratio, language, analysis_status, analyzer,
      formula_summary, visual_description, audio_description, narrative_json, shots_json, remake_recipe_json,
      video_md, report_md, samples_json, template_dir, error, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    slug,
    input.title,
    input.category,
    JSON.stringify(input.tags),
    input.sourceUrl || null,
    input.sourcePlatform || detectPlatform(input.sourceUrl),
    sourceVideoPath,
    contactSheetPath,
    durationSec,
    aspectRatio,
    input.language,
    analysisStatus,
    input.analyzer,
    input.formulaSummary,
    input.visualDescription,
    input.audioDescription,
    JSON.stringify(input.narrative),
    JSON.stringify(input.shots),
    JSON.stringify(remakeRecipe),
    input.videoMd,
    input.reportMd,
    JSON.stringify(input.samples),
    dir,
    null,
    now,
    now,
  );

  let tpl = await getVideoTemplate(ctx, id);
  if (!tpl.videoMd.trim() || !tpl.reportMd.trim()) {
    const genMd = buildDefaultVideoMd(tpl);
    await ctx.db.prepare('UPDATE video_templates SET video_md = ?, report_md = ? WHERE id = ?').run(
      tpl.videoMd.trim() || genMd,
      tpl.reportMd.trim() || genMd,
      id,
    );
    tpl = await getVideoTemplate(ctx, id);
  }
  syncTemplateFiles(tpl);

  if (input.autoAnalyze && tpl.hasSourceVideo) {
    tpl = await analyzeVideoTemplate(ctx, id);
  }
  return tpl;
}

export async function updateVideoTemplate(ctx: ServerContext, idOrSlug: string, rawPatch: unknown): Promise<VideoTemplate> {
  const existing = await getVideoTemplate(ctx, idOrSlug);
  const parsed = videoTemplateUpdateSchema.safeParse(rawPatch);
  if (!parsed.success) throw new VideoTemplateError(parsed.error.issues[0]?.message || 'Dữ liệu cập nhật không hợp lệ.');
  const p: VideoTemplateUpdateInput = parsed.data;
  const now = new Date().toISOString();

  await ctx.db.prepare(
    `UPDATE video_templates SET
      title = ?, category = ?, tags_json = ?, source_url = ?, source_platform = ?,
      duration_sec = ?, aspect_ratio = ?, language = ?, analysis_status = ?, analyzer = ?,
      formula_summary = ?, visual_description = ?, audio_description = ?,
      narrative_json = ?, shots_json = ?, remake_recipe_json = ?,
      video_md = ?, report_md = ?, samples_json = ?, error = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    p.title ?? existing.title,
    p.category ?? existing.category,
    JSON.stringify(p.tags ?? existing.tags),
    p.sourceUrl !== undefined ? p.sourceUrl : existing.sourceUrl,
    p.sourcePlatform ?? existing.sourcePlatform,
    p.durationSec !== undefined ? p.durationSec : existing.durationSec,
    p.aspectRatio ?? existing.aspectRatio,
    p.language ?? existing.language,
    p.analysisStatus ?? existing.analysisStatus,
    p.analyzer ?? existing.analyzer,
    p.formulaSummary ?? existing.formulaSummary,
    p.visualDescription ?? existing.visualDescription,
    p.audioDescription ?? existing.audioDescription,
    JSON.stringify(p.narrative ?? existing.narrative),
    JSON.stringify(p.shots ?? existing.shots),
    JSON.stringify(p.remakeRecipe ?? existing.remakeRecipe),
    p.videoMd ?? existing.videoMd,
    p.reportMd ?? existing.reportMd,
    JSON.stringify(p.samples ?? existing.samples),
    p.error !== undefined ? p.error : existing.error,
    now,
    existing.id,
  );

  const updated = await getVideoTemplate(ctx, existing.id);
  syncTemplateFiles(updated);
  return updated;
}

export async function addTemplateSample(ctx: ServerContext, idOrSlug: string, rawSample: unknown): Promise<VideoTemplate> {
  const existing = await getVideoTemplate(ctx, idOrSlug);
  const parsed = videoTemplateSampleSchema.safeParse(rawSample);
  if (!parsed.success) throw new VideoTemplateError(parsed.error.issues[0]?.message || 'Mẫu video không hợp lệ.');
  const sample = parsed.data;
  const samples = [...existing.samples.filter((s) => s.id !== sample.id), { ...sample, createdAt: sample.createdAt || new Date().toISOString() }];
  return updateVideoTemplate(ctx, existing.id, { samples });
}

export async function deleteVideoTemplate(ctx: ServerContext, idOrSlug: string): Promise<void> {
  const existing = await getVideoTemplate(ctx, idOrSlug);
  await ctx.db.prepare('DELETE FROM video_templates WHERE id = ?').run(existing.id);
  if (existing.templateDir && existing.templateDir.startsWith(templatesRoot(ctx)) && fs.existsSync(existing.templateDir)) {
    fs.rmSync(existing.templateDir, { recursive: true, force: true });
  }
}

/** Chạy rea-video decompose trên video gốc của template và nạp kết quả VIDEO.md + breakdown.json vào kho. */
export async function analyzeVideoTemplate(ctx: ServerContext, idOrSlug: string): Promise<VideoTemplate> {
  const tpl = await getVideoTemplate(ctx, idOrSlug);
  let sourceVideoPath = tpl.sourceVideoPath;
  const dir = tpl.templateDir || path.join(templatesRoot(ctx), tpl.slug);
  fs.mkdirSync(dir, { recursive: true });

  await updateVideoTemplate(ctx, tpl.id, { analysisStatus: 'analyzing', error: null });

  try {
    if ((!sourceVideoPath || !fs.existsSync(sourceVideoPath)) && tpl.sourceUrl && /^https?:\/\//i.test(tpl.sourceUrl)) {
      const dest = path.join(dir, 'source.mp4');
      await execFileAsync('yt-dlp', ['-f', 'bv*+ba/b', '--merge-output-format', 'mp4', '-o', dest, tpl.sourceUrl], { timeout: 90_000 });
      if (fs.existsSync(dest)) {
        sourceVideoPath = dest;
        const probed = await probeVideo(dest);
        const csPath = path.join(dir, 'contact-sheet.jpg');
        const hasCs = await buildContactSheet(dest, csPath, probed.durationSec);
        await ctx.db.prepare(
          'UPDATE video_templates SET source_video_path = ?, contact_sheet_path = ?, duration_sec = ?, aspect_ratio = ?, updated_at = ? WHERE id = ?',
        ).run(dest, hasCs ? csPath : tpl.contactSheetPath, probed.durationSec ?? tpl.durationSec, probed.aspectRatio || tpl.aspectRatio, new Date().toISOString(), tpl.id);
      }
    }

    if (!sourceVideoPath || !fs.existsSync(sourceVideoPath)) {
      throw new VideoTemplateError('Chưa có file video gốc (source.mp4) để phân tích.');
    }

    const reaDir = path.join(dir, 'rea');
    fs.mkdirSync(reaDir, { recursive: true });
    let ranReaVideo = false;
    try {
      await execFileAsync('rea-video', [
        'decompose',
        sourceVideoPath,
        '-o', reaDir,
        '--no-vlm',
        '--no-ocr',
        '--no-asr',
        '--no-stems',
        '--lang', 'en',
      ], { timeout: 120_000 });
      ranReaVideo = true;
    } catch (err) {
      ctx.log(`rea-video decompose fallback (${tpl.slug}): ${err instanceof Error ? err.message : String(err)}`);
    }

    let videoMd = tpl.videoMd;
    let reportMd = tpl.reportMd;
    let shots = tpl.shots;
    let formulaSummary = tpl.formulaSummary;
    let visualDescription = tpl.visualDescription;
    let audioDescription = tpl.audioDescription;

    if (ranReaVideo) {
      const reaVideoMd = path.join(reaDir, 'VIDEO.md');
      if (fs.existsSync(reaVideoMd) && !videoMd.trim()) {
        videoMd = fs.readFileSync(reaVideoMd, 'utf8');
      }
      const reaReportMd = path.join(reaDir, 'report.md');
      if (fs.existsSync(reaReportMd) && !reportMd.trim()) {
        reportMd = fs.readFileSync(reaReportMd, 'utf8');
      }
      const breakdownFile = path.join(reaDir, 'breakdown.json');
      if (fs.existsSync(breakdownFile)) {
        const bd = parseJson<{
          shots?: Array<{
            id?: number;
            start?: number;
            end?: number;
            duration?: number;
            category?: string;
            confidence?: number;
            camera?: { motion?: string };
            first_frame?: string;
          }>;
          audio?: { has_audio?: boolean; duration?: number; loudness_lufs?: number };
        }>(fs.readFileSync(breakdownFile, 'utf8'), {});
        if (!shots.length && Array.isArray(bd.shots) && bd.shots.length) {
          shots = bd.shots.map((s, idx) => ({
            index: s.id ?? idx + 1,
            time: `${(s.start ?? 0).toFixed(1)}s–${(s.end ?? 0).toFixed(1)}s`,
            durationSec: Math.round(((s.duration ?? ((s.end ?? 0) - (s.start ?? 0))) || 0) * 10) / 10,
            job: idx === 0 ? 'grab attention' : idx === bd.shots!.length - 1 ? 'call to action' : 'show evidence',
            picture: `Shot #${idx + 1} (tự động cắt bởi rea-video — cần bổ sung mô tả nội dung chi tiết nếu cần).`,
            camera: s.camera?.motion || 'handheld / static',
            lighting: 'natural',
            overlays: '',
            madeWith: s.category ? `${s.category}${s.confidence ? ` (${Math.round(s.confidence * 100)}%)` : ''}` : 'live / inferred',
            material: '',
            audio: '',
            remakePrompt: '',
            frameFile: s.first_frame ? path.relative(dir, path.resolve(reaDir, s.first_frame)) : undefined,
          }));
        }
        if (!formulaSummary.trim()) {
          formulaSummary = `Video dài ${tpl.durationSec ?? '?'}s gồm ${shots.length} shot đã được rea-video tách khung & phân tích tự động.`;
        }
        if (!visualDescription.trim()) {
          visualDescription = `Phân tích hình ảnh tự động bởi rea-video: ${shots.length} shot, tỷ lệ ${tpl.aspectRatio}.`;
        }
        if (!audioDescription.trim() && bd.audio) {
          audioDescription = bd.audio.has_audio
            ? `Có âm thanh (${bd.audio.loudness_lufs ? `${bd.audio.loudness_lufs.toFixed(1)} LUFS` : 'audio gốc'}).`
            : 'Video không có track âm thanh.';
        }
      }
    }

    return await updateVideoTemplate(ctx, tpl.id, {
      analysisStatus: 'ready',
      analyzer: ranReaVideo ? 'rea-video' : tpl.analyzer,
      formulaSummary,
      visualDescription,
      audioDescription,
      shots,
      videoMd,
      reportMd,
      error: null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await updateVideoTemplate(ctx, tpl.id, { analysisStatus: 'failed', error: msg });
    throw err;
  }
}

export function resolveTemplateMediaFile(tpl: VideoTemplate, kind: string, sub?: string): string | null {
  if (kind === 'source') {
    return tpl.sourceVideoPath && fs.existsSync(tpl.sourceVideoPath) ? tpl.sourceVideoPath : null;
  }
  if (kind === 'contact-sheet') {
    return tpl.contactSheetPath && fs.existsSync(tpl.contactSheetPath) ? tpl.contactSheetPath : null;
  }
  if (kind === 'shot' && sub) {
    const safe = path.normalize(sub).replace(/^(\.\.(\/|\\|$))+/, '');
    const candidate = path.join(tpl.templateDir, safe);
    if (candidate.startsWith(tpl.templateDir) && fs.existsSync(candidate)) return candidate;
    const alt = path.join(tpl.templateDir, 'shots', path.basename(safe));
    if (fs.existsSync(alt)) return alt;
  }
  if (kind === 'sample' && sub) {
    const [sampleId, fileType] = sub.split('/');
    const sample = tpl.samples.find((s) => s.id === sampleId);
    if (!sample) return null;
    const chosen =
      fileType === 'final' ? sample.finalVideoPath
        : fileType === 'nosub' ? sample.nosubVideoPath
          : fileType === 'qc' ? sample.qcImagePath
            : null;
    return chosen && fs.existsSync(chosen) ? chosen : null;
  }
  return null;
}
