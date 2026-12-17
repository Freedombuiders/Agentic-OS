import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ExternalLink, Pencil, Target } from 'lucide-react'
import { toast } from 'sonner'
import type { MktAdAccountFull, MktAdAction, MktAdEntity, MktAdKpis, MktAdRecommendation, MktAdsOverview } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { marketingI18n } from '@/i18n/marketing'
import { AgentCard, BudgetDialog, OpsQueue, WriteConfirm } from './ads-agent'
import { ErrorCard, PageSkeleton, SyncButton } from './mkt-common'
import {
  fmtMoney, fmtNum, fmtPct, fmtInt, mktApi, useAdAccounts, useAdsOverview, useRecommendations,
} from './marketing-api'

const DAYS = ['7', '14', '30']
const ACTION_ORDER: Record<MktAdAction, number> = { off_now: 0, off: 1, up: 2, watch: 3 }
const ACTION_STYLE: Record<MktAdAction, { key: 'ads.action.off_now' | 'ads.action.off' | 'ads.action.up' | 'ads.action.watch'; cls: string }> = {
  off_now: { key: 'ads.action.off_now', cls: 'bg-destructive/15 text-destructive' },
  off: { key: 'ads.action.off', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' },
  up: { key: 'ads.action.up', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' },
  watch: { key: 'ads.action.watch', cls: 'bg-muted text-muted-foreground' },
}
const LEVEL_KEY = { campaign: 'ads.level.campaign', adset: 'ads.level.adset' } as const
const GOOD = 'text-emerald-600 dark:text-emerald-400'
const BAD = 'text-destructive'

function GoalsDialog({ account, suggested, open, onOpenChange }: { account: MktAdAccountFull; suggested: number | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = marketingI18n.useT()
  const qc = useQueryClient()
  const [enabled, setEnabled] = useState(account.enabled)
  const [cpa, setCpa] = useState(account.targetCpa?.toString() ?? '')
  const [budget, setBudget] = useState(account.monthlyBudget?.toString() ?? '')
  const toNum = (s: string) => { const n = Number(s.replace(/[.,\s]/g, '')); return s.trim() && n > 0 ? n : null }
  const save = useMutation({
    mutationFn: () => mktApi.patchAdAccount(account.id, { enabled, targetCpa: toNum(cpa), monthlyBudget: toNum(budget) }),
    onSuccess: () => { toast.success(t('ads.goalsSaved')); onOpenChange(false); void qc.invalidateQueries({ queryKey: ['mkt'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('ads.goalsTitle', { name: account.name })}</DialogTitle>
          <DialogDescription>{t('ads.goalsDesc', { currency: account.currency })}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center justify-between"><Label htmlFor="g-en">{t('ads.trackAccount')}</Label><Switch id="g-en" checked={enabled} onCheckedChange={setEnabled} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="g-cpa">{t('ads.targetCpaLabel', { currency: account.currency })}</Label>
            <Input id="g-cpa" inputMode="decimal" value={cpa} onChange={(e) => setCpa(e.target.value)}
              placeholder={suggested !== null ? t('ads.suggestedPlaceholder', { amount: Math.round(suggested) }) : ''} />
            {!cpa && suggested !== null ? <p className="text-xs text-muted-foreground">{t('ads.suggestedFromPeriod', { amount: fmtMoney(suggested, account.currency) })}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-bud">{t('ads.monthlyBudgetLabel', { currency: account.currency })}</Label>
            <Input id="g-bud" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-9" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button className="h-9" disabled={save.isPending} onClick={() => save.mutate()}>{t('common.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function useCreateOp(accountId: string) {
  const t = marketingI18n.useT()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: Parameters<typeof mktApi.createAdOp>[1]) => mktApi.createAdOp(accountId, b),
    onSuccess: (op) => {
      if (op.status === 'failed') toast.error(op.error ?? t('ads.op.failed'))
      else toast.success(t('ads.op.done'))
      void qc.invalidateQueries({ queryKey: ['mkt'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

function RecCard({ r, closed, account, dailyBudget }: { r: MktAdRecommendation; closed?: boolean; account: MktAdAccountFull; dailyBudget: number | null | undefined }) {
  const t = marketingI18n.useT()
  const create = useCreateOp(account.id)
  const [confirm, setConfirm] = useState(false)
  const isUp = r.action === 'up'
  const canApply = account.canWrite && !closed && (r.action === 'off' || r.action === 'off_now' || (isUp && !!dailyBudget))
  const newBudget = isUp && dailyBudget ? Math.round(dailyBudget * 1.2) : null
  const apply = () => {
    setConfirm(false)
    create.mutate(isUp
      ? { level: r.level, entityExternalId: r.entityExternalId, kind: 'budget', toBudget: newBudget!, reason: r.reason }
      : { level: r.level, entityExternalId: r.entityExternalId, kind: 'pause', reason: r.reason })
  }
  const qc = useQueryClient()
  const act = useMutation({
    mutationFn: (a: 'done' | 'snooze' | 'reopen') => mktApi.actRecommendation(r.id, a),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['mkt', 'recs'] }),
    onError: (e: Error) => toast.error(e.message),
  })
  const a = ACTION_STYLE[r.action]
  return (
    <Card size="sm" className="rounded-[14px] border bg-card shadow-xs">
      <CardContent className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={a.cls}>{t(a.key)}</Badge>
          <span className="font-medium">{r.entityName}</span>
          <span className="text-xs text-muted-foreground">{t(LEVEL_KEY[r.level])}</span>
          {closed ? <span className="text-xs text-muted-foreground">· {r.status === 'done' ? t('ads.rec.done') : t('ads.rec.snoozed')}</span> : null}
        </div>
        <p className="text-sm text-muted-foreground">{r.reason}</p>
        <div className="flex flex-wrap gap-2">
          {closed ? (
            <Button variant="outline" className="h-9" disabled={act.isPending} onClick={() => act.mutate('reopen')}>{t('ads.rec.reopen')}</Button>
          ) : (
            <>
              {canApply ? <Button className="h-9" disabled={create.isPending} onClick={() => setConfirm(true)}>{t('ads.rec.apply')}</Button> : null}
              <Button asChild variant={canApply ? 'outline' : 'default'} className="h-9"><a href={r.adsManagerUrl} target="_blank" rel="noreferrer"><ExternalLink />{t('ads.rec.openManager')}</a></Button>
              <Button variant="outline" className="h-9" disabled={act.isPending} onClick={() => act.mutate('done')}>{t('ads.rec.markDone')}</Button>
              <Button variant="ghost" className="h-9" disabled={act.isPending} onClick={() => act.mutate('snooze')}>{t('ads.rec.snooze24h')}</Button>
            </>
          )}
        </div>
      </CardContent>
      <WriteConfirm open={confirm} onOpenChange={setConfirm} pending={create.isPending} onConfirm={apply}
        title={isUp ? t('ads.rec.applyUpTitle') : t('ads.confirm.pauseTitle')}
        detail={isUp ? t('ads.rec.applyUpDetail', { name: r.entityName, from: fmtMoney(dailyBudget ?? null, account.currency), to: fmtMoney(newBudget, account.currency) }) : t('ads.rec.applyPauseDetail', { name: r.entityName })} />
    </Card>
  )
}

function Recs({ account, budgets }: { account: MktAdAccountFull; budgets: Map<string, number | null> }) {
  const t = marketingI18n.useT()
  const q = useRecommendations(account.id)
  const [showClosed, setShowClosed] = useState(false)
  if (q.isPending) return <Skeleton className="h-24" />
  if (q.isError) return <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
  const open = q.data.filter((r) => r.status === 'open').sort((a, b) => ACTION_ORDER[a.action] - ACTION_ORDER[b.action])
  const closed = q.data.filter((r) => r.status !== 'open')
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t('ads.rec.heading')}</h2>
      {open.length === 0 ? <Card size="sm" className="rounded-[14px] border bg-card shadow-xs"><CardContent className="text-sm text-muted-foreground">{t('ads.rec.empty')}</CardContent></Card> : open.map((r) => <RecCard key={r.id} r={r} account={account} dailyBudget={budgets.get(r.entityExternalId)} />)}
      {closed.length > 0 ? (
        <div className="space-y-3">
          <button type="button" className="flex items-center gap-1 text-sm text-muted-foreground" onClick={() => setShowClosed((s) => !s)}>
            <ChevronDown className={`size-4 transition-transform ${showClosed ? '' : '-rotate-90'}`} />{t('ads.rec.closedToggle', { count: closed.length })}
          </button>
          {showClosed ? closed.map((r) => <RecCard key={r.id} r={r} closed account={account} dailyBudget={null} />) : null}
        </div>
      ) : null}
    </section>
  )
}

type KpiKey = 'spend' | 'results' | 'cpa' | 'ctr' | 'cpc' | 'cpm'
const KPI_DEF: { key: KpiKey; labelKey: `ads.kpi.${KpiKey}`; cost: boolean; neutral?: boolean }[] = [
  { key: 'spend', labelKey: 'ads.kpi.spend', cost: false, neutral: true },
  { key: 'results', labelKey: 'ads.kpi.results', cost: false },
  { key: 'cpa', labelKey: 'ads.kpi.cpa', cost: true },
  { key: 'ctr', labelKey: 'ads.kpi.ctr', cost: false },
  { key: 'cpc', labelKey: 'ads.kpi.cpc', cost: true },
  { key: 'cpm', labelKey: 'ads.kpi.cpm', cost: true },
]

function Delta({ cur, prev, cost, neutral }: { cur: number | null; prev: number | null | undefined; cost: boolean; neutral?: boolean }) {
  if (cur === null || prev === null || prev === undefined || prev === 0) return <span className="text-xs text-muted-foreground">—</span>
  const pct = ((cur - prev) / prev) * 100
  if (Math.abs(pct) < 0.05) return <span className="text-xs text-muted-foreground">0%</span>
  const up = pct > 0
  const good = cost ? !up : up
  return (
    <span className={`inline-flex items-center text-xs tabular-nums ${neutral ? 'text-muted-foreground' : good ? GOOD : BAD}`}>
      {up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}{Math.abs(Math.round(pct * 10) / 10)}%
    </span>
  )
}

function Kpis({ o, targetCpa }: { o: MktAdsOverview; targetCpa: number | null }) {
  const t = marketingI18n.useT()
  const fmt = (k: KpiKey, v: number | null) =>
    k === 'results' ? fmtInt(v) : k === 'ctr' ? fmtPct(v) : fmtMoney(v, o.currency)
  const cpaTone = (v: number | null) => (v === null || targetCpa === null ? '' : v <= targetCpa ? GOOD : v > targetCpa * 1.5 ? BAD : 'text-amber-600')
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {KPI_DEF.map((d) => {
        const v = o.kpis[d.key as keyof MktAdKpis] as number | null
        return (
          <Card key={d.key} size="sm" className="rounded-[14px] border bg-card shadow-xs">
            <CardContent className="space-y-1">
              <div className="text-xs text-muted-foreground">{t(d.labelKey)}</div>
              <div className={`truncate text-xl font-semibold tabular-nums ${d.key === 'cpa' ? cpaTone(v) : ''}`}>{fmt(d.key, v)}</div>
              <Delta cur={v} prev={o.previous ? (o.previous[d.key as keyof MktAdKpis] as number | null) : null} cost={d.cost} neutral={d.neutral} />
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

function DailyChart({ o, targetCpa }: { o: MktAdsOverview; targetCpa: number | null }) {
  const t = marketingI18n.useT()
  const chartConfig = {
    spend: { label: t('ads.kpi.spend'), color: 'var(--primary)' },
    cpa: { label: t('ads.kpi.cpa'), color: 'oklch(0.7 0.17 50)' },
  } satisfies ChartConfig
  return (
    <Card className="rounded-[14px] border bg-card shadow-xs">
      <CardHeader><CardTitle>{t('ads.dailyChartTitle')}</CardTitle></CardHeader>
      <CardContent>
        {o.daily.every((d) => d.spend === 0) ? (
          <p className="text-sm text-muted-foreground">{t('ads.noSpend', { days: o.daily.length })}</p>
        ) : <ChartContainer config={chartConfig} className="h-64 w-full">
          <ComposedChart data={o.daily}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={16} tickFormatter={(d: string) => d.slice(8) + '/' + d.slice(5, 7)} />
            <YAxis yAxisId="l" width={48} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmtNum(v)} />
            <YAxis yAxisId="r" orientation="right" width={48} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmtNum(v)} />
            <ChartTooltip content={<ChartTooltipContent formatter={(v, n) => <span className="tabular-nums">{n === 'cpa' || n === 'spend' ? fmtMoney(Number(v), o.currency) : String(v)}</span>} />} />
            <Bar yAxisId="l" dataKey="spend" fill="var(--color-spend)" fillOpacity={0.7} radius={3} />
            <Line yAxisId="r" dataKey="cpa" type="monotone" stroke="var(--color-cpa)" strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
            {targetCpa ? <ReferenceLine yAxisId="r" y={targetCpa} stroke="var(--color-cpa)" strokeDasharray="4 4" /> : null}
          </ComposedChart>
        </ChartContainer>}
      </CardContent>
    </Card>
  )
}

function Pace({ o }: { o: MktAdsOverview }) {
  const t = marketingI18n.useT()
  if (!o.budget) return null
  const b = o.budget
  const warn = b.pacePct > 110 || b.pacePct < 80
  return (
    <Card size="sm" className="rounded-[14px] border bg-card shadow-xs">
      <CardContent className="space-y-2">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <span>{t('ads.paceBudget', { spent: fmtMoney(b.spentMonthToDate, o.currency), total: fmtMoney(b.monthlyBudget, o.currency) })}</span>
          <span className={warn ? 'text-amber-600' : 'text-muted-foreground'}>{t('ads.paceProjected', { projected: fmtMoney(b.projectedMonth, o.currency), pct: Math.round(b.pacePct) })}</span>
        </div>
        <Progress value={Math.min(100, (b.spentMonthToDate / b.monthlyBudget) * 100)} className={warn ? '[&>div]:bg-amber-500' : ''} />
      </CardContent>
    </Card>
  )
}

function EntityTable({ rows, currency, onRow, sort, onSort, write }: {
  rows: MktAdEntity[]; currency: string; onRow?: (e: MktAdEntity) => void
  write?: { onToggle: (e: MktAdEntity) => void; onBudget: (e: MktAdEntity) => void }
  sort?: { key: 'spend' | 'cpa'; dir: 1 | -1 } | null; onSort?: (k: 'spend' | 'cpa') => void
}) {
  const t = marketingI18n.useT()
  const statusLabel = (s: string) => s === 'ACTIVE' ? t('ads.status.ACTIVE') : s === 'PAUSED' ? t('ads.status.PAUSED') : s
  const head = (k: 'spend' | 'cpa', label: string) => (
    <TableHead className="text-right">
      {onSort ? (
        <button type="button" className="inline-flex items-center gap-1" onClick={() => onSort(k)}>
          {label}{sort?.key === k ? (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-40" />}
        </button>
      ) : label}
    </TableHead>
  )
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('ads.col.name')}</TableHead><TableHead>{t('ads.col.status')}</TableHead><TableHead className="text-right">{t('ads.col.dailyBudget')}</TableHead>
          {head('spend', t('ads.kpi.spend'))}<TableHead className="text-right">{t('ads.kpi.results')}</TableHead>{head('cpa', t('ads.kpi.cpa'))}<TableHead className="text-right">{t('ads.kpi.ctr')}</TableHead>{write ? <TableHead className="text-right">{t('ads.col.actions')}</TableHead> : null}<TableHead className="w-8" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((e) => (
          <TableRow key={e.id} className={onRow ? 'cursor-pointer' : ''} onClick={() => onRow?.(e)}>
            <TableCell className="min-w-48 max-w-xs whitespace-normal font-medium">{e.name}</TableCell>
            <TableCell><Badge variant={e.status === 'ACTIVE' ? 'secondary' : 'outline'}>{statusLabel(e.status)}</Badge></TableCell>
            <TableCell className="text-right tabular-nums">{fmtMoney(e.dailyBudget, currency)}</TableCell>
            <TableCell className="text-right tabular-nums">{fmtMoney(e.kpis.spend, currency)}</TableCell>
            <TableCell className="text-right tabular-nums">{fmtInt(e.kpis.results)}</TableCell>
            <TableCell className="text-right tabular-nums">{fmtMoney(e.kpis.cpa, currency)}</TableCell>
            <TableCell className="text-right tabular-nums">{fmtPct(e.kpis.ctr)}</TableCell>
            {write ? (
              <TableCell className="text-right" onClick={(ev) => ev.stopPropagation()}>
                <div className="flex items-center justify-end gap-2">
                  {e.status === 'ACTIVE' || e.status === 'PAUSED' ? <Switch aria-label={t('ads.toggleOn')} checked={e.status === 'ACTIVE'} onCheckedChange={() => write.onToggle(e)} /> : null}
                  <Button variant="ghost" size="icon" className="size-8" aria-label={t('ads.editBudget')} title={t('ads.editBudget')} onClick={() => write.onBudget(e)}><Pencil className="size-4" /></Button>
                </div>
              </TableCell>
            ) : null}
            <TableCell><a href={e.adsManagerUrl} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()} aria-label={t('ads.rec.openManager')}><ExternalLink className="size-4" /></a></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Campaigns({ o, accountId, days, canWrite }: { o: MktAdsOverview; accountId: string; days: number; canWrite: boolean }) {
  const t = marketingI18n.useT()
  const create = useCreateOp(accountId)
  const [toggle, setToggle] = useState<MktAdEntity | null>(null)
  const [budget, setBudget] = useState<MktAdEntity | null>(null)
  const write = canWrite ? { onToggle: setToggle, onBudget: setBudget } : undefined
  const [sort, setSort] = useState<{ key: 'spend' | 'cpa'; dir: 1 | -1 } | null>({ key: 'spend', dir: -1 })
  const [sel, setSel] = useState<MktAdEntity | null>(null)
  const rows = useMemo(() => {
    const r = [...o.campaigns]
    if (sort) r.sort((a, b) => {
      const x = a.kpis[sort.key], y = b.kpis[sort.key]
      if (x === null && y === null) return 0
      if (x === null) return 1
      if (y === null) return -1
      return (x - y) * sort.dir
    })
    return r
  }, [o.campaigns, sort])
  const onSort = (key: 'spend' | 'cpa') => setSort((s) => (s?.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: -1 }))
  const adsets = useQuery({
    queryKey: ['mkt', 'adsets', accountId, days, sel?.externalId],
    queryFn: () => mktApi.adsets(accountId, days, sel!.externalId),
    enabled: !!sel,
  })
  return (
    <>
      <Card className="rounded-[14px] border bg-card shadow-xs">
        <CardHeader><CardTitle>{t('ads.campaignsTitle')}</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {rows.length === 0 ? <p className="text-sm text-muted-foreground">{t('ads.noCampaigns')}</p> : <EntityTable rows={rows} currency={o.currency} onRow={setSel} sort={sort} onSort={onSort} write={write} />}
        </CardContent>
      </Card>
      <Sheet open={!!sel} onOpenChange={(v) => { if (!v) setSel(null) }}>
        <SheetContent className="overflow-y-auto sm:max-w-3xl">
          <SheetHeader><SheetTitle>{t('ads.adsetsTitle')}</SheetTitle><SheetDescription>{sel?.name}</SheetDescription></SheetHeader>
          <div className="overflow-x-auto px-4 pb-4">
            {adsets.isPending ? <Skeleton className="h-40" /> : adsets.isError ? <ErrorCard error={adsets.error} onRetry={() => void adsets.refetch()} /> :
              adsets.data.length === 0 ? <p className="text-sm text-muted-foreground">{t('ads.noAdsets')}</p> : <EntityTable rows={adsets.data} currency={o.currency} write={write} />}
          </div>
        </SheetContent>
      </Sheet>
      <WriteConfirm open={!!toggle} onOpenChange={(v) => { if (!v) setToggle(null) }} pending={create.isPending}
        title={toggle?.status === 'ACTIVE' ? t('ads.confirm.pauseTitle') : t('ads.confirm.resumeTitle')}
        detail={toggle?.status === 'ACTIVE' ? t('ads.confirm.pauseDetail', { name: toggle.name }) : t('ads.confirm.resumeDetail', { name: toggle?.name ?? '' })}
        onConfirm={() => { const e = toggle; setToggle(null); if (e) create.mutate({ level: e.level, entityExternalId: e.externalId, kind: e.status === 'ACTIVE' ? 'pause' : 'resume', reason: '' }) }} />
      <BudgetDialog target={budget} currency={o.currency} pending={create.isPending} onClose={() => setBudget(null)}
        onSubmit={(n) => { const e = budget; setBudget(null); if (e) create.mutate({ level: e.level, entityExternalId: e.externalId, kind: 'budget', toBudget: n, reason: '' }) }} />
    </>
  )
}

function AdsBody({ account, days, accounts, setAccount, setDays }: {
  account: MktAdAccountFull; days: number; accounts: MktAdAccountFull[]; setAccount: (id: string) => void; setDays: (d: string) => void
}) {
  const t = marketingI18n.useT()
  const q = useAdsOverview(account.id, days)
  const [goals, setGoals] = useState(false)
  const o = q.data
  const budgets = useMemo(() => new Map((o?.campaigns ?? []).map((c) => [c.externalId, c.dailyBudget] as const)), [o])
  return (
    <>
    <Page>
      <PageTitle title={t('ads.title')} description={t('ads.description')}
        actions={
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
            <Select value={account.id} onValueChange={setAccount}>
              <SelectTrigger className="h-9 w-80 max-w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name} · {a.currency} · {a.canWrite ? t('ads.src.composio') : t('ads.src.rocket')}</SelectItem>)}</SelectContent>
            </Select>
            <ToggleGroup type="single" className="rounded-[10px] border bg-muted p-[3px]" value={String(days)} onValueChange={(v) => v && setDays(v)}>
              {DAYS.map((d) => <ToggleGroupItem key={d} value={d} className="h-8 rounded-[8px] px-3 data-[state=on]:bg-card data-[state=on]:shadow-xs">{t('common.daysCount', { n: d })}</ToggleGroupItem>)}
            </ToggleGroup>
            <Button variant="outline" className="h-9" onClick={() => setGoals(true)}><Target />{t('ads.goalsBtn')}</Button>
            <SyncButton />
          </div>
        } />
      <div className="space-y-4">
        {!account.targetCpa ? (
          <Card size="sm" className="rounded-[14px] border bg-card shadow-xs">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <div className="font-medium">{t('ads.cpaBannerTitle')}</div>
                {o?.kpis.cpa ? <div className="text-muted-foreground">{t('ads.cpaBannerSuggested', { amount: fmtMoney(o.kpis.cpa, account.currency), days })}</div> : null}
              </div>
              <Button className="h-9" onClick={() => setGoals(true)}>{t('ads.setGoalBtn')}</Button>
            </CardContent>
          </Card>
        ) : null}
        <AgentCard key={account.id} account={account} />
        <OpsQueue account={account} />
        <Recs account={account} budgets={budgets} />
        {q.isPending ? <PageSkeleton /> : q.isError ? <ErrorCard error={q.error} onRetry={() => void q.refetch()} /> : o ? (
          <>
            <Kpis o={o} targetCpa={account.targetCpa} />
            <DailyChart o={o} targetCpa={account.targetCpa} />
            <Pace o={o} />
            <Campaigns o={o} accountId={account.id} days={days} canWrite={account.canWrite} />
            <p className="text-xs text-muted-foreground">
              {o.closedThrough ? t('ads.closedThrough', { date: o.closedThrough }) : ''}{account.canWrite ? t('ads.writeNote') : t('ads.readOnlyNote')}
            </p>
          </>
        ) : null}
      </div>
    </Page>
      <GoalsDialog key={`${account.id}-${goals}`} account={account} suggested={o?.kpis.cpa ?? null} open={goals} onOpenChange={setGoals} />
    </>
  )
}

function NoSource() {
  const t = marketingI18n.useT()
  return (
    <Page>
      <PageTitle title={t('ads.title')} description={t('ads.description')} />
      <Card className="rounded-[14px] border bg-card shadow-xs">
        <CardContent className="flex flex-col items-start gap-3">
          <div className="font-medium">{t('ads.noSource.title')}</div>
          <p className="text-sm text-muted-foreground">{t('ads.noSource.desc')}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="h-9"><Link to="/connections">{t('ads.noSource.composio')}</Link></Button>
            <Button asChild variant="outline" className="h-9"><Link to="/brands?tab=channels">{t('ads.noSource.rocket')}</Link></Button>
          </div>
        </CardContent>
      </Card>
    </Page>
  )
}

export function AdsPage() {
  const t = marketingI18n.useT()
  const [params, setParams] = useSearchParams()
  const accounts = useAdAccounts()
  const days = DAYS.includes(params.get('days') ?? '') ? Number(params.get('days')) : 7
  const set = (k: string, v: string, def?: string) =>
    setParams((p) => { const n = new URLSearchParams(p); if (!v || v === def) n.delete(k); else n.set(k, v); return n }, { replace: true })
  if (accounts.isPending) return <PageSkeleton />
  if (accounts.isError) return <ErrorCard error={accounts.error} onRetry={() => void accounts.refetch()} />
  const { accounts: list, sources } = accounts.data
  if (!sources.rocket && !sources.composio) return <NoSource />
  if (list.length === 0) return (
    <Page>
      <PageTitle title={t('ads.title')} description={t('ads.description')} actions={<SyncButton />} />
      <Card className="rounded-[14px] border bg-card shadow-xs"><CardContent className="text-sm text-muted-foreground">{t('ads.noAccounts')}</CardContent></Card>
    </Page>
  )
  const account = list.find((a) => a.id === params.get('account')) ?? list[0]
  return <AdsBody account={account} days={days} accounts={list} setAccount={(id) => set('account', id)} setDays={(d) => set('days', d, '7')} />
}
