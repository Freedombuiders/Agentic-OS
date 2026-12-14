// Video Studio › Kho video: phễu Thương hiệu · KOL → Video → Kênh → Link, lọc theo nền tảng/thời gian, bảng bài đăng,
// thêm video (thương hiệu + KOL), ghi link bài, quản lý kênh (thuộc thương hiệu hoặc KOL). Tài liệu: docs/KHO-VIDEO.md.
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ExternalLink, Film, Link2, Loader2, Pencil, Play, Plus, Radio, Trash2 } from 'lucide-react'
import { VL_PLATFORMS, VL_PLATFORM_LABEL, platformOfUrl, type VlKolRole, type VlPlatform, type VlVideo } from '@aios/shared'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { vlI18n } from '@/i18n/video-library'
import { ApiError } from '@/lib/api'
import { Field, PanelHead } from '../flow/ui'
import { errText } from '../flow/flow-api'
import { Funnel, postsOf, videosOf, type FunnelData, type NodeKey } from './funnel'
import { useVideoGraph, useVlMutation, videoFileUrl, vlApi } from './videos-api'

type T = ReturnType<typeof vlI18n.useT>
const RANGES = [0, 7, 30, 90] as const
const selectCls = 'h-9 w-full rounded-md border bg-background px-2 text-sm'

export function VideosTab() {
  const t = vlI18n.useT()
  const g = useVideoGraph()
  const [params] = useSearchParams()
  const [sel, setSel] = useState<NodeKey | null>(null)
  const [platform, setPlatform] = useState<VlPlatform | 'all'>('all')
  const [days, setDays] = useState<(typeof RANGES)[number]>(0)
  const [videoDlg, setVideoDlg] = useState<VlVideo | 'new' | null>(null)
  const [postFor, setPostFor] = useState<VlVideo | null>(null)
  const [chDlg, setChDlg] = useState(false)

  useEffect(() => {
    const k = params.get('kol'), b = params.get('brand')
    if (k) setSel(`k:${k}`)
    else if (b) setSel(`b:${b}`)
  }, [params])

  // Lọc nền tảng + thời gian ở bài đăng; khi có lọc thì chỉ giữ video có bài khớp.
  const data: FunnelData | null = useMemo(() => {
    if (!g.data) return null
    const chans = new Map(g.data.channels.map((c) => [c.id, c]))
    const since = days ? Date.now() - days * 86_400_000 : 0
    const posts = g.data.posts.filter((p) => (platform === 'all' || chans.get(p.channelId)?.platform === platform) && (!since || Date.parse(p.postedAt ?? p.createdAt) >= since))
    const filtered = platform !== 'all' || days > 0
    const vids = new Set(posts.map((p) => p.videoId))
    return { ...g.data, posts, videos: filtered ? g.data.videos.filter((v) => vids.has(v.id)) : g.data.videos }
  }, [g.data, platform, days])

  if (g.isLoading || !data) return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-muted-foreground" /></div>
  const ps = postsOf(data, sel)
  const vs = videosOf(data, sel)
  const kolIds = new Set(vs.flatMap((v) => v.kols.map((k) => k.id)))
  const views = ps.reduce((s, p) => s + (p.views ?? 0), 0)
  const nameOf = (k: NodeKey) => {
    const id = k.slice(2)
    return ({ b: () => data.brands.find((x) => x.id === id)?.name, k: () => data.kols.find((x) => x.id === id)?.name, v: () => data.videos.find((x) => x.id === id)?.title,
      c: () => data.channels.find((x) => x.id === id)?.name, p: () => data.posts.find((x) => x.id === id)?.url } as Record<string, () => string | undefined>)[k[0]]?.() ?? id
  }

  return (
    <div className="space-y-4">
      <PanelHead icon={<Film />} title={t('title')} desc={t('desc')} right={
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setChDlg(true)}><Radio />{t('btn.channels')}</Button>
          <Button size="sm" onClick={() => setVideoDlg('new')}><Plus />{t('btn.video')}</Button>
        </div>
      } />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[[vs.length, t('stat.videos')], [ps.length, t('stat.posts')], [new Set(ps.map((p) => p.channelId)).size, t('stat.channels')], [kolIds.size, t('stat.kols')], [views.toLocaleString(), t('stat.views')]].map(([n, l]) => (
          <div key={String(l)} className="rounded-xl border bg-card px-3 py-2"><div className="text-xl font-semibold tabular-nums">{n}</div><div className="text-xs text-muted-foreground">{l}</div></div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Chips value={platform} onChange={setPlatform} options={[['all', t('filter.all')], ...VL_PLATFORMS.map((p) => [p, VL_PLATFORM_LABEL[p]] as [VlPlatform, string])]} />
        <Chips value={days} onChange={setDays} options={RANGES.map((d) => [d, d ? t('filter.days', { n: d }) : t('filter.anyTime')] as [typeof d, string])} />
        <div className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          {sel ? <span>{t('sel.on')}: <b className="font-medium text-foreground">{nameOf(sel)}</b></span> : <span>{t('sel.hint')}</span>}
          {sel ? <Button size="sm" variant="ghost" onClick={() => setSel(null)}>{t('sel.clear')}</Button> : null}
        </div>
      </div>

      {data.videos.length ? (
        <div className="rounded-xl border bg-card p-3">
          <Funnel data={data} sel={sel} onPick={(k) => setSel(sel === k ? null : k)} labels={{
            people: t('col.people'), videos: t('col.videos'), channels: t('col.channels'), links: t('col.links'),
            brand: t('kind.brand'), kol: t('kind.kol'), kols: (n) => t('kols.count', { n }),
          }} />
        </div>
      ) : <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{t('empty')}</div>}

      <PostTable t={t} data={data} videos={vs} posts={ps} onEdit={setVideoDlg} onPost={setPostFor} />

      {videoDlg ? <VideoDialog t={t} data={data} video={videoDlg === 'new' ? null : videoDlg} onClose={() => setVideoDlg(null)} /> : null}
      {postFor ? <PostDialog t={t} data={data} video={postFor} onClose={() => setPostFor(null)} /> : null}
      {chDlg ? <ChannelsDialog t={t} data={data} onClose={() => setChDlg(false)} /> : null}
    </div>
  )
}

function Chips<V extends string | number>({ value, onChange, options }: { value: V; onChange: (v: V) => void; options: [V, string][] }) {
  return (
    <div className="inline-flex flex-wrap gap-0.5 rounded-[10px] border bg-muted p-[3px]">
      {options.map(([v, l]) => (
        <button key={String(v)} type="button" onClick={() => onChange(v)}
          className={cn('h-[26px] rounded-[7px] px-2.5 text-[12px] font-medium text-muted-foreground', value === v && 'bg-card text-foreground shadow-xs')}>{l}</button>
      ))}
    </div>
  )
}

function Who({ t, data, v }: { t: T; data: FunnelData; v: VlVideo }) {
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

function PostTable({ t, data, videos, posts, onEdit, onPost }: { t: T; data: FunnelData; videos: VlVideo[]; posts: FunnelData['posts']; onEdit: (v: VlVideo) => void; onPost: (v: VlVideo) => void }) {
  const delPost = useVlMutation(vlApi.deletePost)
  const delVideo = useVlMutation(vlApi.deleteVideo)
  if (!videos.length) return null
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="grid grid-cols-[1.4fr_1.4fr_1fr_1.5fr_0.8fr_auto] gap-2 bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <div>{t('th.video')}</div><div>{t('th.who')}</div><div>{t('th.channel')}</div><div>{t('th.link')}</div><div>{t('th.stats')}</div><div className="w-16" />
      </div>
      {videos.map((v) => {
        const mine = posts.filter((p) => p.videoId === v.id)
        const head = (
          <div className="flex min-w-0 items-center gap-1.5">
            {v.hasFile ? <a href={videoFileUrl(v.id)} target="_blank" rel="noreferrer" title={t('btn.open')} className="shrink-0 text-muted-foreground hover:text-foreground"><Play className="size-3.5" /></a> : <Film className="size-3.5 shrink-0 text-muted-foreground" />}
            <span className="truncate text-sm font-medium">{v.title}</span>
          </div>
        )
        const actions = (
          <div className="flex w-16 justify-end gap-0.5">
            <button type="button" title={t('btn.post')} onClick={() => onPost(v)} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><Link2 className="size-3.5" /></button>
            <button type="button" title={t('btn.edit')} onClick={() => onEdit(v)} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><Pencil className="size-3.5" /></button>
            <button type="button" title={t('btn.delete')} onClick={() => { if (confirm(t('video.deleteAsk'))) delVideo.mutate(v.id, { onError: (e) => toast.error(errText(e)) }) }} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 className="size-3.5" /></button>
          </div>
        )
        if (!mine.length) return (
          <div key={v.id} className="grid grid-cols-[1.4fr_1.4fr_1fr_1.5fr_0.8fr_auto] items-center gap-2 border-t px-3 py-2">
            {head}<Who t={t} data={data} v={v} /><div className="text-xs text-muted-foreground">{t('notPosted')}</div><div /><div />{actions}
          </div>
        )
        return mine.map((p, i) => {
          const ch = data.channels.find((c) => c.id === p.channelId)
          return (
            <div key={p.id} className="grid grid-cols-[1.4fr_1.4fr_1fr_1.5fr_0.8fr_auto] items-center gap-2 border-t px-3 py-2">
              {i === 0 ? head : <div />}
              {i === 0 ? <Who t={t} data={data} v={v} /> : <div />}
              <div className="min-w-0 text-sm"><div className="truncate">{ch?.name ?? p.channelId}</div><div className="text-[11px] text-muted-foreground">{ch ? VL_PLATFORM_LABEL[ch.platform] : ''}</div></div>
              <a href={p.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1 text-sm text-primary hover:underline"><span className="truncate">{p.url.replace(/^https?:\/\/(www\.)?/, '')}</span><ExternalLink className="size-3 shrink-0" /></a>
              <div className="text-xs tabular-nums text-muted-foreground">{p.views ?? '–'} · {p.likes ?? '–'}</div>
              {i === 0 ? actions : (
                <div className="flex w-16 justify-end">
                  <button type="button" title={t('btn.delete')} onClick={() => { if (confirm(t('post.deleteAsk'))) delPost.mutate(p.id) }} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 className="size-3.5" /></button>
                </div>
              )}
            </div>
          )
        })
      })}
    </div>
  )
}

function VideoDialog({ t, data, video, onClose }: { t: T; data: FunnelData; video: VlVideo | null; onClose: () => void }) {
  const [title, setTitle] = useState(video?.title ?? '')
  const [file, setFile] = useState(video?.filePath ?? '')
  const [brand, setBrand] = useState(video?.brandId ?? '')
  const [kols, setKols] = useState<string[]>(video?.kols.map((k) => k.id) ?? [])
  const save = useVlMutation(async () => {
    const roles: VlKolRole[] = ['main', 'second']
    const body = { title, filePath: file.trim() || null, brandId: brand || null, kols: kols.map((id, i) => ({ id, role: roles[i] ?? ('extra' as VlKolRole) })) }
    return video ? vlApi.updateVideo({ id: video.id, ...body }) : vlApi.createVideo(body)
  })
  const ofBrand = (id: string) => !!data.brands.find((x) => x.id === brand)?.kolIds.includes(id)
  const roleOf = (i: number) => t(i === 0 ? 'role.main' : i === 1 ? 'role.second' : 'role.extra')
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{video ? t('video.edit') : t('video.new')}</DialogTitle><DialogDescription>{t('video.rule')}</DialogDescription></DialogHeader>
        <Field label={t('video.title')} htmlFor="vl-title"><Input id="vl-title" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label={t('video.brand')} htmlFor="vl-brand">
          <select id="vl-brand" className={selectCls} value={brand} onChange={(e) => {
            const id = e.target.value
            setBrand(id)
            // Chưa chọn KOL nào: lấy KOL của thương hiệu (KOL chính đứng đầu).
            const b = data.brands.find((x) => x.id === id)
            if (b && !kols.length) setKols([...(b.mainKolId ? [b.mainKolId] : []), ...b.kolIds.filter((k) => k !== b.mainKolId)].filter((k) => data.kols.some((x) => x.id === k)))
          }}>
            <option value="">{t('video.none')}</option>
            {data.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <Field label={t('video.kols')}>
          <div className="grid grid-cols-2 gap-1.5">
            {[...data.kols].sort((a, b) => Number(ofBrand(b.id)) - Number(ofBrand(a.id))).map((k) => {
              const i = kols.indexOf(k.id)
              return (
                <button key={k.id} type="button" onClick={() => setKols(i >= 0 ? kols.filter((x) => x !== k.id) : [...kols, k.id])}
                  className={cn('flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm', i >= 0 && 'border-[#D85A30] bg-[#FAECE7] dark:bg-[#712B13]')}>
                  {k.thumbUrl ? <img src={k.thumbUrl} alt="" className="size-6 rounded-full object-cover" /> : <span className="size-6 rounded-full bg-muted" />}
                  <span className="min-w-0 flex-1 truncate">{k.name}{ofBrand(k.id) ? <span className="text-muted-foreground"> ★</span> : null}</span>
                  {i >= 0 ? <span className="text-[11px] text-muted-foreground">{roleOf(i)}</span> : null}
                </button>
              )
            })}
          </div>
        </Field>
        <Field label={t('video.file')} htmlFor="vl-file"><Input id="vl-file" value={file} onChange={(e) => setFile(e.target.value)} placeholder="/Users/…/video-final.mp4" /></Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t('btn.cancel')}</Button>
          <Button disabled={!title.trim() || (!brand && !kols.length) || save.isPending} onClick={() => save.mutate(undefined, {
            onSuccess: () => { toast.success(t('video.saved')); onClose() }, onError: (e) => toast.error(errText(e)),
          })}>{save.isPending ? <Loader2 className="animate-spin" /> : null}{t('btn.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PostDialog({ t, data, video, onClose }: { t: T; data: FunnelData; video: VlVideo; onClose: () => void }) {
  // Kênh thuộc thương hiệu/KOL của video lên đầu.
  const mine = (c: FunnelData['channels'][number]) => (c.ownerKind === 'brand' ? c.ownerId === video.brandId : video.kols.some((k) => k.id === c.ownerId))
  const chans = [...data.channels].sort((a, b) => Number(mine(b)) - Number(mine(a)))
  const [channel, setChannel] = useState(chans[0]?.id ?? '')
  const [url, setUrl] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [views, setViews] = useState('')
  const [likes, setLikes] = useState('')
  const add = useVlMutation(vlApi.addPost)
  useEffect(() => {
    const p = platformOfUrl(url)
    const c = p && chans.find((x) => x.platform === p && mine(x))
    if (c) setChannel(c.id)
  }, [url]) // eslint-disable-line react-hooks/exhaustive-deps
  const send = (force = false) => add.mutate({ videoId: video.id, channelId: channel, url: url.trim(), postedAt: date || null, views: views ? Number(views) : null, likes: likes ? Number(likes) : null, force }, {
    onSuccess: () => { toast.success(t('post.saved')); onClose() },
    onError: (e) => {
      if (!force && e instanceof ApiError && e.status === 409 && /xác nhận|confirm/i.test(e.message)) { if (confirm(e.message)) send(true) }
      else toast.error(errText(e))
    },
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t('post.title')} · {video.title}</DialogTitle><DialogDescription>{t('post.desc')}</DialogDescription></DialogHeader>
        {chans.length ? (
          <>
            <Field label={t('post.url')} htmlFor="vl-url"><Input id="vl-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.tiktok.com/@…/video/…" /></Field>
            <Field label={t('post.channel')} htmlFor="vl-ch">
              <select id="vl-ch" className={selectCls} value={channel} onChange={(e) => setChannel(e.target.value)}>
                {chans.map((c) => <option key={c.id} value={c.id}>{mine(c) ? '★ ' : ''}{c.name} · {VL_PLATFORM_LABEL[c.platform]}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label={t('post.date')} htmlFor="vl-date"><Input id="vl-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label={t('post.views')} htmlFor="vl-views"><Input id="vl-views" inputMode="numeric" value={views} onChange={(e) => setViews(e.target.value.replace(/\D/g, ''))} /></Field>
              <Field label={t('post.likes')} htmlFor="vl-likes"><Input id="vl-likes" inputMode="numeric" value={likes} onChange={(e) => setLikes(e.target.value.replace(/\D/g, ''))} /></Field>
            </div>
          </>
        ) : <p className="text-sm text-muted-foreground">{t('post.noChannel')}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t('btn.cancel')}</Button>
          <Button disabled={!channel || !/^https?:\/\//.test(url.trim()) || add.isPending} onClick={() => send()}>{add.isPending ? <Loader2 className="animate-spin" /> : null}{t('btn.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ChannelsDialog({ t, data, onClose }: { t: T; data: FunnelData; onClose: () => void }) {
  const [platform, setPlatform] = useState<VlPlatform>('tiktok')
  const [name, setName] = useState('')
  const [handle, setHandle] = useState('')
  const [url, setUrl] = useState('')
  const [owner, setOwner] = useState(data.brands[0] ? `brand:${data.brands[0].id}` : data.kols[0] ? `kol:${data.kols[0].id}` : '')
  const add = useVlMutation(vlApi.createChannel)
  const del = useVlMutation(vlApi.deleteChannel)
  const ownerName = (k: string, id: string) => (k === 'brand' ? data.brands.find((b) => b.id === id)?.name : data.kols.find((x) => x.id === id)?.name) ?? id
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{t('ch.title')}</DialogTitle><DialogDescription>{t('ch.desc')}</DialogDescription></DialogHeader>
        <div className="max-h-56 space-y-1 overflow-auto">
          {data.channels.length ? data.channels.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm">
              <span className="w-20 shrink-0 text-xs text-muted-foreground">{VL_PLATFORM_LABEL[c.platform]}</span>
              <span className="min-w-0 flex-1 truncate">{c.name}{c.handle ? <span className="text-muted-foreground"> · {c.handle}</span> : null}</span>
              <span className={cn('rounded-md px-1.5 py-0.5 text-[11px]', c.ownerKind === 'brand' ? 'bg-[#EEEDFE] text-[#3C3489] dark:bg-[#3C3489] dark:text-[#EEEDFE]' : 'bg-[#FAECE7] text-[#712B13] dark:bg-[#712B13] dark:text-[#FAECE7]')}>{ownerName(c.ownerKind, c.ownerId)}</span>
              {c.url ? <a href={c.url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground"><ExternalLink className="size-3.5" /></a> : null}
              <button type="button" onClick={() => del.mutate(c.id, { onError: (e) => toast.error(errText(e)) })} className="text-muted-foreground hover:text-destructive"><Trash2 className="size-3.5" /></button>
            </div>
          )) : <p className="text-sm text-muted-foreground">{t('ch.empty')}</p>}
        </div>
        <div className="grid grid-cols-2 gap-2 border-t pt-3">
          <Field label={t('ch.platform')} htmlFor="ch-pf">
            <select id="ch-pf" className={selectCls} value={platform} onChange={(e) => setPlatform(e.target.value as VlPlatform)}>
              {VL_PLATFORMS.map((p) => <option key={p} value={p}>{VL_PLATFORM_LABEL[p]}</option>)}
            </select>
          </Field>
          <Field label={t('ch.owner')} htmlFor="ch-owner">
            <select id="ch-owner" className={selectCls} value={owner} onChange={(e) => setOwner(e.target.value)}>
              {data.brands.length ? <optgroup label={t('kind.brand')}>{data.brands.map((b) => <option key={b.id} value={`brand:${b.id}`}>{b.name}</option>)}</optgroup> : null}
              {data.kols.length ? <optgroup label={t('kind.kol')}>{data.kols.map((k) => <option key={k.id} value={`kol:${k.id}`}>{k.name}</option>)}</optgroup> : null}
            </select>
          </Field>
          <Field label={t('ch.name')} htmlFor="ch-name"><Input id="ch-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="TikTok Bella A" /></Field>
          <Field label={t('ch.handle')} htmlFor="ch-handle"><Input id="ch-handle" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@bella.a" /></Field>
          <Field label={t('ch.url')} htmlFor="ch-url" className="col-span-2"><Input id="ch-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.tiktok.com/@bella.a" /></Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t('btn.cancel')}</Button>
          <Button disabled={!name.trim() || !owner || add.isPending} onClick={() => {
            const [ownerKind, ownerId] = owner.split(/:(.+)/) as ['brand' | 'kol', string]
            add.mutate({ platform, name, handle, url: url.trim() || null, ownerKind, ownerId }, {
              onSuccess: () => { toast.success(t('ch.saved')); setName(''); setHandle(''); setUrl('') }, onError: (e) => toast.error(errText(e)),
            })
          }}><Plus />{t('ch.add')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
