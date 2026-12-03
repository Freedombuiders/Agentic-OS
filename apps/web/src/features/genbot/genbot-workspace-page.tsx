import { useQuery } from '@tanstack/react-query'
import { AppWindow, ExternalLink, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'

interface FrameInfo {
  running: boolean
  frameUrl: string | null
  reason?: string
}

/** Nhúng giao diện GenBot desktop qua frame proxy loopback của apps/server (xem KE-HOACH.md P1.4). */
export function GenbotWorkspacePage() {
  const [rev, setRev] = useState(0)
  // ?bot=<id GenBot> mở thẳng chat của bot đó trong khung nhúng (deep link ?bot= của GenBot UI).
  const [params] = useSearchParams()
  const botId = params.get('bot')
  const thread = params.get('thread')
  const [opening, setOpening] = useState(false)
  const openApp = async () => {
    setOpening(true)
    try {
      await api<{ ok: boolean }>('/genbot/open', { method: 'POST' })
      toast.success('Đang mở app GenBot…', { description: 'Khung nhúng tự tải khi GenBot sẵn sàng.' })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không mở được app GenBot')
    } finally {
      setOpening(false)
    }
  }
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['genbot-frame'],
    queryFn: () => api<FrameInfo>('/genbot/frame'),
    refetchInterval: (q) => (q.state.data?.running ? false : 3000),
  })

  const sep = data?.frameUrl?.includes('?') ? '&' : '?'
  const frameSrc = !data?.frameUrl
    ? ''
    : botId && thread
      ? `${data.frameUrl}${sep}thread=${encodeURIComponent(thread)}&bot=${encodeURIComponent(botId)}`
      : botId
        ? `${data.frameUrl}${sep}bot=${encodeURIComponent(botId)}`
        : data.frameUrl

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          GenBot chạy ngay trong Founder Agentic OS. Tạo bot, bật Bot API, xem luồng chạy mà không phải đổi cửa sổ.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { setRev((r) => r + 1); void refetch() }} disabled={isFetching}>
            <RefreshCw /> Tải lại
          </Button>
          {data?.frameUrl ? (
            <Button variant="outline" size="sm" asChild>
              <a href={data.frameUrl} target="_blank" rel="noreferrer"><ExternalLink /> Mở tab riêng</a>
            </Button>
          ) : null}
        </div>
      </div>
      {isLoading ? (
        <Skeleton className="min-h-0 flex-1 rounded-xl" />
      ) : data?.running && data.frameUrl ? (
        <iframe
          key={`${rev}|${frameSrc}`}
          title="GenBot"
          src={frameSrc}
          className="min-h-[24rem] flex-1 rounded-xl border bg-background md:min-h-0"
          allow="clipboard-read; clipboard-write; microphone"
        />
      ) : (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>GenBot chưa mở</CardTitle>
            <CardDescription>{data?.reason ?? 'Mở app GenBot trên máy này. Khung nhúng tự tải khi GenBot sẵn sàng.'}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <Button onClick={() => void openApp()} disabled={opening}>
              <AppWindow /> {opening ? 'Đang mở…' : 'Mở app GenBot'}
            </Button>
            <span>Đang thử lại mỗi 3 giây…</span>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
