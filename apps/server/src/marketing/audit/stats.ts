// Thống kê nhóm (docs/CONTENT-AUDIT.md §3-4): co Bayes thực nghiệm, bootstrap có seed, ridge, lấy mẫu Thompson.
import type { AuditVerdict } from '@aios/shared';
import { median } from '../channel/data.js';

/** mulberry32: RNG xác định theo seed, trả [0,1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box–Muller: chuẩn tắc N(0,1). */
export function normal(rand: () => number): number {
  const u = 1 - rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface BucketStat {
  key: string; n: number; meanLog: number; shrunkLog: number; se: number; lift: number;
  ciLow: number | null; ciHigh: number | null; medianRatio: number | null; verdict: AuditVerdict;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sampleVar = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1);
};
const pct = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))]!;

export function bucketStats(items: Array<{ keys: string[]; s: number }>, opts: { boot?: number; seed?: number } = {}): BucketStat[] {
  const boot = opts.boot ?? 500;
  const rand = rng(opts.seed ?? 1);
  const groups = new Map<string, number[]>();
  for (const it of items) for (const k of new Set(it.keys)) (groups.get(k) ?? groups.set(k, []).get(k)!).push(it.s);
  const keys = [...groups.keys()].sort();
  const multi = keys.filter((k) => groups.get(k)!.length >= 2);
  // σ² gộp trong nhóm (n ≥ 2); không có thì phương sai toàn bộ; sàn 0,05.
  let sigma2: number;
  if (multi.length) {
    const num = multi.reduce((a, k) => a + (groups.get(k)!.length - 1) * sampleVar(groups.get(k)!), 0);
    const den = multi.reduce((a, k) => a + groups.get(k)!.length - 1, 0);
    sigma2 = num / den;
  } else sigma2 = sampleVar(items.map((i) => i.s));
  sigma2 = Math.max(sigma2, 0.05);
  // τ² theo method of moments trên các nhóm n ≥ 2; sàn 0,01.
  const tau2 = Math.max(sampleVar(multi.map((k) => mean(groups.get(k)!))) - mean(multi.map((k) => sigma2 / groups.get(k)!.length)), 0.01);
  const k = Math.min(10, Math.max(1, sigma2 / tau2));

  const out: BucketStat[] = keys.map((key) => {
    const s = groups.get(key)!;
    const n = s.length;
    const f = n / (n + k);
    const meanLog = mean(s);
    const shrunkLog = meanLog * f;
    const lift = Math.exp(shrunkLog);
    let ciLow: number | null = null;
    let ciHigh: number | null = null;
    if (n >= 3 && boot > 0) {
      const ms: number[] = [];
      for (let b = 0; b < boot; b++) {
        let sum = 0;
        for (let i = 0; i < n; i++) sum += s[Math.floor(rand() * n)]!;
        ms.push((sum / n) * f);
      }
      ms.sort((a, b) => a - b);
      ciLow = Math.exp(pct(ms, 0.05));
      ciHigh = Math.exp(pct(ms, 0.95));
    }
    const med = median(s);
    let verdict: AuditVerdict = 'ok';
    if (n < 3) verdict = 'thin';
    else if ((ciLow !== null && ciLow > 1) || (lift >= 1.5 && n >= 5)) verdict = 'win';
    else if ((ciHigh !== null && ciHigh < 1) || lift <= 0.67) verdict = 'lose';
    return { key, n, meanLog, shrunkLog, se: Math.sqrt(sigma2 / (n + k)), lift, ciLow, ciHigh, medianRatio: med === null ? null : Math.exp(med), verdict };
  });
  return out.sort((a, b) => b.lift - a.lift);
}

/** Hồi quy ridge trên one-hot; chặn β0 không bị phạt bằng cách căn giữa X và y. */
export function ridge(rows: Array<{ features: string[]; y: number }>, opts: { lambda?: number; minCount?: number } = {}): { intercept: number; coef: Map<string, number> } | null {
  const lambda = opts.lambda ?? 2;
  const minCount = opts.minCount ?? 3;
  if (rows.length < 5) return null;
  const count = new Map<string, number>();
  for (const r of rows) for (const f of new Set(r.features)) count.set(f, (count.get(f) ?? 0) + 1);
  const feats = [...count].filter(([, c]) => c >= minCount).map(([f]) => f).sort();
  const p = feats.length;
  if (!p) return null;
  const idx = new Map(feats.map((f, i) => [f, i]));
  const N = rows.length;
  const X = rows.map((r) => {
    const x = new Array<number>(p).fill(0);
    for (const f of new Set(r.features)) { const i = idx.get(f); if (i !== undefined) x[i] = 1; }
    return x;
  });
  const xm = new Array<number>(p).fill(0);
  for (const x of X) for (let j = 0; j < p; j++) xm[j]! += x[j]! / N;
  const ym = mean(rows.map((r) => r.y));
  // A = XcᵀXc + λI, b = Xcᵀyc
  const A = Array.from({ length: p }, () => new Array<number>(p + 1).fill(0));
  for (let r = 0; r < N; r++) {
    const yc = rows[r]!.y - ym;
    for (let i = 0; i < p; i++) {
      const xi = X[r]![i]! - xm[i]!;
      if (xi === 0) continue;
      for (let j = 0; j < p; j++) A[i]![j]! += xi * (X[r]![j]! - xm[j]!);
      A[i]![p]! += xi * yc;
    }
  }
  for (let i = 0; i < p; i++) A[i]![i]! += lambda;
  // Khử Gauss, chọn trụ từng phần.
  for (let c = 0; c < p; c++) {
    let piv = c;
    for (let r = c + 1; r < p; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[piv]![c]!)) piv = r;
    if (Math.abs(A[piv]![c]!) < 1e-12) return null;
    [A[c], A[piv]] = [A[piv]!, A[c]!];
    for (let r = c + 1; r < p; r++) {
      const m = A[r]![c]! / A[c]![c]!;
      if (m === 0) continue;
      for (let j = c; j <= p; j++) A[r]![j]! -= m * A[c]![j]!;
    }
  }
  const beta = new Array<number>(p).fill(0);
  for (let i = p - 1; i >= 0; i--) {
    let s = A[i]![p]!;
    for (let j = i + 1; j < p; j++) s -= A[i]![j]! * beta[j]!;
    beta[i] = s / A[i]![i]!;
  }
  const coef = new Map(feats.map((f, i) => [f, beta[i]!]));
  return { intercept: ym - beta.reduce((a, b, i) => a + b * xm[i]!, 0), coef };
}

/** Thompson: rút θ ~ N(logLift, se²) cho từng ứng viên, chọn lớn nhất. */
export function thompsonPick(cands: Array<{ key: string; logLift: number; se: number }>, rand: () => number): string | null {
  let best: string | null = null;
  let bestV = -Infinity;
  for (const c of cands) {
    const v = c.logLift + c.se * normal(rand);
    if (v > bestV) { bestV = v; best = c.key; }
  }
  return best;
}
