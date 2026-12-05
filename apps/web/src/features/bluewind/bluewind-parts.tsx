// Bộ khối dùng chung của trang Bluewind: nhãn song ngữ, chip trạng thái, ô trống, hộp thoại giao việc cho bot.
import { useEffect, useState, type ReactNode } from 'react'
import { Loader2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { type BwPhotoRole, type BwPillarId, type BwRole, type BwVideoStatus } from '@aios/shared'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { bluewindI18n } from '@/i18n/bluewind'
import { errText, useAskTeam } from './bluewind-api'

/** Nhãn en/vi cho vai, bước video, vai trò ảnh, trụ nội dung. */
export function useBwLabels() {
  const t = bluewindI18n.useT()
  return {
    role: (r: BwRole) => t(`role.${r}`),
    status: (s: BwVideoStatus) => t(`status.${s}`),
    photoRole: (r: BwPhotoRole) => t(`photoRole.${r}`),
    pillar: (id: BwPillarId) => t(`pillar.${id}`),
  }
}

export function Chip({ tone = 'muted', className, children }: { tone?: 'muted' | 'ok' | 'warn' | 'bad' | 'tint'; className?: string; children: ReactNode }) {
  return (
    <span className={cn(
      'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
      tone === 'muted' && 'bg-muted text-muted-foreground',
      tone === 'ok' && 'bg-ok text-ok-foreground',
      tone === 'warn' && 'bg-warn text-warn-foreground',
      tone === 'bad' && 'bg-destructive/10 text-destructive',
      tone === 'tint' && 'bg-tint text-tint-foreground',
      className,
    )}>{children}</span>
  )
}

export function EmptyBox({ icon, title, desc, children }: { icon: ReactNode; title: string; desc?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed bg-card px-6 py-12 text-center">
      <div className="flex size-11 items-center justify-center rounded-[12px] bg-tint text-tint-foreground [&_svg]:size-5">{icon}</div>
      <h3 className="text-base font-semibold">{title}</h3>
      {desc ? <p className="max-w-lg text-sm text-muted-foreground">{desc}</p> : null}
      {children ? <div className="flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  )
}

export function ErrorLine({ title, error, onRetry }: { title: string; error: unknown; onRetry?: () => void }) {
  const t = bluewindI18n.useT()
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      <span>{title} {errText(error)}</span>
      {onRetry ? <Button size="xs" variant="outline" onClick={onRetry}>{t('common.retry')}</Button> : null}
    </div>
  )
}

/** Hộp thoại giao việc: chọn/hiện vai, nhập ghi chú, bắn POST /team/ask kèm videoId/productId nếu có. */
export function AskDialog({ role, videoId, productId, defaultNote, onClose }: {
  role: BwRole | null; videoId?: string; productId?: string; defaultNote?: string; onClose: () => void
}) {
  const t = bluewindI18n.useT()
  const labels = useBwLabels()
  const ask = useAskTeam()
  const [note, setNote] = useState('')
  useEffect(() => { if (role) setNote(defaultNote ?? '') }, [role, defaultNote])

  const submit = () => {
    if (!role) return
    ask.mutate({ role, note, videoId, productId }, {
      onSuccess: (task) => { toast.success(t('ask.sent', { bot: task.botName || labels.role(role) })); onClose() },
      onError: (e) => toast.error(errText(e)),
    })
  }

  return (
    <Dialog open={role !== null} onOpenChange={(o) => { if (!o && !ask.isPending) onClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('ask.title', { role: role ? labels.role(role) : '' })}</DialogTitle>
          <DialogDescription>{videoId ? t('ask.descVideo') : t('ask.desc')}</DialogDescription>
        </DialogHeader>
        <Textarea rows={5} value={note} maxLength={1500} placeholder={t('ask.placeholder')} onChange={(e) => setNote(e.target.value)} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={ask.isPending}>{t('common.cancel')}</Button>
          <Button onClick={submit} disabled={ask.isPending}>
            {ask.isPending ? <Loader2 className="animate-spin" /> : <Send />}{t('ask.send')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** "1.290.000 đ" / "1,290,000 VND" theo ngôn ngữ; null = chưa có giá. */
export function useMoney() {
  const t = bluewindI18n.useT()
  return (v: number | null) => (v === null ? t('product.noPrice') : `${v.toLocaleString('vi-VN')} đ`)
}

const STEPS: BwVideoStatus[] = ['brief', 'script', 'clips', 'edit', 'qc', 'done']

/** Thanh 6 bước brief → script → clips → edit → qc → done. `compact` = chỉ vạch, không chữ. */
export function StepBar({ status, compact }: { status: BwVideoStatus; compact?: boolean }) {
  const labels = useBwLabels()
  const idx = STEPS.indexOf(status)
  const failed = status === 'failed'
  return (
    <div className={cn('flex gap-1', compact ? 'w-32' : 'w-full')} role="img" aria-label={labels.status(status)}>
      {STEPS.map((s, i) => {
        const done = !failed && i < idx
        const current = !failed && i === idx
        return (
          <div key={s} className="min-w-0 flex-1">
            <div className={cn('h-1.5 rounded-full', done && 'bg-primary/60', current && (s === 'done' ? 'bg-ok-foreground' : 'bg-primary'), (failed || i > idx) && 'bg-muted')} />
            {compact ? null : <p className={cn('mt-1 truncate text-[10px]', current ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{labels.status(s)}</p>}
          </div>
        )
      })}
    </div>
  )
}
