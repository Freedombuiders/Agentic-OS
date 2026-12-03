import { useEffect, useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { AlertTriangle, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { STUDIO_LANGS, STUDIO_RATIOS, studioJobCreateSchema, type StudioLang, type StudioRatio, type StudioUpload, type StudioWriter } from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useMarketingWorkspace } from '@/features/marketing/workspace/workspace-api'
import { studioI18n } from '@/i18n/studio'
import { ClipUpload, Pick } from './create-fields'
import { ratioLabel, chatLink, studioApi, useAudioOptions, useStudioBots, useTemplateDetail, useTemplates } from './studio-api'
import type { Picked } from './studio-page'
import { TemplateInfo } from './template-info'

const DURATIONS = [15, 30, 60, 90]
const F = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <div className="space-y-1.5"><Label>{label}</Label>{children}{hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}</div>
)

export function CreateSheet({ picked, onClose, onCreated }: { picked: Picked | null; onClose: () => void; onCreated: () => void }) {
  const t = studioI18n.useT()
  const navigate = useNavigate()
  const templates = useTemplates()
  const first = picked?.refs[0] ?? null
  const kind = picked?.kind ?? 'motion'
  const tpl = templates.data?.find((t) => t.kind === kind && t.ref === first)
  const detail = useTemplateDetail(kind, picked && picked.refs.length === 1 ? first : null)
  const audio = useAudioOptions()
  const bots = useStudioBots()
  const ws = useMarketingWorkspace()
  const brands = useMemo(() => (ws.data?.workspace.catalog.brands ?? []).filter((b) => b.status === 'active'), [ws.data])
  const personas = ws.data?.workspace.catalog.personas ?? []

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [dur, setDur] = useState(30)
  const [ratio, setRatio] = useState<StudioRatio>('9:16')
  const [music, setMusic] = useState('auto')
  const [voice, setVoice] = useState('auto')
  const [sfx, setSfx] = useState(true)
  const [writer, setWriter] = useState<StudioWriter>('agent')
  const [brandId, setBrandId] = useState('')
  const [personaId, setPersonaId] = useState('')
  const [note, setNote] = useState('')
  const [clip, setClip] = useState<StudioUpload | null>(null)
  const [notes, setNotes] = useState('')
  const [lang, setLang] = useState<StudioLang>('vi')
  // Talking Head Editor: kiểu "không cần quay" (Vector explainer) dựng từ kịch bản, clip không bắt buộc
  const noCamera = kind === 'ghost' && !!tpl?.narration

  // Mở mẫu mới: đặt lại form.
  useEffect(() => {
    if (!picked) return
    setTitle(''); setContent(''); setNote(''); setClip(null); setNotes('')
    setMusic('auto'); setVoice('auto'); setSfx(true); setWriter('agent'); setRatio('9:16')
  }, [picked])
  useEffect(() => { const d = detail.data?.durationS; setDur(d && d >= 8 ? Math.round(d) : 30) }, [detail.data])
  useEffect(() => {
    if (!picked || brandId || !brands[0]) return
    setBrandId(brands[0].id); setPersonaId(brands[0].defaultPersonaId ?? '')
  }, [picked, brands, brandId])

  const brand = brands.find((b) => b.id === brandId)
  const brandPersonas = brand ? personas.filter((p) => brand.personaIds.includes(p.id)) : []
  const bot = bots.data?.find((b) => b.kind === kind)
  const voices = audio.data?.voices ?? []
  const langs = [...new Set(voices.map((v) => v.lang ?? ''))]

  const rewrite = useMutation({
    mutationFn: () => studioApi.rewrite({ templateRef: first as string, content: content.trim(), durationS: dur }),
    onSuccess: (r) => {
      if (window.confirm(t('create.confirmRewrite'))) setContent(r.script)
      setNotes(r.notes)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('create.rewriteError')),
  })

  const create = useMutation({
    mutationFn: studioApi.create,
    onSuccess: (jobs) => {
      // Giao được thì mở thẳng ô chat với bot (giống Clone video ở Dream 100); chưa giao được thì ở lại tab Việc đang làm.
      const sent = jobs.find((j) => j.thread && j.genbotBotId)
      onCreated()
      if (sent) {
        toast.success(t('create.handedToast', { count: jobs.length, bot: sent.botName ?? t('create.defaultBot') }))
        navigate(chatLink(sent)!)
        return
      }
      const err = jobs.find((j) => j.error)?.error
      if (err) toast.error(t('create.savedWithError', { count: jobs.length, err }))
      else toast.success(t('create.savedToast', { count: jobs.length }))
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('create.createError')),
  })

  function submit() {
    if (!picked) return
    const r = studioJobCreateSchema.safeParse({
      kind, templateRefs: picked.refs, title, content, durationS: dur, ratio, audio: { music, voice, sfx }, writer,
      folderId: ws.data?.workspace.folderId || undefined, brandId: brandId || undefined, personaId: personaId || undefined,
      sourcePath: clip?.path, note, lang,
    })
    if (!r.success) return void toast.error(r.error.issues[0]?.message ?? t('create.missingDetails'))
    create.mutate(r.data)
  }

  return (
    <Sheet open={!!picked} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-xl">
        <SheetHeader className="border-b"><SheetTitle>{t('create.title')}</SheetTitle><SheetDescription>{t('create.desc')}</SheetDescription></SheetHeader>
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {tpl ? <TemplateInfo t={tpl} detail={detail.data} loading={detail.isLoading} count={picked?.refs.length ?? 1} /> : null}
          <F label={t('create.videoTitle')}><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></F>

          {kind === 'motion' ? (
            <>
              <F label={t('create.content')} hint={t('create.contentHint')}>
                <Textarea rows={7} value={content} onChange={(e) => setContent(e.target.value)} maxLength={4000} placeholder={t('create.contentPlaceholder')} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" variant="outline" disabled={content.trim().length < 10 || rewrite.isPending} onClick={() => rewrite.mutate()}>
                    {rewrite.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} {t('create.aiFit')}
                  </Button>
                  {rewrite.isPending ? <span className="text-xs text-muted-foreground">{t('create.aiFitWait')}</span> : null}
                </div>
                {notes ? <p className="whitespace-pre-wrap rounded-md bg-muted p-2 text-xs">{notes}</p> : null}
              </F>
              <div className="grid gap-4 sm:grid-cols-2">
                <F label={t('create.duration')}>
                  <Input type="number" min={3} max={600} value={dur} onChange={(e) => setDur(Math.round(Number(e.target.value)) || 0)} />
                  <div className="flex gap-1.5">{DURATIONS.map((d) => <Button key={d} type="button" size="sm" variant={dur === d ? 'secondary' : 'outline'} onClick={() => setDur(d)}>{d}</Button>)}</div>
                </F>
                <F label={t('create.aspectRatio')}><Pick value={ratio} onChange={(v) => setRatio(v as StudioRatio)} options={STUDIO_RATIOS.map((r) => ({ id: r, name: ratioLabel(r) }))} /></F>
                <F label={t('create.bgMusic')}><Pick value={music} onChange={setMusic} options={[{ id: 'auto', name: t('create.auto') }, { id: 'none', name: t('create.noMusic') }, ...(audio.data?.music ?? []).map((m) => ({ id: m.id, name: m.name }))]} /></F>
                <F label={t('create.voiceover')}>
                  <Select value={voice} onValueChange={setVoice}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">{t('create.auto')}</SelectItem><SelectItem value="none">{t('create.noVoiceover')}</SelectItem>
                      {langs.map((l) => (
                        <div key={l}>
                          {l ? <p className="px-2 py-1 text-xs text-muted-foreground">{l}</p> : null}
                          {voices.filter((v) => (v.lang ?? '') === l).map((v) => <SelectItem key={v.id} value={v.name}>{v.name}{v.style ? ` · ${v.style}` : ''}</SelectItem>)}
                        </div>
                      ))}
                    </SelectContent>
                  </Select>
                </F>
              </div>
              <div className="flex items-center gap-2"><Switch id="sfx" checked={sfx} onCheckedChange={setSfx} /><Label htmlFor="sfx">{t('create.sfx')}</Label></div>
              <F label={t('create.writer')}>
                <Pick value={writer} onChange={(v) => setWriter(v as StudioWriter)} options={[{ id: 'agent', name: t('create.writerAgent') }, { id: 'auto', name: t('create.writerAuto') }]} />
              </F>
            </>
          ) : kind === 'ghost' ? (
            <>
              <F label={t(noCamera ? 'create.ghostClipOptional' : 'create.ghostClip')}><ClipUpload value={clip} onChange={setClip} /></F>
              <F label={t('create.ghostLang')}><Pick value={lang} onChange={(v) => setLang(v as StudioLang)} options={STUDIO_LANGS.map((l) => ({ id: l, name: t(`lang.${l}`) }))} /></F>
              <F label={t(noCamera ? 'create.ghostScriptRequired' : 'create.ghostScript')} hint={noCamera ? undefined : t('create.ghostScriptHint')}>
                <Textarea rows={noCamera ? 7 : 4} value={content} onChange={(e) => setContent(e.target.value)} maxLength={4000} />
              </F>
            </>
          ) : (
            <>
              <F label={t('create.clipToEdit')}><ClipUpload value={clip} onChange={setClip} /></F>
              <F label={t('create.extraRequests')}><Textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} maxLength={4000} /></F>
            </>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <F label={t('create.brand')}>
              <Pick value={brandId} none={t('common.none')} options={brands} onChange={(v) => { setBrandId(v); setPersonaId(brands.find((b) => b.id === v)?.defaultPersonaId ?? '') }} />
            </F>
            <F label={t('create.persona')}><Pick value={personaId} none={t('common.none')} options={brandPersonas} onChange={setPersonaId} /></F>
          </div>
          <F label={t('create.extraNotes')}><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder={kind === 'ghost' ? t('create.ghostNotesPlaceholder') : undefined} /></F>

          {bot && !bot.botId ? (
            <Alert><AlertTriangle className="size-4" /><AlertDescription>{t('create.noBotAlert')} <Link to="/studio?tab=cai-dat" className="underline">{t('create.chooseBotLink')}</Link></AlertDescription></Alert>
          ) : bot?.botName ? <p className="text-xs text-muted-foreground">{t('create.assignedBot')} <span className="font-medium text-foreground">{bot.botName}</span></p> : null}
        </div>
        <SheetFooter className="border-t">
          <Button onClick={submit} disabled={create.isPending}>{create.isPending ? <Loader2 className="animate-spin" /> : null} {t(kind === 'ghost' ? 'create.ghostSubmit' : 'create.submit')}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
