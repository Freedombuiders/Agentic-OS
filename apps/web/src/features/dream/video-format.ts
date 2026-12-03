import type { DreamVideoFull } from '@aios/shared'
import { dreamI18n } from '@/i18n/dream'
import type { Locale } from '@/lib/i18n'

export const isVertical = (v: DreamVideoFull) =>
  v.platform === 'tiktok' || v.platform === 'instagram' || v.platform === 'douyin' || /\/shorts\//.test(v.url)

export function timeAgo(iso: string | null, locale?: Locale): string {
  if (!iso) return dreamI18n.t('time.unknown', undefined, locale)
  const d = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000))
  if (d < 1) return dreamI18n.t('time.today', undefined, locale)
  if (d < 30) return dreamI18n.t('time.daysAgo', { n: d }, locale)
  if (d < 365) return dreamI18n.t('time.monthsAgo', { n: Math.floor(d / 30) }, locale)
  return dreamI18n.t('time.yearsAgo', { n: Math.floor(d / 365) }, locale)
}
