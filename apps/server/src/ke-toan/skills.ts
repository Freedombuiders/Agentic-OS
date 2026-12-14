// Skill kế toán đi kèm app (src/ke-toan/skills → dist/ke-toan/skills) được chép vào Kho kiến thức "chinh" tại KE_TOAN_BRAIN_DIR (90 BỘ NÃO AI/91 Công thức/ke-toan/).
// Chỉ chép file CHƯA có: không bao giờ ghi đè bản chủ đã sửa. Thư mục công thức chỉ chủ sửa, bot chỉ đọc.
import fs from 'node:fs';
import path from 'node:path';
import { KE_TOAN_BRAIN_DIR } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getFolder } from '../brain/folders.js';
import { writeNote } from '../brain/notes.js';

export const SKILLS_SRC = path.join(import.meta.dirname, 'skills');
const FOLDER_ID = 'chinh';

function walk(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walk(path.join(dir, e.name), rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

/** Trả số file đã chép. Không ném lỗi: thiếu thư mục nguồn (hoặc rỗng) hay kho "chinh" thì bỏ qua. */
export async function seedKeToanSkills(ctx: ServerContext, src = SKILLS_SRC): Promise<number> {
  let copied = 0;
  try {
    if (!fs.existsSync(src)) return 0;
    const files = walk(src);
    if (!files.length) return 0;
    const root = getFolder(ctx, FOLDER_ID).absPath;
    for (const rel of files) {
      const dest = path.join(root, ...KE_TOAN_BRAIN_DIR.split('/'), ...rel.split('/'));
      if (fs.existsSync(dest)) continue;
      const text = fs.readFileSync(path.join(src, ...rel.split('/')), 'utf8');
      try {
        await writeNote(ctx, FOLDER_ID, `${KE_TOAN_BRAIN_DIR}/${rel}`, text, { message: `Kế toán: thêm skill ${rel}` }, { kind: 'system', id: 'ke-toan' });
      } catch {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, text, { flag: 'wx' });
      }
      copied += 1;
    }
  } catch (e) {
    ctx.log(`ke-toan: không chép được skill (${e instanceof Error ? e.message : e})`);
  }
  return copied;
}
