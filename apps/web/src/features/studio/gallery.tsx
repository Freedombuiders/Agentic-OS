import { useMemo, useState } from 'react'
import { Check, Clock, Play, Search, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { VIRAL_TEMPLATE_CATEGORIES, type StudioCategory, type StudioKind, type StudioTemplate } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { studioI18n } from '@/i18n/studio'
import { cn } from '@/lib/utils'
import type { Picked } from './studio-page'
import { useTemplates } from './studio-api'
import { RunsOn, useBotNames } from './runs-on'
import { Preview } from './thumb'
import { FinishedVideos, useFinishedCount } from './finished-videos'

const MAX = 12
const CATEGORY_KEYS = {
  faceless: 'gallery.cat.faceless', ads: 'gallery.cat.ads', 'multi-style': 'gallery.cat.multi-style', 'viet-nam': 'gallery.cat.viet-nam', edit: 'gallery.cat.edit',
  ghost: 'gallery.cat.ghost', 'ghost-preset': 'gallery.cat.ghost-preset',
  'flow-viral': 'gallery.cat.flow-viral', 'flow-kol': 'gallery.cat.flow-kol', 'flow-fashion': 'gallery.cat.flow-fashion', 'flow-motion': 'gallery.cat.flow-motion',
  'flow-review': 'gallery.cat.flow-review', 'flow-story': 'gallery.cat.flow-story', 'flow-lifestyle': 'gallery.cat.flow-lifestyle',
  'flow-explainer': 'gallery.cat.flow-explainer', 'flow-tech': 'gallery.cat.flow-tech',
  'viral-animals': 'gallery.cat.viral-animals',
  'viral-fantasy': 'gallery.cat.viral-fantasy',
  'viral-comedy': 'gallery.cat.viral-comedy',
  'viral-sports': 'gallery.cat.viral-sports',
  'viral-art': 'gallery.cat.viral-art',
  'viral-asmr': 'gallery.cat.viral-asmr',
  'viral-nature': 'gallery.cat.viral-nature',
  'viral-family': 'gallery.cat.viral-family',
  'viral-diy': 'gallery.cat.viral-diy',
  'viral-emotion': 'gallery.cat.viral-emotion',
  'viral-history': 'gallery.cat.viral-history',
  'viral-food': 'gallery.cat.viral-food',
  'viral-mixed': 'gallery.cat.viral-mixed',
} as const satisfies Record<StudioCategory, string>
/**
 * Tab của thư viện. "footage" gộp mọi kiểu edit clip tự quay (Talking Head Editor + edit đơn giản của LumReels): dùng nhiều
 * nhất trong các mẫu dựng. Video thành phẩm mở mặc định; mỗi kind mẫu vẫn giao cho bot riêng.
 */
type Tab = 'finished' | 'footage' | 'motion' | 'flow' | 'viral'
const TABS = [
  { id: 'finished', key: 'gallery.kind.finished', kinds: [] },
  { id: 'footage', key: 'gallery.kind.footage', kinds: ['ghost', 'edit'] },
  { id: 'motion', key: 'gallery.kind.motion', kinds: ['motion'] },
  { id: 'flow', key: 'gallery.kind.flow', kinds: ['flow'] },
  { id: 'viral', key: 'gallery.kind.viral', kinds: ['viral'] },
] as const satisfies readonly { id: Tab; key: string; kinds: readonly StudioKind[] }[]
/** Nhóm lọc trong từng tab, theo thứ tự hiện. */
const CATS_OF: Record<Tab, StudioCategory[]> = {
  finished: [],
  footage: ['ghost', 'ghost-preset', 'edit'],
  motion: ['faceless', 'ads', 'multi-style', 'viet-nam'],
  flow: ['flow-viral', 'flow-kol', 'flow-fashion', 'flow-motion', 'flow-review', 'flow-story', 'flow-lifestyle', 'flow-explainer', 'flow-tech'],
  viral: VIRAL_TEMPLATE_CATEGORIES.map((c) => `viral-${c}` as const),
}
const KIND_ORDER: Record<StudioKind, number> = { ghost: 0, edit: 1, motion: 2, flow: 3, viral: 4 }
const CAT_ORDER = (c: StudioCategory) => (c === 'ghost' ? 0 : c === 'ghost-preset' ? 1 : 2)
const keyOf = (t: StudioTemplate) => `${t.kind}:${t.ref}`
type Level = 'all' | 'easy' | 'mid' | 'hard'
const LEVELS: { id: Level; key: 'gallery.level.all' | 'gallery.level.easy' | 'gallery.level.mid' | 'gallery.level.hard' }[] = [
  { id: 'all', key: 'gallery.level.all' }, { id: 'easy', key: 'gallery.level.easy' }, { id: 'mid', key: 'gallery.level.mid' }, { id: 'hard', key: 'gallery.level.hard' },
]
const levelOf = (d: number | null): Level => (d == null ? 'mid' : d <= 2 ? 'easy' : d === 3 ? 'mid' : 'hard')
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()

function Dots({ n }: { n: number }) {
  const tr = studioI18n.useT()
  return (
    <span className="inline-flex items-center gap-0.5" title={tr('gallery.difficultyTitle', { n })}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={cn('size-1.5 rounded-full', i <= n ? 'bg-primary' : 'bg-muted-foreground/25')} />)}
    </span>
  )
}

/** Mã mẫu, nhóm và số bước/thời lượng/khung trên ảnh của mẫu Flow (giống thẻ ở Freedom OS). */
function FlowOverlay({ t }: { t: StudioTemplate }) {
  const tr = studioI18n.useT()
  const f = t.flow!
  const chip = 'inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm'
  return (
    <>
      <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1">
        <span className="rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-white">{f.code}</span>
        <span className="rounded-md bg-black/45 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/90">{tr(CATEGORY_KEYS[t.category])}</span>
      </div>
      {f.blocker ? (
        <span className={cn(chip, 'absolute left-2 top-9 bg-amber-500/85')}>{f.skill ? tr('gallery.flowSkill') : tr('gallery.flowNeedsFal')}</span>
      ) : f.skill ? (
        <span className={cn(chip, 'absolute left-2 top-9 bg-indigo-600/80')}>{tr('gallery.flowSkillReady')}</span>
      ) : null}
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap gap-1">
        {f.steps ? <span className={chip}><Sparkles className="size-3" />{tr('gallery.flowSteps', { n: f.steps })}</span> : null}
        {f.outputS ? <span className={chip}><Clock className="size-3" />{tr('gallery.flowSeconds', { n: f.outputS })}</span> : null}
        <span className={chip}>{f.aspect}</span>
      </div>
    </>
  )
}

/** Mã mẫu, công cụ video, khung hình và chip "10 ý tưởng" trên ảnh bìa 16:9 của mẫu Viral Shorts. */
function ViralOverlay({ t }: { t: StudioTemplate }) {
  const tr = studioI18n.useT()
  const v = t.viral!
  const chip = 'inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm'
  return (
    <>
      <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1">
        <span className="rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-white">{v.code}</span>
        {v.ideas ? <span className={chip}><Sparkles className="size-3" />{tr('gallery.viralIdeas')}</span> : null}
      </div>
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap gap-1">
        {v.engine !== 'other' ? <span className={cn(chip, 'capitalize')}>{v.engine}</span> : null}
        <span className={chip}>{v.aspect}</span>
      </div>
    </>
  )
}

function Card({ t, selected, multi, botName, onClick }: { t: StudioTemplate; selected: boolean; multi: boolean; botName?: string; onClick: () => void }) {
  const tr = studioI18n.useT()
  const [play, setPlay] = useState(false)
  return (
    <button type="button" onClick={onClick} onMouseEnter={() => setPlay(true)} onMouseLeave={() => setPlay(false)} onFocus={() => setPlay(true)} onBlur={() => setPlay(false)}
      className={cn('group relative flex flex-col overflow-hidden rounded-[14px] border bg-card text-left shadow-xs transition hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring', selected && 'ring-2 ring-primary')}>
      <div className={cn('relative w-full bg-muted', t.viral ? 'aspect-video' : 'aspect-[9/16]')}>
        <Preview src={t.thumbUrl} video={t.previewUrl} name={t.name} play={play} className="size-full" />
        {t.flow ? <FlowOverlay t={t} /> : null}
        {t.viral ? <ViralOverlay t={t} /> : null}
        {t.previewUrl && !play && !t.flow && !t.viral ? (
          <span className="absolute bottom-2 left-2 flex size-6 items-center justify-center rounded-full bg-black/55 text-white" title={tr('gallery.hasPreview')}>
            <Play className="size-3 fill-current" />
          </span>
        ) : null}
        {multi ? (
          <span className={cn('absolute right-2 top-2 flex size-6 items-center justify-center rounded-full border bg-background/90', selected && 'border-primary bg-primary text-primary-foreground')}>
            {selected ? <Check className="size-4" /> : null}
          </span>
        ) : null}
      </div>
      <div className="space-y-1.5 p-2.5">
        <p className={cn('text-sm font-medium', t.viral ? 'line-clamp-2' : 'line-clamp-1')}>{t.name}</p>
        {t.kind === 'flow' && t.flow?.blocker ? <p className="line-clamp-2 text-[11px] text-amber-600 dark:text-amber-400" title={t.flow.blocker}>{t.flow.blocker}</p> : null}
        {t.viral ? <p className="line-clamp-1 text-xs text-muted-foreground" title={t.viral.headline}>{t.viral.headline || t.genre}</p> : t.kind !== 'motion'
          ? <p className="line-clamp-2 text-xs text-muted-foreground">{t.blurb}</p>
          : <p className="line-clamp-1 text-xs text-muted-foreground">{t.genre || tr(CATEGORY_KEYS[t.category])}</p>}
        <div className="flex flex-wrap items-center gap-1.5">
          {t.difficulty != null ? <Dots n={t.difficulty} /> : null}
          {t.narration ? <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">{tr(t.kind === 'ghost' ? 'gallery.noCamera' : 'gallery.voiceover')}</Badge> : null}
          {!t.ready && t.kind !== 'flow' && t.kind !== 'viral' ? <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">{tr('gallery.needsSetup')}</Badge> : null}
        </div>
        <RunsOn t={t} botName={botName} compact />
      </div>
    </button>
  )
}

export function Gallery({ onPick }: { onPick: (p: Picked) => void }) {
  const tr = studioI18n.useT()
  const all = useTemplates()
  const botNames = useBotNames()
  const [tab, setTab] = useState<Tab>('finished')
  const finishedCount = useFinishedCount()
  const [cat, setCat] = useState<StudioCategory | 'all'>('all')
  const [text, setText] = useState('')
  const [narr, setNarr] = useState(false)
  const [level, setLevel] = useState<Level>('all')
  const [readyOnly, setReadyOnly] = useState(false)
  const [multi, setMulti] = useState(false)
  const [sel, setSel] = useState<StudioTemplate[]>([])

  const kindsOf = (id: Tab): readonly StudioKind[] => TABS.find((x) => x.id === id)!.kinds
  const ofKind = useMemo(() => {
    const kinds = kindsOf(tab)
    return (all.data ?? []).filter((t) => kinds.includes(t.kind))
      .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || CAT_ORDER(a.category) - CAT_ORDER(b.category))
  }, [all.data, tab])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const t of ofKind) c[t.category] = (c[t.category] ?? 0) + 1
    return c
  }, [ofKind])
  const search = norm(text.trim())
  const list = useMemo(() =>
    ofKind.filter((t) =>
      (cat === 'all' || t.category === cat) &&
      (!narr || t.narration) && (level === 'all' || levelOf(t.difficulty) === level) && (!readyOnly || t.ready) &&
      (!search || norm(`${t.ref} ${t.flow?.code ?? ''} ${t.name} ${t.blurb} ${t.genre} ${t.viral?.headline ?? ''} ${t.viral?.code ?? ''}`).includes(search))),
    [ofKind, cat, search, narr, level, readyOnly])

  const cats = CATS_OF[tab].filter((c) => counts[c])
  const click = (t: StudioTemplate) => {
    if (!multi) return onPick({ kind: t.kind, refs: [t.ref] })
    // chọn nhiều: chỉ trong cùng một loại (mỗi loại một bot); chọn sang loại khác thì bắt đầu lại
    if (sel.length && sel[0]!.kind !== t.kind) {
      toast.info(tr('gallery.oneKindAtATime'))
      return setSel([t])
    }
    setSel((p) => (p.some((x) => keyOf(x) === keyOf(t)) ? p.filter((x) => keyOf(x) !== keyOf(t)) : p.length >= MAX ? p : [...p, t]))
  }
  const switchTab = (id: Tab) => { setTab(id); setSel([]); setCat('all'); setNarr(false); setLevel('all'); setReadyOnly(false); if (id === 'flow') setMulti(false) }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex gap-0.5 rounded-[10px] border bg-muted p-[3px]">
          {TABS.map(({ id, key, kinds }) => (
            <Button key={id} size="sm" variant={tab === id ? 'default' : 'ghost'} onClick={() => switchTab(id)}>
              {tr(key)} <span className="ml-1 opacity-70">{(id === 'finished' ? finishedCount : (all.data ?? []).filter((t) => (kinds as readonly StudioKind[]).includes(t.kind)).length) || ''}</span>
            </Button>
          ))}
        </div>
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={tr(tab === 'finished' ? 'gallery.searchFinishedPlaceholder' : 'gallery.searchPlaceholder')} className="pl-8" />
        </div>
        <div className={cn('ml-auto flex items-center gap-2', (tab === 'flow' || tab === 'finished') && 'hidden')}>
          <Switch id="multi" checked={multi} onCheckedChange={(v) => { setMulti(v); setSel([]) }} />
          <Label htmlFor="multi" className="text-sm">{tr('gallery.selectMultiple')}</Label>
        </div>
      </div>

      {tab === 'finished' ? (
        <FinishedVideos matchesSearch={({ title, concept, conceptGroup }) =>
          !search || norm(`${title} ${concept ?? ''} ${conceptGroup ?? ''}`).includes(search)
        } />
      ) : <>
      <div className="flex flex-wrap items-center gap-1.5">
        {tab === 'flow' && ofKind.length ? (
          <>
            <Button size="sm" variant={readyOnly ? 'secondary' : 'outline'} onClick={() => setReadyOnly(!readyOnly)}>
              {tr('gallery.flowReady')} <span className="ml-1 opacity-70">{ofKind.filter((t) => t.ready).length}</span>
            </Button>
            <span className="mx-1 h-5 w-px bg-border" />
          </>
        ) : null}
        {cats.length ? (
          <>
            <Button size="sm" variant={cat === 'all' ? 'secondary' : 'outline'} onClick={() => setCat('all')}>{tr('gallery.all', { count: ofKind.length })}</Button>
            {cats.map((c) => (
              <Button key={c} size="sm" variant={cat === c ? 'secondary' : 'outline'} onClick={() => setCat(c)}>{tr(CATEGORY_KEYS[c])} {counts[c] ?? 0}</Button>
            ))}
            {tab === 'motion' ? <span className="mx-1 h-5 w-px bg-border" /> : null}
          </>
        ) : null}
        {tab === 'motion' ? <Button size="sm" variant={narr ? 'secondary' : 'outline'} onClick={() => setNarr(!narr)}>{tr('gallery.voiceover')}</Button> : null}
        {tab === 'motion' ? LEVELS.map((l) => (
          <Button key={l.id} size="sm" variant={level === l.id ? 'secondary' : 'outline'} onClick={() => setLevel(l.id)}>{tr(l.key)}</Button>
        )) : null}
      </div>

      {tab === 'footage' ? <p className="text-sm text-muted-foreground">{tr('gallery.ghostHint')}</p> : null}
      {tab === 'flow' ? <p className="text-sm text-muted-foreground">{tr('gallery.flowHint')}</p> : null}
      {tab === 'viral' ? <p className="text-sm text-muted-foreground">{tr('gallery.viralHint')}</p> : null}

      <div className="pb-4">
        {all.isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="aspect-[9/18]" />)}</div>
        ) : all.isError ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">{tr('gallery.loadError', { msg: all.error instanceof Error ? all.error.message : tr('common.unknownError') })}</p>
        ) : list.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{tr(!ofKind.length && (tab === 'flow' || tab === 'viral') ? (tab === 'flow' ? 'gallery.flowEmpty' : 'gallery.viralEmpty') : 'gallery.empty')}</p>
        ) : (
          <div className={cn('grid gap-3', tab === 'viral' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6')}>
            {list.map((t) => <Card key={`${t.kind}:${t.ref}`} t={t} botName={botNames[t.kind]} multi={multi} selected={sel.some((x) => keyOf(x) === keyOf(t))} onClick={() => click(t)} />)}
          </div>
        )}
      </div>

      </>}

      {multi && sel.length > 0 ? (
        <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 rounded-[14px] border bg-card p-3 shadow-sm">
          <span className="text-sm">{tr('gallery.selectedCount', { count: sel.length, max: MAX })}</span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSel([])}>{tr('gallery.clear')}</Button>
            <Button size="sm" onClick={() => onPick({ kind: sel[0]!.kind, refs: sel.map((x) => x.ref) })}>{tr('gallery.createFromSelected', { count: sel.length })}</Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
