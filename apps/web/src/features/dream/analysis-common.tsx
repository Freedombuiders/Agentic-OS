import { Badge } from '@/components/ui/badge'
import { fmtDay, fmtPct, fmtRatio, fmtViews } from './dream-api'

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra.')

/** Ba nhãn: hệ số ×, lượt xem, tương tác. */
export function MetricBadges({ ratio, views, engagement }: { ratio: number | null; views: number | null; engagement: number | null }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Badge variant={ratio !== null && ratio >= 3 ? 'default' : 'secondary'}>{ratio === null ? '×—' : fmtRatio(ratio)}</Badge>
      <Badge variant="outline">{fmtViews(views)} lượt xem</Badge>
      <Badge variant="outline">{fmtPct(engagement)} tương tác</Badge>
    </div>
  )
}

export const channelLine = (name: string, postedAt: string | null) => `${name} · ${fmtDay(postedAt)}`
