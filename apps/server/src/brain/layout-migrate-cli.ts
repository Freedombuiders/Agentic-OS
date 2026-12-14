// npm run brain:migrate -w @aios/server               → chạy thử: in kế hoạch, không đụng gì
// npm run brain:migrate -w @aios/server -- --apply    → sao lưu kho vào data/backups/, rồi chuyển thật
//   (CSDL là Postgres: sao lưu bằng `npm run spa:db -- backup` trước khi chạy)
// Tuỳ chọn: --dir <thư mục kho> (mặc định AIOS_BRAIN_DIR hoặc data/brain), --folder <id kho> (mặc định chinh)
import fs from 'node:fs';
import path from 'node:path';
import { BRAIN_AREAS } from '@aios/shared';
import { openCliRuntime } from '../pg/open-cli.js';
import { ROOT } from '../env.js';
import { applyDb, applyFiles, planMigration, rewriteLinks } from './layout-migrate.js';

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const root = path.resolve(ROOT, arg('--dir') ?? process.env.AIOS_BRAIN_DIR ?? 'data/brain');
const folderId = arg('--folder') ?? 'chinh';
const apply = process.argv.includes('--apply');

if (!fs.existsSync(root)) {
  console.error(`Không thấy thư mục kho: ${root}`);
  process.exit(1);
}
const plan = planMigration(root);
const by = (k: string) => plan.ops.filter((o) => o.kind === k);
console.log(`Kho: ${root} (id ${folderId})`);
for (const [from, to] of plan.prefixes) {
  const n = plan.ops.filter((o) => o.from === from || o.from.startsWith(`${from}/`)).length;
  console.log(`  ${from}  →  ${to}   (${n} file)`);
}
console.log(`Tổng: dời ${by('move').length}, bỏ bản trùng y hệt ${by('drop-same').length}, khác nhau ${by('conflict').length} (bản cũ thắng, bản app giữ đuôi .app-moi)`);
for (const c of by('conflict').slice(0, 20)) console.log(`  ! ${c.from}`);
if (plan.untouched.length) console.log(`Để nguyên (không thuộc bảng chuyển): ${plan.untouched.join(', ')}`);

if (!apply) {
  console.log('\nChạy thử xong, chưa đổi gì. Thêm --apply để chuyển thật.');
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupDir = path.join(ROOT, 'data', 'backups', `brain-layout-${stamp}`);
fs.mkdirSync(backupDir, { recursive: true });
fs.cpSync(root, path.join(backupDir, 'brain'), { recursive: true });
const rt = await openCliRuntime();
const db = rt.db;
console.log(`\nĐã sao lưu: ${backupDir}`);

const files = applyFiles(root, plan);
for (const a of Object.values(BRAIN_AREAS)) fs.mkdirSync(path.join(root, a), { recursive: true });
const links = rewriteLinks(root, folderId, plan.prefixes);
const dbChanges = await applyDb(db, folderId, plan.prefixes);
await rt.close();
console.log('File:', files, `| sửa link trong ${links} ghi chú`);
console.log('DB:', dbChanges);
const left = fs.readdirSync(root).filter((n) => !n.startsWith('.') && !(Object.values(BRAIN_AREAS) as string[]).includes(n.normalize('NFC')));
if (left.length) console.log(`Còn ở gốc kho (xem tay): ${left.join(', ')}`);
console.log('Xong. Mở Kho kiến thức để server lập lại chỉ mục (hoặc gọi quét lại).');
