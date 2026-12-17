// Bộ khối giao diện riêng của Flow Studio. Mọi tab dùng chung để nhìn giống nhau:
// PanelHead (tiêu đề 1 dòng) · Block (nhóm phẳng, không lồng thẻ) · Seg (nút chọn nhanh thay dropdown) · Field (nhãn nhỏ) ·
// MediaSlot (ô ảnh/clip vuông bấm để chọn) · More (tuỳ chọn thêm, đóng sẵn) · ActionBar (thanh hành động dính đáy, như ROLL của bản gốc).
import { useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, FileAudio, Loader2, Plus, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { studioI18n } from '@/i18n/studio'
import { errText, fileName, isAudio, isVideo, mediaUrl, uploadFlowFile, useFlowOutputs } from './flow-api'

/** Tiêu đề tab: biểu tượng + tên + một dòng giải thích + nhãn (vd "Miễn phí"). */
export function PanelHead({ icon, title, desc, tag, tagTone = 'muted', right }: {
  icon: ReactNode; title: string; desc: string; tag?: string; tagTone?: 'muted' | 'free' | 'paid'; right?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-tint text-tint-foreground [&_svg]:size-4.5">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold leading-tight">{title}</h2>
          {tag ? (
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium',
              tagTone === 'free' && 'bg-ok text-ok-foreground',
              tagTone === 'paid' && 'bg-warn text-warn-foreground',
              tagTone === 'muted' && 'bg-muted text-muted-foreground')}>{tag}</span>
          ) : null}
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">{desc}</p>
      </div>
      {right ? <div className="w-full sm:w-auto">{right}</div> : null}
    </div>
  )
}

/** Một nhóm nội dung phẳng (viền mảnh), tiêu đề nhỏ tuỳ chọn. Không lồng Card trong Card. */
export function Block({ title, aside, children, className }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-3 rounded-[14px] border bg-card p-4 shadow-xs', className)}>
      {title || aside ? (
        <div className="flex items-center justify-between gap-2">
          {title ? <h3 className="text-sm font-semibold">{title}</h3> : <span />}
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  )
}

/** Nhãn nhỏ + nội dung + gợi ý. */
export function Field({ label, htmlFor, hint, children, className }: { label: string; htmlFor?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-muted-foreground">{label}</label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export interface SegOption<T extends string> { value: T; label: ReactNode; title?: string; disabled?: boolean }

/** Chọn một trong vài giá trị bằng nút bấm (nhanh hơn dropdown, thấy hết lựa chọn). */
export function Seg<T extends string>({ label, value, options, onChange, hint, className }: {
  label?: string; value: T; options: SegOption<T>[]; onChange: (v: T) => void; hint?: ReactNode; className?: string
}) {
  const id = useId()
  const group = (
    <div role="radiogroup" aria-labelledby={label ? id : undefined} className="inline-flex max-w-full flex-wrap gap-0.5 rounded-[10px] border bg-muted p-[3px]">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} title={o.title} disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cn('h-7 min-w-9 rounded-[8px] px-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40',
              on ? 'bg-card font-medium text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground')}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
  if (!label) return group
  return (
    <div className={cn('space-y-1.5', className)}>
      <p id={id} className="text-xs font-medium text-muted-foreground">{label}</p>
      {group}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

/** Phần tuỳ chọn ít dùng, đóng sẵn. */
export function More({ title, children, defaultOpen = false }: { title?: string; children: ReactNode; defaultOpen?: boolean }) {
  const t = studioI18n.useT()
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ChevronDown className={cn('size-4 transition-transform', open ? '' : '-rotate-90')} /> {title ?? t('flow.ui.moreOptions')}
      </button>
      {open ? <div className="mt-3 space-y-3">{children}</div> : null}
    </div>
  )
}

/** Thanh hành động dính đáy cột: số lớn (vd ước tính credit) + dòng phụ + nút chính. */
export function ActionBar({ big, sub, warn, children }: { big?: ReactNode; sub?: ReactNode; warn?: ReactNode; children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-1 border-t bg-background/95 px-1 pt-3 pb-1 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          {big ? <p className="text-lg font-semibold leading-tight">{big}</p> : null}
          {sub ? <p className="truncate text-xs text-muted-foreground">{sub}</p> : null}
        </div>
        <div className="flex shrink-0 gap-2">{children}</div>
      </div>
      {warn ? <p className="mt-1.5 text-xs text-destructive">{warn}</p> : null}
    </div>
  )
}

export type SlotKind = 'image' | 'video' | 'audio'
const ACCEPT: Record<SlotKind, string> = { image: 'image/*', video: 'video/*', audio: 'audio/*' }

function Thumb({ path, className }: { path: string; className?: string }) {
  if (path.startsWith('asset:')) {
    return <div className={cn('flex items-center justify-center bg-muted p-1 text-center text-[10px] leading-tight text-muted-foreground', className)}>{path.slice(6)}</div>
  }
  if (isAudio(path)) return <div className={cn('flex items-center justify-center bg-muted text-muted-foreground', className)}><FileAudio className="size-5" /></div>
  return isVideo(path)
    ? <video src={mediaUrl(path)} muted preload="metadata" className={cn('bg-muted object-cover', className)} />
    : <img src={mediaUrl(path)} alt="" loading="lazy" className={cn('bg-muted object-cover', className)} />
}

/**
 * Ô chọn file dạng ô vuông: trống thì là khung nét đứt "+ nhãn", đã chọn thì hiện ảnh nhỏ và nút bỏ.
 * Bấm để chọn: tải lên từ máy, lấy file đã làm, hoặc gõ tên trong dự án Flow (asset:<tên>).
 * Giá trị đúng như flow-mcp nhận: đường dẫn tuyệt đối hoặc "asset:<tên>"; "" = chưa chọn.
 */
export function MediaSlot({ label, value, onChange, kinds = ['image'], allowAsset = false, size = 'md' }: {
  label: string; value: string; onChange: (v: string) => void; kinds?: SlotKind[]; allowAsset?: boolean; size?: 'md' | 'lg'
}) {
  const t = studioI18n.useT()
  const [open, setOpen] = useState(false)
  const [asset, setAsset] = useState('')
  const [pct, setPct] = useState<number | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const outputs = useFlowOutputs(open)
  const files = (outputs.data?.projects ?? []).flatMap((p) => p.files.filter((f) => kinds.includes(f.kind)).map((f) => ({ ...f, project: p.name })))
    .sort((a, b) => b.mtime - a.mtime).slice(0, 24)
  const box = size === 'lg' ? 'size-24' : 'size-[4.5rem]'
  const pick = (v: string) => { onChange(v); setOpen(false) }
  const upload = async (f: File | undefined) => {
    if (!f) return
    setPct(0)
    try { pick(await uploadFlowFile(f, setPct)) } catch (e) { toast.error(errText(e)) } finally { setPct(null) }
  }
  return (
    <div className="w-fit space-y-1">
      <div className="relative">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button type="button" aria-label={value ? t('flow.ui.slotChangeAria', { label, name: value.startsWith('asset:') ? value.slice(6) : fileName(value) }) : t('flow.ui.slotChooseAria', { label: label.toLowerCase() })}
              className={cn(box, 'overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                value ? 'border' : 'flex flex-col items-center justify-center gap-0.5 border border-dashed text-muted-foreground hover:border-primary hover:text-primary')}>
              {pct !== null ? <span className="flex size-full items-center justify-center text-xs"><Loader2 className="mr-1 size-3.5 animate-spin" />{pct}%</span>
                : value ? <Thumb path={value} className="size-full" />
                  : <><Plus className="size-4" /><span className="px-1 text-center text-[11px] leading-tight">{label}</span></>}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 space-y-3">
            <input ref={input} type="file" hidden accept={kinds.map((k) => ACCEPT[k]).join(',')} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
            <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => input.current?.click()}><Upload /> {t('flow.ui.uploadFromComputer')}</Button>
            {allowAsset ? (
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (asset.trim()) { pick(`asset:${asset.trim()}`); setAsset('') } }}>
                <Input value={asset} onChange={(e) => setAsset(e.target.value)} placeholder={t('flow.ui.assetPlaceholder')} className="h-8" />
                <Button type="submit" size="sm" variant="secondary" disabled={!asset.trim()}>{t('flow.ui.use')}</Button>
              </form>
            ) : null}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{t('flow.ui.recentFiles')}</p>
              {outputs.isLoading ? <p className="text-xs text-muted-foreground">{t('common.loading')}</p> : null}
              {outputs.data && !files.length ? <p className="text-xs text-muted-foreground">{t('flow.ui.noMatchingFiles')}</p> : null}
              <div className="grid max-h-56 grid-cols-4 gap-1.5 overflow-y-auto">
                {files.map((f) => (
                  <button key={f.path} type="button" title={`${f.project}/${f.name}`} onClick={() => pick(f.path)}
                    className="overflow-hidden rounded-md border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:ring-2 hover:ring-primary/50">
                    <Thumb path={f.path} className={isVideo(f.path) ? "block w-full object-contain" : "aspect-square w-full"} />
                  </button>
                ))}
              </div>
            </div>
          </PopoverContent>
        </Popover>
        {value ? (
          <button type="button" aria-label={t('flow.ui.slotRemoveAria', { label: label.toLowerCase() })} onClick={() => onChange('')}
            className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-foreground">
            <X className="size-3" />
          </button>
        ) : null}
      </div>
      {value ? <p className="w-[4.5rem] truncate text-center text-[11px] text-muted-foreground">{label}</p> : null}
    </div>
  )
}
