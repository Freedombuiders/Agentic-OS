// Bộ nhớ của bot về chủ (docs/BO-NHO.md): mỗi ký ức một file <MEMORY_DIR>/<kieu>/<slug>.md trong thư mục Kho chính,
// mục lục <MEMORY_DIR>/MEMORY.md do máy dựng lại sau mỗi thay đổi. Mọi lần ghi đi qua writeNote/deleteNote (người ghi system:bo-nho).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  looksLikeSecret,
  MEMORY_DIR,
  MEMORY_INDEX,
  MEMORY_TYPE_LABELS,
  MEMORY_TYPES,
  normalizeMemoryText,
  type MemoryAction,
  type MemoryAddInput,
  type MemoryEvent,
  type MemoryItem,
  type MemoryOverview,
  type MemorySaveResult,
  type MemoryType,
  type MemoryUpdateInput,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { buildNote, parseNote } from '../learn/fm.js';
import { getSetting, learnFolder, setSetting } from '../mcp/settings.js';
import { BrainError } from './errors.js';
import { DEFAULT_FOLDER_ID, folderExists, loadFolders } from './folders.js';
import { deleteNote, readNote, writeNote, type Principal } from './notes.js';
import { clip, normalizeRel } from './text.js';
import { seqMap } from "../lib/seq.js";

const SYSTEM: Principal = { kind: 'system', id: 'bo-nho' };
export const INDEX_CAP = 6000;
const K_LEARNING = 'memory.learning';
const MISSING_FOLDER = 'Chưa có thư mục Kho chính: chọn ở Học từ bài đăng › Cài đặt hoặc tạo thư mục "chinh" ở Brains.';

export const isBotBy = (by: string): boolean => by.startsWith('bot');
const nowIso = (): string => new Date().toISOString();
const fingerprint = (text: string): string => crypto.createHash('sha256').update(normalizeMemoryText(text), 'utf8').digest('hex');

export const learningOn = (ctx: ServerContext): boolean => getSetting(ctx, K_LEARNING) !== '0';

export async function setLearning(ctx: ServerContext, on: boolean): Promise<MemoryOverview> {
  setSetting(ctx, K_LEARNING, on ? '1' : '0');
  return await overview(ctx);
}

/** Thư mục Kho chính (cài đặt learn.folder, chưa chọn thì chinh). */
export function memoryFolder(ctx: ServerContext): { id: string; error: string | null } {
  const id = learnFolder(ctx) || DEFAULT_FOLDER_ID;
  try {
    const f = loadFolders(ctx).find((x) => x.id === id);
    if (!f || !folderExists(f)) return { id, error: MISSING_FOLDER };
    return { id, error: null };
  } catch {
    return { id, error: MISSING_FOLDER };
  }
}

function needFolder(ctx: ServerContext): string {
  const f = memoryFolder(ctx);
  if (f.error) throw new BrainError(f.error, 400);
  return f.id;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MEMORY_PATH_RE = new RegExp(`^${escapeRe(MEMORY_DIR)}/([a-z-]+)/([^/]+\\.md)$`, 'i');

/** Chỉ nhận <MEMORY_DIR>/<kieu>/<tên>.md; không bao giờ cho đụng MEMORY.md hay thứ gì ngoài thư mục bộ nhớ. */
export function memoryPath(p: string): string {
  const rel = normalizeRel(p);
  const m = rel ? MEMORY_PATH_RE.exec(rel.normalize('NFC')) : null;
  if (!rel || !m || !(MEMORY_TYPES as readonly string[]).includes(m[1]!) || rel.toLowerCase() === MEMORY_INDEX.toLowerCase() || m[2]!.startsWith('.')) {
    throw new BrainError(`Đường dẫn bộ nhớ không hợp lệ (chỉ ${MEMORY_DIR}/<kiểu>/<tên>.md).`, 400);
  }
  return rel.normalize('NFC');
}

export function slugOf(title: string | undefined, text: string): string {
  const src = title?.trim() || text.trim().split(/\s+/).slice(0, 6).join(' ');
  const slug = normalizeMemoryText(src).replace(/ /g, '-').slice(0, 60).replace(/-+$/, '');
  return slug || 'ky-uc';
}

function toItem(folderId: string, rel: string, text: string): MemoryItem | null {
  const { data, body } = parseNote(text);
  if (data.loai !== 'bo-nho') return null;
  const type = (MEMORY_TYPES as readonly string[]).includes(String(data.kieu)) ? (data.kieu as MemoryType) : (rel.split('/')[1] as MemoryType);
  const str = (v: unknown, d = ''): string => (v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : d);
  return {
    folderId,
    path: rel,
    type,
    title: str(data.tieu_de) || path.basename(rel, '.md'),
    text: body.trim(),
    source: str(data.nguon, 'owner'),
    createdAt: str(data.tao_luc),
    updatedAt: str(data.sua_luc) || str(data.tao_luc),
  };
}

function fileText(item: { type: MemoryType; title: string; text: string; source: string; createdAt: string; updatedAt: string }): string {
  return buildNote({ loai: 'bo-nho', kieu: item.type, tieu_de: item.title, nguon: item.source, tao_luc: item.createdAt, sua_luc: item.updatedAt }, `${item.text}\n`);
}

/** Đọc mọi ký ức từ đĩa (nguồn sự thật), mới sửa trước. */
async function listItems(ctx: ServerContext, folderId: string): Promise<MemoryItem[]> {
  const f = loadFolders(ctx).find((x) => x.id === folderId);
  if (!f) return [];
  const out: MemoryItem[] = [];
  for (const type of MEMORY_TYPES) {
    const dir = path.join(f.absPath, MEMORY_DIR, type);
    let names: string[];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names.sort()) {
      if (!name.endsWith('.md') || name.startsWith('.')) continue;
      try {
        const rel = `${MEMORY_DIR}/${type}/${name}`;
        const it = toItem(folderId, rel, (await readNote(ctx, folderId, rel, SYSTEM)).content);
        if (it) out.push(it);
      } catch {
        /* file hỏng hoặc symlink: bỏ qua */
      }
    }
  }
  return out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : a.path.localeCompare(b.path)));
}

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** Tiêu đề là đầu nội dung (không đặt tiêu đề riêng). */
export const titleFromText = (i: { title: string; text: string }): boolean =>
  oneLine(i.text).startsWith(i.title.replace(/…$/, '').trim());

/** Mục lục: nhóm theo kiểu, trần INDEX_CAP. Vượt thì rút mô tả 100 → 60 → chỉ tiêu đề → cuối cùng mới bỏ dòng cũ nhất. */
export function buildIndex(items: MemoryItem[]): string {
  const render = (desc: number, list: MemoryItem[], dropped: number): string => {
    const lines = ['# Bộ nhớ', ''];
    for (const type of MEMORY_TYPES) {
      const group = list.filter((i) => i.type === type);
      if (!group.length) continue;
      lines.push(`## ${MEMORY_TYPE_LABELS[type].label}`);
      for (const i of group) {
        const rel = i.path.slice(MEMORY_DIR.length + 1);
        // Tiêu đề tự rút từ nội dung: chỉ in nội dung một lần, khỏi lặp chữ trong mục lục.
        if (titleFromText(i)) lines.push(`- [${clip(oneLine(i.text), Math.max(desc, 60)).replace(/[\[\]]/g, '')}](${rel})`);
        else lines.push(`- [${i.title.replace(/[\[\]]/g, '')}](${rel})${desc ? `: ${clip(oneLine(i.text), desc)}` : ''}`);
      }
      lines.push('');
    }
    if (dropped) lines.push(`(còn ${dropped} ký ức nữa, gọi bo_nho với q để tìm)`);
    return lines.join('\n').trimEnd() + '\n';
  };
  for (const desc of [100, 60, 0]) {
    const t = render(desc, items, 0);
    if (t.length <= INDEX_CAP) return t;
  }
  const byAge = [...items].sort((a, b) => (a.updatedAt < b.updatedAt ? -1 : 1)); // cũ nhất bỏ trước
  let dropped = 0;
  let list = items;
  while (list.length > 0) {
    const t = render(0, list, dropped);
    if (t.length <= INDEX_CAP) return t;
    const gone = byAge[dropped]!;
    list = list.filter((i) => i.path !== gone.path);
    dropped++;
  }
  return render(0, [], dropped);
}

export async function indexText(ctx: ServerContext): Promise<string> {
  const f = memoryFolder(ctx);
  if (f.error) return '';
  const items = await listItems(ctx, f.id);
  return items.length ? buildIndex(items) : '';
}

async function rebuildIndex(ctx: ServerContext, folderId: string): Promise<void> {
  try {
    await writeNote(ctx, folderId, MEMORY_INDEX, buildIndex(await listItems(ctx, folderId)), { overwrite: true, message: 'Dựng lại mục lục bộ nhớ' }, SYSTEM);
  } catch (e) {
    ctx.log(`bo-nho: dựng mục lục lỗi (${e instanceof Error ? e.message : e})`);
  }
}

interface EventRow {
  id: number;
  folder_id: string;
  path: string;
  action: MemoryAction;
  title: string;
  before_text: string | null;
  after_text: string | null;
  by: string;
  at: string;
  undone_at: string | null;
}

async function record(ctx: ServerContext, folderId: string, rel: string, action: MemoryAction, title: string, before: string | null, after: string | null, by: string): Promise<number> {
  return Number((await ctx.db.prepare('INSERT INTO memory_events (folder_id, path, action, title, before_text, after_text, by, at) VALUES (?,?,?,?,?,?,?,?)').run(folderId, rel, action, title, before, after, by, nowIso())).lastInsertRowid);
}

async function currentText(ctx: ServerContext, folderId: string, rel: string): Promise<string | null> {
  try {
    return (await readNote(ctx, folderId, rel, SYSTEM)).content;
  } catch {
    return null;
  }
}

async function canUndoRow(ctx: ServerContext, r: EventRow): Promise<boolean> {
  if (r.undone_at || r.action === 'undo') return false;
  const later = await ctx.db.prepare("SELECT 1 FROM memory_events WHERE folder_id = ? AND path = ? AND id > ? AND action != 'undo' AND undone_at IS NULL LIMIT 1").get(r.folder_id, r.path, r.id);
  if (later) return false;
  const cur = await currentText(ctx, r.folder_id, r.path);
  return r.action === 'forget' ? cur === null : cur !== null && cur === r.after_text;
}

const toEvent = async (ctx: ServerContext, r: EventRow): Promise<MemoryEvent> => ({ id: r.id, action: r.action, path: r.path, title: r.title, by: r.by, at: r.at, undoneAt: r.undone_at, canUndo: await canUndoRow(ctx, r) });

async function eventById(ctx: ServerContext, id: number): Promise<MemoryEvent | null> {
  const r = (await ctx.db.prepare('SELECT * FROM memory_events WHERE id = ?').get(id)) as EventRow | undefined;
  return r ? await toEvent(ctx, r) : null;
}

export async function overview(ctx: ServerContext): Promise<MemoryOverview> {
  const f = memoryFolder(ctx);
  const learning = learningOn(ctx);
  if (f.error) return { folderId: f.id, error: f.error, learning, items: [], events: [], indexText: '' };
  const items = await listItems(ctx, f.id);
  const rows = (await ctx.db.prepare('SELECT * FROM memory_events WHERE folder_id = ? ORDER BY id DESC LIMIT 40').all(f.id)) as EventRow[];
  return { folderId: f.id, error: null, learning, items, events: await seqMap(rows, async (r) => await toEvent(ctx, r)), indexText: items.length ? buildIndex(items) : '' };
}

const refuse = (message: string): MemorySaveResult => ({ item: null, event: null, message });

async function gate(ctx: ServerContext, by: string, text: string): Promise<MemorySaveResult | null> {
  if (isBotBy(by) && !learningOn(ctx)) return refuse('Chủ đang tắt "Cho bot ghi nhớ" nên chưa ghi được. Nói với chủ nếu muốn bật lại.');
  if (looksLikeSecret(text)) return refuse('Chữ này giống khoá hoặc mật khẩu nên không lưu vào bộ nhớ.');
  if (await ctx.db.prepare('SELECT 1 FROM memory_forgotten WHERE fingerprint = ?').get(fingerprint(text))) return refuse('Chủ đã bảo quên điều này nên không nhớ lại.');
  return null;
}

const sourceOf = (by: string): string => by;

export async function remember(ctx: ServerContext, input: MemoryAddInput, by: string): Promise<MemorySaveResult> {
  const f = memoryFolder(ctx);
  if (f.error) return refuse(f.error);
  const text = input.text.trim();
  const blocked = await gate(ctx, by, `${input.title ?? ''}\n${text}`) ?? await gate(ctx, by, text);
  if (blocked) return blocked;
  const items = await listItems(ctx, f.id);
  const norm = normalizeMemoryText(text);
  const dup = items.find((i) => normalizeMemoryText(i.text) === norm);
  if (dup) return { item: dup, event: null, message: `Đã có sẵn: ${dup.title}` };
  const rel = `${MEMORY_DIR}/${input.type}/${slugOf(input.title, text)}.md`;
  const existing = items.find((i) => i.path === rel);
  const at = nowIso();
  const title = input.title?.trim() || clip(oneLine(text), 60);
  const item = { type: input.type, title, text, source: sourceOf(by), createdAt: existing?.createdAt || at, updatedAt: at };
  const out = fileText(item);
  if (existing) {
    const before = await currentText(ctx, f.id, rel);
    await writeNote(ctx, f.id, rel, out, { overwrite: true, message: `Bộ nhớ: sửa ${rel}` }, SYSTEM);
    const id = await record(ctx, f.id, rel, 'update', title, before, out, by);
    await rebuildIndex(ctx, f.id);
    return { item: toItem(f.id, rel, out), event: await eventById(ctx, id), message: `Đã sửa: ${title}` };
  }
  await writeNote(ctx, f.id, rel, out, { message: `Bộ nhớ: thêm ${rel}` }, SYSTEM);
  const id = await record(ctx, f.id, rel, 'add', title, null, out, by);
  await rebuildIndex(ctx, f.id);
  return { item: toItem(f.id, rel, out), event: await eventById(ctx, id), message: `Đã nhớ: ${title}` };
}

export async function update(ctx: ServerContext, input: MemoryUpdateInput, by: string): Promise<MemorySaveResult> {
  const folderId = needFolder(ctx);
  const rel = memoryPath(input.path);
  const before = await currentText(ctx, folderId, rel);
  const old = before === null ? null : toItem(folderId, rel, before);
  if (!old) throw new BrainError('Không tìm thấy ký ức này.', 404);
  const newText = input.text?.trim() ?? old.text;
  const blocked = await gate(ctx, by, newText);
  if (blocked) return blocked;
  const type = input.type ?? old.type;
  const title = input.title?.trim() || old.title;
  const newRel = type === old.type ? rel : `${MEMORY_DIR}/${type}/${path.basename(rel)}`;
  if (newRel !== rel && await currentText(ctx, folderId, newRel) !== null) throw new BrainError('Đã có ký ức cùng tên ở nhóm kia.', 409);
  if (newText === old.text && title === old.title && type === old.type) return { item: old, event: null, message: `Không có gì đổi: ${old.title}` };
  const out = fileText({ type, title, text: newText, source: old.source, createdAt: old.createdAt, updatedAt: nowIso() });
  await writeNote(ctx, folderId, newRel, out, newRel === rel ? { overwrite: true, message: `Bộ nhớ: sửa ${newRel}` } : { message: `Bộ nhớ: chuyển ${rel} sang ${newRel}` }, SYSTEM);
  if (newRel !== rel) await deleteNote(ctx, folderId, rel, SYSTEM, `Bộ nhớ: chuyển ${rel} sang ${newRel}`);
  const id = await record(ctx, folderId, newRel, 'update', title, before, out, by);
  await rebuildIndex(ctx, folderId);
  return { item: toItem(folderId, newRel, out), event: await eventById(ctx, id), message: `Đã sửa: ${title}` };
}

export async function forget(ctx: ServerContext, p: string, by: string): Promise<MemorySaveResult> {
  const folderId = needFolder(ctx);
  const rel = memoryPath(p);
  if (isBotBy(by) && !learningOn(ctx)) return refuse('Chủ đang tắt "Cho bot ghi nhớ" nên bot chưa quên được. Nói với chủ.');
  const before = await currentText(ctx, folderId, rel);
  const old = before === null ? null : toItem(folderId, rel, before);
  if (!old) throw new BrainError('Không tìm thấy ký ức này.', 404);
  await deleteNote(ctx, folderId, rel, SYSTEM, `Bộ nhớ: quên ${rel}`);
  await ctx.db.prepare('INSERT OR REPLACE INTO memory_forgotten (fingerprint, at) VALUES (?,?)').run(fingerprint(old.text), nowIso());
  const id = await record(ctx, folderId, rel, 'forget', old.title, before, null, by);
  await rebuildIndex(ctx, folderId);
  return { item: null, event: await eventById(ctx, id), message: `Đã quên: ${old.title}` };
}

export async function undo(ctx: ServerContext, eventId: number, by: string): Promise<MemorySaveResult> {
  const folderId = needFolder(ctx);
  const r = (await ctx.db.prepare('SELECT * FROM memory_events WHERE id = ? AND folder_id = ?').get(eventId, folderId)) as EventRow | undefined;
  if (!r) throw new BrainError('Không tìm thấy thay đổi này.', 404);
  if (!await canUndoRow(ctx, r)) throw new BrainError('Không hoàn tác được: đã hoàn tác hoặc ký ức đã đổi tiếp sau đó.', 409);
  let item: MemoryItem | null = null;
  if (r.action === 'add') {
    await deleteNote(ctx, folderId, r.path, SYSTEM, `Bộ nhớ: hoàn tác thêm ${r.path}`);
  } else {
    const before = r.before_text!;
    const prev = toItem(folderId, r.path, before);
    const backRel = prev ? `${MEMORY_DIR}/${prev.type}/${path.basename(r.path)}` : r.path;
    await writeNote(ctx, folderId, backRel, before, backRel === r.path ? { overwrite: true, message: `Bộ nhớ: hoàn tác ${backRel}` } : { message: `Bộ nhớ: hoàn tác ${backRel}` }, SYSTEM);
    if (backRel !== r.path && r.action === 'update') await deleteNote(ctx, folderId, r.path, SYSTEM, `Bộ nhớ: hoàn tác ${backRel}`);
    if (r.action === 'forget' && prev) await ctx.db.prepare('DELETE FROM memory_forgotten WHERE fingerprint = ?').run(fingerprint(prev.text));
    item = prev ? { ...prev, path: backRel } : null;
  }
  await ctx.db.prepare('UPDATE memory_events SET undone_at = ? WHERE id = ?').run(nowIso(), r.id);
  const id = await record(ctx, folderId, r.path, 'undo', r.title, r.after_text, r.before_text, by);
  await rebuildIndex(ctx, folderId);
  return { item, event: await eventById(ctx, id), message: `Đã hoàn tác: ${r.title}` };
}

/** Ký ức khớp q (mọi từ, không thì một từ), không phân biệt dấu. */
export async function searchMemory(ctx: ServerContext, q: string): Promise<MemoryItem[]> {
  const f = memoryFolder(ctx);
  if (f.error) return [];
  const words = normalizeMemoryText(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  const items = (await listItems(ctx, f.id)).map((i) => ({ i, hay: normalizeMemoryText(`${i.title} ${i.text}`) }));
  const all = items.filter((x) => words.every((w) => x.hay.includes(w)));
  return (all.length ? all : items.filter((x) => words.some((w) => w.length > 2 && x.hay.includes(w)))).map((x) => x.i);
}
