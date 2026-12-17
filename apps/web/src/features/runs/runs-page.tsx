import { MetricTile, dailyCounts } from '@/components/metric-tile'
import { Activity, CircleCheck, CircleAlert, Hourglass } from 'lucide-react'
import { DateFilter, useDateFilter } from '@/components/date-filter'
import { QuickFilter } from '@/components/quick-filter'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ChevronRight, Search } from 'lucide-react'
import type { AgentTaskStatus } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { workspaceI18n } from '@/i18n/workspace'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { StatusDot, card, runTitle, statusLabel, timeAgo, useRuns } from './run-utils'

export function RunsPage() {
  const nav = useNavigate()
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') ?? 'all'
  const [q, setQ] = useState('')
  const [bot, setBot] = useState('')
  const runs = useRuns()
  const tasks = runs.data?.tasks ?? []

  const filters: { key: string; label: string; status?: AgentTaskStatus }[] = [
    { key: 'all', label: t('runs.filter.all') },
    { key: 'sent', label: t('runs.filter.sent'), status: 'sent' },
    { key: 'needs_approval', label: t('runs.filter.needs_approval'), status: 'needs_approval' },
    { key: 'done', label: t('runs.filter.done'), status: 'done' },
    { key: 'error', label: t('runs.filter.error'), status: 'error' },
  ]

  const today = new Date().toDateString()
  const count = (s: AgentTaskStatus) => tasks.filter((item) => item.status === s).length
  const doneToday = tasks.filter((item) => item.status === 'done' && new Date(item.updatedAt.includes('T') ? item.updatedAt : item.updatedAt.replace(' ', 'T') + 'Z').toDateString() === today).length
  const bots = useMemo(() => [...new Set(tasks.map((item) => item.botName).filter(Boolean))].sort(), [tasks])
  const dates = useDateFilter()
  const shown = tasks.filter(
    (item) =>
      dates.matches(item.createdAt) && (status === 'all' || item.status === status) &&
      (!bot || item.botName === bot) &&
      (!q.trim() || `${runTitle(item, locale)} ${runTitle(item, 'en')} ${item.botName} ${item.subjectId}`.toLowerCase().includes(q.trim().toLowerCase())),
  )
  const setStatus = (k: string) => setSp(k === 'all' ? {} : { status: k }, { replace: true })

  const history = (status: AgentTaskStatus) => dailyCounts(tasks.filter(item => item.status === status)
    .map(item => status === 'done' ? item.updatedAt : item.createdAt))
  const historyLabel = locale === 'vi' ? 'Theo ngày tạo · 7 ngày' : 'Created · 7 days'
  const tiles = [
    { label: t('runs.tile.running'), value: count('sent'), color: 'blue', icon: Activity, points: history('sent') },
    { label: t('runs.tile.waiting'), value: count('needs_approval'), color: 'amber', icon: Hourglass, points: history('needs_approval') },
    { label: t('runs.tile.doneToday'), value: doneToday, color: 'green', icon: CircleCheck, points: history('done'),
      seriesLabel: locale === 'vi' ? 'Đã xong theo ngày cập nhật · 7 ngày' : 'Completed by update date · 7 days' },
    { label: t('runs.tile.failed'), value: count('error'), color: 'red', icon: CircleAlert, points: history('error') },
  ] as const

  return (
    <Page>
      <PageTitle title={t('runs.title')} description={t('runs.description')} />
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {tiles.map(tile => <MetricTile key={tile.label} seriesLabel={historyLabel} {...tile} loading={runs.isLoading} />)}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-0.5 rounded-[9px] border bg-muted p-[2px]">
          {filters.map((f) => (
            <button key={f.key} type="button" onClick={() => setStatus(f.key)}
              className={cn('h-7 rounded-[6px] px-3 text-[12.5px] font-medium text-muted-foreground', status === f.key && 'bg-card text-foreground shadow-xs')}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('runs.searchPlaceholder')} className="h-8 bg-card pl-8 text-[13px]" />
        </div>
        <QuickFilter compact value={bot} onChange={setBot} emptyLabel={t("runs.allBots")}
          options={bots.map(b => ({ value: b, label: b }))} />
      </div>

      <DateFilter range={dates.range} onChange={dates.setRange} />
      <section className={cn(card, 'overflow-hidden')}>
        {runs.isLoading ? (
          <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : runs.isError ? (
          <p className="p-8 text-center text-sm text-destructive">{t('runs.loadError')}</p>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center gap-1 px-6 py-14 text-center">
            <b className="text-[15px] font-semibold">{tasks.length === 0 ? t('runs.emptyTitle') : t('runs.noMatchTitle')}</b>
            <span className="text-sm text-muted-foreground">{tasks.length === 0 ? t('runs.emptyDesc') : t('runs.noMatchDesc')}</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b bg-inner text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">{t('runs.col.status')}</th><th className="px-2 py-2.5 font-medium">{t('runs.col.run')}</th><th className="px-2 py-2.5 font-medium">{t('runs.col.bot')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('runs.col.started')}</th><th className="px-2 py-2.5 font-medium">{t('runs.col.updated')}</th><th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => (
                  <tr key={item.id} onClick={() => nav(`/runs/${item.id}`)} className="cursor-pointer border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3"><span className="inline-flex items-center gap-2 whitespace-nowrap"><StatusDot status={item.status} />{statusLabel(item.status, locale)}</span></td>
                    <td className="max-w-[320px] px-2 py-3"><Link to={`/runs/${item.id}`} className="line-clamp-1 font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{runTitle(item, locale)}</Link></td>
                    <td className="px-2 py-3 text-muted-foreground">{item.botName || '–'}</td>
                    <td className="px-2 py-3 whitespace-nowrap text-muted-foreground">{timeAgo(item.createdAt, locale)}</td>
                    <td className="px-2 py-3 whitespace-nowrap text-muted-foreground">{timeAgo(item.updatedAt, locale)}</td>
                    <td className="pr-3"><ChevronRight className="size-4 text-muted-foreground" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Page>
  )
}
