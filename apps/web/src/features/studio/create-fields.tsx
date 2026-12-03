import { useEffect, useRef, useState } from 'react'
import { Loader2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { StudioUpload } from '@aios/shared'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { studioI18n } from '@/i18n/studio'
import { cn } from '@/lib/utils'
import { fmtSize, uploadClip } from './studio-api'

const NONE = '__none__'

export function Pick({ value, onChange, options, none, id }: { value: string; onChange: (v: string) => void; options: { id: string; name: string }[]; none?: string; id?: string }) {
  const t = studioI18n.useT()
  return (
    <Select value={value || (none ? NONE : '')} onValueChange={(v) => onChange(v === NONE ? '' : v)}>
      <SelectTrigger id={id} className="w-full"><SelectValue placeholder={t('common.selectPlaceholder')} /></SelectTrigger>
      <SelectContent>
        {none ? <SelectItem value={NONE}>{none}</SelectItem> : null}
        {options.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv)$/i
const IMAGE_EXT = /\.(jpe?g|png|webp|heic)$/i
const isVideo = (f: File) => f.type.startsWith('video/') || VIDEO_EXT.test(f.name)
const isImage = (f: File) => f.type.startsWith('image/') || IMAGE_EXT.test(f.name)

/** Ô tải clip (hoặc ảnh, media="image"): kéo thả file vào, hoặc bấm để chọn. */
export function ClipUpload({ value, onChange, media = 'video' }: { value: StudioUpload | null; onChange: (u: StudioUpload | null) => void; media?: 'video' | 'image' }) {
  const t = studioI18n.useT()
  const ref = useRef<HTMLInputElement>(null)
  const [pct, setPct] = useState<number | null>(null)
  const [over, setOver] = useState(false)
  const busy = pct !== null
  // Thả trượt ra ngoài ô thì trình duyệt sẽ mở file video và mất form đang điền: chặn khi ô này đang hiện.
  useEffect(() => {
    const stop = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop) }
  }, [])
  async function onFile(f: File | undefined) {
    if (!f || busy) return
    if (media === 'image' ? !isImage(f) : !isVideo(f)) return void toast.error(t(media === 'image' ? 'upload.notImage' : 'upload.notVideo', { name: f.name }))
    setPct(0)
    try { onChange(await uploadClip(f, setPct, media)) } catch (e) { toast.error(e instanceof Error ? e.message : t('upload.failed')) } finally { setPct(null) }
  }
  const drag = (e: React.DragEvent, on: boolean) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    setOver(on)
  }
  return (
    <div className="space-y-2">
      <input ref={ref} type="file" accept={media === 'image' ? 'image/*,.heic' : 'video/*,.mkv'} className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
      <button
        type="button"
        disabled={busy}
        onClick={() => ref.current?.click()}
        onDragEnter={(e) => drag(e, true)}
        onDragOver={(e) => drag(e, true)}
        onDragLeave={(e) => drag(e, false)}
        onDrop={(e) => { drag(e, false); void onFile(e.dataTransfer.files?.[0]) }}
        className={cn(
          'flex w-full flex-col items-center justify-center gap-1.5 rounded-[12px] border-2 border-dashed px-4 py-6 text-center transition-colors',
          'hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-70',
          over ? 'border-primary bg-primary/10' : 'border-border bg-muted/30',
        )}
      >
        {busy ? <Loader2 className="size-6 animate-spin text-primary" /> : <Upload className={cn('size-6', over ? 'text-primary' : 'text-muted-foreground')} />}
        <span className="text-sm font-medium">{over ? t('upload.dropHere') : media === 'image' ? t('upload.image') : value ? t('upload.dropAnother') : t('upload.dropOrClick')}</span>
        <span className="text-xs text-muted-foreground">{t(media === 'image' ? 'upload.imageFormats' : 'upload.formats')}</span>
      </button>
      {busy ? <div className="space-y-1"><Progress value={pct} /><p className="text-xs text-muted-foreground">{t('upload.uploadingPct', { pct })}</p></div> : null}
      {value && !busy ? <p className="text-sm">{value.name} <span className="text-xs text-muted-foreground">({fmtSize(value.sizeBytes)})</span></p> : null}
    </div>
  )
}
