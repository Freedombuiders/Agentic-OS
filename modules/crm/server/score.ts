// Customer ranking (OPEN-AGENTICOS-PLAN.md §5.3.4). Pure: no database, no Node APIs, so the web mock can use it too.
//
// Four criteria, each 0..10, weighted (default 40/20/25/15, must add up to 100):
//   revenue   total order amount, min-max scaled over the customers that have orders
//   onTime    orders paid after their due date (or unpaid and past due): 0 -> 10, 1 -> 6, 2 -> 3, 3+ -> 0
//   referral  customers whose note says gioi_thieu_boi: [[this customer]]: 0 -> 0, 1 -> 5, 2 -> 8, 3+ -> 10
//   ease      the owner's own 0..10 rating; without it the customer has no total and no rank ("thiếu 1 tiêu chí")
// Only customers with at least one order and all four criteria are ranked: A = top 20%, B = next 30%, C = the rest.
// A customer tied with the last one of a better rank gets that better rank, so equal scores never split.

export interface Weights {
  revenue: number;
  onTime: number;
  referral: number;
  ease: number;
}

export const DEFAULT_WEIGHTS: Weights = { revenue: 40, onTime: 20, referral: 25, ease: 15 };
export const WEIGHT_KEYS = ['revenue', 'onTime', 'referral', 'ease'] as const;

export type Rank = 'A' | 'B' | 'C';

export interface OrderLite {
  amount: number;
  dueAtMs: number | null;
  paidAtMs: number | null;
}

export interface ScoreInput {
  id: string;
  orders: OrderLite[];
  /** owner's rating 0..10, null when not rated yet */
  ease: number | null;
  /** how many customers name this one in gioi_thieu_boi */
  referrals: number;
}

export interface ScoreRow {
  id: string;
  orderCount: number;
  revenueTotal: number;
  lateCount: number;
  revenue: number;
  onTime: number;
  referral: number;
  ease: number | null;
  /** 0..10, null when a criterion is missing */
  total: number | null;
  rank: Rank | null;
  /** criteria that keep this customer from a total ('ease') */
  missing: Array<'ease'>;
}

/** null when fine, else why the weights are refused (Vietnamese, shown to the owner) */
export function weightsProblem(w: unknown): string | null {
  if (!w || typeof w !== 'object') return 'Thiếu trọng số.';
  const o = w as Record<string, unknown>;
  for (const k of WEIGHT_KEYS) {
    const v = o[k];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100) return 'Mỗi trọng số là số nguyên từ 0 đến 100.';
  }
  const sum = WEIGHT_KEYS.reduce((s, k) => s + (o[k] as number), 0);
  if (sum !== 100) return `Tổng trọng số phải bằng 100 (đang là ${sum}).`;
  return null;
}

export const isLate = (o: OrderLite, nowMs: number): boolean =>
  o.dueAtMs !== null && (o.paidAtMs !== null ? o.paidAtMs > o.dueAtMs : nowMs > o.dueAtMs);

export const onTimeScore = (late: number): number => (late <= 0 ? 10 : late === 1 ? 6 : late === 2 ? 3 : 0);
export const referralScore = (n: number): number => (n <= 0 ? 0 : n === 1 ? 5 : n === 2 ? 8 : 10);

/** two decimals are plenty for 0..10 and keep equal inputs exactly equal */
const round = (x: number) => Math.round(x * 100) / 100;

export function scoreCustomers(input: ScoreInput[], weights: Weights, nowMs: number): ScoreRow[] {
  const buyers = input.filter((c) => c.orders.length > 0);
  const totals = buyers.map((c) => c.orders.reduce((s, o) => s + o.amount, 0));
  const min = Math.min(...totals);
  const max = Math.max(...totals);
  const rows: ScoreRow[] = buyers.map((c, i) => {
    const revenueTotal = totals[i]!;
    // everyone equal (or one buyer): they all share the top of the scale
    const revenue = max === min ? 10 : round(((revenueTotal - min) / (max - min)) * 10);
    const lateCount = c.orders.filter((o) => isLate(o, nowMs)).length;
    const onTime = onTimeScore(lateCount);
    const referral = referralScore(c.referrals);
    const ease = c.ease === null || !Number.isFinite(c.ease) ? null : Math.min(10, Math.max(0, c.ease));
    const total =
      ease === null ? null : round((revenue * weights.revenue + onTime * weights.onTime + referral * weights.referral + ease * weights.ease) / 100);
    return { id: c.id, orderCount: c.orders.length, revenueTotal, lateCount, revenue, onTime, referral, ease, total, rank: null, missing: ease === null ? ['ease'] : [] };
  });

  const ranked = rows.filter((r) => r.total !== null).sort((a, b) => b.total! - a.total! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const n = ranked.length;
  const aCut = Math.ceil(n * 0.2);
  const bCut = Math.ceil(n * 0.5);
  ranked.forEach((r, i) => {
    const prev = ranked[i - 1];
    if (prev && prev.total === r.total) r.rank = prev.rank;
    else r.rank = i < aCut ? 'A' : i < bCut ? 'B' : 'C';
  });
  // ranked first (best first), then the unranked buyers by revenue
  const unranked = rows.filter((r) => r.total === null).sort((a, b) => b.revenueTotal - a.revenueTotal || (a.id < b.id ? -1 : 1));
  return [...ranked, ...unranked];
}
