// Chọn bot GenBot cho từng vai của đội Kane: cài đặt Kane (settings.bots) trước, trống thì dùng bot vai 'noi-dung'.
import type { ServerContext } from '../context.js';
import { getKaneSettings } from './store.js';

export type KaneRole = 'writer' | 'reviewer' | 'strategist' | 'publisher';
export const ROLE_LABELS: Record<KaneRole, string> = { writer: 'Biên kịch', reviewer: 'Kiểm duyệt', strategist: 'Chiến lược', publisher: 'Đăng & Đo' };

interface BotRef { id: string; name: string; paused: number; key_cipher: string | null }

function check(ctx: ServerContext, id: string, role: KaneRole): { id: string } | { error: string } {
  const r = ctx.db.prepare('SELECT id, name, paused, key_cipher FROM bots WHERE id = ?').get(id) as BotRef | undefined;
  if (!r) return { error: `Bot ${ROLE_LABELS[role]} đã chọn không còn tồn tại. Chọn lại bot ở Kho nội dung › Cài đặt.` };
  if (r.paused) return { error: `Bot ${ROLE_LABELS[role]} "${r.name}" đang tạm dừng. Bật lại bot hoặc chọn bot khác.` };
  if (!r.key_cipher) return { error: `Bot ${ROLE_LABELS[role]} "${r.name}" chưa có khoá Bot API. Chọn lại bot ở Chăm sóc Zalo để liên kết.` };
  return { id: r.id };
}

/** Bot cho một vai. override (vd botId trong lệnh giao việc) thắng cài đặt. Không ném lỗi: trả { error } bằng tiếng Việt. */
export function resolveBot(ctx: ServerContext, role: KaneRole, override?: string | null): { id: string } | { error: string } {
  const chosen = override || getKaneSettings(ctx).bots[role];
  if (chosen) return check(ctx, chosen, role);
  const fallback = ctx.db.prepare("SELECT id FROM bots WHERE role = 'noi-dung' AND paused = 0 AND key_cipher IS NOT NULL ORDER BY created_at, rowid LIMIT 1").get() as { id: string } | undefined;
  if (fallback) return { id: fallback.id };
  return { error: `Chưa có bot nào cho vai ${ROLE_LABELS[role]}. Chọn bot ở Kho nội dung › Cài đặt, hoặc gán một bot vai Nội dung ở Chăm sóc Zalo.` };
}

/** Có bot Kiểm duyệt riêng (đã chọn, dùng được và khác bot viết) thì server giao kane-review; không thì bot viết tự chấm. */
export function separateReviewerId(ctx: ServerContext, writerBotId: string | null): string | null {
  const id = getKaneSettings(ctx).bots.reviewer;
  if (!id || id === writerBotId) return null;
  const r = resolveBot(ctx, 'reviewer');
  return 'id' in r && r.id !== writerBotId ? r.id : null;
}
