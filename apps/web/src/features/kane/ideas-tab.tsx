import { DateFilter, useDateFilter } from '@/components/date-filter'
import { QuickFilter } from '@/components/quick-filter'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { AlertTriangle, ArrowLeft, ExternalLink, ListPlus, Loader2, Pencil, Plus, Send, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { KANE_AFTER, KANE_ANGLES, KANE_EOVS, KANE_MEDIA, KANE_VIDEO_MODES, type KaneAfter, type KaneIdea, type KaneIdeaStatus, type KaneVideoMode } from '@aios/shared'
import { useKaneLabels } from './labels-en'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { PlatformIcon } from '@/components/social-icons'
import { useScope } from '@/components/scope-bar'
import { useChannels } from '@/features/channels/channels-api'
import { kaneI18n } from '@/i18n/kane'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { errMsg, kaneApi, rankLabel, useFormats, useIdeas, useKaneMutation, useKaneSettings } from './kane-api'
import { Chip, EmptyState } from './kane-ui'
import { IdeaAddDialog } from './idea-add-dialog'
import { TaskStrip } from './task-strip'

const STATUS_TABS = [
  ['inbox', 'ideas.status.inbox'],
  ['shortlist', 'ideas.status.shortlist'],
  ['assigned', 'ideas.status.assigned'],
  ['discarded', 'ideas.status.discarded'],
] as const
const NONE = '_none'

function Pick({ id, value, onChange, items, placeholder }: { id?: string; value: string; onChange: (v: string) => void; items: [string, string][]; placeholder: string }) {
  if (!id) return <QuickFilter value={value} onChange={onChange} label={placeholder}
    options={items.map(([value, label]) => ({ value, label }))} />
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="h-9 w-full" aria-label={placeholder}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>{items.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
    </Select>
  )
}

function IdeaDialog({ idea, onClose }: { idea: KaneIdea | null; onClose: () => void }) {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const formats = useFormats()
  const [f, setF] = useState<Record<string, string>>({})
  const [seed, setSeed] = useState<number | null>(null)
  if (idea && seed !== idea.id) {
    setSeed(idea.id)
    setF({
      title: idea.title, summary: idea.summary, formatId: idea.formatId ?? NONE, eov: idea.eov ?? NONE, angle: idea.angle ?? NONE, lastDab: idea.lastDab,
      rank: idea.rank?.toString() ?? NONE, hypothesis: idea.hypothesis, media: idea.media ?? NONE,
    })
  }
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const nul = (v: string | undefined) => (!v || v === NONE ? null : v)
  const save = useKaneMutation(
    () => kaneApi.patchIdea((idea as KaneIdea).id, {
      title: f.title?.trim(), summary: f.summary, formatId: nul(f.formatId), eov: nul(f.eov), angle: nul(f.angle), lastDab: f.lastDab?.trim() ?? '',
      rank: nul(f.rank) ? Number(f.rank) : null, hypothesis: f.hypothesis?.trim() ?? '', media: nul(f.media),
    }),
    { ok: () => onClose() },
  )
  const withNone = (items: [string, string][], label: string): [string, string][] => [[NONE, label], ...items]
  return (
    <Dialog open={!!idea} onOpenChange={(o) => { if (!o) { onClose(); setSeed(null) } }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={(e) => { e.preventDefault(); if (f.title?.trim()) save.mutate(undefined) }} className="space-y-3">
          <DialogHeader><DialogTitle>{t('ideas.dlg.title')}</DialogTitle></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="i-title">{t('ideas.dlg.fieldTitle')}</Label><Input id="i-title" value={f.title ?? ''} onChange={(e) => set('title')(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="i-sum">{t('ideas.dlg.summary')}</Label><Textarea id="i-sum" rows={3} value={f.summary ?? ''} onChange={(e) => set('summary')(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="i-dab">{t('ideas.dlg.lastDab')}</Label><Input id="i-dab" value={f.lastDab ?? ''} onChange={(e) => set('lastDab')(e.target.value)} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="i-fmt">{t('ideas.dlg.format')}</Label><Pick id="i-fmt" value={f.formatId ?? NONE} onChange={set('formatId')} placeholder={t('ideas.dlg.format')} items={withNone((formats.data ?? []).map((x) => [x.id, x.name]), t('ideas.dlg.noFormat'))} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-media">{t('ideas.dlg.media')}</Label><Pick id="i-media" value={f.media ?? NONE} onChange={set('media')} placeholder={t('ideas.dlg.mediaPlaceholder')} items={withNone(KANE_MEDIA.map((m) => [m, labels.media[m]]), t('ideas.dlg.notSet'))} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-eov">{t('ideas.dlg.eov')}</Label><Pick id="i-eov" value={f.eov ?? NONE} onChange={set('eov')} placeholder={t('ideas.dlg.eov')} items={withNone(KANE_EOVS.map((m) => [m, labels.eov[m]]), t('ideas.dlg.notSet'))} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-angle">{t('ideas.dlg.angle')}</Label><Pick id="i-angle" value={f.angle ?? NONE} onChange={set('angle')} placeholder={t('ideas.dlg.anglePlaceholder')} items={withNone(KANE_ANGLES.map((m) => [m, labels.angle[m]]), t('ideas.dlg.notSet'))} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-rank">{t('ideas.dlg.rank')}</Label><Pick id="i-rank" value={f.rank ?? NONE} onChange={set('rank')} placeholder={t('ideas.dlg.rankPlaceholder')} items={withNone([1, 2, 3, 4, 5].map((n) => [String(n), t('ideas.rankN', { n })]), t('ideas.unscored'))} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-hyp">{t('ideas.dlg.hypothesis')}</Label><Input id="i-hyp" placeholder="H2" value={f.hypothesis ?? ''} onChange={(e) => set('hypothesis')(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={!f.title?.trim() || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : null} {t('common.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function IdeasTab() {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const locale = useLocale()
  const navigate = useNavigate()
  const ideas = useIdeas()
  const formats = useFormats()
  const settings = useKaneSettings()
  const dates = useDateFilter()
  const [status, setStatus] = useState<KaneIdeaStatus>('inbox')
  const [fFormat, setFFormat] = useState(NONE)
  const [fEov, setFEov] = useState(NONE)
  const [fMedia, setFMedia] = useState(NONE)
  const [sel, setSel] = useState<Set<number>>(new Set())
  const [edit, setEdit] = useState<KaneIdea | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [steps, setSteps] = useState({ write: true, review: true, video: true })
  const [videoMode, setVideoMode] = useState<KaneVideoMode | typeof NONE>(NONE)
  const [after, setAfter] = useState<KaneAfter>('review')
  const [errors, setErrors] = useState<string[]>([])
  const scope = useScope()
  const chData = useChannels().data
  const [brandPick, setBrandPick] = useState<string | null>(null)
  const [chPick, setChPick] = useState<Set<string> | null>(null)
  const brandId = brandPick ?? scope.brandId ?? chData?.brands[0]?.id ?? ''
  const chName = (id: string) => chData?.channels.find((c) => c.channel.id === id)?.channel.name ?? id
  const brandChannels = (chData?.channels ?? []).filter((c) => c.brandId === brandId)

  const all = ideas.data ?? []
  const counts = useMemo(() => Object.fromEntries(STATUS_TABS.map(([s]) => [s, all.filter((i) => i.status === s && (!scope.brandId || !i.brandId || i.brandId === scope.brandId) && (!scope.channelId || i.channelIds.length === 0 || i.channelIds.includes(scope.channelId))).length])) as Record<KaneIdeaStatus, number>, [all, scope.brandId, scope.channelId])
  const inScope = (i: KaneIdea) => (!scope.brandId || !i.brandId || i.brandId === scope.brandId) && (!scope.channelId || i.channelIds.length === 0 || i.channelIds.includes(scope.channelId))
  const rows = all.filter((i) => dates.matches(i.createdAt) && inScope(i) && i.status === status && (fFormat === NONE || i.formatId === fFormat) && (fEov === NONE || i.eov === fEov) && (fMedia === NONE || i.media === fMedia))
  const chosen = all.filter((i) => sel.has(i.id) && (i.status === 'inbox' || i.status === 'shortlist'))

  const suggested = useMemo(() => new Set(chosen.flatMap((i) => i.channelIds)), [chosen])
  const channelIds = (chPick ? [...chPick] : brandChannels.filter((c) => suggested.has(c.channel.id)).map((c) => c.channel.id)).filter((id) => brandChannels.some((c) => c.channel.id === id))
  const generate = useKaneMutation(() => kaneApi.generateIdeas({ brandId: scope.brandId ?? undefined, channelIds: scope.channelId ? [scope.channelId] : undefined }), { keys: [['kane', 'tasks']], ok: () => toast.success(t('ideas.genToast')) })
  const discard = useKaneMutation((id: number) => kaneApi.patchIdea(id, { status: 'discarded' }), { keys: [['kane', 'ideas']] })
  const move = useKaneMutation((a: { id: number; status: 'inbox' | 'shortlist' }) => kaneApi.patchIdea(a.id, { status: a.status }), { keys: [['kane', 'ideas']] })
  const dispatch = useKaneMutation(
    () => kaneApi.dispatch({ ideaIds: chosen.map((i) => i.id), steps, ...(videoMode === NONE ? {} : { videoMode }), after, brandId, channelIds }),
    {
      keys: [['kane']],
      ok: (r) => {
        setErrors(r.errors ?? [])
        if (r.jobs?.length) { toast.success(t('ideas.dispatchToast', { count: r.jobs.length })); setSel(new Set()); navigate('/content/production') }
      },
    },
  )
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const toggleCh = (id: string) => setChPick(() => { const n = new Set(channelIds); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const s = settings.data
  const unconfirmed = chosen.filter((i) => i.formatStatus !== 'confirmed').length

  return (
    <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 rounded-[14px] border bg-tint px-3 py-2 text-sm text-tint-foreground">
          <Sparkles className="size-4 text-primary" aria-hidden />
          <span>{s?.ideasTime ? <>{t('ideas.bannerBefore')}<b>{s.ideasTime}</b>{t('ideas.bannerAfter', { count: s.ideasPerDay })}</> : t('ideas.autoSuggestOff')}</span>
          <Button size="sm" variant="outline" className="ml-auto" onClick={() => setAddOpen(true)}><Plus /> {t('ideas.add.btn')}</Button>
          <Button size="sm" variant="outline" disabled={generate.isPending} onClick={() => generate.mutate(undefined)}>{generate.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} {t('ideas.suggestMore')}</Button>
        </div>
        <TaskStrip kind="kane-ideas" />
        <div className="flex flex-wrap items-center gap-2 max-md:max-h-[36dvh] max-md:overflow-y-auto">
          <DateFilter range={dates.range} onChange={dates.setRange} />
          <div role="group" aria-label={t('ideas.filterStatusAria')} className="flex flex-wrap overflow-hidden rounded-[10px] border bg-muted p-[3px]">
            {STATUS_TABS.map(([k, labelKey]) => (
              <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={cn('h-9 rounded-[8px] px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring', status === k ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground')}>
                {t(labelKey)} <span className="text-xs">{counts[k]}</span>
              </button>
            ))}
          </div>
          <Pick value={fFormat} onChange={setFFormat} placeholder={t('ideas.dlg.format')} items={[[NONE, t('ideas.allFormats')], ...(formats.data ?? []).map((f): [string, string] => [f.id, f.name])]} />
          <Pick value={fEov} onChange={setFEov} placeholder={t('ideas.dlg.eov')} items={[[NONE, t('ideas.allEov')], ...KANE_EOVS.map((e): [string, string] => [e, labels.eov[e]])]} />
          <Pick value={fMedia} onChange={setFMedia} placeholder={t('ideas.dlg.mediaPlaceholder')} items={[[NONE, t('ideas.allTypes')], ...KANE_MEDIA.map((e): [string, string] => [e, labels.media[e]])]} />
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pb-4">
          {ideas.isLoading ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />) : ideas.isError ? (
            <p className="text-sm text-destructive">{t('ideas.loadError', { msg: errMsg(ideas.error, locale) })}</p>
          ) : rows.length === 0 ? (
            <EmptyState title={status === 'inbox' ? t('ideas.emptyInboxTitle') : t('ideas.emptyOtherTitle')}>
              {status === 'inbox' ? <p>{t('ideas.emptyInboxHint')}</p> : null}
            </EmptyState>
          ) : rows.map((i) => {
            const selectable = i.status === 'inbox' || i.status === 'shortlist'
            return (
              <div key={i.id} className={cn('flex gap-3 rounded-[14px] border bg-card p-3 shadow-xs', sel.has(i.id) && 'border-tint-border bg-tint')}>
                <Checkbox className="mt-1" disabled={!selectable} checked={sel.has(i.id)} onCheckedChange={() => toggle(i.id)} aria-label={t('ideas.selectAria', { title: i.title })} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-start gap-2">
                    <Chip tone={i.rank === 1 ? 'ok' : 'muted'}>{rankLabel(i.rank, locale)}</Chip>
                    <p className="min-w-0 flex-1 text-sm font-semibold leading-snug">{i.title}</p>
                    <Button size="icon-xs" variant="ghost" aria-label={t('ideas.editAria', { title: i.title })} onClick={() => setEdit(i)}><Pencil /></Button>
                    {i.status === 'inbox' ? <Button size="xs" variant="ghost" disabled={move.isPending} onClick={() => move.mutate({ id: i.id, status: 'shortlist' })}><ListPlus /> {t('ideas.shortlist')}</Button> : null}
                    {i.status === 'shortlist' ? <Button size="xs" variant="ghost" disabled={move.isPending} onClick={() => move.mutate({ id: i.id, status: 'inbox' })}><ArrowLeft /> {t('ideas.backToInbox')}</Button> : null}
                    {i.status !== 'discarded' && i.status !== 'assigned' ? <Button size="xs" variant="ghost" disabled={discard.isPending} onClick={() => discard.mutate(i.id)}><X /> {t('common.discard')}</Button> : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {i.formatName ? <Chip>{i.formatName}</Chip> : null}
                    {i.formatStatus && i.formatStatus !== 'confirmed' ? <Chip tone="warn" title={t('ideas.unconfirmedTitle')}><AlertTriangle className="size-3" /> {t('ideas.unconfirmedFormat')}</Chip> : null}
                    {i.eov ? <Chip tone="info">EOV: {labels.eov[i.eov]}</Chip> : null}
                    {i.angle ? <Chip>{t('ideas.angleChip', { angle: labels.angle[i.angle] })}</Chip> : null}
                    {i.media ? <Chip>{labels.media[i.media]}</Chip> : null}
                    {i.hypothesis ? <Chip>{i.hypothesis}</Chip> : null}
                    <Chip tone="info">{i.source === 'manual' ? t('mc.src.manual') : i.source === 'bot' ? t('mc.src.bot') : t('mc.src.auto')}</Chip>
                  </div>
                  {i.channelIds.length ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{t('mc.suggestedFor')}</span>
                      {i.channelIds.map((id) => <Chip key={id}>{chName(id)}</Chip>)}
                    </div>
                  ) : null}
                  {i.lastDab ? <p className="text-sm italic text-muted-foreground">“{i.lastDab}”</p> : null}
                  {i.video ? (
                    <a href={i.video.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
                      <ExternalLink className="size-3 shrink-0" /><span className="truncate">{t('ideas.fromVideo', { title: i.video.title, channel: i.video.channelName })}{i.video.ratio != null ? ` · x${i.video.ratio.toFixed(1)}` : ''}</span>
                    </a>
                  ) : null}
                  {i.alsoUsedBy.length ? (
                    <p className={`flex flex-wrap items-center gap-1 text-xs ${i.alsoUsedBy.some((u) => u.conflict) ? 'text-warn-foreground' : 'text-muted-foreground'}`}>
                      <AlertTriangle className="size-3 shrink-0" aria-hidden />
                      {t('ideas.alsoUsedBy', { list: i.alsoUsedBy.map((u) => `${u.brandName} (${u.daysAgo === 0 ? t('ideas.today') : t('ideas.daysAgo', { n: u.daysAgo })}${u.angle ? ` · ${u.angle}` : ''})`).join(', ') })}
                    </p>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <aside className="min-h-0 overflow-y-auto overscroll-contain pb-4 xl:sticky xl:top-0 xl:self-start xl:max-h-full">
        <Card className="rounded-[14px] shadow-xs"><CardContent className="space-y-4 p-4">
          <h3 className="text-base font-semibold">{t('ideas.sendHeading')}</h3>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t('ideas.stepsLegend')}</legend>
            {([['write', t('ideas.stepWrite')], ['review', t('ideas.stepReview')], ['video', t('ideas.stepVideo')]] as const).map(([k, l]) => (
              <label key={k} className="flex items-center gap-2 text-sm"><Switch checked={steps[k]} onCheckedChange={(v) => setSteps((x) => ({ ...x, [k]: v }))} /> {l}</label>
            ))}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="d-brand">{t('mc.brand')}</Label>
            <Pick id="d-brand" value={brandId} onChange={(v) => { setBrandPick(v); setChPick(null) }} placeholder={t('mc.brand')} items={(chData?.brands ?? []).map((b): [string, string] => [b.id, b.name])} />
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">{t('mc.channels')}</legend>
            {brandChannels.length === 0 ? <p className="text-xs text-muted-foreground">{t('mc.noChannels')}</p> : brandChannels.map((c) => {
              const d = c.runway.daysLeft
              const low = d != null && d < 2
              return (
                <label key={c.channel.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={channelIds.includes(c.channel.id)} onCheckedChange={() => toggleCh(c.channel.id)} />
                  <PlatformIcon platform={c.channel.platform as never} colored className="size-3.5" />
                  <span className="min-w-0 flex-1 truncate">{c.channel.name}</span>
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[11px]', low ? 'border border-warn-border bg-warn text-warn-foreground' : 'bg-muted text-muted-foreground')}>{d == null ? t('mc.noSlots') : t('mc.daysLeft', { n: d })}</span>
                </label>
              )
            })}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="d-mode">{t('ideas.videoMethod')}</Label>
            <Pick id="d-mode" value={videoMode} onChange={(v) => setVideoMode(v as KaneVideoMode)} placeholder={t('ideas.videoMethod')} items={[[NONE, t('mc.channelDefault')], ...KANE_VIDEO_MODES.map((m): [string, string] => [m, labels.videoMode[m]])]} />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t('ideas.whenDone')}</legend>
            {KANE_AFTER.map((a) => (
              <label key={a} className="flex items-start gap-2 text-sm">
                <input type="radio" name="kane-after" className="mt-1" checked={after === a} onChange={() => setAfter(a)} />
                <span>{a === 'review' ? t('ideas.afterReview') : t('ideas.afterAuto')}</span>
              </label>
            ))}
            {after === 'auto' ? (
              <p className="rounded-[10px] bg-inner p-2 text-xs text-muted-foreground">
                {t('ideas.autoHintStart')}{s ? <>{t('ideas.autoHintScoreBefore')}<b>{s.autoMinScore}</b>{t('ideas.autoHintScoreAfter')}</> : null}{t('ideas.autoHintEnd')}
                {unconfirmed ? <span className="mt-1 block text-warn-foreground">{t('ideas.unconfirmedWarn', { count: unconfirmed })}</span> : null}
              </p>
            ) : null}
          </fieldset>
          {chosen.length && channelIds.length ? <p className="rounded-[10px] bg-inner p-2 text-xs">{t('mc.summary', { n: chosen.length, m: channelIds.length, p: chosen.length * channelIds.length })}</p> : null}
          {errors.length ? <ul role="alert" className="space-y-1 rounded-[10px] border border-warn-border bg-warn p-2 text-xs text-warn-foreground">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul> : null}
          <Button className="w-full" disabled={chosen.length === 0 || !brandId || channelIds.length === 0 || dispatch.isPending} onClick={() => dispatch.mutate(undefined)}>
            {dispatch.isPending ? <Loader2 className="animate-spin" /> : <Send />} {t('ideas.sendBtn', { count: chosen.length })}
          </Button>
          {chosen.length === 0 ? <p className="text-xs text-muted-foreground">{t('ideas.tickHint')}</p> : channelIds.length === 0 ? <p className="text-xs text-muted-foreground">{t('mc.pickChannel')}</p> : null}
        </CardContent></Card>
      </aside>
      <IdeaDialog idea={edit} onClose={() => setEdit(null)} />
      <IdeaAddDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  )
}
