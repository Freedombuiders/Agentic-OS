import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Copy, Download, FileVideo, Save } from 'lucide-react'
import { toast } from 'sonner'
import { VOICE_LANGUAGES, lookReferences, personaPhotos, voiceLang, type MarketingPersona, type VoiceLanguage, videoBriefInputSchema, type MarketingWorkspace, type VideoBrief, type VideoBriefInput, type VideoContext, type VideoSelection } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { intlLocale, useLocale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'
import { ErrorCard } from '../mkt-common'
import { useChannels } from '../marketing-api'
import { Field, SelectField, fmtVoice } from './fields'
import { assetUrl, noteUrl, useMarketingWorkspace, workspaceApi } from './workspace-api'

/** Giọng của nhân vật cho ngôn ngữ video, cùng thứ tự với server (video.ts). */
function pickVoice(p: MarketingPersona | undefined, lang: VoiceLanguage | undefined): string | undefined {
  if (!p) return undefined
  const byLang = lang ? p.voiceByLang?.[lang] ?? p.voices.find((v) => voiceLang(v.language) === lang)?.id : undefined
  return byLang ?? p.defaultVoiceId ?? undefined
}

export function VideoPreparationPage() {
  const t = marketingI18n.useT()
  const q = useMarketingWorkspace()
  const [params] = useSearchParams()
  if (q.isPending) return <Page><Skeleton className="h-72" /></Page>
  if (q.isError) return <Page><ErrorCard error={q.error} onRetry={() => void q.refetch()} /></Page>
  const w = q.data.workspace
  if (!w.catalog.brands.length) return <Page><PageTitle title={t('video.noBrandTitle')} description={t('video.noBrandDesc')} /><div><Button asChild><Link to="/marketing/setup">{t('video.setupBrandBtn')}<ArrowRight aria-hidden /></Link></Button></div></Page>
  return <VideoBuilder key={w.folderId} w={w} requestedBrand={params.get('brand')} />
}

function VideoBuilder({ w, requestedBrand }: { w: MarketingWorkspace; requestedBrand: string | null }) {
  const t = marketingI18n.useT()
  const locale = useLocale()
  const [input, setInput] = useState<VideoBriefInput>(() => {
    const b = w.catalog.brands.find((b) => b.id === requestedBrand) ?? w.catalog.brands.find((b) => b.status !== 'paused') ?? w.catalog.brands[0]!
    const defaultPersona = w.catalog.personas.find((p) => p.id === b.defaultPersonaId)
    return { folderId: w.folderId, brandId: b.id, personaId: b.defaultPersonaId, voiceId: pickVoice(defaultPersona, undefined), aspect: '9:16', title: '', goal: '', durationS: 60, script: '' }
  })
  const [error, setError] = useState('')
  const [opened, setOpened] = useState<VideoBrief | null>(null)
  const qc = useQueryClient()
  const channels = useChannels()
  const brand = w.catalog.brands.find((b) => b.id === input.brandId)
  const persona = w.catalog.personas.find((p) => p.id === input.personaId)
  const selection: VideoSelection = { folderId: w.folderId, brandId: input.brandId, channelId: input.channelId, personaId: input.personaId, lookId: input.lookId, voiceId: input.voiceId, language: input.language, aspect: input.aspect }
  const context = useQuery({ queryKey: ['video-context', selection, w.hash], queryFn: () => workspaceApi.context(selection), enabled: !!brand && brand.status !== 'paused', retry: false })
  const briefs = useQuery({ queryKey: ['video-briefs', w.folderId, input.brandId], queryFn: () => workspaceApi.briefs(w.folderId, input.brandId) })
  const save = useMutation({ mutationFn: workspaceApi.createBrief, onSuccess: (item) => { setOpened(item); void qc.invalidateQueries({ queryKey: ['video-briefs'] }); void qc.invalidateQueries({ queryKey: ['brain'] }); toast.success(t('video.briefSavedToast')) }, onError: (e: Error) => setError(e.message) })
  const load = useMutation({ mutationFn: (id: string) => workspaceApi.brief(w.folderId, id), onSuccess: setOpened, onError: (e: Error) => toast.error(e.message) })
  const set = <K extends keyof VideoBriefInput>(key: K, value: VideoBriefInput[K]) => setInput((v) => ({ ...v, [key]: value }))
  const submit = () => {
    const parsed = videoBriefInputSchema.safeParse(input)
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? t('video.checkRequired')); return }
    setError(''); save.mutate(parsed.data)
  }
  return <Page>
    <PageTitle title={t('video.title')} description={t('video.description')} actions={<Button variant="outline" asChild><Link to={`/marketing/setup?brand=${input.brandId}`}>{t('video.editBrandBtn')}<ArrowRight aria-hidden /></Link></Button>} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,.85fr)]">
        <Card className="rounded-[14px] shadow-xs"><CardHeader><CardTitle>{t('video.briefCardTitle')}</CardTitle></CardHeader><CardContent><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
          <div className="grid gap-4 sm:grid-cols-2"><SelectField label={t('video.brand')} value={input.brandId} onChange={(brandId) => { const b = w.catalog.brands.find((b) => b.id === brandId)!; const dp = w.catalog.personas.find((p) => p.id === b.defaultPersonaId); setInput((v) => ({ ...v, brandId, personaId: b.defaultPersonaId, channelId: undefined, lookId: undefined, voiceId: pickVoice(dp, v.language) })); setError('') }}>{w.catalog.brands.map((b) => <option key={b.id} value={b.id} disabled={b.status === 'paused'}>{b.name}{b.status === 'paused' ? t('video.pausedSuffix') : ''}</option>)}</SelectField><SelectField label={t('video.plannedChannel')} value={input.channelId ?? ''} onChange={(v) => set('channelId', v || undefined)}><option value="">{t('video.chooseLater')}</option>{(channels.data ?? []).filter((c) => brand?.channelIds.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.platform}</option>)}</SelectField></div>
          <Field label={t('video.videoTitle')} value={input.title} onChange={(v) => set('title', v)} required placeholder={t('video.videoTitlePlaceholder')} />
          <Field label={t('video.goalLabel')} multiline value={input.goal} onChange={(v) => set('goal', v)} required placeholder={t('video.goalPlaceholder')} />
          <div className="grid gap-4 sm:grid-cols-2"><SelectField label={t('video.aspectRatio')} value={input.aspect} onChange={(v) => set('aspect', v as VideoBriefInput['aspect'])}>{['9:16', '16:9', '1:1', '4:5'].map((v) => <option key={v}>{v}</option>)}</SelectField><Field label={t('video.targetLength')} value={String(input.durationS)} onChange={(v) => set('durationS', Number(v))} /></div>
          <SelectField label={t('video.language')} value={input.language ?? ''} onChange={(v) => { const lang = (v || undefined) as VoiceLanguage | undefined; setInput((prev) => ({ ...prev, language: lang, voiceId: pickVoice(persona, lang) })) }}><option value="">{t('video.languageAuto')}</option>{VOICE_LANGUAGES.map((l) => <option key={l} value={l}>{t(l === 'vi' ? 'persona.lang.vi' : 'persona.lang.en')}</option>)}</SelectField>
          <SelectField label={t('video.presenter')} value={input.personaId ?? ''} onChange={(v) => { const np = w.catalog.personas.find((p) => p.id === v); setInput((prev) => ({ ...prev, personaId: v || null, lookId: undefined, voiceId: pickVoice(np, prev.language) })) }}><option value="">{t('video.noPresenter')}</option>{w.catalog.personas.filter((p) => brand?.personaIds.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectField>
          {persona && <div className="grid gap-4 sm:grid-cols-2"><SelectField label={t('video.look')} value={input.lookId ?? ''} onChange={(v) => set('lookId', v || undefined)}><option value="">{t('video.chooseLater')}</option>{persona.looks.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.aspect}</option>)}</SelectField><SelectField label={t('video.voice')} value={input.voiceId ?? ''} onChange={(v) => set('voiceId', v || undefined)}><option value="">{t('video.chooseLaterAudio')}</option>{persona.voices.map((v) => <option key={v.id} value={v.id}>{fmtVoice(v)}{persona.defaultVoiceId === v.id ? t('video.defaultSuffix') : ''}</option>)}</SelectField></div>}
          <Field label={t('video.scriptLabel')} multiline value={input.script} onChange={(v) => set('script', v)} hint={t('video.scriptHint')} />
          {error && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
          <Button disabled={save.isPending || !context.data || context.isFetching || !!context.error}><Save aria-hidden />{save.isPending ? t('wizard.savingToBrain') : t('video.saveBriefBtn')}</Button>
          <p className="text-xs leading-relaxed text-muted-foreground">{t('video.prepNote')}</p>
        </form></CardContent></Card>
        <div className="space-y-4">{context.isPending && context.fetchStatus !== 'idle' ? <Skeleton className="h-72" /> : context.isError ? <ErrorCard error={context.error} onRetry={() => void context.refetch()} /> : context.data ? <ContextPreview context={context.data} onRefresh={() => void context.refetch()} refreshing={context.isFetching} /> : <Card className="rounded-[14px] shadow-xs"><CardContent className="p-5 text-sm text-muted-foreground">{t('video.pickActiveBrand')}</CardContent></Card>}</div>
      </div>
      <Card className="rounded-[14px] shadow-xs"><CardHeader><CardTitle>{t('video.savedBriefsTitle', { name: brand?.name ?? '' })}</CardTitle></CardHeader><CardContent>{briefs.isPending ? <Skeleton className="h-20" /> : briefs.isError ? <ErrorCard error={briefs.error} onRetry={() => void briefs.refetch()} /> : briefs.data.length ? <div className="divide-y">{briefs.data.map((b) => <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="flex items-start gap-3"><FileVideo className="mt-1 size-4 text-muted-foreground" /><div><p className="text-sm font-medium">{b.title}</p><p className="text-xs text-muted-foreground">{new Date(b.createdAt).toLocaleString(intlLocale(locale))} · {b.brandName}</p></div></div><Button variant="outline" disabled={load.isPending} onClick={() => load.mutate(b.id)}>{t('video.openSavedBrief')}</Button></div>)}</div> : <p className="text-sm text-muted-foreground">{t('video.noBriefs')}</p>}</CardContent></Card>
    {opened && <SavedBrief item={opened} onClose={() => setOpened(null)} />}
  </Page>
}

function ContextPreview({ context: c, onRefresh, refreshing = false }: { context: VideoContext; onRefresh?: () => void; refreshing?: boolean }) {
  const t = marketingI18n.useT()
  const images = (c.look ? lookReferences(c.look) : c.persona ? personaPhotos(c.persona) : []).filter((r) => /\.(png|jpe?g|webp)$/i.test(r.path))
  return <Card className="rounded-[14px] shadow-xs"><CardHeader className="flex flex-row items-center justify-between gap-2"><CardTitle>{t('video.ctx.title')}</CardTitle><Badge variant="outline">{c.brand.name}</Badge></CardHeader><CardContent className="space-y-4">
    {images.length > 0 && <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">{images.slice(0, 8).map((img) => <img key={`${img.folderId}:${img.path}`} src={assetUrl(img)} alt={img.label || img.path} loading="lazy" className="h-20 w-full rounded-md border bg-muted object-contain p-1" />)}{images.length > 8 && <div className="grid h-20 place-items-center rounded-md border bg-muted/40 text-xs font-medium text-muted-foreground">{t('video.ctx.morePhotos', { n: images.length - 8 })}</div>}</div>}
    <dl className="space-y-3 text-sm">{[
      [t('video.ctx.audience'), c.brand.audience],
      [t('video.ctx.voice'), c.brand.voice],
      [t('video.ctx.persona'), c.persona?.name ?? t('video.noPresenter')],
      [t('video.ctx.look'), c.look?.name ?? t('video.chooseLater')],
      [t('video.ctx.readingVoice'), c.voice ? fmtVoice(c.voice) : t('video.ctx.chooseLaterExisting')],
      [t('video.ctx.cta'), c.brand.cta],
    ].map(([label, value]) => <div key={label}><dt className="text-xs font-medium text-muted-foreground">{label}</dt><dd className="mt-1 whitespace-pre-wrap">{value || t('common.notSet')}</dd></div>)}</dl>
    {c.warnings.length > 0 && <div className="rounded-[10px] border bg-muted/40 p-3 text-xs leading-relaxed"><p className="mb-1 font-medium">{t('video.ctx.checkBefore')}</p><ul className="list-disc space-y-1 pl-4">{c.warnings.map((v, i) => <li key={i}>{v}</li>)}</ul></div>}
    <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">{t('video.ctx.viewFull', { n: c.sources.length })}</summary><pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words text-xs leading-relaxed">{c.markdown}</pre></details>
    <Button variant="outline" onClick={() => { void navigator.clipboard.writeText(c.markdown).then(() => toast.success(t('video.ctx.copiedToast')), () => toast.error(t('video.ctx.copyFailToast'))) }}><Copy aria-hidden />{t('video.ctx.copyBtn')}</Button>
    {onRefresh && <Button variant="ghost" disabled={refreshing} onClick={onRefresh}>{refreshing ? t('video.ctx.rereading') : t('video.ctx.refreshBtn')}</Button>}
  </CardContent></Card>
}

function SavedBrief({ item, onClose }: { item: VideoBrief; onClose: () => void }) {
  const t = marketingI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const [contentId, setContentId] = useState<string | null>(null)
  const toContent = useMutation({ mutationFn: () => workspaceApi.toContent(item), onSuccess: (r) => { setContentId(r.item.id); void qc.invalidateQueries({ queryKey: ['content'] }); toast.success(r.created ? t('video.saved.toContentCreated') : t('video.saved.toContentExists')) }, onError: (e: Error) => toast.error(e.message) })
  function download() {
    const text = `# ${item.title}\n\n${t('video.saved.mdGoal')}: ${item.input.goal}\n${t('video.saved.mdLength')}: ${item.input.durationS} ${t('video.saved.mdSeconds')}\n\n## ${t('video.saved.mdScript')}\n${item.script || t('video.saved.mdNotWritten')}\n\n${item.context.markdown}`
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = `${item.id}.md`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <Dialog open onOpenChange={(v) => { if (!v) onClose() }}><DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-3xl"><DialogHeader><DialogTitle>{item.title}</DialogTitle><DialogDescription>{t('video.saved.sourceSaved', { brand: item.brandName, date: new Date(item.createdAt).toLocaleString(intlLocale(locale)) })}</DialogDescription></DialogHeader><div className="min-h-0 space-y-4 overflow-y-auto"><p className="whitespace-pre-wrap text-sm">{item.input.goal}</p>{item.script && <div className="rounded-lg border p-4"><h3 className="mb-2 font-medium">{t('video.saved.scriptTitle')}</h3><p className="whitespace-pre-wrap text-sm leading-relaxed">{item.script}</p></div>}<ContextPreview context={item.context} /></div><div className="flex flex-wrap gap-2 border-t pt-3"><Button variant="outline" asChild><Link to={noteUrl(item.folderId, item.path)}><BookOpen aria-hidden />{t('video.saved.openBrain')}</Link></Button><Button variant="outline" onClick={download}><Download aria-hidden />{t('video.saved.downloadSource')}</Button>{contentId ? <Button asChild><Link to="/content">{t('video.saved.openContentHub')}<ArrowRight aria-hidden /></Link></Button> : <Button disabled={!item.script.trim() || toContent.isPending} onClick={() => toContent.mutate()}>{toContent.isPending ? t('video.saved.adding') : t('video.saved.sendToContent')}</Button>}</div></DialogContent></Dialog>
}
