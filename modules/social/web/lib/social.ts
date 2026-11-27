// Formatting and small helpers of the social screens. Unknown numbers are "–" (or "không biết" for a number the
// platform cannot have, such as ER on YouTube), never 0.
import { fmtDec, fmtInt, fmtPct } from '@modules/marketing/web/lib/fbstudio';
import type { ChannelState, KpiDto, Milestone, SocialPlatform } from '@modules/social/server/types';

export type { ChannelCardDto, ChannelPageDto, ChannelState, ConnectionsDto, KpiDto, Milestone, OverviewDto, PostRowDto, SocialPlatform } from '@modules/social/server/types';

export const UNKNOWN = 'không biết';

export const PLATFORM_LABEL: Record<SocialPlatform, string> = { youtube: 'YouTube', instagram: 'Instagram' };

export const socialPath = (p: SocialPlatform) => `/m/social/${p}`;

export const MILESTONES: { key: Milestone; label: string }[] = [
  { key: 'latest', label: 'Hiện tại' },
  { key: '1h', label: '1 giờ' },
  { key: '24h', label: '24 giờ' },
  { key: '7d', label: '7 ngày' },
  { key: '28d', label: '28 ngày' },
];

/** 4.280 as in the drawings; null → "–". */
export const fmtCount = (n: number | null | undefined) => fmtInt(n);

export function kpiText(k: KpiDto): string {
  if (k.value === null || !Number.isFinite(k.value)) return '–';
  if (k.unit === 'pct') return fmtPct(k.value);
  if (k.unit === 'perWeek') return `${fmtDec(k.value, 1)} bài/tuần`;
  return fmtInt(k.value);
}

/** ×1,55 · cao hơn trung vị */
export function vsMedianText(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '–';
  const word = v > 1.05 ? 'cao hơn trung vị' : v < 0.95 ? 'thấp hơn trung vị' : 'ngang trung vị';
  return `×${fmtDec(v, 2)} · ${word}`;
}

/** 22/11 */
export function fmtDay(sec: number): string {
  const d = new Date(sec * 1000);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

/** "22/11 · 19:30" */
export function fmtWhen(sec: number | null | undefined): string {
  if (!sec) return '–';
  const d = new Date(sec * 1000);
  return `${fmtDay(sec)} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function fmtDuration(s: number | null): string {
  if (s === null || !Number.isFinite(s)) return '';
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** The server's message of a failed call ({ error: { message } }), else the error text. */
export function apiMessage(err: unknown): string {
  const body = (err as { body?: { error?: { message?: string } | string } })?.body;
  const e = body?.error;
  if (typeof e === 'string') return e;
  if (e?.message) return e.message;
  return err instanceof Error ? err.message : String(err);
}

export function stateTone(state: ChannelState): { bg: string; fg: string } {
  if (state === 'connected') return { bg: 'color-mix(in srgb, #22c55e 16%, transparent)', fg: 'color-mix(in srgb, #22c55e 55%, var(--color-text))' };
  if (state === 'expired' || state === 'error') return { bg: 'color-mix(in srgb, #f59e0b 16%, transparent)', fg: 'color-mix(in srgb, #f59e0b 55%, var(--color-text))' };
  return { bg: 'var(--color-elevated)', fg: 'var(--color-text-muted)' };
}

export const FORMAT_LABEL: Record<string, string> = { video: 'Video', short: 'Short', reel: 'Reel', image: 'Ảnh', carousel: 'Album' };
