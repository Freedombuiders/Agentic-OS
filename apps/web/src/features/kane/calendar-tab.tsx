// Lịch đăng: bài trong Kho content (mkt_content, bot ghi qua content_create/content_update) xếp theo ngày đăng,
// chưa đăng thì theo giờ hẹn. Dựng theo mẫu "Lịch đăng" của Freedom OS (FbCalendar), thêm khối Tổng kết theo
// tuần/tháng (đếm theo trụ cột, loại kịch bản, format, hook…) để chủ xem lại và để vòng học có dữ liệu sạch.
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Check, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import type { ContentItem, ContentTaxonomy } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { kaneI18n } from '@/i18n/kane'
import { contentApi, useTaxonomy } from '@/features/marketing/content/content-api'
import { ContentSheet } from '@/features/marketing/content/content-sheet'
import { PlatformBadge } from '@/features/marketing/post-ui'
import { platformName } from '@/features/marketing/marketing-api'

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const weekStart = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))
const PLATFORM_ORDER = ['facebook', 'youtube', 'tiktok', 'instagram', 'linkedin', 'threads', 'zalo']
const HOSTS: Array<[RegExp, string]> = [
  [/(^|\.)(facebook\.com|fb\.watch|fb\.com)$/, 'facebook'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)threads\.(net|com)$/, 'threads'],
]
/** Màu viền trái theo trụ cột 1..9; chưa có trụ cột thì viền xám. */
const PILLAR_BAR = ['border-l-violet-500', 'border-l-sky-500', 'border-l-amber-500', 'border-l-emerald-500', 'border-l-rose-500', 'border-l-indigo-500', 'border-l-teal-500', 'border-l-orange-500', 'border-l-fuchsia-500']
const PILLAR_DOT = ['bg-violet-500', 'bg-sky-500', 'bg-amber-500', 'bg-emerald-500', 'bg-rose-500', 'bg-indigo-500', 'bg-teal-500', 'bg-orange-500', 'bg-fuchsia-500']
const pillarBar = (c: ContentItem) => (c.intent.pillar ? PILLAR_BAR[(c.intent.pillar - 1) % 9] : 'border-l-muted-foreground/30')

/** Thời điểm bài nằm trên lịch: đã đăng thì giờ đăng, chưa thì giờ hẹn. */
const slotOf = (c: ContentItem) => (c.status === 'published' ? (c.publishedAt ?? c.scheduledAt) : (c.scheduledAt ?? c.publishedAt))

/** Nền tảng của bài: theo link bài đã đăng; chưa có link thì đoán theo kênh dự định đầu tiên. */
export function platformOf(c: ContentItem): string {
  if (c.permalink) {
    try {
      const host = new URL(c.permalink).hostname.toLowerCase()
      const hit = HOSTS.find(([re]) => re.test(host))
      if (hit) return hit[1]
    } catch { /* link hỏng: đoán theo kênh */ }
  }
  const first = (c.channels[0] ?? '').toLowerCase()
  return PLATFORM_ORDER.find((p) => first.includes(p)) ?? 'other'
}

const clock = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }

// ---- Trục phân loại cho khối Tổng kết ----
type AxisKey = 'pillar' | 'scriptType' | 'format' | 'format4a' | 'hookType' | 'formula' | 'platform'
interface Axis { key: AxisKey; labelKey: `cal.axis.${AxisKey}`; tax?: keyof ContentTaxonomy; required?: boolean; get: (c: ContentItem) => string }
const AXES: Axis[] = [
  { key: 'pillar', labelKey: 'cal.axis.pillar', tax: 'pillars', required: true, get: (c) => (c.intent.pillar ? String(c.intent.pillar) : '') },
  { key: 'scriptType', labelKey: 'cal.axis.scriptType', tax: 'scriptTypes', required: true, get: (c) => c.intent.scriptType ?? '' },
  { key: 'format', labelKey: 'cal.axis.format', tax: 'formats', required: true, get: (c) => c.intent.format ?? '' },
  { key: 'hookType', labelKey: 'cal.axis.hookType', tax: 'hookTypes', required: true, get: (c) => c.intent.hookType ?? '' },
  { key: 'format4a', labelKey: 'cal.axis.format4a', tax: 'formats4a', get: (c) => c.intent.format4a ?? '' },
  { key: 'formula', labelKey: 'cal.axis.formula', tax: 'formulas', get: (c) => c.intent.formula ?? '' },
  { key: 'platform', labelKey: 'cal.axis.platform', get: platformOf },
]
const REQUIRED = AXES.filter((a) => a.required)
/** Bài thiếu trục bắt buộc nào (để chủ hoặc bot bổ sung, vòng học mới đếm đúng). */
const missingOf = (c: ContentItem) => REQUIRED.filter((a) => !a.get(c))

function Item({ c, onOpen, full }: { c: ContentItem; onOpen: (c: ContentItem) => void; full?: boolean }) {
  const t = kaneI18n.useT()
  const tax = useTaxonomy().data
  const posted = c.status === 'published'
  const s = slotOf(c)!
  const chips = full ? [c.intent.scriptType && (tax?.scriptTypes[c.intent.scriptType] ?? c.intent.scriptType), c.intent.hookType && (tax?.hookTypes[c.intent.hookType] ?? c.intent.hookType)].filter(Boolean) : []
  return (
    <div className="relative">
      <button type="button" onClick={() => onOpen(c)}
        title={`${clock(s)} · ${platformName(platformOf(c))}\n${c.title}`}
        className={cn('flex w-full min-w-0 items-center gap-1 rounded-md border border-l-[3px] px-1.5 py-1 text-left text-[11.5px] leading-tight hover:bg-muted/60', pillarBar(c),
          posted ? 'bg-muted/40 text-muted-foreground' : 'border-dashed bg-tint text-foreground',
          full && 'flex-wrap py-1.5 pr-7 text-xs')}>
        <PlatformBadge platform={platformOf(c)} />
        <span className="shrink-0 tabular-nums">{clock(s)}</span>
        {posted && !full ? <Check className="size-3 shrink-0 text-emerald-600" aria-label={t('cal.legend.published')} /> : null}
        <span className={cn('min-w-0 flex-1', full ? 'basis-full font-medium text-foreground' : 'truncate')}>{c.title}</span>
        {chips.map((x) => <span key={x as string} className="rounded bg-muted px-1 text-[10.5px] text-muted-foreground">{x}</span>)}
        {full && missingOf(c).length ? <AlertTriangle className="size-3 text-warn-foreground" aria-label={t('cal.missingAria')} /> : null}
      </button>
      {full && c.permalink ? (
        <a href={c.permalink} target="_blank" rel="noreferrer" aria-label={t('cal.openPost')} className="absolute right-1.5 top-1.5 text-muted-foreground hover:text-foreground"><ExternalLink className="size-3.5" /></a>
      ) : null}
    </div>
  )
}

function Summary({ items, tax, rangeLabel, onOpen }: { items: ContentItem[]; tax: ContentTaxonomy | undefined; rangeLabel: string; onOpen: (c: ContentItem) => void }) {
  const t = kaneI18n.useT()
  const published = items.filter((c) => c.status === 'published').length
  const missing = items.filter((c) => missingOf(c).length > 0)
  const labelOf = (a: Axis, code: string) => (a.key === 'platform' ? platformName(code) : a.tax ? (tax?.[a.tax][code] ?? code) : code)
  return (
    <section aria-labelledby="cal-summary" className="mt-4 space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 id="cal-summary" className="text-sm font-semibold">{t('cal.summary.title', { range: rangeLabel })}</h3>
        <span className="text-xs text-muted-foreground">{t('cal.summary.totals', { n: items.length, published, scheduled: items.length - published })}</span>
      </div>
      {items.length === 0 ? null : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {AXES.map((a) => {
              const counts = new Map<string, number>()
              for (const c of items) { const v = a.get(c); counts.set(v, (counts.get(v) ?? 0) + 1) }
              const rows = [...counts].filter(([k]) => k).sort((x, y) => y[1] - x[1])
              const none = counts.get('') ?? 0
              return (
                <div key={a.key} className="space-y-1.5 rounded-[14px] border bg-card p-3 shadow-2xs">
                  <div className="text-xs font-semibold text-muted-foreground">{t(a.labelKey)}</div>
                  {rows.map(([code, n]) => (
                    <div key={code} className="space-y-0.5 text-xs">
                      <div className="flex items-center gap-1.5">
                        {a.key === 'pillar' ? <span className={cn('size-2 shrink-0 rounded-full', PILLAR_DOT[(Number(code) - 1) % 9])} aria-hidden /> : null}
                        <span className="min-w-0 flex-1 truncate" title={labelOf(a, code)}>{a.key === 'pillar' ? `${code}. ` : ''}{labelOf(a, code)}</span>
                        <span className="tabular-nums font-medium">{n}</span>
                      </div>
                      <div className="h-1 rounded bg-muted"><div className="h-1 rounded bg-primary" style={{ width: `${Math.round((n / items.length) * 100)}%` }} /></div>
                    </div>
                  ))}
                  {none ? (
                    <div className={cn('flex items-center gap-1.5 text-xs', a.required ? 'text-warn-foreground' : 'text-muted-foreground')}>
                      <span className="min-w-0 flex-1">{t('cal.summary.none')}</span><span className="tabular-nums font-medium">{none}</span>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
          {missing.length ? (
            <div className="space-y-1.5 rounded-[14px] border border-warn-border bg-warn p-3 text-warn-foreground">
              <p className="flex items-center gap-1.5 text-sm font-medium"><AlertTriangle className="size-4" aria-hidden />{t('cal.missing.title', { n: missing.length })}</p>
              <p className="text-xs">{t('cal.missing.desc')}</p>
              <ul className="space-y-1">
                {missing.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => onOpen(c)} className="flex w-full min-w-0 flex-wrap items-center gap-1.5 rounded-md bg-card px-2 py-1 text-left text-xs text-foreground hover:bg-muted/60">
                      <PlatformBadge platform={platformOf(c)} />
                      <span className="min-w-0 flex-1 truncate font-medium">{c.title}</span>
                      {missingOf(c).map((a) => <span key={a.key} className="rounded bg-warn px-1 text-[10.5px] text-warn-foreground">{t('cal.missing.field', { field: t(a.labelKey) })}</span>)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}

export function CalendarTab() {
  const t = kaneI18n.useT()
  const locale = useLocale()
  const loc = intlLocale(locale)
  const [view, setView] = useState<'month' | 'week'>('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [platform, setPlatform] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [dayOpen, setDayOpen] = useState<string | null>(null)
  const taxonomy = useTaxonomy()
  const isWeek = view === 'week'
  const month = new Date(cursor.getFullYear(), cursor.getMonth(), 1)

  // Lưới bắt đầu thứ Hai: tuần đang xem, hoặc các tuần phủ trọn tháng.
  const days = useMemo(() => {
    if (isWeek) { const s = weekStart(cursor); return Array.from({ length: 7 }, (_, i) => addDays(s, i)) }
    const start = weekStart(month)
    const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    const rows = Math.ceil((((month.getDay() + 6) % 7) + daysIn) / 7)
    return Array.from({ length: rows * 7 }, (_, i) => addDays(start, i))
  }, [isWeek, cursor, month.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps
  const from = days[0]!.toISOString()
  const to = addDays(days[days.length - 1]!, 1).toISOString()
  const q = useQuery({ queryKey: ['content', 'calendar', from, to], queryFn: () => contentApi.list({ from, to, limit: 200 }), refetchInterval: 60_000 })

  const all = useMemo(() => (q.data ?? []).filter((c) => c.status !== 'discarded' && slotOf(c)), [q.data])
  // Tổng kết và bộ đếm chỉ tính khoảng đang xem: tuần đó, hoặc đúng tháng đó (bỏ ngày tràn của tháng bên cạnh).
  const inRange = (c: ContentItem) => isWeek || new Date(slotOf(c)!).getMonth() === month.getMonth()
  const ranged = all.filter(inRange)
  const platforms = PLATFORM_ORDER.concat('other').filter((p) => ranged.some((c) => platformOf(c) === p))
  const items = platform ? all.filter((c) => platformOf(c) === platform) : all
  const byDay = useMemo(() => {
    const m = new Map<string, ContentItem[]>()
    for (const c of items) {
      const k = ymd(new Date(slotOf(c)!))
      m.set(k, [...(m.get(k) ?? []), c])
    }
    for (const list of m.values()) list.sort((a, b) => slotOf(a)!.localeCompare(slotOf(b)!))
    return m
  }, [items])
  const rangeItems = items.filter(inRange)
  const today = ymd(new Date())
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(loc, { weekday: 'short' }))
  const shift = (n: number) => setCursor(isWeek ? addDays(cursor, 7 * n) : new Date(cursor.getFullYear(), cursor.getMonth() + n, 1))
  const open = all.find((c) => c.id === openId) ?? null
  const rangeLabel = isWeek
    ? `${days[0]!.getDate()}/${days[0]!.getMonth() + 1} – ${days[6]!.getDate()}/${days[6]!.getMonth() + 1}/${days[6]!.getFullYear()}`
    : month.toLocaleDateString(loc, { month: 'long', year: 'numeric' })
  const agenda = [...byDay].filter(([k]) => days.some((d) => ymd(d) === k && (isWeek || d.getMonth() === month.getMonth()))).sort(([a], [b]) => a.localeCompare(b))
  const dayTitle = (k: string) => new Date(`${k}T00:00`).toLocaleDateString(loc, { weekday: 'long', day: '2-digit', month: '2-digit' })
  const toggle = 'h-8 rounded-[8px] px-3 data-[state=on]:bg-card data-[state=on]:shadow-xs'

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" className="size-9" aria-label={t(isWeek ? 'cal.prevWeek' : 'cal.prev')} onClick={() => shift(-1)}><ChevronLeft /></Button>
        <Button variant="outline" size="icon" className="size-9" aria-label={t(isWeek ? 'cal.nextWeek' : 'cal.next')} onClick={() => shift(1)}><ChevronRight /></Button>
        <Button variant="outline" className="h-9" onClick={() => setCursor(new Date())}>{t('cal.today')}</Button>
        <span className="font-medium capitalize" aria-live="polite">{rangeLabel}</span>
        <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as 'month' | 'week')} className="rounded-[10px] border bg-muted p-[3px]">
          <ToggleGroupItem value="month" className={toggle}>{t('cal.month')}</ToggleGroupItem>
          <ToggleGroupItem value="week" className={toggle}>{t('cal.week')}</ToggleGroupItem>
        </ToggleGroup>
        {platforms.length > 1 ? (
          <ToggleGroup type="single" value={platform || 'all'} onValueChange={(v) => v && setPlatform(v === 'all' ? '' : v)} className="ml-auto flex-wrap rounded-[10px] border bg-muted p-[3px]">
            <ToggleGroupItem value="all" className={toggle}>{t('common.all')} <span className="text-muted-foreground">{ranged.length}</span></ToggleGroupItem>
            {platforms.map((p) => (
              <ToggleGroupItem key={p} value={p} className={cn(toggle, 'gap-1.5')}>
                <PlatformBadge platform={p} />{platformName(p)} <span className="text-muted-foreground">{ranged.filter((c) => platformOf(c) === p).length}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>{t('cal.hint')}</span>
        <span className="ml-auto inline-flex items-center gap-1"><Check className="size-3 text-emerald-600" aria-hidden />{t('cal.legend.published')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-[3px] border border-dashed border-primary" aria-hidden />{t('cal.legend.scheduled')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-1 rounded-sm bg-violet-500" aria-hidden />{t('cal.legend.pillar')}</span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        {q.isError ? <p className="text-sm text-destructive">{q.error instanceof Error ? q.error.message : t('common.error')}</p>
          : q.isPending ? <Skeleton className="h-96" /> : (
          <>
            <div className="hidden overflow-hidden rounded-[14px] border bg-card shadow-xs md:block" role="grid" aria-label={rangeLabel}>
              <div role="row" className="grid grid-cols-7 border-b bg-muted/40 text-xs text-muted-foreground">
                {weekdays.map((d, i) => <div key={d} role="columnheader" className="px-2 py-1.5 capitalize">{d}{isWeek ? ` ${days[i]!.getDate()}/${days[i]!.getMonth() + 1}` : ''}</div>)}
              </div>
              <div className="grid grid-cols-7">
                {days.map((d) => {
                  const k = ymd(d)
                  const out = !isWeek && d.getMonth() !== month.getMonth()
                  const list = out ? [] : (byDay.get(k) ?? [])
                  const cap = isWeek ? list.length : 4
                  return (
                    <div key={k} role="gridcell" className={cn('flex min-w-0 flex-col gap-1 border-b border-r p-1', isWeek ? 'min-h-72' : 'min-h-28', out && 'bg-muted/30 text-muted-foreground')}>
                      {isWeek ? (k === today ? <div className="h-0.5 rounded bg-primary" /> : null) : (
                        <div className="flex items-center justify-between px-0.5">
                          <span className={cn('inline-flex size-5 items-center justify-center rounded-full text-xs tabular-nums', k === today && 'bg-primary font-semibold text-primary-foreground')}>{d.getDate()}</span>
                          {k === today ? <span className="text-[11px] text-muted-foreground">{t('cal.todayLower')}</span> : null}
                        </div>
                      )}
                      {list.slice(0, cap).map((c) => <Item key={c.id} c={c} full={isWeek} onOpen={(x) => setOpenId(x.id)} />)}
                      {list.length > cap ? (
                        <button type="button" onClick={() => setDayOpen(k)} className="rounded px-1 text-left text-[11px] text-primary hover:underline">{t('cal.more', { n: list.length - cap })}</button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="space-y-3 md:hidden">
              {agenda.map(([k, list]) => (
                <div key={k} className="space-y-1">
                  <div className="text-xs font-medium text-muted-foreground">{dayTitle(k)}</div>
                  {list.map((c) => <Item key={c.id} c={c} full onOpen={(x) => setOpenId(x.id)} />)}
                </div>
              ))}
            </div>
            {rangeItems.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t(isWeek ? 'cal.emptyWeek' : 'cal.empty')}</p> : null}
            {dayOpen ? (
              <div className="mt-3 space-y-1.5 rounded-[14px] border bg-card p-3">
                <div className="flex items-center justify-between text-sm font-medium">{dayTitle(dayOpen)}
                  <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => setDayOpen(null)}>{t('cal.close')}</Button>
                </div>
                {(byDay.get(dayOpen) ?? []).map((c) => <Item key={c.id} c={c} full onOpen={(x) => setOpenId(x.id)} />)}
              </div>
            ) : null}
            <Summary items={rangeItems} tax={taxonomy.data} rangeLabel={rangeLabel} onOpen={(c) => setOpenId(c.id)} />
          </>
        )}
      </div>
      <ContentSheet item={open} taxonomy={taxonomy.data} onClose={() => setOpenId(null)} />
    </div>
  )
}
