// Quyền của bot với thư mục kiến thức (bảng brain_bot_access).
// Bot không có dòng nào = đọc mọi thư mục, không ghi đâu cả. Thư mục công thức (BRAIN_PATHS.formulas) luôn chỉ đọc với bot.
import path from 'node:path';
import { BRAIN_DRAFTS, BUSINESS_BRAIN, BRAIN_PATHS, inBrainDir, type BrainBotAccess, type BrainBotAccessInput } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { BrainError } from './errors.js';
import { loadFolders } from './folders.js';
import { normalizeRel } from './text.js';

/** Bản cũ `cong-thuc/` vẫn giữ chỉ đọc phòng khi kho khác còn bố cục cũ. */
export const BOT_READ_ONLY_DIRS = [BRAIN_PATHS.formulas, 'cong-thuc'] as const;

/** File nằm trong thư mục công thức (không phân biệt hoa thường, NFC/NFD: trên đĩa macOS là cùng file). */
export function isBotReadOnly(rel: string): boolean {
  return BOT_READ_ONLY_DIRS.some((d) => rel.length > d.length && inBrainDir(rel, d));
}

interface Row {
  folder_id: string;
  can_read: number;
  can_write: number;
}
const rowsOf = (ctx: ServerContext, botId: string) =>
  ctx.db.prepare('SELECT folder_id, can_read, can_write FROM brain_bot_access WHERE bot_id = ?').all(botId) as Row[];

/** Thư mục bot đọc được (null = mọi thư mục) và ghi được. */
export function botFolders(ctx: ServerContext, botId: string): { read: Set<string> | null; write: Set<string> } {
  const rows = rowsOf(ctx, botId);
  if (!rows.length) return { read: null, write: new Set() };
  return { read: new Set(rows.filter((r) => r.can_read).map((r) => r.folder_id)), write: new Set(rows.filter((r) => r.can_write).map((r) => r.folder_id)) };
}

/** The owner opens all seven layers. Only company notes are shared with assistants. */
export function companyFolder(ctx: ServerContext): string | undefined {
  if (!ctx.dataDir) return undefined;
  return loadFolders(ctx).find((f) => f.absPath === path.resolve(ctx.dataDir, 'brain-os'))?.id;
}

export function companyPath(rel: string): boolean {
  const clean = normalizeRel(rel);
  return !!clean && inBrainDir(clean, BUSINESS_BRAIN);
}

export function canBotRead(ctx: ServerContext, botId: string, folderId: string): boolean {
  const a = botFolders(ctx, botId);
  return a.read === null || a.read.has(folderId);
}
export function canBotWrite(ctx: ServerContext, botId: string, folderId: string, rel: string): boolean {
  const clean = normalizeRel(rel);
  if (!clean || isBotReadOnly(clean) || !botFolders(ctx, botId).write.has(folderId)) return false;
  return folderId !== companyFolder(ctx) || inBrainDir(clean, BRAIN_DRAFTS);
}

interface BotRow {
  id: string;
  name: string;
}

export function listAccess(ctx: ServerContext): BrainBotAccess[] {
  const all = loadFolders(ctx).map((f) => f.id);
  const bots = ctx.db.prepare('SELECT id, name FROM bots ORDER BY created_at, rowid').all() as BotRow[];
  return bots.map((b) => toAccess(ctx, b, all));
}

function toAccess(ctx: ServerContext, b: BotRow, allFolders: string[]): BrainBotAccess {
  const rows = rowsOf(ctx, b.id);
  if (!rows.length) return { botId: b.id, botName: b.name, isDefault: true, read: allFolders, write: [] };
  return {
    botId: b.id,
    botName: b.name,
    isDefault: false,
    read: rows.filter((r) => r.can_read).map((r) => r.folder_id),
    write: rows.filter((r) => r.can_write).map((r) => r.folder_id),
  };
}

export function setAccess(ctx: ServerContext, botId: string, input: BrainBotAccessInput): BrainBotAccess {
  const bot = ctx.db.prepare('SELECT id, name FROM bots WHERE id = ?').get(botId) as BotRow | undefined;
  if (!bot) throw new BrainError('Không tìm thấy bot này.', 404);
  const all = loadFolders(ctx).map((f) => f.id);
  const known = new Set(all);
  const read = input.read === null ? null : [...new Set(input.read)];
  const write = [...new Set(input.write)];
  for (const id of [...(read ?? []), ...write]) if (!known.has(id)) throw new BrainError(`Không có thư mục kiến thức "${id}".`, 404);
  ctx.db.transaction(() => {
    ctx.db.prepare('DELETE FROM brain_bot_access WHERE bot_id = ?').run(botId);
    if (read === null) return; // trả về mặc định
    const ins = ctx.db.prepare('INSERT INTO brain_bot_access (bot_id, folder_id, can_read, can_write) VALUES (?,?,?,?)');
    for (const id of new Set([...read, ...write])) ins.run(botId, id, read.includes(id) ? 1 : 0, write.includes(id) ? 1 : 0);
    // chọn "không thư mục nào" vẫn phải khác mặc định: giữ một dòng không quyền
    if (!read.length && !write.length) ctx.db.prepare('INSERT INTO brain_bot_access (bot_id, folder_id, can_read, can_write) VALUES (?,?,0,0)').run(botId, '');
  })();
  return toAccess(ctx, bot, all);
}
