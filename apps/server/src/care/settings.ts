import type { ServerContext } from '../context.js';
import { CareRulesSchema, DEFAULT_CARE_RULES, type CareRules } from '@aios/shared';
import { settingsOf, settingRow } from '../pg/settings.js';
import { listBots, usableBot } from '../bots/store.js';
import { seqSome } from "../lib/seq.js";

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
    const legacy = settingRow(ctx.db, 'care.settings');
    if (legacy) for (const [k, v] of Object.entries(JSON.parse(legacy.value) as Record<string, unknown>)) if (k in DEFAULT_CARE_RULES) out[k] = v;
  } catch { /* bỏ */ }
  const rows = settingsOf(ctx.db).entries(RULE_PREFIX);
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
  const s = settingsOf(ctx.db);
  for (const k of RULE_KEYS) void s.set(RULE_PREFIX + k, JSON.stringify(rules[k]));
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
    const r = settingRow(ctx.db, 'care.settings');
    if (r) base = JSON.parse(r.value) as Partial<CareSettings>;
  } catch { /* dùng mặc định */ }
  return { ...DEFAULT_CARE_SETTINGS, ...base, ...getCareRules(ctx) };
}

export async function logActivity(ctx: ServerContext, conversationId: number | null, kind: string, reason = ''): Promise<void> {
  await ctx.db.prepare('INSERT INTO care_activity (conversation_id, kind, reason) VALUES (?, ?, ?)').run(conversationId, kind, reason.slice(0, 300));
}

/** Nhắc "Chưa có Bot CSKH" trên UI: ghi nhận lần gọi bot gần nhất có thiếu bot không. */
export function setBotStatus(ctx: ServerContext, missing: boolean, message: string | null): void {
  void settingsOf(ctx.db).set('care.bot_status', JSON.stringify({ missing, message }));
}
export async function getBotStatus(ctx: ServerContext): Promise<{ missing: boolean; message: string | null }> {
  // Kiểm trực tiếp: có bot dùng được (chưa tạm dừng, có khoá) là vai trò CSKH hoặc được ghép cho nick/hội thoại thì không thiếu.
  // Trạng thái lưu ở care.bot_status chỉ dùng để giữ câu báo lỗi của lượt gần nhất khi thật sự chưa có bot nào.
  const bots = listBots(ctx.db).filter(usableBot);
  const assigned = async () =>
    new Set(
      ((await ctx.db
                .prepare('SELECT dm_bot_id id FROM care_account_assignments UNION SELECT group_bot_id FROM care_account_assignments UNION SELECT bot_id FROM care_conversations WHERE bot_id IS NOT NULL')
                .all()) as { id: string | null }[]).map((r) => r.id),
    );
  const usable = bots.some((b) => b.role === 'cskh') || (bots.length > 0 && await seqSome(bots, async (b) => (await assigned()).has(b.id)));
  if (usable) return { missing: false, message: null };
  const r = settingRow(ctx.db, 'care.bot_status');
  try { if (r) { const st = JSON.parse(r.value) as { missing: boolean; message: string | null }; if (st.missing) return st; } } catch { /* bỏ */ }
  return { missing: true, message: 'Chưa có bot GenBot nào cho Chăm sóc Zalo. Chọn bot ở tab Bot & phân công.' };
}
