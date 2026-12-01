// Luật khuyến nghị quảng cáo (hàm thuần), port gọn từ old/modules/ads/server/rules.ts. Chỉ gợi ý, không ghi gì vào Meta.
// R3 (tần suất) và R5 (giai đoạn học) không tính được từ dữ liệu Rocket (không có frequency/learning) nên bỏ qua.
import type { MktAdAction } from '@aios/shared';
import { addDays, fmtMoney } from './util.js';

export const THRESHOLDS = {
  offNowSpendX: 2,
  offSpendX: 3,
  offCpaX: 1.5,
  upCpaX: 0.8,
  upMinResults7d: 10,
  upStep: 0.2,
  upCooldownSec: 3 * 86400,
  doneCooldownSec: 24 * 3600,
  snoozeSec: 24 * 3600,
  staleSec: 48 * 3600,
} as const;

export interface DayStats { day: string; spend: number; results: number }

export interface RuleObject {
  level: 'campaign' | 'adset';
  id: string;
  name: string;
  parentId: string | null;
  status: string;
  dailyBudget: number | null;
  days: DayStats[];
}

export interface RuleContext {
  /** Hôm nay theo giờ tài khoản (YYYY-MM-DD). */
  today: string;
  targetCpa: number | null;
  currency: string;
  nowSec: number;
  /** Lần cuối chủ đánh dấu đã tăng ngân sách cho đối tượng (giây). */
  lastUpAt?: (level: string, id: string) => number | null;
}

export interface Candidate {
  level: 'campaign' | 'adset';
  id: string;
  name: string;
  action: MktAdAction;
  rule: 'R1' | 'R2' | 'R4';
  reason: string;
}

const sum = (days: DayStats[], from: string, to: string) =>
  days.filter((d) => d.day >= from && d.day <= to).reduce((a, d) => ({ spend: a.spend + d.spend, results: a.results + d.results }), { spend: 0, results: 0 });

function evalOne(o: RuleObject, ctx: RuleContext): Candidate | null {
  const T = ctx.targetCpa;
  if (!T || T <= 0) return null;
  if (o.status.toUpperCase() !== 'ACTIVE') return null;
  const m = (n: number) => fmtMoney(n, ctx.currency);
  const w = sum(o.days, addDays(ctx.today, -6), ctx.today);
  const cpa7 = w.results > 0 ? w.spend / w.results : null;
  const mk = (action: MktAdAction, rule: Candidate['rule'], reason: string): Candidate => ({ level: o.level, id: o.id, name: o.name, action, rule, reason });

  if (w.results === 0 && w.spend >= THRESHOLDS.offNowSpendX * T) {
    return mk('off_now', 'R1', `Tiêu ${m(w.spend)} trong 7 ngày, chưa có kết quả nào (mục tiêu ${m(T)}/kết quả).`);
  }
  if (cpa7 !== null && w.spend >= THRESHOLDS.offSpendX * T && cpa7 > THRESHOLDS.offCpaX * T) {
    return mk('off', 'R2', `Tiêu ${m(w.spend)} trong 7 ngày, ${m(cpa7)}/kết quả, cao gấp ${(cpa7 / T).toFixed(1).replace('.', ',')} lần mục tiêu ${m(T)}.`);
  }
  // R4: 3 ngày trọn vẹn gần nhất (không tính hôm nay).
  const l3 = sum(o.days, addDays(ctx.today, -3), addDays(ctx.today, -1));
  if (l3.results > 0 && l3.spend / l3.results < THRESHOLDS.upCpaX * T && w.results >= THRESHOLDS.upMinResults7d && o.dailyBudget && o.dailyBudget > 0) {
    const last = ctx.lastUpAt?.(o.level, o.id) ?? null;
    if (last !== null && ctx.nowSec - last < THRESHOLDS.upCooldownSec) return null;
    const c3 = l3.spend / l3.results;
    return mk('up', 'R4', `3 ngày gần nhất ${m(c3)}/kết quả, thấp hơn 80% mục tiêu ${m(T)}; 7 ngày có ${w.results} kết quả. Có thể tăng ngân sách ngày 20% (từ ${m(o.dailyBudget)} lên ${m(o.dailyBudget * (1 + THRESHOLDS.upStep))}).`);
  }
  return null;
}

/** Ưu tiên R1 > R2 > R4 theo từng đối tượng; nhóm quảng cáo của chiến dịch đã bị gợi ý tắt thì bỏ. */
export function evaluate(objs: RuleObject[], ctx: RuleContext): Candidate[] {
  const out = objs.map((o) => ({ o, c: evalOne(o, ctx) }));
  const offCampaigns = new Set(out.filter((x) => x.o.level === 'campaign' && x.c && (x.c.action === 'off' || x.c.action === 'off_now')).map((x) => x.o.id));
  return out
    .filter((x): x is { o: RuleObject; c: Candidate } => !!x.c && !(x.o.level === 'adset' && x.o.parentId && offCampaigns.has(x.o.parentId)))
    .map((x) => x.c);
}
