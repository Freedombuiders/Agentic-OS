import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Link2, Loader2, Play, SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamVideoFilter, DreamVideoFull } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { PlatformChips, PLATFORM_ORDER } from '@/components/platform-chips'
import { CloneVideoDialog, useCloneTasks } from './clone-video'
import { dreamApi, fmtTime, studioApi, useLatestRun } from './dream-api'
import { useDreamNav } from './dream-nav'
import { KaneVideoActions } from '@/features/kane/video-actions'
import { VideoCard } from './video-card'
import { useVideoFilter } from './videos-filter'
import { FilterPanel } from './videos-filters'

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra.')
const SORTS = [['ratio', 'Hệ số ×'], ['views', 'Lượt xem'], ['newest', 'Mới nhất'], ['likes', 'Lượt thích'], ['engagement', 'Tương tác']] as const


/** `platform` trong bộ lọc là chuỗi cách nhau bằng dấu phẩy (bộ lọc cũ chỉ có một giá trị vẫn đọc được). */
const parsePlatforms = (p: string | undefined): string[] => (p ? p.split(',').map((x) => x.trim()).filter(Boolean) : [])


export function VideosTab({ kane = false }: { kane?: boolean } = {}) {
  const qc = useQueryClient()
  const nav = useDreamNav()
  const { filter, setFilter, patchFilter } = useVideoFilter()
  const [showFilters, setShowFilters] = useState(true)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [link, setLink] = useState('')
  const [analyzeNow, setAnalyzeNow] = useState(true)
  const [saveOpen, setSaveOpen] = useState(false)
  const [saveName, setSaveName] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [cloneVideo, setCloneVideo] = useState<DreamVideoFull | null>(null)
  const cloneTasks = useCloneTasks()

  const channels = useQuery({ queryKey: ['dream', 'channels'], queryFn: studioApi.channels })
  const groups = useQuery({ queryKey: ['dream', 'groups'], queryFn: studioApi.groups })
  const saved = useQuery({ queryKey: ['dream', 'filters'], queryFn: studioApi.filters })
  const videos = useQuery({
    queryKey: ['dream', 'videos', filter],
    queryFn: () => studioApi.searchVideos({ limit: 200, ...filter }),
    refetchInterval: (q) => (q.state.data?.some((v) => v.analysisStatus === 'queued' || v.analysisStatus === 'running') ? 3000 : false),
  })
  const run = useLatestRun()
  const scan = useMutation({
    mutationFn: dreamApi.scanNow,
    onSuccess: (r) => { toast.success(r.alreadyRunning ? 'Đang có một lượt quét chạy.' : 'Bắt đầu quét.'); void qc.invalidateQueries({ queryKey: ['dream', 'run'] }) },
    onError: (e) => toast.error(msg(e)),
  })
  const addVideo = useMutation({
    mutationFn: () => studioApi.addVideo(link.trim(), analyzeNow),
    onSuccess: (v) => {
      setLink(''); setLinkOpen(false)
      toast.success(analyzeNow ? 'Đã thêm video, đang phân tích.' : 'Đã thêm video.')
      void qc.invalidateQueries({ queryKey: ['dream', 'videos'] })
      nav.openAnalysis(v.id)
    },
    onError: (e) => toast.error(msg(e)),
  })
  const analyze = useMutation({
    mutationFn: (id: string) => { setBusyId(id); return studioApi.analyze(id) },
    onSuccess: (_a, id) => { void qc.invalidateQueries({ queryKey: ['dream', 'videos'] }); nav.openAnalysis(id) },
    onError: (e) => toast.error(msg(e)),
    onSettled: () => setBusyId(null),
  })
  const saveFilter = useMutation({
    mutationFn: () => studioApi.saveFilter(saveName.trim(), filter),
    onSuccess: () => { setSaveOpen(false); setSaveName(''); toast.success('Đã lưu bộ lọc.'); void qc.invalidateQueries({ queryKey: ['dream', 'filters'] }) },
    onError: (e) => toast.error(msg(e)),
  })
  const delFilter = useMutation({
    mutationFn: (id: number) => studioApi.deleteFilter(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dream', 'filters'] }),
    onError: (e) => toast.error(msg(e)),
  })

  const patch = patchFilter
  const r = run.data
  const running = r?.status === 'running'
  const list = videos.data
  const noChannels = channels.data !== undefined && channels.data.filter((c) => c.id !== '_manual').length === 0
  const panel = (
    <FilterPanel
      filter={filter}
      onChange={patch}
      channels={channels.data ?? []}
      groups={groups.data ?? []}
      saved={saved.data ?? []}
      onApplySaved={(s) => { setFilter(s.filter); setSheetOpen(false) }}
      onDeleteSaved={(s) => delFilter.mutate(s.id)}
      onClear={() => setFilter({ sort: filter.sort ?? 'ratio' })}
      onSave={() => setSaveOpen(true)}
    />
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button onClick={() => setLinkOpen(true)}><Link2 /> Dán link video</Button>
        <Button variant="outline" className="hidden lg:inline-flex" aria-pressed={showFilters} onClick={() => setShowFilters((s) => !s)}><SlidersHorizontal /> Bộ lọc</Button>
        <Button variant="outline" className="lg:hidden" onClick={() => setSheetOpen(true)}><SlidersHorizontal /> Bộ lọc</Button>
        <Select value={filter.sort ?? 'ratio'} onValueChange={(v) => patch({ sort: v as DreamVideoFilter['sort'] })}>
          <SelectTrigger className="w-44" aria-label="Sắp xếp"><span className="text-muted-foreground">Sắp xếp:</span><SelectValue /></SelectTrigger>
          <SelectContent>{SORTS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
        </Select>
        <PlatformChips
          value={parsePlatforms(filter.platform)}
          onToggle={(p) => patchFilter((cur) => {
            const v = parsePlatforms(cur.platform)
            const ps = v.includes(p) ? v.filter((x) => x !== p) : PLATFORM_ORDER.filter((x) => x === p || v.includes(x))
            return { platform: (ps.length ? ps.join(',') : undefined) as DreamVideoFilter['platform'] }
          })}
          onChange={(ps) => patch({ platform: (ps.length ? ps.join(',') : undefined) as DreamVideoFilter['platform'] })}
        />
        <Button variant="outline" asChild>
          <a href={studioApi.exportCsvUrl(filter)} download><Download /> Xuất CSV</a>
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            {!r ? 'Chưa có lượt quét nào.' : running ? `Đang quét: ${r.channelsDone}/${r.channelsTotal} kênh` : `Quét gần nhất ${fmtTime(r.finishedAt ?? r.startedAt)}`}
          </span>
          <Button variant="outline" onClick={() => scan.mutate()} disabled={running || scan.isPending}>
            {running ? <Loader2 className="animate-spin" /> : <Play />} Quét ngay
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-6">
        {showFilters ? <aside className="-mx-1 hidden w-[260px] shrink-0 overflow-y-auto overscroll-contain px-1 pb-6 lg:block">{panel}</aside> : null}
        <div className="-mx-1 min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-6">
          {videos.isLoading ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-72" />)}</div>
          ) : videos.isError ? (
            <p className="text-sm text-destructive">Không tải được video: {msg(videos.error)}</p>
          ) : noChannels && list?.length === 0 ? (
            <div className="space-y-3 rounded-lg border py-12 text-center text-sm text-muted-foreground">
              <p className="font-medium text-foreground">Chưa có kênh nào để lấy video.</p>
              <p>Thêm vài kênh mẫu rồi quét, hoặc dán thẳng link một video.</p>
              <Button onClick={() => nav.goTab('channels')}>Sang tab Kênh theo dõi</Button>
            </div>
          ) : list && list.length === 0 ? (
            <div className="space-y-3 rounded-lg border py-12 text-center text-sm text-muted-foreground">
              <p className="font-medium text-foreground">Không có video nào khớp bộ lọc.</p>
              <p>Thử nới bộ lọc để thấy nhiều video hơn.</p>
              <Button variant="outline" onClick={() => patch({ minRatio: 0, days: 0 })}>Nới bộ lọc</Button>
            </div>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted-foreground">{list?.length} video</p>
              <div className="grid grid-cols-2 items-start gap-4 md:grid-cols-3 xl:grid-cols-4">
                {list?.map((v) => (
                  <VideoCard key={v.id} v={v} busy={busyId === v.id} onOpen={() => nav.openAnalysis(v.id)} onAnalyze={() => analyze.mutate(v.id)} cloneTask={cloneTasks.get(v.id)} onClone={() => setCloneVideo(v)} extra={kane ? <KaneVideoActions v={v} /> : undefined} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <CloneVideoDialog video={cloneVideo} open={!!cloneVideo} onOpenChange={(o) => { if (!o) setCloneVideo(null) }} />

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="left" className="w-80 overflow-y-auto p-4">
          <SheetHeader className="p-0"><SheetTitle>Bộ lọc</SheetTitle></SheetHeader>
          {panel}
        </SheetContent>
      </Sheet>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent>
          <form onSubmit={(e) => { e.preventDefault(); if (link.trim()) addVideo.mutate() }} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Dán link video</DialogTitle>
              <DialogDescription>Thêm một video lẻ (YouTube, TikTok, Instagram…) để xem và phân tích.</DialogDescription>
            </DialogHeader>
            <Input autoFocus aria-label="Link video" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} />
            <label className="flex items-center gap-2 text-sm"><Switch checked={analyzeNow} onCheckedChange={setAnalyzeNow} /> Phân tích ngay</label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLinkOpen(false)}>Huỷ</Button>
              <Button type="submit" disabled={!link.trim() || addVideo.isPending}>{addVideo.isPending ? <Loader2 className="animate-spin" /> : null} Thêm video</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <form onSubmit={(e) => { e.preventDefault(); if (saveName.trim()) saveFilter.mutate() }} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Lưu bộ lọc</DialogTitle>
              <DialogDescription>Đặt tên để áp lại bộ lọc này chỉ bằng một lần bấm.</DialogDescription>
            </DialogHeader>
            <Input autoFocus aria-label="Tên bộ lọc" placeholder="Ví dụ: Video dọc nổi trong tuần" value={saveName} onChange={(e) => setSaveName(e.target.value)} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSaveOpen(false)}>Huỷ</Button>
              <Button type="submit" disabled={!saveName.trim() || saveFilter.isPending}>Lưu</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
