// [BW] Radar đối thủ (dữ liệu thật): Dream 100 quét kênh giày mỗi sáng → video thắng (hệ số outlier) → bot phân tích, viết
// kịch bản làm lại → chủ duyệt → bot sản xuất → Thư viện video. Đọc /api/bluewind/showcase/{radar,remakes}.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { motion } from 'framer-motion'
import { Check, ChevronDown, ExternalLink, Eye, Flame, Heart, Library, Loader2, MessageCircle, PenLine, Radar as RadarIcon, RefreshCw, ScanSearch, ShieldCheck, Sparkles, Users, X } from 'lucide-react'
import { useLocale } from '@/lib/i18n'
import { Badge, Button, Card, CardHead, CountUp, Dot, Modal, PageHeader, Tabs } from '@/features/bluewind-studio/components/ui'
import { cn, compact, fmt, int } from '@/features/bluewind-studio/lib/utils'
import { GROUP_COLOR, GROUP_EN, GROUP_ORDER, useRadar, useRemakeStatus, useRemakes, useScanNow, type RadarChannel, type RadarVideo, type Remake } from '@/features/bluewind-studio/real/api'
import { thumbSrc } from '@/features/dream/dream-api'

const PLATFORM: Record<string, string> = { tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn' }
const ago = (iso: string | null, vi: boolean) => {
  if (!iso) return ''
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000
  if (h < 1) return vi ? 'vừa xong' : 'just now'
  if (h < 24) return vi ? `${Math.round(h)} giờ trước` : `${Math.round(h)}h ago`
  return vi ? `${Math.round(h / 24)} ngày trước` : `${Math.round(h / 24)}d ago`
}
const groupLabel = (g: string | null, vi: boolean) => (g ? (vi ? g : GROUP_EN[g] ?? g) : vi ? 'Chưa xếp nhóm' : 'Ungrouped')

function Thumb({ v, className }: { v: Pick<RadarVideo, 'thumb' | 'title' | 'channelName' | 'group'>; className?: string }) {
  const [bad, setBad] = useState(false)
  if (v.thumb && !bad) return <img src={v.thumb} alt={v.title} loading="lazy" onError={() => setBad(true)} className={cn('h-full w-full object-cover', className)} />
  const c = GROUP_COLOR[v.group ?? ''] ?? '#EA580C'
  return (
    <div className={cn('flex h-full w-full flex-col justify-end p-3', className)} style={{ background: `radial-gradient(120% 80% at 20% 10%, ${c}44, transparent 60%), linear-gradient(160deg,#22262C,#121416)` }}>
      <div className="line-clamp-4 font-serif text-[13px] font-semibold text-paper/90">{v.title || v.channelName}</div>
    </div>
  )
}

function Pipeline({ vi, d, remakes }: { vi: boolean; d: NonNullable<ReturnType<typeof useRadar>['data']>; remakes: Remake[] }) {
  const running = d.lastRun?.status === 'running'
  const steps = [
    { icon: ScanSearch, t: d.schedule.enabled ? d.schedule.time : '—', title: vi ? 'Quét đối thủ' : 'Scan competitors', n: `${d.counts.channels} ${vi ? 'kênh' : 'channels'}`, live: running },
    { icon: Flame, t: '07:00', title: vi ? 'Lọc video thắng' : 'Find winners', n: `${d.counts.winners} video ≥3×` },
    { icon: PenLine, t: '07:00', title: vi ? 'Phân tích + viết kịch bản' : 'Analyse + script', n: `${remakes.length} ${vi ? 'kịch bản' : 'scripts'}` },
    { icon: ShieldCheck, t: vi ? 'chủ' : 'owner', title: vi ? 'Chủ duyệt' : 'Owner approves', n: `${d.counts.remakes} ${vi ? 'chờ duyệt' : 'waiting'}` },
    { icon: Sparkles, t: vi ? 'sau duyệt' : 'on approval', title: vi ? 'Đội bot sản xuất' : 'Bots produce', n: `${d.counts.approved} ${vi ? 'đang làm' : 'in progress'}` },
    { icon: Library, t: '', title: vi ? 'Thư viện video' : 'Video library', n: `${d.counts.produced} video`, to: '/bluewind/factory' },
  ]
  return (
    <Card className="mb-6 overflow-hidden">
      <CardHead
        icon={<RadarIcon className="h-4 w-4" />}
        title={vi ? 'Quy trình tự động mỗi ngày' : 'Daily automated flow'}
        sub={vi ? 'Nghiên cứu và viết kịch bản tự chạy mỗi sáng. Sản xuất chỉ chạy sau khi chủ bấm Duyệt.' : 'Research and scripting run every morning; production starts only after the owner approves.'}
        right={d.lastRun && <span className="flex items-center gap-1.5 text-[11.5px] text-mute">{running ? <Dot color="#D97706" /> : <Dot pulse={false} />}{vi ? 'Lượt quét cuối' : 'Last scan'}: {ago(d.lastRun.startedAt, vi)}{running ? (vi ? ' · đang quét' : ' · running') : ''}</span>}
      />
      <div className="grid grid-cols-2 gap-px bg-line md:grid-cols-6">
        {steps.map((s, i) => {
          const body = (
            <div className={cn('relative h-full bg-card p-4', s.live && 'bg-amber/[0.06]')}>
              <div className="flex items-center justify-between">
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl bg-pink/10 text-pink', s.live && 'bg-amber/15 text-amber')}>{s.live ? <Loader2 className="h-4 w-4 animate-spin" /> : <s.icon className="h-4 w-4" />}</span>
                <span className="text-[10.5px] text-dim tabular">{s.t}</span>
              </div>
              <div className="mt-2.5 text-[12.5px] font-semibold text-fg">{i + 1}. {s.title}</div>
              <div className="mt-0.5 text-[12px] text-pink-soft tabular">{s.n}</div>
            </div>
          )
          return s.to ? <Link key={i} to={s.to} className="hover:brightness-125">{body}</Link> : <div key={i}>{body}</div>
        })}
      </div>
    </Card>
  )
}

function RemakeCard({ r, vi }: { r: Remake; vi: boolean }) {
  const [open, setOpen] = useState(false)
  const m = useRemakeStatus()
  const STATUS: Record<Remake['status'], [string, string, 'amber' | 'sage' | 'pink' | 'mute' | 'danger']> = {
    'de-xuat': ['Chờ duyệt', 'Awaiting approval', 'amber'],
    'da-duyet': ['Đã duyệt · chờ sản xuất', 'Approved · queued', 'sage'],
    'dang-san-xuat': ['Đang sản xuất', 'In production', 'pink'],
    xong: ['Đã xong', 'Done', 'sage'],
    bo: ['Đã bỏ', 'Rejected', 'mute'],
  }
  const st = STATUS[r.status]
  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr]">
        <a href={r.source.url} target="_blank" rel="noreferrer" className="relative block aspect-[9/16] overflow-hidden bg-black">
          <Thumb v={{ thumb: thumbSrc(r.source.thumbnail, r.source.videoId) ?? null, title: r.source.title, channelName: r.source.channel, group: null }} />
          {r.source.ratio != null && <span className="absolute top-1.5 left-1.5 flex items-center gap-0.5 rounded-md bg-pink px-1 py-0.5 text-[10px] font-bold text-wine"><Flame className="h-3 w-3" />{fmt(r.source.ratio, 1)}×</span>}
        </a>
        <div className="min-w-0 space-y-2 p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={st[2]}>{vi ? st[0] : st[1]}</Badge>
            {r.scores?.viral != null && <Badge tone="gold">Viral {r.scores.viral}/10</Badge>}
            {r.scores?.conversion != null && <Badge tone="sage">{vi ? 'Chuyển đổi' : 'Conversion'} {r.scores.conversion}/10</Badge>}
            {r.kol && <Badge tone="pink">KOL: {r.kol}</Badge>}
          </div>
          <div className="font-serif text-[17px] leading-snug font-semibold text-paper">{r.concept}</div>
          <div className="text-[11.5px] text-dim">{vi ? 'Từ' : 'From'} {r.source.channel}{r.source.views != null ? ` · ${compact(r.source.views)} view` : ''} · {r.by ?? 'bot'} · {ago(r.createdAt, vi)}</div>
          <div className="text-[12.5px] text-fg/90"><span className="text-pink-soft">Hook:</span> “{r.hook}”</div>
          <div className="text-[12px] leading-relaxed text-mute"><span className="text-amber">{vi ? 'Vì sao thắng:' : 'Why it won:'}</span> {r.whyWin}</div>
          <button onClick={() => setOpen((o) => !o)} className="flex cursor-pointer items-center gap-1 text-[11.5px] text-pink-soft hover:underline">
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />{vi ? 'Kịch bản đầy đủ' : 'Full script'}
          </button>
          {open && <pre className="max-h-72 overflow-auto rounded-xl border border-line bg-wine/[0.035] p-3 font-sans text-[12px] leading-relaxed whitespace-pre-wrap text-fg/90">{r.script}</pre>}
          {r.status === 'de-xuat' && (
            <div className="flex gap-2 pt-1">
              <Button size="sm" variant="primary" disabled={m.isPending} onClick={() => m.mutate({ id: r.id, status: 'da-duyet' })}><Check className="h-3.5 w-3.5" />{vi ? 'Duyệt, cho sản xuất' : 'Approve for production'}</Button>
              <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: r.id, status: 'bo' })}><X className="h-3.5 w-3.5" />{vi ? 'Bỏ' : 'Reject'}</Button>
            </div>
          )}
          {m.data?.started && <div className="text-[11.5px] text-sage-bright">{vi ? 'Đã gọi đội bot sản xuất.' : 'Production bots started.'}</div>}
          {r.libraryId && <Link to="/bluewind/factory" className="text-[11.5px] text-sage-bright hover:underline">{vi ? 'Xem video trong Thư viện →' : 'See video in Library →'}</Link>}
        </div>
      </div>
    </Card>
  )
}

function WinnerCard({ v, rank, vi, onOpen }: { v: RadarVideo; rank: number; vi: boolean; onOpen: () => void }) {
  return (
    <motion.div whileHover={{ y: -3 }} className="card group overflow-hidden">
      <button onClick={onOpen} className="relative block aspect-[9/16] w-full cursor-pointer overflow-hidden bg-black">
        <Thumb v={v} className="transition-transform duration-700 group-hover:scale-[1.04]" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/5 to-black/40" />
        <div className="absolute top-2 left-2 flex items-center gap-1.5">
          <span className="flex h-6 min-w-6 items-center justify-center rounded-lg bg-black/60 px-1 text-[11px] font-bold text-paper backdrop-blur">#{rank}</span>
          {v.ratio != null && <span className="flex items-center gap-0.5 rounded-lg bg-pink px-1.5 py-0.5 text-[11px] font-bold text-wine"><Flame className="h-3 w-3" />{fmt(v.ratio, 1)}×</span>}
        </div>
        <div className="absolute top-2 right-2 rounded-lg bg-black/55 px-1.5 py-0.5 text-[10px] text-paper/80 backdrop-blur">{PLATFORM[v.platform] ?? v.platform}</div>
        {v.remakeStatus && <div className="absolute top-9 left-2"><Badge tone="sage" className="bg-black/55 backdrop-blur"><PenLine className="h-3 w-3" />{vi ? 'Có kịch bản' : 'Scripted'}</Badge></div>}
        <div className="absolute inset-x-0 bottom-0 p-3 text-left">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-paper/90">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: GROUP_COLOR[v.group ?? ''] ?? '#EA580C' }} />
            <span className="truncate">{v.channelName}</span>
          </div>
          <div className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug font-semibold text-paper">{v.title || '—'}</div>
          <div className="mt-1.5 flex items-center gap-2.5 text-[10.5px] text-paper/80 tabular">
            {v.views != null && <span className="flex items-center gap-0.5"><Eye className="h-3 w-3" />{compact(v.views)}</span>}
            {v.likes != null && <span className="flex items-center gap-0.5"><Heart className="h-3 w-3" />{compact(v.likes)}</span>}
            <span className="ml-auto text-paper/60">{ago(v.postedAt, vi)}</span>
          </div>
        </div>
      </button>
    </motion.div>
  )
}

function ChannelRow({ c, vi }: { c: RadarChannel; vi: boolean }) {
  return (
    <a href={c.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-wine/[0.04]">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-wine/5 text-[10px] font-bold text-mute">{(PLATFORM[c.platform] ?? c.platform).slice(0, 2).toUpperCase()}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium text-fg">{c.name}</div>
        <div className="truncate text-[11px] text-dim">@{c.handle}{c.followers != null ? ` · ${compact(c.followers)} ${vi ? 'theo dõi' : 'followers'}` : ''}</div>
      </div>
      <div className="text-right text-[11px] tabular">
        {c.lastError ? <span className="text-danger" title={c.lastError}>{vi ? 'lỗi quét' : 'scan error'}</span> : c.lastScanAt ? (
          <>
            <div className="text-mute">{c.videos} video{c.outliers ? <span className="text-pink-soft"> · {c.outliers} {vi ? 'thắng' : 'wins'}</span> : null}</div>
            {c.medianViews != null && <div className="text-dim">{vi ? 'trung vị' : 'median'} {compact(c.medianViews)}</div>}
          </>
        ) : <span className="text-dim">{vi ? 'chờ quét' : 'queued'}</span>}
      </div>
    </a>
  )
}

export default function RadarLive() {
  const vi = useLocale() === 'vi'
  const { data, isLoading, error } = useRadar()
  const rm = useRemakes().data?.remakes ?? []
  const scan = useScanNow()
  const [group, setGroup] = useState('all')
  const [open, setOpen] = useState<RadarVideo | null>(null)
  const videos = useMemo(() => (data?.videos ?? []).filter((v) => group === 'all' || v.group === group), [data, group])
  const winners = videos.filter((v) => (v.ratio ?? 0) >= 2).slice(0, 24)
  const list = winners.length ? winners : videos.slice(0, 24)
  const pending = rm.filter((r) => r.status === 'de-xuat')
  const active = rm.filter((r) => r.status === 'da-duyet' || r.status === 'dang-san-xuat' || r.status === 'xong').slice(0, 6)
  const groups = useMemo(() => {
    const m = new Map<string, RadarChannel[]>()
    for (const c of data?.channels ?? []) m.set(c.group ?? '', [...(m.get(c.group ?? '') ?? []), c])
    const rank = (g: string) => (GROUP_ORDER.includes(g) ? GROUP_ORDER.indexOf(g) : 99)
    return [...m.entries()].sort((a, b) => rank(a[0]) - rank(b[0]))
  }, [data])

  if (isLoading) return <div className="text-sm text-mute">{vi ? 'Đang tải…' : 'Loading…'}</div>
  if (error || !data) return <div className="text-sm text-danger">{(error as Error)?.message}</div>
  const running = data.lastRun?.status === 'running'

  return (
    <>
      <PageHeader
        eyebrow={vi ? 'Radar đối thủ · Dream 100 · dữ liệu thật' : 'Competitor radar · Dream 100 · live data'}
        title={vi ? 'Video bán giày đang thắng' : 'Winning shoe sales videos'}
        sub={vi
          ? `Theo dõi ${data.counts.channels} kênh: thương hiệu giày nữ Việt Nam, shop và KOC TikTok Shop, thương hiệu retro quốc tế. Video "thắng" là video có lượt xem gấp nhiều lần trung vị của chính kênh đó.`
          : `Tracking ${data.counts.channels} channels: Vietnamese women's shoe brands, TikTok Shop sellers and creators, international retro brands. A "winner" gets many times its own channel's median views.`}
        right={
          <div className="flex items-center gap-2">
            <Badge tone={data.schedule.enabled ? 'sage' : 'mute'}>{data.schedule.enabled ? (vi ? `Tự quét ${data.schedule.time} mỗi ngày` : `Auto-scan daily ${data.schedule.time}`) : vi ? 'Chưa bật lịch quét' : 'Schedule off'}</Badge>
            <Button variant="outline" size="sm" disabled={running || scan.isPending} onClick={() => scan.mutate()}>
              <RefreshCw className={cn('h-3.5 w-3.5', running && 'animate-spin')} />{running ? (vi ? 'Đang quét…' : 'Scanning…') : vi ? 'Quét ngay' : 'Scan now'}
            </Button>
          </div>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { icon: Users, l: vi ? 'Kênh đối thủ' : 'Competitor channels', v: data.counts.channels },
          { icon: Eye, l: vi ? 'Video đã thu' : 'Videos captured', v: data.counts.videos },
          { icon: Flame, l: vi ? 'Video thắng (≥3×, 45 ngày)' : 'Winners (≥3×, 45 days)', v: data.counts.winners },
          { icon: PenLine, l: vi ? 'Kịch bản chờ duyệt' : 'Scripts awaiting approval', v: data.counts.remakes },
        ].map((s) => (
          <Card key={s.l} className="p-4">
            <div className="flex items-center gap-2 text-[11.5px] text-dim"><s.icon className="h-3.5 w-3.5 text-pink" />{s.l}</div>
            <CountUp value={s.v} format={(n) => int(n)} className="num mt-1 block text-2xl text-paper" />
          </Card>
        ))}
      </div>
      <Pipeline vi={vi} d={data} remakes={rm} />

      <section className="mb-8">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-serif text-xl font-semibold text-paper">{vi ? 'Kịch bản làm lại chờ duyệt' : 'Remake scripts awaiting approval'}</h2>
          <span className="text-xs text-dim">{vi ? 'Bot viết mỗi sáng, đã qua Brand Guard R1–R7' : 'Written each morning by bots, checked against Brand Guard R1–R7'}</span>
        </div>
        {pending.length ? (
          <div className="grid gap-3 lg:grid-cols-2">{pending.map((r) => <RemakeCard key={r.id} r={r} vi={vi} />)}</div>
        ) : (
          <Card className="p-5 text-[13px] text-mute">{vi ? 'Chưa có kịch bản mới. Sau lượt quét, đội bot chọn các video thắng, phân tích và đề xuất kịch bản ở đây lúc 07:00.' : 'No new scripts yet. After each scan the bots pick winners, analyse them and propose scripts here at 07:00.'}</Card>
        )}
        {!!active.length && (
          <>
            <div className="mt-5 mb-2.5 text-[12.5px] font-semibold text-pink-soft">{vi ? 'Đã duyệt / đang sản xuất' : 'Approved / in production'}</div>
            <div className="grid gap-3 lg:grid-cols-2">{active.map((r) => <RemakeCard key={r.id} r={r} vi={vi} />)}</div>
          </>
        )}
      </section>

      <section className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold text-paper">{vi ? 'Video thắng của đối thủ' : 'Competitor winning videos'}</h2>
          <Tabs value={group} onChange={setGroup} items={[{ id: 'all', label: vi ? 'Tất cả' : 'All' }, ...GROUP_ORDER.map((g) => ({ id: g, label: groupLabel(g, vi) }))]} />
        </div>
        {list.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {list.map((v, i) => <WinnerCard key={v.id} v={v} rank={i + 1} vi={vi} onOpen={() => setOpen(v)} />)}
          </div>
        ) : (
          <Card className="flex items-center gap-3 p-5 text-[13px] text-mute">
            {running && <Loader2 className="h-4 w-4 animate-spin text-amber" />}
            {running ? (vi ? 'Đang quét lần đầu 48 kênh, video sẽ hiện dần ở đây.' : 'First scan of the channels is running; videos will appear here.') : vi ? 'Chưa có video. Bấm Quét ngay.' : 'No videos yet. Click Scan now.'}
          </Card>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-serif text-xl font-semibold text-paper">{vi ? `${data.counts.channels} kênh đang theo dõi` : `${data.counts.channels} tracked channels`}</h2>
          <Link to="/content/dream100" className="text-xs text-pink-soft hover:underline">{vi ? 'Quản lý ở Dream 100 →' : 'Manage in Dream 100 →'}</Link>
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          {groups.map(([g, chans]) => (
            <Card key={g} className="p-2">
              <div className="flex items-center gap-2 px-3 pt-2 pb-1.5 text-[12.5px] font-semibold text-fg">
                <span className="h-2 w-2 rounded-full" style={{ background: GROUP_COLOR[g] ?? '#71717A' }} />{groupLabel(g || null, vi)}<span className="font-normal text-dim">· {chans.length}</span>
              </div>
              <div className="max-h-[420px] overflow-y-auto">{chans.map((c) => <ChannelRow key={c.id} c={c} vi={vi} />)}</div>
            </Card>
          ))}
        </div>
      </section>

      <Modal open={!!open} onClose={() => setOpen(null)} className="w-[760px] max-w-[95vw]">
        {open && (
          <div className="grid grid-cols-1 md:grid-cols-[260px_1fr]">
            <div className="aspect-[9/16] max-h-[380px] overflow-hidden rounded-t-xl bg-black md:max-h-none md:rounded-l-xl md:rounded-tr-none"><Thumb v={open} /></div>
            <div className="space-y-4 p-5 sm:p-6">
              <div>
                <div className="text-xs text-dim">{open.channelName} · {groupLabel(open.group, vi)} · {PLATFORM[open.platform] ?? open.platform} · {ago(open.postedAt, vi)}</div>
                <div className="mt-1 font-serif text-xl font-semibold text-paper">{open.title || '—'}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  [vi ? 'Lượt xem' : 'Views', open.views != null ? compact(open.views) : '—'],
                  [vi ? 'Thích' : 'Likes', open.likes != null ? compact(open.likes) : '—'],
                  [vi ? 'Bình luận' : 'Comments', open.comments != null ? compact(open.comments) : '—'],
                  [vi ? 'Gấp trung vị' : 'vs median', open.ratio != null ? `${fmt(open.ratio, 1)}×` : '—'],
                ].map(([k, val]) => (
                  <div key={k} className="rounded-xl border border-line bg-wine/[0.035] p-2.5">
                    <div className="text-[10.5px] text-dim">{k}</div>
                    <div className="num text-lg text-paper">{val}</div>
                  </div>
                ))}
              </div>
              {open.median != null && <p className="text-[12.5px] text-mute">{vi ? `Video thường của kênh này đạt khoảng ${compact(open.median)} view. Video này gấp ${fmt(open.ratio ?? 0, 1)} lần, nên là ứng viên để làm lại.` : `This channel's typical video gets about ${compact(open.median)} views; this one is ${fmt(open.ratio ?? 0, 1)}× that.`}</p>}
              {open.remakeStatus && <Badge tone="sage"><PenLine className="h-3 w-3" />{vi ? 'Đã có kịch bản làm lại' : 'Remake script exists'}</Badge>}
              <a href={open.url} target="_blank" rel="noreferrer" className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-pink-soft to-pink py-2.5 text-sm font-semibold text-wine">
                <ExternalLink className="h-4 w-4" />{vi ? 'Mở video gốc' : 'Open original video'}
              </a>
              <div className="flex items-start gap-2 text-[11.5px] text-dim"><MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{vi ? 'Video đối thủ chỉ để phân tích. Bản làm lại là video mới cho German Trainer, không cắt hay chép cảnh, nhạc của họ.' : 'Competitor videos are for analysis only; remakes are new videos, never cut from theirs.'}</div>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
