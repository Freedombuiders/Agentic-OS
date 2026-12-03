import { X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import { intlLocale, useLocale } from '@/lib/i18n'
import { useCancelScan, useScans } from './outreach-api'
import { errText, fmtDateTime, ScanStateBadge } from './shared-ui'

/** Các lần quét gần đây: tiến độ, trạng thái, nút huỷ. */
export function ScansPanel({ accountId }: { accountId: string }) {
  const t = zaloOutreachI18n.useT()
  const locale = useLocale()
  const scans = useScans(accountId)
  const cancel = useCancelScan()
  const list = (scans.data?.scans ?? []).slice(0, 5)
  if (!list.length) return null
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t('scans.heading')}</p>
      <div className="grid gap-2 md:grid-cols-2">
        {list.map((s) => {
          const live = s.state === 'queued' || s.state === 'running'
          const pct = s.totalGroups ? Math.round((s.scannedGroups / s.totalGroups) * 100) : live ? 0 : 100
          return (
            <div key={s.id} className="space-y-2 rounded-[14px] border bg-card p-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{s.source === 'link' ? t('scans.viaLink') : t('scans.ofGroups', { count: s.totalGroups })}</p>
                  <p className="text-xs text-muted-foreground">{t('scans.meta', { time: fmtDateTime(s.createdAt, locale), count: s.memberCount.toLocaleString(intlLocale(locale)) })}</p>
                </div>
                <div className="flex items-center gap-1">
                  <ScanStateBadge state={s.state} />
                  {live ? (
                    <Button variant="ghost" size="icon" className="size-7" aria-label={t('scans.cancelAria')} onClick={() => cancel.mutate(s.id, { onError: (e) => toast.error(errText(e)) })}><X /></Button>
                  ) : null}
                </div>
              </div>
              <Progress value={pct} />
              <p className="text-xs text-muted-foreground">{t('scans.progress', { done: s.scannedGroups, total: s.totalGroups })}{s.error ? ` · ${s.error}` : ''}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
