import { useId, useState, type ReactNode } from 'react'
import { ExternalLink, Plus, Star, Upload, X } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { VOICE_PROVIDER_LABELS, dedupeBrainRefs, type BrainRef, type MarketingWorkspace, type PersonaVoice } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Locale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'
import { assetUrl, workspaceApi, noteUrl } from './workspace-api'

export const providerLabel = (p: PersonaVoice['provider'], locale?: Locale) =>
  p === 'other' ? marketingI18n.t('common.other', undefined, locale) : VOICE_PROVIDER_LABELS[p] ?? p
export function fmtVoice(v: Pick<PersonaVoice, 'name' | 'provider' | 'voiceId'>, locale?: Locale): string {
  const label = providerLabel(v.provider, locale)
  const title = (v.name || v.voiceId || marketingI18n.t('ws.voiceFallback', undefined, locale)).trim()
  return title.toLowerCase().includes(label.toLowerCase()) ? title : `${title} · ${label}`
}

export const selectClass = 'min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
export function Field({ label, value, onChange, multiline = false, hint, required = false, disabled = false, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; multiline?: boolean; hint?: string; required?: boolean; disabled?: boolean; placeholder?: string
}) {
  const id = useId()
  const props = { id, value, disabled, required, placeholder, 'aria-describedby': hint ? `${id}-hint` : undefined, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value) }
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{multiline ? <Textarea {...props} rows={3} /> : <Input {...props} />} {hint && <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}</div>
}
export function SelectField({ label, value, onChange, children, disabled }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode; disabled?: boolean }) {
  const id = useId()
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label><select id={id} className={selectClass} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>{children}</select></div>
}
export function RefField({ label, value, onChange, w, media = false }: { label: string; value: BrainRef | null; onChange: (ref: BrainRef | null) => void; w: MarketingWorkspace; media?: boolean }) {
  const t = marketingI18n.useT()
  const [uploading, setUploading] = useState(false)
  const id = useId()
  const change = (patch: Partial<BrainRef>) => onChange({ folderId: w.folderId, path: '', label, ...value, ...patch })
  return <fieldset className="space-y-2 rounded-[14px] border p-3"><legend className="px-1 text-sm font-medium">{label}</legend>
    <div className="grid gap-2 sm:grid-cols-[160px_minmax(0,1fr)]"><SelectField label={t('ws.brainFolder')} value={value?.folderId ?? w.folderId} onChange={(folderId) => change({ folderId })}>{w.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</SelectField><Field label={t('ws.pathInFolder')} value={value?.path ?? ''} onChange={(path) => path ? change({ path }) : onChange(null)} placeholder={media ? 'folder/main-photo.png' : 'folder/note.md'} /></div>
    <div className="flex flex-wrap items-center gap-2">
      {media && <><Input id={id} type="file" className="sr-only" accept="image/png,image/jpeg,image/webp,audio/mpeg,audio/wav,video/mp4" disabled={uploading} onChange={(e) => {
        const file = e.target.files?.[0]
        if (!file) return
        if (file.size > 15 * 1024 * 1024) { toast.error(t('ws.fileTooBig')); return }
        setUploading(true)
        void workspaceApi.upload(w.folderId, file).then(onChange).catch((err: Error) => toast.error(err.message)).finally(() => setUploading(false))
        e.target.value = ''
      }} /><Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => document.getElementById(id)?.click()}><Upload aria-hidden />{uploading ? t('common.uploading') : t('ws.uploadToBrain')}</Button></>}
      {value?.path && <><Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>{t('common.clear')}</Button>{value.path.endsWith('.md') && <Button variant="ghost" size="sm" asChild><Link to={noteUrl(value.folderId, value.path)} target="_blank"><ExternalLink aria-hidden />{t('ws.openNote')}</Link></Button>}</>}
      <span className="text-xs text-muted-foreground">{media ? t('ws.mediaHint') : t('ws.notePathHint')}</span>
    </div>
  </fieldset>
}
export function SourcesField({ value, onChange, w }: { value: BrainRef[]; onChange: (refs: BrainRef[]) => void; w: MarketingWorkspace }) {
  const t = marketingI18n.useT()
  return <div className="space-y-3"><p className="text-sm text-muted-foreground">{t('ws.sourcesHint')}</p>{value.map((ref, i) => <div key={i} className="relative space-y-2 rounded-lg border p-3">
    <div className="flex items-center justify-between"><span className="text-sm font-medium">{t('ws.sourceN', { n: i + 1 })}</span><Button type="button" size="icon-sm" variant="ghost" aria-label={t('ws.removeSourceAria', { n: i + 1 })} onClick={() => onChange(value.filter((_, j) => j !== i))}><X aria-hidden /></Button></div>
    <Field label={t('ws.sourceName')} value={ref.label} onChange={(label) => onChange(value.map((r, j) => j === i ? { ...r, label } : r))} />
    <RefField label={t('ws.sourceNote')} value={ref} w={w} onChange={(next) => onChange(next ? value.map((r, j) => j === i ? next : r) : value.filter((_, j) => j !== i))} />
  </div>)}<Button type="button" variant="outline" onClick={() => onChange([...value, { folderId: w.folderId, path: '', label: '' }])}><Plus aria-hidden />{t('ws.addSource')}</Button></div>
}

export function MultiRefField({ label, hint, value, primary, onChange, onMakePrimary, w, accept = 'image/png,image/jpeg,image/webp', maxMb = 15, uploadLabel }: {
  label: string; hint?: string; value: BrainRef[]; primary?: BrainRef | null
  onChange: (refs: BrainRef[]) => void; onMakePrimary?: (ref: BrainRef) => void; w: MarketingWorkspace
  /** Loại tệp nhận khi tải lên (mặc định ảnh). Kho B-roll truyền video. */
  accept?: string; maxMb?: number; uploadLabel?: string
}) {
  const t = marketingI18n.useT()
  const [uploading, setUploading] = useState(false)
  const [addingPath, setAddingPath] = useState(false)
  const [draftFolder, setDraftFolder] = useState(w.folderId)
  const [draftPath, setDraftPath] = useState('')
  const [draftLabel, setDraftLabel] = useState('')
  const fileId = useId()
  const isPrimary = (r: BrainRef) => !!primary && primary.folderId === r.folderId && primary.path === r.path

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return
    const list = [...files]
    if (list.some((f) => f.size > maxMb * 1024 * 1024)) { toast.error(maxMb === 15 ? t('ws.eachFileTooBig') : t('ws.eachFileTooBigN', { n: maxMb })); return }
    setUploading(true)
    try {
      const uploaded: BrainRef[] = []
      for (const file of list) uploaded.push(await workspaceApi.upload(w.folderId, file))
      onChange(dedupeBrainRefs([...value, ...uploaded]))
      if (!primary && uploaded[0] && onMakePrimary) onMakePrimary(uploaded[0])
      toast.success(t('ws.uploadedPhotos', { n: uploaded.length }))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('ws.uploadError'))
    } finally {
      setUploading(false)
    }
  }

  function addManual() {
    const clean = draftPath.trim()
    if (!clean) return
    const ref: BrainRef = { folderId: draftFolder, path: clean, label: draftLabel.trim() || clean.split('/').pop() || clean }
    onChange(dedupeBrainRefs([...value, ref]))
    if (!primary && onMakePrimary) onMakePrimary(ref)
    setDraftPath(''); setDraftLabel(''); setAddingPath(false)
  }

  return <fieldset className="space-y-3 rounded-lg border p-3">
    <legend className="px-1 text-sm font-medium">{label} ({value.length})</legend>
    {hint && <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    {value.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
      {value.map((ref, i) => {
        const main = isPrimary(ref)
        const isImg = /\.(png|jpe?g|webp)$/i.test(ref.path)
        const isVideo = /\.(mp4|mov)$/i.test(ref.path)
        return <div key={`${ref.folderId}:${ref.path}:${i}`} className={`group relative flex flex-col rounded-md border p-2 ${main ? 'border-primary bg-primary/5' : 'bg-card'}`}>
          {isImg ? <img src={assetUrl(ref)} alt={ref.label || ref.path} loading="lazy" className="mb-1.5 h-24 w-full rounded bg-muted/60 object-contain" /> : isVideo ? <video src={assetUrl(ref)} muted preload="metadata" playsInline aria-label={ref.label || ref.path} className="mb-1.5 h-24 w-full rounded bg-muted/60 object-cover" onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} /> : <div className="mb-1.5 grid h-24 place-items-center rounded bg-muted text-xs text-muted-foreground">{ref.path.split('.').pop()}</div>}
          <Input aria-label={t('ws.photoLabelAria', { n: i + 1 })} value={ref.label} placeholder={t('ws.photoNamePlaceholder')} className="h-7 px-2 text-xs" onChange={(e) => onChange(value.map((r, j) => j === i ? { ...r, label: e.target.value } : r))} />
          <p className="mt-1 truncate text-[10px] text-muted-foreground" title={`${ref.folderId}/${ref.path}`}>{ref.path.split('/').pop()}</p>
          <div className="mt-1.5 flex items-center justify-between gap-1">
            {onMakePrimary && <Button type="button" size="sm" variant={main ? 'secondary' : 'ghost'} className="h-6 px-1.5 text-[11px]" onClick={() => onMakePrimary(ref)}><Star className="size-3" aria-hidden />{main ? t('ws.mainPhoto') : t('ws.makeMain')}</Button>}
            <Button type="button" size="sm" variant="ghost" className="ml-auto h-6 px-1.5 text-[11px] text-muted-foreground hover:text-destructive" aria-label={t('ws.removeItemAria', { name: ref.label || ref.path })} onClick={() => onChange(value.filter((_, j) => j !== i))}><X className="size-3" aria-hidden />{t('common.remove')}</Button>
          </div>
        </div>
      })}
    </div>}
    {addingPath && <div className="space-y-2 rounded-md border bg-muted/30 p-2.5">
      <div className="grid gap-2 sm:grid-cols-[150px_minmax(0,1fr)]">
        <SelectField label={t('ws.brainFolder')} value={draftFolder} onChange={setDraftFolder}>{w.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</SelectField>
        <Field label={t('ws.photoPathLabel')} value={draftPath} onChange={setDraftPath} placeholder="_ASSETS/.../tu-the.png" />
      </div>
      <Field label={t('ws.displayLabel')} value={draftLabel} onChange={setDraftLabel} placeholder={t('ws.displayLabelPlaceholder')} />
      <div className="flex gap-2"><Button type="button" size="sm" disabled={!draftPath.trim()} onClick={addManual}>{t('ws.addToSet')}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setAddingPath(false)}>{t('common.close')}</Button></div>
    </div>}
    <div className="flex flex-wrap items-center gap-2">
      <Input id={fileId} type="file" multiple className="sr-only" accept={accept} disabled={uploading} onChange={(e) => { void handleFiles(e.target.files); e.target.value = '' }} />
      <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => document.getElementById(fileId)?.click()}><Upload aria-hidden />{uploading ? t('common.uploading') : uploadLabel ?? t('ws.uploadPhotos')}</Button>
      {!addingPath && <Button type="button" variant="outline" size="sm" onClick={() => setAddingPath(true)}><Plus aria-hidden />{t('ws.addPath')}</Button>}
    </div>
  </fieldset>
}
