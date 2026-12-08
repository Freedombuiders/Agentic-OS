// [BW] Tab "Video thành phẩm" trong Video Studio: video đội bot đã làm xong (đọc từ Thư viện, data/videos/**/meta.json),
// gom theo nhóm concept, cùng kiểu thẻ với mẫu video. Rê chuột xem trước, bấm mở trình phát + hồ sơ video.
import { useMemo, useState } from 'react'
import { Play } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { media, useLibrary, type LibraryItem } from '@/features/bluewind-studio/real/api'
import { Detail } from '@/features/bluewind-studio/pages/Library'
import { Preview } from './thumb'
import '@/features/bluewind-studio/studio.css'

const OTHER = 'Khác'
const groupOf = (v: LibraryItem) => v.conceptGroup ?? OTHER
const secs = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}p${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)}s`)
const STATUS: Record<NonNullable<LibraryItem['status']>, string> = { 'cho-duyet': 'Chờ duyệt', 'da-duyet': 'Đã duyệt', 'da-dang': 'Đã đăng' }

export function useFinishedCount() {
  return useLibrary().data?.items.length ?? 0
}

function VideoCard({ v, onClick }: { v: LibraryItem; onClick: () => void }) {
  const [play, setPlay] = useState(false)
  const qcBad = /chưa đạt/i.test(v.qc ?? '')
  return (
    <button type="button" onClick={onClick} onMouseEnter={() => setPlay(true)} onMouseLeave={() => setPlay(false)} onFocus={() => setPlay(true)} onBlur={() => setPlay(false)}
      className="group relative flex flex-col overflow-hidden rounded-[14px] border bg-card text-left shadow-xs transition hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring">
      <div className="relative aspect-[9/16] w-full bg-muted">
        <Preview src={media(v.poster) ?? ''} video={media(v.fileNosub ?? v.file) ?? null} name={v.title} play={play} className="size-full" />
        {!play ? (
          <span className="absolute bottom-2 left-2 flex size-6 items-center justify-center rounded-full bg-black/55 text-white"><Play className="size-3 fill-current" /></span>
        ) : null}
        {v.durationS ? <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white">{secs(v.durationS)}</span> : null}
        {v.color ? <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white">{v.color}</span> : null}
      </div>
      <div className="space-y-1.5 p-2.5">
        <p className="line-clamp-1 text-sm font-medium">{v.title}</p>
        {v.concept ? <p className="line-clamp-2 text-xs text-muted-foreground">{v.concept}</p> : null}
        <div className="flex flex-wrap items-center gap-1.5">
          {v.status ? <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">{STATUS[v.status]}</Badge> : null}
          {v.qc ? <Badge variant="outline" className={cn('px-1.5 py-0 text-[10px]', qcBad ? 'text-amber-600' : 'text-emerald-600')}>{qcBad ? 'QC chưa đạt' : 'QC đạt'}</Badge> : null}
        </div>
      </div>
    </button>
  )
}

export function FinishedVideos({ matchesSearch }: { matchesSearch: (video: LibraryItem) => boolean }) {
  const lib = useLibrary()
  const items = lib.data?.items ?? []
  const [group, setGroup] = useState('all')
  const [open, setOpen] = useState<LibraryItem | null>(null)
  const groups = useMemo(() => {
    const m = new Map<string, LibraryItem[]>()
    for (const v of items) m.set(groupOf(v), [...(m.get(groupOf(v)) ?? []), v])
    return [...m.entries()].sort((a, b) => (a[0] === OTHER ? 1 : b[0] === OTHER ? -1 : b[1].length - a[1].length || a[0].localeCompare(b[0])))
  }, [items])
  const shown = groups
    .filter(([g]) => group === 'all' || g === group)
    .map(([g, vids]) => ({ name: g, videos: vids.filter(matchesSearch) }))
    .filter(({ videos }) => videos.length > 0)

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant={group === 'all' ? 'secondary' : 'outline'} aria-pressed={group === 'all'} onClick={() => setGroup('all')}>Tất cả {items.length}</Button>
        {groups.map(([g, vids]) => (
          <Button key={g} size="sm" variant={group === g ? 'secondary' : 'outline'} aria-pressed={group === g} onClick={() => setGroup(g)}>{g} {vids.length}</Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">Video German Trainer đội bot đã làm xong, xếp theo concept. Rê chuột để xem trước, bấm để xem video, video gốc của đối thủ, đội làm, credit và QC.</p>
      <div className="space-y-7 pb-4">
        {lib.isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="aspect-[9/18]" />)}</div>
        ) : lib.isError ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Không tải được thư viện: {(lib.error as Error).message}</p>
        ) : !items.length ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Chưa có video thành phẩm nào.</p>
        ) : !shown.length ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Không tìm thấy video phù hợp.</p>
        ) : shown.map(({ name: g, videos: vids }) => (
          <section key={g}>
            <div className="mb-2.5 flex items-baseline gap-2">
              <h3 className="text-base font-semibold">{g}</h3>
              <span className="text-xs text-muted-foreground">{vids.length} video · {secs(vids.reduce((s, v) => s + (v.durationS ?? 0), 0))}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
              {vids.map((v) => <VideoCard key={v.id} v={v} onClick={() => setOpen(v)} />)}
            </div>
          </section>
        ))}
      </div>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="bw-studio w-[920px] max-w-[95vw] overflow-hidden p-0 sm:max-w-[920px]">
          <DialogTitle className="sr-only">{open?.title}</DialogTitle>
          {open ? <Detail v={open} vi /> : null}
        </DialogContent>
      </Dialog>
    </>
  )
}
