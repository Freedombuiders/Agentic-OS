import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AlertTriangle, ExternalLink, Eye, Play, Star } from 'lucide-react'
import type { MktPost } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { intlLocale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'
import { GradeBadge, PlatformBadge, fbHref, isVerticalPost, isVideoPost, displayTitle, postTime, useChMap, type ChMeta } from './post-ui'
import { ErrorCard, PlatformAvatar } from './mkt-common'
import { PostsTable } from './posts-table'
import type { Milestone } from './channel-api'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { POST_STATUS_LABEL, postStatusLabel, fmtCompact, fmtDateTime, fmtDuration, useChannels, usePosts } from './marketing-api'

export const isBad = (p: MktPost) => p.status === 'failed' || p.status === 'missed'

function Chip({ children, tone }: { children: React.ReactNode; tone?: 'star' }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-0.5 truncate rounded-full px-1.5 py-0.5 text-[10px] leading-none ${tone === 'star' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400' : 'bg-muted text-muted-foreground'}`}>{children}</span>
  )
}

function Tile({ p, meta, onOpen }: { p: MktPost; meta: ChMeta; onOpen: (p: MktPost) => void }) {
  const t = marketingI18n.useT()
  const vertical = isVerticalPost(p)
  const video = isVideoPost(p) || vertical
  const a = p.analysis?.status === 'done' ? p.analysis : null
  const dur = fmtDuration(p.lengthS)
  const href = p.permalink ? fbHref(p) ?? p.permalink : null
  return (
    <div className="group min-w-0">
      <div className={`relative overflow-hidden rounded-[10px] border ${vertical ? 'aspect-[9/16]' : 'aspect-[4/5]'} ${p.thumbnailUrl ? 'bg-black' : meta.color.tint}`}>
        <button type="button" onClick={() => onOpen(p)} aria-label={t('posts.viewPostAria')} className="absolute inset-0 text-left">
          {p.thumbnailUrl ? (
            <img src={p.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover transition-transform group-hover:scale-[1.02]" />
          ) : !video ? (
            <span className="line-clamp-8 block whitespace-pre-wrap break-words p-3 pt-9 text-xs text-foreground/80">{p.text || t('common.noContentCap')}</span>
          ) : null}
          {video ? (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-black/55 text-white"><Play className="size-5 fill-current" /></span>
            </span>
          ) : null}
        </button>
        <span className="pointer-events-none absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-black/55 py-0.5 pl-0.5 pr-1.5">
          <PlatformAvatar url={meta.avatarUrl} name={meta.name} size="size-4" />
          <span className="rounded bg-white/90 px-1 text-[9px] font-semibold leading-4 text-zinc-800">{p.platform === 'facebook' ? 'FB' : p.platform.slice(0, 2).toUpperCase()}</span>
        </span>
        {p.metrics?.grade ? <GradeBadge grade={p.metrics.grade} className="pointer-events-none absolute right-1.5 top-1.5 shadow" /> : null}
        {p.metrics?.views != null || dur ? (
          <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/75 to-transparent px-2 pb-1.5 pt-6 text-[11px] font-medium text-white">
            <span className="flex items-center gap-1">{p.metrics?.views != null ? <><Eye className="size-3.5" />{fmtCompact(p.metrics.views)}</> : null}</span>
            {dur ? <span className="tabular-nums">{dur}</span> : null}
          </span>
        ) : null}
      </div>
      <div className="mt-1.5 space-y-1 px-0.5">
        <div className="flex items-start gap-1">
          <button type="button" onClick={() => onOpen(p)} className="min-w-0 flex-1 text-left text-[13px] font-medium leading-snug hover:underline">
            <span className="line-clamp-2 break-words">{displayTitle(p)}</span>
          </button>
          {href ? (
            <a href={href} target="_blank" rel="noreferrer" aria-label={t('posts.openFbAria')} className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground"><ExternalLink className="size-3.5" /></a>
          ) : null}
        </div>
        <div className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
          <PlatformBadge platform={p.platform} />
          <span className="min-w-0 truncate">{meta.name}</span>
          <span className="shrink-0">· {fmtShort(postTime(p))}</span>
        </div>
        {p.status !== 'published' ? <div className="text-[11px] text-muted-foreground">{postStatusLabel(p.status)}</div> : null}
        {a ? (
          <div className="flex flex-wrap gap-1">
            {a.hookTypeLabel ? <Chip>{a.hookTypeLabel}</Chip> : null}
            {a.formulaLabel ? <Chip>{a.formulaLabel}</Chip> : null}
            {a.pillar ? <Chip>{t('common.pillarN', { n: a.pillar })}</Chip> : null}
            {a.hookScore != null ? <Chip tone="star"><Star className="size-2.5 fill-current" />{a.hookScore}/5</Chip> : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

const fmtShort = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(intlLocale(), { day: '2-digit', month: '2-digit' }) : ''

const SORT_KEYS = { new: 'posts.sort.new', views: 'posts.sort.views', outlier: 'posts.sort.outlier' } as const
type SortKey = keyof typeof SORT_KEYS

export function PostsTab({ channel, platform, days, setChannel, onOpen }: { channel: string; platform: string; days: number; setChannel: (id: string) => void; onOpen: (p: MktPost) => void }) {
  const t = marketingI18n.useT()
  const [params, setParams] = useSearchParams()
  const layout = params.get('layout') === 'table' ? 'table' : 'grid'
  const rawM = params.get('milestone')
  const milestone: Milestone = rawM === '24h' || rawM === '7d' || rawM === '28d' ? rawM : 'latest'
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const { meta } = useChMap()
  const q = usePosts({ channelId: channel || undefined, platform: platform || undefined, status: status === 'all' ? undefined : status, q: search.trim() || undefined, limit: 200 })
  const hook = params.get('hook') ?? ''
  const formula = params.get('formula') ?? ''
  const pillar = params.get('pillar') ?? ''
  const grade = params.get('grade') ?? ''
  const sort: SortKey = (params.get('sort') as SortKey) in SORT_KEYS ? (params.get('sort') as SortKey) : 'new'
  const set = (k: string, v: string) =>
    setParams((p) => { const n = new URLSearchParams(p); if (!v || v === 'all' || (k === 'sort' && v === 'new')) n.delete(k); else n.set(k, v); return n }, { replace: true })

  const opts = useMemo(() => {
    const hooks = new Map<string, string>(), formulas = new Map<string, string>(), pillars = new Set<number>()
    for (const p of q.data ?? []) {
      const a = p.analysis
      if (!a) continue
      if (a.hookType) hooks.set(a.hookType, a.hookTypeLabel ?? a.hookType)
      if (a.formula) formulas.set(a.formula, a.formulaLabel ?? a.formula)
      if (a.pillar) pillars.add(a.pillar)
    }
    return { hooks: [...hooks], formulas: [...formulas], pillars: [...pillars].sort() }
  }, [q.data])
  const hasMetrics = (q.data ?? []).some((p) => p.metrics)

  const list = useMemo(() => {
    const f = (q.data ?? []).filter((p) =>
      (!hook || p.analysis?.hookType === hook) && (!formula || p.analysis?.formula === formula) &&
      (!pillar || String(p.analysis?.pillar) === pillar) && (!grade || p.metrics?.grade === grade))
    const num = (v: number | null | undefined) => v ?? -1
    if (sort === 'views') f.sort((a, b) => num(b.metrics?.views) - num(a.metrics?.views))
    else if (sort === 'outlier') f.sort((a, b) => num(b.metrics?.outlier) - num(a.metrics?.outlier))
    else f.sort((a, b) => (postTime(b) ?? '').localeCompare(postTime(a) ?? ''))
    return f
  }, [q.data, hook, formula, pillar, grade, sort])

  const sel = (value: string, key: string, label: string, items: [string, string][], w = 'w-44') => (
    <Select value={value || 'all'} onValueChange={(v) => set(key, v)}>
      <SelectTrigger className={`h-9 ${w}`} aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{t('posts.filterAll', { label })}</SelectItem>
        {items.map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
      </SelectContent>
    </Select>
  )
  const setP = (k: string, v: string, def: string) => setParams((p) => { const n = new URLSearchParams(p); if (v === def) n.delete(k); else n.set(k, v); return n }, { replace: true })
  const toggle = (
    <ToggleGroup type="single" value={layout} onValueChange={(v) => v && setP('layout', v, 'grid')} className="rounded-[10px] border bg-muted p-[3px]">
      <ToggleGroupItem value="grid" className="h-8 rounded-[8px] px-3 data-[state=on]:bg-card data-[state=on]:shadow-xs">{t('posts.layout.grid')}</ToggleGroupItem>
      <ToggleGroupItem value="table" className="h-8 rounded-[8px] px-3 data-[state=on]:bg-card data-[state=on]:shadow-xs">{t('posts.layout.table')}</ToggleGroupItem>
    </ToggleGroup>
  )
  if (layout === 'table') {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="shrink-0">{toggle}</div>
        <PostsTable channel={channel} days={days} platform={platform} setChannel={setChannel} onOpen={onOpen} params={{ milestone, setMilestone: (m) => setP('milestone', m, 'latest') }} />
      </div>
    )
  }
  const filtered = !!(hook || formula || pillar || grade)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap gap-2">
        {toggle}
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('posts.allStatuses')}</SelectItem>
            {Object.keys(POST_STATUS_LABEL).map((k) => <SelectItem key={k} value={k}>{postStatusLabel(k)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input className="h-9 w-full sm:w-56" placeholder={t('posts.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
        {opts.hooks.length > 0 ? sel(hook, 'hook', t('posts.filter.hookType'), opts.hooks) : null}
        {opts.formulas.length > 0 ? sel(formula, 'formula', t('posts.filter.formula'), opts.formulas) : null}
        {opts.pillars.length > 0 ? sel(pillar, 'pillar', t('posts.filter.pillar'), opts.pillars.map((n) => [String(n), t('common.pillarN', { n })]), 'w-40') : null}
        {hasMetrics ? sel(grade, 'grade', t('posts.filter.grade'), [['A', t('grade.A')], ['B', t('grade.B')], ['C', t('grade.C')]], 'w-40') : null}
        <Select value={sort} onValueChange={(v) => set('sort', v)}>
          <SelectTrigger className="h-9 w-44 sm:ml-auto" aria-label={t('posts.sortAria')}><SelectValue /></SelectTrigger>
          <SelectContent>{(Object.keys(SORT_KEYS) as SortKey[]).map((k) => <SelectItem key={k} value={k}>{t(SORT_KEYS[k])}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-6">
        {q.isPending ? <Skeleton className="h-64" /> : q.isError ? <ErrorCard error={q.error} onRetry={() => void q.refetch()} /> : list.length === 0 ? (
          <Card className="rounded-[14px] border bg-card shadow-xs"><CardContent className="text-sm text-muted-foreground">{filtered ? t('posts.emptyFiltered') : t('posts.empty')}</CardContent></Card>
        ) : (
          <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {list.map((p) => <Tile key={p.id} p={p} meta={meta(p)} onOpen={onOpen} />)}
          </div>
        )}
      </div>
    </div>
  )
}

/** Nút gọn ở thanh đầu trang: bài lỗi và kênh cần nối lại (thay cho thẻ "Cần bạn" to). */
export function NeedsYouButton({ days, onOpen }: { days: number; onOpen: (p: MktPost) => void }) {
  const t = marketingI18n.useT()
  const from = useMemo(() => new Date(Date.now() - days * 86400000).toISOString(), [days])
  const posts = usePosts({ from, limit: 100 })
  const channels = useChannels()
  const [open, setOpen] = useState(false)
  // Rocket thử đăng lại nhiều lần: gộp các lần lỗi của cùng một bài (cùng kênh, cùng nội dung) thành một dòng.
  const groups = new Map<string, { post: MktPost; count: number }>()
  for (const p of (posts.data ?? []).filter(isBad)) {
    const k = `${p.channelId}|${p.text.slice(0, 120)}`
    const g = groups.get(k)
    if (g) g.count++
    else groups.set(k, { post: p, count: 1 })
  }
  const bad = [...groups.values()]
  const recon = (channels.data ?? []).filter((c) => c.enabled && c.status !== 'active')
  const n = bad.length + recon.length
  if (n === 0) return null
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9 border-warn-border bg-warn text-warn-foreground">
          <AlertTriangle />{t('posts.needsAttention', { n })}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,26rem)] space-y-1 p-2 text-sm">
        <div className="px-2 pb-1 text-xs font-medium text-muted-foreground">{t('posts.needsYou')}</div>
        <div className="max-h-80 space-y-0.5 overflow-y-auto">
          {bad.map(({ post: p, count }) => (
            <button key={p.id} type="button" onClick={() => { setOpen(false); onOpen(p) }} className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-muted">
              <span className="block truncate font-medium">{p.text.split('\n').find((l) => l.trim())?.slice(0, 70) || t('common.noContentPlain')}</span>
              <span className="block truncate text-xs text-muted-foreground">{postStatusLabel(p.status)}{count > 1 ? t('posts.times', { count }) : ''} · {p.channelName} · {fmtDateTime(postTime(p))}</span>
            </button>
          ))}
          {recon.map((c) => (
            <Link key={c.id} to="/marketing/channels" onClick={() => setOpen(false)} className="block rounded-md px-2 py-1.5 hover:bg-muted">
              <span className="block truncate font-medium">{c.name}</span>
              <span className="block text-xs text-muted-foreground">{c.status === 'needs_reconnect' ? t('channels.status.needsReconnect') : t('channels.status.disconnected')}</span>
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
