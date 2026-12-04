import { useState } from 'react'
import { Link } from 'react-router'
import { FileText, HandCoins, PencilLine, Sparkles } from 'lucide-react'
import { type KtReceivableItem, type KtReceivables } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { keToanI18n } from '@/i18n/ke-toan'
import { useLocale } from '@/lib/i18n'
import { useKtLabels } from './labels'
import { chatUrl, errMsg, useAsk, useKtPayables, useKtReceivables, useKtTeam } from './ke-toan-api'
import { AGING_STYLE, dm, vndFull, vndShort } from './format'
import { BlockSkeleton, Chip, EmptyState, Panel } from './parts'
import { ComposeDialog, DraftDialog } from './reminder-parts'

function AgingBar({ r }: { r: KtReceivables }) {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const labels = useKtLabels()
  const total = r.buckets.reduce((a, b) => a + b.amountVnd, 0)
  return (
    <Panel title={t('rec.agingTitle')} hint={t('rec.agingHint', { total: vndShort(r.totalVnd, locale), overdue: vndShort(r.overdueVnd, locale) })}>
      {total <= 0 ? (
        <p className="text-sm text-muted-foreground">{t('rec.nothingReceivable')}</p>
      ) : (
        <>
          <div className="flex h-5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={t('rec.agingChartAria')}>
            {r.buckets.filter((b) => b.amountVnd > 0).map((b) => (
              <div key={b.id} style={{ width: `${(b.amountVnd / total) * 100}%`, background: AGING_STYLE[b.id].color }} title={`${labels.aging[b.id]}: ${vndFull(b.amountVnd, locale)}`} />
            ))}
          </div>
          <ul className="grid gap-2 text-xs sm:grid-cols-3 lg:grid-cols-5">
            {r.buckets.map((b) => (
              <li key={b.id} className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: AGING_STYLE[b.id].color }} />
                <span className="min-w-0">
                  <span className="block truncate text-muted-foreground">{labels.aging[b.id]}</span>
                  <span className="font-semibold tabular-nums">{vndShort(b.amountVnd, locale)}</span> <span className="text-muted-foreground">({b.count})</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  )
}

function Payables() {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const labels = useKtLabels()
  const p = useKtPayables(30)
  return (
    <Panel title={t('rec.payablesTitle')} hint={t('rec.payablesHint')}>
      {p.isLoading ? (
        <BlockSkeleton className="h-24" />
      ) : !p.data?.length ? (
        <EmptyState title={t('rec.payablesEmptyTitle')} body={t('rec.payablesEmptyBody')} links={[{ to: '/accounting/settings', label: t('rec.addRecurringLink') }]} />
      ) : (
        <ul className="divide-y text-sm">
          {p.data.map((x, i) => (
            <li key={`${x.recurringId}-${x.dueDate}-${i}`} className="flex items-center gap-2 py-2">
              <span className="w-10 shrink-0 text-xs tabular-nums text-muted-foreground">{dm(x.dueDate, locale)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{x.label}</span>
                <span className="text-xs text-muted-foreground">{labels.category[x.category]}</span>
              </span>
              <span className="font-medium tabular-nums">{vndShort(x.amountVnd, locale)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

export function ReceivablesTab() {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const labels = useKtLabels()
  const rec = useKtReceivables()
  const team = useKtTeam()
  const ask = useAsk()
  const [compose, setCompose] = useState<KtReceivableItem | null>(null)
  const [draft, setDraft] = useState<KtReceivableItem | null>(null)
  const cn = team.data?.find((m) => m.role === 'cong-no')
  const askBot = (it: KtReceivableItem) => ask.mutate({ role: 'cong-no', paymentId: it.paymentId, note: '' })
  const lastChat = cn?.lastTask?.thread && cn.genbotBotId ? chatUrl(cn.genbotBotId, cn.lastTask.thread) : null

  if (rec.isLoading) return <div className="grid gap-4"><BlockSkeleton className="h-28" /><BlockSkeleton className="h-64" /></div>
  if (rec.isError || !rec.data)
    return <EmptyState title={t('rec.loadError')} body={errMsg(rec.error)} />
  const r = rec.data
  return (
    <div className="grid w-full gap-4">
      <AgingBar r={r} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title={t('rec.customersTitle')}
          hint={t('rec.customersHint')}
          action={lastChat ? <Link to={lastChat} className="text-xs font-medium text-primary underline-offset-2 hover:underline">{t('rec.openBotChat')}</Link> : undefined}
        >
          {!r.items.length ? (
            <EmptyState icon={<HandCoins className="size-6" />} title={t('rec.emptyTitle')} body={t('rec.emptyBody')} links={[{ to: '/crm', label: t('rec.openCrm') }]} />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('rec.col.customer')}</TableHead>
                    <TableHead>{t('rec.col.contractStage')}</TableHead>
                    <TableHead className="text-right">{t('rec.col.remaining')}</TableHead>
                    <TableHead>{t('rec.col.aging')}</TableHead>
                    <TableHead>{t('rec.col.reminder')}</TableHead>
                    <TableHead className="text-right"><span className="sr-only">{t('rec.col.actions')}</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.items.map((it) => (
                    <TableRow key={it.paymentId}>
                      <TableCell className="max-w-44">
                        <p className="truncate font-medium">{it.contactName || it.companyName || '—'}</p>
                        {it.contactName && it.companyName ? <p className="truncate text-xs text-muted-foreground">{it.companyName}</p> : null}
                      </TableCell>
                      <TableCell className="max-w-48 text-xs"><span className="font-medium">{it.contractCode}</span> · {it.label}<br /><span className="text-muted-foreground">{t('rec.dueDate', { date: dm(it.dueDate, locale) })}</span></TableCell>
                      <TableCell className="text-right font-medium tabular-nums" title={vndFull(it.remainingVnd, locale)}>{vndShort(it.remainingVnd, locale)}</TableCell>
                      <TableCell><Chip className={AGING_STYLE[it.bucket].chip}>{it.daysOverdue > 0 ? t('rec.daysOverdue', { days: it.daysOverdue }) : labels.aging[it.bucket]}</Chip></TableCell>
                      <TableCell className="text-xs">
                        {it.reminder ? (
                          <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setDraft(it)}>
                            {labels.reminderStatus[it.reminder.status]}
                          </button>
                        ) : <span className="text-muted-foreground">{t('rec.notReminded')}</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {it.reminder ? <Button size="icon" variant="ghost" className="size-8" aria-label={t('rec.viewDraftAria')} onClick={() => setDraft(it)}><FileText className="size-4" /></Button> : null}
                          <Button size="sm" variant="outline" disabled={ask.isPending || !!cn?.problem} title={cn?.problem ?? undefined} onClick={() => askBot(it)}><Sparkles className="size-3.5" /> {t('rec.botDrafts')}</Button>
                          <Button size="icon" variant="ghost" className="size-8" aria-label={t('rec.writeMyself')} title={t('rec.writeMyself')} onClick={() => setCompose(it)}><PencilLine className="size-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Panel>
        <Payables />
      </div>
      <ComposeDialog item={compose} onClose={() => setCompose(null)} />
      <DraftDialog item={draft} onClose={() => setDraft(null)} />
    </div>
  )
}
