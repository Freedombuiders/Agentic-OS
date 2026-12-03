import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, ExternalLink, Info, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { RECORD_STATES, type BrainRecord, type CanvasItem, type RecordState } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { businessI18n } from '@/i18n/business'
import { ApiError } from '@/lib/api'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { noteHref, recordKey, saveRecord } from './business-api'

export interface BlockDef { key: string; label: string; hint: string }

/** Một ý dạng thẻ: ý giả định viền đứt + nhãn, có nguồn thì hiện dòng phụ. */
function ItemCard({ item }: { item: CanvasItem }) {
  const t = businessI18n.useT()
  const assumed = item.xacNhan === 'gia-dinh'
  return (
    <li className={cn('rounded-lg border px-2 py-1.5 text-[12.5px] leading-snug', assumed ? 'border-dashed border-primary/40 bg-primary/[0.03] text-foreground/80' : 'border-primary/20 bg-primary/10')}>
      <span>{item.text}</span>
      {assumed && <span className="ml-1.5 rounded bg-muted px-1 py-px align-middle text-[10px] text-muted-foreground">{t('item.assumption')}</span>}
      {item.nguon && (
        <Tooltip>
          <TooltipTrigger asChild><div className="mt-0.5 truncate text-[10.5px] text-muted-foreground">{t('item.source')}: {item.nguon}</div></TooltipTrigger>
          <TooltipContent className="max-w-xs">{item.nguon}</TooltipContent>
        </Tooltip>
      )}
    </li>
  )
}

/** Một ô canvas: tên, gợi ý, danh sách ý; bấm vào ô hoặc nút bút để sửa. */
export function CanvasCell({ def, items, onEdit, className, round }: { def: BlockDef; items: CanvasItem[]; onEdit: () => void; className?: string; round?: boolean }) {
  const t = businessI18n.useT()
  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onEdit}
      onKeyDown={(ev) => { if (ev.key === 'Enter') onEdit() }}
      className={cn('group flex min-h-0 cursor-pointer flex-col gap-1.5 p-3 transition-colors hover:border-primary/50', round ? 'rounded-[28px]' : 'rounded-[14px]', className)}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[13px] leading-tight font-semibold">{def.label}</h3>
          <p className="mt-0.5 text-[10.5px] leading-snug text-muted-foreground">{def.hint}</p>
        </div>
        <Button variant="ghost" size="icon" className="size-6 shrink-0 opacity-60 group-hover:opacity-100" aria-label={t('edit.edit')} onClick={(ev) => { ev.stopPropagation(); onEdit() }}>
          <Pencil className="size-3.5" />
        </Button>
      </div>
      {items.length ? <ul className="flex flex-col gap-1">{items.map((it, i) => <ItemCard key={i} item={it} />)}</ul> : <p className="text-[11.5px] text-muted-foreground/70 italic">{t('item.empty')}</p>}
    </Card>
  )
}

/** Sheet sửa danh sách ý của một ô. */
export function BlockEditSheet({ def, items, open, onOpenChange, saving, onSave }: {
  def: BlockDef | null; items: CanvasItem[]; open: boolean; onOpenChange: (o: boolean) => void; saving: boolean; onSave: (items: CanvasItem[]) => void
}) {
  const t = businessI18n.useT()
  const [draft, setDraft] = useState<CanvasItem[]>([])
  const [seen, setSeen] = useState<string | null>(null)
  // Nạp bản nháp mỗi lần mở một ô (so khoá mở để không ghi đè khi đang gõ).
  const openKey = open && def ? def.key : null
  if (openKey !== seen) { setSeen(openKey); if (openKey) setDraft(items.map((i) => ({ ...i }))) }

  const patch = (i: number, p: Partial<CanvasItem>) => setDraft((d) => d.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const move = (i: number, dir: -1 | 1) => setDraft((d) => {
    const j = i + dir
    if (j < 0 || j >= d.length) return d
    const n = [...d]; [n[i], n[j]] = [n[j]!, n[i]!]; return n
  })
  const submit = () => onSave(draft.filter((x) => x.text.trim()).map((x) => ({ ...x, text: x.text.trim(), nguon: x.nguon?.trim() || undefined })))

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{t('edit.title', { block: def?.label ?? '' })}</SheetTitle>
          <SheetDescription>{def?.hint}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-2">
          {draft.map((it, i) => (
            <div key={i} className="space-y-1.5 rounded-xl border p-2">
              <Textarea value={it.text} rows={2} placeholder={t('item.textPlaceholder')} onChange={(ev) => patch(i, { text: ev.target.value })} />
              <Input value={it.nguon ?? ''} placeholder={t('item.sourcePlaceholder')} onChange={(ev) => patch(i, { nguon: ev.target.value })} />
              <div className="flex items-center gap-1">
                <Button
                  type="button" variant="outline" size="sm" className="h-7 text-[11.5px]" title={t('item.toggleHint')}
                  onClick={() => patch(i, { xacNhan: it.xacNhan === 'gia-dinh' ? 'da-xac-nhan' : 'gia-dinh' })}
                >
                  <Badge variant={it.xacNhan === 'gia-dinh' ? 'outline' : 'default'} className="px-1.5">{it.xacNhan === 'gia-dinh' ? t('item.assumption') : t('item.confirmed')}</Badge>
                </Button>
                <span className="flex-1" />
                <Button type="button" variant="ghost" size="icon" className="size-7" disabled={i === 0} aria-label={t('item.up')} onClick={() => move(i, -1)}><ArrowUp className="size-3.5" /></Button>
                <Button type="button" variant="ghost" size="icon" className="size-7" disabled={i === draft.length - 1} aria-label={t('item.down')} onClick={() => move(i, 1)}><ArrowDown className="size-3.5" /></Button>
                <Button type="button" variant="ghost" size="icon" className="size-7 text-destructive" aria-label={t('item.remove')} onClick={() => setDraft((d) => d.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></Button>
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setDraft((d) => [...d, { text: '', xacNhan: 'gia-dinh' }])}>
            <Plus className="size-3.5" /> {t('item.add')}
          </Button>
        </div>
        <SheetFooter className="flex-row justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button disabled={saving} onClick={submit}>{saving ? t('common.saving') : t('common.save')}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/** Đầu canvas gọn một hàng: tên, trạng thái, mô tả thu gọn trong popover, bản/ngày, chuyển trạng thái và link Kho. */
export function RecordHeader({ record, title, description, saving, onState }: {
  record: BrainRecord; title: string; description?: string; saving: boolean; onState: (s: RecordState) => void
}) {
  const t = businessI18n.useT()
  const locale = useLocale()
  const st = record.meta.state
  const flow: RecordState[] = ['nhap', 'cho-duyet', 'da-duyet']
  const idx = flow.indexOf(st)
  const next = idx >= 0 && idx < flow.length - 1 ? flow[idx + 1]! : null
  const date = record.meta.updated ? new Date(record.meta.updated).toLocaleDateString(intlLocale(locale)) : null
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <h2 className="shrink-0 text-[14.5px] leading-tight font-semibold tracking-[-0.01em]">{title}</h2>
        <Badge variant={st === 'da-duyet' ? 'default' : 'secondary'} className="h-5 shrink-0 px-1.5 text-[11px]">{t(`state.${st}` as 'state.nhap')}</Badge>
        {description && (
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                title={description}
                className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-left text-[12px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Info className="size-3.5 shrink-0" />
                <span className="hidden truncate md:inline">{description}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(90vw,440px)] p-3.5 text-[12.5px] leading-relaxed">
              <p className="mb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{title}</p>
              <p className="whitespace-pre-line text-foreground">{description}</p>
            </PopoverContent>
          </Popover>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
        <span className="tabular-nums" title={date ? t('meta.updated', { date }) : undefined}>
          {t('meta.revision', { n: record.meta.revision })}
          {date ? ` · ${date}` : ''}
        </span>
        {next && <Button size="sm" variant="outline" className="h-7 px-2.5 text-[12px]" disabled={saving} onClick={() => onState(next)}>{t('state.moveTo', { state: t(`state.${next}` as 'state.nhap') })}</Button>}
        {st === 'da-duyet' && <Button size="sm" variant="ghost" className="h-7 px-2 text-[12px]" disabled={saving} onClick={() => onState('nhap')}>{t('state.nhap')}</Button>}
        <Link to={noteHref(record.path)} className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 font-medium text-primary hover:bg-primary/5 hover:underline">
          <ExternalLink className="size-3" />{t('meta.openNote')}
        </Link>
      </div>
    </div>
  )
}

/** Logic lưu chung: PUT kèm hash hiện tại; 409 thì tải lại; thành công thì cập nhật cache. */
export function useRecordSaver<T>(path: string, record: BrainRecord<T>) {
  const t = businessI18n.useT()
  const qc = useQueryClient()
  const [saving, setSaving] = useState(false)
  async function save(data: T, state?: RecordState): Promise<boolean> {
    setSaving(true)
    try {
      const next = await saveRecord(path, record.hash, data, state)
      qc.setQueryData(recordKey(path), next)
      toast.success(t('edit.saved'))
      return true
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(t('edit.conflict'))
        await qc.invalidateQueries({ queryKey: recordKey(path) })
      } else toast.error(err instanceof Error ? err.message : String(err))
      return false
    } finally { setSaving(false) }
  }
  return { save, saving }
}

export { RECORD_STATES }
