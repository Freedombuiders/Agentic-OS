import { DateFilter, useDateFilter } from '@/components/date-filter'
// Video Studio › Xưởng UGC: săn sản phẩm (hàng chờ vuốt duyệt) → chọn kiểu video → lời giao có @ → bot GenBot làm keyframe
// → chủ duyệt keyframe ngay tại đây (hoặc yêu cầu vẽ lại từng cảnh) → bot dựng video. Tài liệu: docs/UGC.md.
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { toast } from 'sonner'
import {
  Bookmark, Check, Copy, ExternalLink, Loader2, Megaphone, MessageSquare, MoveRight, Plus, RefreshCw, ScanFace, Search,
  Smartphone, SplitSquareVertical, Trash2, Users, X,
} from 'lucide-react'
import { UGC_STYLES, ugcStyleOf, type UgcHuntItem, type UgcJob, type UgcRender, type UgcStyleId } from '@aios/shared'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ugcI18n } from '@/i18n/ugc'
import { BotSelect } from '@/features/care/bot-select'
import { Field, PanelHead, Seg } from '../flow/ui'
import { errText } from '../flow/flow-api'
import { MentionInput, Thumb } from './mention-input'
import { keyframeUrl, ugcApi, useUgcHunt, useUgcJobs, useUgcMutation, useUgcSettings, videoUrl } from './ugc-api'

type T = ReturnType<typeof ugcI18n.useT>
const INPUT_FRAME_WIDTH = 'w-12 @sm:w-20 @lg:w-24 @2xl:w-28 @4xl:w-32'
const STYLE_ICON: Record<UgcStyleId, typeof Copy> = {
  clone: Copy, mirror: ScanFace, 'front-cam': Smartphone, 'two-people': Users, expert: SplitSquareVertical, 'motion-copy': MoveRight,
}
const CREDIT_PER_CLIP = 24

export function UgcTab() {
  const t = ugcI18n.useT()
  const [style, setStyle] = useState<UgcStyleId>('clone')
  const [product, setProduct] = useState<UgcHuntItem | null>(null)
  return (
    <div className="space-y-4">
      <PanelHead icon={<Megaphone />} title={t('tab')} desc={t('desc')} right={<BotPicker />} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <HuntPanel onUse={setProduct} />
          <StyleGrid value={style} onChange={setStyle} />
        </div>
        <div className="space-y-4">
          <CreateForm style={style} product={product} onClearProduct={() => setProduct(null)} />
          <JobList />
        </div>
      </div>
    </div>
  )
}

function BotPicker() {
  const t = ugcI18n.useT()
  const s = useUgcSettings()
  const set = useUgcMutation(ugcApi.setBot)
  const none = s.data?.fromStudio && s.data.botName ? t('bot.fromStudio', { name: s.data.botName }) : t('bot.none')
  return (
    <div className="w-64 space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{t('bot.label')}</p>
      <BotSelect value={s.data?.fromStudio ? null : (s.data?.botId ?? null)} noneLabel={none}
        onChange={(v) => set.mutate(v, { onError: (e) => toast.error(errText(e)) })} />
      <p className="text-[11px] text-muted-foreground">{t('bot.hint')}</p>
      <BotSetup />
    </div>
  )
}

/** Liên kết bot GenBot (mặc định ugc-clone-video) bằng khoá Bot API chép từ app GenBot rồi chọn cho Xưởng UGC.
 *  GenBot bản desktop chặn AIOS tự bật Bot API, nên chủ bật trong app rồi dán khoá ở đây. */
function BotSetup() {
  const t = ugcI18n.useT()
  const [open, setOpen] = useState(false)
  const [bot, setBot] = useState('')
  const [key, setKey] = useState('')
  const bots = useQuery({ queryKey: ['ugc', 'genbot-bots'], queryFn: ugcApi.genbotBots, enabled: open })
  const link = useUgcMutation(ugcApi.linkWithKey)
  useEffect(() => {
    if (!bot && bots.data) setBot(bots.data.find((b) => b.name === 'ugc-clone-video')?.id ?? '')
  }, [bot, bots.data])
  return (
    <div className="pt-1">
      <Button size="sm" variant="outline" className="w-full" onClick={() => setOpen(true)}><Plus />{t('link.open')}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t('link.title')}</DialogTitle><DialogDescription>{t('link.desc')}</DialogDescription></DialogHeader>
          <Field label={t('link.bot')} htmlFor="gb-bot">
            <select id="gb-bot" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={bot} onChange={(e) => setBot(e.target.value)}>
              <option value="">—</option>
              {(bots.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}{b.linked ? ' ✓' : ''}</option>)}
            </select>
          </Field>
          <Field label={t('link.key')} htmlFor="gb-key"><Input id="gb-key" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" /></Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>{t('job.cancel')}</Button>
            <Button disabled={!bot || !key.trim() || link.isPending} onClick={() => link.mutate({ genbotId: bot, key }, {
              onSuccess: (r) => { toast.success(t('bot.ensured', { name: r.botName ?? '' })); setKey(''); setOpen(false) },
              onError: (e) => toast.error(errText(e)),
            })}>{link.isPending ? <Loader2 className="animate-spin" /> : <Check />}{t('link.go')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Săn sản phẩm ────────────────────────────────────────────────────────────

function HuntPanel({ onUse }: { onUse: (p: UgcHuntItem) => void }) {
  const t = ugcI18n.useT()
  const hunt = useUgcHunt()
  const set = useUgcMutation((a: { id: string; status: 'skipped' | 'saved' | 'waiting' }) => ugcApi.huntSet(a.id, a.status))
  const [run, setRun] = useState(false)
  const [add, setAdd] = useState(false)
  const [showSaved, setShowSaved] = useState(false)
  const all = hunt.data ?? []
  const waiting = all.filter((h) => h.status === 'waiting')
  const saved = all.filter((h) => h.status === 'saved')
  const list = showSaved ? saved : waiting
  const cur = list[0]
  const mark = (status: 'skipped' | 'saved') => cur && set.mutate({ id: cur.id, status }, { onError: (e) => toast.error(errText(e)) })

  return (
    <section className="rounded-[14px] border bg-card p-3.5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="whitespace-nowrap text-sm font-semibold">{t('hunt.title')}</h3>
        <span className="whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{t('hunt.waiting', { count: waiting.length })}</span>
        <div className="ml-auto flex gap-1">
          <Button size="icon-sm" variant="ghost" title={t('hunt.add')} onClick={() => setAdd(true)}><Plus /></Button>
          <Button size="sm" variant="outline" onClick={() => setRun(true)}><Search />{t('hunt.run')}</Button>
        </div>
      </div>
      {cur ? (
        <div className="space-y-3">
          <div className="flex gap-3">
            {cur.imageUrl
              ? <img src={cur.imageUrl} alt="" className="size-20 shrink-0 rounded-[10px] border object-cover" />
              : <div className="flex size-20 shrink-0 items-center justify-center rounded-[10px] border bg-muted text-2xl">🛍️</div>}
            <div className="min-w-0 flex-1 space-y-1">
              <p className="line-clamp-2 text-sm font-medium leading-snug">{cur.title}</p>
              <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                {cur.creators != null ? <span>{t('hunt.creators', { count: cur.creators })}</span> : null}
                {cur.hasAds ? <span className="text-violet-600 dark:text-violet-300">{t('hunt.ads')}</span> : null}
                {cur.url ? <a href={cur.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 hover:underline"><ExternalLink className="size-3" />link</a> : null}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            {([['hunt.price', cur.price], ['hunt.commission', cur.commission], ['hunt.revenue', cur.revenue7d]] as const).map(([k, v]) => (
              <div key={k} className="rounded-[9px] bg-muted px-1.5 py-1.5">
                <p className="text-[10px] text-muted-foreground">{t(k)}</p>
                <p className="text-sm font-semibold tabular-nums">{v || '—'}</p>
              </div>
            ))}
          </div>
          {cur.note ? <p className="line-clamp-3 text-xs text-muted-foreground">{cur.note}</p> : null}
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => mark('skipped')}><X />{t('hunt.skip')}</Button>
            {!showSaved ? <Button size="sm" variant="ghost" onClick={() => mark('saved')}><Bookmark />{t('hunt.save')}</Button> : null}
            <Button size="sm" className="ml-auto" onClick={() => onUse(cur)}>{t('hunt.use')}<MoveRight /></Button>
          </div>
          <p className="text-center text-[11px] text-muted-foreground">{t('hunt.of', { i: 1, n: list.length })}</p>
        </div>
      ) : (
        <p className="rounded-[10px] border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">{hunt.isLoading ? '…' : t('hunt.empty')}</p>
      )}
      {saved.length || showSaved ? (
        <button type="button" onClick={() => setShowSaved((v) => !v)} className="mt-2 text-xs text-muted-foreground hover:text-foreground hover:underline">
          {showSaved ? t('hunt.waiting', { count: waiting.length }) : t('hunt.saved', { count: saved.length })}
        </button>
      ) : null}
      <HuntRunDialog open={run} onClose={() => setRun(false)} />
      <HuntAddDialog open={add} onClose={() => setAdd(false)} />
    </section>
  )
}

function HuntRunDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = ugcI18n.useT()
  const [f, setF] = useState({ market: 'US', category: '', minRevenue7d: 50000, maxCreators: 300, count: 15 })
  const run = useUgcMutation(ugcApi.huntRun)
  const go = () => run.mutate({ ...f, category: f.category || undefined }, {
    onSuccess: (r) => { toast.success(t('hunt.sent', { bot: r.botName })); onClose() },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t('hunt.run')}</DialogTitle><DialogDescription>{t('hunt.runHint')}</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('hunt.market')}><Input value={f.market} onChange={(e) => setF({ ...f, market: e.target.value.toUpperCase() })} /></Field>
          <Field label={t('hunt.category')}><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
          <Field label={t('hunt.minRevenue')}><Input type="number" value={f.minRevenue7d} onChange={(e) => setF({ ...f, minRevenue7d: Number(e.target.value) })} /></Field>
          <Field label={t('hunt.maxCreators')}><Input type="number" value={f.maxCreators} onChange={(e) => setF({ ...f, maxCreators: Number(e.target.value) })} /></Field>
          <Field label={t('hunt.count')}><Input type="number" min={1} max={50} value={f.count} onChange={(e) => setF({ ...f, count: Number(e.target.value) })} /></Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t('job.cancel')}</Button>
          <Button onClick={go} disabled={run.isPending}>{run.isPending ? <Loader2 className="animate-spin" /> : <Search />}{t('hunt.run')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function HuntAddDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = ugcI18n.useT()
  const empty = { title: '', url: '', imageUrl: '', price: '', commission: '', revenue7d: '' }
  const [f, setF] = useState(empty)
  const add = useUgcMutation(ugcApi.huntAdd)
  const opt = (s: string) => s.trim() || undefined
  const go = () => add.mutate([{ title: f.title.trim(), url: opt(f.url), imageUrl: opt(f.imageUrl), price: opt(f.price), commission: opt(f.commission), revenue7d: opt(f.revenue7d), hasAds: false }], {
    onSuccess: () => { setF(empty); onClose() },
    onError: (e) => toast.error(errText(e)),
  })
  const input = (k: keyof typeof empty, label: string) => <Field label={label}><Input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t('hunt.addTitle')}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {input('title', t('hunt.name'))}
          {input('url', t('hunt.url'))}
          {input('imageUrl', t('hunt.image'))}
          <div className="grid grid-cols-3 gap-2">{input('price', t('hunt.price'))}{input('commission', t('hunt.commission'))}{input('revenue7d', t('hunt.revenue'))}</div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t('job.cancel')}</Button>
          <Button onClick={go} disabled={!f.title.trim() || add.isPending}><Plus />{t('hunt.add')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── Kiểu video + form ───────────────────────────────────────────────────────

function StyleGrid({ value, onChange }: { value: UgcStyleId; onChange: (s: UgcStyleId) => void }) {
  const t = ugcI18n.useT()
  return (
    <section className="rounded-[14px] border bg-card p-3.5">
      <h3 className="mb-2.5 text-sm font-semibold">{t('style.title')}</h3>
      <div className="grid grid-cols-2 gap-2">
        {UGC_STYLES.map((s) => {
          const Icon = STYLE_ICON[s.id]
          return (
            <button key={s.id} type="button" onClick={() => onChange(s.id)} aria-pressed={value === s.id}
              className={cn('rounded-[10px] border p-2.5 text-left transition-colors hover:bg-muted/60', value === s.id && 'border-primary bg-primary/5 ring-1 ring-primary')}>
              <Icon className="mb-1.5 size-4 text-muted-foreground" />
              <p className="text-[13px] font-medium leading-tight">{t(`style.${s.id}`)}</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">{t(`style.${s.id}.desc`)}</p>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function CreateForm({ style, product, onClearProduct }: { style: UgcStyleId; product: UgcHuntItem | null; onClearProduct: () => void }) {
  const t = ugcI18n.useT()
  const spec = ugcStyleOf(style)!
  const [sourceUrl, setSourceUrl] = useState('')
  const [brief, setBrief] = useState('')
  const [productUrl, setProductUrl] = useState('')
  const [lang, setLang] = useState<'en' | 'vi'>('en')
  const [render, setRender] = useState<UgcRender>('first-frame')
  const create = useUgcMutation(ugcApi.create)
  const renders = spec.renders as readonly UgcRender[]
  const r = renders.includes(render) ? render : renders[0]!
  const pUrl = productUrl.trim() || product?.url || ''
  const canSend = brief.includes('@') && (!spec.needsVideo || sourceUrl.trim()) && !create.isPending

  function submit() {
    create.mutate({
      style, brief: product && !brief.includes(product.title) ? `${brief}\nSản phẩm: ${product.title}` : brief, lang, render: r,
      sourceUrl: sourceUrl.trim() || undefined, productUrl: pUrl || undefined, huntId: product?.id,
    }, {
      onSuccess: () => { toast.success(t('form.created')); setBrief(''); setSourceUrl(''); setProductUrl(''); onClearProduct() },
      onError: (e) => toast.error(errText(e)),
    })
  }

  return (
    <section className="space-y-3 rounded-[14px] border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{t(`style.${style}`)}</h3>
        <span className="text-xs text-muted-foreground">9:16 · 1080p · ~{spec.scenes * 8}s</span>
        <span className="ml-auto text-xs text-muted-foreground">{t('form.cast', { n: spec.castMin === spec.castMax ? spec.castMax : `${spec.castMin}–${spec.castMax}`, max: spec.castMax })}</span>
      </div>
      {product ? (
        <div className="flex items-center gap-2 rounded-[10px] bg-muted px-2.5 py-1.5 text-xs">
          {product.imageUrl ? <img src={product.imageUrl} alt="" className="size-6 rounded object-cover" /> : <span>🛍️</span>}
          <span className="min-w-0 flex-1 truncate">{t('hunt.picked', { name: product.title })}</span>
          <button type="button" onClick={onClearProduct} className="text-muted-foreground hover:text-foreground"><X className="size-3.5" /></button>
        </div>
      ) : null}
      {spec.needsVideo ? (
        <Field label={t('form.sourceUrl')} htmlFor="ugc-src">
          <Input id="ugc-src" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://www.tiktok.com/@…/video/…" />
        </Field>
      ) : null}
      <Field label={t('form.brief')} htmlFor="ugc-brief">
        <MentionInput id="ugc-brief" value={brief} onChange={setBrief} placeholder={t('form.briefPh')} castMax={spec.castMax} />
      </Field>
      {!product ? (
        <Field label={t('form.productUrl')} htmlFor="ugc-prod">
          <Input id="ugc-prod" value={productUrl} onChange={(e) => setProductUrl(e.target.value)} placeholder="https://shop.tiktok.com/…" />
        </Field>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <Seg label={t('form.lang')} value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'vi', label: 'Tiếng Việt' }]} />
        {renders.length > 1
          ? <Seg label={t('form.render')} value={r} onChange={setRender} options={renders.map((v) => ({ value: v, label: t(`form.render.${v}`) }))} />
          : <p className="pb-2 text-xs text-muted-foreground">{t('form.render')}: {t(`form.render.${r}`)}</p>}
      </div>
      <div className="flex items-center gap-3 border-t pt-3">
        <span className="text-xs text-muted-foreground">{r === 'first-frame' ? t('form.estimate', { n: spec.scenes * CREDIT_PER_CLIP, scenes: spec.scenes }) : t('form.render.motion-copy')}</span>
        <Button className="ml-auto" onClick={submit} disabled={!canSend}>
          {create.isPending ? <Loader2 className="animate-spin" /> : null}{create.isPending ? t('form.creating') : t('form.create')}
        </Button>
      </div>
    </section>
  )
}

// ─── Danh sách việc + duyệt keyframe ────────────────────────────────────────

const STEP: Record<UgcJob['status'], number> = { queued: 4, sent: 4, working: 5, review: 5, rendering: 6, done: 7, error: 0, cancelled: 0 }
const TONE: Partial<Record<UgcJob['status'], string>> = {
  review: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', done: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  error: 'bg-destructive/10 text-destructive', rendering: 'bg-violet-500/15 text-violet-700 dark:text-violet-300', working: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
}

function JobList() {
  const t = ugcI18n.useT()
  const jobs = useUgcJobs()
  const dates = useDateFilter()
  const list = (jobs.data ?? []).filter(j => dates.matches(j.createdAt))
  return (
    <section className="space-y-2.5">
      <h3 className="text-sm font-semibold">{t('jobs.title')}</h3>
      <DateFilter range={dates.range} onChange={dates.setRange} />
      {jobs.isError ? <p className="text-sm text-destructive">{errText(jobs.error)}</p> : null}
      {jobs.data && !list.length ? <p className="rounded-[14px] border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{t('jobs.empty')}</p> : null}
      {list.map((j) => <JobCard key={j.id} job={j} t={t} />)}
    </section>
  )
}

function JobCard({ job, t }: { job: UgcJob; t: T }) {
  const [redo, setRedo] = useState<Record<number, string>>({})
  const [note, setNote] = useState('')
  const approve = useUgcMutation((b: { redo: { scene: number; note: string }[]; note: string }) => ugcApi.approve(job.id, b))
  const dispatch = useUgcMutation(() => ugcApi.dispatch(job.id))
  const cancel = useUgcMutation(() => ugcApi.cancel(job.id))
  const remove = useUgcMutation(() => ugcApi.remove(job.id))
  const redoList = Object.entries(redo).map(([scene, n]) => ({ scene: Number(scene), note: n }))
  const review = job.status === 'review'
  const hasVideo = job.status === 'done' && Boolean(job.outputPath)
  const open = !['done', 'cancelled'].includes(job.status)
  const step = STEP[job.status]

  function send() {
    approve.mutate({ redo: redoList, note }, {
      onSuccess: () => { toast.success(t('kf.sent')); setRedo({}); setNote('') },
      onError: (e) => toast.error(errText(e)),
    })
  }

  return (
    <article className={cn('@container space-y-3 rounded-[14px] border bg-card p-3.5', review && 'border-amber-500/60')}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{job.title}</p>
        {step ? <span className="text-[11px] text-muted-foreground">{t('step', { i: step })}</span> : null}
        <span className={cn('rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium', TONE[job.status])}>
          {['sent', 'working', 'rendering'].includes(job.status) ? <Loader2 className="mr-1 inline size-3 animate-spin" /> : null}{t(`status.${job.status}`)}
        </span>
      </div>
      {job.refs.length ? (
        <div className="flex flex-wrap gap-1.5">
          {job.refs.map((r) => (
            <span key={`${r.kind}:${r.id}`} className="inline-flex items-center gap-1 rounded-full border py-0.5 pl-0.5 pr-2 text-[11px]">
              <Thumb item={r} className="size-4" />{r.mention}
            </span>
          ))}
        </div>
      ) : null}
      {job.botNote ? hasVideo ? (
        <details className="text-xs text-muted-foreground">
          <summary className="w-fit cursor-pointer">{t('job.botNote')}</summary>
          <p className="mt-1 whitespace-pre-line">{job.botNote}</p>
        </details>
      ) : <p className="whitespace-pre-line text-xs text-muted-foreground">{job.botNote}</p> : null}
      {job.error ? <p className="text-xs text-destructive">{job.error}</p> : null}

      {!hasVideo && job.keyframes.length ? (
        <section aria-label={t('job.inputs')} className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t('job.inputs')}</p>
          <div className="flex flex-wrap gap-2">
            {job.keyframes.map((k) => {
              const low = k.scores.some((s) => !s.pass)
              const score = k.scores.length ? Math.min(...k.scores.map((s) => s.score)) : null
              const marked = redo[k.scene] !== undefined
              return (
                <div key={k.scene} className={cn('space-y-1', review ? 'w-28 @md:w-32 @2xl:w-36' : INPUT_FRAME_WIDTH)}>
                  <div className={cn('relative overflow-hidden rounded-[10px] border', marked && 'ring-2 ring-amber-500', k.status === 'redo' && 'opacity-60')}>
                    <a href={keyframeUrl(job.id, k.scene, job.updatedAt)} target="_blank" rel="noreferrer">
                      <img src={keyframeUrl(job.id, k.scene, job.updatedAt)} alt={k.label} loading="lazy" className="aspect-[9/16] w-full object-cover" />
                    </a>
                    {score !== null ? (
                      <span title={k.scores.map((s) => `${s.character}: ${s.score}/10${s.issues?.length ? ` — ${s.issues.join('; ')}` : ''}`).join('\n')}
                        className={cn('absolute right-1 top-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white', low ? 'bg-amber-600' : 'bg-emerald-600')}>
                        {score}/10
                      </span>
                    ) : null}
                    {k.status === 'approved' ? <span className="absolute left-1 top-1 rounded-full bg-emerald-600 p-0.5 text-white"><Check className="size-3" /></span> : null}
                  </div>
                  <p title={k.label} className="truncate text-[11px] text-muted-foreground">{k.scene}. {k.label}</p>
                  {review && k.status !== 'approved' ? (
                    marked
                      ? <Input value={redo[k.scene]} autoFocus placeholder={t('kf.redoNote')} className="h-7 text-xs"
                          onChange={(e) => setRedo({ ...redo, [k.scene]: e.target.value })}
                          onKeyDown={(e) => { if (e.key === 'Escape') { const { [k.scene]: _, ...rest } = redo; setRedo(rest) } }} />
                      : <Button size="xs" variant="outline" className="w-full" onClick={() => setRedo({ ...redo, [k.scene]: '' })}><RefreshCw />{t('kf.redo')}</Button>
                  ) : k.status === 'redo' ? <p className="text-[11px] text-amber-600">{t('kf.toRedo')}{k.note ? `: ${k.note}` : ''}</p> : null}
                </div>
              )
            })}
          </div>
        </section>
      ) : null}

      {review ? (
        <div className="space-y-2">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('kf.note')} className="text-xs" />
          <div className="flex justify-end gap-2">
            {redoList.length
              ? <Button size="sm" variant="outline" onClick={send} disabled={approve.isPending}><RefreshCw />{t('kf.sendRedo', { count: redoList.length })}</Button>
              : <Button size="sm" onClick={send} disabled={approve.isPending}>{approve.isPending ? <Loader2 className="animate-spin" /> : <Check />}{t('kf.approveAll')}</Button>}
          </div>
        </div>
      ) : null}

      {hasVideo ? <FinishedVideo job={job} t={t} /> : null}

      <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5 text-xs text-muted-foreground">
        {job.botName ? <span>{job.botName}</span> : null}
        <span>· {new Date(job.createdAt).toLocaleString()}</span>
        <div className="ml-auto flex gap-1">
          {job.genbotBotId ? (
            <Button size="xs" variant="ghost" asChild>
              <Link to={`/genbot?${new URLSearchParams({ bot: job.genbotBotId, ...(job.thread ? { thread: job.thread } : {}) })}`}><MessageSquare />{t('job.chat')}</Link>
            </Button>
          ) : null}
          {job.status === 'queued' || job.status === 'error'
            ? <Button size="xs" variant="ghost" onClick={() => dispatch.mutate(undefined, { onError: (e) => toast.error(errText(e)) })}><RefreshCw />{t('job.retry')}</Button> : null}
          {open ? <Button size="xs" variant="ghost" onClick={() => cancel.mutate(undefined)}><X />{t('job.cancel')}</Button> : null}
          <Button size="xs" variant="ghost" onClick={() => { if (confirm(t('job.deleteConfirm'))) remove.mutate(undefined) }}><Trash2 /></Button>
        </div>
      </div>
    </article>
  )
}

function FinishedVideo({ job, t }: { job: UgcJob; t: T }) {
  const hasInputs = job.keyframes.length > 0
  return (
    <div className="flex w-fit max-w-[min(100%,calc(100vw-3rem))] items-center gap-1.5 sm:gap-2">
      {hasInputs ? (
        <>
          <figure className="min-w-0 max-w-[35rem] space-y-1.5">
            <figcaption className="text-xs font-medium text-muted-foreground">{t('job.inputs')}</figcaption>
            <div className="flex gap-1 overflow-x-auto sm:gap-1.5">
              {job.keyframes.map((frame) => {
                const src = keyframeUrl(job.id, frame.scene, job.updatedAt)
                const label = `${frame.scene}. ${frame.label}`
                return (
                  <a key={frame.scene} href={src} target="_blank" rel="noreferrer" title={label}
                    className={cn('block shrink-0 overflow-hidden rounded-md border bg-muted focus-visible:outline-2 focus-visible:outline-ring', INPUT_FRAME_WIDTH)}>
                    <img src={src} alt={label} loading="lazy" className="aspect-[9/16] w-full object-cover" />
                  </a>
                )
              })}
            </div>
          </figure>
          <span aria-hidden="true" className="flex w-6 shrink-0 items-center text-muted-foreground sm:w-12">
            <span className="h-px flex-1 bg-current" />
            <span className="size-2 shrink-0 rotate-45 border-r border-t border-current" />
          </span>
        </>
      ) : null}
      <figure className="min-w-0 w-32 shrink-0 space-y-1.5 sm:w-44">
        <figcaption className="text-xs font-medium text-muted-foreground">{t('job.output')}</figcaption>
        <video src={videoUrl(job.id, job.updatedAt)} controls playsInline preload="metadata"
          className="aspect-[9/16] w-full rounded-[10px] border bg-black object-contain" />
      </figure>
    </div>
  )
}
