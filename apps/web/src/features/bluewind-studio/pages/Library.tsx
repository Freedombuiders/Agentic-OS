// [BW] Thư viện video sản xuất: mọi video thành phẩm thật (đọc data/videos/**/*.meta.json qua /api/bluewind/showcase).
// Gom theo nhóm concept; rê chuột xem trước, bấm mở trình phát + hồ sơ video (concept, video gốc của đối thủ, đội làm, credit, QC).
import { useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Clapperboard, Clock, Coins, Download, ExternalLink, Eye, Film, Play, Sparkles, Subtitles, UserRound } from 'lucide-react'
import { useLocale } from '@/lib/i18n'
import { Badge, Card, CountUp, Modal, PageHeader, Tabs } from '@/features/bluewind-studio/components/ui'
import { compact, fmt, int } from '@/features/bluewind-studio/lib/utils'
import { media, useKols, useLibrary, type LibraryItem } from '@/features/bluewind-studio/real/api'

const STATUS: Record<string, { vi: string; en: string; tone: 'amber' | 'sage' | 'pink' }> = {
  'cho-duyet': { vi: 'Chờ duyệt', en: 'Awaiting review', tone: 'amber' },
  'da-duyet': { vi: 'Đã duyệt', en: 'Approved', tone: 'sage' },
  'da-dang': { vi: 'Đã đăng', en: 'Published', tone: 'pink' },
}
const dmy = (iso?: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')
const secs = (n?: number) => (n == null ? '' : n >= 60 ? `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, '0')}` : `${Math.round(n)}s`)

function VideoTile({ v, onOpen, vi }: { v: LibraryItem; onOpen: () => void; vi: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [hover, setHover] = useState(false)
  const st = v.status ? STATUS[v.status] : undefined
  return (
    <motion.div whileHover={{ y: -3 }} className="card group overflow-hidden">
      <button
        onClick={onOpen}
        onMouseEnter={() => { setHover(true); setTimeout(() => ref.current?.play().catch(() => {}), 0) }}
        onMouseLeave={() => { setHover(false); ref.current?.pause() }}
        className="relative block aspect-[9/16] w-full cursor-pointer overflow-hidden bg-black"
      >
        {v.poster && <img src={media(v.poster)} alt={v.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
        {hover && <video ref={ref} src={media(v.fileNosub ?? v.file)} muted loop playsInline preload="none" className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/5 to-black/35" />
        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          {st && <Badge tone={st.tone} className="bg-black/50 backdrop-blur">{vi ? st.vi : st.en}</Badge>}
          {v.kol && <Badge tone="pink" className="bg-black/50 backdrop-blur"><UserRound className="h-3 w-3" />KOL AI</Badge>}
        </div>
        <div className="absolute top-2 right-2 rounded-lg bg-black/55 px-1.5 py-0.5 text-[10px] text-paper/85 tabular backdrop-blur">{secs(v.durationS)}</div>
        <div className="absolute inset-x-0 bottom-0 p-3 text-left">
          <div className="line-clamp-2 text-[13px] leading-snug font-semibold text-paper">{v.title}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-paper/75">
            {v.color && <span>{v.color}</span>}
            {v.credits != null && <span className="flex items-center gap-0.5 tabular"><Coins className="h-3 w-3" />{compact(v.credits)}</span>}
            {v.source?.views != null && <span className="flex items-center gap-0.5 text-amber tabular"><Eye className="h-3 w-3" />{vi ? 'gốc' : 'orig.'} {compact(v.source.views)}</span>}
          </div>
        </div>
        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
          <span className="rounded-full bg-black/45 p-3 backdrop-blur"><Play className="h-5 w-5 text-paper" /></span>
        </div>
      </button>
    </motion.div>
  )
}

export function Detail({ v, vi, kolName }: { v: LibraryItem; vi: boolean; kolName?: string }) {
  const [sub, setSub] = useState(true)
  const src = media(sub || !v.fileNosub ? v.file : v.fileNosub)
  const st = v.status ? STATUS[v.status] : undefined
  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,330px)_1fr]">
      <div className="aspect-[9/16] max-h-[400px] overflow-hidden rounded-t-xl bg-black md:max-h-none md:rounded-l-xl md:rounded-tr-none">
        <video key={src} src={src} poster={media(v.poster)} controls autoPlay playsInline className="h-full w-full object-contain" />
      </div>
      <div className="space-y-4 p-6">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-dim">
            {v.batch && <span>{v.batch}</span>}
            {v.date && <span>· {dmy(v.date)}</span>}
            {st && <Badge tone={st.tone}>{vi ? st.vi : st.en}</Badge>}
          </div>
          <div className="mt-1 font-serif text-2xl font-semibold text-paper">{v.title}</div>
          {v.concept && <p className="mt-1 text-[13px] text-mute">{v.concept}</p>}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            [vi ? 'Thời lượng' : 'Length', secs(v.durationS)],
            [vi ? 'Màu' : 'Colour', v.color ?? '—'],
            ['Credit 79AI', v.credits != null ? int(v.credits) : '—'],
            ['QC', v.qc ? (v.qc.length > 14 ? v.qc.slice(0, 14) + '…' : v.qc) : '—'],
          ].map(([k, val]) => (
            <div key={k} className="rounded-xl border border-line bg-wine/[0.035] p-2.5" title={k === 'QC' ? v.qc : undefined}>
              <div className="text-[10.5px] text-dim">{k}</div>
              <div className="truncate text-[15px] font-semibold text-paper tabular">{val}</div>
            </div>
          ))}
        </div>
        {v.hook && (
          <div className="rounded-xl border border-pink/20 bg-pink/[0.06] p-3">
            <div className="text-[11px] font-semibold tracking-wide text-pink uppercase">{vi ? 'Câu mở' : 'Opening line'}</div>
            <p className="mt-1 text-[13.5px] leading-relaxed text-fg/90">“{v.hook}”</p>
          </div>
        )}
        {v.source?.url && (
          <a href={v.source.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-line bg-wine/[0.035] p-3 transition-colors hover:border-line-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber/15 text-amber"><Sparkles className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-dim">{vi ? 'Làm lại từ video thắng' : 'Remade from winning video'} · {v.source.channel}</div>
              <div className="truncate text-[13px] font-medium text-fg">{v.source.title}</div>
            </div>
            {v.source.views != null && <span className="text-[13px] font-semibold text-amber tabular">{compact(v.source.views)} view</span>}
            <ExternalLink className="h-3.5 w-3.5 text-dim" />
          </a>
        )}
        {kolName && <div className="text-[13px] text-mute"><UserRound className="mr-1 inline h-3.5 w-3.5 text-pink" />{vi ? 'KOL AI:' : 'AI KOL:'} <span className="text-fg">{kolName}</span></div>}
        {!!v.team?.length && (
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-dim uppercase">{vi ? 'Đội bot đã làm' : 'Bot team'}</div>
            <div className="flex flex-wrap gap-1.5">{v.team.map((t) => <Badge key={t} tone="mute">{t}</Badge>)}</div>
          </div>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          {v.fileNosub && (
            <button onClick={() => setSub((s) => !s)} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-line-2 px-3 text-xs text-fg hover:bg-wine/5">
              <Subtitles className="h-3.5 w-3.5" />{sub ? (vi ? 'Xem bản không phụ đề' : 'Without subtitles') : (vi ? 'Xem bản có phụ đề' : 'With subtitles')}
            </button>
          )}
          {[[v.file, 'MP4'], [v.fileNosub, vi ? 'MP4 không phụ đề' : 'MP4 no subs'], [v.srt, 'SRT']].filter(([p]) => p).map(([p, l]) => (
            <a key={l} href={media(p)} download className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-line-2 px-3 text-xs text-fg hover:bg-wine/5"><Download className="h-3.5 w-3.5" />{l}</a>
          ))}
        </div>
        <div className="text-[11px] text-dim">data/{v.folder}</div>
      </div>
    </div>
  )
}

export default function Library() {
  const vi = useLocale() === 'vi'
  const { data, isLoading, error } = useLibrary()
  const kols = useKols().data?.kols ?? []
  const items = data?.items ?? []
  const [group, setGroup] = useState('all')
  const [open, setOpen] = useState<LibraryItem | null>(null)
  const other = vi ? 'Khác' : 'Other'
  const groupOf = (v: LibraryItem) => v.conceptGroup ?? other
  // Gom theo nhóm concept; nhóm đông video đứng trước, "Khác" cuối. Trong nhóm: mới nhất trước.
  const byGroup = useMemo(() => {
    const m = new Map<string, LibraryItem[]>()
    for (const v of items) m.set(groupOf(v), [...(m.get(groupOf(v)) ?? []), v])
    return [...m.entries()].sort((a, b) => (a[0] === other ? 1 : b[0] === other ? -1 : b[1].length - a[1].length || a[0].localeCompare(b[0])))
  }, [items, vi])
  const shownGroups = byGroup.filter(([g]) => group === 'all' || g === group)
  const totalSec = items.reduce((s, v) => s + (v.durationS ?? 0), 0)
  const totalCredit = items.reduce((s, v) => s + (v.credits ?? 0), 0)
  const waiting = items.filter((v) => v.status === 'cho-duyet').length

  return (
    <>
      <PageHeader
        eyebrow={vi ? 'Xưởng video · dữ liệu thật' : 'Video factory · live data'}
        title={vi ? 'Thư viện video sản xuất' : 'Production video library'}
        sub={vi
          ? 'Mọi video đội bot đã làm xong, xếp theo nhóm concept. Rê chuột để xem trước, bấm để xem video gốc của đối thủ, đội làm, credit và kết quả QC.'
          : 'Every finished video from the bot team, grouped by concept. Hover to preview, click for the source competitor video, team, credits and QC.'}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { icon: Film, label: vi ? 'Video thành phẩm' : 'Finished videos', value: items.length, f: (n: number) => int(n) },
          { icon: Clock, label: vi ? 'Tổng thời lượng' : 'Total runtime', value: totalSec / 60, f: (n: number) => `${fmt(n, 1)} ${vi ? 'phút' : 'min'}` },
          { icon: Coins, label: vi ? 'Credit 79AI đã dùng' : '79AI credits used', value: totalCredit, f: (n: number) => int(n) },
          { icon: Clapperboard, label: vi ? 'Chờ chủ duyệt' : 'Awaiting review', value: waiting, f: (n: number) => int(n) },
          { icon: UserRound, label: 'KOL AI', value: kols.length, f: (n: number) => int(n) },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <div className="flex items-center gap-2 text-[11.5px] text-dim"><s.icon className="h-3.5 w-3.5 text-pink" />{s.label}</div>
            <CountUp value={s.value} format={s.f} className="num mt-1 block text-2xl text-paper" />
          </Card>
        ))}
      </div>
      {byGroup.length > 1 && (
        <Tabs className="mb-5" value={group} onChange={setGroup} items={[{ id: 'all', label: vi ? 'Tất cả concept' : 'All concepts' }, ...byGroup.map(([g, vids]) => ({ id: g, label: `${g} (${vids.length})` }))]} />
      )}
      {isLoading && <div className="text-sm text-mute">{vi ? 'Đang tải…' : 'Loading…'}</div>}
      {error && <div className="text-sm text-danger">{(error as Error).message}</div>}
      {!isLoading && !items.length && (
        <Card className="p-8 text-center text-sm text-mute">{vi ? 'Chưa có video nào. Bot thêm video bằng công cụ bluewind_thu_vien_them sau khi QC đạt.' : 'No videos yet. Bots add videos with the bluewind_thu_vien_them tool after QC passes.'}</Card>
      )}
      <div className="space-y-9">
        {shownGroups.map(([g, vids]) => (
          <section key={g}>
            <div className="mb-3 flex items-baseline gap-3">
              <h2 className="font-serif text-xl font-semibold text-paper">{g}</h2>
              <span className="text-xs text-dim">{vids.length} video · {secs(vids.reduce((s, v) => s + (v.durationS ?? 0), 0))}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
              {vids.map((v) => <VideoTile key={v.id} v={v} vi={vi} onOpen={() => setOpen(v)} />)}
            </div>
          </section>
        ))}
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} className="w-[920px] max-w-[95vw]">
        {open && <Detail v={open} vi={vi} kolName={kols.find((k) => k.id === open.kol)?.name} />}
      </Modal>
    </>
  )
}
