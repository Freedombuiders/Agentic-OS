import { Badge } from '@/components/ui/badge'
import { dreamI18n } from '@/i18n/dream'
import { useLocale, type Locale } from '@/lib/i18n'
import { fmtDay, fmtPct, fmtRatio, fmtViews } from './dream-api'

export const errMsg = (e: unknown, locale?: Locale) => (e instanceof Error ? e.message : dreamI18n.t('common.error', undefined, locale))

/** Ba nhãn: hệ số ×, lượt xem, tương tác. */
export function MetricBadges({ ratio, views, engagement }: { ratio: number | null; views: number | null; engagement: number | null }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  return (
    <div className="flex flex-wrap gap-1">
      <Badge variant={ratio !== null && ratio >= 3 ? 'default' : 'secondary'}>{ratio === null ? '×—' : fmtRatio(ratio, locale)}</Badge>
      <Badge variant="outline">{t('common.views', { views: fmtViews(views, locale) })}</Badge>
      <Badge variant="outline">{t('common.engagement', { pct: fmtPct(engagement, locale) })}</Badge>
    </div>
  )
}

export const channelLine = (name: string, postedAt: string | null, locale?: Locale) => `${name} · ${fmtDay(postedAt, locale)}`
