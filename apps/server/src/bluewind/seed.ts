// [BW] Lần khởi động đầu: chép tài liệu thương hiệu Bluewind (DNA, 7 quy tắc cứng, khách & size, khoá sản phẩm,
// playbook video, giọng CSKH, ảnh sản phẩm) vào Kho kiến thức. Không ghi đè file chủ shop đã sửa.
import fs from 'node:fs';
import path from 'node:path';
import type { Feature, ServerContext } from '../context.js';
import { ROOT } from '../env.js';
import { brainDir } from '../products/brain.js';

export const BW_SEED_DIR = path.join(import.meta.dirname, 'seed-brain');
export const TEMPLATE_BRAIN_DIR = path.join(ROOT, 'template', 'brain-os', 'vault');

/** Chép đệ quy, không ghi đè. Trả số file đã chép. (Không dùng fs.cpSync: Windows chép rỗng khi tên có dấu.) */
function copyTree(src: string, dest: string): number {
  let n = 0;
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (['.gitkeep', '.DS_Store', '.env', 'node_modules', '.git'].includes(e.name)) continue;
    const from = path.join(src, e.name);
    const to = path.join(dest, e.name.normalize('NFC'));
    if (e.isDirectory()) n += copyTree(from, to);
    else if (e.isFile() && !fs.existsSync(to)) {
      fs.copyFileSync(from, to);
      n++;
    }
  }
  return n;
}

export function seedBluewindBrain(ctx: ServerContext, seedDir = BW_SEED_DIR): number {
  if (!fs.existsSync(seedDir)) return 0;
  return copyTree(seedDir, brainDir(ctx));
}

export function seedTemplateBrain(ctx: ServerContext, seedDir = TEMPLATE_BRAIN_DIR): number {
  if (!fs.existsSync(seedDir)) return 0;
  return copyTree(seedDir, brainDir(ctx));
}

export const bluewindFeature: Feature = {
  name: 'bluewind',
  start(ctx) {
    try {
      if (process.env.AIOS_BRAIN_DIR?.trim() || fs.existsSync(path.join(ctx.dataDir, 'brain'))) return;
      const source = TEMPLATE_BRAIN_DIR;
      if (fs.existsSync(path.join(brainDir(ctx), '.obsidian'))) return;
      const n = seedTemplateBrain(ctx, source);
      if (n) ctx.log(`[brain-os] đã chép ${n} tài liệu từ ${path.relative(ROOT, source)} vào Kho kiến thức`);
    } catch (e) {
      ctx.log(`[brain-os] không chép được tài liệu mẫu: ${e instanceof Error ? e.message : String(e)}`);
    }
  },
  stop() {},
};
