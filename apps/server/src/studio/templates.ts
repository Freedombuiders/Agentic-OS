// Thư viện mẫu: motion (143 mẫu + gói), edit (14 kiểu LumReels), ghost (Talking Head Editor, danh mục ở ghost.ts), flow (mẫu Google Flow, flow-templates.ts), viral (master prompt Viral Shorts, viral.ts), higgsfield & topview (mẫu OAuth MCP ở external-mcp.ts). Lấy từ bộ dựng đang chạy, rơi về đọc file khi bộ dựng tắt.
import fs from 'node:fs';
import path from 'node:path';
import type { StudioCategory, StudioKind, StudioSlot, StudioTemplate, StudioTemplateDetail } from '@aios/shared';
import { engineFetch, engineJson, lumreelsDir } from './engine.js';
import { ghostTemplateDetail, ghostTemplates, ghostThumb } from './ghost.js';
import { flowStudioTemplates, flowTemplateDetail, flowThumb } from './flow-templates.js';
import { viralStudioTemplates, viralTemplateDetail, viralThumb } from './viral.js';
import { externalMcpTemplateDetail, externalMcpTemplates, externalMcpThumb, findExternalMcpTemplate, isExternalMcpKind } from './external-mcp.js';

const CATS = ['faceless', 'ads', 'multi-style', 'viet-nam'] as const;
const BUILTIN_REF = /^\d{3}$/;
const EDIT_BUILTIN_REF = /^[a-z0-9-]{1,60}$/;

export const thumbUrl = (kind: StudioKind, ref: string): string => `/api/studio/thumb?kind=${kind}&ref=${encodeURIComponent(ref)}`;

/** Video demo mẫu motion gốc: vendor/lumreels/site/dist/media/<id>.mp4 (npm run studio:demos tải về; bộ dựng LumReels cũng đọc ở đây). */
export const demoFile = (ref: string): string | null => (BUILTIN_REF.test(ref) ? path.join(lumreelsDir(), 'site', 'dist', 'media', `${ref}.mp4`) : null);
/** Site công khai của LumReels có đủ video demo; dùng khi máy chưa tải về. */
const DEMO_SITE = 'https://reels.lumtek.net/media';
function motionPreview(ref: string): string | null {
  const f = demoFile(ref);
  if (!f) return null; // mẫu trong gói: không có video demo
  return fs.existsSync(f) ? `/api/studio/preview?kind=motion&ref=${encodeURIComponent(ref)}` : `${DEMO_SITE}/${ref}.mp4`;
}

interface Raw {
  id?: string; ref?: string; name?: string; blurb?: string; category?: string; genre?: string; technique?: string[];
  difficulty?: number | null; narration?: boolean; summary?: string; thumb?: string; source?: string; hasGuidance?: boolean;
}

function readJsonFile<T>(f: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8')) as T;
  } catch {
    return null;
  }
}

/** Frontmatter của edit-styles/<id>.md: khối JSON giữa ---json và ---. */
function parseEditStyle(file: string): { meta: Record<string, unknown>; body: string } | null {
  try {
    const t = fs.readFileSync(file, 'utf8');
    const m = /^---json\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/.exec(t);
    if (!m) return null;
    return { meta: JSON.parse(m[1]!) as Record<string, unknown>, body: m[2]!.trim() };
  } catch {
    return null;
  }
}

function motionOf(r: Raw): StudioTemplate {
  const ref = String(r.ref ?? r.id ?? '');
  const cat = (CATS as readonly string[]).includes(r.category ?? '') ? (r.category as StudioCategory) : 'multi-style';
  return {
    kind: 'motion', ref, name: r.name ?? ref, blurb: r.blurb ?? '', category: cat, genre: r.genre ?? '', technique: r.technique ?? [],
    difficulty: typeof r.difficulty === 'number' ? r.difficulty : null, narration: !!r.narration, thumbUrl: thumbUrl('motion', ref),
    previewUrl: motionPreview(ref), skill: BUILTIN_REF.test(ref) ? `MCP lumreels › create_video · guidance/${ref}.md` : 'MCP lumreels › create_video', ready: r.hasGuidance !== false,
  };
}

function editOf(r: Raw, ready: boolean): StudioTemplate {
  const ref = String(r.id ?? r.ref ?? '');
  return { kind: 'edit', ref, name: r.name ?? ref, blurb: r.summary ?? '', category: 'edit', genre: '', technique: [], difficulty: null, narration: false, thumbUrl: thumbUrl('edit', ref),
    previewUrl: null, skill: `MCP lumreels › edit_video · edit-styles/${ref}.md`, ready };
}

function diskMotion(): StudioTemplate[] {
  const cat = readJsonFile<Raw[]>(path.join(lumreelsDir(), 'templates', 'catalog.json')) ?? [];
  return cat.map((r) => motionOf({ ...r, hasGuidance: fs.existsSync(path.join(lumreelsDir(), 'templates', 'guidance', `${r.id}.md`)) }));
}

function diskEdit(): StudioTemplate[] {
  const dir = path.join(lumreelsDir(), 'edit-styles');
  let files: string[] = [];
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
  } catch {
    return [];
  }
  const rows: Array<{ order: number; t: StudioTemplate }> = [];
  for (const f of files) {
    const p = parseEditStyle(path.join(dir, f));
    if (!p) continue;
    const id = String(p.meta.id ?? f.replace(/\.md$/, ''));
    rows.push({ order: Number(p.meta.order) || 999, t: editOf({ id, name: String(p.meta.name ?? id), summary: String(p.meta.summary ?? '') }, true) });
  }
  return rows.sort((a, b) => a.order - b.order).map((r) => r.t);
}

let cache: { at: number; list: StudioTemplate[]; live: boolean } | null = null;
export function resetTemplateCache(): void {
  cache = null;
}

export async function listTemplates(): Promise<StudioTemplate[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.list;
  const [motionRaw, editRaw] = await Promise.all([engineJson<Raw[]>('/api/templates', 6000), engineJson<{ ready?: boolean; styles?: Raw[] }>('/api/edit-options', 6000)]);
  const motion = Array.isArray(motionRaw) && motionRaw.length ? motionRaw.map(motionOf) : diskMotion();
  const edit = Array.isArray(editRaw?.styles) && editRaw!.styles!.length ? editRaw!.styles!.map((s) => editOf(s, !!editRaw!.ready)) : diskEdit();
  const list = [...motion, ...edit, ...ghostTemplates(), ...flowStudioTemplates(), ...viralStudioTemplates(), ...externalMcpTemplates()];
  // chỉ nhớ lâu khi lấy được từ bộ dựng; dữ liệu đọc từ file thì hỏi lại sớm để bắt kịp khi bộ dựng bật
  cache = { at: motionRaw ? Date.now() : Date.now() - 50_000, list, live: !!motionRaw };
  return list;
}

export async function findTemplate(kind: StudioKind, ref: string): Promise<StudioTemplate | null> {
  if (kind === 'flow') return flowStudioTemplates().find((t) => t.ref === ref) ?? null; // đọc file, không cần bộ dựng
  if (kind === 'viral') return viralStudioTemplates().find((t) => t.ref === ref) ?? null;
  if (isExternalMcpKind(kind)) return findExternalMcpTemplate(kind, ref);
  return (await listTemplates()).find((t) => t.kind === kind && t.ref === ref) ?? null;
}

/** Tách §1, §2, §3 của guidance. */
export function parseGuidance(raw: string): { durationS: number | null; summary: string; fits: string[]; slots: StudioSlot[] } {
  const md = raw.replace(/\r\n?/g, '\n'); // file checkout kiểu CRLF (Windows)
  const fm = /^---\n([\s\S]*?)\n---/.exec(md);
  const dur = fm ? /^duration_s:\s*(\d+(?:\.\d+)?)/m.exec(fm[1]!) : null;
  const sections = new Map<number, string>();
  const re = /^##\s+(\d+)\.\s.*$/gm;
  const marks: Array<{ n: number; start: number; end: number }> = [];
  for (let m = re.exec(md); m; m = re.exec(md)) marks.push({ n: Number(m[1]), start: m.index + m[0].length, end: md.length });
  marks.forEach((m, i) => {
    if (marks[i + 1]) m.end = md.indexOf('\n## ', m.start) >= 0 ? md.indexOf('\n## ', m.start) : md.length;
    sections.set(m.n, md.slice(m.start, m.end).trim());
  });
  const fits = (sections.get(2) ?? '').split('\n').map((l) => /^\s*[-*]\s+(.*)$/.exec(l)?.[1]?.trim()).filter((x): x is string => !!x);
  const slots: StudioSlot[] = [];
  for (const line of (sections.get(3) ?? '').split('\n')) {
    const t = line.trim();
    if (!t.startsWith('|')) continue; // bỏ dòng "Ví dụ chỉ để hiểu…" và chữ ngoài bảng
    const cells = t.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (cells.length < 3 || /^:?-{2,}/.test(cells[0]!) || cells[0] === 'Ô') continue;
    slots.push({ name: cells[0]!.replace(/`/g, ''), required: /^có/i.test(cells[1] ?? ''), limit: cells[2] ?? '', example: cells[3] ?? '' });
  }
  return { durationS: dur ? Number(dur[1]) : null, summary: sections.get(1) ?? '', fits, slots };
}

export async function templateDetail(kind: StudioKind, ref: string): Promise<StudioTemplateDetail | null> {
  const template = await findTemplate(kind, ref);
  if (!template) return null;
  if (kind === 'ghost') return ghostTemplateDetail(ref);
  if (kind === 'flow') return flowTemplateDetail(ref);
  if (kind === 'viral') return viralTemplateDetail(ref);
  if (isExternalMcpKind(kind)) return externalMcpTemplateDetail(kind, ref);
  if (kind === 'motion') {
    if (!BUILTIN_REF.test(ref)) return { template, guidance: '', summary: template.blurb, fits: [], slots: [], durationS: null };
    let md = '';
    try {
      md = fs.readFileSync(path.join(lumreelsDir(), 'templates', 'guidance', `${ref}.md`), 'utf8');
    } catch {
      /* chưa có guidance */
    }
    const p = parseGuidance(md);
    return { template, guidance: md, summary: p.summary || template.blurb, fits: p.fits, slots: p.slots, durationS: p.durationS };
  }
  const p = EDIT_BUILTIN_REF.test(ref) ? parseEditStyle(path.join(lumreelsDir(), 'edit-styles', `${ref}.md`)) : null;
  return { template, guidance: p?.body ?? '', summary: String(p?.meta.summary ?? template.blurb), fits: [], slots: [], durationS: null };
}

/** Ảnh xem trước: đường dẫn file (mẫu gốc) hoặc phản hồi từ bộ dựng (mẫu trong gói). null = không có. */
export async function thumbFile(kind: StudioKind, ref: string): Promise<{ file: string; type?: string } | { res: Response } | null> {
  if (kind === 'ghost') {
    const f = ghostThumb(ref);
    return f ? { file: f, type: 'image/jpeg' } : null;
  }
  if (kind === 'flow') return flowThumb(ref);
  if (kind === 'viral') return viralThumb(ref);
  if (isExternalMcpKind(kind)) return externalMcpThumb(kind, ref);
  const builtin = kind === 'motion' ? BUILTIN_REF.test(ref) : EDIT_BUILTIN_REF.test(ref);
  if (builtin) {
    const f = kind === 'motion' ? path.join(lumreelsDir(), 'templates', 'thumbs', `${ref}.webp`) : path.join(lumreelsDir(), 'edit-styles', 'thumbs', `${ref}.webp`);
    if (fs.existsSync(f)) return { file: f };
  }
  // mẫu trong gói: hỏi đường dẫn ảnh từ danh sách của bộ dựng
  let p: string | undefined;
  if (kind === 'motion') p = (await engineJson<Raw[]>('/api/templates', 6000))?.find((t) => (t.ref ?? t.id) === ref)?.thumb;
  else p = (await engineJson<{ styles?: Raw[] }>('/api/edit-options', 6000))?.styles?.find((s) => s.id === ref)?.thumb;
  if (!p || !p.startsWith('/') || p.includes('..')) return null;
  try {
    const res = await engineFetch(p, {}, 8000);
    return res.ok ? { res } : null;
  } catch {
    return null;
  }
}
