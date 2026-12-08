// Ô Xem nhanh bên phải màn danh sách khách (kiểu "preview" của HubSpot): bấm một dòng là thấy
// số chính, việc nên làm tiếp, thẻ và lịch hẹn — không phải rời danh sách.
import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { spaCustomerI18n } from '@/i18n/spa-customer'
import { useSpaCustomerOverview } from './api'
import { SpaApptsBrief, SpaCardsBrief, SpaCustomerActions, SpaNextStepBlock } from './summary'
import { SpaErrorBox, SpaPill, SpaStat, SpaTableSkeleton, spaDate, spaMoney, spaMoneyShort } from './ui'

export function SpaCustomerPreviewSheet({ customerId, onOpenChange }: { customerId: string | null; onOpenChange: (open: boolean) => void }) {
  const t = spaCustomerI18n.useT()
  const overview = useSpaCustomerOverview(customerId ?? undefined)
  const o = overview.data
  const c = o?.customer

  return (
    <Sheet open={!!customerId} onOpenChange={onOpenChange}>
      <SheetContent className="spa-theme w-full gap-0 overflow-y-auto sm:max-w-md" style={{ background: 'var(--spa-bg)', borderColor: 'var(--spa-border)' }}>
        <SheetHeader className="px-4 pt-4">
          <SheetDescription className="text-[11px] font-medium tracking-wide uppercase" style={{ color: 'var(--spa-fg-label)' }}>{t('preview.title')}</SheetDescription>
          <SheetTitle className="text-[18px]" style={{ color: 'var(--spa-fg)' }}>{c?.full_name ?? t('common.loading')}</SheetTitle>
          {c ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="spa-num text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>{c.code} · {c.phone}</span>
              {c.group_name ? <SpaPill tone="gold">{c.group_name}</SpaPill> : null}
            </div>
          ) : null}
        </SheetHeader>

        <div className="flex flex-col gap-3 p-4">
          {overview.isError ? (
            <SpaErrorBox
              title={t('state.error.title')}
              message={overview.error instanceof Error ? overview.error.message : undefined}
              onRetry={() => void overview.refetch()}
              retryLabel={t('state.error.retry')}
            />
          ) : !o || !c ? (
            <SpaTableSkeleton rows={5} cols={2} />
          ) : (
            <>
              <SpaCustomerActions customer={c} />
              <div className="grid grid-cols-2 gap-2">
                <SpaStat label={t('detail.spend')} value={spaMoneyShort(o.total_spend)} tone="gold" />
                <SpaStat label={t('detail.debt')} value={spaMoney(o.debt)} tone={o.debt > 0 ? 'warn' : 'plain'} />
                <SpaStat label={t('detail.visits')} value={o.visit_count} hint={o.last_visit_at ? spaDate(o.last_visit_at) : t('common.never')} />
                <SpaStat label={t('detail.sessions')} value={`${o.session_used}/${o.session_total}`} />
              </div>
              <SpaNextStepBlock overview={o} />
              <SpaCardsBrief overview={o} customer={c} />
              <SpaApptsBrief overview={o} customer={c} />
              <Link
                to={`/spa/customers/${c.id}`}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[9px] border text-[13px] font-medium"
                style={{ borderColor: 'var(--spa-border)', color: 'var(--spa-fg)' }}
              >
                {t('preview.open')}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
