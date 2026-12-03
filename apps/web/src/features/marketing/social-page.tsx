import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react'
import type { MktPost } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { intlLocale, useLocale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'
import {
  MiniThumb, PlatformBadge, StatusPill, STATUS_CLASS, VERDICT_DOT, verdictLabel, verdictOf, postBody, postTime, postTitle, useChMap,
  type ChMeta,
} from './post-ui'
import { PostSheet } from './post-sheet'
import { OverviewTab } from './overview-tab'
import { NeedsYouButton, PostsTab } from './posts-grid'
import { ReviewTab } from './review-tab'
import { ConnectionGate, ErrorCard, PlatformAvatar, SyncButton } from './mkt-common'
import {
  platformName, fmtClock, usePosts, useChannels,
} from './marketing-api'

const TABS = ['overview', 'calendar', 'review', 'posts'] as const
const DAYS = ['7', '30', '90']

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function VerdictDot({ p }: { p: MktPost }) {
  const t = marketingI18n.useT()
  if (p.status !== 'scheduled' && p.status !== 'draft') return null
  const v = verdictOf(p)
  return <span title={t('social.reviewTitle', { label: verdictLabel(v) })} className={`size-2 shrink-0 rounded-full ${VERDICT_DOT[v]}`} />
}

const WEEKDAY_KEYS = ['weekday.0', 'weekday.1', 'weekday.2', 'weekday.3', 'weekday.4', 'weekday.5', 'weekday.6'] as const

function Pill({ p, meta, onOpen }: { p: MktPost; meta: ChMeta; onOpen: (p: MktPost) => void }) {
  marketingI18n.useT()
  return (
    <button type="button" onClick={() => onOpen(p)} title={`${meta.name} · ${platformName(p.platform)}\n${p.text}`}
      className={`block w-full min-w-0 rounded border-l-[3px] px-1 py-0.5 text-left text-[11px] leading-tight ${meta.color.bar} ${STATUS_CLASS[p.status] ?? ''}`}>
      <span className="flex min-w-0 items-center gap-1">
        <PlatformAvatar url={meta.avatarUrl} name={meta.name} size="size-3.5" />
        <span className="shrink-0 tabular-nums">{fmtClock(postTime(p))}</span>
        <span className="min-w-0 flex-1 truncate">· {meta.name}</span>
        <VerdictDot p={p} />
        <PlatformBadge platform={p.platform} />
      </span>
      <span className="mt-0.5 block truncate font-medium">{postTitle(p.text)}</span>
    </button>
  )
}

function FullCard({ p, meta, onOpen, lines = 3 }: { p: MktPost; meta: ChMeta; onOpen: (p: MktPost) => void; lines?: 2 | 3 }) {
  const t = marketingI18n.useT()
  const body = postBody(p.text)
  return (
    <div className={`relative rounded-lg border border-l-4 bg-card ${meta.color.bar}`}>
      <button type="button" onClick={() => onOpen(p)} className="block w-full min-w-0 space-y-1 rounded-lg p-2 pr-8 text-left text-sm hover:bg-muted/50">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
          <span className="tabular-nums font-medium">{fmtClock(postTime(p))}</span>
          <PlatformAvatar url={meta.avatarUrl} name={meta.name} size="size-4" />
          <span className="min-w-0 max-w-full truncate text-muted-foreground">{meta.name}</span>
          <PlatformBadge platform={p.platform} />
          <StatusPill status={p.status} />
          <VerdictDot p={p} />
        </span>
        {p.thumbnailUrl ? <MiniThumb p={p} tint={meta.color.tint} className="w-10" /> : null}
        <span className="line-clamp-3 break-words font-semibold leading-snug">{postTitle(p.text)}</span>
        {body ? <span className={`break-words text-xs text-muted-foreground ${lines === 2 ? 'line-clamp-2' : 'line-clamp-3'}`}>{body}</span> : null}
      </button>
      {p.permalink ? (
        <a href={p.permalink} target="_blank" rel="noreferrer" aria-label={t('social.openPost')} className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"><ExternalLink className="size-4" /></a>
      ) : null}
    </div>
  )
}

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

function Calendar({ channel, platform, setChannel, view, setView, onOpen }: {
  channel: string; platform: string; setChannel: (id: string) => void; view: 'month' | 'week'; setView: (v: 'month' | 'week') => void; onOpen: (p: MktPost) => void
}) {
  const t = marketingI18n.useT()
  const locale = useLocale()
  const [cursor, setCursor] = useState(() => new Date())
  const [dayKey, setDayKey] = useState<string | null>(null)
  const { meta, list: chList } = useChMap()
  const isWeek = view === 'week'
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const shown = useMemo(() => {
    if (isWeek) {
      const ws = addDays(cursor, -((cursor.getDay() + 6) % 7))
      return Array.from({ length: 7 }, (_, i) => addDays(ws, i))
    }
    const gridStart = addDays(first, -((first.getDay() + 6) % 7))
    const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
    return cells.slice(0, (cells[35].getMonth() === first.getMonth() ? 6 : 5) * 7)
  }, [isWeek, cursor, first.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps
  const q = usePosts({ from: shown[0].toISOString(), to: addDays(shown[shown.length - 1], 1).toISOString(), limit: 500 })
  const visible = useMemo(() => (q.data ?? []).filter((p) => (!channel || p.channelId === channel) && (!platform || p.platform === platform)), [q.data, channel, platform])
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of q.data ?? []) if (postTime(p)) m.set(p.channelId, (m.get(p.channelId) ?? 0) + 1)
    return m
  }, [q.data])
  const byDay = useMemo(() => {
    const m = new Map<string, MktPost[]>()
    for (const p of visible) {
      const t0 = postTime(p)
      if (!t0) continue
      const k = ymd(new Date(t0))
      m.set(k, [...(m.get(k) ?? []), p].sort((a, b) => (postTime(a) ?? '').localeCompare(postTime(b) ?? '')))
    }
    return m
  }, [visible])
  const today = ymd(new Date())
  const step = (n: number) => setCursor(isWeek ? addDays(cursor, 7 * n) : new Date(cursor.getFullYear(), cursor.getMonth() + n, 1))
  const loc = intlLocale(locale)
  const title = isWeek
    ? `${shown[0].getDate()}/${shown[0].getMonth() + 1} – ${shown[6].getDate()}/${shown[6].getMonth() + 1}/${shown[6].getFullYear()}`
    : first.toLocaleDateString(loc, { month: 'long', year: 'numeric' })
  const nav = (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon" className="size-9" aria-label={t('social.cal.prev')} onClick={() => step(-1)}><ChevronLeft /></Button>
      <Button variant="outline" size="icon" className="size-9" aria-label={t('social.cal.next')} onClick={() => step(1)}><ChevronRight /></Button>
      <Button variant="outline" className="h-9" onClick={() => setCursor(new Date())}>{t('social.cal.today')}</Button>
      <span className="font-medium">{title}</span>
      <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as 'month' | 'week')} className="ml-auto rounded-[10px] border bg-muted p-[3px]">
        <ToggleGroupItem value="month" className="h-8 rounded-[8px] px-3 data-[state=on]:bg-card data-[state=on]:shadow-xs">{t('social.cal.month')}</ToggleGroupItem>
        <ToggleGroupItem value="week" className="h-8 rounded-[8px] px-3 data-[state=on]:bg-card data-[state=on]:shadow-xs">{t('social.cal.week')}</ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
  const legendList = chList.filter((c) => !platform || c.platform === platform)
  const legend = legendList.length > 0 ? (
    <div className="flex flex-wrap gap-2">
      {legendList.map((c) => (
        <button key={c.id} type="button" aria-pressed={c.id === channel} onClick={() => setChannel(c.id === channel ? '' : c.id)}
          className={`flex max-w-full items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-2.5 text-xs transition-colors hover:bg-muted/60 ${c.id === channel ? 'bg-muted ring-2 ring-primary' : 'bg-card'}`}>
          <span className={`size-2 shrink-0 rounded-full ${c.meta.color.dot}`} />
          <PlatformAvatar url={c.meta.avatarUrl} name={c.meta.name} size="size-4" />
          <span className="min-w-0 truncate">{c.meta.name}</span>
          <PlatformBadge platform={c.platform} />
          <span className="tabular-nums text-muted-foreground">{counts.get(c.id) ?? 0}</span>
        </button>
      ))}
    </div>
  ) : null
  if (q.isError) return <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
  const monthKey = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`
  const agenda = [...byDay].filter(([k]) => (isWeek ? k >= ymd(shown[0]) && k <= ymd(shown[6]) : k.startsWith(monthKey))).sort(([a], [b]) => a.localeCompare(b))
  const dayList = dayKey ? byDay.get(dayKey) ?? [] : []
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0 space-y-3">
        {nav}
        {legend}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        {q.isPending ? <Skeleton className="h-96" /> : (
          <>
            <div className="hidden overflow-hidden rounded-[14px] border bg-card shadow-xs md:block">
              <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs text-muted-foreground">
                {WEEKDAY_KEYS.map((wk, i) => <div key={wk} className="py-1.5">{t(wk)}{isWeek ? ` ${shown[i].getDate()}` : ''}</div>)}
              </div>
              <div className="grid grid-cols-7">
                {shown.map((d) => {
                  const k = ymd(d)
                  const list = byDay.get(k) ?? []
                  const out = !isWeek && d.getMonth() !== first.getMonth()
                  return (
                    <div key={k} className={`${isWeek ? 'min-h-64 space-y-1.5' : 'min-h-24 space-y-0.5'} min-w-0 border-b border-r p-1 ${out ? 'bg-muted/30 text-muted-foreground' : ''}`}>
                      {isWeek ? null : <div className={`text-xs tabular-nums ${k === today ? 'inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground' : ''}`}>{d.getDate()}</div>}
                      {isWeek && k === today ? <div className="h-0.5 rounded bg-primary" /> : null}
                      {isWeek
                        ? list.map((p) => <FullCard key={p.id} p={p} meta={meta(p)} onOpen={onOpen} lines={2} />)
                        : list.slice(0, 3).map((p) => <Pill key={p.id} p={p} meta={meta(p)} onOpen={onOpen} />)}
                      {!isWeek && list.length > 3 ? (
                        <button type="button" onClick={() => setDayKey(k)} className="rounded px-1 text-[11px] text-primary hover:underline">{t('social.cal.more', { n: list.length - 3 })}</button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="space-y-3 md:hidden">
              {agenda.length === 0 ? <p className="text-sm text-muted-foreground">{isWeek ? t('social.cal.noPostsWeek') : t('social.cal.noPostsMonth')}</p> : null}
              {agenda.map(([k, list]) => (
                <div key={k} className="space-y-1">
                  <div className="text-xs font-medium text-muted-foreground">{new Date(k + 'T00:00').toLocaleDateString(loc, { weekday: 'long', day: '2-digit', month: '2-digit' })}</div>
                  {list.map((p) => {
                    const m = meta(p)
                    return (
                      <button key={p.id} type="button" onClick={() => onOpen(p)} className={`block w-full min-w-0 space-y-0.5 rounded-lg border border-l-4 p-2 text-left text-sm ${m.color.bar}`}>
                        <span className="flex min-w-0 items-center gap-1.5 text-xs">
                          <span className="tabular-nums">{fmtClock(postTime(p))}</span>
                          <PlatformAvatar url={m.avatarUrl} name={m.name} size="size-4" />
                          <span className="min-w-0 flex-1 truncate text-muted-foreground">{m.name}</span>
                          <PlatformBadge platform={p.platform} />
                          <VerdictDot p={p} />
                          <StatusPill status={p.status} />
                        </span>
                        <span className="block truncate font-medium">{postTitle(p.text)}</span>
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <Sheet open={!!dayKey} onOpenChange={(o) => { if (!o) setDayKey(null) }}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{dayKey ? new Date(dayKey + 'T00:00').toLocaleDateString(loc, { weekday: 'long', day: '2-digit', month: '2-digit' }) : ''}</SheetTitle>
            <SheetDescription>{t('social.cal.postsCount', { n: dayList.length })}</SheetDescription>
          </SheetHeader>
          <div className="space-y-2 px-4 pb-4">
            {dayList.map((p) => <FullCard key={p.id} p={p} meta={meta(p)} onOpen={(x) => { setDayKey(null); onOpen(x) }} />)}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

const PLATFORM_ORDER = ['facebook', 'instagram', 'youtube', 'tiktok', 'zalo']

function FilterBar({ channel, platform, setChannel, setPlatform }: {
  channel: string; platform: string; setChannel: (id: string) => void; setPlatform: (p: string) => void
}) {
  const t = marketingI18n.useT()
  const { list } = useChMap()
  if (list.length === 0) return null
  const platforms = PLATFORM_ORDER.filter((x) => list.some((c) => c.platform === x))
  const shown = list.filter((c) => !platform || c.platform === platform)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={channel || 'all'} onValueChange={(v) => setChannel(v === 'all' ? '' : v)}>
        <SelectTrigger className="h-9 w-full sm:w-72" aria-label={t('social.filter.pageChannelAria')}><SelectValue placeholder={t('social.filter.pageChannelPlaceholder')} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('social.filter.allChannels')}</SelectItem>
          {shown.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              <span className="flex min-w-0 items-center gap-1.5">
                <PlatformAvatar url={c.meta.avatarUrl} name={c.meta.name} size="size-4" />
                <span className="truncate">{c.meta.name}</span>
                <PlatformBadge platform={c.platform} />
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {platforms.length > 1 ? (
        <ToggleGroup type="single" value={platform || 'all'} onValueChange={(v) => v && setPlatform(v === 'all' ? '' : v)} className="flex-wrap rounded-[10px] border bg-muted p-[3px]">
          <ToggleGroupItem value="all" className="h-8 rounded-[8px] px-3 data-[state=on]:bg-card data-[state=on]:shadow-xs">{t('common.all')}</ToggleGroupItem>
          {platforms.map((x) => <ToggleGroupItem key={x} value={x} className="h-8 rounded-[8px] px-3 data-[state=on]:bg-card data-[state=on]:shadow-xs">{platformName(x)}</ToggleGroupItem>)}
        </ToggleGroup>
      ) : null}
      {channel || platform ? (
        <Button variant="ghost" className="h-9 px-2" onClick={() => { setChannel(''); setPlatform('') }}><X />{t('social.filter.clear')}</Button>
      ) : null}
    </div>
  )
}

export function SocialPage() {
  const t = marketingI18n.useT()
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab = (TABS as readonly string[]).includes(rawTab ?? '') ? (rawTab as (typeof TABS)[number]) : 'overview'
  const days = DAYS.includes(params.get('days') ?? '') ? Number(params.get('days')) : 30
  const channel = params.get('channel') ?? ''
  const platform = params.get('platform') ?? ''
  const view = params.get('view') === 'week' ? 'week' : 'month'
  const [post, setPost] = useState<MktPost | null>(null)
  const channels = useChannels()
  const set = (k: string, v: string, def?: string) =>
    setParams((p) => { const n = new URLSearchParams(p); if (!v || v === def) n.delete(k); else n.set(k, v); return n }, { replace: true })
  return (
    <>
    <Page>
      <PageTitle title={t('social.title')} description={t('social.description')}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ToggleGroup type="single" value={String(days)} onValueChange={(v) => v && set('days', v, '30')} className="rounded-[10px] border bg-muted p-[3px]">
              {DAYS.map((d) => <ToggleGroupItem key={d} value={d} className="h-8 rounded-[8px] px-3 data-[state=on]:bg-card data-[state=on]:shadow-xs">{t('common.daysCount', { n: d })}</ToggleGroupItem>)}
            </ToggleGroup>
            <NeedsYouButton days={days} onOpen={setPost} />
            <SyncButton label={t('social.fetchLatest')} />
          </div>
        } />
      <div className="flex flex-col gap-3">
        <ConnectionGate>
          <div className="shrink-0">
            <FilterBar channel={channel} platform={platform} setChannel={(id) => set('channel', id)}
              setPlatform={(x) => setParams((p) => {
                const n = new URLSearchParams(p)
                if (x) n.set('platform', x); else n.delete('platform')
                const ch = channels.data?.find((c) => c.id === n.get('channel'))
                if (x && ch && ch.platform !== x) n.delete('channel')
                return n
              }, { replace: true })} />
          </div>
          <Tabs value={tab} onValueChange={(v) => set('tab', v, 'overview')} className="flex flex-col gap-3">
            <TabsList className="shrink-0 self-start rounded-[10px] border bg-muted p-[3px]">
              <TabsTrigger value="overview">{t('social.tab.overview')}</TabsTrigger>
              <TabsTrigger value="calendar">{t('social.tab.calendar')}</TabsTrigger>
              <TabsTrigger value="review">{t('social.tab.review')}</TabsTrigger>
              <TabsTrigger value="posts">{t('social.tab.posts')}</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6"><OverviewTab days={days} channel={channel} platform={platform} setChannel={(id) => set('channel', id)} onOpen={setPost} /></TabsContent>
            <TabsContent value="calendar" className="flex min-h-0 flex-1 flex-col"><Calendar channel={channel} platform={platform} setChannel={(id) => set('channel', id)} view={view} setView={(v) => set('view', v, 'month')} onOpen={setPost} /></TabsContent>
            <TabsContent value="review" className="flex min-h-0 flex-1 flex-col"><ReviewTab channel={channel} platform={platform} onOpen={setPost} /></TabsContent>
            <TabsContent value="posts" className="flex min-h-0 flex-1 flex-col"><PostsTab channel={channel} platform={platform} days={days} setChannel={(id) => set('channel', id)} onOpen={setPost} /></TabsContent>
          </Tabs>
        </ConnectionGate>
      </div>
    </Page>
      <PostSheet post={post} onClose={() => setPost(null)} />
    </>
  )
}
