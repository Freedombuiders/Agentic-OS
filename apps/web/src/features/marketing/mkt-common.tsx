import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Loader2, RefreshCw, Unplug } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useConnection, useMktSync, fmtClock } from './marketing-api'

export function SyncButton({ label = 'Đồng bộ' }: { label?: string }) {
  const { running, start, lastOk, insights } = useMktSync()
  const off = insights ? insights.pages.filter((p) => !p.connected).length : 0
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5">
      <span className="flex flex-col items-end text-xs leading-snug text-muted-foreground">
        <span>{running ? 'Đang đồng bộ…' : lastOk ? `Cập nhật lúc ${fmtClock(lastOk)}` : 'Chưa đồng bộ'}</span>
        {insights ? <span>{insights.lastOkAt ? `Số đo: cập nhật ${fmtClock(insights.lastOkAt)}` : 'Số đo: chưa có'}</span> : null}
        {off > 0 ? <Link to="/settings?tab=integrations" className="text-amber-700 underline-offset-2 hover:underline dark:text-amber-400">{off} Page chưa nối Composio — chưa có số đo</Link> : null}
      </span>
      <Button variant="outline" className="h-9" disabled={running} onClick={() => start(undefined)}>
        {running ? <Loader2 className="animate-spin" /> : <RefreshCw />}
        {label}
      </Button>
    </div>
  )
}

export function NotConnected() {
  return (
    <Card className="mx-4 mt-4 max-w-xl lg:mx-6">
      <CardContent className="flex flex-col items-start gap-3">
        <div className="flex items-center gap-2 font-medium"><Unplug className="size-4" />Chưa kết nối Rocket AI</div>
        <p className="text-sm text-muted-foreground">Dán token Rocket AI để lấy kênh, bài đăng và số liệu quảng cáo.</p>
        <Button asChild className="h-9"><Link to="/marketing/channels">Kết nối</Link></Button>
      </CardContent>
    </Card>
  )
}

export function ErrorCard({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Card className="mx-4 mt-4 max-w-xl border-destructive/40 lg:mx-6">
      <CardContent className="flex flex-col items-start gap-3">
        <p className="text-sm text-destructive">{error instanceof Error ? error.message : 'Có lỗi xảy ra.'}</p>
        <Button variant="outline" className="h-9" onClick={onRetry}>Thử lại</Button>
      </CardContent>
    </Card>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-4 p-4 lg:px-6">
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
