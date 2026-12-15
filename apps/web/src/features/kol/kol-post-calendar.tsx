import { useEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Film } from 'lucide-react'
import type { VlGraph, VlPost, VlVideo } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { PlatformChip } from '@/features/channels/channel-ui'
import { videoFileUrl } from '@/features/studio/videos/videos-api'
import { kolI18n } from '@/i18n/kol'
import { intlLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const vietnamDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
const dayKey = (date: Date) => date.toISOString().slice(0, 10)
type Entry = { video: VlVideo; posts: VlPost[] }

export function KolPostCalendar({ graph, videos }: { graph: VlGraph; videos: VlVideo[] }) {
  const t = kolI18n.useT()
  const locale = intlLocale()
  const [today, setToday] = useState(() => vietnamDay.format(new Date()))
  useEffect(() => {
    const timer = window.setInterval(() => setToday(vietnamDay.format(new Date())), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const byId = new Map(videos.map(v => [v.id, v]))
  const days = new Map<string, Map<string, Entry>>()
  for (const post of graph.posts) {
    const video = byId.get(post.videoId)
    if (!video) continue
    const date = Date.parse(post.postedAt ?? '')
    const key = Number.isFinite(date) ? vietnamDay.format(date) : 'unknown'
    const group = days.get(key) ?? new Map<string, Entry>()
    const entry = group.get(video.id) ?? { video, posts: [] }
    entry.posts.push(post)
    group.set(video.id, entry)
    days.set(key, group)
  }

  const [month, setMonth] = useState(() => {
    const latest = [...days.keys()].filter(key => key !== 'unknown').sort().at(-1)
    return (latest ?? today).slice(0, 7)
  })
  const [selected, setSelected] = useState<string | null>(null)
  const start = new Date(month + '-01T00:00:00Z')
  const at = (day: number, shift = 0) => new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + shift, day))
  const offset = (start.getUTCDay() + 6) % 7
  const monthLength = at(0, 1).getUTCDate()
  const cells = Math.ceil((offset + monthLength) / 7) * 7
  const label = (key: string) => key === 'unknown' ? t('kv.unknown') :
    new Date(key).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' })
  const names = new Map(graph.kols.map(k => [k.id, k.name]))
  const channels = new Map(graph.channels.map(c => [c.id, c]))
  const hasPosts = [...days.keys()].some(key => key.startsWith(month))

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><CalendarDays className="size-4" />{t('kv.calendar')}</h2>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="outline" onClick={() => setMonth(today.slice(0, 7))}>{t('kv.today')}</Button>
          <Button size="icon-sm" variant="ghost" aria-label={t('kv.prev')} onClick={() => setMonth(dayKey(at(0)).slice(0, 7))}><ChevronLeft /></Button>
          <span aria-live="polite" className="min-w-28 text-center text-sm font-medium first-letter:uppercase">
            {start.toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })}
          </span>
          <Button size="icon-sm" variant="ghost" aria-label={t('kv.next')} onClick={() => setMonth(dayKey(at(1, 1)).slice(0, 7))}><ChevronRight /></Button>
        </div>
      </div>
      {!hasPosts && <p className="px-4 pb-3 text-sm text-muted-foreground">{t('kv.emptyMonth')}</p>}
      <div className="grid grid-cols-7 gap-px border-t bg-border text-xs">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="bg-muted py-2 text-center font-medium text-muted-foreground">
            {at(1 - offset + i).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' })}
          </div>
        ))}
        {Array.from({ length: cells }, (_, i) => {
          const date = at(i + 1 - offset)
          const key = dayKey(date)
          if (!key.startsWith(month)) return <div key={key} className="bg-muted" />
          const entries = [...(days.get(key)?.values() ?? [])]
          return (
            <button key={key} type="button" disabled={!entries.length} onClick={() => setSelected(key)}
              aria-label={label(key) + ' · ' + t('kv.videoCount', { n: entries.length })}
              className="flex min-h-16 flex-col items-center gap-1 bg-card p-1 enabled:cursor-pointer enabled:hover:bg-accent sm:min-h-24 sm:items-start sm:p-1.5">
              <span className={cn('grid size-6 place-items-center rounded-full font-medium', today === key && 'bg-primary text-primary-foreground')}>{date.getUTCDate()}</span>
              {entries.length > 0 && <span className="rounded-md bg-tint px-1.5 py-0.5 font-semibold text-tint-foreground sm:hidden">{entries.length}</span>}
              {entries.slice(0, 2).map(({ video }) => (
                <span key={video.id} className="hidden w-full truncate rounded-md bg-tint px-1.5 py-1 text-left text-tint-foreground sm:block">
                  <Film className="mr-1 inline size-3" />{video.title || t('kv.untitled')}
                </span>
              ))}
              {entries.length > 2 && <span className="hidden px-1 text-muted-foreground sm:block">+{entries.length - 2}</span>}
            </button>
          )
        })}
      </div>
      {days.has('unknown') && <Button variant="link" className="self-start" onClick={() => setSelected('unknown')}>{t('kv.unknown')} ({days.get('unknown')?.size})</Button>}
      <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null) }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
          <DialogTitle>{selected && label(selected)}</DialogTitle>
          {[...(days.get(selected ?? '')?.values() ?? [])].map(({ video, posts }) => (
            <div key={video.id} className="space-y-2 border-t pt-3">
              <h3 className="font-medium break-words">{video.title || t('kv.untitled')}</h3>
              <p className="text-xs text-muted-foreground">{video.kols.map(k => names.get(k.id)).filter(Boolean).join(', ')}</p>
              {video.hasFile && <video controls preload="metadata" playsInline src={videoFileUrl(video.id)} className="max-h-64 w-full rounded-lg bg-black" />}
              {posts.map(post => {
                const channel = channels.get(post.channelId)
                return (
                  <a key={post.id} href={post.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-primary hover:underline">
                    <PlatformChip platform={channel?.platform ?? 'other'} />
                    <span className="truncate">{channel?.name ?? post.url}</span><ExternalLink className="size-3 shrink-0" />
                  </a>
                )
              })}
            </div>
          ))}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
