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
import { dreamApi, fmtTime, fmtViews, PLATFORM_LABEL, studioApi, useLatestRun } from './dream-api'
import { channelFilterParam } from './videos-filter'

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra.')

function ScheduleCard() {
  const qc = useQueryClient()
  const sched = useQuery({ queryKey: ['dream', 'schedule'], queryFn: dreamApi.schedule })
  const run = useLatestRun()
  const save = useMutation({
    mutationFn: (s: DreamSchedule) => dreamApi.saveSchedule(s),
    onSuccess: (r) => { qc.setQueryData(['dream', 'schedule'], r.schedule); toast.success('Đã lưu lịch quét.') },
    onError: (e) => toast.error(msg(e)),
  })
  const scan = useMutation({
    mutationFn: dreamApi.scanNow,
    onSuccess: (r) => {
      toast.success(r.alreadyRunning ? 'Đang có một lượt quét chạy.' : 'Bắt đầu quét.')
      void qc.invalidateQueries({ queryKey: ['dream', 'run'] })
    },
    onError: (e) => toast.error(msg(e)),
  })
  const s = sched.data
  const r = run.data
  const running = r?.status === 'running'
  return (
    <Card>
      <CardHeader>
        <CardTitle>Lịch quét</CardTitle>
        <CardDescription>Mỗi sáng app tự quét các kênh đang theo dõi. Mặc định tắt, bạn bật khi cần.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
        <label className="flex items-center gap-2">
          <Switch checked={s?.enabled ?? false} disabled={!s || save.isPending} onCheckedChange={(v) => s && save.mutate({ ...s, enabled: v })} />
          Quét tự động
        </label>
        <label className="flex items-center gap-2">
          Giờ quét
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
          {running ? <Loader2 className="animate-spin" /> : <Play />} Quét ngay
        </Button>
        <span className="text-muted-foreground">
          {!r
            ? 'Chưa có lượt quét nào.'
            : running
              ? `Đang quét: ${r.channelsDone}/${r.channelsTotal} kênh, ${r.videosSeen} video.`
              : `Lượt gần nhất ${fmtTime(r.finishedAt ?? r.startedAt)}: ${r.channelsOk}/${r.channelsTotal} kênh được, ${r.videosSeen} video${r.status === 'error' ? ' (lỗi)' : r.status === 'partial' ? ' (có kênh lỗi)' : ''}.`}
        </span>
      </CardContent>
    </Card>
  )
}

const MAX_CHANNELS = 100
const NO_GROUP = '__none'
const sizeOf = (f: number | null): DreamChannelSize | null => {
  if (f === null) return null
  return (Object.keys(DREAM_CHANNEL_SIZES) as DreamChannelSize[]).find((k) => f >= DREAM_CHANNEL_SIZES[k].min && f < DREAM_CHANNEL_SIZES[k].max) ?? null
}

function PlatformSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-36" aria-label="Nền tảng cho @tên"><SelectValue /></SelectTrigger>
      <SelectContent>
        {(['youtube', 'tiktok', 'facebook', 'linkedin', 'instagram'] as const).map((p) => (
          <SelectItem key={p} value={p}><PlatformIcon platform={p} colored />{PLATFORM_LABEL[p]}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function AddChannelDialog({ open, onOpenChange, groups }: { open: boolean; onOpenChange: (o: boolean) => void; groups: string[] }) {
  const qc = useQueryClient()
  const [input, setInput] = useState('')
  const [platform, setPlatform] = useState('youtube')
  const [text, setText] = useState('')
  const [bulkPlatform, setBulkPlatform] = useState('youtube')
  const [group, setGroup] = useState('')
  const [result, setResult] = useState<BulkAddResult | null>(null)
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['dream', 'channels'] }); void qc.invalidateQueries({ queryKey: ['dream', 'groups'] }) }
  const bare = /^@[\w.-]+$/.test(input.trim())
  const add = useMutation({
    mutationFn: () => dreamApi.addChannel(input.trim(), bare ? platform : undefined),
    onSuccess: ({ channel }) => {
      setInput('')
      toast.success(channel.scannable ? `Đã thêm ${channel.name}.` : `Đã lưu ${channel.name}. Nền tảng này chưa hỗ trợ quét ở bản này.`)
      refresh(); onOpenChange(false)
    },
    onError: (e) => toast.error(msg(e)),
  })
  const bulk = useMutation({
    mutationFn: () => studioApi.bulkAddChannels(text, { platform: bulkPlatform as 'youtube', group: group.trim() || undefined }),
    onSuccess: (r) => { setResult(r); if (r.added.length) { setText(''); refresh() } },
    onError: (e) => toast.error(msg(e)),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setResult(null) }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Thêm kênh</DialogTitle>
          <DialogDescription>Thêm một kênh, hoặc dán nhiều link một lúc.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="one">
          <TabsList><TabsTrigger value="one">Một kênh</TabsTrigger><TabsTrigger value="many">Dán nhiều link</TabsTrigger></TabsList>
          <TabsContent value="one" className="mt-3">
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (input.trim()) add.mutate() }}>
              <Input className="min-w-56 flex-1" aria-label="Link kênh" placeholder="Link kênh hoặc @tên" value={input} onChange={(e) => setInput(e.target.value)} />
              {bare ? <PlatformSelect value={platform} onChange={setPlatform} /> : null}
              <Button type="submit" disabled={!input.trim() || add.isPending}>{add.isPending ? <Loader2 className="animate-spin" /> : null} Thêm</Button>
            </form>
          </TabsContent>
          <TabsContent value="many" className="mt-3 space-y-3">
            <Textarea rows={6} aria-label="Danh sách link kênh" placeholder={'Mỗi dòng một link hoặc @tên\nyoutube.com/@kenh1\ntiktok.com/@kenh2\nfacebook.com/trang\nlinkedin.com/company/ten'} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">@tên trần là của</span>
              <PlatformSelect value={bulkPlatform} onChange={setBulkPlatform} />
              <Input className="min-w-40 flex-1" list="dream-group-suggest" aria-label="Nhóm" placeholder="Nhóm (không bắt buộc)" value={group} onChange={(e) => setGroup(e.target.value)} />
              <datalist id="dream-group-suggest">{groups.map((g) => <option key={g} value={g} />)}</datalist>
            </div>
            <Button disabled={!text.trim() || bulk.isPending} onClick={() => bulk.mutate()}>{bulk.isPending ? <Loader2 className="animate-spin" /> : null} Thêm tất cả</Button>
            {result ? (
              <div className="space-y-1 rounded-md border p-3 text-sm">
                <p className="font-medium">Đã thêm {result.added.length} kênh{result.failed.length ? `, lỗi ${result.failed.length} link` : ''}.</p>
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
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [fresh, setFresh] = useState('')
  const patch = useMutation({
    mutationFn: (group: string | null) => studioApi.patchChannel(c.id, { group }),
    onSuccess: () => { setOpen(false); setFresh(''); void qc.invalidateQueries({ queryKey: ['dream', 'channels'] }); void qc.invalidateQueries({ queryKey: ['dream', 'groups'] }) },
    onError: (e) => toast.error(msg(e)),
  })
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 font-normal" aria-label={`Đổi nhóm của ${c.name}`}>{c.group ?? <span className="text-muted-foreground">Chưa có nhóm</span>}</Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 space-y-2 p-2" align="start">
        <div className="max-h-48 space-y-0.5 overflow-y-auto">
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => patch.mutate(null)}>{!c.group ? <Check /> : null} Không nhóm</Button>
          {groups.map((g) => <Button key={g} variant="ghost" size="sm" className="w-full justify-start" onClick={() => patch.mutate(g)}>{c.group === g ? <Check /> : null} {g}</Button>)}
        </div>
        <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); if (fresh.trim()) patch.mutate(fresh.trim()) }}>
          <Input aria-label="Tên nhóm mới" placeholder="Nhóm mới" value={fresh} onChange={(e) => setFresh(e.target.value)} />
          <Button type="submit" size="icon" aria-label="Tạo nhóm mới" disabled={!fresh.trim() || patch.isPending}><Plus /></Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}

function ChannelRow({ c, groups, onDelete, onVideos }: { c: DreamChannelFull; groups: string[]; onDelete: () => void; onVideos: () => void }) {
  const qc = useQueryClient()
  const toggle = useMutation({
    mutationFn: (v: boolean) => studioApi.patchChannel(c.id, { enabled: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dream', 'channels'] }),
    onError: (e) => toast.error(msg(e)),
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
      <TableCell className="text-right">{fmtViews(c.followers)}</TableCell>
      <TableCell><GroupCell c={c} groups={groups} /></TableCell>
      <TableCell className="text-right">{c.videoCount}</TableCell>
      <TableCell className="text-right text-muted-foreground">{c.medianViews !== null ? fmtViews(c.medianViews) : '—'}</TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">{fmtTime(c.lastScanAt)}</TableCell>
      <TableCell><Switch aria-label={`Theo dõi ${c.name}`} checked={c.enabled} disabled={!c.scannable || toggle.isPending} onCheckedChange={(v) => toggle.mutate(v)} /></TableCell>
      <TableCell className="whitespace-nowrap text-right">
        <Button variant="outline" size="sm" onClick={onVideos}><Video /> Xem video</Button>
        <Button variant="ghost" size="icon" aria-label={`Xoá ${c.name}`} onClick={onDelete}><Trash2 /></Button>
      </TableCell>
    </TableRow>
  )
}

export function ChannelsTab() {
  const qc = useQueryClient()
  const [, setParams] = useSearchParams()
  const [addOpen, setAddOpen] = useState(false)
  const [toDelete, setToDelete] = useState<DreamChannelFull | null>(null)
  const [groupFilter, setGroupFilter] = useState('__all')
  const [sizeFilter, setSizeFilter] = useState('__all')
  const [platforms, setPlatforms] = useState<SocialPlatform[]>([])
  const channels = useQuery({ queryKey: ['dream', 'channels'], queryFn: studioApi.channels })
  const groups = useQuery({ queryKey: ['dream', 'groups'], queryFn: studioApi.groups })
  const del = useMutation({
    mutationFn: (id: string) => dreamApi.deleteChannel(id),
    onSuccess: () => { setToDelete(null); toast.success('Đã xoá kênh.'); void qc.invalidateQueries({ queryKey: ['dream'] }) },
    onError: (e) => toast.error(msg(e)),
  })
  const all = (channels.data ?? []).filter((c) => c.id !== '_manual')
  const list = all.filter((c) => {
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
          <Button onClick={() => setAddOpen(true)}><Plus /> Thêm kênh</Button>
          <span className="text-sm text-muted-foreground">{all.length}/{MAX_CHANNELS} kênh</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <PlatformChips value={platforms} onChange={setPlatforms} counts={platformCounts} />
            <Select value={groupFilter} onValueChange={setGroupFilter}>
              <SelectTrigger className="w-40" aria-label="Lọc theo nhóm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Mọi nhóm</SelectItem>
                <SelectItem value={NO_GROUP}>Chưa có nhóm</SelectItem>
                {groupList.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={sizeFilter} onValueChange={setSizeFilter}>
              <SelectTrigger className="w-48" aria-label="Lọc theo cỡ kênh"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Mọi cỡ kênh</SelectItem>
                {(Object.keys(DREAM_CHANNEL_SIZES) as DreamChannelSize[]).map((k) => <SelectItem key={k} value={k}>{DREAM_CHANNEL_SIZES[k].label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        {channels.isLoading ? (
          <Skeleton className="h-48" />
        ) : channels.isError ? (
          <p className="text-sm text-destructive">Không tải được danh sách kênh: {msg(channels.error)}</p>
        ) : all.length === 0 ? (
          <Card><CardContent className="space-y-1 py-8 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Chưa có kênh mẫu nào.</p>
            <p>Bấm Thêm kênh, dán link kênh YouTube, TikTok, Facebook, LinkedIn hoặc Instagram bạn muốn học theo.</p>
            <p>Sau đó bấm Quét ngay để xem video nào đang nổi hơn hẳn so với kênh đó.</p>
          </CardContent></Card>
        ) : list.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Không có kênh nào khớp bộ lọc.</p>
        ) : (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kênh</TableHead><TableHead className="text-right">Người theo dõi</TableHead><TableHead>Nhóm</TableHead>
                  <TableHead className="text-right">Video</TableHead><TableHead className="text-right">Trung vị</TableHead><TableHead>Quét lần cuối</TableHead>
                  <TableHead>Theo dõi</TableHead><TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((c) => <ChannelRow key={c.id} c={c} groups={groupList} onDelete={() => setToDelete(c)} onVideos={() => seeVideos(c.id)} />)}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      <AddChannelDialog open={addOpen} onOpenChange={setAddOpen} groups={groupList} />
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá kênh {toDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Các video đã quét của kênh này cũng bị xoá. Không hoàn tác được.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Giữ lại</AlertDialogCancel>
            <AlertDialogAction disabled={del.isPending} onClick={() => toDelete && del.mutate(toDelete.id)}>Xoá</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
