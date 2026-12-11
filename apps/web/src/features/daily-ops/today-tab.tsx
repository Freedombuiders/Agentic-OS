import { useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, ChevronLeft, ChevronRight, Link2, Star } from 'lucide-react'
import type { DopsTodayRow } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { dailyOpsI18n } from '@/i18n/daily-ops'
import { cn } from '@/lib/utils'
import { useDopsOverview, useDopsStaff, useDopsTelegram } from './daily-ops-api'
import { BlockSkeleton, PaceBar, Stat, StatusBadge, addDays, hhmm, todayVn, useNum } from './parts'

export function TodayTab() {
  const t = dailyOpsI18n.useT()
  const [date, setDate] = useState(todayVn())
  const ov = useDopsOverview(date)
  const tg = useDopsTelegram()
  const [open, setOpen] = useState<string | null>(null)
  const o = ov.data
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')
  const teams = new Map<string, DopsTodayRow[]>()
  for (const r of o?.rows ?? []) teams.set(r.staff.team || '—', [...(teams.get(r.staff.team || '—') ?? []), r])
  const present = o ? o.counts.active - o.counts.off : 0

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="icon-sm" variant="outline" onClick={() => setDate(addDays(date, -1))} aria-label="prev"><ChevronLeft /></Button>
        <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-8 w-40" aria-label={t('today.date')} />
        <Button size="icon-sm" variant="outline" onClick={() => setDate(addDays(date, 1))} aria-label="next"><ChevronRight /></Button>
        {o && !o.workday ? <span className="text-xs text-muted-foreground">{t('today.notWorkday')}</span> : null}
        {o?.workday && o.periodicDay ? <span className="text-xs text-muted-foreground">{t('today.periodic')}</span> : null}
        {o ? <span className="ml-auto text-xs text-muted-foreground">{t('today.kpi.linked', { n: o.counts.linked, m: o.counts.active })}</span> : null}
      </div>

      {tg.data && !tg.data.hasToken ? (
        <Card className="flex-row flex-wrap items-center justify-between gap-2 rounded-[14px] border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm">
          <span>{t('today.noBot')}</span>
          <Button size="sm" asChild><Link to="/daily-ops?tab=settings">{t('today.setupBot')}</Link></Button>
        </Card>
      ) : null}

      {!o ? (
        <BlockSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5">
            <Stat label={t('today.kpi.checkin')} value={`${o.counts.checkedIn}/${present}`} sub={t('today.kpi.onTime', { n: o.counts.onTime })} tone={o.counts.checkedIn >= present ? 'good' : undefined} />
            <Stat label={t('today.kpi.checkout')} value={`${o.counts.checkedOut}/${present}`} />
            <Stat label={t('today.kpi.tasks')} value={pct(o.counts.tasksDone, o.counts.tasksTotal)} sub={`${o.counts.tasksDone}/${o.counts.tasksTotal}`} />
            <Stat label={t('today.kpi.prio')} value={pct(o.counts.prioDone, o.counts.prioTotal)} sub={`${o.counts.prioDone}/${o.counts.prioTotal}`} />
            <Stat label={t('today.kpi.blockers')} value={o.counts.blockersOpen} tone={o.counts.blockersOpen ? 'warn' : 'good'} />
          </div>
          {o.rows.length === 0 ? <p className="text-sm text-muted-foreground">{t('today.empty')}</p> : null}
          {[...teams].map(([team, rows]) => (
            <section key={team} className="flex flex-col gap-2">
              <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{team}</h2>
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {rows.map((r) => <PersonCard key={r.staff.id} r={r} onOpen={() => setOpen(r.staff.id)} />)}
              </div>
            </section>
          ))}
        </>
      )}
      <DayDialog row={o?.rows.find((r) => r.staff.id === open) ?? null} onClose={() => setOpen(null)} />
    </div>
  )
}

function PersonCard({ r, onOpen }: { r: DopsTodayRow; onOpen: () => void }) {
  const t = dailyOpsI18n.useT()
  const num = useNum()
  const d = r.day
  const plan = d?.plan ?? []
  const done = plan.filter((i) => i.done).length
  const prio = plan.filter((i) => i.priority)
  const daily = r.mtd.filter((m) => m.cadence === 'daily')
  const periodic = r.mtd.filter((m) => m.cadence === 'periodic' && m.target !== null)
  return (
    <button type="button" onClick={onOpen} className="text-left">
      <Card className={cn('h-full gap-2 rounded-[14px] border bg-card p-3.5 shadow-xs transition-colors hover:border-foreground/30', r.status === 'blocked' && 'border-amber-500/50')}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{r.staff.name}</div>
            <div className="truncate text-[11px] text-muted-foreground">{r.staff.title}</div>
          </div>
          <StatusBadge status={r.status} />
        </div>
        <div className="flex flex-wrap gap-x-2 text-[11px] text-muted-foreground">
          {d?.checkinAt ? <span className={cn(d.lateIn && 'text-amber-600 dark:text-amber-400')}>{t('today.in', { t: hhmm(d.checkinAt) })}{d.lateIn ? ` · ${t('today.late')}` : ''}</span> : null}
          {d?.checkoutAt ? <span className={cn(d.lateOut && 'text-amber-600 dark:text-amber-400')}>{t('today.out', { t: hhmm(d.checkoutAt) })}</span> : null}
          {!r.staff.telegram.linked ? <span className="text-rose-600 dark:text-rose-400">{t('today.notLinked')}</span> : null}
        </div>
        {plan.length ? (
          <>
            <ul className="flex flex-col gap-0.5 text-xs">
              {prio.map((i) => (
                <li key={i.id} className={cn('flex items-start gap-1', i.done && 'text-muted-foreground line-through')}>
                  <Star className="mt-0.5 size-3 shrink-0 fill-amber-400 text-amber-400" />
                  <span className="line-clamp-1">{i.label}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-sky-500" style={{ width: `${plan.length ? (done / plan.length) * 100 : 0}%` }} /></div>
              <span className="text-[11px] text-muted-foreground tabular-nums">{t('today.tasks', { d: done, t: plan.length })}</span>
            </div>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">{d?.offReason ? t('detail.offReason', { r: d.offReason }) : t('today.noPlan')}</p>
        )}
        {daily.some((m) => m.today !== null && (m.target === null || m.lowerIsBetter)) ? (
          <div className="text-xs">
            {daily.map((m) => (m.today !== null && (m.target === null || m.lowerIsBetter) ? <div key={m.key}><span className="text-muted-foreground">{m.label}: </span><b className="tabular-nums">{num(m.today)}</b></div> : null))}
          </div>
        ) : null}
        {[...daily, ...periodic].filter((m) => m.target !== null && !m.lowerIsBetter).slice(0, 3).map((m) => (
          <div key={m.key} className="flex flex-col gap-0.5">
            <div className="flex justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="truncate">{m.label.replace(/ \(cộng dồn tháng\)/, '')}</span>
              <span className="shrink-0 tabular-nums">{m.cadence === 'daily' && m.today !== null ? `+${num(m.today)} · ` : ''}{num(m.value)}/{num(m.target)}{m.expected !== null ? ` · ${t('today.pace', { n: num(Math.round(m.expected)) })}` : ''}</span>
            </div>
            <PaceBar value={m.value} target={m.target} expected={m.expected} />
          </div>
        ))}
        {r.openBlockers ? (
          <div className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"><AlertTriangle className="size-3.5" />{t('today.openBlockers', { n: r.openBlockers })}</div>
        ) : null}
      </Card>
    </button>
  )
}

function DayDialog({ row, onClose }: { row: DopsTodayRow | null; onClose: () => void }) {
  const t = dailyOpsI18n.useT()
  const num = useNum()
  const staff = useDopsStaff()
  const kpis = staff.data?.find((s) => s.id === row?.staff.id)?.config.kpis ?? []
  const d = row?.day
  return (
    <Dialog open={!!row} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        {row ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">{row.staff.name} <StatusBadge status={row.status} /></DialogTitle>
              <p className="text-xs text-muted-foreground">{row.staff.title}{d?.checkinAt ? ` · ${t('today.in', { t: hhmm(d.checkinAt) })}` : ''}{d?.checkoutAt ? ` · ${t('today.out', { t: hhmm(d.checkoutAt) })}` : ''}</p>
            </DialogHeader>
            {!d ? <p className="text-sm text-muted-foreground">{t('detail.noDay')}</p> : null}
            {d?.offReason ? <p className="text-sm">{t('detail.offReason', { r: d.offReason })}</p> : null}
            {d?.plan.length ? (
              <div className="flex flex-col gap-1">
                <h3 className="text-xs font-semibold text-muted-foreground">{t('detail.plan')}</h3>
                <ul className="flex flex-col gap-1 text-sm">
                  {d.plan.map((i) => (
                    <li key={i.id} className="flex items-start gap-2">
                      <span className="w-4 shrink-0">{i.done ? '✅' : '⬜'}</span>
                      <span className={cn('flex-1', i.done && 'text-muted-foreground')}>
                        {i.priority ? <Star className="mr-1 inline size-3 fill-amber-400 text-amber-400" /> : null}
                        {i.source === 'carry' ? '↪️ ' : ''}{i.label}
                        {i.evidence ? <a href={i.evidence} target="_blank" rel="noreferrer" className="ml-1.5 inline-flex items-center gap-0.5 text-xs text-primary hover:underline"><Link2 className="size-3" />{t('detail.evidence')}</a> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {d?.expected ? <Field label={t('detail.expected')}>{d.expected}</Field> : null}
            {d?.result ? <Field label={t('detail.result')}>{d.result}</Field> : null}
            {d?.carry.length ? <Field label={t('detail.carry')}>{d.carry.join(' · ')}</Field> : null}
            {row.mtd.length ? (
              <div className="flex flex-col gap-1.5">
                <h3 className="text-xs font-semibold text-muted-foreground">{t('detail.metrics')} · {t('today.month')}</h3>
                {row.mtd.map((m) => (
                  <div key={m.key} className="flex flex-col gap-0.5 text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{m.label}</span>
                      <span className="shrink-0 tabular-nums">
                        {m.today !== null && m.cadence === 'daily' ? `${num(m.today)} · ` : ''}<b>{num(m.value)}</b>{m.target !== null ? `/${num(m.target)}` : ''} {m.unit}
                      </span>
                    </div>
                    <PaceBar value={m.value} target={m.target} expected={m.expected} lowerIsBetter={m.lowerIsBetter} />
                  </div>
                ))}
              </div>
            ) : null}
            {kpis.length ? (
              <div className="flex flex-col gap-1">
                <h3 className="text-xs font-semibold text-muted-foreground">{t('detail.kpis')}</h3>
                <ul className="text-xs">
                  {kpis.map((k) => (
                    <li key={k.label} className="flex justify-between gap-2 border-b py-1 last:border-0">
                      <span>{k.label}{k.critical ? <span className="ml-1 text-amber-600 dark:text-amber-400">({t('detail.critical')})</span> : null}</span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">{k.target} · {k.weight}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <h3 className="text-xs font-semibold text-muted-foreground">{label}</h3>
      <p className="text-sm whitespace-pre-wrap">{children}</p>
    </div>
  )
}
