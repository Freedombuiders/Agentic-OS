import { ChevronDown, ChevronRight } from 'lucide-react'
import { AUDIT_DIMENSIONS, type AuditBucket, type AuditDimension } from '@aios/shared'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { auditI18n } from '@/i18n/audit'
import { fmtX } from './audit-api'

export function barClass(b: AuditBucket) {
  if (b.verdict === 'thin') return 'bg-muted-foreground/30'
  if (b.lift >= 1) return b.verdict === 'win' ? 'bg-emerald-500' : 'bg-emerald-400/70'
  return 'bg-orange-400'
}

export function PerformanceCard({ dimension, onDimension, buckets, selected, onSelect }: {
  dimension: AuditDimension; onDimension: (d: AuditDimension) => void; buckets: AuditBucket[]; selected: string | null; onSelect: (key: string) => void
}) {
  const t = auditI18n.useT()
  const max = Math.max(1.5, ...buckets.filter((b) => b.verdict !== 'thin').map((b) => b.lift))
  return (
    <div className="rounded-[14px] border bg-card p-4 shadow-xs">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        {t('perfBy')}
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex items-center gap-1 rounded-full border bg-inner px-3 py-1 text-sm font-medium outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-ring">
            {t(`dim.${dimension}`)}<ChevronDown className="size-3.5" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {AUDIT_DIMENSIONS.map((d) => <DropdownMenuItem key={d} onSelect={() => onDimension(d)}>{t(`dim.${d}`)}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {buckets.length === 0 ? <p className="py-6 text-sm text-muted-foreground">{t('noBuckets')}</p> : (
        <ul className="space-y-1">
          {buckets.map((b) => {
            const thin = b.verdict === 'thin'
            const active = b.key === selected
            const title = b.ciLow != null && b.ciHigh != null
              ? t('bucketTip', { n: b.n, lo: b.ciLow.toFixed(1), hi: b.ciHigh.toFixed(1) }) : t('bucketTipNoCi', { n: b.n })
            return (
              <li key={b.key}>
                <button type="button" title={title} onClick={() => onSelect(b.key)} aria-pressed={active}
                  className={cn('relative flex w-full items-center gap-3 rounded-lg py-2 pr-2 pl-3 text-left text-sm outline-none transition-colors hover:bg-inner focus-visible:ring-2 focus-visible:ring-ring', active && 'bg-inner')}>
                  {active && <span className="absolute inset-y-1 left-0 w-1 rounded-full bg-primary" aria-hidden />}
                  <span className="w-32 shrink-0 truncate font-medium sm:w-52 xl:w-64">{b.label}</span>
                  <span className="h-2.5 min-w-0 flex-1 rounded-full bg-muted xl:max-w-48">
                    <span className={cn('block h-full rounded-full', barClass(b))} style={{ width: `${thin ? 8 : Math.max(4, Math.min(100, (b.lift / max) * 100))}%` }} />
                  </span>
                  <span className={cn('w-16 shrink-0 text-right tabular-nums font-semibold', thin ? 'text-xs font-normal text-muted-foreground' : b.lift >= 1 ? 'text-emerald-600 dark:text-emerald-400' : 'text-orange-500')}>
                    {thin ? t('thin') : fmtX(b.lift)}
                  </span>
                  <ChevronRight className={cn('size-4 shrink-0 text-muted-foreground', !active && 'opacity-0')} aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
