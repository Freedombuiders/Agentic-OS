// Skill mkt-thumbnail-youtube (công thức Kallaway) trong Kho kiến thức: đường dẫn, 6 khuôn mẫu và cảnh đã duyệt (v02).
import fs from 'node:fs';
import path from 'node:path';
import { THUMBNAIL_TEMPLATE_IDS, type ThumbnailTemplate, type ThumbnailTemplateId } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { loadFolders } from '../brain/folders.js';

export const THUMB_SKILL = 'mkt-thumbnail-youtube';

/** Thư mục skill: skills/<tên> trong một thư mục Kho kiến thức (Kho chính trước), hoặc .claude/skills/<tên> của vault. */
export function thumbSkillDir(ctx: ServerContext): string | null {
  const folders = [...loadFolders(ctx)].sort((a, b) => Number(b.id === 'chinh') - Number(a.id === 'chinh'));
  for (const f of folders) {
    for (const rel of [path.join('skills', THUMB_SKILL), path.join('.claude', 'skills', THUMB_SKILL)]) {
      const dir = path.join(f.absPath, rel);
      if (fs.existsSync(path.join(dir, 'SKILL.md'))) return dir;
    }
  }
  return null;
}

/** Hợp với nội dung nào (prompts/khuon-mau.md › Chọn khuôn). */
const FITS: Record<ThumbnailTemplateId, string> = {
  k01: 'Kỹ năng, khái niệm: nền kẻ ô, mặt giữa, đường lượn ghi chú tay',
  k02: 'Quy trình, công cụ: mặt trái, tay chỉ lên chữ, dãy icon',
  k03: 'Khoe kết quả: cầm vật thành tựu, chữ nhỏ trên phải',
  k04: 'Kết quả, công cụ: tay + chữ + dãy icon + đường tăng vọt',
  k05: 'Bí mật, điểm mấu chốt: cận một mắt, tông điện ảnh tối',
  k06: 'Khách hàng, cộng đồng, thương hiệu: hàng người đen trắng, Tony có màu ở giữa',
};

interface Concept { n: number; text: string; template: string; scene: string; approved_example?: string }

export interface TemplateInfo extends ThumbnailTemplate { file: string; exampleFile: string | null; scene: string }

const num = (id: ThumbnailTemplateId) => id.slice(1);

export function loadTemplates(ctx: ServerContext): TemplateInfo[] {
  const dir = thumbSkillDir(ctx);
  if (!dir) return [];
  let concepts: Concept[] = [];
  try {
    concepts = JSON.parse(fs.readFileSync(path.join(dir, 'prompts', 'khuon-mau-v02-concepts.json'), 'utf8')) as Concept[];
  } catch {
    /* thiếu file cảnh: vẫn liệt kê ô khuôn */
  }
  const out: TemplateInfo[] = [];
  for (const id of THUMBNAIL_TEMPLATE_IDS) {
    const file = path.join(dir, 'references', 'khuon-kallaway', `kallaway-mau-${num(id)}.png`);
    if (!fs.existsSync(file)) continue;
    const c = concepts.find((x) => x.n === Number(num(id)));
    const exName = c?.approved_example ? path.basename(c.approved_example) : null;
    const exFile = exName ? path.join(dir, 'vi-du', 'khuon-mau-v02', exName) : null;
    const hasEx = !!exFile && fs.existsSync(exFile);
    out.push({
      id, name: c?.template ?? `Khuôn ${num(id)}`, fits: FITS[id], exampleText: c?.text ?? '',
      imageUrl: `/api/thumbnails/templates/${id}/image`, exampleUrl: hasEx ? `/api/thumbnails/templates/${id}/example` : null,
      file, exampleFile: hasEx ? exFile : null, scene: c?.scene ?? '',
    });
  }
  return out;
}

export function templateById(ctx: ServerContext, id: string): TemplateInfo | null {
  return loadTemplates(ctx).find((t) => t.id === id) ?? null;
}
