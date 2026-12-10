// Màn "Chi tiết thẻ liệu trình".
// Ngoài số buổi, màn này phải trả lời được: khách đang dùng thẻ theo nhịp nào,
// buổi nào cách buổi trước bao lâu, và còn treo bao nhiêu tiền dịch vụ.
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, CalendarClock, Ban, ClipboardPlus, FileImage, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { spaCardI18n } from '@/i18n/spa-card'
import { SpaShell } from './spa-shell'
import { useSpaCard } from './card/api'
import { dateTimeVi, dateVi, money, num } from './card/format'
import {
  SpaCardStatusPill,
  SpaEmpty,
  SpaErrorState,
  SpaPanel,
  SpaSessionBar,
  SpaStat,
  SpaTableSkeleton,
  SpaTd,
  SpaTh,
} from './card/ui'
import { SpaExtendCardDialog, SpaRevokeCardDialog, SpaUseSessionDialog, SpaVoidSessionDialog } from './card/dialogs'
import { useSpaCardReports } from './card/report-api'
import { SpaSessionReportDialog } from './card/report-dialog'
import { SpaReportProgress } from './card/report-progress'
import { spaReportI18n } from '@/i18n/spa-report'
import { useScreenContext } from '@/features/jarvis/screen-context'

export function SpaCardDetailPage() {
  const t = spaCardI18n.useT()
  const { id } = useParams<{ id: string }>()
  const detail = useSpaCard(id)
  const [useOpen, setUseOpen] = useState(false)
  const [revokeOpen, setRevokeOpen] = useState(false)
  const [extendOpen, setExtendOpen] = useState(false)
  const [voidUsageId, setVoidUsageId] = useState<string | null>(null)
  // Báo cáo tình trạng đang mở: theo đơn trừ buổi (một lần khách tới).
  const [reportVisit, setReportVisit] = useState<{ orderId: string; seq: number | null } | null>(null)
  const tr = spaReportI18n.useT()
  const reports = useSpaCardReports(id)
  const cd = detail.data
  useScreenContext([cd && { kind: 'spa.card', id: cd.id, label: `${cd.code}${cd.customer_name ? ` · ${cd.customer_name}` : ''}` }])

  const back = (
    <Button asChild size="sm" variant="ghost">
      <Link to="/spa/cards"><ArrowLeft className="size-3.5" aria-hidden /> {t('page.back')}</Link>
    </Button>
  )

  if (detail.isLoading) {
    return (
      <SpaShell title={t('page.detailTitle')}>
        {back}
        <div className="mt-3"><SpaTableSkeleton rows={5} cols={4} /></div>
      </SpaShell>
    )
  }

  if (detail.isError || !detail.data) {
    const notFound = detail.error instanceof ApiError && detail.error.status === 404
    return (
      <SpaShell title={t('page.detailTitle')}>
        {back}
        <div className="mt-3">
          {notFound ? (
            <SpaEmpty title={t('state.detailError')} body={t('state.notFound')} />
          ) : (
            <SpaErrorState
              title={t('state.detailError')}
              message={detail.error instanceof ApiError ? detail.error.message : String(detail.error)}
              onRetry={() => void detail.refetch()}
            />
          )}
        </div>
      </SpaShell>
    )
  }

  const card = detail.data
  const r = card.rhythm
  const reportByOrder = new Map((reports.data ?? []).map((x) => [x.order_id, x]))
  // Hàng đầu tiên của mỗi lần tới (một đơn có thể trừ nhiều dịch vụ) mang nút báo cáo; seq nhỏ nhất của đơn là số buổi.
  const firstRowOfVisit = new Map<string, { id: string; seq: number }>()
  for (const u of card.usages) {
    if (u.voided_at) continue
    const cur = firstRowOfVisit.get(u.order_id)
    if (!cur || u.seq < cur.seq) firstRowOfVisit.set(u.order_id, { id: u.id, seq: u.seq })
  }
  const days = (n: number | null | undefined) => (n === null || n === undefined ? t('detail.noData') : t('detail.days', { n: num(n) }))

  return (
    <SpaShell title={`${card.code} · ${card.customer_name ?? ''}`.trim()}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {back}
        <div className="flex flex-wrap items-center gap-2">
          <SpaCardStatusPill status={card.status} />
          <Button size="sm" variant="outline" onClick={() => setExtendOpen(true)}>
            <CalendarClock className="size-3.5" aria-hidden /> {t('action.extend')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setRevokeOpen(true)}>
            <Ban className="size-3.5" aria-hidden /> {t('action.revoke')}
          </Button>
          {/* Hành động chính của màn — chỗ duy nhất dùng nút vàng kim. */}
          <Button size="sm" onClick={() => setUseOpen(true)} disabled={card.status !== 'active'}>
            {t('action.use')}
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <SpaStat label={t('detail.value')} value={money(card.value)} hint={card.package_name ?? undefined} />
        <SpaStat
          tone="warn"
          label={t('detail.owedNow')}
          value={card.unused_value === null ? t('cell.notConvertible') : money(card.unused_value ?? 0)}
          hint={
            card.remaining_sessions === null
              ? t('cell.unlimitedSessions')
              : t('cell.usedOf', { used: num(card.used_sessions ?? 0), total: num(card.total_sessions ?? 0) })
          }
        />
        <SpaStat label={t('col.expires')} value={card.expires_at ? dateVi(card.expires_at) : t('cell.noExpiry')} />
        <SpaStat
          label={t('detail.order')}
          value={card.order_code ?? '—'}
          hint={`${t('col.card')} ${dateVi(card.created_at)}`}
        />
      </div>

      {/* Nhịp buổi: khách mua xong bao lâu mới làm buổi đầu, giãn cách thực tế, bao lâu thì xong. */}
      <div className="mt-4">
        <SpaPanel title={t('detail.rhythm')} desc={t('detail.rhythmDesc')}>
          <dl className="grid gap-3 sm:grid-cols-5">
            {[
              [t('detail.daysToFirst'), days(r.days_to_first)],
              [t('detail.avgGap'), days(r.avg_gap_days)],
              [t('detail.span'), days(r.span_days)],
              [t('detail.plannedGap'), days(r.planned_gap_days)],
              [t('detail.projected'), days(r.projected_days_left)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>{label}</dt>
                <dd className="spa-num mt-0.5 text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>{value}</dd>
              </div>
            ))}
          </dl>
        </SpaPanel>
      </div>

      <div className="mt-4">
        <SpaPanel title={t('detail.services')} desc={t('detail.servicesDesc')}>
          {card.items.length === 0 ? (
            <SpaEmpty title={t('use.noItem')} />
          ) : (
            <ul className="space-y-3">
              {card.items.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs" style={{ color: 'var(--spa-fg)' }}>{i.service_name ?? i.service_id}</span>
                  <SpaSessionBar used={i.used} total={i.total} />
                </li>
              ))}
            </ul>
          )}
        </SpaPanel>
      </div>

      <div className="mt-4">
        <SpaReportProgress
          reports={reports.data ?? []}
          onOpen={(x) => setReportVisit({ orderId: x.order_id, seq: x.seq ?? null })}
        />
      </div>

      <div className="mt-4">
        <SpaPanel title={t('detail.history')} desc={t('detail.historyDesc')}>
          {card.usages.length === 0 ? (
            <SpaEmpty title={t('detail.noHistory')} body={t('state.emptyBody')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <SpaTh>{t('hcol.seq')}</SpaTh>
                    <SpaTh>{t('hcol.service')}</SpaTh>
                    <SpaTh>{t('hcol.usedAt')}</SpaTh>
                    {/* Giãn cách là thứ nói lên khách có đi đều hay không. */}
                    <SpaTh>{t('hcol.gap')}</SpaTh>
                    <SpaTh>{t('hcol.staff')}</SpaTh>
                    <SpaTh>{t('hcol.order')}</SpaTh>
                    <SpaTh>{t('hcol.note')}</SpaTh>
                    <SpaTh>{tr('col.report')}</SpaTh>
                    <SpaTh />
                  </tr>
                </thead>
                <tbody>
                  {card.usages.map((u) => (
                    <tr key={u.id} style={{ borderTop: '1px solid var(--spa-border-sub)', opacity: u.voided_at ? 0.55 : 1 }}>
                      <SpaTd className="spa-num">{u.seq}</SpaTd>
                      <SpaTd>{u.service_name ?? '—'}</SpaTd>
                      <SpaTd className="spa-num">{dateTimeVi(u.used_at)}</SpaTd>
                      <SpaTd className="spa-num">
                        {u.voided_at
                          ? '—'
                          : u.gap_days === null || u.gap_days === undefined
                            ? t('hcell.first')
                            : t('detail.days', { n: num(u.gap_days) })}
                      </SpaTd>
                      <SpaTd>{u.staff_name ?? u.staff_id ?? '—'}</SpaTd>
                      <SpaTd>{u.order_code ?? '—'}</SpaTd>
                      <SpaTd>
                        {u.voided_at ? (
                          <span style={{ color: 'var(--spa-danger)' }}>
                            {t('hcell.voided')}: {u.void_reason ?? '—'}
                          </span>
                        ) : (
                          (u.note ?? '')
                        )}
                      </SpaTd>
                      <SpaTd>
                        {firstRowOfVisit.get(u.order_id)?.id === u.id &&
                          (() => {
                            const rep = reportByOrder.get(u.order_id)
                            const seq = firstRowOfVisit.get(u.order_id)!.seq
                            return (
                              <Button size="sm" variant="ghost" onClick={() => setReportVisit({ orderId: u.order_id, seq })}>
                                {rep ? <FileImage className="size-3.5" aria-hidden /> : <ClipboardPlus className="size-3.5" aria-hidden />}
                                {rep ? `${tr('action.open')} · ${tr('cell.photos', { n: rep.photos.length })}` : tr('action.add')}
                              </Button>
                            )
                          })()}
                      </SpaTd>
                      <SpaTd>
                        {!u.voided_at && (
                          <Button size="sm" variant="ghost" onClick={() => setVoidUsageId(u.id)}>
                            <Undo2 className="size-3.5" aria-hidden /> {t('action.void')}
                          </Button>
                        )}
                      </SpaTd>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SpaPanel>
      </div>

      <SpaUseSessionDialog
        card={card}
        open={useOpen}
        onOpenChange={setUseOpen}
        onUsed={(x) => setReportVisit({ orderId: x.order_id, seq: Math.min(...x.usages.map((u) => u.seq)) })}
      />
      {reportVisit && (
        <SpaSessionReportDialog
          cardId={card.id}
          orderId={reportVisit.orderId}
          seq={reportVisit.seq}
          report={reportByOrder.get(reportVisit.orderId) ?? null}
          open
          onOpenChange={(v) => !v && setReportVisit(null)}
        />
      )}
      <SpaVoidSessionDialog cardId={card.id} usageId={voidUsageId} onOpenChange={(v) => !v && setVoidUsageId(null)} />
      <SpaRevokeCardDialog cardId={card.id} open={revokeOpen} onOpenChange={setRevokeOpen} />
      <SpaExtendCardDialog cardId={card.id} currentExpiry={card.expires_at} open={extendOpen} onOpenChange={setExtendOpen} />
    </SpaShell>
  )
}
