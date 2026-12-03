import { useQuery } from '@tanstack/react-query'
import { AppWindow } from 'lucide-react'
import { toast } from 'sonner'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { botCityI18n } from '@/i18n/bot-city'

interface FrameInfo {
  running: boolean
  frameUrl: string | null
  reason?: string
}

/** Nhúng giao diện GenBot desktop qua frame proxy loopback của apps/server (xem KE-HOACH.md P1.4). */
export function GenbotWorkspacePage() {
  const t = botCityI18n.useT()
  // ?bot=<id GenBot> mở thẳng chat của bot đó trong khung nhúng (deep link ?bot= của GenBot UI).
  const [params] = useSearchParams()
  const botId = params.get('bot')
  const thread = params.get('thread')
  const [opening, setOpening] = useState(false)
  const openApp = async () => {
    setOpening(true)
    try {
      await api<{ ok: boolean }>('/genbot/open', { method: 'POST' })
      toast.success(t('genbot.openingToast'), { description: t('genbot.openingDesc') })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('genbot.openError'))
    } finally {
      setOpening(false)
    }
  }
  const { data, isLoading } = useQuery({
    queryKey: ['genbot-frame'],
    queryFn: () => api<FrameInfo>('/genbot/frame'),
    refetchInterval: (q) => (q.state.data?.running ? false : 3000),
  })

  const sep = data?.frameUrl?.includes('?') ? '&' : '?'
  const frameSrc = !data?.frameUrl
    ? ''
    : botId && thread
      ? `${data.frameUrl}${sep}thread=${encodeURIComponent(thread)}&bot=${encodeURIComponent(botId)}&genbot-bot=${encodeURIComponent(botId)}`
      : botId
        ? `${data.frameUrl}${sep}bot=${encodeURIComponent(botId)}&genbot-bot=${encodeURIComponent(botId)}`
        : data.frameUrl

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 pt-2.5 pb-2.5">
      {/* Bỏ tiêu đề và dải thẻ bot: GenBot đã có danh sách bot riêng, để khung chat chiếm trọn màn. */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 lg:px-5">
      {isLoading ? (
        <Skeleton className="min-h-0 flex-1 rounded-[14px]" />
      ) : data?.running && data.frameUrl ? (
        <iframe
          key={frameSrc}
          title="GenBot"
          src={frameSrc}
          className="min-h-[24rem] flex-1 rounded-[14px] border bg-card md:min-h-0"
          allow="clipboard-read; clipboard-write; microphone"
        />
      ) : (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>{t('genbot.notOpenTitle')}</CardTitle>
            <CardDescription>{data?.reason ?? t('genbot.notOpenDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <Button onClick={() => void openApp()} disabled={opening}>
              <AppWindow /> {opening ? t('genbot.openingBtn') : t('genbot.openBtn')}
            </Button>
            <span>{t('genbot.retrying')}</span>
          </CardContent>
        </Card>
      )}
      </div>
    </div>
  )
}
