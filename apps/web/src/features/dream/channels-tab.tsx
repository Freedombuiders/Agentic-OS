import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Play, Plus, Trash2, Video } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import type { BulkAddResult, DreamChannelFull, DreamChannelSize, DreamSchedule } from '@aios/shared'
import { DREAM_CHANNEL_SIZES } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { PlatformIcon, type SocialPlatform } from '@/components/social-icons'
import { PlatformChips, PLATFORM_ORDER } from '@/components/platform-chips'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { errMsg as msg } from './analysis-common'
import { dreamApi, fmtTime, fmtViews, PLATFORM_LABEL, studioApi, useLatestRun } from './dream-api'
import { channelFilterParam } from './videos-filter'
import { useDreamNav } from './dream-nav'
import { inResearchScope, NicheCell, NicheSelect, useResearchNiches } from './niches'

function ScheduleCard() {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const sched = useQuery({ queryKey: ['dream', 'schedule'], queryFn: dreamApi.schedule })
  const run = useLatestRun()
  const save = useMutation({
    mutationFn: (s: DreamSchedule) => dreamApi.saveSchedule(s),
    onSuccess: (r) => { qc.setQueryData(['dream', 'schedule'], r.schedule); toast.success(t('channels.schedSavedToast')) },
    onError: (e) => toast.error(msg(e, locale)),
  })
  const scan = useMutation({
    mutationFn: dreamApi.scanNow,
    onSuccess: (r) => {
      toast.success(r.alreadyRunning ? t('channels.scanAlreadyRunning') : t('channels.scanStarted'))
      void qc.invalidateQueries({ queryKey: ['dream', 'run'] })
    },
    onError: (e) => toast.error(msg(e, locale)),
  })
  const s = sched.data
  const r = run.data
  const running = r?.status === 'running'
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader>
        <CardTitle>{t('channels.schedTitle')}</CardTitle>
        <CardDescription>{t('channels.schedDesc')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
        <label className="flex items-center gap-2">
          <Switch checked={s?.enabled ?? false} disabled={!s || save.isPending} onCheckedChange={(v) => s && save.mutate({ ...s, enabled: v })} />
          {t('channels.autoScan')}
        </label>
        <label className="flex items-center gap-2">
          {t('channels.scanTime')}
          <Input
            key={s?.time}
            type="time"
            className="w-28"
            defaultValue={s?.time ?? '06:30'}
            disabled={!s}
            onBlur={(e) => s && e.target.value && e.target.value !== s.time && save.mutate({ ...s, time: e.target.value })}
          />
        </label>
        <Button onClick={() => scan.mutate()} disabled={running || scan.isPending}>
          {running ? <Loader2 className="animate-spin" /> : <Play />} {t('channels.scanNow')}
        </Button>
        <span className="text-muted-foreground">
          {!r
            ? t('channels.noScans')
            : running
              ? t('channels.scanningProgress', { done: r.channelsDone, total: r.channelsTotal, videos: r.videosSeen })
              : t('channels.lastRun', {
                  time: fmtTime(r.finishedAt ?? r.startedAt, locale),
                  ok: r.channelsOk,
                  total: r.channelsTotal,
                  videos: r.videosSeen,
                  suffix: r.status === 'error' ? t('channels.statusError') : r.status === 'partial' ? t('channels.statusPartial') : '',
                })}
        </span>
      </CardContent>
    </Card>
  )
}

const MAX_CHANNELS = 100
const SIZE_KEY = {
  small: 'channels.size.small',
  medium: 'channels.size.medium',
  large: 'channels.size.large',
  huge: 'channels.size.huge',
} as const satisfies Record<DreamChannelSize, keyof typeof dreamI18n.messages>
const NO_GROUP = '__none'
const sizeOf = (f: number | null): DreamChannelSize | null => {
  if (f === null) return null
  return (Object.keys(DREAM_CHANNEL_SIZES) as DreamChannelSize[]).find((k) => f >= DREAM_CHANNEL_SIZES[k].min && f < DREAM_CHANNEL_SIZES[k].max) ?? null
}

function PlatformSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = dreamI18n.useT()
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-36" aria-label={t('channels.handlePlatformAria')}><SelectValue /></SelectTrigger>
      <SelectContent>
        {(['youtube', 'tiktok', 'facebook', 'linkedin', 'instagram'] as const).map((p) => (
          <SelectItem key={p} value={p}><PlatformIcon platform={p} colored />{PLATFORM_LABEL[p]}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function AddChannelDialog({ open, onOpenChange, groups, niche }: { open: boolean; onOpenChange: (o: boolean) => void; groups: string[]; niche: string }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const [input, setInput] = useState('')
  const [platform, setPlatform] = useState('youtube')
  const [text, setText] = useState('')
  const [bulkPlatform, setBulkPlatform] = useState('youtube')
  const [group, setGroup] = useState('')
  const [nicheId, setNicheId] = useState(niche === 'none' ? '' : niche)
  const [result, setResult] = useState<BulkAddResult | null>(null)
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['dream', 'channels'] }); void qc.invalidateQueries({ queryKey: ['dream', 'groups'] }) }
  const bare = /^@[\w.-]+$/.test(input.trim())
  const add = useMutation({
    mutationFn: async () => {
      const r = await dreamApi.addChannel(input.trim(), bare ? platform : undefined)
      if (nicheId && nicheId !== 'none') await studioApi.patchChannel(r.channel.id, { nicheId })
      return r
    },
    onSuccess: ({ channel }) => {
      setInput('')
      if (channel.scannable) {
        // kênh mới: quét ngay 3 tháng gần nhất để xem luôn
        void dreamApi.scanNow([channel.id]).then(() => qc.invalidateQueries({ queryKey: ['dream', 'run'] }))
        toast.success(t('channels.scanNewToast', { name: channel.name }))
      } else toast.success(t('channels.savedUnscannableToast', { name: channel.name }))
      refresh(); onOpenChange(false)
    },
    onError: (e) => toast.error(msg(e, locale)),
  })
  const bulk = useMutation({
    mutationFn: () => studioApi.bulkAddChannels(text, { platform: bulkPlatform as 'youtube', group: group.trim() || undefined, nicheId: nicheId && nicheId !== 'none' ? nicheId : undefined }),
    onSuccess: (r) => {
      setResult(r)
      if (r.added.length) {
        setText(''); refresh()
        void dreamApi.scanNow(r.added.map((a) => a.channelId)).then(() => qc.invalidateQueries({ queryKey: ['dream', 'run'] }))
        toast.success(t('channels.scanNewBulkToast', { count: r.added.length }))
      }
    },
    onError: (e) => toast.error(msg(e, locale)),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setResult(null) }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('channels.addTitle')}</DialogTitle>
          <DialogDescription>{t('channels.addDesc')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t('niche.addTo')}</span>
          <NicheSelect value={nicheId} onChange={setNicheId} className="w-56" />
        </div>
        <Tabs defaultValue="one">
          <TabsList><TabsTrigger value="one">{t('channels.tabOne')}</TabsTrigger><TabsTrigger value="many">{t('channels.tabMany')}</TabsTrigger></TabsList>
          <TabsContent value="one" className="mt-3">
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (input.trim()) add.mutate() }}>
              <Input className="min-w-56 flex-1" aria-label={t('channels.linkAria')} placeholder={t('channels.linkPlaceholder')} value={input} onChange={(e) => setInput(e.target.value)} />
              {bare ? <PlatformSelect value={platform} onChange={setPlatform} /> : null}
              <Button type="submit" disabled={!input.trim() || add.isPending}>{add.isPending ? <Loader2 className="animate-spin" /> : null} {t('common.add')}</Button>
            </form>
          </TabsContent>
          <TabsContent value="many" className="mt-3 space-y-3">
            <Textarea rows={6} aria-label={t('channels.manyAria')} placeholder={t('channels.manyPlaceholder')} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">{t('channels.bareHandleLabel')}</span>
              <PlatformSelect value={bulkPlatform} onChange={setBulkPlatform} />
              {groups.length > 0 ? <>
                <Input className="min-w-40 flex-1" list="dream-group-suggest" aria-label={t('channels.groupAria')} placeholder={t('channels.groupPlaceholder')} value={group} onChange={(e) => setGroup(e.target.value)} />
                <datalist id="dream-group-suggest">{groups.map((g) => <option key={g} value={g} />)}</datalist>
              </> : null}
            </div>
            <Button disabled={!text.trim() || bulk.isPending} onClick={() => bulk.mutate()}>{bulk.isPending ? <Loader2 className="animate-spin" /> : null} {t('channels.addAll')}</Button>
            {result ? (
              <div className="space-y-1 rounded-[10px] border bg-inner p-3 text-sm">
                <p className="font-medium">{t('channels.bulkSummary', { added: result.added.length, failed: result.failed.length ? t('channels.bulkFailed', { count: result.failed.length }) : '' })}</p>
                {result.failed.map((f) => <p key={f.input} className="break-all text-destructive">{f.input}: {f.error}</p>)}
              </div>
            ) : null}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

function GroupCell({ c, groups }: { c: DreamChannelFull; groups: string[] }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [fresh, setFresh] = useState('')
  const patch = useMutation({
    mutationFn: (group: string | null) => studioApi.patchChannel(c.id, { group }),
    onSuccess: () => { setOpen(false); setFresh(''); void qc.invalidateQueries({ queryKey: ['dream', 'channels'] }); void qc.invalidateQueries({ queryKey: ['dream', 'groups'] }) },
    onError: (e) => toast.error(msg(e, locale)),
  })
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 font-normal" aria-label={t('channels.changeGroupAria', { name: c.name })}>{c.group ?? <span className="text-muted-foreground">{t('channels.noGroup')}</span>}</Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 space-y-2 p-2" align="start">
        <div className="max-h-48 space-y-0.5 overflow-y-auto">
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => patch.mutate(null)}>{!c.group ? <Check /> : null} {t('channels.noGroup')}</Button>
          {groups.map((g) => <Button key={g} variant="ghost" size="sm" className="w-full justify-start" onClick={() => patch.mutate(g)}>{c.group === g ? <Check /> : null} {g}</Button>)}
        </div>
        <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); if (fresh.trim()) patch.mutate(fresh.trim()) }}>
          <Input aria-label={t('channels.newGroupAria')} placeholder={t('channels.newGroupPlaceholder')} value={fresh} onChange={(e) => setFresh(e.target.value)} />
          <Button type="submit" size="icon" aria-label={t('channels.createGroupAria')} disabled={!fresh.trim() || patch.isPending}><Plus /></Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}

function ChannelRow({ c, groups, onDelete, onVideos }: { c: DreamChannelFull; groups: string[]; onDelete: () => void; onVideos: () => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const toggle = useMutation({
    mutationFn: (v: boolean) => studioApi.patchChannel(c.id, { enabled: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dream', 'channels'] }),
    onError: (e) => toast.error(msg(e, locale)),
  })
  return (
    <TableRow>
      <TableCell className="max-w-64">
        <a href={c.url} target="_blank" rel="noreferrer" className="block truncate font-medium hover:underline">{c.name}</a>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary"><PlatformIcon platform={c.platform} colored />{PLATFORM_LABEL[c.platform]}</Badge><span className="truncate">{c.handle}</span>
        </div>
        {c.lastError ? <p className="truncate text-xs text-destructive" title={c.lastError}>{c.lastError}</p> : null}
      </TableCell>
      <TableCell className="text-right">{fmtViews(c.followers, locale)}</TableCell>
      <TableCell><NicheCell c={c} /></TableCell>
      {groups.length > 0 ? <TableCell><GroupCell c={c} groups={groups} /></TableCell> : null}
      <TableCell className="text-right">{c.videoCount}</TableCell>
      <TableCell className="text-right text-muted-foreground">{c.medianViews !== null ? fmtViews(c.medianViews, locale) : '—'}</TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">{fmtTime(c.lastScanAt, locale)}</TableCell>
      <TableCell><Switch aria-label={t('channels.followAria', { name: c.name })} checked={c.enabled} disabled={!c.scannable || toggle.isPending} onCheckedChange={(v) => toggle.mutate(v)} /></TableCell>
      <TableCell className="whitespace-nowrap text-right">
        <Button variant="outline" size="sm" onClick={onVideos}><Video /> {t('channels.viewVideos')}</Button>
        <Button variant="ghost" size="icon" aria-label={t('channels.deleteAria', { name: c.name })} onClick={onDelete}><Trash2 /></Button>
      </TableCell>
    </TableRow>
  )
}

export function ChannelsTab() {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const [, setParams] = useSearchParams()
  const nav = useDreamNav()
  const nicheScope = useResearchNiches()
  const [addOpen, setAddOpen] = useState(false)
  const [toDelete, setToDelete] = useState<DreamChannelFull | null>(null)
  const [groupFilter, setGroupFilter] = useState('__all')
  const [sizeFilter, setSizeFilter] = useState('__all')
  const [platforms, setPlatforms] = useState<SocialPlatform[]>([])
  const channels = useQuery({ queryKey: ['dream', 'channels'], queryFn: studioApi.channels })
  const groups = useQuery({ queryKey: ['dream', 'groups'], queryFn: studioApi.groups })
  const del = useMutation({
    mutationFn: (id: string) => dreamApi.deleteChannel(id),
    onSuccess: () => { setToDelete(null); toast.success(t('channels.deletedToast')); void qc.invalidateQueries({ queryKey: ['dream'] }) },
    onError: (e) => toast.error(msg(e, locale)),
  })
  const all = (channels.data ?? []).filter((c) => c.id !== '_manual')
  const list = all.filter((c) => {
    if (!inResearchScope(c.nicheId, nicheScope)) return false
    if (groupFilter === NO_GROUP ? c.group : groupFilter !== '__all' && c.group !== groupFilter) return false
    if (sizeFilter !== '__all' && sizeOf(c.followers) !== sizeFilter) return false
    if (platforms.length && !platforms.includes(c.platform as SocialPlatform)) return false
    return true
  })
  const platformCounts: Partial<Record<SocialPlatform, number>> = {}
  for (const p of PLATFORM_ORDER) platformCounts[p] = 0
  for (const c of all) platformCounts[c.platform as SocialPlatform] = (platformCounts[c.platform as SocialPlatform] ?? 0) + 1
  const seeVideos = (id: string) => setParams((prev) => { const p = new URLSearchParams(prev); p.delete('tab'); p.delete('script'); p.set('f', channelFilterParam(id)); return p }, { replace: true })
  const groupList = groups.data ?? []
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="shrink-0 space-y-4">
        <ScheduleCard />
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setAddOpen(true)}><Plus /> {t('channels.addTitle')}</Button>
          <span className="text-sm text-muted-foreground">{t('channels.count', { count: all.length, max: MAX_CHANNELS })}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <PlatformChips value={platforms} onChange={setPlatforms} counts={platformCounts} />
            {groupList.length > 0 ? <Select value={groupFilter} onValueChange={setGroupFilter}>
              <SelectTrigger className="w-40" aria-label={t('channels.filterGroupAria')}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">{t('channels.allGroups')}</SelectItem>
                <SelectItem value={NO_GROUP}>{t('channels.noGroup')}</SelectItem>
                {groupList.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select> : null}
            <Select value={sizeFilter} onValueChange={setSizeFilter}>
              <SelectTrigger className="w-48" aria-label={t('channels.filterSizeAria')}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">{t('channels.allSizes')}</SelectItem>
                {(Object.keys(DREAM_CHANNEL_SIZES) as DreamChannelSize[]).map((k) => <SelectItem key={k} value={k}>{t(SIZE_KEY[k])}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        {channels.isLoading ? (
          <Skeleton className="h-48" />
        ) : channels.isError ? (
          <p className="text-sm text-destructive">{t('channels.loadError', { msg: msg(channels.error, locale) })}</p>
        ) : all.length === 0 ? (
          <Card className="rounded-[14px] shadow-xs"><CardContent className="space-y-1 py-8 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">{t('channels.emptyTitle')}</p>
            <p>{t('channels.emptyDesc1')}</p>
            <p>{t('channels.emptyDesc2')}</p>
          </CardContent></Card>
        ) : list.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('channels.emptyFiltered')}</p>
        ) : (
          <div className="rounded-[14px] border bg-card shadow-xs">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('channels.colChannel')}</TableHead><TableHead className="text-right">{t('channels.colFollowers')}</TableHead><TableHead>{t('niche.col')}</TableHead>{groupList.length > 0 ? <TableHead>{t('channels.colGroup')}</TableHead> : null}
                  <TableHead className="text-right">{t('channels.colVideos')}</TableHead><TableHead className="text-right">{t('channels.colMedian')}</TableHead><TableHead>{t('channels.colLastScan')}</TableHead>
                  <TableHead>{t('channels.colFollow')}</TableHead><TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((c) => <ChannelRow key={c.id} c={c} groups={groupList} onDelete={() => setToDelete(c)} onVideos={() => seeVideos(c.id)} />)}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      <AddChannelDialog key={`${addOpen}-${nav.niche}`} open={addOpen} onOpenChange={setAddOpen} groups={groupList} niche={nav.niche} />
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('channels.deleteTitle', { name: toDelete?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('channels.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.keep')}</AlertDialogCancel>
            <AlertDialogAction disabled={del.isPending} onClick={() => toDelete && del.mutate(toDelete.id)}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
