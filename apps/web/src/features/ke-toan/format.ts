import { getLocale, intlLocale, type Locale } from '@/lib/i18n'

const resolveLocale = (locale?: unknown): Locale => (locale === 'en' || locale === 'vi' ? locale : getLocale())

export const numFmt = (n: number, d = 0, locale?: Locale): string =>
  n.toLocaleString(intlLocale(resolveLocale(locale)), { maximumFractionDigits: d, minimumFractionDigits: 0 })

/** EN: 842M, 1.28 B, 35k · VI: 842tr, 1,28 tỷ, 35k. Giữ dấu âm. */
export function vndShort(v: number | null | undefined, locale?: Locale): string {
  if (v === null || v === undefined) return '—'
  const loc = resolveLocale(locale)
  const a = Math.abs(v)
  const s = v < 0 ? '-' : ''
  if (a >= 1e9) return loc === 'vi' ? `${s}${numFmt(a / 1e9, 2, loc)} tỷ` : `${s}${numFmt(a / 1e9, 2, loc)} B`
  if (a >= 1e6) return loc === 'vi' ? `${s}${numFmt(a / 1e6, a >= 1e8 ? 0 : 1, loc)}tr` : `${s}${numFmt(a / 1e6, a >= 1e8 ? 0 : 1, loc)}M`
  if (a >= 1e3) return `${s}${numFmt(a / 1e3, 0, loc)}k`
  return `${s}${numFmt(a, 0, loc)}`
}

export const vndFull = (v: number | null | undefined, locale?: Locale): string =>
  v === null || v === undefined ? '—' : `${numFmt(v, 0, resolveLocale(locale))} VND`

export const pct = (v: number | null | undefined, d = 1, locale?: Locale): string =>
  v === null || v === undefined ? '—' : `${numFmt(v, d, resolveLocale(locale))}%`

/** YYYY-MM-DD → ngày/tháng theo ngôn ngữ (vi: d/M, en: M/d). */
export function dm(iso: string, locale?: Locale): string {
  const [y, m, d] = iso.split('-')
  if (!y || !m || !d) return iso
  const loc = resolveLocale(locale)
  return new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString(intlLocale(loc), { day: 'numeric', month: 'numeric' })
}

/** YYYY-MM-DD → ngày/tháng/năm theo ngôn ngữ (vi: dd/MM/yyyy, en: MM/dd/yyyy). */
export function dmy(iso: string, locale?: Locale): string {
  const [y, m, d] = iso.split('-')
  if (!y || !m || !d) return iso
  const loc = resolveLocale(locale)
  return new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString(intlLocale(loc), { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function monthLabel(ym: string, locale?: Locale): string {
  const loc = resolveLocale(locale)
  if (loc === 'vi') return `T${Number(ym.slice(5, 7))}`
  return new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleString(intlLocale(loc), { month: 'short' })
}

export function monthLong(ym: string, locale?: Locale): string {
  const loc = resolveLocale(locale)
  const raw = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleString(intlLocale(loc), { month: 'long', year: 'numeric' })
  return loc === 'vi' ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw
}

export function shiftMonth(ym: string, delta: number): string {
  const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const currentMonth = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** % thay đổi so kỳ trước */
export const deltaPct = (cur: number, prev: number): number | null => (prev > 0 ? ((cur - prev) / prev) * 100 : null)

// Màu ngữ nghĩa dùng cho biểu đồ và chip (đọc được cả sáng/tối).
export const KT_COLOR = {
  good: 'oklch(0.66 0.16 155)',
  bad: 'oklch(0.63 0.21 25)',
  warn: 'oklch(0.78 0.15 75)',
  info: 'oklch(0.62 0.15 250)',
  violet: 'oklch(0.62 0.18 295)',
  muted: 'oklch(0.7 0.02 260)',
} as const
export const DONUT_COLORS = [KT_COLOR.violet, KT_COLOR.info, KT_COLOR.warn, KT_COLOR.good, KT_COLOR.bad, 'oklch(0.7 0.12 200)', 'oklch(0.7 0.14 340)', KT_COLOR.muted]

export const RISK_STYLE = {
  cao: { bar: 'bg-rose-500', chip: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' },
  vua: { bar: 'bg-amber-500', chip: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' },
  thap: { bar: 'bg-emerald-500', chip: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' },
  'thong-tin': { bar: 'bg-sky-500', chip: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' },
} as const

export const AGING_STYLE = {
  'trong-han': { color: KT_COLOR.good, chip: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' },
  '1-30': { color: KT_COLOR.warn, chip: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' },
  '31-60': { color: 'oklch(0.72 0.17 50)', chip: 'bg-orange-500/12 text-orange-700 dark:text-orange-300' },
  '61-90': { color: 'oklch(0.66 0.2 35)', chip: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' },
  'tren-90': { color: KT_COLOR.bad, chip: 'bg-red-600/15 text-red-700 dark:text-red-300' },
} as const
