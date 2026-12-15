// Mẫu quy trình Google Flow (kind "flow"): 88 mẫu chép từ Freedom OS (máy freedom-mac-mini: assets/workflow-templates
// + kho-mau/ai-studio-catalog.json + store/workflow-templates/media + hướng dẫn 6 skill). Dữ liệu nằm ở data/flow-templates
// (không có trong git: AI FLOW PRO và kho mẫu là nội dung mua, chỉ dùng nội bộ); chép lại bằng `npm run flow:templates`.
// Bot GenBot chạy từng node bằng MCP "flow" (hoặc theo SKILL.md đã chép sẵn với 6 mẫu skill).
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  FLOW_TEMPLATE_CATEGORIES, type FlowTemplatesStatus, type StudioCategory, type StudioTemplate, type StudioTemplateDetail, type StudioTemplateInput,
} from '@aios/shared';
import { ROOT } from '../env.js';

const NODE_KINDS = ['prompt', 'reference', 'image', 'video', 'agent', 'frame'] as const;
const nodeSchema = z.object({
  key: z.string().regex(/^n\d{1,3}$/), kind: z.enum(NODE_KINDS), title: z.string().max(120), prompt: z.string().max(12000),
  model: z.string().max(150), aspect: z.string().max(8), quality: z.string().max(12), seconds: z.number(), audio: z.boolean(),
  videoMode: z.enum(['frame', 'reference']).optional(), system: z.string().max(12000).optional(), seekSec: z.number().optional(),
  inputs: z.array(z.string()).max(16),
});
const templateSchema = z.object({
  id: z.string().regex(/^qt\d{2,3}$/), code: z.string().min(1).max(16), order: z.number(),
  title: z.string().min(1).max(120), titleEn: z.string().max(160).default(''), category: z.enum(FLOW_TEMPLATE_CATEGORIES),
  tagline: z.string().max(600).default(''), description: z.string().max(4000).default(''), steps: z.array(z.string().max(300)).max(12).default([]),
  aspect: z.enum(['9:16', '16:9']).default('9:16'), outputSeconds: z.number().min(0).default(0),
  inputs: z.array(z.object({ key: z.string(), nodeKey: z.string(), label: z.string(), kind: z.enum(['image', 'video', 'link', 'text']), hint: z.string().default(''), required: z.boolean() })).max(24),
  counts: z.record(z.string(), z.number()).default({}),
  skill: z.object({ id: z.string(), kol: z.string().optional(), job: z.string().optional(), minutes: z.number().optional(), host: z.string().optional(), voice: z.string().optional() }).optional(),
  nodes: z.array(nodeSchema).max(80),
});
export type FlowTemplate = z.infer<typeof templateSchema>;
type FlowNode = z.infer<typeof nodeSchema>;

/** Nguồn của từng file (để Settings và tài liệu nói rõ). Thứ tự = thứ tự ưu tiên khi trùng id. */
const FILES = ['catalog.json', 'skill-catalog.json', 'freedom-catalog.json', 'kho-catalog.json'] as const;

let dir = process.env.AIOS_FLOW_TEMPLATES_DIR || path.join(ROOT, 'data', 'flow-templates');
export const flowTemplatesDir = (): string => dir;
/** Test seam. */
export function _setFlowTemplatesDirForTests(d: string | null): void {
  dir = d ?? (process.env.AIOS_FLOW_TEMPLATES_DIR || path.join(ROOT, 'data', 'flow-templates'));
  cache = null;
  manifestCache = null;
}

const stamp = (f: string) => {
  try {
    const s = fs.statSync(f);
    return `${s.mtimeMs}:${s.size}`;
  } catch {
    return '';
  }
};

let cache: { stamp: string; list: FlowTemplate[] } | null = null;
/** Đọc lại khi file đổi. Mẫu hỏng thì bỏ qua (ghi log), không làm sập cả thư viện. */
export function flowTemplates(): FlowTemplate[] {
  const s = FILES.map((f) => stamp(path.join(dir, f))).join('|');
  if (cache?.stamp === s) return cache.list;
  const seen = new Set<string>();
  const list: FlowTemplate[] = [];
  for (const f of FILES) {
    const file = path.join(dir, f);
    if (!stamp(file)) continue;
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      console.warn(`[flow-templates] ${f} không đọc được: ${(e as Error).message}`);
      continue;
    }
    const rows = Array.isArray(raw) ? raw : (raw as { templates?: unknown[] })?.templates ?? [];
    for (const r of rows) {
      const p = templateSchema.safeParse(r);
      if (!p.success) {
        console.warn(`[flow-templates] ${f}: bỏ qua ${(r as { id?: string })?.id ?? '?'}: ${p.error.issues[0]?.message}`);
        continue;
      }
      if (seen.has(p.data.id)) continue;
      seen.add(p.data.id);
      list.push(p.data);
    }
  }
  list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  cache = { stamp: s, list };
  return list;
}

export const findFlowTemplate = (ref: string): FlowTemplate | null => flowTemplates().find((t) => t.id === ref || t.code.toLowerCase() === ref.toLowerCase()) ?? null;

// ─── Media xem trước: media/<id>/{cover.webp, poster.jpg, preview.mp4, demo.mp4} + media/manifest.json ───
type ManifestEntry = { cover?: string; poster?: string; demo?: string; preview?: string; demoSeconds?: number };
let manifestCache: { stamp: string; entries: Record<string, ManifestEntry> } | null = null;
function manifest(): Record<string, ManifestEntry> {
  const f = path.join(dir, 'media', 'manifest.json');
  const s = stamp(f);
  if (manifestCache?.stamp === s) return manifestCache.entries;
  let entries: Record<string, ManifestEntry> = {};
  try {
    if (s) entries = JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, ManifestEntry>;
  } catch {
    entries = {};
  }
  manifestCache = { stamp: s, entries };
  return entries;
}

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,80}\.(webp|jpg|jpeg|png|mp4|webm)$/;
function mediaFile(id: string, name: string | undefined): string | null {
  if (!name || !/^qt\d{2,3}$/.test(id) || !SAFE_NAME.test(name)) return null;
  const f = path.join(dir, 'media', id, name);
  try {
    return fs.statSync(f).isFile() ? f : null;
  } catch {
    return null;
  }
}

/** Ảnh bìa (webp/jpg/png) của mẫu. */
export function flowThumb(id: string): { file: string; type: string } | null {
  const m = manifest()[id] ?? {};
  for (const n of [m.cover, m.poster, 'cover.webp', 'poster.webp', 'poster.jpg']) {
    const f = mediaFile(id, n);
    if (f) {
      const type = f.endsWith('.webp') ? 'image/webp' : f.endsWith('.png') ? 'image/png' : 'image/jpeg';
      return { file: f, type };
    }
  }
  return null;
}

/** Video xem trước nhẹ trên thẻ (preview.mp4 trước, rơi về demo.mp4). */
export function flowPreview(id: string): string | null {
  const m = manifest()[id] ?? {};
  for (const n of [m.preview, m.demo, 'preview.mp4', 'demo.mp4']) {
    const f = mediaFile(id, n);
    if (f) return f;
  }
  return null;
}

/** Video demo đầy đủ (demo.mp4 có tiếng trước, rơi về preview.mp4) để xem trong khung chi tiết mẫu. */
export function flowDemo(id: string): string | null {
  const m = manifest()[id] ?? {};
  for (const n of [m.demo, m.preview, 'demo.mp4', 'preview.mp4']) {
    const f = mediaFile(id, n);
    if (f) return f;
  }
  return null;
}

const SAFE_SKILL = /^[a-z0-9][a-z0-9-]{1,60}$/;
/** Hướng dẫn skill đã chép từ Freedom OS vào data/flow-templates/skills/<id>/{SKILL.md,demo-canvas.md}. */
export function flowSkillDoc(skillId: string): { dir: string; file: string; content: string } | null {
  if (!SAFE_SKILL.test(skillId)) return null;
  const skillDir = path.join(dir, 'skills', skillId);
  for (const name of ['SKILL.md', 'demo-canvas.md']) {
    const file = path.join(skillDir, name);
    try {
      if (fs.statSync(file).isFile()) return { dir: skillDir, file, content: fs.readFileSync(file, 'utf8').trim() };
    } catch {
      /* tiếp tục thử file kế */
    }
  }
  return null;
}

// ─── Cách chạy bằng flow-mcp ───
const FAL_MOTION = /^fal-ai\/.*motion-control/;
/** Model của Freedom OS → tham số `model` của flow_generate (nhãn như trong Flow). null = để Flow chọn mặc định. */
export function flowModelOf(n: FlowNode): string | null {
  if (n.kind === 'image') return n.model === 'gemini-3.1-flash-image' ? null : 'Nano Banana Pro'; // gemini-3-pro-image, chatgpt-image
  if (n.kind === 'video') return FAL_MOTION.test(n.model) ? null : 'Omni 1.2 Flash'; // Omni 1.1 Flash rời Flow ngày 05/12
  return null;
}

export function flowBlocker(t: FlowTemplate): string | null {
  if (t.skill) {
    if (flowSkillDoc(t.skill.id)) return null;
    return `Mẫu chạy bằng skill "${t.skill.id}" của Freedom OS (chưa chép hướng dẫn skill vào data/flow-templates/skills): chạy \`npm run flow:templates\` để chép đủ, hoặc bot tự làm theo mô tả.`;
  }
  const fal = t.nodes.filter((n) => n.kind === 'video' && FAL_MOTION.test(n.model)).length;
  if (fal) return `${fal} node Motion Control (Kling qua fal.ai) chép chuyển động từ video mẫu: Flow không làm được, bot sẽ hỏi trước khi thay bằng clip Flow thường.`;
  return null;
}

const STEP_KINDS = new Set(['image', 'video', 'agent', 'frame']);
const stepCount = (t: FlowTemplate) => t.nodes.filter((n) => STEP_KINDS.has(n.kind)).length;
const categoryOf = (t: FlowTemplate) => `flow-${t.category}` as StudioCategory;

export function flowStudioTemplates(): StudioTemplate[] {
  return flowTemplates().map((t) => {
    const blocker = flowBlocker(t);
    const hasSkillDoc = t.skill ? !!flowSkillDoc(t.skill.id) : false;
    return {
      kind: 'flow', ref: t.id, name: t.title, blurb: t.tagline || t.description, category: categoryOf(t), genre: t.titleEn, technique: [],
      difficulty: null, narration: t.nodes.some((n) => n.kind === 'video' && n.audio), thumbUrl: `/api/studio/thumb?kind=flow&ref=${t.id}`,
      previewUrl: flowPreview(t.id) ? `/api/studio/preview?kind=flow&ref=${t.id}` : null,
      skill: t.skill ? (hasSkillDoc ? `Skill ${t.skill.id}` : `skill ${t.skill.id} (Freedom OS)`) : 'MCP flow › flow_generate',
      ready: !blocker,
      flow: {
        code: t.code, steps: t.skill ? t.steps.length : stepCount(t), outputS: Math.round(t.outputSeconds), aspect: t.aspect,
        inputs: t.inputs as StudioTemplateInput[], skill: t.skill?.id ?? null, blocker,
      },
    };
  });
}

/** Thứ tự chạy: node nào cũng sau các node nó nhận vào (đồ thị không vòng; vòng thì giữ thứ tự gốc). */
export function runOrder(t: FlowTemplate): FlowNode[] {
  const by = new Map(t.nodes.map((n) => [n.key, n]));
  const out: FlowNode[] = [];
  const state = new Map<string, 1 | 2>();
  const visit = (n: FlowNode) => {
    if (state.get(n.key)) return;
    state.set(n.key, 1);
    for (const k of n.inputs) {
      const m = by.get(k);
      if (m && !state.get(k)) visit(m);
    }
    state.set(n.key, 2);
    out.push(n);
  };
  t.nodes.forEach(visit);
  return out;
}

const KIND_VI: Record<FlowNode['kind'], string> = {
  reference: 'Tư liệu (chủ đưa)', prompt: 'Chữ', agent: 'Bot tự viết (agent)', image: 'Ảnh AI', video: 'Video AI', frame: 'Cắt khung hình',
};

function nodeHow(t: FlowTemplate, n: FlowNode, by: Map<string, FlowNode>): string {
  const ins = n.inputs.map((k) => by.get(k)).filter((x): x is FlowNode => !!x);
  const visual = ins.filter((m) => m.kind === 'reference' || m.kind === 'image' || m.kind === 'frame');
  const texts = ins.filter((m) => m.kind === 'prompt' || m.kind === 'agent');
  const refNames = visual.map((m) => `file của ${m.key}`).join(', ');
  const textNote = texts.length ? ` Ghép chữ ra của ${texts.map((m) => m.key).join(', ')} vào prompt (chỗ {{tên node}} hoặc nối cuối).` : '';
  switch (n.kind) {
    case 'reference': {
      const inp = t.inputs.find((i) => i.nodeKey === n.key);
      return inp ? `Lấy từ đầu vào "${inp.key}" của việc (studio_job_get → job.inputs.${inp.key}; ${inp.kind === 'image' || inp.kind === 'video' ? 'đường dẫn file trên máy' : 'chữ/link'}).` : 'Tư liệu không gắn đầu vào: dùng file chủ gửi trong chat hoặc hỏi chủ.';
    }
    case 'prompt':
      return 'Chữ có sẵn bên dưới; chủ ghi nội dung khác trong việc (content/note) thì thay bằng nội dung đó.';
    case 'agent':
      return `Tự viết (không gọi công cụ), làm theo "Vai trò" và prompt bên dưới; {{tên node}} = chữ ra của node có tên đó.${textNote}`;
    case 'frame':
      return `Cắt khung hình từ clip của ${n.inputs[0] ?? '?'} tại giây ${n.seekSec ?? 'cuối'}: ffmpeg -ss <giây> -i clip.mp4 -frames:v 1 frame.png (hoặc dùng thẳng clip làm first_frame của flow_generate, kèm first_frame_at).`;
    case 'image': {
      const model = flowModelOf(n);
      return `mcp__flow__flow_generate scene {type:"image"${model ? `, model:"${model}"` : ''}, aspect_ratio:"${n.aspect}"${visual.length ? `, reference_images:[${refNames}] (tối đa 3; nhiều hơn thì gộp hoặc chọn 3 quan trọng nhất)` : ''}}.${textNote} 0 credit.`;
    }
    case 'video': {
      if (FAL_MOTION.test(n.model)) return `Motion Control (Kling qua fal.ai, chép chuyển động video mẫu): Flow không làm được. Hỏi chủ: bỏ node này hay thay bằng clip Flow thường (mô tả chuyển động bằng chữ).`;
      const secs = Math.min(15, Math.max(3, Math.round(n.seconds || 8)));
      const frame = n.videoMode === 'reference' || visual.length !== 1
        ? (visual.length ? `reference_images:[${refNames}]` : '')
        : `first_frame: file của ${visual[0]!.key}`;
      return `mcp__flow__flow_generate scene {type:"video", model:"Omni 1.2 Flash", aspect_ratio:"${n.aspect === '16:9' ? '16:9' : '9:16'}", duration:${secs}${frame ? `, ${frame}` : ''}}${n.audio ? ', có tiếng (lời thoại tiếng Việt trong prompt)' : ', không cần tiếng'}.${textNote} Tốn credit Flow (~3 credit/giây).`;
    }
  }
}

/** Kế hoạch chạy cho bot: từng node theo thứ tự, công cụ flow-mcp + prompt gốc. */
export function flowPlanMarkdown(t: FlowTemplate): string {
  const by = new Map(t.nodes.map((n) => [n.key, n]));
  const head = [
    `# ${t.code} · ${t.title}`, '', t.description, '',
    ...(t.steps.length ? ['## Các bước', ...t.steps.map((s, i) => `${i + 1}. ${s}`), ''] : []),
    `Khung ${t.aspect} · khoảng ${Math.round(t.outputSeconds)} giây.`, '',
  ];
  if (t.skill) {
    const doc = flowSkillDoc(t.skill.id);
    if (doc) {
      return [
        ...head,
        '## Cách chạy bằng skill đã chép sẵn',
        `- Thư mục skill (gồm SKILL.md, scripts và mẫu dự án): \`${doc.dir}\``,
        `- Hướng dẫn chính: \`${doc.file}\``,
        '- Thay phần đặc thù của Freedom OS (nếu có) bằng thương hiệu, nhân vật, giọng đọc và MCP `flow` / `aios` của máy này; hỏi chủ trước các bước tốn credit.',
        '',
        '## Nội dung hướng dẫn skill',
        doc.content,
      ].join('\n');
    }
    return [...head, '## Cách chạy', `Mẫu này ở Freedom OS chạy bằng skill "${t.skill.id}" (không có đồ thị node). Chạy \`npm run flow:templates\` để chép SKILL.md vào data/flow-templates/skills/${t.skill.id}, hoặc làm theo mô tả và các bước trên bằng MCP "flow" (ảnh: flow_generate type image; video: flow_generate type video; ghép: flow_assemble), chỗ nào thiếu thì hỏi chủ.`].join('\n');
  }
  const nodes = runOrder(t).map((n) => {
    const lines = [`### ${n.key} · ${KIND_VI[n.kind]} · ${n.title || '(không tên)'}`];
    if (n.inputs.length) lines.push(`- Nhận vào: ${n.inputs.map((k) => `${k} (${by.get(k)?.title || by.get(k)?.kind || '?'})`).join(', ')}`);
    lines.push(`- Làm: ${nodeHow(t, n, by)}`);
    if (n.system?.trim()) lines.push('- Vai trò:', '```', n.system.trim(), '```');
    if (n.prompt.trim()) lines.push('- Prompt:', '```', n.prompt.trim(), '```');
    return lines.join('\n');
  });
  return [
    ...head,
    '## Cách chạy bằng MCP "flow"',
    '- Chạy các node theo đúng thứ tự dưới đây. Ảnh trước (0 credit), duyệt ảnh với chủ nếu mẫu có nhiều ảnh, rồi mới tạo video (tốn credit).',
    '- Gom các cảnh cùng loại không phụ thuộc nhau vào MỘT lần flow_generate (một project, nhiều scenes); gọi lâu thì flow_wait {task_id}.',
    '- "file của nX" = đường dẫn file node nX đã tạo (flow_wait trả về) hoặc file chủ đưa. Giữ bảng nX → file để node sau dùng.',
    '- Prompt gốc tiếng Anh: giữ nguyên, chỉ thay phần trong [ngoặc vuông] / {{tên node}} bằng nội dung của việc. Lời thoại tiếng Việt giữ tiếng Việt.',
    '- Xong các clip: mcp__flow__flow_assemble ghép theo thứ tự node video (thêm nhạc/giọng nếu việc có), ra một MP4.',
    '',
    ...nodes,
  ].join('\n');
}

export function flowTemplateDetail(ref: string): StudioTemplateDetail | null {
  const t = findFlowTemplate(ref);
  const st = t ? flowStudioTemplates().find((x) => x.ref === t.id) : null;
  if (!t || !st) return null;
  return {
    template: st, guidance: flowPlanMarkdown(t), summary: t.description || t.tagline, fits: t.steps,
    slots: t.inputs.map((i) => ({ name: i.label, required: i.required, limit: i.kind === 'image' ? 'ảnh' : i.kind === 'video' ? 'clip' : i.kind === 'link' ? 'link' : 'chữ', example: i.hint })),
    durationS: t.outputSeconds || null,
  };
}

/** Mẫu gọn cho bot (MCP): đồ thị node + kế hoạch chạy. */
export function flowTemplateForBot(ref: string) {
  const t = findFlowTemplate(ref);
  if (!t) return null;
  return {
    id: t.id, code: t.code, title: t.title, category: t.category, aspect: t.aspect, outputSeconds: t.outputSeconds,
    inputs: t.inputs, blocker: flowBlocker(t), skill: t.skill?.id ?? null, plan: flowPlanMarkdown(t),
  };
}

export function flowTemplatesStatus(): FlowTemplatesStatus {
  const list = flowTemplates();
  return {
    dir, templates: list.length, withMedia: list.filter((t) => flowThumb(t.id)).length,
    files: FILES.filter((f) => stamp(path.join(dir, f))),
  };
}
