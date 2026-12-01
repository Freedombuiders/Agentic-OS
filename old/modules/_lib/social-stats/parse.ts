// Composio wraps tool results inconsistently (`data`, `data.data`, `response_data`…). These helpers dig for a
// field without assuming a shape. Counters that are missing or not numeric are unknown (null), never 0.

export const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function asStr(v: unknown): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/** Counters arrive as numbers or numeric strings; anything else is unknown (null), never 0. */
export function asNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

const WRAPPERS = ['data', 'response_data', 'response', 'result', 'body', 'user'];

/**
 * The innermost object that has at least one of `keys`, searching the value
 * itself and then the usual wrappers (breadth first, depth ≤ 4).
 */
export function findRecord(value: unknown, keys: string[]): Record<string, unknown> | null {
  let level: unknown[] = [value];
  for (let depth = 0; depth < 5 && level.length; depth++) {
    const next: unknown[] = [];
    for (const v of level) {
      const o = asObj(v);
      if (keys.some((k) => o[k] !== undefined && o[k] !== null)) return o;
      for (const w of WRAPPERS) if (o[w] && typeof o[w] === 'object') next.push(Array.isArray(o[w]) ? (o[w] as unknown[])[0] : o[w]);
    }
    level = next;
  }
  return null;
}

/** First string value of one of `keys` found by findRecord, or null. */
export function findString(value: unknown, keys: string[]): string | null {
  const rec = findRecord(value, keys);
  if (!rec) return null;
  for (const k of keys) {
    const s = asStr(rec[k]);
    if (s) return s;
  }
  return null;
}

/**
 * The first array found under one of `keys` (or the value itself when it is an array), searching the usual
 * wrappers. Used for list results: `{data: [...]}`, `{data: {data: [...]}}`, `{items: [...]}`.
 */
export function findList(value: unknown, keys: string[]): unknown[] {
  let level: unknown[] = [value];
  for (let depth = 0; depth < 5 && level.length; depth++) {
    const next: unknown[] = [];
    for (const v of level) {
      if (Array.isArray(v)) return v;
      const o = asObj(v);
      for (const k of keys) if (Array.isArray(o[k])) return o[k] as unknown[];
      for (const w of WRAPPERS) if (o[w] && typeof o[w] === 'object') next.push(o[w]);
    }
    level = next;
  }
  return [];
}

/** Instagram insights arrive as a list of {name, values: [{value}]} or {name, total_value: {value}}. */
export function parseInsights(data: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  let level: unknown[] = [data];
  for (let depth = 0; depth < 5 && level.length; depth++) {
    const next: unknown[] = [];
    for (const v of level) {
      if (Array.isArray(v) && v.some((x) => asStr(asObj(x).name))) {
        for (const item of v) {
          const o = asObj(item);
          const name = asStr(o.name);
          if (!name) continue;
          const value = asNum(asObj(asArr(o.values)[0]).value) ?? asNum(asObj(o.total_value).value) ?? asNum(o.value);
          if (value !== null) out[name] = value;
        }
        return out;
      }
      const o = asObj(v);
      for (const k of ['data', 'response_data', 'insights']) if (o[k] !== undefined) next.push(o[k]);
    }
    level = next;
  }
  return out;
}

/** Unix seconds of an ISO time (or numeric seconds / milliseconds), or null. */
export function toUnix(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return Math.floor(v > 1e12 ? v / 1000 : v);
  const s = asStr(v);
  if (!s) return null;
  if (/^\d+$/.test(s)) return toUnix(Number(s));
  // Instagram writes +0000 without a colon
  const ms = Date.parse(s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}
