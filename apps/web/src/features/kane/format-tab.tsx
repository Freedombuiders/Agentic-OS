import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { BadgeCheck, Bot, Pencil, Plus, RefreshCw, Send, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { KANE_DOWN_DRIVERS, KANE_FORMAT_STATUSES, KANE_UP_DRIVERS, type KaneFormatStatus, type KaneGsbRow, type KaneHypothesis } from '@aios/shared'
import { useKaneLabels } from './labels-en'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { kaneI18n } from '@/i18n/kane'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { DiscoverDialog } from './discover-dialog'
import { TaskStrip } from './task-strip'
import { FormatDialog, GsbDialog, HypothesisDialog, MARK } from './format-dialogs'
import { errMsg, fmtNum, kaneApi, kaneKeys, useFormatDetail, useFormats, useKaneMutation } from './kane-api'
import { Chip, EmptyState, TierChip } from './kane-ui'

const statusTone = (s: KaneFormatStatus) => (s === 'confirmed' ? 'ok' : s === 'watching' ? 'warn' : 'muted') as 'ok' | 'warn' | 'muted'
const MARK_KEYS = ['common.mark.no', 'common.mark.partly', 'common.mark.yes'] as const

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-[14px] border bg-card p-3 shadow-xs"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-0.5 text-lg font-semibold">{value}</p></div>
}

export function FormatTab() {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const locale = useLocale()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<'all' | KaneFormatStatus>('all')
  const [formatOpen, setFormatOpen] = useState<'new' | 'edit' | null>(null)
  const [gsbRow, setGsbRow] = useState<KaneGsbRow | 'new' | null>(null)
  const [hyp, setHyp] = useState<KaneHypothesis | 'new' | null>(null)
  const [discoverOpen, setDiscoverOpen] = useState(false)
  const formats = useFormats()
  const list = (formats.data ?? []).filter((f) => filter === 'all' || f.status === filter)
  const selId = params.get('f') ?? list[0]?.id ?? null
  const detail = useFormatDetail(selId)
  const select = (id: string | null) => setParams((p) => { const n = new URLSearchParams(p); if (id) n.set('f', id); else n.delete('f'); return n }, { replace: true })
  const keys = [kaneKeys.formats, ['kane', 'format']]

  const recompute = useKaneMutation(() => kaneApi.recompute(selId as string), { keys, ok: t('format.recomputeToast') })
  const gen = useKaneMutation(() => kaneApi.formatIdeas(selId as string), { keys: [], ok: () => toast.success(t('format.genIdeasToast')) })
  const confirmFormat = useKaneMutation(() => kaneApi.patchFormat(selId as string, { status: 'confirmed' }), { keys, ok: t('format.confirmedToast') })
  const delGsb = useKaneMutation((id: string) => kaneApi.deleteGsb(id), { keys })
  const delHyp = useKaneMutation((id: string) => kaneApi.deleteHypothesis(id), { keys })
  const lesson = useKaneMutation((id: string) => kaneApi.hypothesisToLessons(id), { keys, ok: t('format.lessonToast') })
  const delFormat = useKaneMutation(() => kaneApi.deleteFormat(selId as string), { keys, ok: () => { toast.success(t('format.deletedToast')); select(null) } })

  const d = detail.data
  const f = d?.format
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
    <TaskStrip kind="kane-formats" />
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="flex min-h-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('format.filterAria')}>
          {(['all', ...KANE_FORMAT_STATUSES] as const).map((s) => (
            <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)} className={cn('rounded-full border px-2.5 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring', filter === s ? 'border-tint-border bg-tint text-tint-foreground' : 'text-muted-foreground hover:bg-accent')}>
              {s === 'all' ? t('common.all') : labels.formatStatus[s]}
            </button>
          ))}
          <Button size="xs" className="ml-auto" onClick={() => setFormatOpen('new')}><Plus /> {t('format.newBtn')}</Button>
          <Button size="xs" variant="outline" onClick={() => setDiscoverOpen(true)}><Bot /> {t('format.discoverBtn')}</Button>
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pb-4">
          {formats.isLoading ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20" />) : formats.isError ? (
            <p className="text-sm text-destructive">{t('format.loadError', { msg: errMsg(formats.error, locale) })}</p>
          ) : list.length === 0 ? (
            <EmptyState title={t('format.emptyTitle')}>
              <p>{t('format.emptyDesc')}</p>
              <Button size="sm" onClick={() => setDiscoverOpen(true)}><Bot /> {t('format.discoverBtn')}</Button>
            </EmptyState>
          ) : list.map((x) => (
            <button key={x.id} type="button" onClick={() => select(x.id)} aria-current={x.id === selId} className={cn('w-full rounded-[14px] border bg-card p-3 text-left shadow-xs outline-none transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring', x.id === selId && 'border-tint-border bg-tint')}>
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-snug">{x.name}</p>
                <Chip tone={statusTone(x.status)}>{labels.formatStatus[x.status]}</Chip>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t('format.itemMeta', { media: labels.media[x.media], repeat: x.repeatCount, samples: x.gsbCount.gold + x.gsbCount.silver + x.gsbCount.bronze })}</p>
              <p className="mt-1.5 text-xs text-muted-foreground">{t('format.ourPosts')} <span className="font-medium text-foreground">{x.results.gold} Gold · {x.results.silver} Silver · {x.results.bronze} Bronze</span>{x.results.pending ? t('format.pendingSuffix', { count: x.results.pending }) : ''}</p>
            </button>
          ))}
        </div>
      </aside>

      <section className="min-h-0 min-w-0 overflow-y-auto overscroll-contain pb-6">
        {!selId ? <EmptyState title={t('format.pickHint')} /> : detail.isLoading ? <Skeleton className="h-96" /> : detail.isError || !f || !d ? (
          <p className="text-sm text-destructive">{t('format.loadError', { msg: errMsg(detail.error, locale) })}</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <h2 className="text-xl font-semibold">{f.name}</h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chip tone={statusTone(f.status)}>{labels.formatStatus[f.status]}</Chip>
                  <Chip>{labels.media[f.media]}</Chip>
                  {f.skill ? <Chip title={t('formatDlg.skill')}>{f.skill}</Chip> : null}
                  {f.coreDrivers.map((k) => <Chip key={k} tone="info">{labels.up[k]}</Chip>)}
                </div>
                {f.sources.length ? <p className="text-xs text-muted-foreground">{t('format.sources', { list: f.sources.join(', ') })}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setFormatOpen('edit')}><Pencil /> {t('common.edit')}</Button>
                <Button variant="outline" size="sm" aria-label={t('format.deleteAria')} onClick={() => { if (window.confirm(t('format.deleteConfirm', { name: f.name }))) delFormat.mutate(undefined) }}><Trash2 /></Button>
                <Button variant="outline" size="sm" disabled={recompute.isPending} onClick={() => recompute.mutate(undefined)}><RefreshCw className={recompute.isPending ? 'animate-spin' : ''} /> {t('format.recomputeBtn')}</Button>
                <Button size="sm" disabled={gen.isPending} onClick={() => gen.mutate(undefined)}><Sparkles /> {t('format.genIdeasBtn')}</Button>
              </div>
            </div>

            {f.status === 'watching' ? (
              <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-warn-border bg-warn px-3 py-2 text-sm text-warn-foreground">
                <span className="min-w-0 flex-1">{t('format.confirmHint', { repeat: f.repeatCount, gold: d.gsb.filter((g) => g.tier === 'gold').length })}</span>
                <Button size="sm" disabled={confirmFormat.isPending} onClick={() => { if (f.repeatCount >= 5 || window.confirm(t('format.confirmBelow', { repeat: f.repeatCount }))) confirmFormat.mutate(undefined) }}><BadgeCheck /> {t('format.confirmBtn')}</Button>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label={t('formatDlg.baseline')} value={fmtNum(f.baselineViews, locale)} />
              <Stat label={t('formatDlg.goldThreshold')} value={fmtNum(f.goldThreshold, locale)} />
              <Stat label={t('formatDlg.bronzeThreshold')} value={fmtNum(f.bronzeThreshold, locale)} />
              <Stat label={t('format.scoredSamples')} value={String(d.gsb.length)} />
            </div>

            {f.beats.length ? (
              <Card className="rounded-[14px] shadow-xs"><CardContent className="space-y-2 p-4">
                <h3 className="text-sm font-semibold">{t('formatDlg.beats')}</h3>
                <ol className="flex gap-2 overflow-x-auto pb-1">
                  {f.beats.map((b, i) => (
                    <li key={i} className="min-w-36 shrink-0 rounded-[10px] bg-inner p-2 text-xs">
                      <p className="text-muted-foreground">{b.at || t('format.beatFallback', { n: i + 1 })}</p><p className="font-medium">{b.label}</p>{b.note ? <p className="text-muted-foreground">{b.note}</p> : null}
                    </li>
                  ))}
                </ol>
              </CardContent></Card>
            ) : null}

            <Card className="rounded-[14px] shadow-xs"><CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">{t('format.gsbTitle')}</h3><Button size="xs" variant="outline" onClick={() => setGsbRow('new')}><Plus /> {t('format.addRow')}</Button></div>
              {d.gsb.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">{t('format.gsbEmpty')}</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead><tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-1.5 pr-2 font-medium">{t('format.colRank')}</th><th className="pr-2 font-medium">{t('format.colVideo')}</th><th className="pr-2 text-right font-medium">{t('format.colViews')}</th><th className="pr-2 font-medium">{t('format.colEov')}</th>
                      {KANE_UP_DRIVERS.map((k) => <th key={k} className="px-1 text-center font-medium" title={labels.up[k]}>{labels.up[k].slice(0, 4)}↑</th>)}
                      {KANE_DOWN_DRIVERS.map((k) => <th key={k} className="px-1 text-center font-medium" title={labels.down[k]}>{labels.down[k].slice(0, 4)}↓</th>)}
                      <th />
                    </tr></thead>
                    <tbody>
                      {d.gsb.map((r) => (
                        <tr key={r.id} className="border-b last:border-0">
                          <td className="py-1.5 pr-2"><TierChip tier={r.tier} /></td>
                          <td className="max-w-56 pr-2"><span className="line-clamp-2">{r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="hover:underline">{r.title}</a> : r.title}</span></td>
                          <td className="pr-2 text-right tabular-nums">{fmtNum(r.views, locale)}</td>
                          <td className="pr-2 text-xs">{r.eov || '—'}</td>
                          {[...r.up, ...r.down].map((m, i) => <td key={i} className="px-1 text-center" aria-label={t(MARK_KEYS[m] ?? 'common.mark.no')}>{MARK[m] ?? '○'}</td>)}
                          <td className="whitespace-nowrap text-right">
                            <Button size="icon-xs" variant="ghost" aria-label={t('format.editRowAria', { title: r.title })} onClick={() => setGsbRow(r)}><Pencil /></Button>
                            <Button size="icon-xs" variant="ghost" aria-label={t('format.deleteRowAria', { title: r.title })} onClick={() => { if (window.confirm(t('format.deleteRowConfirm'))) delGsb.mutate(r.id) }}><Trash2 /></Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-xs text-muted-foreground">{t('format.gsbLegend')}</p>
            </CardContent></Card>

            <Card className="rounded-[14px] shadow-xs"><CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">{t('format.hypTitle')}</h3><Button size="xs" variant="outline" onClick={() => setHyp('new')}><Plus /> {t('format.addHyp')}</Button></div>
              {d.hypotheses.length === 0 ? <p className="py-3 text-center text-sm text-muted-foreground">{t('format.hypEmpty')}</p> : (
                <ul className="divide-y">
                  {d.hypotheses.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-start gap-2 py-2 text-sm">
                      <Badge variant="outline">{h.code}</Badge>
                      <div className="min-w-0 flex-1"><p>{h.text}</p>{h.evidence ? <p className="text-xs text-muted-foreground">{h.evidence}</p> : null}</div>
                      <Chip tone={h.status === 'da-kiem-chung' ? 'ok' : h.status === 'bi-bac-bo' ? 'warn' : 'info'}>{labels.hypothesis[h.status]}</Chip>
                      <Button size="xs" variant="outline" disabled={!!h.lessonPath || lesson.isPending} onClick={() => lesson.mutate(h.id)}><Send /> {h.lessonPath ? t('format.inLessons') : t('format.sendLessons')}</Button>
                      <Button size="icon-xs" variant="ghost" aria-label={t('format.editCodeAria', { code: h.code })} onClick={() => setHyp(h)}><Pencil /></Button>
                      <Button size="icon-xs" variant="ghost" aria-label={t('format.deleteCodeAria', { code: h.code })} onClick={() => { if (window.confirm(t('format.deleteHypConfirm'))) delHyp.mutate(h.id) }}><Trash2 /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent></Card>
            {f.notes ? <p className="whitespace-pre-wrap text-sm text-muted-foreground">{f.notes}</p> : null}
          </div>
        )}
      </section>

      <FormatDialog open={formatOpen !== null} onOpenChange={(o) => { if (!o) setFormatOpen(null) }} format={formatOpen === 'edit' ? (f ?? null) : null} onSaved={(nf) => { if (formatOpen === 'new') select(nf.id) }} />
      {selId ? <GsbDialog open={gsbRow !== null} onOpenChange={(o) => { if (!o) setGsbRow(null) }} formatId={selId} row={gsbRow === 'new' ? null : gsbRow} /> : null}
      {selId ? <HypothesisDialog open={hyp !== null} onOpenChange={(o) => { if (!o) setHyp(null) }} formatId={selId} hyp={hyp === 'new' ? null : hyp} /> : null}
      <DiscoverDialog open={discoverOpen} onOpenChange={setDiscoverOpen} />
    </div>
    </div>
  )
}
