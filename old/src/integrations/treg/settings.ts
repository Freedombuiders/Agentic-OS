/** The owner's Treg settings, stored with the token (encrypted) and edited in Kết nối › Treg. */
import type { IntegrationValues } from '../types.js';

export const DEFAULT_CAP_DAY_USD = 1;
export const DEFAULT_CAP_MONTH_USD = 10;
export const DEFAULT_CAP_CALL_USD = 0.1;
const MAX_CAP_USD = 10_000;

export interface TregSettings {
  token: string;
  org: string;
  capDayMicro: number;
  capMonthMicro: number;
  /** ceiling for one call; also what a call of unknown price is assumed to cost */
  capCallMicro: number;
  /** module ids the owner allowed to call Treg */
  modules: string[];
}

const toMicro = (usd: number) => Math.round(usd * 1e6);

/** "1", "1.5", "1,5", "$2" → USD; empty → fallback; anything else → null. */
export function parseUsd(raw: string | undefined, fallback: number): number | null {
  const t = (raw ?? '').trim().replace(/^\$/, '').replace(',', '.');
  if (t === '') return fallback;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) && v >= 0 && v <= MAX_CAP_USD ? v : null;
}

export function parseModules(raw: string | undefined): string[] {
  return [...new Set((raw ?? '').split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter((s) => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(s)))];
}

/** Validated settings, or a Vietnamese error naming the bad field. */
export function readSettings(values: IntegrationValues): { ok: true; settings: TregSettings } | { ok: false; detail: string } {
  const token = values.token?.trim() ?? '';
  if (!token) return { ok: false, detail: 'Cần nhập token Treg.' };
  const day = parseUsd(values.cap_day_usd, DEFAULT_CAP_DAY_USD);
  const month = parseUsd(values.cap_month_usd, DEFAULT_CAP_MONTH_USD);
  const call = parseUsd(values.cap_call_usd, DEFAULT_CAP_CALL_USD);
  if (day === null) return { ok: false, detail: 'Trần chi mỗi ngày phải là số USD, ví dụ 1 hoặc 0.5.' };
  if (month === null) return { ok: false, detail: 'Trần chi mỗi tháng phải là số USD, ví dụ 10.' };
  if (call === null) return { ok: false, detail: 'Trần mỗi lượt gọi phải là số USD, ví dụ 0.1.' };
  if (day > month) return { ok: false, detail: 'Trần chi mỗi ngày không được lớn hơn trần mỗi tháng.' };
  if (call > day) return { ok: false, detail: 'Trần mỗi lượt gọi không được lớn hơn trần mỗi ngày.' };
  return {
    ok: true,
    settings: {
      token,
      org: values.org?.trim() ?? '',
      capDayMicro: toMicro(day),
      capMonthMicro: toMicro(month),
      capCallMicro: toMicro(call),
      modules: parseModules(values.modules),
    },
  };
}

/** micro-USD → "$0.93", "$0.05", "$0.0006" */
export const usd = (micro: number): string => {
  const v = micro / 1e6;
  if (v === 0) return '$0';
  return `$${Math.abs(v) >= 0.1 ? v.toFixed(2) : v.toFixed(4).replace(/0+$/, '')}`;
};
