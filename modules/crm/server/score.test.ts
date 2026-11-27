import { describe, expect, it } from 'vitest';
import { DEFAULT_WEIGHTS, isLate, scoreCustomers, weightsProblem, type OrderLite, type ScoreInput } from './score.js';

const NOW = Date.UTC(2026, 10, 27);
const DAY = 86_400_000;
const paid = (amount: number): OrderLite => ({ amount, dueAtMs: NOW - 10 * DAY, paidAtMs: NOW - 12 * DAY });
const latePaid = (amount: number): OrderLite => ({ amount, dueAtMs: NOW - 10 * DAY, paidAtMs: NOW - 5 * DAY });
const c = (id: string, orders: OrderLite[], referrals: number, ease: number | null): ScoreInput => ({ id, orders, referrals, ease });

describe('weights', () => {
  it('accepts whole numbers that add up to 100 and refuses anything else', () => {
    expect(weightsProblem(DEFAULT_WEIGHTS)).toBeNull();
    expect(weightsProblem({ revenue: 40, onTime: 20, referral: 15, ease: 15 })).toMatch(/bằng 100 \(đang là 90\)/);
    expect(weightsProblem({ revenue: 40, onTime: 20, referral: 25, ease: 15.5 })).toMatch(/số nguyên/);
    expect(weightsProblem({ revenue: 40, onTime: 20, referral: 25 })).toMatch(/số nguyên/);
    expect(weightsProblem(null)).not.toBeNull();
  });
});

describe('scoreCustomers', () => {
  // amounts chosen so revenue maps to round numbers between 1,000,000 (0) and 10,000,000 (10)
  const table: ScoreInput[] = [
    c('a', [paid(10_000_000)], 3, 9), // 10, 10, 10, 9 -> 9.85
    c('b', [paid(8_000_000)], 2, 7), // 7.78, 10, 8, 7 -> 8.16
    c('c', [paid(1_000_000)], 0, 10), // 0, 10, 0, 10 -> 3.5
    c('d', [paid(5_000_000), latePaid(500_000)], 1, 8), // 5, 6, 5, 8 -> 5.65
    c('e', [latePaid(4_000_000), latePaid(3_000_000), latePaid(3_000_000)], 0, 4), // 10, 0, 0, 4 -> 4.6: big buyer, pays late
    c('f', [paid(2_000_000)], 0, 8), // 1.11, 10, 0, 8 -> 3.64
    c('g', [latePaid(3_000_000), latePaid(250_000)], 0, 6), // 2.5, 3, 0, 6 -> 2.5
    c('h', [paid(4_600_000)], 1, 7), // 4, 10, 5, 7 -> 5.9
    c('i', [paid(1_900_000)], 0, 9), // 1, 10, 0, 9 -> 3.75
    c('j', [latePaid(1_450_000)], 0, 5), // 0.5, 6, 0, 5 -> 2.15
  ];

  it('ranks the 10-customer example: A is the top 20%, B the next 30%, C the rest', () => {
    const rows = scoreCustomers(table, DEFAULT_WEIGHTS, NOW);
    expect(rows.map((r) => r.id)).toEqual(['a', 'b', 'h', 'd', 'e', 'i', 'f', 'c', 'g', 'j']);
    expect(rows.map((r) => r.rank).join('')).toBe('AABBBCCCCC');
    expect(rows.map((r) => r.total)).toEqual([9.85, 8.16, 5.9, 5.65, 4.6, 3.75, 3.64, 3.5, 2.5, 2.15]);
    const e = rows.find((r) => r.id === 'e')!;
    expect(e).toMatchObject({ revenue: 10, lateCount: 3, onTime: 0, referral: 0, revenueTotal: 10_000_000, orderCount: 3 });
  });

  it('weights change the order', () => {
    const revenueOnly = scoreCustomers(table, { revenue: 100, onTime: 0, referral: 0, ease: 0 }, NOW);
    expect(revenueOnly.slice(0, 2).map((r) => r.id).sort()).toEqual(['a', 'e']);
    expect(revenueOnly.slice(0, 2).map((r) => r.rank)).toEqual(['A', 'A']); // tied at 10: both A
  });

  it('a customer without orders gets no row and no rank', () => {
    const rows = scoreCustomers([c('x', [], 3, 10), c('y', [paid(100)], 0, 5)], DEFAULT_WEIGHTS, NOW);
    expect(rows.map((r) => r.id)).toEqual(['y']);
    expect(scoreCustomers([c('x', [], 0, 5)], DEFAULT_WEIGHTS, NOW)).toEqual([]);
  });

  it('without the owner\'s ease rating a buyer has no total and no rank, and does not count in the split', () => {
    const rows = scoreCustomers([c('p', [paid(5)], 0, null), c('q', [paid(3)], 0, 5), c('r', [paid(1)], 0, 5)], DEFAULT_WEIGHTS, NOW);
    const p = rows.find((r) => r.id === 'p')!;
    expect(p).toMatchObject({ total: null, rank: null, missing: ['ease'], revenue: 10 });
    expect(rows.filter((r) => r.rank).map((r) => [r.id, r.rank])).toEqual([['q', 'A'], ['r', 'C']]);
    expect(rows[rows.length - 1]!.id).toBe('p'); // unranked buyers come after the ranked ones
  });

  it('two customers tied on the A/B boundary both get A, deterministically', () => {
    const five = [c('v', [paid(10)], 0, 5), c('u', [paid(10)], 0, 5), c('w', [paid(5)], 0, 5), c('x', [paid(1)], 0, 5), c('y', [paid(1)], 0, 0)];
    const one = scoreCustomers(five, DEFAULT_WEIGHTS, NOW);
    const two = scoreCustomers([...five].reverse(), DEFAULT_WEIGHTS, NOW);
    expect(one.map((r) => [r.id, r.rank])).toEqual([['u', 'A'], ['v', 'A'], ['w', 'B'], ['x', 'C'], ['y', 'C']]);
    expect(two).toEqual(one);
  });

  it('one buyer, or all buyers equal, sit at the top of the revenue scale', () => {
    expect(scoreCustomers([c('solo', [paid(42)], 0, 5)], DEFAULT_WEIGHTS, NOW)[0]).toMatchObject({ revenue: 10, rank: 'A' });
  });

  it('late: paid after the due date, or still unpaid after it; no due date is never late', () => {
    expect(isLate({ amount: 1, dueAtMs: NOW - DAY, paidAtMs: null }, NOW)).toBe(true);
    expect(isLate({ amount: 1, dueAtMs: NOW + DAY, paidAtMs: null }, NOW)).toBe(false);
    expect(isLate({ amount: 1, dueAtMs: NOW, paidAtMs: NOW }, NOW)).toBe(false);
    expect(isLate({ amount: 1, dueAtMs: null, paidAtMs: NOW + 99 * DAY }, NOW)).toBe(false);
  });
});
