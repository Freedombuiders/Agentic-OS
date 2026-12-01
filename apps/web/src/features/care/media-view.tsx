import { createElement, useState } from 'react'
import { Download, File as FileIcon, FileArchive, FileSpreadsheet, FileText, Play } from 'lucide-react'
import type { CareMedia } from '@aios/shared'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const sizeText = (n: number | null) => (n == null ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

const ICONS = { sheet: FileSpreadsheet, archive: FileArchive, doc: FileText, other: FileIcon }
function fileKind(name: string | null): keyof typeof ICONS {
  const ext = name?.split('.').pop()?.toLowerCase() ?? ''
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'sheet'
  if (['zip', 'rar', '7z'].includes(ext)) return 'archive'
  if (['pdf', 'doc', 'docx', 'txt', 'ppt', 'pptx'].includes(ext)) return 'doc'
  return 'other'
}

/** Kích thước hiển thị: giữ tỉ lệ, tối đa 260px. */
function box(m: CareMedia) {
  const w = m.width ?? 0
  const h = m.height ?? 0
  if (!w || !h) return { width: 260, height: undefined as number | undefined }
  const k = Math.min(1, 260 / Math.max(w, h))
  return { width: Math.round(w * k), height: Math.round(h * k) }
}

const IMG = { referrerPolicy: 'no-referrer' as const, loading: 'lazy' as const }

export function ImageMedia({ media }: { media: CareMedia }) {
  const [open, setOpen] = useState(false)
  const src = media.thumb ?? media.url
  const full = media.url ?? media.thumb
  if (!src || !full) return null
  const { width, height } = box(media)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Xem ảnh" className="block overflow-hidden rounded-lg">
        <img src={src} alt={media.name ?? 'Hình ảnh'} {...IMG} width={width} height={height} style={{ width, height, maxWidth: '100%' }} className="bg-muted object-cover" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[92vh] w-[94vw] max-w-[94vw] flex-col gap-2 p-3 sm:max-w-[94vw]">
          <DialogTitle className="sr-only">Xem ảnh</DialogTitle>
          <DialogDescription className="sr-only">Ảnh phóng to</DialogDescription>
          <img src={full} alt={media.name ?? 'Hình ảnh'} {...IMG} className="min-h-0 w-full flex-1 rounded-md object-contain" />
          <a href={full} target="_blank" rel="noopener noreferrer" download className="mx-auto inline-flex items-center gap-1.5 text-sm text-zalo hover:underline">
            <Download className="size-4" /> Tải về
          </a>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function StickerMedia({ media }: { media: CareMedia }) {
  const src = media.url ?? media.thumb
  if (!src) return null
  return <img src={src} alt="Sticker" {...IMG} className="size-[120px] object-contain" />
}

export function VideoMedia({ media }: { media: CareMedia }) {
  const href = media.url
  const { width, height } = box(media)
  const inner = (
    <span className="relative block overflow-hidden rounded-lg bg-muted" style={{ width, height: height ?? 160, maxWidth: '100%' }}>
      {media.thumb ? <img src={media.thumb} alt="Video" {...IMG} className="size-full object-cover" /> : null}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-black/55 text-white"><Play className="size-6 fill-current" /></span>
      </span>
    </span>
  )
  return href ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Mở video">{inner}</a> : inner
}

export function FileCard({ media, mine, fallbackName }: { media: CareMedia; mine: boolean; fallbackName?: string }) {
  const name = media.name || fallbackName || 'Tệp'
  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-zalo text-white">{createElement(ICONS[fileKind(name)], { className: 'size-5' })}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block text-xs text-muted-foreground">{sizeText(media.size)}</span>
      </span>
      {media.url ? <Download className="size-4 shrink-0 text-muted-foreground" /> : null}
    </>
  )
  const cls = cn('flex w-60 max-w-full items-center gap-2.5 rounded-lg border px-2.5 py-2', mine ? 'border-zalo-mine-border bg-background/60' : 'bg-muted/50')
  return media.url ? (
    <a href={media.url} target="_blank" rel="noopener noreferrer" download className={cn(cls, 'hover:bg-muted')}>{body}</a>
  ) : (
    <div className={cls}>{body}</div>
  )
}
