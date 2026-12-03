import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Loader2, RefreshCw, Unplug } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { marketingI18n } from '@/i18n/marketing'
import { useConnection, useMktSync, fmtClock } from './marketing-api'

export function SyncButton({ label }: { label?: string }) {
  const t = marketingI18n.useT()
  const { running, start, lastOk, insights } = useMktSync()
  const off = insights ? insights.pages.filter((p) => !p.connected).length : 0
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5">
      <span className="flex flex-col items-end text-xs leading-snug text-muted-foreground">
        <span>{running ? t('sync.running') : lastOk ? t('sync.updatedAt', { time: fmtClock(lastOk) }) : t('sync.notSynced')}</span>
        {insights ? <span>{insights.lastOkAt ? t('sync.metricsUpdated', { time: fmtClock(insights.lastOkAt) }) : t('sync.metricsNone')}</span> : null}
        {off > 0 ? <Link to="/settings?tab=integrations" className="text-amber-700 underline-offset-2 hover:underline dark:text-amber-400">{t(off > 1 ? 'sync.pagesUnlinkedMany' : 'sync.pagesUnlinkedOne', { n: off })}</Link> : null}
      </span>
      <Button variant="outline" className="h-9" disabled={running} onClick={() => start(undefined)}>
        {running ? <Loader2 className="animate-spin" /> : <RefreshCw />}
        {label ?? t('sync.label')}
      </Button>
    </div>
  )
}

export function NotConnected() {
  const t = marketingI18n.useT()
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardContent className="flex flex-col items-start gap-3">
        <div className="flex items-center gap-2 font-medium"><Unplug className="size-4" />{t('sync.notConnectedTitle')}</div>
        <p className="text-sm text-muted-foreground">{t('sync.notConnectedDesc')}</p>
        <Button asChild className="h-9"><Link to="/marketing/channels">{t('sync.connectBtn')}</Link></Button>
      </CardContent>
    </Card>
  )
}

export function ErrorCard({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = marketingI18n.useT()
  return (
    <Card className="rounded-[14px] border-destructive/40 shadow-xs">
      <CardContent className="flex flex-col items-start gap-3">
        <p className="text-sm text-destructive">{error instanceof Error ? error.message : t('common.somethingWrong')}</p>
        <Button variant="outline" className="h-9" onClick={onRetry}>{t('common.tryAgain')}</Button>
      </CardContent>
    </Card>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-4 px-4 pt-[30px] lg:px-8">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      <Skeleton className="h-64" />
    </div>
  )
}

/** Cổng chung: chưa kết nối thì hiện thẻ kết nối, lỗi thì thẻ lỗi. */
/** header: hiện khi chưa kết nối hoặc lỗi, để trang không mất tiêu đề. */
export function ConnectionGate({ children, header }: { children: ReactNode; header?: ReactNode }) {
  const c = useConnection()
  if (c.isPending) return <PageSkeleton />
  if (c.isError) return <>{header}<ErrorCard error={c.error} onRetry={() => void c.refetch()} /></>
  if (!c.data.connected) return <>{header}<NotConnected /></>
  return <>{children}</>
}

export function PlatformAvatar({ url, name, size = 'size-6' }: { url: string | null; name: string; size?: string }) {
  return url ? (
    <img src={url} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-medium`}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  )
}
