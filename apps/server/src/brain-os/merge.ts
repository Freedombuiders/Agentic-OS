import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { BRAIN_AREAS, BRAIN_PATHS, BUSINESS_BRAIN } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { configFile, loadFolders, saveFolders } from '../brain/folders.js';
import { applyDb } from '../brain/layout-migrate.js';
import { ROOT } from '../env.js';

const moves: Array<[string, string]> = [
  ['40 THƯƠNG HIỆU/42 Quy tắc cứng Brand Guard.md', BUSINESS_BRAIN + '/08 Quy tắc & Tuân thủ/42 Quy tắc cứng Brand Guard.md'],
  ['45 KOL AI', BRAIN_PATHS.kol],
  ['00 BẮT ĐẦU', BRAIN_AREAS.start],
  ['10 DOANH NGHIỆP', BRAIN_AREAS.business],
  ['10 MÔ HÌNH KINH DOANH', BRAIN_AREAS.business],
  ['20 KHÁCH HÀNG & THỊ TRƯỜNG', BRAIN_AREAS.customers],
  ['30 SẢN PHẨM & OFFER', BRAIN_AREAS.products],
  ['40 THƯƠNG HIỆU', BRAIN_AREAS.brand],
  ['50 MARKETING', BRAIN_AREAS.marketing],
  ['60 NỘI DUNG', BRAIN_AREAS.content],
  ['70 BÁN HÀNG & CHĂM SÓC KHÁCH HÀNG', BRAIN_AREAS.sales],
  ['80 VẬN HÀNH & TÀI CHÍNH', BRAIN_AREAS.ops],
  ['90 BỘ NÃO AI', BRAIN_AREAS.ai],
  ['98 MẪU', BRAIN_AREAS.templates],
  ['99 LƯU TRỮ', BRAIN_AREAS.archive],
  [BUSINESS_BRAIN, BUSINESS_BRAIN],
];

// Only migrate the previous app-owned paths. Never move a user-supplied external vault.
export function unifyVault(ctx: ServerContext, root: string) {
  const old = path.join(ctx.dataDir, 'brain');
  const file = configFile(ctx);
  const folders = loadFolders(ctx);
  const alias = new Map([
    ['brain-os', path.join(root, BUSINESS_BRAIN)],
    ['brain-os-drafts', path.join(root, BUSINESS_BRAIN, '00 Nháp')],
  ]);
  if (fs.existsSync(file)) {
    const raw = YAML.parse(fs.readFileSync(file, 'utf8'))?.folders;
    if (!Array.isArray(raw) || raw.length !== folders.length) throw new Error('Kiểm tra data/brain.yaml trước khi gộp kho.');
  }
  if (process.env.AIOS_BRAIN_DIR?.trim() && path.resolve(ROOT, process.env.AIOS_BRAIN_DIR.trim()) !== root) {
    throw new Error('AIOS_BRAIN_DIR đang trỏ tới kho riêng. Kiểm tra cấu hình trước khi chuyển sang Brain OS.');
  }
  for (const f of folders) {
    const own = f.id === 'chinh' ? [old, root] : alias.has(f.id) ? [alias.get(f.id)!] : null;
    if (own ? !own.includes(f.absPath) : f.absPath === root || f.absPath.startsWith(old + path.sep)) {
      throw new Error(`Kho ${f.id} trỏ tới đường dẫn riêng. Giữ nguyên cấu hình, kiểm tra brain.yaml.`);
    }
  }
  const legacy = fs.existsSync(old) && !folders.some((f) => f.absPath === old && f.id !== 'chinh');
  const migrating = legacy || folders.some((f) => alias.has(f.id) || f.absPath === old);
  const other = folders.filter((f) => f.id !== 'chinh' && !alias.has(f.id));
  const rel = path.relative(ROOT, root);
  const target = { id: 'chinh', name: 'Brain OS · Não công ty', absPath: root,
    path: rel.startsWith('..') || path.isAbsolute(rel) ? root : rel.split(path.sep).join('/') };
  if (!migrating && folders.some((f) => f.id === 'chinh') && fs.existsSync(file)) return;
  let backup = '';
  if (migrating) {
    const dir = path.join(ctx.dataDir, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    backup = fs.mkdtempSync(path.join(dir, 'brain-merge-'));
    if (fs.existsSync(file)) fs.copyFileSync(file, path.join(backup, 'brain.yaml'));
    fs.writeFileSync(path.join(backup, 'access.json'), JSON.stringify(ctx.db.prepare('SELECT * FROM brain_bot_access').all()));
  }
  if (legacy) {
    // Preflight every path, including parent directories. Stop instead of overwriting colliding notes.
    const files = new Map<string, string>();
    const visit = (dir: string) => {
      if (fs.lstatSync(dir).isSymbolicLink()) throw new Error(`Liên kết không được phép: ${dir}`);
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const from = path.join(dir, entry.name);
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        if (entry.isDirectory()) { visit(from); continue; }
        if (!entry.isFile()) throw new Error(`Không thể gộp ${from}`);
        const key = path.relative(old, from).split(path.sep).join('/').normalize('NFC');
        const pair = moves.find(([prefix]) => key === prefix || key.startsWith(prefix + '/'));
        const dest = pair ? pair[1] + key.slice(pair[0].length) : BRAIN_AREAS.archive + '/' + key;
        let to = root;
        for (const segment of dest.split('/')) {
          to = path.join(to, segment);
          if (fs.lstatSync(to, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`Liên kết không được phép: ${to}`);
        }
        if (fs.existsSync(to) && !fs.readFileSync(from).equals(fs.readFileSync(to))) throw new Error(`Hai bản khác nhau, giữ nguyên cả hai: ${from} và ${to}`);
        const previous = files.get(to);
        if (previous && !fs.readFileSync(previous).equals(fs.readFileSync(from))) throw new Error(`Hai nguồn khác nhau: ${previous} và ${from}`);
        files.set(to, from);
      }
    };
    visit(old);
    for (const [to, from] of files) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      if (!fs.existsSync(to)) fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
      if (!fs.readFileSync(from).equals(fs.readFileSync(to))) throw new Error(`Không xác minh được bản gộp: ${from}`);
    }
    ctx.log(`Đã đối chiếu ${files.size} tệp từ kho cũ.`);
  }
  ctx.db.transaction(() => {
    if (migrating) {
      if (legacy) applyDb(ctx.db, 'chinh', moves);
      // Retain explicit denials and map the two previous grants to the single, path-scoped vault.
      ctx.db.exec(`INSERT INTO brain_bot_access(bot_id, folder_id, can_read, can_write)
        SELECT bot_id, 'chinh', MAX(CASE WHEN folder_id='brain-os' THEN can_read ELSE 0 END),
          MAX(CASE WHEN folder_id='brain-os-drafts' THEN can_write ELSE 0 END)
        FROM brain_bot_access WHERE folder_id IN ('brain-os','brain-os-drafts') GROUP BY bot_id
        ON CONFLICT(bot_id, folder_id) DO NOTHING;
        DELETE FROM brain_bot_access WHERE folder_id IN ('brain-os','brain-os-drafts');`);
    }
    saveFolders(ctx, [target, ...other]);
  })();
  if (legacy) fs.renameSync(old, path.join(backup, 'brain'));
  if (backup) ctx.log('Bản dự phòng: ' + backup);
}
