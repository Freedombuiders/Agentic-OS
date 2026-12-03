import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { THUMBNAIL_MAX_REFERENCES, THUMBNAIL_UPLOAD_MAX_BYTES, type ThumbnailUpload } from '@aios/shared'
import { Input } from '@/components/ui/input'
import { thumbnailsI18n } from '@/i18n/learn'
import { cn } from '@/lib/utils'
import { thumbnailsApi } from './thumbnails-api'

export interface RefItem { key: string; upload: ThumbnailUpload | null; preview: string; note: string }
const TYPES = ['image/png', 'image/jpeg', 'image/webp']

/** Ô kéo thả ảnh tham chiếu: tải lên ngay, mỗi ảnh có ghi chú "dùng để làm gì". */
export function ReferencesInput({ items, onChange }: { items: RefItem[]; onChange: (f: (l: RefItem[]) => RefItem[]) => void }) {
  const t = thumbnailsI18n.useT()
  const inputRef = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)

  function addFiles(files: File[]) {
    const room = THUMBNAIL_MAX_REFERENCES - items.length
    for (const f of files.slice(0, Math.max(room, 0))) {
      if (!TYPES.includes(f.type)) { toast.error(t('ref.badType')); continue }
      if (f.size > THUMBNAIL_UPLOAD_MAX_BYTES) { toast.error(t('ref.tooBig')); continue }
      const key = crypto.randomUUID()
      onChange((l) => [...l, { key, upload: null, preview: URL.createObjectURL(f), note: '' }])
      thumbnailsApi.upload(f).then(
        (u) => onChange((l) => l.map((x) => (x.key === key ? { ...x, upload: u } : x))),
        (e) => { toast.error(e instanceof Error ? e.message : t('ref.uploadError')); onChange((l) => l.filter((x) => x.key !== key)) },
      )
    }
  }

  return (
    <div className="space-y-2" onPaste={(e) => { const f = [...e.clipboardData.files].filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); addFiles(f) } }}>
      <div className="text-xs font-medium">{t('ref.title')}</div>
      {items.length < THUMBNAIL_MAX_REFERENCES ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles([...e.dataTransfer.files]) }}
          className={cn('flex w-full flex-col items-center gap-1 rounded-[10px] border border-dashed px-3 py-4 text-xs text-muted-foreground', drag && 'border-violet-500 bg-violet-50 dark:bg-violet-950/30')}
        >
          <ImagePlus className="size-5" /> {t('ref.drop')}
        </button>
      ) : null}
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
      <p className="text-xs text-muted-foreground">{t('ref.help')}</p>
      {items.map((r) => (
        <div key={r.key} className="flex items-start gap-2">
          <div className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-[8px] bg-muted">
            <img src={r.preview} alt="" className="size-full object-cover" />
            {!r.upload ? <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white"><Loader2 className="size-4 animate-spin" /></span> : null}
          </div>
          <Input value={r.note} maxLength={200} placeholder={t('ref.note')} onChange={(e) => onChange((l) => l.map((x) => (x.key === r.key ? { ...x, note: e.target.value } : x)))} />
          <button type="button" onClick={() => onChange((l) => l.filter((x) => x.key !== r.key))} className="mt-2 text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
        </div>
      ))}
    </div>
  )
}
