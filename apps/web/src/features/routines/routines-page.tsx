import { MetricTile, dailyCounts } from '@/components/metric-tile'
import { CalendarClock as ScheduleIcon, CircleCheck as RateIcon, Repeat2 as RepeatIcon, Activity as ActivityIcon } from 'lucide-react'
import { QuickFilter } from '@/components/quick-filter'
// AIOS › Lịch chạy: mọi routine (việc hẹn giờ) của agent GenBot ở một trang — xem, bật/tắt, chạy ngay, sửa, xoá, lịch sử chạy.
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, MessagesSquare, Pencil, Play, Plus, Search, Square, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Markdown } from '@/features/products/markdown'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { routinesI18n } from '@/i18n/routines'
import { api } from '@/lib/api'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { RoutineDialog } from './routine-dialog'
import type { Routine, RoutineRun, RoutineSchedule, RoutinesResponse } from './types'

const card = 'rounded-[14px] border bg-card shadow-xs'
const ACTIVE = new Set(['queued', 'running', 'waiting', 'needsInput', 'needs_input'])
type StKey = 'queued' | 'running' | 'waiting' | 'needsInput' | 'completed' | 'failed' | 'cancelled' | 'missed' | 'skipped'
const STATUS: Record<string, { key: StKey; dot: string; pill: string }> = {
  queued: { key: 'queued', dot: 'bg-sky-500', pill: 'bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  running: { key: 'running', dot: 'bg-emerald-500 animate-pulse', pill: 'bg-ok text-ok-foreground' },
  waiting: { key: 'waiting', dot: 'bg-amber-500', pill: 'bg-warn text-warn-foreground' },
  needsInput: { key: 'needsInput', dot: 'bg-amber-500', pill: 'bg-warn text-warn-foreground' },
  needs_input: { key: 'needsInput', dot: 'bg-amber-500', pill: 'bg-warn text-warn-foreground' },
  completed: { key: 'completed', dot: 'bg-violet-500', pill: 'bg-violet-500/10 text-violet-700 dark:text-violet-300' },
  failed: { key: 'failed', dot: 'bg-destructive', pill: 'bg-destructive/10 text-destructive' },
  cancelled: { key: 'cancelled', dot: 'bg-muted-foreground/50', pill: 'bg-muted text-muted-foreground' },
  missed: { key: 'missed', dot: 'bg-muted-foreground/50', pill: 'bg-muted text-muted-foreground' },
  skipped: { key: 'skipped', dot: 'bg-muted-foreground/50', pill: 'bg-muted text-muted-foreground' },
}
const meta = (s: string): { key: StKey | ''; dot: string; pill: string } => STATUS[s] ?? { key: '', dot: 'bg-muted-foreground/50', pill: 'bg-muted text-muted-foreground' }

export function RoutinesPage() {
  const t = routinesI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') === 'history' ? 'history' : 'routines'
  const [days, setDays] = useState('30')
  const [bot, setBot] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Routine | null>(null)
  const [dialog, setDialog] = useState(false)
  const [run, setRun] = useState<RoutineRun | null>(null)

  const data = useQuery({ queryKey: ['genbot-routines', days], queryFn: () => api<RoutinesResponse>(`/genbot/routines?days=${days}`), refetchInterval: 15_000 })
  const d = data.data
  const botName = useMemo(() => new Map((d?.bots ?? []).map((b) => [b.id, b.name])), [d?.bots])
  const refresh = () => void qc.invalidateQueries({ queryKey: ['genbot-routines'] })
  const onErr = (e: Error) => toast.error(e.message)

  const toggle = useMutation({ mutationFn: (r: Routine) => api(`/genbot/routines/${r.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !r.enabled }) }), onSuccess: refresh, onError: onErr })
  const runNow = useMutation({ mutationFn: (r: Routine) => api(`/genbot/routines/${r.id}/run`, { method: 'POST' }), onSuccess: (_, r) => { toast.success(t('rt.started', { name: r.name })); refresh() }, onError: onErr })
  const remove = useMutation({ mutationFn: (r: Routine) => api(`/genbot/routines/${r.id}`, { method: 'DELETE' }), onSuccess: () => { toast.success(t('rt.deleted')); refresh() }, onError: onErr })
  const cancel = useMutation({ mutationFn: (r: RoutineRun) => api(`/genbot/routine-runs/${r.id}/cancel`, { method: 'POST' }), onSuccess: refresh, onError: onErr })

  // ---- hiển thị thời gian / lịch ----
  const fmt = (ms: number) => new Date(ms).toLocaleString(intlLocale(locale), { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
  const rel = (ms: number | null | undefined) => {
    if (!ms) return '—'
    const m = Math.round((ms - Date.now()) / 60000)
    if (m >= 0) return m < 60 ? t('rt.in.min', { n: Math.max(1, m) }) : m < 1440 ? t('rt.in.h', { n: Math.round(m / 60) }) : t('rt.in.d', { n: Math.round(m / 1440) })
    const a = -m
    return a < 1 ? t('rt.ago.now') : a < 60 ? t('rt.ago.min', { n: a }) : a < 1440 ? t('rt.ago.h', { n: Math.round(a / 60) }) : t('rt.ago.d', { n: Math.round(a / 1440) })
  }
  const dows = t('rt.dow').split(',')
  const scheduleText = (s: RoutineSchedule) => {
    if (s.type === 'once') return t('rt.sch.once', { at: fmt(s.at) })
    if (s.type === 'daily') return s.weekdays.length === 7 ? t('rt.sch.daily', { time: s.time }) : t('rt.sch.weekdays', { days: [...s.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => dows[x]).join(', '), time: s.time })
    if (s.type === 'interval') {
      const base = s.everyMinutes % 60 === 0 ? t('rt.sch.intervalH', { n: s.everyMinutes / 60 }) : t('rt.sch.interval', { n: s.everyMinutes })
      return s.window ? `${base} · ${t('rt.sch.window', { start: s.window.start, end: s.window.end })}` : base
    }
    if (s.type === 'cron') return t('rt.sch.cron', { expr: s.expression })
    if (s.type === 'limit_reset') return t('rt.sch.limit', { engine: s.engine })
    return t('rt.sch.event')
  }
  const took = (r: RoutineRun) => {
    if (!r.startedAt) return '—'
    const s = Math.round(((r.finishedAt ?? Date.now()) - r.startedAt) / 1000)
    return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`
  }

  // ---- số liệu ----
  const routines = d?.routines ?? []
  const runs = d?.runs ?? []
  const lastRun = useMemo(() => {
    const m = new Map<string, RoutineRun>()
    for (const r of runs) if (!m.has(r.routineId)) m.set(r.routineId, r)
    return m
  }, [runs])
  const finished = runs.filter((r) => r.status === 'completed' || r.status === 'failed')
  const failed = runs.filter((r) => r.status === 'failed').length
  const next = routines.filter((r) => r.enabled && r.nextRunAt).sort((a, b) => a.nextRunAt! - b.nextRunAt!)[0]
  const bots = useMemo(() => [...new Set([...routines.map((r) => r.botId), ...runs.map((r) => r.botId)])].map((id) => ({ id, name: botName.get(id) ?? id.slice(0, 8) })).sort((a, b) => a.name.localeCompare(b.name)), [routines, runs, botName])
  const match = (text: string) => !q.trim() || text.toLowerCase().includes(q.trim().toLowerCase())
  const shownRoutines = routines
    .filter((r) => (!bot || r.botId === bot) && match(`${r.name} ${r.prompt} ${botName.get(r.botId) ?? ''}`))
    .sort((a, b) => Number(b.enabled) - Number(a.enabled) || (a.nextRunAt ?? Infinity) - (b.nextRunAt ?? Infinity) || b.updatedAt - a.updatedAt)
  const shownRuns = runs.filter((r) => (!bot || r.botId === bot) && match(`${r.routineName} ${botName.get(r.botId) ?? ''}`))

  const tiles = [
    { label: t('rt.tile.active'), value: String(routines.filter((r) => r.enabled).length), sub: t('rt.tile.activeSub', { total: routines.length }) },
    { label: t('rt.tile.runs', { days: Number(days) }), value: String(runs.length), sub: t('rt.tile.runsSub', { failed }) },
    { label: t('rt.tile.success'), value: finished.length ? `${Math.round(((finished.length - failed) / finished.length) * 100)}%` : '—', sub: `${finished.length - failed}/${finished.length}` },
    { label: t('rt.tile.next'), value: next ? rel(next.nextRunAt) : '—', sub: next ? next.name : t('rt.tile.nothing') },
  ]

  const StatusPill = ({ s }: { s: string }) => (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', meta(s).pill)}>
      <span className={cn('size-1.5 rounded-full', meta(s).dot)} />{(() => { const k = meta(s).key; return k ? t(`rt.st.${k}`) : s })()}
    </span>
  )

  return (
    <Page>
      <PageTitle
        title={t('rt.title')}
        description={t('rt.description')}
        actions={<>
          {d?.genbotUrl && <Button variant="outline" asChild><a href={d.genbotUrl} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />{t('rt.openGenbot')}</a></Button>}
          <Button onClick={() => { setEditing(null); setDialog(true) }}><Plus className="size-4" />{t('rt.new')}</Button>
        </>}
      />

      {data.isError && <div className="rounded-[14px] border border-warn-border bg-warn p-3 text-sm text-warn-foreground">{t('rt.loadError')}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile {...tiles[0]} loading={data.isLoading} color="blue" icon={RepeatIcon} ratio={[Number(tiles[0].value), routines.length]} />
        <MetricTile {...tiles[1]} loading={data.isLoading} color="purple" icon={ActivityIcon}
          points={dailyCounts(runs.map(r => r.startedAt ?? r.scheduledFor))}
          seriesLabel={locale === 'vi' ? 'Lượt chạy · 7 ngày' : 'Runs · 7 days'} />
        <MetricTile {...tiles[2]} loading={data.isLoading} color="green" icon={RateIcon} ratio={[finished.length - failed, finished.length]} />
        <MetricTile {...tiles[3]} loading={data.isLoading} color="amber" icon={ScheduleIcon} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-0.5 rounded-[10px] border bg-muted p-[3px]">
          {(['routines', 'history'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setSp(k === 'routines' ? {} : { tab: k }, { replace: true })}
              className={cn('h-8 rounded-[8px] px-3.5 text-[13px] font-medium text-muted-foreground', tab === k && 'bg-card text-foreground shadow-xs')}>
              {t(`rt.tab.${k}`)} <span className="ml-1 text-muted-foreground">{k === 'routines' ? routines.length : runs.length}</span>
            </button>
          ))}
        </div>
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('rt.search')} className="h-10 bg-card pl-9" />
        </div>
        {tab === 'history' && <QuickFilter label={locale === 'vi' ? 'Thời gian' : 'Period'} value={days} onChange={setDays}
          options={['7', '30', '90'].map(value => ({ value, label: value + (locale === 'vi' ? ' ngày' : ' days') }))} />}
        <QuickFilter compact value={bot} onChange={setBot} emptyLabel={t("rt.allBots")}
          options={bots.map(b => ({ value: b.id, label: b.name }))} />
      </div>

      <section className={cn(card, 'overflow-hidden')}>
        {data.isLoading ? (
          <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : tab === 'routines' ? (
          shownRoutines.length === 0 ? (
            <div className="flex flex-col items-center gap-1 px-6 py-14 text-center">
              <b className="text-[15px] font-semibold">{t('rt.emptyTitle')}</b>
              <span className="text-sm text-muted-foreground">{t('rt.emptyDesc')}</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b bg-inner text-left text-xs text-muted-foreground">
                    <th className="w-14 px-4 py-2.5 font-medium">{t('rt.col.on')}</th>
                    <th className="px-2 py-2.5 font-medium">{t('rt.col.routine')}</th>
                    <th className="px-2 py-2.5 font-medium">{t('rt.col.bot')}</th>
                    <th className="px-2 py-2.5 font-medium">{t('rt.col.schedule')}</th>
                    <th className="px-2 py-2.5 font-medium">{t('rt.col.next')}</th>
                    <th className="px-2 py-2.5 font-medium">{t('rt.col.last')}</th>
                    <th className="w-32" />
                  </tr>
                </thead>
                <tbody>
                  {shownRoutines.map((r) => {
                    const last = lastRun.get(r.id)
                    return (
                      <tr key={r.id} className={cn('border-b last:border-0 hover:bg-muted/40', !r.enabled && 'opacity-60')}>
                        <td className="px-4 py-3"><Switch checked={r.enabled} disabled={toggle.isPending} onCheckedChange={() => toggle.mutate(r)} /></td>
                        <td className="max-w-[380px] px-2 py-3">
                          <button type="button" className="line-clamp-1 text-left font-medium hover:underline" onClick={() => { setEditing(r); setDialog(true) }}>{r.name}</button>
                          <div className="line-clamp-1 text-xs text-muted-foreground">{r.prompt}</div>
                        </td>
                        <td className="px-2 py-3 whitespace-nowrap text-muted-foreground">{botName.get(r.botId) ?? r.botId.slice(0, 8)}</td>
                        <td className="px-2 py-3 whitespace-nowrap">{scheduleText(r.schedule)}</td>
                        <td className="px-2 py-3 whitespace-nowrap">{r.enabled && r.nextRunAt ? <span title={fmt(r.nextRunAt)}>{rel(r.nextRunAt)}</span> : <span className="text-muted-foreground">{r.enabled ? '—' : t('rt.paused')}</span>}</td>
                        <td className="px-2 py-3 whitespace-nowrap">
                          {last ? <button type="button" onClick={() => setRun(last)} className="inline-flex items-center gap-2"><StatusPill s={last.status} /><span className="text-xs text-muted-foreground">{rel(last.finishedAt ?? last.startedAt ?? last.scheduledFor)}</span></button> : <span className="text-xs text-muted-foreground">{t('rt.never')}</span>}
                        </td>
                        <td className="pr-3">
                          <div className="flex justify-end gap-1">
                            <Button size="icon" variant="ghost" title={t('rt.runNow')} disabled={runNow.isPending} onClick={() => runNow.mutate(r)}><Play className="size-4" /></Button>
                            <Button size="icon" variant="ghost" title={t('rt.edit')} onClick={() => { setEditing(r); setDialog(true) }}><Pencil className="size-4" /></Button>
                            <Button size="icon" variant="ghost" title={t('rt.delete')} onClick={() => { if (window.confirm(t('rt.deleteConfirm', { name: r.name }))) remove.mutate(r) }}><Trash2 className="size-4 text-destructive" /></Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : shownRuns.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted-foreground">{t('rt.noRuns')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b bg-inner text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">{t('rt.col.status')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('rt.col.routine')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('rt.col.bot')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('rt.col.started')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('rt.col.took')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('rt.col.result')}</th>
                  <th className="w-20" />
                </tr>
              </thead>
              <tbody>
                {shownRuns.map((r) => (
                  <tr key={r.id} onClick={() => setRun(r)} className="cursor-pointer border-b last:border-0 hover:bg-muted/40">
                    <td className="px-4 py-3"><StatusPill s={r.status} /></td>
                    <td className="max-w-[300px] px-2 py-3"><div className="line-clamp-1 font-medium">{r.routineName}</div>{r.manual && <div className="text-xs text-muted-foreground">{t('rt.manual')}</div>}</td>
                    <td className="px-2 py-3 whitespace-nowrap text-muted-foreground">{botName.get(r.botId) ?? r.botId.slice(0, 8)}</td>
                    <td className="px-2 py-3 whitespace-nowrap text-muted-foreground" title={fmt(r.startedAt ?? r.scheduledFor)}>{fmt(r.startedAt ?? r.scheduledFor)}</td>
                    <td className="px-2 py-3 whitespace-nowrap tabular-nums text-muted-foreground">{took(r)}</td>
                    <td className="max-w-[360px] px-2 py-3"><div className="line-clamp-1 text-xs text-muted-foreground">{r.error || r.output?.replace(/[*#`]/g, '') || '—'}</div></td>
                    <td className="pr-3 text-right">{ACTIVE.has(r.status) && <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); cancel.mutate(r) }}><Square className="size-3" />{t('rt.cancel')}</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <RoutineDialog open={dialog} onOpenChange={setDialog} routine={editing} bots={d?.bots ?? []} />

      <Sheet open={!!run} onOpenChange={(v) => !v && setRun(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {run && (
            <>
              <SheetHeader>
                <SheetTitle className="pr-6">{run.routineName}</SheetTitle>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <StatusPill s={run.status} />
                  <span>{botName.get(run.botId) ?? run.botId.slice(0, 8)}</span>·<span>{fmt(run.startedAt ?? run.scheduledFor)}</span>·<span>{took(run)}</span>
                </div>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-6">
                {(run.resultsThreadId || run.threadId) && (
                  <Button variant="outline" size="sm" asChild>
                    <Link to={`/genbot?${new URLSearchParams({ bot: run.botId, thread: (run.resultsThreadId || run.threadId)! }).toString()}`}><MessagesSquare className="size-4" />{t('rt.openThread')}</Link>
                  </Button>
                )}
                {run.error && <div><div className="mb-1 text-xs font-medium text-destructive">{t('rt.error')}</div><div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{run.error}</div></div>}
                <div><div className="mb-1 text-xs font-medium text-muted-foreground">{t('rt.output')}</div>{run.output ? <div className="rounded-md border p-3"><Markdown text={run.output} /></div> : <p className="text-sm text-muted-foreground">{t('rt.noOutput')}</p>}</div>
                {run.prompt && <div><div className="mb-1 text-xs font-medium text-muted-foreground">{t('rt.instructions')}</div><p className="rounded-md bg-muted p-3 text-xs whitespace-pre-wrap">{run.prompt}</p></div>}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </Page>
  )
}
