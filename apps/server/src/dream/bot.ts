// Bot GenBot dùng cho mọi lệnh AI của Dream 100 (phân tích, góc khai thác, tư liệu, hook, kịch bản).
// Chủ chọn bot trong Dream 100 (lưu settings 'dream.bot_id' = id hàng bảng bots). Chưa chọn thì dùng bot vai trò 'noi-dung'.
import type { ServerContext } from '../context.js';
import { runBotById, runBotForRole, type BotRunResult } from '../bots/service.js';
import { DreamError } from './service.js';

const KEY = 'dream.bot_id';

export function getDreamBotId(ctx: ServerContext): string | null {
  const v = (ctx.db.prepare('SELECT value FROM settings WHERE key=?').get(KEY) as { value: string } | undefined)?.value;
  return v || null;
}

export function setDreamBotId(ctx: ServerContext, id: string | null): string | null {
  if (id === null) {
    ctx.db.prepare('DELETE FROM settings WHERE key=?').run(KEY);
    return null;
  }
  if (!ctx.db.prepare('SELECT 1 FROM bots WHERE id=?').get(id)) throw new DreamError('Không thấy bot này. Chọn lại bot GenBot.', 404);
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(KEY, id);
  return id;
}

export const NO_DREAM_BOT = 'Chưa chọn bot AI cho Dream 100. Bấm "Bot AI" ở đầu trang Dream 100 và chọn một bot GenBot.';

export async function runDreamBot(ctx: ServerContext, input: { system: string; prompt: string }): Promise<BotRunResult> {
  const id = getDreamBotId(ctx);
  if (id) return runBotById(ctx, id, input);
  const r = await runBotForRole(ctx, 'noi-dung', input);
  return !r.ok && r.code === 'NO_BOT' ? { ...r, error: NO_DREAM_BOT } : r;
}
