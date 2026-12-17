import { revealChannel } from './channel-motion'
import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, CalendarDays, CalendarClock, CircleCheck, LayoutGrid, List, Plus, Settings2, Sparkles, Trophy, User, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { CHANNEL_LOW_DAYS, type ChannelOverview } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { ScopeBar, useScope } from '@/components/scope-bar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { channelsI18n } from '@/i18n/channels'
import { cn } from '@/lib/utils'
import { CHANNELS_KEY, channelsApi, useChannels } from './channels-api'
import { HealthBadge, fmtNum } from './channel-ui'
import { ChannelIdentity, ChannelMetrics } from './channel-overview'
import { ChannelSparkline } from './channel-trend'
import { RouteBadge } from '@/features/marketing/workspace/publish-flow'
import { useChannelRoutes } from '@/features/marketing/workspace/brands-api'

type GroupBy = 'brand' | 'platform' | 'owner' | 'none'
type ViewMode = 'grid' | 'table'
const isLow = (c: ChannelOverview) => c.runway.slots > 0 && (c.runway.daysLeft ?? 0) < CHANNEL_LOW_DAYS
const isProblem = (c: ChannelOverview) => c.health !== 'ok'

function Kpi({ label, value, icon: Icon, to }: { label: string; value: number; icon: LucideIcon; to?: string }) {
  const inner = <>
    <Icon className="size-4 shrink-0 text-muted-foreground" />
    <span>{label}</span>
    <strong className="text-sm text-foreground tabular-nums">{value}</strong>
    {to && <ArrowUpRight className="size-3.5" />}
  </>
  const cls = 'flex items-center gap-2 text-xs text-muted-foreground'
  return to ? <Link to={to} className={cn(cls, 'hover:text-primary')}>{inner}</Link> : <div className={cls}>{inner}</div>
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: ReactNode }) {
  return <div className="min-w-0">
    <div className="text-xs text-muted-foreground">{label}</div>
    <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-lg leading-6 font-semibold tracking-tight tabular-nums">
      {value === '-' ? <span className="font-normal text-muted-foreground/60">—</span> : value}
      {sub && <span className="text-[11px] font-medium tracking-normal">{sub}</span>}
    </div>
  </div>
}

/** "3 ngày trước" / "5 giờ trước". */
function ago(iso: string, t: ReturnType<typeof channelsI18n.useT>): string {
  const h = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 3_600_000))
  return h < 24 ? t('ch.stat.hoursAgo', { n: h }) : t('ch.stat.daysAgo', { n: Math.floor(h / 24) })
}

function Runway({ c }: { c: ChannelOverview }) {
  const t = channelsI18n.useT()
  const r = c.runway
  if (!r.slots) return <span className="text-xs text-muted-foreground">{t('ch.noSlots')}</span>
  const low = isLow(c)
  return (
    <div className="flex min-w-36 flex-col gap-1">
      <div className="flex items-center justify-between text-xs">
        <span className="tabular-nums">{r.filled}/{r.slots}</span>
        <span className={cn('text-muted-foreground', low && 'font-medium text-warn-foreground')}>{t('ch.daysLeft', { n: r.daysLeft ?? 0 })}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full', low ? 'bg-warn' : 'bg-primary')} style={{ width: `${Math.min(100, (r.filled / r.slots) * 100)}%` }} />
      </div>
    </div>
  )
}

export function ChannelsPage() {
  const t = channelsI18n.useT()
  const qc = useQueryClient()
  const scope = useScope()
  const { data, isLoading, isError } = useChannels()
  const [fLow, setFLow] = useState(false)
  const [fProblem, setFProblem] = useState(false)
  const [fNoOwner, setFNoOwner] = useState(false)
  const [groupBy, setGroupBy] = useState<GroupBy>('brand')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')

  const all = data?.channels ?? []
  const lowIds = all.filter(isLow).map((c) => c.channel.id)
  const attention = all.filter((c) => isLow(c) || isProblem(c)).length

  const topUp = useMutation({
    mutationFn: () => channelsApi.topUp(lowIds),
    onSuccess: (r) => {
      toast.success(t('ch.topUpDone', { n: r.tasks.length }))
      if (r.errors.length) toast.error(t('ch.topUpErrors', { n: r.errors.length, msg: r.errors[0] ?? '' }))
      qc.invalidateQueries({ queryKey: CHANNELS_KEY })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
  })

  const rows = useMemo(() => all.filter((c) => scope.matches(c) && (!fLow || isLow(c)) && (!fProblem || isProblem(c)) && (!fNoOwner || !c.profile.ownerId)), [all, scope, fLow, fProblem, fNoOwner])
  const groups = useMemo(() => {
    const m = new Map<string, ChannelOverview[]>()
    for (const c of rows) {
      const k = groupBy === 'brand' ? (c.brandName ?? t('ch.noBrand')) : groupBy === 'platform' ? c.channel.platform : groupBy === 'owner' ? (c.ownerName ?? t('ch.noOwnerName')) : ''
      m.set(k, [...(m.get(k) ?? []), c])
    }
    return [...m.entries()]
  }, [rows, groupBy, t])

  const chip = (on: boolean, set: (v: boolean) => void, label: string) => (
    <Button size="sm" variant={on ? 'default' : 'outline'} aria-pressed={on} className="h-8 rounded-full px-3 text-xs" onClick={() => set(!on)}>{label}</Button>
  )
  const s = data?.summary
  const routes = useChannelRoutes()

  return (
    <Page className="@container gap-4">
      <PageTitle
        className="[&>div:first-child]:basis-24 @xl:[&>div:first-child]:basis-60"
        title={t('ch.title')}
        description={data ? t('ch.subtitle', { channels: s?.total ?? 0, platforms: new Set(all.map(c => c.channel.platform)).size, attention }) : undefined}
        actions={<>
          <Button asChild variant="outline" size="sm"><Link to="/marketing/channels" title={t('ch.manage')} aria-label={t('ch.manage')}><Settings2 /><span className="hidden @xl:inline">{t('ch.manage')}</span></Link></Button>
          {lowIds.length > 0 && <Button variant="outline" size="sm" disabled={topUp.isPending} onClick={() => topUp.mutate()}><Sparkles />{t('ch.topUp', { n: lowIds.length })}</Button>}
          <Button asChild size="sm"><Link to="/connections"><Plus />{t('ch.connect')}</Link></Button>
        </>}
      />
      {isLoading && <Skeleton className="h-64 w-full" />}
      {isError && <p className="text-sm text-destructive">{t('ch.loadError')}</p>}
      {data && (
        <>
          {all.length > 0 && <div className="grid grid-cols-2 items-center gap-x-3 gap-y-2 @2xl:flex @2xl:flex-wrap @2xl:gap-x-6">
            <Kpi icon={CalendarDays} label={t('ch.kpi.slots')} value={s?.filled ?? 0} />
            <Kpi icon={CalendarClock} label={t('ch.kpi.low')} value={s?.low ?? 0} />
            <Kpi icon={CircleCheck} label={t('ch.kpi.review')} value={s?.reviewWaiting ?? 0} to="/approvals" />
            <Kpi icon={Trophy} label={t('ch.kpi.winners')} value={s?.winners7d ?? 0} />
          </div>}
          {all.length === 0 ? (
            <Card className="items-center gap-2 px-6 py-12 text-center">
              <h2 className="text-base font-semibold">{t('ch.empty.title')}</h2>
              <p className="max-w-md text-sm text-muted-foreground">{t('ch.empty.body')}</p>
              <Button asChild size="sm" ><Link to="/brands?tab=channels">{t('ch.empty.cta')}</Link></Button>
            </Card>
          ) : (
            <>
              <ScopeBar className="max-sm:[&>span]:hidden max-sm:[&_[data-slot=select-trigger]]:min-w-0 max-sm:[&_[data-slot=select-trigger]]:flex-1 [&_[data-slot=select-trigger]]:max-w-full [&_[data-slot=select-trigger]]:bg-card" />
              {rows.length > 0 && <ChannelMetrics rows={rows} />}
              <div className="flex flex-wrap items-center gap-2">
                {chip(fLow, setFLow, t('ch.filter.low'))}
                {chip(fProblem, setFProblem, t('ch.filter.problem'))}
                {chip(fNoOwner, setFNoOwner, t('ch.filter.noOwner'))}
                <span className="ml-auto hidden text-xs text-muted-foreground @4xl:block">{t('ch.group')}</span>
                <select className="h-8 rounded-lg border bg-card px-2 text-xs @4xl:hidden" aria-label={t('ch.group')} value={groupBy} onChange={e => setGroupBy(e.target.value as GroupBy)}>
                  {(['brand', 'platform', 'owner', 'none'] as const).map(g => <option key={g} value={g}>{t('ch.group')} · {t(`ch.group.${g}`)}</option>)}
                </select>
                <div className="hidden items-center gap-0.5 rounded-lg border bg-muted/50 p-0.5 @4xl:flex">
                  {(['brand', 'platform', 'owner', 'none'] as const).map((g) => (
                    <Button key={g} size="sm" variant="ghost" aria-pressed={groupBy === g} className={cn('h-7 px-2 text-xs text-muted-foreground', groupBy === g && 'bg-card text-foreground shadow-xs')} onClick={() => setGroupBy(g)}>{t(`ch.group.${g}`)}</Button>
                  ))}
                </div>
                <div className="ml-auto flex items-center gap-0.5 rounded-lg border bg-muted/40 @4xl:ml-0 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={cn('inline-flex h-6 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors', viewMode === 'grid' && 'bg-card text-foreground shadow-xs')}
                    title={t('ch.grid')} aria-pressed={viewMode === 'grid'}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={cn('inline-flex h-6 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors', viewMode === 'table' && 'bg-card text-foreground shadow-xs')}
                    title={t('ch.table')} aria-pressed={viewMode === 'table'}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {rows.length === 0 ? (
                <Card className="p-6 text-sm text-muted-foreground">{t('ch.emptyFilter')}</Card>
              ) : viewMode === 'grid' ? (
                <div className="space-y-5">
                  {groups.map(([name, list]) => (
                    <section key={name || 'all'} className="space-y-2.5">
                      {groupBy !== 'none' && (
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-foreground">
                            {groupBy === 'platform' ? name.toUpperCase() : name}
                          </h3>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {list.length}
                          </span>
                        </div>
                      )}
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,330px),1fr))] gap-4">
                        {list.map((c) => {
                          const routeTarget = routes.data?.[c.channel.id]
                          const nextStr = c.runway.nextAt
                            ? new Date(c.runway.nextAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })
                            : '-'
                          return (
                            <Link
                              key={c.channel.id}
                              to={`/channels/${encodeURIComponent(c.channel.id)}`}
                              ref={revealChannel}
                              className="group block min-w-0 rounded-2xl focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              <Card className="h-full gap-0 rounded-2xl py-0 shadow-xs transition duration-200 motion-safe:hover:-translate-y-0.5 hover:shadow-md">
                                <ChannelIdentity c={c} />
                                <div className="flex flex-1 flex-col gap-3 px-4 py-3">
                                  {(c.profile.topic || (groupBy !== 'brand' && c.brandName)) && (
                                    <div className="truncate text-xs text-muted-foreground">{c.profile.topic || c.brandName}</div>
                                  )}
                                  <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span title={!c.brandId ? t('ch.publish.noBrandTitle') : routeTarget?.reason ?? undefined}>
                                      {!c.brandId ? (
                                        <span className="font-medium text-tint-foreground">{t('ch.publish.noBrand')}</span>
                                      ) : <RouteBadge target={routeTarget} />}
                                    </span>
                                    <span className="border-l pl-2 text-muted-foreground">{t(`ch.mode.${c.profile.mode}`)}</span>
                                    <span className="ml-auto inline-flex min-w-0 items-center gap-1 text-muted-foreground">
                                      <User className="size-3.5 shrink-0" /><span className="truncate">{c.ownerName ?? t('ch.noOwnerName')}</span>
                                    </span>
                                  </div>
                                  <div className="mt-auto space-y-3 border-t pt-3">
                                    {c.stats.trend && <ChannelSparkline trend={c.stats.trend} platform={c.channel.platform} />}
                                    <div className="space-y-1.5">
                                      <div className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">{t('ch.card.traffic')}</div>
                                      <div className="grid grid-cols-3 gap-2">
                                        <Stat label={t('ch.stat.followers')} value={fmtNum(c.stats.followers)}
                                          sub={c.stats.followersGained7d != null ? <span className={c.stats.followersGained7d >= 0 ? 'text-ok-foreground' : 'text-warn-foreground'}>{c.stats.followersGained7d >= 0 ? '+' : ''}{fmtNum(c.stats.followersGained7d)}</span> : undefined} />
                                        <Stat label={t('ch.stat.reach7d')} value={fmtNum(c.stats.reach7d)} />
                                        <Stat label={t('ch.stat.engagement7d')} value={fmtNum(c.stats.engagement7d)} />
                                      </div>
                                    </div>
                                    <div className="space-y-1.5">
                                      <div className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">{t('ch.card.content')}</div>
                                      <div className="grid grid-cols-3 gap-2">
                                        <Stat label={t('ch.stat.videos')} value={fmtNum(c.stats.videosTotal)}
                                          sub={c.stats.videos30d ? <span className="text-muted-foreground" title={t('ch.stat.in30d', { n: c.stats.videos30d })}>{t('ch.stat.short30d', { n: c.stats.videos30d })}</span> : undefined} />
                                        <Stat label={t('ch.stat.posts30d')} value={fmtNum(c.stats.posts30d)} />
                                        <Stat label={t('ch.col.views')} value={fmtNum(c.stats.views7d)}
                                          sub={c.stats.lift != null ? <span className={c.stats.lift >= 1 ? 'text-ok-foreground' : 'text-warn-foreground'}>{t('ch.vsBaseline', { x: c.stats.lift.toFixed(1) })}</span> : undefined} />
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                <div className="space-y-1.5 border-t bg-muted/30 px-4 py-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                    <span className="truncate">{t('ch.stat.lastPost')}: <span className="text-foreground">{c.stats.lastPostAt ? ago(c.stats.lastPostAt, t) : '-'}</span></span>
                                    <span className="shrink-0">{t('ch.col.win')}: <span className="tabular-nums text-foreground">{c.stats.winRate != null ? `${Math.round(c.stats.winRate * 100)}%` : '-'}</span></span>
                                  </div>
                                  {c.runway.nextAt && <div className="truncate text-[11px] text-muted-foreground">{t('ch.col.next')}: <span className="text-foreground">{nextStr}</span></div>}
                                  <Runway c={c} />
                                </div>
                              </Card>
                            </Link>
                          )
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <Card className="gap-0 overflow-x-auto p-0">
                  <table className="w-full min-w-[1240px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        {(['channel', 'publish', 'owner', 'mode', 'runway', 'next', 'followers', 'reach', 'videos', 'views', 'win', 'health'] as const).map((k) => <th key={k} className="px-3 py-2 font-medium">{t(`ch.col.${k}`)}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {groups.map(([name, list]) => (
                        <Fragment key={name || 'all'}>
                          {groupBy !== 'none' && (
                            <tr className="bg-tint/50"><td colSpan={12} className="px-3 py-1.5 text-sm font-semibold text-foreground">{groupBy === 'platform' ? name.toUpperCase() : name} <span className="font-normal text-muted-foreground">({list.length})</span></td></tr>
                          )}
                          {list.map((c) => (
                            <tr ref={revealChannel} key={c.channel.id} className="border-b last:border-0 hover:bg-muted/40">
                              <td className="px-3 py-2.5">
                                <Link className="group block" to={`/channels/${encodeURIComponent(c.channel.id)}`}><ChannelIdentity c={c} compact /></Link>
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap" title={!c.brandId ? t('ch.publish.noBrandTitle') : routes.data?.[c.channel.id]?.reason ?? undefined}>{!c.brandId ? <span className="rounded-full border border-warn-border bg-warn px-2 py-0.5 text-xs text-warn-foreground">{t('ch.publish.noBrand')}</span> : <RouteBadge target={routes.data?.[c.channel.id]} />}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap">{c.ownerName ?? <span className="text-muted-foreground">{t('ch.noOwnerName')}</span>}</td>
                              <td className="px-3 py-2.5"><span className="rounded-full bg-tint px-2 py-0.5 text-xs font-medium text-tint-foreground">{t(`ch.mode.${c.profile.mode}`)}</span></td>
                              <td className="px-3 py-2.5"><Runway c={c} /></td>
                              <td className="px-3 py-2.5 text-xs whitespace-nowrap">{c.runway.nextAt ? new Date(c.runway.nextAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{fmtNum(c.stats.followers)}{c.stats.followersGained7d != null && <span className="ml-1.5 text-xs text-ok-foreground">{c.stats.followersGained7d >= 0 ? '+' : ''}{fmtNum(c.stats.followersGained7d)}</span>}</td>
                              <td className="px-3 py-2.5 tabular-nums">{fmtNum(c.stats.reach7d)}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{c.stats.videosTotal}{c.stats.videos30d > 0 && <span className="ml-1.5 text-xs text-muted-foreground">{t('ch.stat.in30d', { n: c.stats.videos30d })}</span>}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                                {fmtNum(c.stats.views7d)}
                                {c.stats.lift != null && <span className={cn('ml-1.5 text-xs', c.stats.lift >= 1 ? 'text-ok-foreground' : 'text-warn-foreground')}>{t('ch.vsBaseline', { x: c.stats.lift.toFixed(1) })}</span>}
                              </td>
                              <td className="px-3 py-2.5 tabular-nums">{c.stats.winRate != null ? `${Math.round(c.stats.winRate * 100)}%` : '-'}</td>
                              <td className="px-3 py-2.5"><HealthBadge health={c.health} /></td>
                            </tr>
                          ))}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </Card>
              )}
            </>
          )}
        </>
      )}
    </Page>
  )
}
