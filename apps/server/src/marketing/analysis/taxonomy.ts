// Bộ phân loại hook / công thức / trụ / 4A. Mặc định nằm trong code; chủ có thể ghi đè bằng file
// BRAIN_PATHS.hookTaxonomy trong Kho kiến thức (thư mục của "Học từ bài đăng", mặc định 'chinh').
// Frontmatter YAML cùng dạng: hookTypes / formulas / pillars / formats4a, mỗi khoá là { mã: "nhãn" }.
// Mã mới được thêm, mã cũ đổi nhãn. Không có file hoặc file hỏng thì dùng mặc định.
import type { ServerContext } from '../../context.js';
import { readNote } from '../../brain/notes.js';
import { parseNote } from '../../learn/fm.js';
import { BRAIN_PATHS } from '@aios/shared';

export interface Taxonomy {
  hookTypes: Record<string, string>;
  formulas: Record<string, string>;
  pillars: Record<number, string>;
  formats4a: Record<string, string>;
}

export const DEFAULT_TAXONOMY: Taxonomy = {
  hookTypes: {
    'cau-hoi': 'Câu hỏi',
    'con-so': 'Con số',
    'ten-san-pham': 'Tên sản phẩm',
    'cau-chuyen': 'Câu chuyện',
    'chi-loi-sai': 'Chỉ lỗi sai',
    'trich-loi': 'Trích lời người nổi tiếng',
    'nguoc-so-dong': 'Ngược số đông / tranh cãi',
    'ket-qua-truoc': 'Kết quả trước',
    'noi-dau': 'Chạm nỗi đau',
    'goi-ten-doi-tuong': 'Gọi đúng đối tượng',
    'du-bao': 'Dự báo / tương lai',
    'danh-sach': 'Danh sách / số bước',
    khac: 'Khác',
  },
  formulas: {
    'hook-1-kinh-dien': 'Hook 1 kinh điển (Làm thế nào để… ngay cả khi… thậm chí khi…)',
    'hook-2-khi-bi': 'Hook 2 khi bí (Cách đơn giản nhất để… mà không cần…)',
    'tieu-de-3w': 'Tiêu đề 3W (What + Who + Why)',
    'goi-dung-doi-tuong': 'Gọi đúng đối tượng',
    khac: 'Khác',
  },
  pillars: {
    1: 'Tái cấu trúc trước, AI hoá sau',
    2: 'Ông chủ vẫn đang làm nhân viên',
    3: 'Từ cậu bé Lỗi Xá đến 2 công ty',
    4: 'Đi trước sóng 6–12 tháng',
    5: 'Xây rồi cho đi',
  },
  formats4a: {
    actionable: 'Actionable (nói để làm)',
    aspirational: 'Aspirational (nói để cảm)',
    analytical: 'Analytical (nói để hiểu)',
    anthropological: 'Anthropological (lật nhận thức)',
  },
};

export const OVERRIDE_PATH: string = BRAIN_PATHS.hookTaxonomy;

function strMap(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [k, l] of Object.entries(v)) if (/^[a-z0-9-]{1,40}$/.test(k) && typeof l === 'string' && l.trim()) out[k] = l.trim().slice(0, 120);
  }
  return out;
}

/** Gộp phần ghi đè (đã đọc từ frontmatter) vào mặc định. */
export function mergeTaxonomy(data: Record<string, unknown>): Taxonomy {
  const pillars: Record<number, string> = { ...DEFAULT_TAXONOMY.pillars };
  for (const [k, l] of Object.entries(strMap((data.pillars as unknown) ?? {}))) {
    const n = Number(k);
    if (Number.isInteger(n) && n >= 1 && n <= 9) pillars[n] = l;
  }
  // Khoá số trong YAML ({1: "..."}) không qua được strMap (regex ok nhưng giá trị là chuỗi nên vẫn qua); đủ dùng.
  return {
    hookTypes: { ...DEFAULT_TAXONOMY.hookTypes, ...strMap(data.hookTypes) },
    formulas: { ...DEFAULT_TAXONOMY.formulas, ...strMap(data.formulas) },
    pillars,
    formats4a: { ...DEFAULT_TAXONOMY.formats4a, ...strMap(data.formats4a) },
  };
}

export function loadTaxonomy(ctx: ServerContext): Taxonomy {
  try {
    const row = ctx.db.prepare("SELECT value FROM settings WHERE key = 'learn.folder'").get() as { value: string } | undefined;
    const folder = row?.value?.trim() || 'chinh';
    const f = readNote(ctx, folder, OVERRIDE_PATH, { kind: 'system', id: 'marketing-analysis' });
    return mergeTaxonomy(parseNote(f.content).data);
  } catch {
    return DEFAULT_TAXONOMY;
  }
}
