import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Link2, ListPlus, Loader2, Play, SlidersHorizontal } from 'lucide-react'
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
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { errMsg as msg } from './analysis-common'
import { CloneVideoDialog, useCloneTasks } from './clone-video'
import { dreamApi, fmtTime, studioApi, useLatestRun } from './dream-api'
import { useDreamNav } from './dream-nav'
import { useResearchNiches } from './niches'
import { KaneVideoActions } from '@/features/kane/video-actions'
import { VideoBulkBar } from '@/features/kane/video-bulk-bar'
import { VideoCard } from './video-card'
import { useVideoFilter } from './videos-filter'
import { DateFilterButton, FilterPanel, isRecentDateFilter } from './videos-filters'

const SORTS = [
  ['ratio', 'videos.sort.ratio'],
  ['views', 'videos.sort.views'],
  ['newest', 'videos.sort.newest'],
  ['likes', 'videos.sort.likes'],
  ['engagement', 'videos.sort.engagement'],
] as const


/** `platform` trong bộ lọc là chuỗi cách nhau bằng dấu phẩy (bộ lọc cũ chỉ có một giá trị vẫn đọc được). */
const parsePlatforms = (p: string | undefined): string[] => (p ? p.split(',').map((x) => x.trim()).filter(Boolean) : [])


export function VideosTab({ kane = false }: { kane?: boolean } = {}) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const nav = useDreamNav()
  const nicheScope = useResearchNiches()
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
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const addPicks = useMutation({
    mutationFn: () => studioApi.clonePicksAction({ ids: [...picked].slice(0, 100), action: 'add' }),
    onSuccess: (r) => {
      toast.success(t('picks.addedToast', { count: r.changed }))
      setPicked(new Set())
      void qc.invalidateQueries({ queryKey: ['dream', 'clone-picks'] })
    },
    onError: (e) => toast.error(msg(e, locale)),
  })

  const channels = useQuery({ queryKey: ['dream', 'channels'], queryFn: studioApi.channels })
  const groups = useQuery({ queryKey: ['dream', 'groups'], queryFn: studioApi.groups })
  const saved = useQuery({ queryKey: ['dream', 'filters'], queryFn: studioApi.filters })
  const videos = useQuery({
    queryKey: ['dream', 'videos', filter, nicheScope.nicheId, nicheScope.nicheIds],
    queryFn: () => studioApi.searchVideos({ limit: 200, ...filter, nicheId: nicheScope.nicheId, nicheIds: nicheScope.nicheIds }),
    refetchInterval: (q) => (q.state.data?.some((v) => v.analysisStatus === 'queued' || v.analysisStatus === 'running') ? 3000 : false),
  })
  const run = useLatestRun()
  const scan = useMutation({
    mutationFn: dreamApi.scanNow,
    onSuccess: (r) => { toast.success(r.alreadyRunning ? t('channels.scanAlreadyRunning') : t('channels.scanStarted')); void qc.invalidateQueries({ queryKey: ['dream', 'run'] }) },
    onError: (e) => toast.error(msg(e, locale)),
  })
  const addVideo = useMutation({
    mutationFn: () => studioApi.addVideo(link.trim(), analyzeNow),
    onSuccess: (v) => {
      setLink(''); setLinkOpen(false)
      toast.success(analyzeNow ? t('videos.addedAnalyzingToast') : t('videos.addedToast'))
      void qc.invalidateQueries({ queryKey: ['dream', 'videos'] })
      nav.openAnalysis(v.id)
    },
    onError: (e) => toast.error(msg(e, locale)),
  })
  const analyze = useMutation({
    mutationFn: (id: string) => { setBusyId(id); return studioApi.analyze(id) },
    onSuccess: (_a, id) => { void qc.invalidateQueries({ queryKey: ['dream', 'videos'] }); nav.openAnalysis(id) },
    onError: (e) => toast.error(msg(e, locale)),
    onSettled: () => setBusyId(null),
  })
  const saveFilter = useMutation({
    mutationFn: () => studioApi.saveFilter(saveName.trim(), filter),
    onSuccess: () => { setSaveOpen(false); setSaveName(''); toast.success(t('videos.filterSavedToast')); void qc.invalidateQueries({ queryKey: ['dream', 'filters'] }) },
    onError: (e) => toast.error(msg(e, locale)),
  })
  const delFilter = useMutation({
    mutationFn: (id: number) => studioApi.deleteFilter(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dream', 'filters'] }),
    onError: (e) => toast.error(msg(e, locale)),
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
        <Button onClick={() => setLinkOpen(true)}><Link2 /> {t('videos.pasteLinkBtn')}</Button>
        <Button variant="outline" className="hidden lg:inline-flex" aria-pressed={showFilters} onClick={() => setShowFilters((s) => !s)}><SlidersHorizontal /> {t('videos.filtersBtn')}</Button>
        <Button variant="outline" className="lg:hidden" onClick={() => setSheetOpen(true)}><SlidersHorizontal /> {t('videos.filtersBtn')}</Button>
        <Select value={filter.sort ?? 'ratio'} onValueChange={(v) => patch({ sort: v as DreamVideoFilter['sort'] })}>
          <SelectTrigger className="w-44" aria-label={t('ideas.sortAria')}><span className="text-muted-foreground">{t('videos.sortPrefix')}</span><SelectValue /></SelectTrigger>
          <SelectContent>{SORTS.map(([k, key]) => <SelectItem key={k} value={k}>{t(key)}</SelectItem>)}</SelectContent>
        </Select>
        <DateFilterButton filter={filter} onChange={patch} />
        <div role="group" aria-label={t('videos.length.aria')} className="flex overflow-hidden rounded-[10px] border bg-muted p-[3px]">
          {([[undefined, 'videos.length.all'], ['vertical', 'videos.length.short'], ['horizontal', 'videos.length.long']] as const).map(([k, key]) => (
            <button key={key} type="button" aria-pressed={filter.format === k} onClick={() => patch({ format: k })} className={cn('h-8 rounded-[8px] px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring', filter.format === k ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground')}>
              {t(key)}
            </button>
          ))}
        </div>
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
          <a href={studioApi.exportCsvUrl({ ...filter, nicheId: nicheScope.nicheId, nicheIds: nicheScope.nicheIds })} download><Download /> {t('videos.exportCsv')}</a>
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            {!r ? t('channels.noScans') : running ? t('videos.scanning', { done: r.channelsDone, total: r.channelsTotal }) : t('videos.lastScan', { time: fmtTime(r.finishedAt ?? r.startedAt, locale) })}
          </span>
          <Button variant="outline" onClick={() => scan.mutate()} disabled={running || scan.isPending}>
            {running ? <Loader2 className="animate-spin" /> : <Play />} {t('channels.scanNow')}
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-6">
        {showFilters ? <aside className="-mx-1 hidden w-[260px] shrink-0 overflow-y-auto overscroll-contain px-1 pb-6 lg:block">{panel}</aside> : null}
        <div className="-mx-1 min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-6">
          {videos.isLoading ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-72" />)}</div>
          ) : videos.isError ? (
            <p className="text-sm text-destructive">{t('videos.loadError', { msg: msg(videos.error, locale) })}</p>
          ) : noChannels && list?.length === 0 ? (
            <div className="space-y-3 rounded-[14px] border bg-card py-12 text-center text-sm text-muted-foreground">
              <p className="font-medium text-foreground">{t('videos.noChannelsTitle')}</p>
              <p>{t('videos.noChannelsDesc')}</p>
              <Button onClick={() => nav.goTab('channels')}>{t('videos.goChannelsBtn')}</Button>
            </div>
          ) : list && list.length === 0 ? (
            <div className="space-y-3 rounded-[14px] border bg-card py-12 text-center text-sm text-muted-foreground">
              <p className="font-medium text-foreground">{t('videos.emptyFilteredTitle')}</p>
              <p>{t('videos.emptyFilteredDesc')}</p>
              <div className="flex flex-wrap justify-center gap-2">
                {filter.minRatio && filter.minRatio > 0 && isRecentDateFilter(filter) ? (
                  <Button variant="outline" onClick={() => patch({ minRatio: undefined, sort: !filter.sort || filter.sort === 'ratio' ? 'newest' : filter.sort })}>
                    {t('videos.date.showNewBtn')}
                  </Button>
                ) : null}
                <Button variant="outline" onClick={() => patch({ minRatio: 0, days: 0, postedFrom: undefined, postedTo: undefined })}>{t('videos.loosenBtn')}</Button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span>{t('videos.count', { count: list?.length ?? 0 })}</span>
                {filter.minRatio && filter.minRatio > 0 && isRecentDateFilter(filter) ? (
                  <span className="inline-flex items-center gap-1.5 text-xs">
                    · {t('videos.date.unscoredHint', { ratio: filter.minRatio })}
                    <button
                      type="button"
                      className="font-medium text-primary underline-offset-2 hover:underline"
                      onClick={() => patch({ minRatio: undefined, sort: !filter.sort || filter.sort === 'ratio' ? 'newest' : filter.sort })}
                    >
                      {t('videos.date.showNewBtn')}
                    </button>
                  </span>
                ) : null}
              </div>
              <div className="grid grid-cols-2 items-start gap-4 md:grid-cols-3 xl:grid-cols-4">
                {list?.map((v) => (
                  <VideoCard key={v.id} v={v} busy={busyId === v.id} onOpen={() => nav.openAnalysis(v.id)} onAnalyze={() => analyze.mutate(v.id)} cloneTask={cloneTasks.get(v.id)} onClone={() => setCloneVideo(v)} extra={kane ? <KaneVideoActions v={v} /> : undefined} selected={picked.has(v.id)} onToggle={() => toggle(v.id)} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {kane && picked.size ? <VideoBulkBar ids={[...picked]} onClear={() => setPicked(new Set())} /> : null}
      {!kane && picked.size ? (
        <div className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit items-center gap-2 rounded-full border bg-background px-3 py-2 shadow-lg">
          <Button size="sm" onClick={() => addPicks.mutate()} disabled={addPicks.isPending}>
            {addPicks.isPending ? <Loader2 className="animate-spin" /> : <ListPlus />} {t('picks.addToList', { count: picked.size })}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>{t('picks.clearSelection')}</Button>
        </div>
      ) : null}

      <CloneVideoDialog video={cloneVideo} open={!!cloneVideo} onOpenChange={(o) => { if (!o) setCloneVideo(null) }} />

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="left" className="w-80 overflow-y-auto p-4">
          <SheetHeader className="p-0"><SheetTitle>{t('videos.filtersBtn')}</SheetTitle></SheetHeader>
          {panel}
        </SheetContent>
      </Sheet>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent>
          <form onSubmit={(e) => { e.preventDefault(); if (link.trim()) addVideo.mutate() }} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('videos.pasteLinkBtn')}</DialogTitle>
              <DialogDescription>{t('videos.linkDialogDesc')}</DialogDescription>
            </DialogHeader>
            <Input autoFocus aria-label={t('videos.linkAria')} placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} />
            <label className="flex items-center gap-2 text-sm"><Switch checked={analyzeNow} onCheckedChange={setAnalyzeNow} /> {t('videos.analyzeNow')}</label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLinkOpen(false)}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={!link.trim() || addVideo.isPending}>{addVideo.isPending ? <Loader2 className="animate-spin" /> : null} {t('videos.addVideoBtn')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <form onSubmit={(e) => { e.preventDefault(); if (saveName.trim()) saveFilter.mutate() }} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('filters.saveBtn')}</DialogTitle>
              <DialogDescription>{t('videos.saveFilterDesc')}</DialogDescription>
            </DialogHeader>
            <Input autoFocus aria-label={t('videos.filterNameAria')} placeholder={t('videos.filterNamePlaceholder')} value={saveName} onChange={(e) => setSaveName(e.target.value)} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSaveOpen(false)}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={!saveName.trim() || saveFilter.isPending}>{t('common.save')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
