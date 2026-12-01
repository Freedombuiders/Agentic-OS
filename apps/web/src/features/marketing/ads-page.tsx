import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ExternalLink, Target } from 'lucide-react'
import { toast } from 'sonner'
import type { MktAdAccount, MktAdAction, MktAdEntity, MktAdKpis, MktAdRecommendation, MktAdsOverview } from '@aios/shared'
import { PageHeader } from '@/components/page-header'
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
import { ConnectionGate, ErrorCard, PageSkeleton, SyncButton } from './mkt-common'
import {
  fmtMoney, fmtNum, fmtPct, fmtInt, mktApi, useAdAccounts, useAdsOverview, useRecommendations,
} from './marketing-api'

const DAYS = ['7', '14', '30']
const ACTION_ORDER: Record<MktAdAction, number> = { off_now: 0, off: 1, up: 2, watch: 3 }
const ACTION_LABEL: Record<MktAdAction, { text: string; cls: string }> = {
  off_now: { text: 'Tắt ngay', cls: 'bg-destructive/15 text-destructive' },
  off: { text: 'Nên tắt', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' },
  up: { text: 'Tăng ngân sách', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' },
  watch: { text: 'Theo dõi', cls: 'bg-muted text-muted-foreground' },
}
const LEVEL = { campaign: 'Chiến dịch', adset: 'Nhóm quảng cáo' }
const GOOD = 'text-emerald-600 dark:text-emerald-400'
const BAD = 'text-destructive'

function GoalsDialog({ account, suggested, open, onOpenChange }: { account: MktAdAccount; suggested: number | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient()
  const [enabled, setEnabled] = useState(account.enabled)
  const [cpa, setCpa] = useState(account.targetCpa?.toString() ?? '')
  const [budget, setBudget] = useState(account.monthlyBudget?.toString() ?? '')
  const toNum = (s: string) => { const n = Number(s.replace(/[.,\s]/g, '')); return s.trim() && n > 0 ? n : null }
  const save = useMutation({
    mutationFn: () => mktApi.patchAdAccount(account.id, { enabled, targetCpa: toNum(cpa), monthlyBudget: toNum(budget) }),
    onSuccess: () => { toast.success('Đã lưu mục tiêu'); onOpenChange(false); void qc.invalidateQueries({ queryKey: ['mkt'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mục tiêu · {account.name}</DialogTitle>
          <DialogDescription>Tiền tệ: {account.currency}. CPA mục tiêu dùng để đề xuất tắt hoặc tăng ngân sách.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center justify-between"><Label htmlFor="g-en">Theo dõi tài khoản này</Label><Switch id="g-en" checked={enabled} onCheckedChange={setEnabled} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="g-cpa">CPA mục tiêu ({account.currency})</Label>
            <Input id="g-cpa" inputMode="decimal" value={cpa} onChange={(e) => setCpa(e.target.value)}
              placeholder={suggested !== null ? `Gợi ý: ${Math.round(suggested)}` : ''} />
            {!cpa && suggested !== null ? <p className="text-xs text-muted-foreground">Gợi ý theo CPA kỳ này: {fmtMoney(suggested, account.currency)}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-bud">Ngân sách tháng ({account.currency})</Label>
            <Input id="g-bud" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-9" onClick={() => onOpenChange(false)}>Huỷ</Button>
          <Button className="h-9" disabled={save.isPending} onClick={() => save.mutate()}>Lưu</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RecCard({ r, closed }: { r: MktAdRecommendation; closed?: boolean }) {
  const qc = useQueryClient()
  const act = useMutation({
    mutationFn: (a: 'done' | 'snooze' | 'reopen') => mktApi.actRecommendation(r.id, a),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['mkt', 'recs'] }),
    onError: (e: Error) => toast.error(e.message),
  })
  const a = ACTION_LABEL[r.action]
  return (
    <Card size="sm">
      <CardContent className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={a.cls}>{a.text}</Badge>
          <span className="font-medium">{r.entityName}</span>
          <span className="text-xs text-muted-foreground">{LEVEL[r.level]}</span>
          {closed ? <span className="text-xs text-muted-foreground">· {r.status === 'done' ? 'Đã xử lý' : 'Đang bỏ qua'}</span> : null}
        </div>
        <p className="text-sm text-muted-foreground">{r.reason}</p>
        <div className="flex flex-wrap gap-2">
          {closed ? (
            <Button variant="outline" className="h-9" disabled={act.isPending} onClick={() => act.mutate('reopen')}>Mở lại</Button>
          ) : (
            <>
              <Button asChild className="h-9"><a href={r.adsManagerUrl} target="_blank" rel="noreferrer"><ExternalLink />Mở Ads Manager</a></Button>
              <Button variant="outline" className="h-9" disabled={act.isPending} onClick={() => act.mutate('done')}>Đã xử lý</Button>
              <Button variant="ghost" className="h-9" disabled={act.isPending} onClick={() => act.mutate('snooze')}>Bỏ qua 24 giờ</Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function Recs({ accountId }: { accountId: string }) {
  const q = useRecommendations(accountId)
  const [showClosed, setShowClosed] = useState(false)
  if (q.isPending) return <Skeleton className="h-24" />
  if (q.isError) return <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
  const open = q.data.filter((r) => r.status === 'open').sort((a, b) => ACTION_ORDER[a.action] - ACTION_ORDER[b.action])
  const closed = q.data.filter((r) => r.status !== 'open')
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">Việc nên làm</h2>
      {open.length === 0 ? <Card size="sm"><CardContent className="text-sm text-muted-foreground">Không có việc gì cần làm với tài khoản này.</CardContent></Card> : open.map((r) => <RecCard key={r.id} r={r} />)}
      {closed.length > 0 ? (
        <div className="space-y-3">
          <button type="button" className="flex items-center gap-1 text-sm text-muted-foreground" onClick={() => setShowClosed((s) => !s)}>
            <ChevronDown className={`size-4 transition-transform ${showClosed ? '' : '-rotate-90'}`} />Đã xử lý / đang bỏ qua ({closed.length})
          </button>
          {showClosed ? closed.map((r) => <RecCard key={r.id} r={r} closed />) : null}
        </div>
      ) : null}
    </section>
  )
}

type KpiKey = 'spend' | 'results' | 'cpa' | 'ctr' | 'cpc' | 'cpm'
const KPI_DEF: { key: KpiKey; label: string; cost: boolean; neutral?: boolean }[] = [
  { key: 'spend', label: 'Chi tiêu', cost: false, neutral: true },
  { key: 'results', label: 'Kết quả', cost: false },
  { key: 'cpa', label: 'CPA', cost: true },
  { key: 'ctr', label: 'CTR', cost: false },
  { key: 'cpc', label: 'CPC', cost: true },
  { key: 'cpm', label: 'CPM', cost: true },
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
  const fmt = (k: KpiKey, v: number | null) =>
    k === 'results' ? fmtInt(v) : k === 'ctr' ? fmtPct(v) : fmtMoney(v, o.currency)
  const cpaTone = (v: number | null) => (v === null || targetCpa === null ? '' : v <= targetCpa ? GOOD : v > targetCpa * 1.5 ? BAD : 'text-amber-600')
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {KPI_DEF.map((d) => {
        const v = o.kpis[d.key as keyof MktAdKpis] as number | null
        return (
          <Card key={d.key} size="sm">
            <CardContent className="space-y-1">
              <div className="text-xs text-muted-foreground">{d.label}</div>
              <div className={`truncate text-xl font-semibold tabular-nums ${d.key === 'cpa' ? cpaTone(v) : ''}`}>{fmt(d.key, v)}</div>
              <Delta cur={v} prev={o.previous ? (o.previous[d.key as keyof MktAdKpis] as number | null) : null} cost={d.cost} neutral={d.neutral} />
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

const chartConfig = {
  spend: { label: 'Chi tiêu', color: 'var(--primary)' },
  cpa: { label: 'CPA', color: 'oklch(0.7 0.17 50)' },
} satisfies ChartConfig

function DailyChart({ o, targetCpa }: { o: MktAdsOverview; targetCpa: number | null }) {
  return (
    <Card>
      <CardHeader><CardTitle>Chi tiêu và CPA theo ngày</CardTitle></CardHeader>
      <CardContent>
        {o.daily.every((d) => d.spend === 0) ? (
          <p className="text-sm text-muted-foreground">Tài khoản không chi tiêu trong {o.daily.length} ngày này.</p>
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
  if (!o.budget) return null
  const b = o.budget
  const warn = b.pacePct > 110 || b.pacePct < 80
  return (
    <Card size="sm">
      <CardContent className="space-y-2">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <span>Ngân sách tháng: {fmtMoney(b.spentMonthToDate, o.currency)} / {fmtMoney(b.monthlyBudget, o.currency)}</span>
          <span className={warn ? 'text-amber-600' : 'text-muted-foreground'}>Dự kiến cuối tháng: {fmtMoney(b.projectedMonth, o.currency)} ({Math.round(b.pacePct)}% ngân sách)</span>
        </div>
        <Progress value={Math.min(100, (b.spentMonthToDate / b.monthlyBudget) * 100)} className={warn ? '[&>div]:bg-amber-500' : ''} />
      </CardContent>
    </Card>
  )
}

const STATUS_VI: Record<string, string> = { ACTIVE: 'Đang chạy', PAUSED: 'Tạm dừng' }

function EntityTable({ rows, currency, onRow, sort, onSort }: {
  rows: MktAdEntity[]; currency: string; onRow?: (e: MktAdEntity) => void
  sort?: { key: 'spend' | 'cpa'; dir: 1 | -1 } | null; onSort?: (k: 'spend' | 'cpa') => void
}) {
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
          <TableHead>Tên</TableHead><TableHead>Trạng thái</TableHead><TableHead className="text-right">Ngân sách/ngày</TableHead>
          {head('spend', 'Chi tiêu')}<TableHead className="text-right">Kết quả</TableHead>{head('cpa', 'CPA')}<TableHead className="text-right">CTR</TableHead><TableHead className="w-8" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((e) => (
          <TableRow key={e.id} className={onRow ? 'cursor-pointer' : ''} onClick={() => onRow?.(e)}>
            <TableCell className="min-w-48 max-w-xs whitespace-normal font-medium">{e.name}</TableCell>
            <TableCell><Badge variant={e.status === 'ACTIVE' ? 'secondary' : 'outline'}>{STATUS_VI[e.status] ?? e.status}</Badge></TableCell>
            <TableCell className="text-right tabular-nums">{fmtMoney(e.dailyBudget, currency)}</TableCell>
            <TableCell className="text-right tabular-nums">{fmtMoney(e.kpis.spend, currency)}</TableCell>
            <TableCell className="text-right tabular-nums">{fmtInt(e.kpis.results)}</TableCell>
            <TableCell className="text-right tabular-nums">{fmtMoney(e.kpis.cpa, currency)}</TableCell>
            <TableCell className="text-right tabular-nums">{fmtPct(e.kpis.ctr)}</TableCell>
            <TableCell><a href={e.adsManagerUrl} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()} aria-label="Mở Ads Manager"><ExternalLink className="size-4" /></a></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Campaigns({ o, accountId, days }: { o: MktAdsOverview; accountId: string; days: number }) {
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
      <Card>
        <CardHeader><CardTitle>Chiến dịch</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {rows.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có chiến dịch nào trong kỳ này.</p> : <EntityTable rows={rows} currency={o.currency} onRow={setSel} sort={sort} onSort={onSort} />}
        </CardContent>
      </Card>
      <Sheet open={!!sel} onOpenChange={(v) => { if (!v) setSel(null) }}>
        <SheetContent className="overflow-y-auto sm:max-w-3xl">
          <SheetHeader><SheetTitle>Nhóm quảng cáo</SheetTitle><SheetDescription>{sel?.name}</SheetDescription></SheetHeader>
          <div className="overflow-x-auto px-4 pb-4">
            {adsets.isPending ? <Skeleton className="h-40" /> : adsets.isError ? <ErrorCard error={adsets.error} onRetry={() => void adsets.refetch()} /> :
              adsets.data.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có nhóm quảng cáo nào.</p> : <EntityTable rows={adsets.data} currency={o.currency} />}
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

function AdsBody({ account, days, accounts, setAccount, setDays }: {
  account: MktAdAccount; days: number; accounts: MktAdAccount[]; setAccount: (id: string) => void; setDays: (d: string) => void
}) {
  const q = useAdsOverview(account.id, days)
  const [goals, setGoals] = useState(false)
  const o = q.data
  return (
    <>
      <PageHeader title="Quảng cáo" description="Số liệu Facebook Ads và việc nên làm."
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Select value={account.id} onValueChange={setAccount}>
              <SelectTrigger className="h-9 w-56"><SelectValue /></SelectTrigger>
              <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name} · {a.currency}</SelectItem>)}</SelectContent>
            </Select>
            <ToggleGroup type="single" variant="outline" value={String(days)} onValueChange={(v) => v && setDays(v)}>
              {DAYS.map((d) => <ToggleGroupItem key={d} value={d} className="h-9 px-3">{d} ngày</ToggleGroupItem>)}
            </ToggleGroup>
            <Button variant="outline" className="h-9" onClick={() => setGoals(true)}><Target />Mục tiêu</Button>
            <SyncButton />
          </div>
        } />
      <div className="space-y-4 p-6">
        {!account.targetCpa ? (
          <Card size="sm">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <div className="font-medium">Đặt CPA mục tiêu để bật đề xuất tắt/tăng ngân sách</div>
                {o?.kpis.cpa ? <div className="text-muted-foreground">Gợi ý: {fmtMoney(o.kpis.cpa, account.currency)} (CPA {days} ngày qua)</div> : null}
              </div>
              <Button className="h-9" onClick={() => setGoals(true)}>Đặt mục tiêu</Button>
            </CardContent>
          </Card>
        ) : null}
        <Recs accountId={account.id} />
        {q.isPending ? <PageSkeleton /> : q.isError ? <ErrorCard error={q.error} onRetry={() => void q.refetch()} /> : o ? (
          <>
            <Kpis o={o} targetCpa={account.targetCpa} />
            <DailyChart o={o} targetCpa={account.targetCpa} />
            <Pace o={o} />
            <Campaigns o={o} accountId={account.id} days={days} />
            <p className="text-xs text-muted-foreground">
              {o.closedThrough ? `Số liệu chốt đến ${o.closedThrough}. ` : ''}Quảng cáo chỉ đọc: thao tác trong Ads Manager rồi bấm Đã xử lý.
            </p>
          </>
        ) : null}
      </div>
      <GoalsDialog key={`${account.id}-${goals}`} account={account} suggested={o?.kpis.cpa ?? null} open={goals} onOpenChange={setGoals} />
    </>
  )
}

export function AdsPage() {
  const [params, setParams] = useSearchParams()
  const accounts = useAdAccounts()
  const days = DAYS.includes(params.get('days') ?? '') ? Number(params.get('days')) : 7
  const set = (k: string, v: string, def?: string) =>
    setParams((p) => { const n = new URLSearchParams(p); if (!v || v === def) n.delete(k); else n.set(k, v); return n }, { replace: true })
  return (
    <ConnectionGate header={<PageHeader title="Quảng cáo" description="Số liệu Facebook Ads và việc nên làm." />}>
      {accounts.isPending ? <PageSkeleton /> : accounts.isError ? <ErrorCard error={accounts.error} onRetry={() => void accounts.refetch()} /> : accounts.data.length === 0 ? (
        <>
          <PageHeader title="Quảng cáo" actions={<SyncButton />} />
          <Card className="mx-6 mt-6 max-w-xl"><CardContent className="text-sm text-muted-foreground">Chưa có tài khoản quảng cáo nào. Bấm Đồng bộ để lấy từ Rocket AI.</CardContent></Card>
        </>
      ) : (() => {
        const list = accounts.data
        const account = list.find((a) => a.id === params.get('account')) ?? list.find((a) => a.enabled) ?? list[0]
        return <AdsBody account={account} days={days} accounts={list} setAccount={(id) => set('account', id)} setDays={(d) => set('days', d, '7')} />
      })()}
    </ConnectionGate>
  )
}
