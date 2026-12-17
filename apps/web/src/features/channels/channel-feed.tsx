import { DateFilter, useDateFilter } from '@/components/date-filter'
import { QuickFilter } from '@/components/quick-filter'
import { revealChannel } from './channel-motion'
import { FeedCard } from '@/components/feed-card'
import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, Layers, ExternalLink, Eye, Heart, MessageCircle, Play, Search, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ChannelEntry, ChannelFeed, VlKol } from '@aios/shared'
import { api } from '@/lib/api'
import { useRole } from '@/lib/auth'
import { getLocale, intlLocale, useLocale } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { StatusPill } from '@/features/marketing/post-ui'
import { postStatusLabel } from '@/features/marketing/marketing-api'
import { fmtNum } from './channel-ui'

const kindLabels = {
  vi: { video: 'Video', photo: 'Ảnh', post: 'Bài viết' },
  en: { video: 'Video', photo: 'Photo', post: 'Post' },
}
const pageSize = 18
const path = (id: string) => '/channels/' + encodeURIComponent(id) + '/feed'
const idsOf = (entry: ChannelEntry) => [...new Set([...entry.libraryKols, ...entry.taggedKols])]
const headline = (entry: ChannelEntry) => entry.title?.trim() || entry.body.trim().split('\n')[0] || kindLabels[getLocale()][entry.kind]
const dateLabel = (date: string | null) => date ? new Date(date).toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short', year: 'numeric' }) : ''
const external = (url: string | null) => url && /^https?:\/\//i.test(url) ? url : null

function Face({ kol }: { kol: VlKol }) {
  return kol.thumbUrl
    ? <img alt="" loading="lazy" className="size-6 shrink-0 rounded-full object-cover object-top" src={kol.thumbUrl} />
    : <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted">{kol.name[0]}</span>
}

function KolLinks({ people }: { people: VlKol[] }) {
  return <>{people.map(k => <Link key={k.id} className="inline-flex max-w-full items-center gap-1.5 rounded-full border bg-card py-0.5 pr-2 pl-0.5 text-xs font-medium hover:border-primary hover:text-primary" to={'/kol/' + encodeURIComponent(k.id)}>
    <Face kol={k} /><span className="truncate">{k.name}</span>
  </Link>)}</>
}

function Cover({ entry, full = false }: { entry: ChannelEntry; full?: boolean }) {
  const [broken, setBroken] = useState(false)
  return entry.thumb && !broken
    ? <img src={entry.thumb} loading="lazy" referrerPolicy="no-referrer" alt="" onError={() => setBroken(true)}
        className={entry.isVertical
          ? (full ? 'mx-auto aspect-[9/16] h-[min(65dvh,135vw)] max-w-full rounded-xl object-cover' : 'absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105')
          : (full ? 'max-h-[60vh] w-full object-contain' : 'absolute inset-0 size-full object-cover object-[50%_30%] motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105')} />
    : full ? null : <div className="absolute inset-0 flex size-full items-center bg-linear-to-br from-indigo-500/15 via-blue-400/10 to-sky-400/20 p-6 text-left">
        <span className="line-clamp-3 text-base font-semibold tracking-tight break-words">{headline(entry)}</span>
      </div>
}

function KolEditor({ entry, kols, channel }: { entry: Pick<ChannelEntry, 'id' | 'taggedKols' | 'libraryKols'>; kols: VlKol[]; channel: string }) {
  const vi = useLocale() === 'vi'
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [q, setQ] = useState('')
  const [draft, setDraft] = useState(entry.taggedKols)
  const save = useMutation({
    mutationFn: () => api(path(channel) + '/kols', { method: 'PUT', body: JSON.stringify({ entry: entry.id, ids: draft }) }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['channel-feed', channel] }),
        qc.invalidateQueries({ queryKey: ['kol-channels'] }),
      ])
      setEditing(false)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  if (!editing) return <Button size="sm" variant="outline" onClick={() => { setDraft(entry.taggedKols); setEditing(true) }}>{entry.id === 'channel' ? (vi ? 'Gắn KOL cho kênh' : 'Assign channel KOLs') : (vi ? 'Gắn KOL AI' : 'Tag AI KOLs')}</Button>
  return <div className="w-full space-y-2 rounded-xl border p-3">
    <Input placeholder={vi ? 'Tìm tên KOL' : 'Find a KOL'} value={q} onChange={e => setQ(e.target.value)} />
    <div className="max-h-44 overflow-y-auto">
      {kols.filter(k => k.name.toLowerCase().includes(q.trim().toLowerCase())).map(k => {
        const linked = entry.libraryKols.includes(k.id)
        return <label key={k.id} className="flex cursor-pointer items-center gap-2 rounded-md p-1.5 text-sm hover:bg-muted">
          <input type="checkbox" disabled={linked || save.isPending} checked={linked || draft.includes(k.id)}
            onChange={e => setDraft(e.target.checked ? [...draft, k.id] : draft.filter(id => id !== k.id))} />
          <Face kol={k} />{k.name}{linked && <small>{vi ? 'Kho video' : 'Video library'}</small>}
        </label>
      })}
    </div>
    <div className="flex gap-2">
      <Button size="sm" disabled={save.isPending} onClick={() => save.mutate()}>{vi ? 'Lưu' : 'Save'}</Button>
      <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>{vi ? 'Hủy' : 'Cancel'}</Button>
    </div>
  </div>
}

export function ChannelCollection({ channel }: { channel: string }) {
  const locale = useLocale()
  const vi = locale === 'vi'
  const admin = useRole() === 'admin'
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState('')
  const dates = useDateFilter()
  const [person, setPerson] = useState('')
  const [limit, setLimit] = useState(pageSize)
  const [selected, setSelected] = useState('')
  const query = useQuery({ queryKey: ['channel-feed', channel], queryFn: () => api<ChannelFeed>(path(channel)), staleTime: 30_000 })
  if (query.isPending) return <Skeleton className="h-64" />
  if (query.isError) return <Button variant="outline" onClick={() => query.refetch()}>{vi ? 'Tải lại nội dung' : 'Retry loading posts'}</Button>
  const { entries, kols, brandKols, ownerKols, channelKols } = query.data
  const people = (ids: string[]) => kols.filter(k => ids.includes(k.id))
  const cast = people([...new Set(entries.flatMap(idsOf))])
  const active = entries.find(e => e.id === selected)
  const needle = search.trim().toLowerCase()
  const all = vi ? 'Tất cả' : 'All'
  function changeFilter(set: (key: string) => void) {
    return (key: string) => { set(key); setLimit(pageSize) }
  }
  const matches = entries.filter(e => dates.matches(e.date) && (!kind || kind === e.kind) && (!status || status === e.status)
    && (!person || (person === 'none' ? !idsOf(e).length : idsOf(e).includes(person)))
    && (!needle || [e.title, e.body, ...people(idsOf(e)).map(k => k.name)].join(' ').toLowerCase().includes(needle)))
  const selectStyle = 'h-9 max-w-full rounded-lg border bg-card px-2 text-sm'
  return <>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Users className="size-4 text-muted-foreground" />
        <strong>{vi ? 'KOL AI trong bài' : 'AI KOLs in posts'}</strong>
        {cast.length ? <KolLinks people={cast} /> : <span className="text-muted-foreground">{vi ? 'Chưa gắn KOL cho bài nào' : 'No posts tagged yet'}</span>}
      </div>
      {channelKols.length > 0 && <div className="flex flex-wrap items-center gap-2">{vi ? 'KOL của kênh' : 'Channel KOLs'}<KolLinks people={people(channelKols)} /></div>}
      {ownerKols.length > 0 && <div className="flex flex-wrap items-center gap-2">{vi ? 'Chủ kênh' : 'Channel owner'}<KolLinks people={people(ownerKols)} /></div>}
      {brandKols.length > 0 && <div className="flex flex-wrap items-center gap-2">{vi ? 'KOL thương hiệu' : 'Brand KOLs'}<KolLinks people={people(brandKols)} /></div>}
      {admin && <KolEditor entry={{ id: 'channel', taggedKols: channelKols, libraryKols: [] }} channel={channel} kols={kols} />}
    </div>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <div className="relative min-w-0 basis-full sm:min-w-60 sm:max-w-80 sm:flex-1">
        <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
        <Input className="h-9 bg-card pl-9" type="search" placeholder={vi ? 'Tìm bài viết, video, KOL…' : 'Search posts, videos, KOLs…'} value={search} onChange={e => { setSearch(e.target.value); setLimit(pageSize) }} />
      </div>
      <QuickFilter label={vi ? 'Định dạng' : 'Format'} icon={<Layers className="size-4" />}
        emptyLabel={all} options={Object.entries(kindLabels[locale]).map(([value, label]) => ({ value, label }))} value={kind} onChange={changeFilter(setKind)} />
      <QuickFilter label={vi ? 'Trạng thái' : 'Status'} icon={<CircleCheck className="size-4" />}
        emptyLabel={all} options={[...new Set(entries.map(e => e.status))].map(value => ({ value, label: postStatusLabel(value) }))}
        value={status} onChange={changeFilter(setStatus)} />
      {(!!cast.length || !!person) && <select className={selectStyle} aria-label="KOL AI" value={person} onChange={e => { setPerson(e.target.value); setLimit(pageSize) }}>
        <option value="">{vi ? 'Tất cả KOL AI' : 'All AI KOLs'}</option>
        <option value="none">{vi ? 'Chưa gắn KOL' : 'Untagged'}</option>
        {cast.map(k => <option value={k.id} key={k.id}>{k.name}</option>)}
      </select>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <DateFilter range={dates.range} onChange={range => { dates.setRange(range); setLimit(pageSize) }} />
      {(kind || status || search || person || dates.range.days) && <Button size="sm" variant="ghost" onClick={() => {
        setKind(''); setSearch(''); setStatus(''); setPerson(''); dates.reset(); setLimit(pageSize)
      }}><X />{vi ? 'Xóa lọc' : 'Reset'}</Button>}
      <span className="ml-auto text-sm text-muted-foreground">{matches.length === entries.length ? entries.length : matches.length + '/' + entries.length} {vi ? 'nội dung' : 'posts'}</span>
    </div>
    {!dates.invalid && !matches.length && <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">{entries.length ? (vi ? 'Không có kết quả phù hợp' : 'No matching posts') : (vi ? 'Kênh chưa có nội dung trong AIOS' : 'No content in AIOS for this channel')}</div>}
    <div className={matches.some(e => e.isVertical)
      ? 'grid auto-rows-[4px] grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-x-4'
      : 'grid auto-rows-[4px] grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] gap-x-4'}>
      {matches.slice(0, limit).map(e => (
        <FeedCard key={e.id} reveal={revealChannel}>
          <button type="button" className="group flex flex-1 cursor-pointer flex-col text-left" onClick={() => setSelected(e.id)}>
            <div className={`relative w-full shrink-0 overflow-hidden bg-muted ${e.isVertical ? 'aspect-[9/16]' : 'aspect-video'}`}>
              <Cover entry={e} />
              <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-[11px] font-medium text-white">
                {e.kind === 'video' && <Play className="size-3 fill-current" />}{kindLabels[locale][e.kind]}
              </span>
            </div>
            <div className="w-full space-y-2 px-4 pt-3 pb-2">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">{dateLabel(e.date)}<StatusPill status={e.status} /></div>
              <h3 className="line-clamp-2 min-h-10 text-sm leading-5 font-semibold break-words group-hover:text-primary">{headline(e)}</h3>
            </div>
          </button>
          {idsOf(e).length > 0 && <div className="flex flex-wrap gap-1 px-4 pb-2"><KolLinks people={people(idsOf(e))} /></div>}
          <div className="flex items-center gap-4 border-t px-4 py-3 text-xs text-muted-foreground tabular-nums">
            {([[Eye, e.views, vi ? 'Lượt xem' : 'Views'], [Heart, e.likes, vi ? 'Cảm xúc' : 'Reactions'], [MessageCircle, e.comments, vi ? 'Bình luận' : 'Comments']] as const).map(([Glyph, value, label]) => {
              return <span key={label} title={label} className="flex items-center gap-1"><Glyph className="size-3.5" />{fmtNum(value)}</span>
            })}
            {external(e.url) && <a href={e.url!} target="_blank" rel="noreferrer" className="ml-auto hover:text-primary" aria-label={vi ? 'Mở bài gốc' : 'Original post'}><ExternalLink className="size-4" /></a>}
          </div>
        </FeedCard>
      ))}
    </div>
    {matches.length > limit && <Button variant="outline" className="self-center" onClick={() => setLimit(limit + pageSize)}>{vi ? 'Xem thêm' : 'Show more'} · {matches.length - limit}</Button>}
    <Dialog open={!!active} onOpenChange={open => { if (!open) setSelected('') }}>
      {active && <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogTitle className="pr-8 leading-snug break-words">{headline(active)}</DialogTitle>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">{dateLabel(active.date)}<StatusPill status={active.status} /></div>
        {active.videoId
          ? <video className={active.isVertical ? 'mx-auto aspect-[9/16] h-[min(65dvh,135vw)] max-w-full rounded-xl bg-black object-contain' : 'max-h-[55vh] w-full rounded-xl bg-black'} controls preload="metadata" poster={active.thumb ?? undefined} src={`/api/videos/${encodeURIComponent(active.videoId)}/file`} />
          : active.thumb && <Cover entry={active} full />}
        <div className="flex flex-wrap items-center gap-2 border-y py-3 text-sm">
          <strong>KOL AI</strong><KolLinks people={people(idsOf(active))} />
          {!idsOf(active).length && <span className="text-muted-foreground">{vi ? 'Chưa xác định' : 'Unknown'}</span>}
          {admin && <KolEditor entry={active} kols={kols} channel={channel} />}
        </div>
        <p className="text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{active.body}</p>
        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
          {([['views','Lượt xem'],['reach','Tiếp cận'],['likes','Cảm xúc'],['comments','Bình luận'],['shares','Chia sẻ']] as const).map(([key,label]) =>
            active[key] != null && <span key={key}>{vi ? label : key} <strong className="text-foreground">{active[key].toLocaleString(intlLocale())}</strong></span>)}
        </div>
        {external(active.url) && <Button asChild><a href={active.url!} target="_blank" rel="noreferrer">{vi ? 'Mở bài gốc' : 'Open original'}<ExternalLink /></a></Button>}
      </DialogContent>}
    </Dialog>
  </>
}
