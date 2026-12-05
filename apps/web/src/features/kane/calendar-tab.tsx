// Lịch theo kênh: hàng = kênh (nhóm theo brand), cột = 7 ngày. Dữ liệu từ GET /api/kane/calendar.
import { Fragment, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { CalendarClock, Check, ChevronLeft, ChevronRight, CircleAlert, Eye, Plus } from 'lucide-react'
import type { KaneCalendarItem, KaneCalendarItemStatus } from '@aios/shared'
import { useScope } from '@/components/scope-bar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { growthI18n } from '@/i18n/growth'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { errMsg } from './kane-api'
import { useCalendar } from './growth-api'

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const weekStart = (d: Date) => addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -((d.getDay() + 6) % 7))
const clock = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }

const TONE: Record<KaneCalendarItemStatus, { cls: string; icon: typeof Check }> = {
  posted: { cls: 'border-l-emerald-500 bg-ok text-ok-foreground', icon: Check },
  scheduled: { cls: 'border-l-primary bg-tint text-tint-foreground', icon: CalendarClock },
  review: { cls: 'border-l-amber-500 bg-warn text-warn-foreground', icon: Eye },
  failed: { cls: 'border-l-destructive bg-destructive/10 text-destructive', icon: CircleAlert },
  open: { cls: 'border-dashed border-l-muted-foreground/40 bg-transparent text-muted-foreground', icon: Plus },
}
const STATUSES: KaneCalendarItemStatus[] = ['posted', 'scheduled', 'review', 'failed', 'open']

function Cell({ item }: { item: KaneCalendarItem }) {
  const t = growthI18n.useT()
  const nav = useNavigate()
  const tone = TONE[item.status]
  const Icon = tone.icon
  const label = t(`cal.status.${item.status}`)
  const body = (
    <>
      <Icon className="size-3 shrink-0" aria-hidden />
      <span className="shrink-0 tabular-nums">{clock(item.at)}</span>
      <span className="min-w-0 flex-1 truncate">{item.status === 'open' ? label : (item.title || t('cal.untitled'))}</span>
    </>
  )
  const cls = cn('flex w-full min-w-0 items-center gap-1 rounded-md border border-l-[3px] px-1.5 py-1 text-left text-[11.5px] leading-tight', tone.cls)
  if (item.source === 'kane' && item.jobId) {
    return <button type="button" title={`${label} · ${item.title}`} onClick={() => nav(`/content/posts/${item.jobId}`)} className={cn(cls, 'hover:brightness-95')}>{body}</button>
  }
  if (item.url) return <a href={item.url} target="_blank" rel="noreferrer" title={`${label} · ${item.title}`} className={cls}>{body}</a>
  return <div title={`${label} · ${item.title}`} className={cls}>{body}</div>
}

export function CalendarTab() {
  const t = growthI18n.useT()
  const locale = useLocale()
  const loc = intlLocale(locale)
  const scope = useScope()
  const [cursor, setCursor] = useState(() => new Date())
  const start = useMemo(() => weekStart(cursor), [cursor])
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start])
  const q = useCalendar({ from: start.toISOString(), to: addDays(start, 7).toISOString(), brandId: scope.brandId, ownerId: scope.ownerId })
  const today = ymd(new Date())

  const channels = useMemo(() => (q.data?.channels ?? []).filter((c) => !scope.channelId || c.channelId === scope.channelId), [q.data, scope.channelId])
  const groups = useMemo(() => {
    const m = new Map<string, { name: string; rows: typeof channels }>()
    for (const c of channels) {
      const k = c.brandId ?? '__none'
      if (!m.has(k)) m.set(k, { name: c.brandName ?? t('cal.noBrand'), rows: [] })
      m.get(k)!.rows.push(c)
    }
    return [...m.values()]
  }, [channels, t])
  const openSlots = channels.reduce((s, c) => s + c.items.filter((i) => i.status === 'open').length, 0)
  const ready = q.data?.approvedUnscheduled ?? 0
  const rangeLabel = `${days[0]!.getDate()}/${days[0]!.getMonth() + 1} – ${days[6]!.getDate()}/${days[6]!.getMonth() + 1}/${days[6]!.getFullYear()}`
  const weekdays = days.map((d) => d.toLocaleDateString(loc, { weekday: 'short' }))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" className="size-9" aria-label={t('cal.prev')} onClick={() => setCursor(addDays(cursor, -7))}><ChevronLeft /></Button>
        <Button variant="outline" size="icon" className="size-9" aria-label={t('cal.next')} onClick={() => setCursor(addDays(cursor, 7))}><ChevronRight /></Button>
        <Button variant="outline" className="h-9" onClick={() => setCursor(new Date())}>{t('cal.today')}</Button>
        <span className="font-medium" aria-live="polite">{rangeLabel}</span>
        <div className="ml-auto flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {STATUSES.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5"><span className={cn('size-2.5 rounded-sm border border-l-[3px]', TONE[s].cls)} />{t(`cal.status.${s}`)}</span>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pb-6">
        {q.data && (openSlots > 0 || ready > 0) && (
          <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-tint-border bg-tint px-4 py-3 text-sm text-tint-foreground">
            <span className="min-w-0 flex-1 font-medium">{t('cal.banner', { open: openSlots, ready })}</span>
            <Button size="sm" asChild><Link to="/content/production?filter=review">{t('cal.fill')}</Link></Button>
            <Button size="sm" variant="outline" asChild><Link to="/content/ideas">{t('cal.askIdeas')}</Link></Button>
          </div>
        )}
        {q.isError ? <p className="text-sm text-destructive">{t('cal.loadError', { msg: errMsg(q.error, locale) })}</p>
          : q.isPending ? <Skeleton className="h-96" />
          : channels.length === 0 ? <p className="text-sm text-muted-foreground">{t('cal.empty')}</p> : (
          <div className="overflow-x-auto rounded-[14px] border bg-card shadow-xs">
            <div className="grid min-w-[980px] grid-cols-[180px_repeat(7,minmax(110px,1fr))]">
              <div className="border-b bg-muted/40 px-2 py-1.5 text-xs text-muted-foreground">{t('cal.channel')}</div>
              {days.map((d, i) => (
                <div key={i} className={cn('border-b border-l bg-muted/40 px-2 py-1.5 text-xs capitalize text-muted-foreground', ymd(d) === today && 'bg-tint font-semibold text-tint-foreground')}>
                  {weekdays[i]} {d.getDate()}/{d.getMonth() + 1}
                </div>
              ))}
              {groups.map((g) => (
                <Fragment key={g.name}>
                  <div className="col-span-full border-b bg-inner px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g.name}</div>
                  {g.rows.map((c) => (
                    <Fragment key={c.channelId}>
                      <div className="min-w-0 border-b px-2 py-2 text-[13px]">
                        <Link to={`/channels/${c.channelId}`} className="block truncate font-medium hover:text-primary hover:underline">{c.name}</Link>
                        <span className="text-[11px] text-muted-foreground">{c.platform} · {c.filled}/{c.slots}</span>
                      </div>
                      {days.map((d) => {
                        const k = ymd(d)
                        const list = c.items.filter((i) => ymd(new Date(i.at)) === k).sort((a, b) => a.at.localeCompare(b.at))
                        return (
                          <div key={k} className={cn('flex min-w-0 flex-col gap-1 border-b border-l p-1', k === today && 'bg-tint/40')}>
                            {list.map((i, n) => <Cell key={`${i.at}-${n}`} item={i} />)}
                          </div>
                        )
                      })}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
