import { useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ZgBroadcastState, ZgMedia, ZgRunState, ZgScanState } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import { intlLocale, useLocale, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { uploadMedia } from './outreach-api'

export const DOW_KEYS = ['dow.0', 'dow.1', 'dow.2', 'dow.3', 'dow.4', 'dow.5', 'dow.6'] as const

export function fmtDateTime(iso: string | null, locale?: Locale): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(intlLocale(locale), { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
}

export function errText(e: unknown): string { return e instanceof Error ? e.message : zaloOutreachI18n.t('common.error') }

type Tone = 'default' | 'secondary' | 'outline' | 'destructive'
export function StateBadge({ label, tone = 'secondary', className }: { label: string; tone?: Tone; className?: string }) {
  return <Badge variant={tone} className={className}>{label}</Badge>
}

const BROADCAST_STATE: Record<ZgBroadcastState, ['state.broadcast.draft' | 'state.broadcast.active' | 'state.broadcast.paused' | 'state.broadcast.completed' | 'state.broadcast.cancelled', Tone]> = {
  draft: ['state.broadcast.draft', 'outline'],
  active: ['state.broadcast.active', 'default'],
  paused: ['state.broadcast.paused', 'secondary'],
  completed: ['state.broadcast.completed', 'secondary'],
  cancelled: ['state.broadcast.cancelled', 'outline'],
}
export function BroadcastStateBadge({ state }: { state: ZgBroadcastState }) {
  const t = zaloOutreachI18n.useT()
  return <StateBadge label={t(BROADCAST_STATE[state][0])} tone={BROADCAST_STATE[state][1]} />
}

const SCAN_STATE: Record<ZgScanState, ['state.scan.queued' | 'state.scan.running' | 'state.scan.completed' | 'state.scan.partial' | 'state.scan.failed' | 'state.scan.cancelled', Tone]> = {
  queued: ['state.scan.queued', 'outline'],
  running: ['state.scan.running', 'default'],
  completed: ['state.scan.completed', 'secondary'],
  partial: ['state.scan.partial', 'secondary'],
  failed: ['state.scan.failed', 'destructive'],
  cancelled: ['state.scan.cancelled', 'outline'],
}
export function ScanStateBadge({ state }: { state: ZgScanState }) {
  const t = zaloOutreachI18n.useT()
  return <StateBadge label={t(SCAN_STATE[state][0])} tone={SCAN_STATE[state][1]} />
}

const RUN_STATE: Record<ZgRunState, ['state.run.pending' | 'state.run.running' | 'state.run.completed' | 'state.run.partial' | 'state.run.failed' | 'state.run.skipped' | 'state.run.cancelled', Tone]> = {
  pending: ['state.run.pending', 'outline'],
  running: ['state.run.running', 'default'],
  completed: ['state.run.completed', 'secondary'],
  partial: ['state.run.partial', 'secondary'],
  failed: ['state.run.failed', 'destructive'],
  skipped: ['state.run.skipped', 'outline'],
  cancelled: ['state.run.cancelled', 'outline'],
}
export function RunStateBadge({ state }: { state: ZgRunState }) {
  const t = zaloOutreachI18n.useT()
  return <StateBadge label={t(RUN_STATE[state][0])} tone={RUN_STATE[state][1]} />
}

export const TARGET_STATE = {
  pending: ['state.target.pending', 'outline'],
  sent: ['state.target.sent', 'secondary'],
  failed: ['state.target.failed', 'destructive'],
  skipped: ['state.target.skipped', 'outline'],
} as const

export function TargetStateBadge({ state, className }: { state: keyof typeof TARGET_STATE; className?: string }) {
  const t = zaloOutreachI18n.useT()
  return <StateBadge label={t(TARGET_STATE[state][0])} tone={TARGET_STATE[state][1]} className={className} />
}

export function EmptyState({ icon, title, hint, children }: { icon?: ReactNode; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[14px] border border-dashed bg-card px-4 py-12 text-center">
      {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      <p className="text-sm font-medium">{title}</p>
      {hint ? <p className="max-w-md text-xs text-muted-foreground">{hint}</p> : null}
      {children}
    </div>
  )
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const t = zaloOutreachI18n.useT()
  const locale = useLocale()
  const pages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>{t('pager.results', { total: total.toLocaleString(intlLocale(locale)) })}</span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" className="size-8" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('pager.prev')}><ChevronLeft /></Button>
        <span className="px-2 tabular-nums">{t('pager.pageOf', { page, pages })}</span>
        <Button variant="outline" size="icon" className="size-8" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('pager.next')}><ChevronRight /></Button>
      </div>
    </div>
  )
}

/** Chọn nhiều ảnh: tải lên, hiện ô nhỏ, bấm X để bỏ. */
export function ImagePicker({ value, onChange, max = 12 }: { value: ZgMedia[]; onChange: (m: ZgMedia[]) => void; max?: number }) {
  const t = zaloOutreachI18n.useT()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function pick(files: FileList | null) {
    if (!files?.length) return
    const room = max - value.length
    if (room <= 0) { toast.error(t('images.maxError', { max })); return }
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
        <div key={m.id} className="relative size-16 overflow-hidden rounded-[14px] border bg-card shadow-xs">
          <img src={m.url} alt={m.filename} className="size-full object-cover" />
          <button type="button" aria-label={t('images.removeAria')} className="absolute top-0.5 right-0.5 rounded-full bg-black/60 p-0.5 text-white" onClick={() => onChange(value.filter((x) => x.id !== m.id))}>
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
          aria-label={t('images.addAria')}
        >
          {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
        </button>
      ) : null}
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void pick(e.target.files)} />
      <p className="w-full text-xs text-muted-foreground">{t('images.count', { count: value.length, max })}</p>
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
  const t = zaloOutreachI18n.useT()
  return <EmptyState title={t('common.notConnectedTitle')} hint={t('common.notConnectedHint')} />
}
