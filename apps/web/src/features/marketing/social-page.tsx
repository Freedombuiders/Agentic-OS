import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Bar, BarChart, Cell, CartesianGrid, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react'
import type { MktPost } from '@aios/shared'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ConnectionGate, ErrorCard, PageSkeleton, PlatformAvatar, SyncButton } from './mkt-common'
import {
  POST_STATUS_LABEL, PLATFORM_NAME, fmtAgo, fmtClock, fmtDateTime, fmtInt, fmtNum, usePosts, useChannels, useSocialOverview,
} from './marketing-api'

const TABS = ['overview', 'calendar', 'posts'] as const
const DAYS = ['7', '30', '90']

const STATUS_CLASS: Record<string, string> = {
  published: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  scheduled: 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  publishing: 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  partial: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  failed: 'bg-destructive/15 text-destructive',
  missed: 'bg-destructive/15 text-destructive',
  draft: 'bg-muted text-muted-foreground',
  cancelled: 'bg-muted text-muted-foreground',
}
const postTime = (p: MktPost) => p.scheduledAt ?? p.publishedAt
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const isBad = (p: MktPost) => p.status === 'failed' || p.status === 'missed'

function StatusPill({ status }: { status: string }) {
  return <Badge className={STATUS_CLASS[status] ?? ''}>{POST_STATUS_LABEL[status] ?? status}</Badge>
}

function PostSheet({ post, onClose }: { post: MktPost | null; onClose: () => void }) {
  return (
    <Sheet open={!!post} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        {post ? (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2"><PlatformAvatar url={null} name={post.channelName} />{post.channelName}</SheetTitle>
              <SheetDescription>{PLATFORM_NAME[post.platform] ?? post.platform}</SheetDescription>
            </SheetHeader>
            <div className="space-y-4 px-4 pb-4 text-sm">
              <StatusPill status={post.status} />
              {post.errorMessage ? <p className="rounded-lg bg-destructive/10 p-3 text-destructive">{post.errorMessage}</p> : null}
              <p className="whitespace-pre-wrap">{post.text || '(Không có nội dung)'}</p>
              <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-y-2 text-muted-foreground">
                <dt>Loại</dt><dd className="text-foreground">{post.postType ?? '—'}</dd>
                <dt>Nguồn</dt><dd className="text-foreground">{post.source === 'scheduler' ? 'Lên lịch qua Rocket' : 'Đọc từ Page'}</dd>
                <dt>Hẹn lúc</dt><dd className="text-foreground">{fmtDateTime(post.scheduledAt)}</dd>
                <dt>Đăng lúc</dt><dd className="text-foreground">{fmtDateTime(post.publishedAt)}</dd>
              </dl>
              {post.permalink ? (
                <Button asChild variant="outline" className="h-9">
                  <a href={post.permalink} target="_blank" rel="noreferrer"><ExternalLink />Mở bài</a>
                </Button>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'bad' }) {
  return (
    <Card size="sm">
      <CardContent className="space-y-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={`text-2xl font-semibold tabular-nums ${tone === 'bad' ? 'text-destructive' : ''}`}>{value}</div>
        {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
      </CardContent>
    </Card>
  )
}

const chartConfig = { published: { label: 'Bài đã đăng', color: 'var(--primary)' } } satisfies ChartConfig

function Overview({ days, channel, setChannel }: { days: number; channel: string; setChannel: (id: string) => void }) {
  const q = useSocialOverview(days)
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
  const o = q.data
  const t = o.totals
  const today = ymd(new Date())
  const botPct = t.messagesSent && t.botMessagesSent !== null ? Math.round((t.botMessagesSent / t.messagesSent) * 100) : null
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Bài đã đăng" value={fmtInt(t.published)} />
        <Kpi label="Sắp đăng" value={fmtInt(t.scheduledUpcoming)} />
        <Kpi label="Đăng lỗi" value={fmtInt(t.failed)} tone={t.failed > 0 ? 'bad' : undefined} />
        <Kpi label="Tin nhắn đã gửi" value={fmtNum(t.messagesSent)} hint={botPct !== null ? `trong đó bot ${botPct}%` : undefined} />
      </div>
      <Card>
        <CardHeader><CardTitle>Bài đăng mỗi ngày</CardTitle></CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-56 w-full">
            <BarChart data={o.daily}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={16} tickFormatter={(d: string) => d.slice(8) + '/' + d.slice(5, 7)} />
              <YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="published" radius={3}>
                {o.daily.map((d) => <Cell key={d.day} fill="var(--color-published)" fillOpacity={d.day === today ? 0.35 : 1} />)}
              </Bar>
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
      {o.channels.length === 0 ? (
        <Card><CardContent className="text-sm text-muted-foreground">Chưa theo dõi kênh nào. Bật “Theo dõi” ở <Link to="/marketing/channels" className="text-primary underline">Kênh & kết nối</Link>.</CardContent></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {o.channels.map((c) => (
            <button key={c.channelId} type="button" onClick={() => setChannel(c.channelId === channel ? '' : c.channelId)}
              className={`rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/50 ${c.channelId === channel ? 'ring-2 ring-primary' : ''}`}>
              <div className="flex items-center gap-2">
                <PlatformAvatar url={c.avatarUrl} name={c.channelName} size="size-8" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{c.channelName}</div>
                  <div className="text-xs text-muted-foreground">{PLATFORM_NAME[c.platform] ?? c.platform}</div>
                </div>
                {c.failedInRange > 0 ? <span className="size-2 rounded-full bg-destructive" title="Có bài lỗi" /> : <span className="size-2 rounded-full bg-emerald-500" />}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div><div className="text-xs text-muted-foreground">Đã đăng</div><div className="font-semibold tabular-nums">{fmtInt(c.publishedInRange)}</div></div>
                <div><div className="text-xs text-muted-foreground">Sắp đăng</div><div className="font-semibold tabular-nums">{fmtInt(c.scheduledUpcoming)}</div></div>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">Bài gần nhất: {fmtAgo(c.lastPublishedAt)}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function Pill({ p, onOpen }: { p: MktPost; onOpen: (p: MktPost) => void }) {
  return (
    <button type="button" onClick={() => onOpen(p)} title={p.text}
      className={`flex w-full items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[11px] ${STATUS_CLASS[p.status] ?? ''}`}>
      <PlatformAvatar url={null} name={p.channelName} size="size-3.5" />
      <span className="tabular-nums">{fmtClock(postTime(p))}</span>
    </button>
  )
}

function Calendar({ channel, onOpen }: { channel: string; onOpen: (p: MktPost) => void }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const first = month
  const offset = (first.getDay() + 6) % 7
  const gridStart = new Date(first.getFullYear(), first.getMonth(), 1 - offset)
  const cells = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i))
  const rows = cells[35].getMonth() === first.getMonth() ? 6 : 5
  const shown = cells.slice(0, rows * 7)
  const q = usePosts({ channelId: channel || undefined, from: shown[0].toISOString(), to: new Date(shown[shown.length - 1].getTime() + 86400000).toISOString(), limit: 500 })
  const byDay = useMemo(() => {
    const m = new Map<string, MktPost[]>()
    for (const p of q.data ?? []) {
      const t = postTime(p)
      if (!t) continue
      const k = ymd(new Date(t))
      m.set(k, [...(m.get(k) ?? []), p].sort((a, b) => (postTime(a) ?? '').localeCompare(postTime(b) ?? '')))
    }
    return m
  }, [q.data])
  const today = ymd(new Date())
  const title = `Tháng ${first.getMonth() + 1}, ${first.getFullYear()}`
  const nav = (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon" className="size-9" onClick={() => setMonth(new Date(first.getFullYear(), first.getMonth() - 1, 1))}><ChevronLeft /></Button>
      <Button variant="outline" size="icon" className="size-9" onClick={() => setMonth(new Date(first.getFullYear(), first.getMonth() + 1, 1))}><ChevronRight /></Button>
      <Button variant="outline" className="h-9" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Hôm nay</Button>
      <span className="font-medium">{title}</span>
    </div>
  )
  if (q.isError) return <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
  const agenda = [...byDay].filter(([k]) => k.startsWith(`${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`)).sort(([a], [b]) => a.localeCompare(b))
  return (
    <div className="space-y-3">
      {nav}
      {q.isPending ? <Skeleton className="h-96" /> : (
        <>
          <div className="hidden overflow-hidden rounded-lg border md:block">
            <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs text-muted-foreground">
              {WEEKDAYS.map((w) => <div key={w} className="py-1.5">{w}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {shown.map((d) => {
                const k = ymd(d)
                const list = byDay.get(k) ?? []
                const out = d.getMonth() !== first.getMonth()
                return (
                  <div key={k} className={`min-h-24 space-y-0.5 border-b border-r p-1 ${out ? 'bg-muted/30 text-muted-foreground' : ''}`}>
                    <div className={`text-xs tabular-nums ${k === today ? 'inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground' : ''}`}>{d.getDate()}</div>
                    {list.slice(0, 3).map((p) => <Pill key={p.id} p={p} onOpen={onOpen} />)}
                    {list.length > 3 ? <div className="px-1 text-[11px] text-muted-foreground">+{list.length - 3}</div> : null}
                  </div>
                )
              })}
            </div>
          </div>
          <div className="space-y-3 md:hidden">
            {agenda.length === 0 ? <p className="text-sm text-muted-foreground">Không có bài nào trong tháng này.</p> : null}
            {agenda.map(([k, list]) => (
              <div key={k} className="space-y-1">
                <div className="text-xs font-medium text-muted-foreground">{new Date(k + 'T00:00').toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' })}</div>
                {list.map((p) => (
                  <button key={p.id} type="button" onClick={() => onOpen(p)} className="flex w-full items-center gap-2 rounded-lg border p-2 text-left text-sm">
                    <span className="tabular-nums text-xs">{fmtClock(postTime(p))}</span>
                    <span className="min-w-0 flex-1 truncate">{p.text || p.channelName}</span>
                    <StatusPill status={p.status} />
                  </button>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function PostsTab({ channel, days, onOpen }: { channel: string; days: number; onOpen: (p: MktPost) => void }) {
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const q = usePosts({ channelId: channel || undefined, status: status === 'all' ? undefined : status, q: search.trim() || undefined, limit: 200 })
  void days
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi trạng thái</SelectItem>
            {Object.entries(POST_STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input className="h-9 w-full sm:w-64" placeholder="Tìm trong nội dung" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {q.isPending ? <Skeleton className="h-64" /> : q.isError ? <ErrorCard error={q.error} onRetry={() => void q.refetch()} /> : q.data.length === 0 ? (
        <Card><CardContent className="text-sm text-muted-foreground">Không có bài nào khớp.</CardContent></Card>
      ) : (
        <Card><CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Kênh</TableHead><TableHead>Nội dung</TableHead><TableHead>Loại</TableHead><TableHead>Trạng thái</TableHead><TableHead>Thời gian</TableHead><TableHead className="w-8" />
            </TableRow></TableHeader>
            <TableBody>
              {q.data.map((p) => (
                <TableRow key={p.id} className="cursor-pointer" onClick={() => onOpen(p)}>
                  <TableCell className="whitespace-nowrap">{p.channelName}</TableCell>
                  <TableCell className="min-w-64 max-w-md"><div className="line-clamp-2 whitespace-normal">{p.text || '—'}</div></TableCell>
                  <TableCell>{p.postType ?? '—'}</TableCell>
                  <TableCell><StatusPill status={p.status} /></TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{fmtDateTime(p.publishedAt ?? p.scheduledAt)}</TableCell>
                  <TableCell>{p.permalink ? <a href={p.permalink} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label="Mở bài"><ExternalLink className="size-4" /></a> : null}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
    </div>
  )
}

function NeedsYou({ days, onOpen, onShowAll }: { days: number; onOpen: (p: MktPost) => void; onShowAll: () => void }) {
  const from = useMemo(() => new Date(Date.now() - days * 86400000).toISOString(), [days])
  const posts = usePosts({ from, limit: 100 })
  const channels = useChannels()
  // Rocket thử đăng lại nhiều lần: gộp các lần lỗi của cùng một bài (cùng kênh, cùng nội dung) thành một dòng.
  const groups = new Map<string, { post: MktPost; count: number }>()
  for (const p of (posts.data ?? []).filter(isBad)) {
    const k = `${p.channelId}|${p.text.slice(0, 120)}`
    const g = groups.get(k)
    if (g) g.count++
    else groups.set(k, { post: p, count: 1 })
  }
  const all = [...groups.values()]
  const bad = all.slice(0, 3)
  const recon = (channels.data ?? []).filter((c) => c.enabled && c.status !== 'active')
  if (bad.length === 0 && recon.length === 0) return null
  return (
    <Card className="border-amber-500/40">
      <CardContent className="space-y-1.5 text-sm">
        <div className="flex items-center gap-2 font-medium"><AlertTriangle className="size-4 text-amber-600" />Cần bạn</div>
        {bad.map(({ post: p, count }) => (
          <button key={p.id} type="button" onClick={() => onOpen(p)} className="block w-full truncate text-left hover:underline">
            {POST_STATUS_LABEL[p.status]}{count > 1 ? ` (${count} lần)` : ''}: {p.channelName} · {fmtDateTime(postTime(p))} · {p.text.slice(0, 60) || 'không có nội dung'}
          </button>
        ))}
        {all.length > bad.length ? (
          <button type="button" onClick={onShowAll} className="block text-left text-muted-foreground hover:underline">
            Còn {all.length - bad.length} bài lỗi khác, xem ở tab Bài đăng
          </button>
        ) : null}
        {recon.map((c) => (
          <Link key={c.id} to="/marketing/channels" className="block truncate hover:underline">
            {c.name}: {c.status === 'needs_reconnect' ? 'cần kết nối lại' : 'mất kết nối'}
          </Link>
        ))}
      </CardContent>
    </Card>
  )
}

export function SocialPage() {
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab = (TABS as readonly string[]).includes(rawTab ?? '') ? (rawTab as (typeof TABS)[number]) : 'overview'
  const days = DAYS.includes(params.get('days') ?? '') ? Number(params.get('days')) : 30
  const channel = params.get('channel') ?? ''
  const [post, setPost] = useState<MktPost | null>(null)
  const channels = useChannels()
  const set = (k: string, v: string, def?: string) =>
    setParams((p) => { const n = new URLSearchParams(p); if (!v || v === def) n.delete(k); else n.set(k, v); return n }, { replace: true })
  const chName = channels.data?.find((c) => c.id === channel)?.name ?? channel
  return (
    <>
      <PageHeader title="Social" description="Bài đăng, lịch và tình trạng các kênh."
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ToggleGroup type="single" variant="outline" value={String(days)} onValueChange={(v) => v && set('days', v, '30')}>
              {DAYS.map((d) => <ToggleGroupItem key={d} value={d} className="h-9 px-3">{d} ngày</ToggleGroupItem>)}
            </ToggleGroup>
            <SyncButton />
          </div>
        } />
      <div className="space-y-4 p-4 lg:px-6">
        <ConnectionGate>
          <NeedsYou days={days} onOpen={setPost} onShowAll={() => set('tab', 'posts', 'overview')} />
          {channel ? (
            <Badge variant="secondary" className="h-7 gap-1 pl-3">
              {chName}
              <button type="button" aria-label="Bỏ lọc kênh" onClick={() => set('channel', '')}><X className="size-3" /></button>
            </Badge>
          ) : null}
          <Tabs value={tab} onValueChange={(v) => set('tab', v, 'overview')} className="gap-4">
            <TabsList className="self-start">
              <TabsTrigger value="overview">Tổng quan</TabsTrigger>
              <TabsTrigger value="calendar">Lịch</TabsTrigger>
              <TabsTrigger value="posts">Bài đăng</TabsTrigger>
            </TabsList>
            <TabsContent value="overview"><Overview days={days} channel={channel} setChannel={(id) => set('channel', id)} /></TabsContent>
            <TabsContent value="calendar"><Calendar channel={channel} onOpen={setPost} /></TabsContent>
            <TabsContent value="posts"><PostsTab channel={channel} days={days} onOpen={setPost} /></TabsContent>
          </Tabs>
        </ConnectionGate>
      </div>
      <PostSheet post={post} onClose={() => setPost(null)} />
    </>
  )
}
