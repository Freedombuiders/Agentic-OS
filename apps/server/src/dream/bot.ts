// Bot GenBot dùng cho mọi lệnh AI của Dream 100 (phân tích, góc khai thác, tư liệu, hook, kịch bản).
// Chủ chọn bot trong Dream 100 (lưu settings 'dream.bot_id' = id hàng bảng bots). Chưa chọn thì dùng bot vai trò 'noi-dung',
// không có nữa thì dùng bot Chiến lược của Kho nội dung (kane.settings.bots.strategist): cùng việc đọc video đối thủ.
import type { ServerContext } from '../context.js';
import { runBotById, runBotForRole, type BotRunResult } from '../bots/service.js';
import { getKaneSettings } from '../kane/store.js';
import { DreamError } from './service.js';
import { settingsOf } from '../pg/settings.js';

const KEY = 'dream.bot_id';

export function getDreamBotId(ctx: ServerContext): string | null {
  const v = (settingsOf(ctx.db).get(KEY) ?? undefined);
  return v || null;
}

export function setDreamBotId(ctx: ServerContext, id: string | null): string | null {
  if (id === null) {
    void settingsOf(ctx.db).set(KEY, null);
    return null;
  }
  if (!ctx.db.prepare('SELECT 1 FROM bots WHERE id=?').get(id)) throw new DreamError('Không thấy bot này. Chọn lại bot GenBot.', 404);
  void settingsOf(ctx.db).set(KEY, id);
  return id;
}

export const NO_DREAM_BOT = 'Chưa chọn bot AI cho Dream 100. Bấm "Chọn bot AI" ở đầu trang Dream 100 và chọn một bot GenBot.';

export async function runDreamBot(ctx: ServerContext, input: { system: string; prompt: string }): Promise<BotRunResult> {
  const id = getDreamBotId(ctx);
  if (id) return runBotById(ctx, id, input);
  const r = await runBotForRole(ctx, 'noi-dung', input);
  if (r.ok || r.code !== 'NO_BOT') return r;
  const strategist = getKaneSettings(ctx).bots.strategist;
  if (strategist && ctx.db.prepare('SELECT 1 FROM bots WHERE id=?').get(strategist)) return runBotById(ctx, strategist, input);
  return { ...r, error: NO_DREAM_BOT };
}
