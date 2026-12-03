// Khối giao diện dùng chung cho các màn CRM.
import { useState, type ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { crmI18n } from '@/i18n/crm'

export function Section({ title, description, actions, children, className }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('gap-3 rounded-[14px] py-4 shadow-xs', className)}>
      {(title || actions) && (
        <CardHeader className="flex flex-row items-start justify-between gap-2 px-4">
          <div className="space-y-1">
            {title && <CardTitle className="text-[15px] font-semibold">{title}</CardTitle>}
            {description && <CardDescription className="text-xs">{description}</CardDescription>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-1.5">{actions}</div>}
        </CardHeader>
      )}
      <CardContent className="px-4">{children}</CardContent>
    </Card>
  )
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[14px] border border-dashed p-8 text-center text-sm text-muted-foreground">
      <p>{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <div className="rounded-[14px] border bg-card p-4 shadow-xs">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-1 text-[22px] leading-tight font-semibold tabular-nums',
          tone === 'good' && 'text-ok-foreground',
          tone === 'warn' && 'text-warn-foreground',
          tone === 'bad' && 'text-destructive',
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function Callout({ tone = 'info', children, className }: { tone?: 'info' | 'warn' | 'danger' | 'ok'; children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-md border px-3 py-2 text-xs',
        tone === 'info' && 'border-tint-border bg-tint text-tint-foreground',
        tone === 'warn' && 'border-warn-border bg-warn text-warn-foreground',
        tone === 'danger' && 'border-destructive/40 bg-destructive/10 text-destructive',
        tone === 'ok' && 'border-transparent bg-ok text-ok-foreground',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** List bên trái + chi tiết bên phải (màn hẹp: chi tiết thay danh sách). */
export function SplitView({ list, detail, className }: { list: ReactNode; detail?: ReactNode; className?: string }) {
  return (
    <div className={cn('grid min-h-0 flex-1 gap-4', detail ? 'lg:grid-cols-[minmax(280px,2fr)_3fr]' : '', className)}>
      <div className={cn('flex min-h-0 min-w-0 flex-col', detail && 'hidden lg:flex')}>{list}</div>
      {detail && <div className="min-h-0 min-w-0 overflow-y-auto overscroll-contain pr-1 pb-6">{detail}</div>}
    </div>
  )
}

/** Hộp xác nhận dùng một lần: const confirm = useConfirm(); if (await confirm({...})) … */
export function useConfirm() {
  const t = crmI18n.useT()
  const [req, setReq] = useState<{
    title: string
    description?: ReactNode
    confirmText?: string
    danger?: boolean
    input?: { label: string; required?: boolean }
    resolve: (v: string | boolean | null) => void
  } | null>(null)
  const [text, setText] = useState('')
  const ask = <T extends boolean | string = boolean>(o: { title: string; description?: ReactNode; confirmText?: string; danger?: boolean; input?: { label: string; required?: boolean } }) =>
    new Promise<T | null>((resolve) => {
      setText('')
      setReq({ ...o, resolve: resolve as (v: string | boolean | null) => void })
    })
  const close = (v: string | boolean | null) => {
    req?.resolve(v)
    setReq(null)
  }
  const dialog = (
    <AlertDialog open={!!req} onOpenChange={(o) => !o && close(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{req?.title}</AlertDialogTitle>
          {req?.description && <AlertDialogDescription asChild><div className="text-sm text-muted-foreground">{req.description}</div></AlertDialogDescription>}
        </AlertDialogHeader>
        {req?.input && (
          <div className="space-y-1">
            <p className="text-xs">{req.input.label}</p>
            <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={!!req?.input?.required && !text.trim()}
            className={cn(req?.danger && 'bg-destructive text-white hover:bg-destructive/90')}
            onClick={() => close(req?.input ? text.trim() : true)}
          >
            {req?.confirmText ?? t('common.ok')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
  return { ask, dialog }
}
