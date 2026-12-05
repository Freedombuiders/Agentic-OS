import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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
import { HealthBadge, PlatformChip, fmtNum } from './channel-ui'
import { PublishFlow, RouteBadge } from '@/features/marketing/workspace/publish-flow'
import { useChannelRoutes } from '@/features/marketing/workspace/brands-api'

type GroupBy = 'brand' | 'platform' | 'owner' | 'none'
const isLow = (c: ChannelOverview) => c.runway.slots > 0 && (c.runway.daysLeft ?? 0) < CHANNEL_LOW_DAYS
const isProblem = (c: ChannelOverview) => c.health !== 'ok'

function Kpi({ label, value, to, warn }: { label: string; value: number; to?: string; warn?: boolean }) {
  const inner = (
    <Card className="gap-1 px-4 py-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn('text-2xl font-semibold tabular-nums', warn && value > 0 && 'text-warn-foreground')}>{value}</span>
    </Card>
  )
  return to ? <Link to={to} className="block transition-opacity hover:opacity-80">{inner}</Link> : inner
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
    <Button size="sm" variant={on ? 'default' : 'outline'} className="h-7 rounded-full text-xs" onClick={() => set(!on)}>{label}</Button>
  )
  const s = data?.summary
  const routes = useChannelRoutes()

  return (
    <Page>
      <PageTitle
        title={t('ch.title')}
        description={data ? t('ch.subtitle', { channels: s?.total ?? 0, brands: data.brands.length, attention }) : undefined}
        actions={<>
          <Button asChild variant="ghost" size="sm" ><Link to="/marketing/channels">{t('ch.manage')}</Link></Button>
          <Button asChild variant="outline" size="sm" ><Link to="/connections">{t('ch.connect')}</Link></Button>
          <Button size="sm" disabled={!lowIds.length || topUp.isPending} onClick={() => topUp.mutate()}>{t('ch.topUp', { n: lowIds.length })}</Button>
        </>}
      />
      <ScopeBar />
      <PublishFlow compact />
      {isLoading && <Skeleton className="h-64 w-full" />}
      {isError && <p className="text-sm text-destructive">{t('ch.loadError')}</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={t('ch.kpi.slots')} value={s?.filled ?? 0} />
            <Kpi label={t('ch.kpi.low')} value={s?.low ?? 0} warn />
            <Kpi label={t('ch.kpi.review')} value={s?.reviewWaiting ?? 0} to="/approvals" />
            <Kpi label={t('ch.kpi.winners')} value={s?.winners7d ?? 0} />
          </div>
          {all.length === 0 ? (
            <Card className="items-center gap-2 px-6 py-12 text-center">
              <h2 className="text-base font-semibold">{t('ch.empty.title')}</h2>
              <p className="max-w-md text-sm text-muted-foreground">{t('ch.empty.body')}</p>
              <Button asChild size="sm" ><Link to="/brands?tab=channels">{t('ch.empty.cta')}</Link></Button>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {chip(fLow, setFLow, t('ch.filter.low'))}
                {chip(fProblem, setFProblem, t('ch.filter.problem'))}
                {chip(fNoOwner, setFNoOwner, t('ch.filter.noOwner'))}
                <span className="ml-auto text-xs text-muted-foreground">{t('ch.group')}</span>
                {(['brand', 'platform', 'owner', 'none'] as const).map((g) => (
                  <Button key={g} size="sm" variant={groupBy === g ? 'secondary' : 'ghost'} className="h-7 text-xs" onClick={() => setGroupBy(g)}>{t(`ch.group.${g}`)}</Button>
                ))}
              </div>
              <Card className="gap-0 overflow-x-auto p-0">
                {rows.length === 0 ? <p className="p-6 text-sm text-muted-foreground">{t('ch.emptyFilter')}</p> : (
                  <table className="w-full min-w-[1000px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        {(['channel', 'publish', 'owner', 'mode', 'runway', 'next', 'views', 'win', 'health'] as const).map((k) => <th key={k} className="px-3 py-2 font-medium">{t(`ch.col.${k}`)}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {groups.map(([name, list]) => (
                        <Fragment key={name || 'all'}>
                          {groupBy !== 'none' && (
                            <tr className="bg-tint/50"><td colSpan={9} className="px-3 py-1.5 text-xs font-semibold text-tint-foreground">{groupBy === 'platform' ? name.toUpperCase() : name} <span className="font-normal text-muted-foreground">({list.length})</span></td></tr>
                          )}
                          {list.map((c) => (
                            <tr key={c.channel.id} className="border-b last:border-0 hover:bg-muted/40">
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2">
                                  <PlatformChip platform={c.channel.platform} />
                                  <div className="min-w-0">
                                    <Link to={`/channels/${encodeURIComponent(c.channel.id)}`} className="font-medium hover:underline">{c.channel.name}</Link>
                                    {c.profile.topic && <div className="max-w-64 truncate text-xs text-muted-foreground">{c.profile.topic}</div>}
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap" title={!c.brandId ? t('ch.publish.noBrandTitle') : routes.data?.[c.channel.id]?.reason ?? undefined}>{!c.brandId ? <span className="rounded-full border border-warn-border bg-warn px-2 py-0.5 text-xs text-warn-foreground">{t('ch.publish.noBrand')}</span> : <RouteBadge target={routes.data?.[c.channel.id]} />}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap">{c.ownerName ?? <span className="text-muted-foreground">{t('ch.noOwnerName')}</span>}</td>
                              <td className="px-3 py-2.5"><span className="rounded-full bg-tint px-2 py-0.5 text-xs font-medium text-tint-foreground">{t(`ch.mode.${c.profile.mode}`)}</span></td>
                              <td className="px-3 py-2.5"><Runway c={c} /></td>
                              <td className="px-3 py-2.5 text-xs whitespace-nowrap">{c.runway.nextAt ? new Date(c.runway.nextAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '-'}</td>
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
                )}
              </Card>
            </>
          )}
        </>
      )}
    </Page>
  )
}
