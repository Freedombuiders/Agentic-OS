import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Loader2, X } from 'lucide-react'
import { THUMBNAIL_ASPECTS, type DreamVideo, type ThumbnailAspect, type ThumbnailTemplateId } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { BotSelect } from '@/features/care/bot-select'
import { thumbnailsI18n } from '@/i18n/learn'
import { thumbnailsApi } from './thumbnails-api'
import { ReferencesInput, type RefItem } from './thumbnails-references'
import { useTemplates } from './thumbnails-templates'

const selectCls = 'h-8 w-full rounded-[9px] border bg-card px-2 text-[12.5px]'

/** Khung bên phải: ảnh mẫu + mô tả + chọn bot, giao việc cho bot thumbnail. */
const emptyBrief = { title: '', pain: '', solution: '', falseBelief: '', text: '', hook: '' }

export function ThumbnailsPanel({ selected, onClearSource, templates, onToggleTemplate, onSent }: {
  selected: DreamVideo | undefined; onClearSource: () => void; templates: ThumbnailTemplateId[]; onToggleTemplate: (id: ThumbnailTemplateId) => void; onSent: () => void
}) {
  const t = thumbnailsI18n.useT()
  const qc = useQueryClient()
  const [prompt, setPrompt] = useState('')
  const [refs, setRefs] = useState<RefItem[]>([])
  const [brief, setBrief] = useState(emptyBrief)
  const setB = (k: keyof typeof emptyBrief) => (e: { target: { value: string } }) => setBrief((b) => ({ ...b, [k]: e.target.value }))
  const tplList = useTemplates().data ?? []
  const [useFace, setUseFace] = useState(true)
  const [aspect, setAspect] = useState<ThumbnailAspect>('16:9')
  const [variants, setVariants] = useState(4)

  const status = useQuery({ queryKey: ['thumbnails', 'status'], queryFn: thumbnailsApi.status, refetchInterval: 30000 })
  const bot = status.data?.bot
  const refresh = () => qc.invalidateQueries({ queryKey: ['thumbnails', 'status'] })
  const errMsg = (fallback: string) => (e: unknown) => toast.error(e instanceof Error ? e.message : fallback)

  const saveBot = useMutation({ mutationFn: thumbnailsApi.setBot, onSuccess: refresh, onError: errMsg(t('panel.sendError')) })
  const setup = useMutation({ mutationFn: thumbnailsApi.setupBot, onSuccess: refresh, onError: errMsg(t('panel.createBotError')) })
  const send = useMutation({
    mutationFn: () => thumbnailsApi.createJob({ sourceVideoId: selected?.id ?? null, prompt: prompt.trim(), brief, templates, references: refs.flatMap((r) => (r.upload ? [{ uploadId: r.upload.id, note: r.note.trim() }] : [])), useFace, aspect, variants }),
    onSuccess: (job) => {
      if (job.status === 'error') toast.error(job.error ?? t('panel.sendError'))
      else toast.success(t('panel.sent'))
      setPrompt('')
      setBrief(emptyBrief)
      setRefs([])
      void qc.invalidateQueries({ queryKey: ['thumbnails', 'jobs'] })
      onSent()
    },
    onError: errMsg(t('panel.sendError')),
  })

  const hasBot = !!bot?.botId
  return (
    <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-3 self-start rounded-[14px] border bg-card p-4 shadow-xs">
      <h3 className="text-sm font-semibold">{t('panel.title')}</h3>
      <div className="flex flex-wrap gap-1.5">
        {templates.map((id) => (
          <Chip key={id} label={`${id.slice(1)} · ${tplList.find((x) => x.id === id)?.name ?? id}`} onRemove={() => onToggleTemplate(id)} removeLabel={t('panel.remove')} />
        ))}
        {selected ? <Chip img={selected.thumbnail as string} label="Dream 100" onRemove={onClearSource} removeLabel={t('panel.remove')} /> : null}
        {templates.length === 0 && !selected ? <p className="text-xs text-muted-foreground">{t('panel.noTemplates')}</p> : null}
      </div>
      <div className="space-y-1">
        <label className="text-xs font-medium" htmlFor="th-title">{t('panel.titleLabel')}</label>
        <Input id="th-title" value={brief.title} onChange={setB('title')} maxLength={200} />
        <p className="text-xs text-muted-foreground">{t('panel.titleHelp')}</p>
      </div>
      <div className="space-y-1.5 rounded-[10px] border bg-inner p-2.5">
        <div className="text-xs font-medium">{t('panel.loop')}</div>
        {([['pain', 'panel.pain'], ['solution', 'panel.solution'], ['falseBelief', 'panel.falseBelief']] as const).map(([k, label]) => (
          <Textarea key={k} rows={2} value={brief[k]} onChange={setB(k)} maxLength={400} placeholder={t(label)} aria-label={t(label)} />
        ))}
        <p className="text-xs text-muted-foreground">{t('panel.loopHelp')}</p>
      </div>
      <div className="space-y-1">
        <label className="text-xs font-medium" htmlFor="th-text">{t('panel.text')}</label>
        <Input id="th-text" value={brief.text} onChange={setB('text')} maxLength={80} placeholder={t('panel.textPlaceholder')} />
      </div>
      <ReferencesInput items={refs} onChange={(f) => setRefs(f)} />
      <details className="space-y-2 text-[13px]">
        <summary className="cursor-pointer text-xs font-medium">{t('panel.more')}</summary>
        <Textarea rows={2} value={brief.hook} onChange={setB('hook')} maxLength={1500} placeholder={t('panel.hook')} aria-label={t('panel.hook')} />
        <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} placeholder={t('panel.promptPlaceholder')} />
      </details>
      <label className="flex items-center justify-between text-[13px]">
        {t('panel.useFace')}
        <input type="checkbox" checked={useFace} onChange={(e) => setUseFace(e.target.checked)} className="size-4 accent-violet-600" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-xs text-muted-foreground">{t('panel.aspect')}
          <select value={aspect} onChange={(e) => setAspect(e.target.value as ThumbnailAspect)} className={selectCls}>
            {THUMBNAIL_ASPECTS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">{t('panel.variants')}
          <select value={variants} onChange={(e) => setVariants(Number(e.target.value))} className={selectCls}>
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <div className="space-y-1.5">
        <BotSelect value={bot?.botId ?? null} onChange={(id) => saveBot.mutate(id)} noneLabel={t('panel.botNone')} />
        {!hasBot && status.isSuccess ? (
          <Button size="sm" variant="outline" className="w-full" onClick={() => setup.mutate()} disabled={setup.isPending}>
            {setup.isPending ? <Loader2 className="animate-spin" /> : null} {t('panel.createBot')}
          </Button>
        ) : null}
      </div>
      <div className="space-y-1 text-xs text-destructive">
        {hasBot && bot?.actsAsOwner === false ? <p>{t('panel.warnActs')}</p> : null}
        {status.data && status.data.skillReady === false ? <p>{t('panel.warnSkill')}</p> : null}
        {status.data && !status.data.codexReady ? <p>{t('panel.warnCodex')}</p> : null}
        {status.data && useFace && status.data.faceRefs === 0 ? <p>{t('panel.warnFace')}</p> : null}
      </div>
      <Button className="w-full" onClick={() => send.mutate()} disabled={!hasBot || !(prompt.trim() || brief.title.trim()) || send.isPending || refs.some((r) => !r.upload)}>
        {send.isPending ? <Loader2 className="animate-spin" /> : null} {t('panel.sendBtn')}
      </Button>
    </div>
  )
}

function Chip({ label, img, onRemove, removeLabel }: { label: string; img?: string; onRemove: () => void; removeLabel: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-inner py-0.5 pl-1 pr-1.5 text-xs">
      {img ? <img src={img} alt="" referrerPolicy="no-referrer" className="h-5 w-8 rounded object-cover" /> : null}
      {label}
      <button type="button" onClick={onRemove} aria-label={removeLabel} className="text-muted-foreground hover:text-foreground"><X className="size-3" /></button>
    </span>
  )
}
