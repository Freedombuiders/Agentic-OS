import { useMemo, useState } from 'react'
import { BellRing, ChevronDown, ExternalLink, Plus, Trash2 } from 'lucide-react'
import { DOPS_EVENT_KINDS, type DopsEvent, type DopsEventKind, type DopsStaff } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { dailyOpsI18n } from '@/i18n/daily-ops'
import { cn } from '@/lib/utils'
import { useAddPrep, useCancelEvent, useCreateEvent, useDeletePrep, useDopsEvents, useDopsStaff, useEventLog, useGoogleStatus, useResendEvent, useTogglePrep } from './daily-ops-api'
import { BlockSkeleton, TZ, addDays, hhmm, todayVn } from './parts'

const KIND_STYLE: Record<DopsEventKind, string> = {
  tu_van: 'bg-blue-500/12 text-blue-700 dark:text-blue-300',
  zoom_thay: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
  pheu: 'bg-orange-500/12 text-orange-700 dark:text-orange-300',
  ho_tro: 'bg-teal-500/12 text-teal-700 dark:text-teal-300',
  dao_tao: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  cong_ty: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  rieng: 'bg-muted text-muted-foreground',
  khac: 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
}

const dayOf = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const dayLabel = (d: string) => `${WD[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${d.slice(8, 10)}/${d.slice(5, 7)}`

const RANGES = [7, 14, 30, 60] as const

export function CalendarTab() {
  const t = dailyOpsI18n.useT()
  const today = todayVn()
  const [range, setRange] = useState<(typeof RANGES)[number]>(14)
  const events = useDopsEvents(today, addDays(today, range))
  const staff = useDopsStaff()
  const google = useGoogleStatus()
  const [creating, setCreating] = useState(false)
  const names = useMemo(() => new Map((staff.data ?? []).map((s) => [s.id, s.name])), [staff.data])

  const groups = useMemo(() => {
    const m = new Map<string, DopsEvent[]>()
    for (const e of events.data ?? []) {
      const d = dayOf(e.start) < today ? today : dayOf(e.start)
      m.set(d, [...(m.get(d) ?? []), e])
    }
    return [...m.entries()]
  }, [events.data, today])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" className="inline-flex w-fit rounded-[9px] border bg-muted p-[2px]">
          {RANGES.map((n) => (
            <button key={n} type="button" role="tab" aria-selected={range === n} onClick={() => setRange(n)} className={cn('h-[26px] rounded-[6px] px-2.5 text-[12px] font-medium', range === n ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground')}>
              {t('cal.range', { n })}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">{t('cal.hint')}</span>
        <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}><Plus />{t('cal.new')}</Button>
      </div>
      {google.data && !google.data.connected ? (
        <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
          {t('cal.noGoogle')} <a className="underline" href="/daily-ops?tab=settings">{t('cal.connect')}</a>
        </p>
      ) : null}
      {!events.data ? <BlockSkeleton /> : null}
      {events.data?.length === 0 ? <p className="text-sm text-muted-foreground">{t('cal.empty')}</p> : null}
      {groups.map(([d, evs]) => (
        <div key={d} className="flex flex-col gap-2">
          <h3 className={cn('text-xs font-semibold text-muted-foreground', d === today && 'text-foreground')}>{dayLabel(d)}</h3>
          {evs.map((e) => <EventCard key={e.id} e={e} names={names} staff={staff.data ?? []} />)}
        </div>
      ))}
      {creating ? <CreateDialog staff={staff.data ?? []} onClose={() => setCreating(false)} /> : null}
    </div>
  )
}

function EventCard({ e, names, staff }: { e: DopsEvent; names: Map<string, string>; staff: DopsStaff[] }) {
  const t = dailyOpsI18n.useT()
  const cancel = useCancelEvent()
  const toggle = useTogglePrep()
  const add = useAddPrep()
  const del = useDeletePrep()
  const [label, setLabel] = useState('')
  const [owner, setOwner] = useState<string>('-')
  const [resending, setResending] = useState(false)
  const [showLog, setShowLog] = useState(false)
  const upcoming = Date.parse(e.end) > Date.now()
  const done = e.prep.filter((p) => p.done).length
  const start = dayOf(e.start)
  const lastDay = e.allDay ? addDays(dayOf(e.end), -1) : start
  const when = e.allDay ? (lastDay > start ? `${dayLabel(start)} → ${dayLabel(lastDay)} · ${t('cal.allDay')}` : t('cal.allDay')) : `${hhmm(e.start)}–${hhmm(e.end)}`
  return (
    <Card className="gap-2 rounded-[14px] border p-3.5 shadow-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold tabular-nums">{when}</span>
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', KIND_STYLE[e.kind])}>{t(`kind.${e.kind}`)}</span>
        <span className="text-sm font-medium">{e.title}</span>
        {e.pending ? <span className="text-[11px] text-amber-600">· {t('cal.pending')}</span> : null}
        <div className="ml-auto flex items-center gap-1">
          {e.htmlLink ? (
            <Button size="icon-xs" variant="ghost" title={t('cal.openGoogle')} asChild>
              <a href={e.htmlLink} target="_blank" rel="noreferrer"><ExternalLink /></a>
            </Button>
          ) : null}
          {upcoming ? (
            <Button size="xs" variant="outline" onClick={() => setResending(true)}>
              <BellRing />{t('cal.resend')}
            </Button>
          ) : null}
          <Button size="icon-xs" variant="ghost" title={t('cal.cancel')} disabled={cancel.isPending} onClick={() => window.confirm(t('cal.cancelConfirm', { t: e.title })) && cancel.mutate(e.id)}><Trash2 /></Button>
        </div>
      </div>
      {e.attendees.length || e.guests.length ? (
        <div className="text-xs text-muted-foreground">👥 {[...e.attendees.map((id) => names.get(id) ?? id), ...e.guests].join(', ')}</div>
      ) : null}
      {e.location ? <div className="truncate text-xs">📍 {/^https?:\/\//.test(e.location) ? <a className="underline" href={e.location} target="_blank" rel="noreferrer">{e.location}</a> : e.location}</div> : null}
      {e.description ? <div className="text-xs whitespace-pre-wrap text-muted-foreground">{e.description}</div> : null}
      {e.delivery ? <DeliveryLine e={e} open={showLog} onToggle={() => setShowLog((v) => !v)} /> : null}
      {showLog ? <SendLog e={e} /> : null}
      {resending ? <ResendDialog e={e} onClose={() => setResending(false)} /> : null}
      <div className="flex flex-col gap-1 border-t pt-2">
        {e.prep.length ? <div className="text-xs font-medium">{t('cal.prep', { d: done, t: e.prep.length })}</div> : null}
        {e.prep.map((p) => (
          <div key={p.id} className="group flex items-center gap-2 text-sm">
            <Checkbox checked={p.done} onCheckedChange={(v) => toggle.mutate({ id: p.id, done: v === true })} aria-label={p.label} />
            <span className={cn(p.done && 'text-muted-foreground line-through')}>{p.label}</span>
            {p.ownerName ? <span className="text-xs text-muted-foreground">· {p.ownerName}</span> : null}
            <Button size="icon-xs" variant="ghost" className="opacity-0 group-hover:opacity-100" onClick={() => del.mutate(p.id)} aria-label="remove"><Trash2 /></Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-1.5">
          <Input className="h-7 max-w-xs flex-1 text-xs" placeholder={t('cal.prepPh')} value={label} onChange={(ev) => setLabel(ev.target.value)} />
          <Select value={owner} onValueChange={setOwner}>
            <SelectTrigger size="sm" className="h-7 w-40 text-xs"><SelectValue placeholder={t('cal.owner')} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="-">{t('cal.noOwner')}</SelectItem>
              {staff.filter((s) => s.active).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="xs" variant="outline" disabled={!label.trim() || add.isPending} onClick={() => add.mutate({ eventId: e.id, label: label.trim(), ownerId: owner === '-' ? null : owner }, { onSuccess: () => setLabel('') })}>
            <Plus />{t('cal.addPrep')}
          </Button>
        </div>
      </div>
    </Card>
  )
}

function DeliveryLine({ e, open, onToggle }: { e: DopsEvent; open: boolean; onToggle: () => void }) {
  const t = dailyOpsI18n.useT()
  const d = e.delivery!
  if (!d.total) return <div className="text-xs text-muted-foreground">📨 {t('cal.delivery.none')}</div>
  return (
    <button type="button" onClick={onToggle} className="flex w-fit flex-wrap items-center gap-x-1.5 text-left text-xs text-muted-foreground hover:text-foreground">
      <span>📨 {t('cal.delivery', { n: d.reached.length, m: d.total })}</span>
      {d.unlinked.length ? <span className="text-amber-600 dark:text-amber-400">· ⏳ {t('cal.delivery.unlinked', { n: d.unlinked.length })}</span> : null}
      {d.failed.length ? <span className="text-rose-600 dark:text-rose-400">· ❌ {t('cal.delivery.failed', { n: d.failed.length })}</span> : null}
      <span className="underline">· {t('cal.log')}</span>
      <ChevronDown className={cn('size-3 transition-transform', open && 'rotate-180')} />
    </button>
  )
}

function SendLog({ e }: { e: DopsEvent }) {
  const t = dailyOpsI18n.useT()
  const log = useEventLog(e.id, true)
  const d = e.delivery
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-muted/50 p-2 text-xs">
      {d?.failed.map((f) => <div key={f.name} className="text-rose-600 dark:text-rose-400">❌ {f.name}: {f.error}</div>)}
      {d?.unlinked.length ? <div className="text-amber-700 dark:text-amber-400">{t('cal.log.unlinked', { names: d.unlinked.join(', ') })}</div> : null}
      {!log.data ? <div className="text-muted-foreground">…</div> : null}
      {log.data?.length === 0 ? <div className="text-muted-foreground">{t('cal.log.empty')}</div> : null}
      {log.data?.length ? (
        <div className="max-h-48 overflow-y-auto">
          {log.data.map((l) => (
            <div key={l.id} className="flex gap-2 py-0.5">
              <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{dayOf(l.at).slice(8, 10)}/{dayOf(l.at).slice(5, 7)} {hhmm(l.at)}</span>
              <span className="w-32 shrink-0">{t(`cal.log.what.${l.what}`)}{l.label ? ` · ${l.label}` : ''}</span>
              <span className={cn(!l.ok && 'text-rose-600 dark:text-rose-400')}>{l.ok ? '✓' : '✗'} {l.target}{l.error ? ` (${l.error})` : ''}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function ResendDialog({ e, onClose }: { e: DopsEvent; onClose: () => void }) {
  const t = dailyOpsI18n.useT()
  const resend = useResendEvent()
  const [tg, setTg] = useState(true)
  const [mail, setMail] = useState(false)
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{t('cal.resend.title', { t: e.title })}</DialogTitle></DialogHeader>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={tg} onCheckedChange={(v) => setTg(v === true)} />
          <span>{t('cal.resend.tg')}</span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={mail} onCheckedChange={(v) => setMail(v === true)} disabled={!e.googleId} />
          <span>
            {t('cal.resend.mail')}
            <span className="block text-xs text-muted-foreground">{t('cal.resend.mailHint')}</span>
          </span>
        </label>
        {e.delivery?.unlinked.length ? <p className="text-xs text-amber-700 dark:text-amber-400">{t('cal.log.unlinked', { names: e.delivery.unlinked.join(', ') })}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('staff.cancel')}</Button>
          <Button disabled={(!tg && !mail) || resend.isPending} onClick={() => resend.mutate({ id: e.id, telegram: tg, email: mail }, { onSuccess: onClose })}>
            <BellRing />{t('cal.resend.send')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CreateDialog({ staff, onClose }: { staff: DopsStaff[]; onClose: () => void }) {
  const t = dailyOpsI18n.useT()
  const create = useCreateEvent()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<DopsEventKind>('tu_van')
  const [date, setDate] = useState(todayVn())
  const [endDate, setEndDate] = useState('')
  const [allDay, setAllDay] = useState(false)
  const [startTime, setStart] = useState('09:00')
  const [endTime, setEnd] = useState('10:00')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [attendees, setAttendees] = useState<string[]>([])
  const [guests, setGuests] = useState('')
  const [prep, setPrep] = useState('')
  const active = staff.filter((s) => s.active)
  const toggle = (id: string) => setAttendees((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]))
  const ownerOf = (name: string): string | null => {
    const n = name.trim().toLowerCase()
    return active.find((s) => s.name.toLowerCase() === n || s.name.toLowerCase().endsWith(` ${n}`) || s.id === n)?.id ?? null
  }
  const submit = () => {
    const prepItems = prep
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const m = /^(.*\S)\s*[-–]\s*(.+)$/.exec(l)
        const o = m ? ownerOf(m[2]!) : null
        return o && m ? { label: m[1]!, ownerId: o } : { label: l, ownerId: null }
      })
    create.mutate(
      {
        kind,
        title: title.trim(),
        date,
        ...(allDay && endDate ? { endDate } : {}),
        allDay,
        ...(allDay ? {} : { startTime, endTime }),
        location,
        description,
        attendees,
        guests: guests.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean),
        prep: prepItems,
      },
      { onSuccess: onClose },
    )
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t('cal.new')}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
          <div className="grid gap-1"><Label htmlFor="ev-title">{t('cal.f.title')}</Label><Input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="grid gap-1">
            <Label>{t('cal.f.kind')}</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as DopsEventKind)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{DOPS_EVENT_KINDS.map((k) => <SelectItem key={k} value={k}>{t(`kind.${k}`)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1"><Label htmlFor="ev-date">{t('cal.f.date')}</Label><Input id="ev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <label className="flex h-9 items-center gap-2 text-sm"><Switch checked={allDay} onCheckedChange={setAllDay} />{t('cal.allDay')}</label>
          {allDay ? (
            <div className="grid gap-1"><Label htmlFor="ev-end-date">{t('cal.f.endDate')}</Label><Input id="ev-end-date" type="date" min={date} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div>
          ) : (
            <>
              <div className="grid gap-1"><Label htmlFor="ev-start">{t('cal.f.start')}</Label><Input id="ev-start" type="time" value={startTime} onChange={(e) => setStart(e.target.value)} /></div>
              <div className="grid gap-1"><Label htmlFor="ev-end">{t('cal.f.end')}</Label><Input id="ev-end" type="time" value={endTime} onChange={(e) => setEnd(e.target.value)} /></div>
            </>
          )}
        </div>
        <div className="grid gap-1"><Label htmlFor="ev-loc">{t('cal.f.location')}</Label><Input id="ev-loc" value={location} onChange={(e) => setLocation(e.target.value)} /></div>
        <div className="grid gap-1.5">
          <div className="flex items-center gap-2">
            <Label>{t('cal.f.attendees')}</Label>
            <Button size="xs" variant="ghost" onClick={() => setAttendees(attendees.length === active.length ? [] : active.map((s) => s.id))}>{t('cal.f.all')}</Button>
          </div>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {active.map((s) => (
              <label key={s.id} className="flex items-center gap-1.5 text-sm">
                <Checkbox checked={attendees.includes(s.id)} onCheckedChange={() => toggle(s.id)} />
                <span className="truncate">{s.name}</span>
                {!s.config.email ? <span className="text-[10px] text-muted-foreground">({t('cal.f.noEmail')})</span> : null}
              </label>
            ))}
          </div>
        </div>
        <div className="grid gap-1"><Label htmlFor="ev-guests">{t('cal.f.guests')}</Label><Input id="ev-guests" value={guests} onChange={(e) => setGuests(e.target.value)} /></div>
        <div className="grid gap-1"><Label htmlFor="ev-desc">{t('cal.f.description')}</Label><Textarea id="ev-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        <div className="grid gap-1"><Label htmlFor="ev-prep">{t('cal.f.prep')}</Label><Textarea id="ev-prep" rows={3} placeholder={'Thuê hội trường - Chị Ngô Nương\nGửi link Zoom cho khách - Doan'} value={prep} onChange={(e) => setPrep(e.target.value)} /></div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('staff.cancel')}</Button>
          <Button disabled={create.isPending || title.trim().length < 2 || !date} onClick={submit}>{t('cal.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
