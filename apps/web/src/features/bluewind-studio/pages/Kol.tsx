// [BW] KOL AI: danh sách nhân vật AI của thương hiệu và hồ sơ từng người (mặt gốc, góc mặt, trang phục, bối cảnh, tính cách,
// giọng, câu cửa miệng, nên/không nên, khối khoá gương mặt cho prompt, video đã đóng). Đọc data/brain-os/6 BUSINESS BRAIN (Não Công Ty)/05 Marketing & Nội dung/45 KOL AI/<id>/kol.json.
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { motion } from 'framer-motion'
import { ArrowLeft, Check, Copy, Film, ImageIcon, Loader2, MapPin, Mic, Plus, Quote, Ruler, Shirt, Sparkles, ThumbsDown, ThumbsUp, UserRound } from 'lucide-react'
import { useLocale } from '@/lib/i18n'
import { Badge, Card, CardHead, Modal, PageHeader } from '@/features/bluewind-studio/components/ui'
import { cn } from '@/features/bluewind-studio/lib/utils'
import { media, useKols, useLibrary, type Kol, type KolImage } from '@/features/bluewind-studio/real/api'

const imgCount = (k: Kol) => (k.portrait ? 1 : 0) + (k.angles?.length ?? 0) + (k.outfits?.length ?? 0) + (k.scenes?.length ?? 0) + (k.poses?.length ?? 0)

function Pending({ label, aspect, vi }: { label: string; aspect: string; vi: boolean }) {
  return (
    <div className={cn('flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-2 bg-wine/[0.02] text-center', aspect)}>
      <Loader2 className="h-4 w-4 animate-spin text-pink/60" />
      <div className="px-2 text-[11px] text-dim">{label}</div>
      <div className="text-[10px] text-dim/70">{vi ? 'đội bot đang tạo' : 'bots generating'}</div>
    </div>
  )
}

function Gallery({ title, icon: Icon, planned, got, aspect, vi, onZoom }: { title: string; icon: typeof ImageIcon; planned: KolImage[]; got: KolImage[]; aspect: string; vi: boolean; onZoom: (i: KolImage) => void }) {
  const byLabel = new Map(got.map((g) => [g.label, g]))
  const items = planned.length ? planned : got
  if (!items.length) return null
  return (
    <Card>
      <CardHead icon={<Icon className="h-4 w-4" />} title={title} sub={`${got.length}/${items.length} ${vi ? 'ảnh' : 'images'}`} />
      <div className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-3 lg:grid-cols-6">
        {items.map((p) => {
          const g = byLabel.get(p.label)
          return (
            <div key={p.label}>
              {g ? (
                <button onClick={() => onZoom(g)} className={cn('group relative block w-full cursor-zoom-in overflow-hidden rounded-xl bg-black', aspect)}>
                  <img src={media(g.file)} alt={g.label} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.05]" />
                </button>
              ) : <Pending label={p.label} aspect={aspect} vi={vi} />}
              <div className="mt-1.5 text-[12px] font-medium text-fg">{p.label}</div>
              {p.desc && <div className="text-[11px] leading-snug text-dim">{p.desc}</div>}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function Profile({ k, vi, onBack, planned }: { k: Kol; vi: boolean; onBack: () => void; planned: NonNullable<Kol['planned']> }) {
  const lib = useLibrary().data?.items ?? []
  const videos = lib.filter((v) => v.kol === k.id)
  const [zoom, setZoom] = useState<KolImage | null>(null)
  const [copied, setCopied] = useState(false)
  const facts = [
    [UserRound, vi ? 'Tuổi' : 'Age', k.age ? `${k.age}` : '—'],
    [Ruler, vi ? 'Chiều cao' : 'Height', k.height ?? '—'],
    [MapPin, vi ? 'Sống ở' : 'Lives in', k.city ?? '—'],
    [Sparkles, vi ? 'Cung' : 'Sign', k.zodiac ?? '—'],
  ] as const
  return (
    <>
      <button onClick={onBack} className="mb-4 flex cursor-pointer items-center gap-1.5 text-xs text-mute hover:text-fg"><ArrowLeft className="h-3.5 w-3.5" />{vi ? 'Tất cả KOL AI' : 'All AI KOLs'}</button>
      <Card glow className="mb-5 overflow-hidden">
        <div className="grid gap-0 md:grid-cols-[300px_1fr]">
          <div className="relative aspect-[4/5] bg-black">
            {k.portrait ? <img src={media(k.portrait)} alt={k.name} className="h-full w-full object-cover" /> : <div className="p-4"><Pending label={vi ? 'Ảnh mặt gốc' : 'Master portrait'} aspect="aspect-[4/5]" vi={vi} /></div>}
            <div className="absolute top-3 left-3"><Badge tone="wine" className="bg-black/50 backdrop-blur">{vi ? 'Nhân vật AI' : 'AI character'}</Badge></div>
          </div>
          <div className="space-y-4 p-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-[34px] leading-none font-semibold text-paper">{k.name}</h2>
                {k.nickname && <span className="text-sm text-pink-soft">“{k.nickname}”</span>}
                <Badge tone={k.status === 'san-sang' ? 'sage' : 'amber'}>{k.status === 'san-sang' ? (vi ? 'Sẵn sàng' : 'Ready') : vi ? 'Đang dựng hồ sơ' : 'Building profile'}</Badge>
              </div>
              {k.tagline && <p className="mt-2 font-serif text-[16px] text-fg/90 italic">{k.tagline}</p>}
              {k.job && <p className="mt-1 text-[13px] text-mute">{k.job}</p>}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {facts.map(([Icon, l, v]) => (
                <div key={l} className="rounded-xl border border-line bg-wine/[0.035] p-2.5">
                  <div className="flex items-center gap-1 text-[10.5px] text-dim"><Icon className="h-3 w-3" />{l}</div>
                  <div className="mt-0.5 truncate text-[13.5px] font-semibold text-paper" title={v}>{v}</div>
                </div>
              ))}
            </div>
            {k.bio && <p className="text-[13px] leading-relaxed text-fg/85">{k.bio}</p>}
            {!!k.personality?.length && <div className="flex flex-wrap gap-1.5">{k.personality.map((p) => <Badge key={p} tone="pink">{p}</Badge>)}</div>}
            {!!k.palette?.length && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-dim">{vi ? 'Bảng màu' : 'Palette'}</span>
                {k.palette.map((c) => <span key={c} title={c} className="h-6 w-6 rounded-full ring-1 ring-wine/15" style={{ background: c }} />)}
              </div>
            )}
          </div>
        </div>
      </Card>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-fg"><Shirt className="h-4 w-4 text-pink" />{vi ? 'Phong cách' : 'Style'}</div>
          <p className="text-[12.5px] leading-relaxed text-mute">{k.style}</p>
          <div className="mt-4 mb-2 flex items-center gap-2 text-[13px] font-semibold text-fg"><Mic className="h-4 w-4 text-pink" />{vi ? 'Giọng nói' : 'Voice'}</div>
          <p className="text-[12.5px] leading-relaxed text-mute">{k.voice}</p>
        </Card>
        <Card className="p-5">
          <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-fg"><Quote className="h-4 w-4 text-pink" />{vi ? 'Câu cửa miệng' : 'Catchphrases'}</div>
          <div className="space-y-1.5">{k.catchphrases?.map((c) => <div key={c} className="rounded-lg bg-pink/[0.07] px-3 py-1.5 font-serif text-[13.5px] text-pink-soft italic">“{c}”</div>)}</div>
          {!!k.contentPillars?.length && (
            <>
              <div className="mt-4 mb-2 text-[13px] font-semibold text-fg">{vi ? 'Mảng nội dung' : 'Content pillars'}</div>
              <ul className="space-y-1 text-[12.5px] text-mute">{k.contentPillars.map((c) => <li key={c}>• {c}</li>)}</ul>
            </>
          )}
        </Card>
        <Card className="p-5">
          <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-sage-bright"><ThumbsUp className="h-4 w-4" />{vi ? 'Nên' : 'Do'}</div>
          <ul className="space-y-1 text-[12.5px] text-mute">{k.do?.map((c) => <li key={c} className="flex gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage-bright" />{c}</li>)}</ul>
          <div className="mt-4 mb-2 flex items-center gap-2 text-[13px] font-semibold text-danger"><ThumbsDown className="h-4 w-4" />{vi ? 'Không bao giờ' : 'Never'}</div>
          <ul className="space-y-1 text-[12.5px] text-mute">{k.dont?.map((c) => <li key={c}>✕ {c}</li>)}</ul>
        </Card>
      </div>

      <div className="space-y-5">
        <Gallery title={vi ? 'Góc mặt & dáng' : 'Face angles'} icon={UserRound} planned={planned.angles} got={k.angles ?? []} aspect="aspect-[4/5]" vi={vi} onZoom={setZoom} />
        <Gallery title={vi ? 'Tủ đồ' : 'Wardrobe'} icon={Shirt} planned={planned.outfits} got={k.outfits ?? []} aspect="aspect-[4/5]" vi={vi} onZoom={setZoom} />
        <Gallery title={vi ? 'Bối cảnh quen thuộc' : 'Signature settings'} icon={MapPin} planned={planned.scenes} got={k.scenes ?? []} aspect="aspect-[9/16]" vi={vi} onZoom={setZoom} />

        <Card>
          <CardHead icon={<Film className="h-4 w-4" />} title={vi ? `Video ${k.name} đã đóng` : `Videos featuring ${k.name}`} sub={`${videos.length} video`} />
          <div className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-4 lg:grid-cols-6">
            {videos.map((v) => (
              <div key={v.id}>
                <video src={media(v.file)} poster={media(v.poster)} controls playsInline preload="none" className="aspect-[9/16] w-full rounded-xl bg-black object-cover" />
                <div className="mt-1.5 line-clamp-2 text-[12px] font-medium text-fg">{v.title}</div>
              </div>
            ))}
            {!videos.length && <div className="col-span-2"><Pending label={vi ? 'Video review German Trainer 30 giây' : '30s German Trainer review'} aspect="aspect-[9/16]" vi={vi} /></div>}
          </div>
        </Card>

        {k.appearanceLock && (
          <Card>
            <CardHead
              icon={<Sparkles className="h-4 w-4" />}
              title={vi ? 'Khối khoá gương mặt (dán vào mọi prompt)' : 'Face-lock block (paste into every prompt)'}
              sub={vi ? 'Bot chép nguyên văn khối này và đính ảnh mặt gốc khi tạo ảnh hoặc video, để mọi cảnh giữ đúng một gương mặt.' : 'Bots paste this verbatim and attach the master portrait so every shot keeps one face.'}
              right={<button onClick={() => { navigator.clipboard.writeText(k.appearanceLock ?? ''); setCopied(true); setTimeout(() => setCopied(false), 1500) }} className="flex cursor-pointer items-center gap-1 rounded-lg border border-line-2 px-2 py-1 text-[11px] text-fg hover:bg-wine/5">{copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}{copied ? (vi ? 'Đã chép' : 'Copied') : vi ? 'Chép' : 'Copy'}</button>}
            />
            <pre className="mx-5 mb-5 rounded-xl border border-line bg-wine/[0.035] p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-fg/80">{k.appearanceLock}</pre>
          </Card>
        )}
        <div className="text-[11px] text-dim">data/{k.folder}/kol.json</div>
      </div>

      <Modal open={!!zoom} onClose={() => setZoom(null)} className="max-w-[90vw]">
        {zoom && (
          <div>
            <img src={media(zoom.file)} alt={zoom.label} className="max-h-[80vh] w-auto rounded-t-[18px]" />
            <div className="p-4"><div className="text-[13px] font-semibold text-paper">{zoom.label}</div>{zoom.desc && <div className="text-[12px] text-mute">{zoom.desc}</div>}</div>
          </div>
        )}
      </Modal>
    </>
  )
}

export default function KolPage() {
  const vi = useLocale() === 'vi'
  const { data, isLoading } = useKols()
  const [sp, setSp] = useSearchParams()
  const kols = data?.kols ?? []
  const sel = kols.find((k) => k.id === sp.get('id'))
  // planned: danh sách ảnh dự kiến trong kol.json (kể cả ảnh chưa tạo) để hiện ô "đang tạo".
  if (sel) return <Profile k={sel} vi={vi} planned={sel.planned ?? { angles: [], outfits: [], scenes: [], poses: [] }} onBack={() => setSp({})} />
  return (
    <>
      <PageHeader
        eyebrow={vi ? 'Thương hiệu · KOL AI' : 'Brand · AI KOLs'}
        title={vi ? 'Đội KOL AI của MyAgenticOS' : "MyAgenticOS AI KOL roster"}
        sub={vi
          ? 'Mỗi KOL AI là một nhân vật cố định: gương mặt, dáng, tủ đồ, bối cảnh, tính cách và giọng nói riêng. Đội bot dùng hồ sơ này để mọi video giữ đúng một con người.'
          : 'Each AI KOL is a fixed character with a face, wardrobe, settings, personality and voice. Bots use the profile so every video keeps the same person.'}
      />
      {isLoading && <div className="text-sm text-mute">{vi ? 'Đang tải…' : 'Loading…'}</div>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kols.map((k) => (
          <motion.button key={k.id} whileHover={{ y: -4 }} onClick={() => setSp({ id: k.id })} className="card group cursor-pointer overflow-hidden text-left">
            <div className="relative aspect-[4/5] bg-black">
              {k.portrait ? <img src={media(k.portrait)} alt={k.name} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" /> : <div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-pink/50" /></div>}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
              <div className="absolute top-2 left-2"><Badge tone={k.status === 'san-sang' ? 'sage' : 'amber'} className="bg-black/50 backdrop-blur">{k.status === 'san-sang' ? (vi ? 'Sẵn sàng' : 'Ready') : vi ? 'Đang dựng' : 'Building'}</Badge></div>
              <div className="absolute inset-x-0 bottom-0 p-4">
                <div className="font-serif text-2xl font-semibold text-paper">{k.name}</div>
                <div className="text-[12px] text-paper/75">{[k.age && `${k.age} ${vi ? 'tuổi' : 'y/o'}`, k.height, k.city?.split(' (')[0]].filter(Boolean).join(' · ')}</div>
              </div>
            </div>
            <div className="space-y-2 p-4">
              {k.tagline && <div className="line-clamp-2 text-[12.5px] text-fg/85 italic">{k.tagline}</div>}
              <div className="flex flex-wrap gap-1">{k.personality?.slice(0, 3).map((p) => <Badge key={p} tone="mute">{p.split(/[,:]/)[0]}</Badge>)}</div>
              <div className="flex gap-3 text-[11px] text-dim"><span><ImageIcon className="mr-0.5 inline h-3 w-3" />{imgCount(k)} {vi ? 'ảnh' : 'images'}</span><span><Film className="mr-0.5 inline h-3 w-3" />{k.videos?.length ?? 0} video</span></div>
            </div>
          </motion.button>
        ))}
        <div className="flex aspect-auto min-h-[300px] flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-line-2 p-6 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink/10 text-pink"><Plus className="h-5 w-5" /></span>
          <div className="text-[13px] font-semibold text-fg">{vi ? 'Thêm KOL AI mới' : 'Add a new AI KOL'}</div>
          <p className="text-[11.5px] leading-relaxed text-dim">{vi ? 'Giao GenBot: "tạo KOL AI mới theo mẫu Kim Ly", kèm tên, tuổi, tính cách, phong cách. Đội bot viết hồ sơ và tạo bộ ảnh vào data/brain-os/6 BUSINESS BRAIN (Não Công Ty)/05 Marketing & Nội dung/45 KOL AI/.' : 'Ask GenBot to "create a new AI KOL like Kim Ly" with a name, age, personality and style.'}</p>
        </div>
      </div>
    </>
  )
}
