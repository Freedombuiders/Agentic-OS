import type { ServerContext } from '../context.js';
import { CareRulesSchema, DEFAULT_CARE_RULES, type CareRules } from '@aios/shared';

export interface CareSettings extends CareRules {
  aiEnabled: boolean;
  handoffPauseMinutes: number;
  historyMessages: number;
}

export const DEFAULT_CARE_SETTINGS: CareSettings = {
  ...DEFAULT_CARE_RULES,
  aiEnabled: true,
  handoffPauseMinutes: 60,
  historyMessages: 30,
};

const RULE_PREFIX = 'care.rules.';
const RULE_KEYS = Object.keys(DEFAULT_CARE_RULES) as (keyof CareRules)[];

/** Quy tắc chỉnh được: mặc định < care.settings (JSON cũ) < care.rules.*. Đọc mỗi lần dùng nên đổi là có hiệu lực ngay. */
export function getCareRules(ctx: ServerContext): CareRules {
  const out: Record<string, unknown> = { ...DEFAULT_CARE_RULES };
  try {
    const legacy = ctx.db.prepare("SELECT value FROM settings WHERE key='care.settings'").get() as { value: string } | undefined;
    if (legacy) for (const [k, v] of Object.entries(JSON.parse(legacy.value) as Record<string, unknown>)) if (k in DEFAULT_CARE_RULES) out[k] = v;
  } catch { /* bỏ */ }
  const rows = ctx.db.prepare("SELECT key, value FROM settings WHERE key LIKE 'care.rules.%'").all() as { key: string; value: string }[];
  for (const r of rows) {
    try { out[r.key.slice(RULE_PREFIX.length)] = JSON.parse(r.value); } catch { /* bỏ */ }
  }
  const res: Record<string, unknown> = {};
  for (const k of RULE_KEYS) {
    const f = CareRulesSchema.shape[k].safeParse(out[k]); // giá trị hỏng thì dùng mặc định của riêng khoá đó
    res[k] = f.success ? f.data : DEFAULT_CARE_RULES[k];
  }
  return res as CareRules;
}

export function setCareRules(ctx: ServerContext, rules: CareRules): void {
  const st = ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  ctx.db.transaction(() => { for (const k of RULE_KEYS) st.run(RULE_PREFIX + k, JSON.stringify(rules[k])); })();
}

/** Đang trong giờ nghỉ? (giờ địa phương; khoảng có thể qua nửa đêm; bắt đầu = kết thúc là không nghỉ) */
export function inQuietHours(r: CareRules, now = new Date()): boolean {
  if (!r.quietEnabled || r.quietStartHour === r.quietEndHour) return false;
  const h = now.getHours();
  return r.quietStartHour < r.quietEndHour ? h >= r.quietStartHour && h < r.quietEndHour : h >= r.quietStartHour || h < r.quietEndHour;
}

export function getCareSettings(ctx: ServerContext): CareSettings {
  let base: Partial<CareSettings> = {};
  try {
    const r = ctx.db.prepare("SELECT value FROM settings WHERE key='care.settings'").get() as { value: string } | undefined;
    if (r) base = JSON.parse(r.value) as Partial<CareSettings>;
  } catch { /* dùng mặc định */ }
  return { ...DEFAULT_CARE_SETTINGS, ...base, ...getCareRules(ctx) };
}

export function logActivity(ctx: ServerContext, conversationId: number | null, kind: string, reason = ''): void {
  ctx.db.prepare('INSERT INTO care_activity (conversation_id, kind, reason) VALUES (?, ?, ?)').run(conversationId, kind, reason.slice(0, 300));
}

/** Nhắc "Chưa có Bot CSKH" trên UI: ghi nhận lần gọi bot gần nhất có thiếu bot không. */
export function setBotStatus(ctx: ServerContext, missing: boolean, message: string | null): void {
  ctx.db.prepare("INSERT INTO settings (key, value) VALUES ('care.bot_status', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify({ missing, message }));
}
export function getBotStatus(ctx: ServerContext): { missing: boolean; message: string | null } {
  // Kiểm trực tiếp: có bot dùng được (chưa tạm dừng, có khoá) là vai trò CSKH hoặc được ghép cho nick/hội thoại thì không thiếu.
  // Trạng thái lưu ở care.bot_status chỉ dùng để giữ câu báo lỗi của lượt gần nhất khi thật sự chưa có bot nào.
  const usable = ctx.db
    .prepare(
      `SELECT 1 FROM bots b WHERE b.paused = 0 AND b.key_cipher IS NOT NULL AND (
         b.role = 'cskh'
         OR b.id IN (SELECT dm_bot_id FROM care_account_assignments UNION SELECT group_bot_id FROM care_account_assignments)
         OR b.id IN (SELECT bot_id FROM care_conversations WHERE bot_id IS NOT NULL)
       ) LIMIT 1`,
    )
    .get();
  if (usable) return { missing: false, message: null };
  const r = ctx.db.prepare("SELECT value FROM settings WHERE key='care.bot_status'").get() as { value: string } | undefined;
  try { if (r) { const st = JSON.parse(r.value) as { missing: boolean; message: string | null }; if (st.missing) return st; } } catch { /* bỏ */ }
  return { missing: true, message: 'Chưa có bot GenBot nào cho Chăm sóc Zalo. Chọn bot ở tab Bot & phân công.' };
}
