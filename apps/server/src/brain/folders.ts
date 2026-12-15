// Thư mục kiến thức khai báo trong <dataDir>/brain.yaml. Có thể trỏ vào vault Obsidian thật.
// Thêm / sửa / gỡ chỉ đổi file cấu hình và chỉ mục; không bao giờ tạo hay xoá file của chủ trên đĩa.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import type { BrainFolder, BrainFolderInput, BrainFolderPatch, BrainFolderView, DirListing } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { ROOT } from '../env.js';
import { BrainError } from './errors.js';
import { getBrainState } from './state.js';

export const DEFAULT_FOLDER_ID = 'chinh';
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const configFile = (ctx: ServerContext): string => path.join(ctx.dataDir, 'brain.yaml');

export function expandHome(p: string): string {
  return p === '~' ? os.homedir() : p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
}
/** Đường dẫn tương đối tính từ gốc repo; hỗ trợ ~. */
export const resolveAbs = (p: string): string => path.resolve(ROOT, expandHome(p));

/** Thư mục mặc định: AIOS_BRAIN_DIR nếu đặt, không thì data/brain-os (cùng thư mục tính năng Sản phẩm đang dùng). */
function defaultFolder(ctx: ServerContext): BrainFolder {
  const env = process.env.AIOS_BRAIN_DIR?.trim();
  const p = env || (path.resolve(ctx.dataDir) === path.join(ROOT, 'data') ? 'data/brain-os' : path.join(ctx.dataDir, 'brain-os'));
  return { id: DEFAULT_FOLDER_ID, name: env ? 'Kho chính' : 'Brain OS · Não công ty', path: p, absPath: resolveAbs(p) };
}

interface Raw {
  id?: unknown;
  name?: unknown;
  path?: unknown;
  description?: unknown;
}

function readRaw(ctx: ServerContext): Raw[] | null {
  let text: string;
  try {
    text = fs.readFileSync(configFile(ctx), 'utf8');
  } catch {
    return null; // chưa có file
  }
  try {
    const doc = YAML.parse(text) as { folders?: unknown } | null;
    return Array.isArray(doc?.folders) ? (doc.folders as Raw[]) : [];
  } catch {
    ctx.log('brain: brain.yaml không phải YAML hợp lệ, tạm coi là chưa có thư mục nào');
    return [];
  }
}

function toFolder(r: Raw): BrainFolder | null {
  if (typeof r.id !== 'string' || !ID_RE.test(r.id) || typeof r.path !== 'string' || !r.path.trim()) return null;
  return {
    id: r.id,
    name: typeof r.name === 'string' && r.name.trim() ? r.name : r.id,
    path: r.path,
    absPath: resolveAbs(r.path),
    ...(typeof r.description === 'string' && r.description ? { description: r.description } : {}),
  };
}

/** Danh sách thư mục. Chưa có brain.yaml thì trả mặc định (chưa ghi file: gọi ensureConfig). Bỏ qua id trùng. */
export function loadFolders(ctx: ServerContext): BrainFolder[] {
  const raw = readRaw(ctx);
  if (raw === null) return ctx.dataDir ? [defaultFolder(ctx)] : [];
  const seen = new Set<string>();
  const out: BrainFolder[] = [];
  for (const r of raw) {
    const f = toFolder(r);
    if (!f || seen.has(f.id)) continue;
    seen.add(f.id);
    out.push(f);
  }
  return out;
}

export function getFolder(ctx: ServerContext, id: string): BrainFolder {
  const f = loadFolders(ctx).find((x) => x.id === id);
  if (!f) throw new BrainError(`Không có thư mục kiến thức "${id}".`, 404);
  return f;
}

export function saveFolders(ctx: ServerContext, list: BrainFolder[]): void {
  const doc = { folders: list.map((f) => ({ id: f.id, name: f.name, path: f.path, ...(f.description ? { description: f.description } : {}) })) };
  fs.mkdirSync(ctx.dataDir, { recursive: true });
  const file = configFile(ctx);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `# Thư mục Kho kiến thức. Sửa trong app (Kho kiến thức › Thư mục) hoặc sửa tay, app tự nạp lại.\n${YAML.stringify(doc)}`);
  fs.renameSync(tmp, file);
}

/** Chưa có brain.yaml thì tạo với thư mục mặc định. Không tạo thư mục kiến thức trên đĩa. */
export function ensureConfig(ctx: ServerContext): void {
  if (!ctx.dataDir || fs.existsSync(configFile(ctx))) return;
  saveFolders(ctx, [defaultFolder(ctx)]);
}

function slugify(name: string): string {
  const s = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return s || 'thu-muc';
}

function checkDup(list: BrainFolder[], f: { id?: string; absPath: string }, selfId?: string): void {
  for (const o of list) {
    if (o.id === selfId) continue;
    if (f.id && o.id === f.id) throw new BrainError(`Đã có thư mục mang id "${f.id}".`, 409);
    if (o.absPath === f.absPath) throw new BrainError(`Đường dẫn này đã được thêm (thư mục "${o.name}").`, 409);
  }
}

export function createFolder(ctx: ServerContext, input: BrainFolderInput): BrainFolder {
  ensureConfig(ctx);
  const list = loadFolders(ctx);
  const absPath = resolveAbs(input.path);
  let id = input.id;
  if (id) checkDup(list, { id, absPath });
  else {
    checkDup(list, { absPath });
    const base = slugify(input.name);
    id = base;
    for (let n = 2; list.some((f) => f.id === id); n++) id = `${base}-${n}`;
  }
  const f: BrainFolder = { id, name: input.name, path: input.path, absPath, ...(input.description ? { description: input.description } : {}) };
  saveFolders(ctx, [...list, f]);
  return f;
}

export function updateFolder(ctx: ServerContext, id: string, patch: BrainFolderPatch): BrainFolder {
  const list = loadFolders(ctx);
  const cur = list.find((f) => f.id === id);
  if (!cur) throw new BrainError(`Không có thư mục kiến thức "${id}".`, 404);
  const p = patch.path ?? cur.path;
  const next: BrainFolder = {
    id,
    name: patch.name ?? cur.name,
    path: p,
    absPath: resolveAbs(p),
    ...((patch.description !== undefined ? patch.description : cur.description) ? { description: patch.description !== undefined ? patch.description : cur.description } : {}),
  };
  checkDup(list, next, id);
  saveFolders(ctx, list.map((f) => (f.id === id ? next : f)));
  return next;
}

/** Gỡ khỏi cấu hình và chỉ mục (và quyền bot). File trên đĩa giữ nguyên. */
export function removeFolder(ctx: ServerContext, id: string): void {
  const list = loadFolders(ctx);
  if (!list.some((f) => f.id === id)) throw new BrainError(`Không có thư mục kiến thức "${id}".`, 404);
  saveFolders(ctx, list.filter((f) => f.id !== id));
  ctx.db.transaction(() => {
    ctx.db.prepare('DELETE FROM brain_docs WHERE folder_id = ?').run(id);
    ctx.db.prepare('DELETE FROM brain_links WHERE folder_id = ?').run(id);
    ctx.db.prepare('DELETE FROM brain_bot_access WHERE folder_id = ?').run(id);
  })();
}

export function folderExists(f: BrainFolder): boolean {
  try {
    return fs.statSync(f.absPath).isDirectory();
  } catch {
    return false;
  }
}

export function folderView(ctx: ServerContext, f: BrainFolder, access: { readers: string[]; writers: string[] }): BrainFolderView {
  const exists = folderExists(f);
  const docs = (ctx.db.prepare('SELECT COUNT(*) AS n FROM brain_docs WHERE folder_id = ?').get(f.id) as { n: number }).n;
  return {
    ...f,
    exists,
    isVault: exists && fs.existsSync(path.join(f.absPath, '.obsidian')),
    isGitRepo: exists && getBrainState(ctx).git.isRepoSync(f.absPath),
    docs,
    readers: access.readers,
    writers: access.writers,
  };
}

// ---------------------------------------------------------------- duyệt thư mục trên máy

const MAX_DIRS = 500;
const isInside = (root: string, target: string) => target === root || target.startsWith(root + path.sep);

/** Chỉ liệt kê thư mục (không bao giờ tên file hay nội dung), chỉ trong thư mục người dùng. */
export function listDirs(requested: string | undefined, opts: { home?: string } = {}): DirListing {
  const home = fs.realpathSync(opts.home ?? os.homedir());
  const raw = requested?.trim() ? expandHome(requested.trim()) : home;
  if (!path.isAbsolute(raw)) throw new BrainError('Đường dẫn phải là đường dẫn tuyệt đối hoặc bắt đầu bằng ~.');
  let real: string;
  try {
    real = fs.realpathSync(raw);
  } catch {
    throw new BrainError('Thư mục không tồn tại.', 404);
  }
  if (!isInside(home, real)) throw new BrainError('Chỉ được duyệt thư mục bên trong thư mục người dùng.', 403);
  if (!fs.statSync(real).isDirectory()) throw new BrainError('Đây không phải là thư mục.');
  const dirs: DirListing['dirs'] = [];
  for (const e of fs.readdirSync(real, { withFileTypes: true })) {
    if (dirs.length >= MAX_DIRS) break;
    if (e.name.startsWith('.')) continue;
    const abs = path.join(real, e.name);
    let isDir = e.isDirectory();
    if (e.isSymbolicLink()) {
      try {
        const target = fs.realpathSync(abs);
        isDir = isInside(home, target) && fs.statSync(target).isDirectory();
      } catch {
        isDir = false;
      }
    }
    if (!isDir) continue;
    dirs.push({ name: e.name, path: abs, isVault: fs.existsSync(path.join(abs, '.obsidian')) });
  }
  dirs.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  return { path: real, parent: real === home ? null : path.dirname(real), dirs };
}
