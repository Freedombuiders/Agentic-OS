// Bộ phân loại dùng khi bot ghi ý đồ nội dung: kiểu hook / công thức / trụ cột / 4A lấy từ marketing (có ghi đè của chủ),
// thêm loại kịch bản (scriptTypes, ghi đè bằng cùng file BRAIN_PATHS.hookTaxonomy) và định dạng của Học từ bài đăng.
import type { ContentIntent, ContentTaxonomy } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { readNote } from '../brain/notes.js';
import { parseNote } from '../learn/fm.js';
import { DINH_DANG_LABELS } from '../learn/format.js';
import { loadTaxonomy, OVERRIDE_PATH } from '../marketing/analysis/taxonomy.js';
import { learnFolder } from './settings.js';

export const DEFAULT_SCRIPT_TYPES: Record<string, string> = {
  'huong-dan': 'Hướng dẫn / cách làm',
  'ke-chuyen': 'Kể chuyện',
  'phan-tich': 'Phân tích / giải thích',
  'danh-sach': 'Danh sách / top N',
  'case-study': 'Case study / kết quả thật',
  'quan-diem': 'Quan điểm / tranh luận',
  'hau-truong': 'Hậu trường',
  'so-sanh': 'Review / so sánh',
  're-short': 'Làm lại từ video chuyên gia',
  're-post': 'Viết lại từ bài chuyên gia',
  'hoi-dap': 'Hỏi đáp / trả lời bình luận',
  'ban-hang': 'Bán hàng / ưu đãi',
  khac: 'Khác',
};

async function overrideScriptTypes(ctx: ServerContext): Promise<Record<string, string>> {
  const folder = learnFolder(ctx) || 'chinh';
  try {
    const data = parseNote((await readNote(ctx, folder, OVERRIDE_PATH, { kind: 'system', id: 'mcp' })).content).data;
    const v = data.scriptTypes;
    const out: Record<string, string> = {};
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [k, l] of Object.entries(v)) if (/^[a-z0-9-]{1,40}$/.test(k) && typeof l === 'string' && l.trim()) out[k] = l.trim().slice(0, 120);
    }
    return out;
  } catch {
    return {};
  }
}

export async function contentTaxonomy(ctx: ServerContext): Promise<ContentTaxonomy> {
  const t = await loadTaxonomy(ctx);
  return {
    hookTypes: t.hookTypes,
    formulas: t.formulas,
    pillars: Object.fromEntries(Object.entries(t.pillars).map(([k, v]) => [String(k), v])),
    formats4a: t.formats4a,
    scriptTypes: { ...DEFAULT_SCRIPT_TYPES, ...await overrideScriptTypes(ctx) },
    formats: { ...DINH_DANG_LABELS },
  };
}

/** Mã ý đồ không có trong bộ phân loại, dạng "truong:ma". */
export function unknownCodes(intent: ContentIntent, t: ContentTaxonomy): string[] {
  const out: string[] = [];
  const check = (field: string, v: string | number | undefined, map: Record<string, string>) => {
    if (v === undefined || v === '') return;
    if (!Object.hasOwn(map, String(v))) out.push(`${field}:${v}`);
  };
  check('hookType', intent.hookType, t.hookTypes);
  check('formula', intent.formula, t.formulas);
  check('scriptType', intent.scriptType, t.scriptTypes);
  check('pillar', intent.pillar, t.pillars);
  check('format4a', intent.format4a, t.formats4a);
  check('format', intent.format, t.formats);
  return out;
}
