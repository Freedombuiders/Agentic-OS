import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, Copy, Loader2, Mic, Pencil, RotateCcw, Send, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { DREAM_SCRIPT_STEPS, type DreamScript, type DreamScriptStep } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { errMsg } from './analysis-common'
import { fmtViews, studioApi, thumbSrc } from './dream-api'
import { useDreamNav } from './dream-nav'
import { HookPickerDialog } from './scripts-hook-picker'
import { useStepLabels } from './scripts-labels'
import { PersonaDialog } from './persona-dialog'

export function ScriptEditor({ id }: { id: number }) {
  const t = dreamI18n.useT()
  const q = useQuery({ queryKey: ['dream', 'scripts', id], queryFn: () => studioApi.script(id) })
  const nav = useDreamNav()
  if (q.isLoading) return <p className="text-muted-foreground p-4 text-sm">{t('scripts.editor.loading')}</p>
  if (q.isError || !q.data)
    return (
      <div className="space-y-2 p-4">
        <p className="text-sm">{t('scripts.editor.openError')}</p>
        <Button variant="outline" onClick={() => nav.openScript(null)}>{t('scripts.editor.backList')}</Button>
      </div>
    )
  return <EditorBody key={q.data.id} script={q.data} />
}

type Patch = Parameters<typeof studioApi.patchScript>[1]

function EditorBody({ script }: { script: DreamScript }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const stepLabels = useStepLabels()
  const qc = useQueryClient()
  const nav = useDreamNav()
  const [personaOpen, setPersonaOpen] = useState(false)
  const [title, setTitle] = useState(script.title)
  const [topic, setTopic] = useState(script.topic)
  const [research, setResearch] = useState(script.research)
  const [chosen, setChosen] = useState(script.chosenHook)
  const [body, setBody] = useState(script.body)

  const put = (s: DreamScript) => {
    qc.setQueryData(['dream', 'scripts', s.id], s)
    void qc.invalidateQueries({ queryKey: ['dream', 'scripts'], exact: true })
  }
  const patch = useMutation({
    mutationFn: (p: Patch) => studioApi.patchScript(script.id, p),
    onSuccess: put,
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const gen = useMutation({
    mutationFn: ({ fn }: { kind: string; fn: () => Promise<DreamScript> }) => fn(),
    onSuccess: (s) => {
      put(s)
      setResearch(s.research)
      setChosen(s.chosenHook)
      setBody(s.body)
    },
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const busy = gen.isPending
  const kind = gen.variables?.kind
  const run = (k: string, fn: () => Promise<DreamScript>) => gen.mutate({ kind: k, fn })

  // Tự lưu sau 1,2 giây không gõ.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const p: Patch = {}
    if (topic !== script.topic) p.topic = topic
    if (research !== script.research) p.research = research
    if (!Object.keys(p).length) return
    const timer = setTimeout(() => patch.mutate(p), 1200)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic, research])

  const saveTitle = () => {
    const trimmed = title.trim()
    if (!trimmed) return setTitle(script.title)
    if (trimmed !== script.title) patch.mutate({ title: trimmed })
  }
  const goStep = (step: DreamScriptStep) => {
    const p: Patch = { step }
    if (topic !== script.topic) p.topic = topic
    if (research !== script.research) p.research = research
    patch.mutate(p)
  }
  const stepIdx = DREAM_SCRIPT_STEPS.indexOf(script.step)

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-4 pb-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => nav.openScript(null)}><ArrowLeft className="size-4" aria-hidden />{t('scripts.editor.list')}</Button>
        <Input className="min-w-40 flex-1 text-base font-semibold" aria-label={t('scripts.new.titleAria')} value={title} maxLength={160}
          onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        <Button variant="outline" size="sm" onClick={() => setPersonaOpen(true)}><Mic className="size-4" aria-hidden />{t('persona.title')}</Button>
      </div>

      <div className="flex shrink-0 flex-wrap gap-1.5" role="tablist" aria-label={t('scripts.editor.stepsAria')}>
        {DREAM_SCRIPT_STEPS.map((s, i) => (
          <Button key={s} role="tab" aria-selected={s === script.step} size="sm" variant={s === script.step ? 'default' : 'outline'} onClick={() => goStep(s)}>
            <span className="opacity-70">{i + 1}</span> {stepLabels[s]}
          </Button>
        ))}
      </div>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
        {script.step === 'topic' && <TopicStep script={script} topic={topic} setTopic={setTopic} />}
        {script.step === 'research' && <ResearchStep research={research} setResearch={setResearch} busy={busy} drafting={kind === 'research'} onDraft={() => run('research', () => studioApi.draftResearch(script.id))} />}
        {script.step === 'hook' && (
          <HookStep script={script} chosen={chosen} setChosen={setChosen} busy={busy} kind={kind}
            onGenerate={(ids) => run('hooks', () => studioApi.generateHooks(script.id, ids ? { hookIds: ids } : {}))}
            onChoose={(text) => { setChosen(text); patch.mutate({ chosenHook: text }) }}
            onSaveChosen={() => chosen !== script.chosenHook && patch.mutate({ chosenHook: chosen })} />
        )}
        {script.step === 'script' && (
          <BodyStep script={script} body={body} setBody={setBody} busy={busy} kind={kind}
            onSaveBody={() => patch.mutateAsync({ body })}
            onWrite={(b) => run('write', () => studioApi.writeScript(script.id, b))}
            toHook={() => goStep('hook')} />
        )}
      </div>

      <div className="flex shrink-0 justify-between border-t pt-3">
        <Button variant="ghost" disabled={stepIdx === 0} onClick={() => goStep(DREAM_SCRIPT_STEPS[stepIdx - 1])}>{t('scripts.editor.back')}</Button>
        <Button disabled={stepIdx === DREAM_SCRIPT_STEPS.length - 1} onClick={() => goStep(DREAM_SCRIPT_STEPS[stepIdx + 1])}>{t('scripts.editor.continue')}</Button>
      </div>
      <PersonaDialog open={personaOpen} onOpenChange={setPersonaOpen} />
    </div>
  )
}

function TopicStep({ script, topic, setTopic }: { script: DreamScript; topic: string; setTopic: (s: string) => void }) {
  const t = dreamI18n.useT()
  return (
    <div className="space-y-3">
      {script.idea ? (
        <div className="flex gap-3 rounded-[14px] border bg-card p-3 shadow-xs">
          {script.idea.thumbnail && <img src={thumbSrc(script.idea.thumbnail)} alt="" className="h-24 w-16 shrink-0 rounded object-cover" />}
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs">{t('scripts.editor.sourceIdea')}</p>
            <p className="font-medium">{script.idea.title}</p>
            <p className="text-muted-foreground mt-1 text-sm">{script.idea.summary}</p>
          </div>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">{t('scripts.editor.unlinked')}</p>
      )}
      <div className="space-y-1.5">
        <label htmlFor="script-topic" className="text-sm font-medium">{t('scripts.editor.topicLabel')}</label>
        <Textarea id="script-topic" rows={6} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={t('scripts.editor.topicPlaceholder')} />
      </div>
    </div>
  )
}

function ResearchStep({ research, setResearch, busy, drafting, onDraft }: { research: string; setResearch: (s: string) => void; busy: boolean; drafting: boolean; onDraft: () => void }) {
  const t = dreamI18n.useT()
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label htmlFor="script-research" className="text-sm font-medium">{t('scripts.editor.researchLabel')}</label>
        <Textarea id="script-research" rows={14} value={research} onChange={(e) => setResearch(e.target.value)} placeholder={t('scripts.editor.researchPlaceholder')} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={busy} onClick={onDraft}>
          {drafting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
          {drafting ? t('scripts.editor.drafting') : t('scripts.editor.draftBtn')}
        </Button>
        <p className="text-muted-foreground text-xs">{t('scripts.editor.researchHint')}</p>
      </div>
    </div>
  )
}

function HookStep({ script, chosen, setChosen, busy, kind, onGenerate, onChoose, onSaveChosen }: {
  script: DreamScript; chosen: string; setChosen: (s: string) => void; busy: boolean; kind?: string
  onGenerate: (ids?: number[]) => void; onChoose: (t: string) => void; onSaveChosen: () => void
}) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const [picker, setPicker] = useState(false)
  const generating = busy && kind === 'hooks'
  if (script.hooks.length === 0)
    return (
      <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed bg-card p-8 text-center">
        <p className="text-muted-foreground text-sm">{t('scripts.editor.noHooks')}</p>
        <Button size="lg" disabled={busy} onClick={() => onGenerate()}>
          {generating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
          {generating ? t('scripts.editor.generatingHooks') : t('scripts.editor.generateWinning')}
        </Button>
        <Button variant="link" size="sm" disabled={busy} onClick={() => setPicker(true)}>{t('scripts.editor.orPickHooks')}</Button>
        <HookPickerDialog open={picker} onOpenChange={setPicker} busy={busy} onConfirm={(ids) => { onGenerate(ids); setPicker(false) }} />
      </div>
    )
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => onGenerate()}>
          {generating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}{t('scripts.editor.generateHooks')}
        </Button>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => setPicker(true)}>{t('scripts.editor.generateMoreHooks')}</Button>
        {generating && <span className="text-muted-foreground self-center text-xs">{t('scripts.editor.waitHint')}</span>}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {script.hooks.map((h, i) => {
          const on = h.text === chosen
          return (
            <button key={`${i}-${h.text}`} type="button" aria-pressed={on} onClick={() => onChoose(h.text)}
              className={cn('flex gap-2 rounded-[14px] border p-3 text-left text-sm transition', on ? 'border-primary bg-tint text-tint-foreground ring-primary/40 ring-2' : 'hover:bg-muted/50')}>
              {h.thumbnail && <img src={thumbSrc(h.thumbnail)} alt="" className="h-20 w-12 shrink-0 rounded object-cover" />}
              <span className="min-w-0 flex-1">
                {h.inspiredBy && <span className="text-muted-foreground block text-xs">{t('scripts.editor.inspiredBy', { name: h.inspiredBy })}{h.views !== null ? ` · ${t('common.views', { views: fmtViews(h.views, locale) })}` : ''}</span>}
                <span className="mt-1 block">{h.text}</span>
              </span>
              {on && <Check className="text-primary size-4 shrink-0" aria-hidden />}
            </button>
          )
        })}
      </div>
      <div className="space-y-1.5">
        <label htmlFor="script-chosen" className="text-sm font-medium">{t('scripts.editor.chosenHookLabel')}</label>
        <Textarea id="script-chosen" rows={3} value={chosen} onChange={(e) => setChosen(e.target.value)} onBlur={onSaveChosen} placeholder={t('scripts.editor.chosenHookPlaceholder')} />
      </div>
      <HookPickerDialog open={picker} onOpenChange={setPicker} busy={busy} onConfirm={(ids) => { onGenerate(ids); setPicker(false) }} />
    </div>
  )
}

function sentences(body: string) {
  return body.split(/\n+/).flatMap((l) => l.split(/(?<=[.!?…])\s+/)).map((s) => s.trim()).filter(Boolean)
}

function BodyStep({ script, body, setBody, busy, kind, onSaveBody, onWrite, toHook }: {
  script: DreamScript; body: string; setBody: (s: string) => void; busy: boolean; kind?: string
  onSaveBody: () => Promise<unknown>; onWrite: (b: { instruction?: string; rewrite?: boolean }) => void; toHook: () => void
}) {
  const t = dreamI18n.useT()
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [msg, setMsg] = useState('')
  const writing = busy && kind === 'write'
  const words = script.body.trim() ? script.body.trim().split(/\s+/).length : 0
  const seconds = Math.round(words / 2.5)
  const send = () => {
    const trimmed = msg.trim()
    if (!trimmed || busy) return
    setMsg('')
    onWrite({ instruction: trimmed })
  }

  if (!script.body.trim() && !editing)
    return (
      <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed bg-card p-8 text-center">
        {script.chosenHook ? (
          <>
            <p className="text-muted-foreground text-sm">{t('scripts.editor.chosenHookPreview', { hook: script.chosenHook })}</p>
            <Button size="lg" disabled={busy} onClick={() => onWrite({})}>
              {writing ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
              {writing ? t('scripts.editor.writing') : t('scripts.editor.writeScript')}
            </Button>
          </>
        ) : (
          <>
            <p className="text-muted-foreground text-sm">{t('scripts.editor.needHook')}</p>
            <Button onClick={toHook}>{t('scripts.editor.chooseHook')}</Button>
          </>
        )}
        <Button variant="link" size="sm" onClick={() => { setBody(''); setEditing(true) }}>{t('scripts.editor.orWriteManual')}</Button>
      </div>
    )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground text-sm">{t('scripts.editor.wordStats', { words, seconds })}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {editing ? (
            <>
              <Button size="sm" onClick={() => onSaveBody().then(() => setEditing(false))}>{t('common.save')}</Button>
              <Button size="sm" variant="outline" onClick={() => { setBody(script.body); setEditing(false) }}>{t('common.cancel')}</Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(true)}><Pencil className="size-4" aria-hidden />{t('scripts.editor.editManual')}</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(true)}><RotateCcw className="size-4" aria-hidden />{t('scripts.editor.rewriteScratch')}</Button>
              <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(script.body).then(() => toast.success(t('scripts.editor.copiedToast')), () => toast.error(t('common.copyError')))}>
                <Copy className="size-4" aria-hidden />{t('scripts.editor.copyScript')}
              </Button>
            </>
          )}
        </div>
      </div>
      {editing ? (
        <Textarea rows={18} value={body} onChange={(e) => setBody(e.target.value)} aria-label={t('scripts.new.bodyAria')} className="text-base leading-7" />
      ) : (
        <div className="space-y-2 rounded-[14px] border bg-card p-4 text-lg shadow-xs leading-8">
          {sentences(script.body).map((s, i) => <p key={i}>{s}</p>)}
        </div>
      )}
      {writing && <p className="text-muted-foreground flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" aria-hidden />{t('scripts.editor.genbotWriting')}</p>}
      <div className="flex items-end gap-2">
        <Textarea rows={2} value={msg} onChange={(e) => setMsg(e.target.value)} disabled={busy || editing} aria-label={t('scripts.editor.changeAria')} placeholder={t('scripts.editor.changePlaceholder')}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
        <Button size="icon" aria-label={t('scripts.editor.sendChangeAria')} disabled={busy || editing || !msg.trim()} onClick={send}>
          {writing ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
        </Button>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('scripts.editor.rewriteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('scripts.editor.rewriteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => onWrite({ rewrite: true })}>{t('scripts.editor.rewriteBtn')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
