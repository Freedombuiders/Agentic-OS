import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Check, Loader2, Plus, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { BRAND_CTA_STYLES, BRAND_LEVELS, marketingBrandSchema, type MarketingBrand, type MarketingWorkspace, type MktChannel } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { marketingI18n } from '@/i18n/marketing'
import { platformName } from '../marketing-api'
import { addressLabel, QuestionsDialog, SuggestDialog, applySuggestion } from './brand-ai'
import { Field, RefField, SelectField, SourcesField } from './fields'
import { slug, workspaceApi } from './workspace-api'
import { BrandLibraryStep } from './brand-library'
import { useChannelRoutes, usePublishLog } from './brands-api'
import { PublishFlow, PublishLog, RouteBadge } from './publish-flow'
import { BrandNiches, BrandProducts } from './brand-commerce'
import { BrandKols } from './brand-kols'

export const STEPS = [
  { id: 1, title: 'Positioning and message', hint: 'Name, positioning, pillars' },
  { id: 2, title: 'Target audience', hint: 'Who you write for' },
  { id: 3, title: 'Voice and style', hint: 'Address, energy, mix' },
  { id: 4, title: 'AI KOLs and presenters', hint: 'Who appears in videos' },
  { id: 5, title: 'Assets', hint: 'Photos, B-roll, folders' },
  { id: 6, title: 'Channels', hint: 'Assign channels, publishing route' },
  { id: 7, title: 'Kane content rules', hint: 'Brand level, mistakes to avoid' },
] as const
const STEP_KEYS = [
  { id: 1, titleKey: 'wizard.step.1.title', hintKey: 'wizard.step.1.hint' },
  { id: 2, titleKey: 'wizard.step.2.title', hintKey: 'wizard.step.2.hint' },
  { id: 3, titleKey: 'wizard.step.3.title', hintKey: 'wizard.step.3.hint' },
  { id: 4, titleKey: 'wizard.step.4.title', hintKey: 'wizard.step.4.hint' },
  { id: 5, titleKey: 'wizard.step.5.title', hintKey: 'wizard.step.5.hint' },
  { id: 6, titleKey: 'wizard.step.6.title', hintKey: 'wizard.step.6.hint' },
  { id: 7, titleKey: 'wizard.step.7.title', hintKey: 'wizard.step.7.hint' },
] as const
export const STEP_COUNT = STEP_KEYS.length
const STATUS_KEY = { draft: 'wizard.status.draft', active: 'wizard.status.active', paused: 'wizard.status.paused' } as const
const KIND_KEY = { personal: 'wizard.kind.personal', company: 'wizard.kind.company', product: 'wizard.kind.product' } as const
const CTA_STYLE_KEYS: Record<(typeof BRAND_CTA_STYLES)[number], `wizard.cta.${(typeof BRAND_CTA_STYLES)[number]}`> = {
  democratic: 'wizard.cta.democratic',
  benevolent: 'wizard.cta.benevolent',
  'laissez-faire': 'wizard.cta.laissez-faire',
}
const CTA_EXAMPLE_KEYS: Record<(typeof BRAND_CTA_STYLES)[number], `wizard.ctaEx.${(typeof BRAND_CTA_STYLES)[number]}`> = {
  democratic: 'wizard.ctaEx.democratic',
  benevolent: 'wizard.ctaEx.benevolent',
  'laissez-faire': 'wizard.ctaEx.laissez-faire',
}
const TARGETS = { feelings: 25, facts: 20, fun: 15 } as const
const MIX_KEYS = { feelings: 'wizard.mix.feelings', facts: 'wizard.mix.facts', fun: 'wizard.mix.fun' } as const
const LEVEL_KEYS: Record<(typeof BRAND_LEVELS)[number], { titleKey: `wizard.level.${(typeof BRAND_LEVELS)[number]}.title`; descKey: `wizard.level.${(typeof BRAND_LEVELS)[number]}.desc` }> = {
  none: { titleKey: 'wizard.level.none.title', descKey: 'wizard.level.none.desc' },
  end: { titleKey: 'wizard.level.end.title', descKey: 'wizard.level.end.desc' },
  subtle: { titleKey: 'wizard.level.subtle.title', descKey: 'wizard.level.subtle.desc' },
}
const DRIVER_KEYS = ['wizard.driver.0', 'wizard.driver.1', 'wizard.driver.2', 'wizard.driver.3'] as const
const energyKey = (n: number): 'wizard.energy.calm' | 'wizard.energy.balanced' | 'wizard.energy.friendly' | 'wizard.energy.lively' =>
  n <= 3 ? 'wizard.energy.calm' : n <= 6 ? 'wizard.energy.balanced' : n <= 8 ? 'wizard.energy.friendly' : 'wizard.energy.lively'

export function stepDone(b: MarketingBrand, id: number): boolean {
  switch (id) {
    case 1: return !!b.name.trim() && !!b.positioning.trim() && b.pillars.some((p) => p.trim())
    case 2: return !!b.audience.trim()
    case 3: return !!b.voice.trim() || b.style.lastDabs.length > 0
    case 4: return b.kolIds.length > 0 || (b.personaIds.length > 0 && !!b.defaultPersonaId)
    case 5: return b.library.photos.length + b.library.broll.length + b.library.folders.length > 0
    case 6: return b.channelIds.length > 0
    default: return !!b.rules.trim() || b.style.avoid.length > 0 || b.colors.length > 0 || !!b.logo
  }
}

function ChipsEditor({ label, value, onChange, placeholder, max }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder: string; max: number }) {
  const t = marketingI18n.useT()
  const [draft, setDraft] = useState('')
  const add = () => { const v = draft.trim(); if (v && !value.includes(v) && value.length < max) onChange([...value, v]); setDraft('') }
  return <div className="space-y-2"><div className="flex flex-wrap gap-1.5">{value.map((v) => <Badge key={v} variant="secondary" className="gap-1">{v}<button type="button" aria-label={t('ws.removeItemAria', { name: v })} className="rounded-full hover:text-destructive" onClick={() => onChange(value.filter((x) => x !== v))}><X className="size-3" aria-hidden /></button></Badge>)}</div>
    <div className="flex gap-2"><Input aria-label={label} value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} /><Button type="button" variant="outline" onClick={add} disabled={!draft.trim()}><Plus aria-hidden />{t('common.add')}</Button></div></div>
}
function Block({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return <div className="space-y-3 border-t py-4 first:border-t-0"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{title}</h3>{right}</div>{children}</div>
}
function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ id: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-[10px] border bg-muted p-[3px]">{options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={`rounded-[8px] px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${value === o.id ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}>{o.label}</button>)}</div>
}

function VoiceTest({ brand }: { brand: MarketingBrand }) {
  const t = marketingI18n.useT()
  const run = useMutation({ mutationFn: () => workspaceApi.voiceSample(brand) })
  const d = run.data
  return <Block title={t('wizard.voiceTest.title')} right={<Button type="button" size="sm" variant="outline" disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}{d ? t('wizard.voiceTest.rewrite') : t('wizard.voiceTest.write')}</Button>}>
    {!d && !run.isError && <p className="text-sm text-muted-foreground">{t('wizard.voiceTest.desc')}</p>}
    {run.isError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{run.error.message}</p>}
    {d && <><p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm leading-relaxed">{d.text}</p>
      <div className="flex flex-wrap gap-1.5">{d.mix ? (Object.keys(MIX_KEYS) as Array<keyof typeof MIX_KEYS>).map((k) => <Badge key={k} variant={d.mix![k] >= TARGETS[k] ? 'secondary' : 'outline'}>{t(MIX_KEYS[k])} ~{d.mix![k]}%</Badge>) : <Badge variant="outline">{t('wizard.voiceTest.noMix')}</Badge>}</div>
      <p className="text-xs text-muted-foreground">{t('wizard.voiceTest.estimateNote')}</p></>}
  </Block>
}

function Step3({ b, set, setStyle }: { b: MarketingBrand; set: <K extends keyof MarketingBrand>(k: K, v: MarketingBrand[K]) => void; setStyle: (p: Partial<MarketingBrand['style']>) => void }) {
  const t = marketingI18n.useT()
  const s = b.style
  const total = s.mix.feelings + s.mix.facts + s.mix.fun
  return <>
    <Block title={t('wizard.step3.address')}><Seg label={t('wizard.step3.address')} value={s.address} onChange={(address) => setStyle({ address })} options={(['tony-anh-chi', 'minh-ban', 'toi-cac-ban', 'custom'] as const).map((id) => ({ id, label: addressLabel(id) }))} />
      {s.address === 'custom' && <Field label={t('wizard.step3.customAddress')} value={s.addressCustom} onChange={(addressCustom) => setStyle({ addressCustom })} placeholder={t('wizard.step3.customAddressPlaceholder')} />}</Block>
    <Block title={t('wizard.step3.energy')} right={<span className="text-sm text-muted-foreground">{s.energy}/10 · {t(energyKey(s.energy))}</span>}>
      <div className="flex items-center gap-3"><span className="text-xs text-muted-foreground">{t('wizard.step3.calm')}</span><input type="range" aria-label={t('wizard.step3.energy')} min={1} max={10} value={s.energy} onChange={(e) => setStyle({ energy: Number(e.target.value) })} className="h-2 flex-1 accent-primary" /><span className="text-xs text-muted-foreground">{t('wizard.step3.lively')}</span></div></Block>
    <Block title={t('wizard.step3.mixTitle')} right={<Badge variant={total >= 75 ? 'secondary' : 'outline'} className={total >= 75 ? '' : 'border-destructive text-destructive'}>{t('wizard.step3.mixTotal', { total })}</Badge>}>
      <div className="grid grid-cols-[72px_minmax(0,1fr)_88px] items-center gap-x-3 gap-y-3 text-sm">{(Object.keys(MIX_KEYS) as Array<keyof typeof MIX_KEYS>).map((k) => <MixRow key={k} k={k} v={s.mix[k]} onChange={(v) => setStyle({ mix: { ...s.mix, [k]: v } })} />)}</div>
      <div className="space-y-3 pt-1">
        <label className="flex items-center gap-3 text-sm"><Switch checked={s.blockValues} onCheckedChange={(blockValues) => setStyle({ blockValues })} aria-label={t('wizard.step3.blockValuesAria')} /><span>{t('wizard.step3.blockValues')}<span className="text-muted-foreground">{t('wizard.step3.blockValuesEx')}</span></span></label>
        <label className="flex items-center gap-3 text-sm"><Switch checked={s.blockAutocratic} onCheckedChange={(blockAutocratic) => setStyle({ blockAutocratic })} aria-label={t('wizard.step3.blockAutocraticAria')} /><span>{t('wizard.step3.blockAutocratic')}<span className="text-muted-foreground">{t('wizard.step3.blockAutocraticEx')}</span></span></label>
      </div></Block>
    <Block title={t('wizard.step3.ctaStyle')}><div className="grid gap-2 sm:grid-cols-3">{BRAND_CTA_STYLES.map((id) => <button key={id} type="button" aria-pressed={s.ctaStyle === id} onClick={() => setStyle({ ctaStyle: id })} className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring ${s.ctaStyle === id ? 'border-tint-border bg-tint text-tint-foreground' : 'bg-card hover:bg-accent'}`}><b className="text-sm font-semibold">{t(CTA_STYLE_KEYS[id])}</b><span className="text-xs text-muted-foreground">{t(CTA_EXAMPLE_KEYS[id])}</span></button>)}</div></Block>
    <Block title={t('wizard.step3.keepEnglish')}><ChipsEditor label={t('wizard.step3.keepEnglishAria')} value={s.keepEnglish} onChange={(keepEnglish) => setStyle({ keepEnglish })} placeholder="AI Agent, Workflow…" max={40} /></Block>
    <Block title={t('wizard.step3.lastDabs')}><Textarea aria-label={t('wizard.step3.lastDabsAria')} rows={3} value={s.lastDabs.join('\n')} onChange={(e) => setStyle({ lastDabs: e.target.value.split('\n').map((x) => x.slice(0, 300)) })} /><p className="text-xs text-muted-foreground">{t('wizard.step3.lastDabsHint')}</p></Block>
    <VoiceTest brand={b} />
    <details className="rounded-lg border px-3 py-2"><summary className="cursor-pointer text-sm font-medium">{t('wizard.step3.moreDetails')}</summary><div className="space-y-4 py-3">
      <Field label={t('wizard.step3.voiceAndAddress')} multiline value={b.voice} onChange={(v) => set('voice', v)} placeholder={t('wizard.step3.voicePlaceholder')} />
      <Field label={t('wizard.step3.videoRules')} multiline value={b.speaking} onChange={(v) => set('speaking', v)} />
      <Field label={t('wizard.step3.chatVoice')} multiline value={b.chat} onChange={(v) => set('chat', v)} />
    </div></details>
  </>
}
function MixRow({ k, v, onChange }: { k: keyof typeof MIX_KEYS; v: number; onChange: (v: number) => void }) {
  const t = marketingI18n.useT()
  const label = t(MIX_KEYS[k])
  return <><span>{label}</span><input type="range" aria-label={`${label} %`} min={0} max={100} step={1} value={v} onChange={(e) => onChange(Number(e.target.value))} className="h-2 accent-primary" /><span className={v >= TARGETS[k] ? 'text-muted-foreground' : 'text-destructive'}>{v}% · ≥{TARGETS[k]}</span></>
}

export function BrandWizard({ initial, w, channels, step, onStep, onSaved, onUpdated, quickBrain }: {
  initial: MarketingBrand | null; w: MarketingWorkspace; channels: MktChannel[]; step: number; onStep: (n: number) => void
  onSaved: (w: MarketingWorkspace, id: string, nextStep: number | null) => void; onUpdated?: () => void; quickBrain?: React.ReactNode
}) {
  const t = marketingI18n.useT()
  const [brand, setBrand] = useState<MarketingBrand>(() => initial ?? { ...marketingBrandSchema.parse({ id: 'new-brand', name: 'New brand' }), name: '' })
  const [base, setBase] = useState({ folderId: w.folderId, hash: w.hash })
  const [created, setCreated] = useState(!!initial)
  const [customId, setCustomId] = useState(false)
  const [colors, setColors] = useState(brand.colors.join(', '))
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<'suggest' | 'questions' | null>(null)
  const set = <K extends keyof MarketingBrand>(k: K, v: MarketingBrand[K]) => setBrand((b) => ({ ...b, [k]: v }))
  const setStyle = (p: Partial<MarketingBrand['style']>) => setBrand((b) => ({ ...b, style: { ...b.style, ...p } }))
  const cur = STEP_KEYS.find((s) => s.id === step) ?? STEP_KEYS[0]
  const merged = useMemo(() => ({ ...brand, colors: colors.split(/[,\s]+/).filter((c) => /^#[a-f0-9]{6}$/i.test(c)) }), [brand, colors])
  const done = STEP_KEYS.map((s) => stepDone(merged, s.id))
  const count = done.filter(Boolean).length
  const missing = STEP_KEYS.filter((_, i) => !done[i]).map((s) => t(s.titleKey))
  const stale = w.hash !== base.hash
  const save = useMutation({ mutationFn: (b: MarketingBrand) => workspaceApi.saveBrand(base, b, !created), onError: (e: Error) => setError(e.message) })
  const owned = new Map(w.catalog.brands.filter((b) => b.id !== initial?.id).flatMap((b) => b.channelIds.map((id) => [id, b.name] as const)))

  function submit(next: number | null) {
    const parsed = marketingBrandSchema.safeParse({ ...brand, pillars: brand.pillars.filter((p) => p.trim()), style: { ...brand.style, lastDabs: brand.style.lastDabs.map((x) => x.trim()).filter(Boolean) }, colors: colors.split(/[,\s]+/).filter(Boolean) })
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? t('wizard.checkData')); return }
    setError('')
    save.mutate(parsed.data, { onSuccess: (r) => { setBase({ folderId: r.workspace.folderId, hash: r.workspace.hash }); setCreated(true); setBrand(parsed.data); onSaved(r.workspace, parsed.data.id, next); toast.success(t('wizard.savedToast')) } })
  }
  const nextLabel = step < STEP_COUNT ? t('wizard.saveAndNext', { n: step + 1 }) : t('wizard.saveAndFinish')
  const nextStep = step < STEP_COUNT ? step + 1 : null
  const routes = useChannelRoutes()
  const log = usePublishLog(created && step === 6 ? brand.id : null)
  const noSteps = (c: MktChannel) => `${platformName(c.platform)} · ${c.status === 'active' ? t('strip.connected') : t('wizard.checkConnection')}`

  return <div className="space-y-4">
    <Card className="grid gap-3 rounded-[14px] px-5 py-4 shadow-xs md:grid-cols-[minmax(240px,1fr)_auto] md:items-center">
      <div className="min-w-0 space-y-2"><div className="flex flex-wrap items-baseline gap-2"><span className="text-2xl font-bold">{count}/{STEP_COUNT}</span><span className="text-sm text-muted-foreground">{count < STEP_COUNT ? t('wizard.stepsDonePartial') : t('wizard.stepsDoneFull')}</span></div><Progress value={(count / STEP_COUNT) * 100} aria-label={t('wizard.progressAria')} className="h-2" /></div>
      <Button type="button" className="justify-self-start md:justify-self-end" onClick={() => setDialog('suggest')} disabled={!brand.name.trim()}><Sparkles aria-hidden />{t('brand.suggest.title')}</Button>
      {missing.length > 0 && <div className="flex flex-wrap gap-1.5 md:col-span-2">{missing.map((m) => <Badge key={m} variant="outline" className="border-warn-border bg-warn text-warn-foreground">{t('wizard.missing', { name: m })}</Badge>)}</div>}
    </Card>
    <nav aria-label={t('wizard.stepsNavAria')} className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{STEP_KEYS.map((s, i) => <button key={s.id} type="button" aria-current={step === s.id ? 'step' : undefined} onClick={() => onStep(s.id)} className={`flex min-w-0 items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring ${step === s.id ? 'border-primary bg-card shadow-xs' : 'bg-card/50'}`}>
        <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${step === s.id ? 'bg-primary text-primary-foreground' : done[i] ? 'bg-emerald-600 text-white' : 'bg-muted'}`}>{done[i] && step !== s.id ? <Check className="size-3.5" aria-label={t('wizard.doneAria')} /> : s.id}</span>
        <span className="min-w-0"><span className="line-clamp-2 block text-[13px] leading-tight font-semibold">{t(s.titleKey)}</span><span className="block truncate text-[11px] text-muted-foreground">{step === s.id ? t('wizard.editing') : t(s.hintKey)}</span></span></button>)}</nav>
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="min-w-0 gap-0 rounded-[14px] p-5 shadow-xs">
        <div className="space-y-1 pb-3"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('wizard.stepOf', { step })}</span><h2 className="text-lg font-bold">{t(cur.titleKey)}</h2></div>
        {step === 1 && <>
          <div className="grid gap-4 py-3 sm:grid-cols-2"><Field label={t('wizard.brandName')} required value={brand.name} onChange={(name) => setBrand((b) => ({ ...b, name, ...(!created && !customId ? { id: slug(name) || 'new-brand' } : {}) }))} /><Field label={t('wizard.brandId')} value={brand.id} disabled={created} onChange={(id) => { setCustomId(true); set('id', id) }} hint={t('wizard.brandIdHint')} /></div>
          <div className="grid gap-4 pb-3 sm:grid-cols-2"><SelectField label={t('wizard.brandType')} value={brand.kind} onChange={(v) => set('kind', v as MarketingBrand['kind'])}><option value="personal">{t('wizard.kind.personal')}</option><option value="company">{t('wizard.kind.company')}</option><option value="product">{t('wizard.kind.product')}</option></SelectField><SelectField label={t('wizard.status')} value={brand.status} onChange={(v) => set('status', v as MarketingBrand['status'])}><option value="draft">{t('wizard.status.draft')}</option><option value="active">{t('wizard.status.active')}</option><option value="paused">{t('wizard.status.paused')}</option></SelectField></div>
          <div className="space-y-4 border-t py-4"><Field label={t('brand.field.positioning')} multiline value={brand.positioning} onChange={(v) => set('positioning', v)} /><Field label={t('brand.field.pillars')} multiline value={brand.pillars.join('\n')} onChange={(v) => set('pillars', v.split('\n'))} hint={t('wizard.pillarsHint')} /><Field label={t('wizard.ctaTarget')} multiline value={brand.cta} onChange={(v) => set('cta', v)} /></div>
          <BrandNiches brandId={brand.id} value={brand.nicheIds} onChange={(v) => set('nicheIds', v)} />
          <Block title={t('wizard.brainSources')}><SourcesField value={brand.sources} onChange={(v) => set('sources', v)} w={w} /></Block>
        </>}
        {step === 2 && <div className="space-y-4 py-3"><Field label={t('brand.field.audience')} multiline value={brand.audience} onChange={(v) => set('audience', v)} hint={t('wizard.audienceHint')} /></div>}
        {step === 3 && <Step3 b={brand} set={set} setStyle={setStyle} />}
        {step === 4 && <div className="space-y-4 py-3">
          <BrandKols value={brand.kolIds} main={brand.defaultKolId} onChange={(kolIds, defaultKolId) => setBrand((b) => ({ ...b, kolIds, defaultKolId }))} />
          <div className="space-y-1 border-t pt-4"><h3 className="text-sm font-semibold">{t('wizard.personasTitle')}</h3><p className="text-xs leading-relaxed text-muted-foreground">{t('wizard.personasIntro')}</p></div>
          {w.catalog.personas.length ? <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{w.catalog.personas.map((p) => <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border p-3 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={brand.personaIds.includes(p.id)} onChange={(e) => setBrand((b) => ({ ...b, personaIds: e.target.checked ? [...b.personaIds, p.id] : b.personaIds.filter((id) => id !== p.id), defaultPersonaId: !e.target.checked && b.defaultPersonaId === p.id ? null : b.defaultPersonaId }))} />{p.name}</label>)}</div> : <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">{t('wizard.personasEmpty')}</p>}
          <SelectField label={t('wizard.defaultPersona')} value={brand.defaultPersonaId ?? ''} onChange={(v) => set('defaultPersonaId', v || null)}><option value="">{t('wizard.noDefaultPresenter')}</option>{w.catalog.personas.filter((p) => brand.personaIds.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectField>
          <Button type="button" variant="outline" asChild><Link to="/brands?tab=personas">{t('wizard.openPersonaLib')}<ArrowRight aria-hidden /></Link></Button>
        </div>}
        {step === 5 && <>
          <BrandProducts brandId={brand.id} saved={created} />
          <BrandLibraryStep brand={brand} saved={created} w={w} onChange={(library) => set('library', library)} />
        </>}
        {step === 6 && <div className="space-y-3 py-3">
          <PublishFlow compact />
          <p className="text-xs text-muted-foreground">{t('wizard.channelsIntro')}</p>
          {channels.length ? <div className="grid gap-2 sm:grid-cols-2">{channels.map((c) => <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border p-3"><input type="checkbox" className="size-4 accent-primary" checked={brand.channelIds.includes(c.id)} disabled={owned.has(c.id)} onChange={(e) => set('channelIds', e.target.checked ? [...brand.channelIds, c.id] : brand.channelIds.filter((id) => id !== c.id))} /><span className="min-w-0 flex-1"><span className="block text-sm">{c.name}</span><span className="text-xs text-muted-foreground">{noSteps(c)}{routes.data?.[c.id]?.market ? ` · ${t('wizard.marketLang', { market: routes.data[c.id]!.market!, lang: routes.data[c.id]!.language === 'en' ? 'English' : 'Tiếng Việt' })}` : ''}{owned.has(c.id) ? t('wizard.belongsTo', { name: owned.get(c.id) ?? '' }) : ''}</span>{routes.data?.[c.id] && !routes.data[c.id]!.ready && brand.channelIds.includes(c.id) && <span className="block text-xs text-warn-foreground">{routes.data[c.id]!.reason}</span>}</span><RouteBadge target={routes.data?.[c.id]} /></label>)}</div> : <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">{t('wizard.channelsEmpty')}</p>}
          {brand.channelIds.filter((id) => !channels.some((c) => c.id === id)).map((id) => <label key={id} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked onChange={() => set('channelIds', brand.channelIds.filter((v) => v !== id))} />{t('wizard.notSyncedSuffix', { id })}</label>)}
          <Button type="button" variant="outline" asChild><Link to="/marketing/channels">{t('wizard.connectChannelsBtn')}<ArrowRight aria-hidden /></Link></Button>
          {created && <Block title={t('pub.log.title')}><PublishLog items={log.data ?? []} /></Block>}
        </div>}
        {step === 7 && <>
          <Block title={t('wizard.brandLevelTitle')}><p className="text-sm leading-relaxed text-muted-foreground">{t('wizard.brandLevelDesc')}</p>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t('wizard.brandLevelTitle')}>{BRAND_LEVELS.map((id) => <button key={id} type="button" role="radio" aria-checked={brand.style.brandLevel === id} onClick={() => setStyle({ brandLevel: id })} className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring ${brand.style.brandLevel === id ? 'border-tint-border bg-tint text-tint-foreground' : 'bg-card hover:bg-accent'}`}><b className="text-sm font-semibold">{t(LEVEL_KEYS[id].titleKey)}</b><span className="text-xs text-muted-foreground">{t(LEVEL_KEYS[id].descKey)}</span></button>)}</div></Block>
          <Block title={t('wizard.driversTitle')}><ul className="list-disc space-y-1 pl-5 text-sm">{DRIVER_KEYS.map((dk) => <li key={dk}>{t(dk)}</li>)}</ul><p className="text-xs text-muted-foreground">{t('wizard.driversNote')}</p></Block>
          <Block title={t('wizard.extraAvoidTitle')}><ChipsEditor label={t('wizard.extraAvoidAria')} value={brand.style.avoid} onChange={(avoid) => setStyle({ avoid })} placeholder={t('wizard.extraAvoidPlaceholder')} max={30} /></Block>
          <Block title={t('wizard.requiredRulesBlock')}><Field label={t('wizard.requiredRules')} multiline value={brand.rules} onChange={(v) => set('rules', v)} /></Block>
          <Block title={t('wizard.identityTitle')}><div className="grid gap-4 sm:grid-cols-2"><Field label={t('wizard.brandColors')} value={colors} onChange={setColors} hint={t('wizard.brandColorsHint')} /><Field label={t('wizard.font')} value={brand.font} onChange={(v) => set('font', v)} /></div><RefField label={t('wizard.logo')} value={brand.logo} onChange={(v) => set('logo', v)} w={w} media /></Block>
        </>}
        {error && <div role="alert" className="mt-3 space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"><p>{error}</p>{(stale || /đã đổi/.test(error)) && <Button type="button" size="sm" variant="outline" onClick={() => { setBase({ folderId: w.folderId, hash: w.hash }); setError(''); onUpdated?.() }}>{t('wizard.useLatestBase')}</Button>}</div>}
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" disabled={step <= 1 || save.isPending} onClick={() => onStep(step - 1)}>{t('common.back')}</Button>
          <Button type="button" disabled={save.isPending || !brand.name.trim()} onClick={() => submit(nextStep)}>{save.isPending ? t('wizard.savingToBrain') : nextLabel}</Button>
        </div>
      </Card>
      <aside className="min-w-0 space-y-3" aria-label={t('wizard.aside.title')}>
        <Card className="gap-0 rounded-[14px] p-4 text-sm shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('wizard.aside.title')}</span>
          <Kv label={t('wizard.aside.brand')}><b>{brand.name || t('wizard.aside.unnamed')}</b> · {t(KIND_KEY[brand.kind])} · {t(STATUS_KEY[brand.status])}</Kv>
          <Kv label={t('wizard.aside.positioning')}>{brand.positioning || <span className="text-muted-foreground">{t('common.noneYet')}</span>}</Kv>
          <Kv label={t('wizard.aside.writesFor')}>{brand.audience || <span className="text-muted-foreground">{t('common.noneYet')}</span>}</Kv>
          <Kv label={t('wizard.aside.voice')}>{t('wizard.aside.voiceSummary', { address: addressLabel(brand.style.address), energy: brand.style.energy, feelings: brand.style.mix.feelings, facts: brand.style.mix.facts, fun: brand.style.mix.fun })}</Kv>
          <Kv label={t('wizard.aside.identity')}><span className="flex flex-wrap items-center gap-1.5">{merged.colors.map((c) => <span key={c} className="size-4 rounded border" style={{ backgroundColor: c }} title={c} />)}{brand.font && <span className="text-xs text-muted-foreground">{brand.font}</span>}{!merged.colors.length && !brand.font && <span className="text-muted-foreground">{t('common.noneYet')}</span>}</span></Kv>
          <Kv label={t('wizard.aside.channels')}><span className="flex flex-wrap gap-1">{brand.channelIds.map((id) => { const c = channels.find((x) => x.id === id); return <Badge key={id} variant={c ? 'secondary' : 'outline'}>{c?.name ?? t('wizard.aside.notLinked', { id })}</Badge> })}{!brand.channelIds.length && <span className="text-muted-foreground">{t('wizard.aside.noneAssigned')}</span>}</span></Kv>
          <Kv label={t('wizard.aside.savedIn')}><code className="break-all text-xs">{w.folderName} › {w.path}</code></Kv>
          <div className="mt-3 space-y-2 rounded-lg bg-muted p-3"><b className="text-[13px]">{t('wizard.aside.quickSetup')}</b>
            <Button type="button" size="sm" variant="outline" className="w-full justify-start" onClick={() => setDialog('questions')}>{t('brand.q.title')}</Button>
            <Button type="button" size="sm" variant="outline" className="w-full justify-start" disabled title={t('wizard.aside.comingSoon')}>{t('wizard.aside.pasteLinkSoon')}</Button>
            {quickBrain}
          </div>
        </Card>
      </aside>
    </div>
    {dialog === 'suggest' && <SuggestDialog brand={merged} folderId={w.folderId} onClose={() => setDialog(null)} onApply={(s, keys) => { setBrand((b) => applySuggestion(b, s, keys)); toast.success(t('wizard.filledToast')) }} />}
    {dialog === 'questions' && <QuestionsDialog brand={brand} onClose={() => setDialog(null)} onApply={(b) => { setBrand(b); toast.success(t('wizard.filledToast')) }} />}
  </div>
}
function Kv({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-0.5 border-t py-2.5 first-of-type:border-t-0"><span className="block text-xs text-muted-foreground">{label}</span><span className="block break-words">{children}</span></div>
}
