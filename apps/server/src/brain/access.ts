// Quyền của bot với thư mục kiến thức (bảng brain_bot_access).
// Bot không có dòng nào = đọc mọi thư mục, không ghi đâu cả. Thư mục công thức (BRAIN_PATHS.formulas) luôn chỉ đọc với bot.
import { BRAIN_PATHS, inBrainDir, type BrainBotAccess, type BrainBotAccessInput } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { BrainError } from './errors.js';
import { loadFolders } from './folders.js';
import { botById, listBots } from '../bots/store.js';
import { seqMap } from "../lib/seq.js";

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
const rowsOf = async (ctx: ServerContext, botId: string) =>
  (await ctx.db.prepare('SELECT folder_id, can_read, can_write FROM brain_bot_access WHERE bot_id = ?').all(botId)) as Row[];

/** Thư mục bot đọc được (null = mọi thư mục) và ghi được. */
export async function botFolders(ctx: ServerContext, botId: string): Promise<{ read: Set<string> | null; write: Set<string> }> {
  const rows = await rowsOf(ctx, botId);
  if (!rows.length) return { read: null, write: new Set() };
  return { read: new Set(rows.filter((r) => r.can_read).map((r) => r.folder_id)), write: new Set(rows.filter((r) => r.can_write).map((r) => r.folder_id)) };
}

export async function canBotRead(ctx: ServerContext, botId: string, folderId: string): Promise<boolean> {
  const a = await botFolders(ctx, botId);
  return a.read === null || a.read.has(folderId);
}
export async function canBotWrite(ctx: ServerContext, botId: string, folderId: string, rel: string): Promise<boolean> {
  return !isBotReadOnly(rel) && (await botFolders(ctx, botId)).write.has(folderId);
}

interface BotRow {
  id: string;
  name: string;
}

export async function listAccess(ctx: ServerContext): Promise<BrainBotAccess[]> {
  const all = loadFolders(ctx).map((f) => f.id);
  const bots: BotRow[] = listBots(ctx.db).map((b) => ({ id: b.id, name: b.name }));
  return await seqMap(bots, async (b) => await toAccess(ctx, b, all));
}

async function toAccess(ctx: ServerContext, b: BotRow, allFolders: string[]): Promise<BrainBotAccess> {
  const rows = await rowsOf(ctx, b.id);
  if (!rows.length) return { botId: b.id, botName: b.name, isDefault: true, read: allFolders, write: [] };
  return {
    botId: b.id,
    botName: b.name,
    isDefault: false,
    read: rows.filter((r) => r.can_read).map((r) => r.folder_id),
    write: rows.filter((r) => r.can_write).map((r) => r.folder_id),
  };
}

export async function setAccess(ctx: ServerContext, botId: string, input: BrainBotAccessInput): Promise<BrainBotAccess> {
  const bot = botById(ctx.db, botId) as BotRow | undefined;
  if (!bot) throw new BrainError('Không tìm thấy bot này.', 404);
  const all = loadFolders(ctx).map((f) => f.id);
  const known = new Set(all);
  const read = input.read === null ? null : [...new Set(input.read)];
  const write = [...new Set(input.write)];
  for (const id of [...(read ?? []), ...write]) if (!known.has(id)) throw new BrainError(`Không có thư mục kiến thức "${id}".`, 404);
  await ctx.db.transaction(async () => {
        await ctx.db.prepare('DELETE FROM brain_bot_access WHERE bot_id = ?').run(botId);
        if (read === null) return; // trả về mặc định
        const ins = ctx.db.prepare('INSERT INTO brain_bot_access (bot_id, folder_id, can_read, can_write) VALUES (?,?,?,?)');
        for (const id of new Set([...read, ...write])) await ins.run(botId, id, read.includes(id) ? 1 : 0, write.includes(id) ? 1 : 0);
        // chọn "không thư mục nào" vẫn phải khác mặc định: giữ một dòng không quyền
        if (!read.length && !write.length) await ctx.db.prepare('INSERT INTO brain_bot_access (bot_id, folder_id, can_read, can_write) VALUES (?,?,0,0)').run(botId, '');
      })();
  return await toAccess(ctx, bot, all);
}
