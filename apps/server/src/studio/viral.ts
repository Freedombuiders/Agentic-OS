// Mẫu Viral Shorts (kind "viral"): 389 "ULTRA MASTER PROMPT" video viral ngắn lấy từ mục "Prompt Video Shot" của bộ mã Kho Chatbot.
// Dữ liệu ở data/viral-prompts (không có trong git: nội dung mua, chỉ dùng nội bộ), nhập bằng `npm run viral:prompts`
// (scripts/viral-prompts.mjs). Bot GenBot đóng vai master prompt: 10 ý tưởng → chủ chọn → gói sản xuất (prompt ảnh/video,
// tiêu đề, caption) → ảnh và video bằng MCP "flow" → ghép MP4 → Kho nội dung.
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  VIRAL_ENGINES, VIRAL_TEMPLATE_CATEGORIES, type StudioCategory, type StudioJob, type StudioTemplate, type StudioTemplateDetail, type ViralPromptsStatus,
} from '@aios/shared';
import { ROOT } from '../env.js';

const entrySchema = z.object({
  id: z.string().regex(/^vp\d{3,4}$/), code: z.string().min(1).max(12), productId: z.string().max(80).default(''),
  title: z.string().min(1).max(300), category: z.enum(VIRAL_TEMPLATE_CATEGORIES).catch('mixed'),
  headline: z.string().max(300).default(''), engine: z.enum(VIRAL_ENGINES).catch('other'), aspect: z.enum(['9:16', '16:9']).catch('9:16'),
  seconds: z.number().int().min(3).max(120).catch(15), chars: z.number().int().min(0), ideas: z.boolean().default(false),
  cover: z.string().max(40).default(''),
});
export type ViralTemplate = z.infer<typeof entrySchema>;

let dir = process.env.AIOS_VIRAL_PROMPTS_DIR || path.join(ROOT, 'data', 'viral-prompts');
export const viralDir = (): string => dir;
/** Test seam. */
export function _setViralDirForTests(d: string | null): void {
  dir = d ?? (process.env.AIOS_VIRAL_PROMPTS_DIR || path.join(ROOT, 'data', 'viral-prompts'));
  cache = null;
}

export const viralProjectDir = (dataDir: string, jobId: string): string => path.join(dataDir, 'studio', 'viral', jobId);

const stamp = (f: string) => {
  try {
    const s = fs.statSync(f);
    return `${s.mtimeMs}:${s.size}`;
  } catch {
    return '';
  }
};

let cache: { stamp: string; list: ViralTemplate[]; importedAt: string | null; source: string | null } | null = null;
function load() {
  const file = path.join(dir, 'catalog.json');
  const s = stamp(file);
  if (cache?.stamp === s) return cache;
  let raw: { templates?: unknown[]; importedAt?: string; source?: string } = {};
  try {
    if (s) raw = JSON.parse(fs.readFileSync(file, 'utf8')) as typeof raw;
  } catch (e) {
    console.warn(`[viral] catalog.json không đọc được: ${(e as Error).message}`);
  }
  const list: ViralTemplate[] = [];
  for (const r of raw.templates ?? []) {
    const p = entrySchema.safeParse(r);
    if (p.success) list.push(p.data);
    else console.warn(`[viral] bỏ qua ${(r as { id?: string })?.id ?? '?'}: ${p.error.issues[0]?.message}`);
  }
  cache = { stamp: s, list, importedAt: typeof raw.importedAt === 'string' ? raw.importedAt : null, source: typeof raw.source === 'string' ? raw.source : null };
  return cache;
}

export const viralTemplates = (): ViralTemplate[] => load().list;
export const findViral = (ref: string): ViralTemplate | null =>
  viralTemplates().find((t) => t.id === ref || t.code.toLowerCase() === ref.toLowerCase()) ?? null;

export const viralPromptPath = (t: ViralTemplate): string => path.join(dir, 'prompts', `${t.id}.md`);
export function viralPrompt(t: ViralTemplate): string | null {
  try {
    return fs.readFileSync(viralPromptPath(t), 'utf8');
  } catch {
    return null;
  }
}

const SAFE_COVER = /^vp\d{3,4}\.(webp|jpg|jpeg|png)$/;
export function viralThumb(ref: string): { file: string; type: string } | null {
  const t = findViral(ref);
  if (!t || !SAFE_COVER.test(t.cover)) return null;
  const f = path.join(dir, 'covers', t.cover);
  if (!fs.existsSync(f)) return null;
  const ext = path.extname(f).slice(1);
  return { file: f, type: ext === 'webp' ? 'image/webp' : ext === 'png' ? 'image/png' : 'image/jpeg' };
}

export const ENGINE_LABEL: Record<ViralTemplate['engine'], string> = {
  seedance: 'Seedance', kling: 'Kling', veo: 'Veo', sora: 'Sora', grok: 'Grok', hailuo: 'Hailuo', other: 'không ghi model',
};

const STEPS = (t: ViralTemplate) => [
  t.ideas ? 'Bot đóng vai master prompt, đề xuất 10 ý tưởng' : 'Bot đóng vai master prompt, đề xuất ý tưởng theo ngách',
  'Anh chọn ý tưởng (hoặc bot tự chọn)',
  'Bot viết gói sản xuất: prompt ảnh, prompt video từng cảnh, lời thoại, tiêu đề, caption, hashtag',
  'Ảnh bằng Google Flow (Nano Banana 3, 0 credit), anh duyệt',
  'Video bằng Google Flow (tốn credit), ghép MP4, ghi vào Kho nội dung',
];

export function viralStudioTemplates(): StudioTemplate[] {
  return viralTemplates().map((t) => ({
    kind: 'viral', ref: t.id, name: t.title,
    blurb: `${t.ideas ? '10 ý tưởng → chọn → ' : ''}ảnh + video ${t.aspect}, khoảng ${t.seconds} giây.${t.engine === 'other' ? '' : ` Prompt gốc viết cho ${ENGINE_LABEL[t.engine]}.`}`,
    category: `viral-${t.category}` as StudioCategory, genre: t.headline, technique: [], difficulty: null, narration: false,
    thumbUrl: `/api/studio/thumb?kind=viral&ref=${t.id}`, previewUrl: null,
    skill: `master prompt ${t.code} → MCP flow › flow_generate`, ready: true,
    viral: { code: t.code, engine: t.engine, aspect: t.aspect, headline: t.headline, chars: t.chars, ideas: t.ideas },
  }));
}

/** Kế hoạch chạy cho bot (không kèm nguyên văn prompt: prompt lấy riêng, dài tới ~80 nghìn ký tự). */
export function viralPlanMarkdown(t: ViralTemplate): string {
  const eng = ENGINE_LABEL[t.engine];
  return [
    `# ${t.code} · ${t.title}`, '',
    `Master prompt gốc: "${t.headline}" (tiếng Anh, ${Math.round(t.chars / 1000)} nghìn ký tự, ${t.engine === 'other' ? 'không ghi model' : `viết cho ${eng}`}, khung ${t.aspect}, khoảng ${t.seconds} giây, nhắm khán giả Mỹ).`,
    `File: ${viralPromptPath(t)}`, '',
    '## Các bước', ...STEPS(t).map((s, i) => `${i + 1}. ${s}`), '',
    '## Cách chạy',
    '- Đọc TOÀN BỘ master prompt rồi đóng vai đúng như nó mô tả, làm đúng quy trình và định dạng đầu ra của nó. Các luật về phong cách ảnh/video, giữ nhân vật nhất quán, cấm chữ trên ảnh… giữ nguyên.',
    '- Chỉ thay những gì việc yêu cầu: chủ đề/hướng = job.content; ngôn ngữ = job.lang ("en": giữ tiếng Anh và khán giả Mỹ như prompt; "vi": lời thoại, chữ trên hình, tiêu đề, caption bằng tiếng Việt, bối cảnh và nhân vật hợp khán giả Việt nếu ý tưởng không cần bối cảnh Mỹ); khung = job.ratio; thời lượng = job.durationS; brand = mcp__aios__video_context nếu việc có brandId.',
    '- Prompt bảo "hỏi tôi" / "chờ tôi chọn" ở bước ý tưởng: làm theo job.ideaPick (ask = gửi danh sách vào AIOS rồi chờ anh chọn; auto = tự chọn ý mạnh nhất). Các câu hỏi khác của prompt: tự quyết theo nội dung việc, không hỏi lại.',
    `- Prompt ${t.engine === 'other' ? 'có thể viết cho model khác' : `viết cho ${eng}`}: khi gọi Flow, giữ mô tả cảnh, chuyển động máy, ánh sáng, âm thanh, lời thoại; bỏ cú pháp riêng của model khác (tham số dạng --x, tên model, @tham chiếu, khối JSON cấu hình). Mỗi clip Flow tối đa 15 giây: cảnh dài hơn thì chia thành nhiều clip nối nhau (clip sau dùng khung cuối clip trước làm first_frame).`,
    '- Ảnh: mcp__flow__flow_generate type "image", bỏ trống model (Flow tự dùng Nano Banana mới nhất, hiện là Nano Banana 3; 0 credit). Video: type "video", model "Omni 1.2 Flash", first_frame = ảnh đã duyệt (~3 credit/giây). Gom các cảnh cùng loại vào MỘT lần flow_generate; chờ bằng flow_wait.',
    '- Ghi gói sản xuất (ý tưởng đã chọn, prompt ảnh, prompt video từng cảnh, lời thoại, tiêu đề, caption, hashtag) vào <projectDir>/package.md trước khi tạo ảnh.',
  ].join('\n');
}

export function viralTemplateDetail(ref: string): StudioTemplateDetail | null {
  const t = findViral(ref);
  const st = t ? viralStudioTemplates().find((x) => x.ref === t.id) : null;
  if (!t || !st) return null;
  return { template: st, guidance: viralPlanMarkdown(t), summary: st.blurb, fits: STEPS(t), slots: [], durationS: t.seconds };
}

/** Mẫu cho bot (MCP). withPrompt: kèm nguyên văn master prompt. */
export function viralTemplateForBot(ref: string, withPrompt: boolean) {
  const t = findViral(ref);
  if (!t) return null;
  const prompt = withPrompt ? viralPrompt(t) : null;
  return {
    id: t.id, code: t.code, title: t.title, headline: t.headline, category: t.category, engine: t.engine, aspect: t.aspect, seconds: t.seconds,
    ideas: t.ideas, promptPath: viralPromptPath(t), plan: viralPlanMarkdown(t),
    ...(withPrompt ? { prompt: prompt ?? '(không đọc được file prompt: chạy lại npm run viral:prompts)' } : {}),
  };
}

/** Câu "Anh chọn ý tưởng" gửi vào luồng bot. */
export function viralPickMessage(job: StudioJob, index: number, note: string): string {
  const idea = job.ideas[index - 1] ?? '';
  return [
    `Anh Hoàng chọn ý tưởng số ${index} cho việc ${job.id}${idea ? `: ${idea}` : ''}.`,
    ...(note.trim() ? [`Dặn thêm: ${note.trim()}`] : []),
    '',
    'Làm tiếp theo master prompt: studio_job_update {id, status:"working", note:"đang viết gói sản xuất"} → gói sản xuất (ghi <projectDir>/package.md) → tạo ảnh bằng Flow → studio_job_update {status:"review", note: đường dẫn các ảnh} và hỏi anh duyệt ảnh trước khi tạo video.',
  ].join('\n');
}

export function viralStatus(): ViralPromptsStatus {
  const c = load();
  return { dir, templates: c.list.length, withCover: c.list.filter((t) => viralThumb(t.id)).length, importedAt: c.importedAt, source: c.source };
}
