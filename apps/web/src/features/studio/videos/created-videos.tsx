import { QuickFilter } from '@/components/quick-filter'
import { DateFilter, dateBounds } from '@/components/date-filter'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ExternalLink, Eye, Film, Heart, Link2, Pencil, Play, Search } from 'lucide-react'
import { VL_PLATFORMS, VL_PLATFORM_LABEL, type VlGraph, type VlPost, type VlVideo } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { PlatformChip } from '@/features/channels/channel-ui'
import { vlI18n } from '@/i18n/video-library'
import { intlLocale } from '@/lib/i18n'
import { videoFileUrl } from './videos-api'

type T = ReturnType<typeof vlI18n.useT>
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
const date = (s: string) => new Date(s).toLocaleDateString(intlLocale())
const total = (posts: VlPost[], field: 'views' | 'likes') =>
  posts.reduce<number | null>((sum, p) => p[field] == null ? sum : (sum ?? 0) + p[field], null)

export function Who({ t, data, v }: { t: T; data: VlGraph; v: VlVideo }) {
  const b = data.brands.find((x) => x.id === v.brandId)
  return (
    <div className="flex flex-wrap items-center gap-1">
      {b ? <span className="rounded-md bg-[#EEEDFE] px-1.5 py-0.5 text-[11px] text-[#3C3489] dark:bg-[#3C3489] dark:text-[#EEEDFE]">{b.name}</span> : <span className="text-[11px] text-muted-foreground">{t('noBrand')}</span>}
      {v.kols.map((k) => {
        const kol = data.kols.find((x) => x.id === k.id)
        return (
          <span key={k.id} className="inline-flex items-center gap-1 rounded-md bg-[#FAECE7] py-0.5 pl-0.5 pr-1.5 text-[11px] text-[#712B13] dark:bg-[#712B13] dark:text-[#FAECE7]">
            {kol?.thumbUrl ? <img src={kol.thumbUrl} alt="" className="size-4 rounded-full object-cover" /> : null}{kol?.name ?? k.id}
          </span>
        )
      })}
    </div>
  )
}

type Props = { data: VlGraph; onEdit: (video: VlVideo) => void; onPost: (video: VlVideo) => void }

export function CreatedVideos({ data, onEdit, onPost }: Props) {
  const t = vlI18n.useT()
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState<string>()
  const [searchText, setSearchText] = useState('')
  const [limit, setLimit] = useState(30)
  const get = (key: string) => params.get(key) ?? ''
  function change(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (key === 'platform') next.delete('channel')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
    setLimit(30)
  }
  const sources = { ugc: 'UGC', studio: 'Video Studio', kane: 'Kane', upload: t('upload'), other: t('other') }
  const { rows, channels } = useMemo(() => {
    const channels = new Map(data.channels.map(c => [c.id, c]))
    const people = new Map(data.kols.map(k => [k.id, k.name]))
    const brands = new Map(data.brands.map(b => [b.id, b.name]))
    const grouped = new Map<string, VlPost[]>()
    for (const p of data.posts) {
      if (!grouped.has(p.videoId)) grouped.set(p.videoId, [])
      grouped.get(p.videoId)!.push(p)
    }
    const rows = data.videos.map(v => {
      const posts = grouped.get(v.id) ?? []
      const platforms = [...new Set(posts.flatMap(p => channels.get(p.channelId)?.platform ?? []))]
      const search = normalize([v.title, v.note, brands.get(v.brandId ?? ''), ...v.kols.map(k => people.get(k.id)),
        ...posts.flatMap(p => [p.url, channels.get(p.channelId)?.name, channels.get(p.channelId)?.handle])].join(' '))
      return { v, posts, platforms, search, views: total(posts, 'views'), likes: total(posts, 'likes') }
    })
    return { rows, channels }
  }, [data])

  const query = normalize(searchText.trim())
  const range = { days: get('days'), from: get('from'), to: get('to') }
  const dates = dateBounds(range)
  const filtered = rows.filter(({ v, posts, platforms, search }) => {
    if (query && !search.includes(query)) return false
    if (get('kol') && !v.kols.some(k => k.id === get('kol'))) return false
    if (get('brand') && v.brandId !== get('brand')) return false
    if (get('source') && v.source !== get('source')) return false
    if (!dates.matches(v.createdAt)) return false
    if (get('status') === 'posted' && !posts.length) return false
    if (get('status') === 'unposted' && posts.length) return false
    if (get('status') === 'multi' && platforms.length < 2) return false
    return !(get('platform') || get('channel')) || posts.some(p =>
      (!get('channel') || get('channel') === p.channelId) &&
      (!get('platform') || get('platform') === channels.get(p.channelId)?.platform))
  }).sort((a, b) => (get('sort') === 'views' ? (b.views ?? -1) - (a.views ?? -1) : 0) || b.v.createdAt.localeCompare(a.v.createdAt))

  const current = rows.find(r => r.v.id === selected)
  const compact = new Intl.NumberFormat(intlLocale(), { notation: 'compact', maximumFractionDigits: 1 })
  const picker = (key: string, label: string, options: string[][], placeholder = label) => (
    <QuickFilter compact={['kol', 'brand', 'channel'].includes(key)} label={label} value={get(key)}
      onChange={v => change(key, v)} emptyLabel={placeholder === label ? t('filter.all') : placeholder}
      options={options.map(([value, name]) => ({ value: value!, label: name! }))} />
  )
  return <>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <div className="relative w-full sm:w-72">
        <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
        <Input className="pl-9" type="search" aria-label={t('search')} placeholder={t('search')} value={searchText} onChange={e => { setSearchText(e.target.value); setLimit(30) }} />
      </div>
      {picker('kol', t('character'), data.kols.map(k => [k.id, k.name]))}
      {picker('brand', t('brand'), data.brands.map(b => [b.id, b.name]))}
      {picker('source', t('source'), Object.entries(sources))}
      {picker('status', t('status'), [['posted', t('posted')], ['unposted', t('notPosted')], ['multi', t('multi')]])}
      {picker('platform', t('platform'), VL_PLATFORMS.map(p => [p, VL_PLATFORM_LABEL[p]]))}
      {picker('channel', t('channel'), data.channels.filter(c => !get('platform') || c.platform === get('platform')).map(c => [c.id, c.name + ' · ' + VL_PLATFORM_LABEL[c.platform]]))}
      {picker('sort', t('sort'), [['views', t('popular')]], t('recent'))}
    </div>
    <DateFilter label={t('created')} range={range} onChange={next => {
      const updated = new URLSearchParams(params)
      for (const [key, value] of Object.entries(next)) {
        if (value && (key === 'days' || next.days === 'custom')) updated.set(key, value)
        else updated.delete(key)
      }
      setParams(updated, { replace: true })
      setLimit(30)
    }} />
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <span>{filtered.length} / {rows.length} {t('stat.videos')}</span>
      {(searchText || Array.from(params.keys()).some(k => k !== 'tab')) && <Button variant="ghost" size="sm" onClick={() => { setSearchText(''); setParams({ tab: 'videos' }, { replace: true }) }}>{t('reset')}</Button>}
    </div>
    {!filtered.length && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{t(rows.length ? 'noMatch' : 'empty')}</p>}
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {filtered.slice(0, limit).map(({ v, platforms, posts, views, likes }) => (
        <article key={v.id} className="group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md">
          <button className="flex flex-1 flex-col text-left" onClick={() => setSelected(v.id)}>
            <div className="relative grid aspect-[9/16] w-full place-items-center overflow-hidden bg-black text-white">
              {v.hasFile ? <>
                <video className="absolute inset-0 size-full object-contain" muted playsInline preload="metadata" src={videoFileUrl(v.id) + '#t=0.1'} />
                <span className="relative rounded-full bg-black/50 p-3 transition-transform group-hover:scale-110"><Play className="size-5 fill-current" /></span>
              </> : <span className="text-center text-xs"><Film className="mx-auto mb-2" />{t('missing')}</span>}
              <span className="absolute left-2 top-2 rounded-md bg-black/65 px-2 py-1 text-xs">{sources[v.source]}</span>
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-3 bg-gradient-to-t from-black/90 to-transparent px-3 pb-3 pt-8 text-xs">
                {posts.length ? <><span className="flex items-center gap-1"><Eye className="size-4" />{views == null ? '—' : compact.format(views)}</span>
                  <span className="flex items-center gap-1"><Heart className="size-4" />{likes == null ? '—' : compact.format(likes)}</span></> : t('notPosted')}
              </div>
            </div>
            <div className="w-full space-y-2 p-3">
              <h3 className="line-clamp-2 break-words text-sm font-semibold">{v.title}</h3>
              <Who t={t} data={data} v={v} />
              <div className="flex flex-wrap gap-1">{platforms.map(p => <PlatformChip key={p} platform={p} />)}</div>
              <p className="text-xs text-muted-foreground">{date(v.createdAt)} · {posts.length} {t('stat.posts')}</p>
            </div>
          </button>
          <Button variant="ghost" className="rounded-none border-t" size="sm" onClick={() => onPost(v)}><Link2 />{t('btn.post')}</Button>
        </article>
      ))}
    </div>
    {filtered.length > limit && <Button variant="outline" onClick={() => setLimit(limit + 30)}>{t('more')}</Button>}
    {current && <Dialog open onOpenChange={open => !open && setSelected(undefined)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="pr-6">{current.v.title}</DialogTitle>
          <DialogDescription>{sources[current.v.source]} · {date(current.v.createdAt)} · {current.posts.length} {t('stat.posts')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[2fr_3fr]">
          {current.v.hasFile ? <video className="max-h-[65dvh] w-full rounded-xl bg-black" controls playsInline autoPlay src={videoFileUrl(current.v.id)} /> : <p>{t('missing')}</p>}
          <div className="min-w-0 space-y-3">
            <Who t={t} data={data} v={current.v} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => onPost(current.v)}><Link2 />{t('btn.post')}</Button>
              <Button size="sm" variant="outline" onClick={() => onEdit(current.v)}><Pencil />{t('btn.edit')}</Button>
            </div>
            {!current.posts.length && <p className="text-sm text-muted-foreground">{t('notPosted')}</p>}
            {current.posts.map(p => {
              const channel = channels.get(p.channelId)
              return <div key={p.id} className="space-y-2 rounded-xl border p-3 text-sm">
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 font-medium hover:underline">
                  {channel && <PlatformChip platform={channel.platform} />}
                  <span className="truncate">{channel?.name ?? p.url}</span><ExternalLink className="ml-auto size-4 shrink-0" />
                </a>
                <p className="text-xs text-muted-foreground">{p.postedAt && date(p.postedAt)} {p.syncedAt && ' · ' + t('sync') + ' ' + date(p.syncedAt)}</p>
                <dl className="flex flex-wrap gap-3">
                  {(['views', 'likes', 'comments', 'shares', 'reach'] as const).map(key => (
                    <div key={key}><dt className="text-xs text-muted-foreground">{t(key === 'views' ? 'stat.views' : key)}</dt>
                      <dd className="font-semibold tabular-nums">{p[key]?.toLocaleString(intlLocale()) ?? <span title={t('unknown')}>—</span>}</dd></div>
                  ))}
                </dl>
              </div>
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>}
  </>
}
