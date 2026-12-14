// Dịch vụ ghi chú: nơi DUY NHẤT ghi file .md của Kho kiến thức. Ghi atomic (file tạm + rename),
// chống ghi đè theo hash/mtime (lệch = 409), chặn thoát khỏi thư mục, kiểm quyền bot.
//
// Người ghi (Principal) không bao giờ do người gọi tự khai trong dữ liệu: owner (qua API web), bot:<id> (bots.id),
// system:<tên> (một tính năng của app làm theo yêu cầu rõ ràng của chủ).
// Sau khi ghi: lập chỉ mục riêng file đó, phát sự kiện `changed`, nhớ hash để watcher bỏ qua, xếp hàng commit git.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BrainFile } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { canBotRead, canBotWrite, isBotReadOnly } from './access.js';
import { BrainError } from './errors.js';
import { getFolder } from './folders.js';
import { indexPaths } from './index.js';
import { emitChanged, getBrainState, rememberOwn } from './state.js';
import { hasSkippedSegment, MAX_FILE_BYTES, normalizeRel } from './text.js';

export type Principal = { kind: 'owner' } | { kind: 'bot'; id: string } | { kind: 'system'; id: string };
export const principalName = (p: Principal): string => (p.kind === 'owner' ? 'owner' : `${p.kind}:${p.id}`);

export interface WriteOpts {
  /** Ghi chú đã có phải đưa bản đã đọc (hash và/hoặc mtime), hoặc overwrite: true. */
  expectHash?: string;
  expectMtimeMs?: number;
  overwrite?: boolean;
  /** thông điệp commit git */
  message?: string;
}

export const hashOf = (text: string): string => crypto.createHash('sha256').update(text, 'utf8').digest('hex');

const within = (root: string, target: string) => target === root || target.startsWith(root + path.sep);

/** Tổ tiên sâu nhất còn tồn tại của `target`, đã giải symlink. */
function realAncestor(target: string): string {
  let cur = target;
  for (;;) {
    try {
      return fs.realpathSync(cur);
    } catch {
      const up = path.dirname(cur);
      if (up === cur) return cur;
      cur = up;
    }
  }
}

interface Resolved {
  root: string;
  rel: string;
  abs: string;
}
interface Current {
  text: string;
  st: fs.Stats;
  hash: string;
}

/** Ném lỗi nếu có đoạn nào dưới root là symlink hoặc đường dẫn thật thoát khỏi root. */
function checkSegments(root: string, rel: string): void {
  let cur = root;
  for (const seg of rel.split('/')) {
    cur = path.join(cur, seg);
    let st: fs.Stats;
    try {
      st = fs.lstatSync(cur);
    } catch {
      break; // phần còn lại chưa tồn tại
    }
    if (st.isSymbolicLink()) throw new BrainError('Đường dẫn đi qua liên kết tượng trưng (symlink), đã chặn.', 400);
  }
  if (!within(root, realAncestor(path.join(root, ...rel.split('/'))))) throw new BrainError('Đường dẫn trỏ ra ngoài thư mục kiến thức, đã chặn.', 400);
}

/** Đường dẫn chuẩn trong thư mục: không `..`, không tuyệt đối, không symlink, chỉ .md, không đi vào thư mục ẩn. */
function resolve(ctx: ServerContext, folderId: string, relPath: string): Resolved {
  const rel = normalizeRel(relPath);
  if (rel === null || rel === '') throw new BrainError('Đường dẫn không hợp lệ: không được dùng "..", đường dẫn tuyệt đối hoặc để trống.', 400);
  if (!rel.toLowerCase().endsWith('.md')) throw new BrainError('Chỉ được ghi file Markdown (.md).', 400);
  if (hasSkippedSegment(rel)) throw new BrainError('Không dùng được thư mục ẩn (bắt đầu bằng ".") hoặc node_modules.', 400);
  const f = getFolder(ctx, folderId);
  let root: string;
  try {
    root = fs.realpathSync(f.absPath);
  } catch {
    throw new BrainError(`Thư mục "${folderId}" chưa tồn tại trên máy.`, 400);
  }
  checkSegments(root, rel);
  return { root, rel, abs: path.join(root, ...rel.split('/')) };
}

function current(abs: string): Current | undefined {
  let st: fs.Stats;
  try {
    st = fs.lstatSync(abs);
  } catch {
    return undefined;
  }
  if (!st.isFile()) return undefined;
  if (st.size > MAX_FILE_BYTES) throw new BrainError('Ghi chú quá lớn (trên 1 MB).', 400);
  const text = fs.readFileSync(abs, 'utf8');
  return { text, st, hash: hashOf(text) };
}

const toFile = (folder: string, rel: string, text: string, mtimeMs: number, hash = hashOf(text)): BrainFile => ({ folder, path: rel, content: text, mtimeMs, hash });
const conflict = (msg = 'Ghi chú đã bị sửa ở nơi khác. Tải lại rồi sửa tiếp.') => new BrainError(msg, 409);

function checkExpected(cur: Current | undefined, o: WriteOpts, label: string): void {
  const hasExpect = o.expectMtimeMs !== undefined || o.expectHash !== undefined;
  if (!cur) {
    if (hasExpect) throw conflict('Ghi chú đã bị xoá hoặc đổi tên ở nơi khác.');
    return;
  }
  if (!hasExpect) {
    if (o.overwrite) return;
    throw new BrainError(`Ghi chú ${label} đã có: cần gửi kèm expectHash (hoặc expectMtimeMs) của bản đã đọc.`, 400);
  }
  // hash quyết định khi có (mtime một mình sót hai lần ghi trong cùng mili giây); không thì so mili giây nguyên
  if (o.expectHash !== undefined) {
    if (o.expectHash !== cur.hash) throw conflict();
  } else if (Math.floor(cur.st.mtimeMs) !== Math.floor(o.expectMtimeMs!)) throw conflict();
}

/** Windows: rename đè file có thể ném EPERM/EACCES/EBUSY khi tiến trình khác (antivirus, indexer, watcher) đang giữ handle. Thử lại ngắn, tối đa ~1,5 s. */
function renameRetry(from: string, to: string): void {
  const deadline = Date.now() + 1500;
  for (let wait = 5; ; wait = Math.min(wait * 2, 100)) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (process.platform !== 'win32' || !(code === 'EPERM' || code === 'EACCES' || code === 'EBUSY') || Date.now() >= deadline) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait);
    }
  }
}

/** File tạm cùng thư mục rồi rename (hoặc hard link khi tạo mới): không bao giờ để lại ghi chú ghi dở. */
function atomicWrite(r: Resolved, text: string, prev: Current | undefined, exclusive: boolean): fs.Stats {
  if (Buffer.byteLength(text) > MAX_FILE_BYTES) throw new BrainError('Nội dung quá lớn (trên 1 MB).', 400);
  const dir = path.dirname(r.abs);
  fs.mkdirSync(dir, { recursive: true });
  checkSegments(r.root, r.rel); // thư mục cha symlink chỉ có thể xuất hiện lúc này
  // đọc lại ngay trước khi ghi: gì đổi từ lúc đọc là xung đột
  const now = current(r.abs);
  if (exclusive ? now !== undefined : now?.hash !== prev?.hash || (now && prev && now.st.mtimeMs !== prev.st.mtimeMs)) throw conflict(exclusive ? `Ghi chú ${r.rel} đã có.` : undefined);
  // tên bắt đầu bằng "." nên chỉ mục và watcher đều bỏ qua
  const tmp = path.join(dir, `.${path.basename(r.abs)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.aios-tmp`);
  try {
    fs.writeFileSync(tmp, text, { flag: 'wx', ...(prev ? { mode: prev.st.mode & 0o777 } : {}) });
    if (exclusive) {
      try {
        fs.linkSync(tmp, r.abs); // lỗi nếu file vừa xuất hiện
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw conflict(`Ghi chú ${r.rel} đã có.`);
        throw e;
      }
      fs.unlinkSync(tmp);
    } else renameRetry(tmp, r.abs);
  } catch (e) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* đã mất */
    }
    throw e;
  }
  return fs.statSync(r.abs);
}

async function guardRead(ctx: ServerContext, p: Principal, folderId: string): Promise<void> {
  if (p.kind === 'bot' && !await canBotRead(ctx, p.id, folderId)) throw new BrainError(`Bot không có quyền đọc thư mục "${folderId}".`, 403);
}
async function guardWrite(ctx: ServerContext, p: Principal, folderId: string, rel: string): Promise<void> {
  if (p.kind !== 'bot') return;
  if (isBotReadOnly(rel)) throw new BrainError(`Bot không được ghi ${folderId}/${rel}: chỉ chủ tạo và sửa công thức.`, 403);
  if (!await canBotWrite(ctx, p.id, folderId, rel)) throw new BrainError(`Bot không có quyền ghi ${folderId}/${rel}.`, 403);
}

export async function readNote(ctx: ServerContext, folderId: string, relPath: string, p: Principal = { kind: 'owner' }): Promise<BrainFile> {
  const r = resolve(ctx, folderId, relPath);
  await guardRead(ctx, p, folderId);
  const cur = current(r.abs);
  if (!cur) throw new BrainError(`Không tìm thấy ghi chú ${folderId}/${r.rel}.`, 404);
  return toFile(folderId, r.rel, cur.text, cur.st.mtimeMs, cur.hash);
}

/** Sau khi file đã ghi: chỉ mục, sự kiện, commit. Lỗi ở đây không được biến một lần ghi tốt thành lỗi. */
async function afterWrite(ctx: ServerContext, p: Principal, folderId: string, r: Resolved, message: string): Promise<void> {
  try {
    await indexPaths(ctx, getFolder(ctx, folderId), [r.rel]);
  } catch (e) {
    ctx.log(`brain: lập chỉ mục ghi chú vừa đổi lỗi (${e instanceof Error ? e.message : e})`);
  }
  emitChanged(ctx, { folderId, paths: [r.rel], by: principalName(p) });
  getBrainState(ctx).commits.add(r.root, [r.rel], message, principalName(p));
}

async function commit(ctx: ServerContext, p: Principal, folderId: string, r: Resolved, text: string, prev: Current | undefined, message: string): Promise<BrainFile> {
  const st = atomicWrite(r, text, prev, !prev);
  const file = toFile(folderId, r.rel, text, st.mtimeMs);
  rememberOwn(ctx, folderId, r.rel, file.hash);
  await afterWrite(ctx, p, folderId, r, message);
  return file;
}

/** Ghi cả file (trình soạn ghi chú). Tạo file thiếu; file đã có cần expectHash/expectMtimeMs hoặc overwrite. */
export async function writeNote(ctx: ServerContext, folderId: string, relPath: string, content: string, o: WriteOpts = {}, p: Principal = { kind: 'owner' }): Promise<BrainFile> {
  const r = resolve(ctx, folderId, relPath);
  await guardWrite(ctx, p, folderId, r.rel);
  const cur = current(r.abs);
  checkExpected(cur, o, `${folderId}/${r.rel}`);
  if (cur && content === cur.text) return toFile(folderId, r.rel, cur.text, cur.st.mtimeMs, cur.hash);
  return await commit(ctx, p, folderId, r, content, cur, o.message ?? `Sửa ${r.rel}`);
}

/** Đưa ghi chú về như ngay trước commit `hash` (một lần ghi bình thường: chỉ mục, sự kiện, commit mới). Hoàn tác là chủ chủ động nên ghi đè bản hiện tại. */
export async function revertNote(ctx: ServerContext, folderId: string, relPath: string, hash: string, p: Principal = { kind: 'owner' }): Promise<BrainFile> {
  const r = resolve(ctx, folderId, relPath);
  await guardWrite(ctx, p, folderId, r.rel);
  const git = getBrainState(ctx).git;
  let before: string | undefined;
  try {
    before = git.contentBefore(r.root, r.rel, hash);
  } catch (e) {
    throw new BrainError(e instanceof Error ? e.message : 'Không hoàn tác được.', 400);
  }
  if (before === undefined) throw new BrainError(`Ghi chú ${r.rel} chưa có trước commit ${hash.slice(0, 7)}, không có bản để khôi phục.`, 400);
  const cur = current(r.abs);
  if (cur && cur.text === before) return toFile(folderId, r.rel, cur.text, cur.st.mtimeMs, cur.hash);
  return await commit(ctx, p, folderId, r, before, cur, `Hoàn tác ${r.rel} về trước ${hash.slice(0, 7)}`);
}

/** Xoá ghi chú (cùng cách an toàn như ghi): trong thư mục, không symlink, bot có quyền ghi. Gỡ khỏi chỉ mục, phát sự kiện, xếp hàng commit. */
export async function deleteNote(ctx: ServerContext, folderId: string, relPath: string, p: Principal = { kind: 'owner' }, message?: string): Promise<void> {
  const r = resolve(ctx, folderId, relPath);
  await guardWrite(ctx, p, folderId, r.rel);
  const cur = current(r.abs);
  if (!cur) throw new BrainError(`Không tìm thấy ghi chú ${folderId}/${r.rel}.`, 404);
  fs.unlinkSync(r.abs);
  await afterWrite(ctx, p, folderId, r, message ?? `Xoá ${r.rel}`); // indexPaths thấy file mất thì gỡ khỏi chỉ mục
}

/** Lịch sử git của ghi chú; [] khi thư mục không phải repo. */
export function noteHistory(ctx: ServerContext, folderId: string, relPath: string, limit = 20) {
  const r = resolve(ctx, folderId, relPath);
  return getBrainState(ctx).git.history(r.root, r.rel, limit);
}
