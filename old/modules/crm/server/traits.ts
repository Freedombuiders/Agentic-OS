// What group A has in common (OPEN-AGENTICOS-PLAN.md §5.3.5), counted by code. Pure, no Node APIs (the web mock uses it).
//
// Only facts the data holds are compared: the customer's tags, whether another customer referred them
// (gioi_thieu_boi in their note), and the `nguon` the owner wrote in the note. A trait is kept only when at least two
// customers of group A share it, at least half of A has it, and A has it clearly more often than the rest. Nothing is
// inferred from free text here; the optional bot pass (portrait.ts) proposes traits, and code recounts them.
//
// Every count shown is "x of n": with fewer than 5 customers in A the result is labelled a hypothesis.

export interface TraitCustomer {
  id: string;
  /** tags as the person typed them */
  tags: string[];
  /** another customer referred this one (gioi_thieu_boi) */
  referred: boolean;
  /** owner's `nguon` key from the note, if any */
  nguon: string | null;
}

export interface Trait {
  key: string;
  text: string;
  /** ids in group A / in the rest that have the trait (counted by code) */
  inA: string[];
  inRest: string[];
}

export interface TraitSummary {
  sizeA: number;
  sizeRest: number;
  traits: Trait[];
  /** true when group A has fewer than MIN_SOLID customers: the traits are a hypothesis */
  hypothesis: boolean;
  /** why there are no traits, when there are none (Vietnamese) */
  reason: string | null;
}

export const MIN_SOLID = 5;
const MIN_SHARED = 2;
const MAX_TRAITS = 5;

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** the comparable facts of one customer: key -> readable text */
export function featuresOf(c: TraitCustomer): Map<string, string> {
  const m = new Map<string, string>();
  for (const t of c.tags) {
    const k = fold(t);
    if (k) m.set(`the:${k}`, `Có thẻ “${t.trim()}”`);
  }
  if (c.referred) m.set('gioi-thieu', 'Được khách khác giới thiệu');
  if (c.nguon && fold(c.nguon)) m.set(`nguon:${fold(c.nguon)}`, `Nguồn: ${c.nguon.trim().slice(0, 80)}`);
  return m;
}

export function hypothesisLine(sizeA: number): string {
  return `Giả thuyết: nhóm A mới có ${sizeA} khách, cần thêm dữ liệu (đơn hàng, điểm dễ phục vụ) thì kết quả mới chắc.`;
}

export function commonTraits(groupA: TraitCustomer[], rest: TraitCustomer[]): TraitSummary {
  const sizeA = groupA.length;
  const sizeRest = rest.length;
  const base = { sizeA, sizeRest, hypothesis: sizeA < MIN_SOLID };
  if (sizeA < MIN_SHARED) {
    return { ...base, traits: [], reason: sizeA === 0 ? 'Chưa có khách hạng A.' : 'Nhóm A mới có 1 khách, chưa so được điểm chung.' };
  }
  const text = new Map<string, string>();
  const has = (group: TraitCustomer[]) => {
    const by = new Map<string, string[]>();
    for (const c of group) {
      for (const [k, t] of featuresOf(c)) {
        if (!text.has(k)) text.set(k, t);
        by.set(k, [...(by.get(k) ?? []), c.id]);
      }
    }
    return by;
  };
  const a = has(groupA);
  const r = has(rest);
  const traits: Array<Trait & { lift: number }> = [];
  for (const [key, ids] of a) {
    const restIds = r.get(key) ?? [];
    const shareA = ids.length / sizeA;
    const shareRest = sizeRest ? restIds.length / sizeRest : 0;
    if (ids.length < MIN_SHARED || shareA < 0.5 || shareA - shareRest < 0.2) continue;
    traits.push({ key, text: text.get(key)!, inA: ids, inRest: restIds, lift: shareA - shareRest });
  }
  traits.sort((x, y) => y.inA.length - x.inA.length || y.lift - x.lift || (x.key < y.key ? -1 : 1));
  const kept = traits.slice(0, MAX_TRAITS).map(({ lift: _lift, ...t }) => t);
  return { ...base, traits: kept, reason: kept.length ? null : 'Dữ liệu hiện có (thẻ, nguồn, giới thiệu) chưa cho thấy điểm chung rõ của nhóm A.' };
}

export interface Match {
  id: string;
  matched: number;
  of: number;
}

/**
 * Customers who have not bought yet and share most of A's code-counted traits. Only traits with a key are matchable
 * (bot traits are not: their membership is the bot's reading of free text).
 */
export function lookalikes(candidates: TraitCustomer[], traits: Trait[]): Match[] {
  if (!traits.length) return [];
  const need = Math.max(1, Math.ceil(traits.length / 2));
  const out: Match[] = [];
  for (const c of candidates) {
    const f = featuresOf(c);
    const matched = traits.filter((t) => f.has(t.key)).length;
    if (matched >= need) out.push({ id: c.id, matched, of: traits.length });
  }
  return out.sort((x, y) => y.matched - x.matched || (x.id < y.id ? -1 : 1));
}
