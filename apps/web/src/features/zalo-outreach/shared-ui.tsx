import { useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ZgBroadcastState, ZgMedia, ZgRunState, ZgScanState } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { uploadMedia } from './outreach-api'

export const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const

export function fmtDateTime(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
}

export function errText(e: unknown): string { return e instanceof Error ? e.message : 'Có lỗi xảy ra' }

type Tone = 'default' | 'secondary' | 'outline' | 'destructive'
export function StateBadge({ label, tone = 'secondary', className }: { label: string; tone?: Tone; className?: string }) {
  return <Badge variant={tone} className={className}>{label}</Badge>
}

const BROADCAST_STATE: Record<ZgBroadcastState, [string, Tone]> = {
  draft: ['Nháp', 'outline'], active: ['Đang bật', 'default'], paused: ['Tạm dừng', 'secondary'], completed: ['Đã xong', 'secondary'], cancelled: ['Đã huỷ', 'outline'],
}
export const BroadcastStateBadge = ({ state }: { state: ZgBroadcastState }) => <StateBadge label={BROADCAST_STATE[state][0]} tone={BROADCAST_STATE[state][1]} />

const SCAN_STATE: Record<ZgScanState, [string, Tone]> = {
  queued: ['Đang chờ', 'outline'], running: ['Đang quét', 'default'], completed: ['Xong', 'secondary'], partial: ['Xong một phần', 'secondary'], failed: ['Lỗi', 'destructive'], cancelled: ['Đã huỷ', 'outline'],
}
export const ScanStateBadge = ({ state }: { state: ZgScanState }) => <StateBadge label={SCAN_STATE[state][0]} tone={SCAN_STATE[state][1]} />

const RUN_STATE: Record<ZgRunState, [string, Tone]> = {
  pending: ['Đang chờ', 'outline'], running: ['Đang gửi', 'default'], completed: ['Xong', 'secondary'], partial: ['Gửi được một phần', 'secondary'],
  failed: ['Lỗi', 'destructive'], skipped: ['Bỏ qua', 'outline'], cancelled: ['Đã huỷ', 'outline'],
}
export const RunStateBadge = ({ state }: { state: ZgRunState }) => <StateBadge label={RUN_STATE[state][0]} tone={RUN_STATE[state][1]} />

export const TARGET_STATE: Record<'pending' | 'sent' | 'failed' | 'skipped', [string, Tone]> = {
  pending: ['Chờ gửi', 'outline'], sent: ['Đã gửi', 'secondary'], failed: ['Lỗi', 'destructive'], skipped: ['Bỏ qua', 'outline'],
}

export function EmptyState({ icon, title, hint, children }: { icon?: ReactNode; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-12 text-center">
      {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      <p className="text-sm font-medium">{title}</p>
      {hint ? <p className="max-w-md text-xs text-muted-foreground">{hint}</p> : null}
      {children}
    </div>
  )
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>{total.toLocaleString('vi-VN')} kết quả</span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" className="size-8" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Trang trước"><ChevronLeft /></Button>
        <span className="px-2 tabular-nums">Trang {page}/{pages}</span>
        <Button variant="outline" size="icon" className="size-8" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Trang sau"><ChevronRight /></Button>
      </div>
    </div>
  )
}

/** Chọn nhiều ảnh: tải lên, hiện ô nhỏ, bấm X để bỏ. */
export function ImagePicker({ value, onChange, max = 12 }: { value: ZgMedia[]; onChange: (m: ZgMedia[]) => void; max?: number }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function pick(files: FileList | null) {
    if (!files?.length) return
    const room = max - value.length
    if (room <= 0) { toast.error(`Tối đa ${max} ảnh`); return }
    setBusy(true)
    const added: ZgMedia[] = []
    for (const f of Array.from(files).slice(0, room)) {
      try { added.push(await uploadMedia(f)) } catch (e) { toast.error(`${f.name}: ${errText(e)}`) }
    }
    setBusy(false)
    if (input.current) input.current.value = ''
    if (added.length) onChange([...value, ...added])
  }
  return (
    <div className="flex flex-wrap gap-2">
      {value.map((m) => (
        <div key={m.id} className="relative size-16 overflow-hidden rounded-lg border">
          <img src={m.url} alt={m.filename} className="size-full object-cover" />
          <button type="button" aria-label="Bỏ ảnh" className="absolute top-0.5 right-0.5 rounded-full bg-black/60 p-0.5 text-white" onClick={() => onChange(value.filter((x) => x.id !== m.id))}>
            <X className="size-3" />
          </button>
        </div>
      ))}
      {value.length < max ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className={cn('flex size-16 items-center justify-center rounded-lg border border-dashed text-muted-foreground hover:bg-muted', busy && 'opacity-60')}
          aria-label="Thêm ảnh"
        >
          {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
        </button>
      ) : null}
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void pick(e.target.files)} />
      <p className="w-full text-xs text-muted-foreground">{value.length}/{max} ảnh</p>
    </div>
  )
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label className="text-sm font-medium">{label}</label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

/** Nick chưa kết nối: báo gọn thay cho nội dung tab. */
export function NotConnected() {
  return <EmptyState title="Nick chưa kết nối" hint="Nick này đang mất kết nối hoặc cần đăng nhập lại. Vào Chăm sóc khách, tab Nick Zalo để kết nối lại rồi quay lại đây." />
}
