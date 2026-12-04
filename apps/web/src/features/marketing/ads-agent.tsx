import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Bot, Check, ChevronDown, Hand, Lock, MessageSquare, Send, Zap } from 'lucide-react'
import { toast } from 'sonner'
import type { MktAdAccountFull, MktAdAgentMode, MktAdOp } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { BotSelect } from '@/features/care/bot-select'
import { chatUrl } from '@/features/runs/run-utils'
import { marketingI18n } from '@/i18n/marketing'
import { fmtMoney, mktApi, useAdActions } from './marketing-api'
import { ErrorCard } from './mkt-common'

const MODES: { mode: MktAdAgentMode; icon: typeof Hand }[] = [
  { mode: 'manual', icon: Hand },
  { mode: 'approve', icon: Bot },
  { mode: 'auto', icon: Zap },
]

/** Mô tả một thao tác: "Tắt chiến dịch X" / "Đổi ngân sách ngày X: a → b". */
export function AdOpBody({ op }: { op: MktAdOp }) {
  const t = marketingI18n.useT()
  const kindLabel = op.kind === 'pause' ? t('ads.op.pause') : op.kind === 'resume' ? t('ads.op.resume') : t('ads.op.budget')
  const src = op.source === 'owner' ? t('ads.op.src.owner') : op.source === 'rule' ? t('ads.op.src.rule') : t('ads.op.src.bot', { bot: op.botName ?? 'bot' })
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={op.kind === 'budget' ? 'secondary' : 'outline'}>{kindLabel}</Badge>
        <span className="font-medium">{op.entityName}</span>
        <span className="text-xs text-muted-foreground">{op.level === 'campaign' ? t('ads.level.campaign') : t('ads.level.adset')}</span>
      </div>
      {op.kind === 'budget' ? (
        <div className="text-sm tabular-nums">{op.fromBudget === null ? '—' : fmtMoney(op.fromBudget, op.currency)} → <b>{fmtMoney(op.toBudget, op.currency)}</b></div>
      ) : null}
      {op.reason ? <p className="text-sm text-muted-foreground">{op.reason}</p> : null}
      <div className="text-xs text-muted-foreground">{src}</div>
      {op.error ? <p className="text-xs text-destructive">{op.error}</p> : null}
    </div>
  )
}

export function useDecideOp() {
  const t = marketingI18n.useT()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: number; decision: 'approve' | 'reject' }) => mktApi.decideAdOp(v.id, v.decision),
    onSuccess: (op, v) => {
      if (op.status === 'failed') toast.error(op.error ?? t('ads.op.failed'))
      else toast.success(v.decision === 'approve' ? t('ads.op.approved') : t('ads.op.rejected'))
      void qc.invalidateQueries({ queryKey: ['mkt'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

/** Hộp xác nhận cho mọi thao tác ghi lên Meta. */
export function WriteConfirm({ open, onOpenChange, title, detail, onConfirm, pending }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; detail: string; onConfirm: () => void; pending?: boolean
}) {
  const t = marketingI18n.useT()
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{detail} {t('ads.confirm.live')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={onConfirm}>{t('ads.confirm.apply')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function BudgetDialog({ target, currency, onClose, onSubmit, pending }: {
  target: { name: string; dailyBudget: number | null } | null; currency: string; onClose: () => void
  onSubmit: (budget: number) => void; pending?: boolean
}) {
  const t = marketingI18n.useT()
  const [val, setVal] = useState('')
  const [confirm, setConfirm] = useState(false)
  const n = Number(val.replace(/[.,\s]/g, ''))
  const ok = n > 0
  return (
    <>
      <Dialog open={!!target} onOpenChange={(o) => { if (!o) { setVal(''); onClose() } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('ads.budgetDlg.title')}</DialogTitle>
            <DialogDescription>{target?.name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">{t('ads.budgetDlg.current', { amount: fmtMoney(target?.dailyBudget ?? null, currency) })}</p>
            <Label htmlFor="bd-new">{t('ads.budgetDlg.newLabel', { currency })}</Label>
            <Input id="bd-new" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} autoFocus />
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={onClose}>{t('common.cancel')}</Button>
            <Button className="h-9" disabled={!ok} onClick={() => setConfirm(true)}>{t('ads.budgetDlg.continue')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <WriteConfirm open={confirm} onOpenChange={setConfirm} pending={pending}
        title={t('ads.budgetDlg.confirmTitle')}
        detail={t('ads.budgetDlg.confirmDetail', { name: target?.name ?? '', from: fmtMoney(target?.dailyBudget ?? null, currency), to: fmtMoney(ok ? n : null, currency) })}
        onConfirm={() => { setConfirm(false); onSubmit(n); setVal('') }} />
    </>
  )
}

export function AgentCard({ account }: { account: MktAdAccountFull }) {
  const t = marketingI18n.useT()
  const qc = useQueryClient()
  const a = account.agent
  const [step, setStep] = useState(String(a.maxStepPct))
  const [cap, setCap] = useState(a.maxDailyBudget?.toString() ?? '')
  const [note, setNote] = useState('')
  const [confirmMode, setConfirmMode] = useState<MktAdAgentMode | null>(null)
  const patch = useMutation({
    mutationFn: (b: Parameters<typeof mktApi.patchAdAgent>[1]) => mktApi.patchAdAgent(account.id, b),
    onSuccess: () => { toast.success(t('ads.agent.saved')); void qc.invalidateQueries({ queryKey: ['mkt'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  const review = useMutation({
    mutationFn: () => mktApi.reviewAds(account.id, note.trim() || undefined),
    onSuccess: (task) => {
      void qc.invalidateQueries({ queryKey: ['agent-tasks'] })
      const q = new URLSearchParams({ bot: task.genbotBotId })
      if (task.thread) q.set('thread', task.thread)
      toast.success(t('ads.agent.reviewSent'), task.genbotBotId ? { action: { label: t('ads.agent.openChat'), onClick: () => window.open(`/genbot?${q}`, '_blank') } } : undefined)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const num = (s: string) => { const n = Number(s.replace(/[.,\s]/g, '')); return s.trim() && n > 0 ? n : null }
  const stepNum = Number(step)
  const limitsDirty = String(a.maxStepPct) !== step || (a.maxDailyBudget?.toString() ?? '') !== cap
  const limitsOk = stepNum >= 1 && stepNum <= 100
  const pick = (m: MktAdAgentMode) => {
    if (m === a.mode) return
    if (m === 'auto') setConfirmMode(m)
    else patch.mutate({ mode: m })
  }
  return (
    <Card className="rounded-[14px] border bg-card shadow-xs">
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold"><Bot className="size-4" />{t('ads.agent.title')}</h2>
          <Badge variant={account.canWrite ? 'secondary' : 'outline'}>{account.canWrite ? t('ads.src.composio') : t('ads.src.rocket')}</Badge>
        </div>
        <div className="grid gap-2 md:grid-cols-3" role="radiogroup" aria-label={t('ads.agent.title')}>
          {MODES.map(({ mode, icon: Icon }) => {
            const locked = !account.canWrite && mode !== 'manual'
            const on = a.mode === mode
            return (
              <button key={mode} type="button" role="radio" aria-checked={on} disabled={locked || patch.isPending}
                onClick={() => pick(mode)}
                className={`flex flex-col items-start gap-1 rounded-[12px] border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'}`}>
                <span className="flex items-center gap-2 text-sm font-medium">
                  {locked ? <Lock className="size-4" /> : <Icon className="size-4" />}{t(`ads.agent.mode.${mode}`)}{on ? <Check className="size-4 text-primary" /> : null}
                </span>
                <span className="text-xs text-muted-foreground">{t(`ads.agent.mode.${mode}.desc`)}</span>
              </button>
            )
          })}
        </div>
        {!account.canWrite ? <p className="text-xs text-muted-foreground">{t('ads.agent.needComposio')} <Link className="underline" to="/connections">{t('ads.agent.goConnections')}</Link></p> : null}
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label>{t('ads.agent.bot')}</Label>
            <BotSelect value={a.botId} noneLabel={t('ads.agent.botNone')} onChange={(v) => patch.mutate({ botId: v })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ag-step">{t('ads.agent.maxStep')}</Label>
            <Input id="ag-step" inputMode="numeric" value={step} onChange={(e) => setStep(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ag-cap">{t('ads.agent.maxBudget', { currency: account.currency })}</Label>
            <Input id="ag-cap" inputMode="decimal" value={cap} placeholder={t('ads.agent.noCap')} onChange={(e) => setCap(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button variant="outline" className="h-9" disabled={!limitsDirty || !limitsOk || patch.isPending}
            onClick={() => patch.mutate({ maxStepPct: stepNum, maxDailyBudget: num(cap) })}>{t('ads.agent.saveLimits')}</Button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Input className="h-9 w-64" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('ads.agent.notePh')} />
            <Button className="h-9" disabled={review.isPending} onClick={() => review.mutate()}><Send />{t('ads.agent.reviewNow')}</Button>
          </div>
        </div>
        {a.lastReviewDay ? <p className="text-xs text-muted-foreground">{t('ads.agent.lastReview', { day: a.lastReviewDay })}</p> : null}
        {review.data?.genbotBotId ? (
          <Button asChild variant="link" className="h-auto p-0 text-xs"><Link to={chatUrl(review.data)}><MessageSquare className="size-3.5" />{t('ads.agent.openChat')}</Link></Button>
        ) : null}
      </CardContent>
      <WriteConfirm open={confirmMode === 'auto'} onOpenChange={(o) => !o && setConfirmMode(null)}
        title={t('ads.agent.autoConfirmTitle')} detail={t('ads.agent.autoConfirmDetail', { pct: a.maxStepPct })}
        onConfirm={() => { setConfirmMode(null); patch.mutate({ mode: 'auto' }) }} />
    </Card>
  )
}

export function OpsQueue({ account }: { account: MktAdAccountFull }) {
  const t = marketingI18n.useT()
  const pending = useAdActions(account.id, 'pending')
  const all = useAdActions(account.id)
  const decide = useDecideOp()
  const [showLog, setShowLog] = useState(false)
  if (pending.isPending) return <Skeleton className="h-20" />
  if (pending.isError) return <ErrorCard error={pending.error} onRetry={() => void pending.refetch()} />
  const log = (all.data ?? []).filter((o) => o.status !== 'pending').slice(0, 20)
  if (pending.data.length === 0 && log.length === 0) return null
  return (
    <section className="space-y-3">
      {pending.data.length > 0 ? <h2 className="text-base font-semibold">{t('ads.queue.title', { count: pending.data.length })}</h2> : null}
      {pending.data.map((op) => (
        <Card key={op.id} size="sm" className="rounded-[14px] border bg-card shadow-xs">
          <CardContent className="flex flex-wrap items-start justify-between gap-3">
            <AdOpBody op={op} />
            <div className="flex gap-2">
              <Button className="h-9" disabled={decide.isPending} onClick={() => decide.mutate({ id: op.id, decision: 'approve' })}>{t('ads.queue.approve')}</Button>
              <Button variant="outline" className="h-9" disabled={decide.isPending} onClick={() => decide.mutate({ id: op.id, decision: 'reject' })}>{t('ads.queue.reject')}</Button>
            </div>
          </CardContent>
        </Card>
      ))}
      {log.length > 0 ? (
        <div className="space-y-2">
          <button type="button" className="flex items-center gap-1 text-sm text-muted-foreground" onClick={() => setShowLog((s) => !s)}>
            <ChevronDown className={`size-4 transition-transform ${showLog ? '' : '-rotate-90'}`} />{t('ads.queue.logToggle', { count: log.length })}
          </button>
          {showLog ? log.map((op) => (
            <Card key={op.id} size="sm" className="rounded-[14px] border bg-card shadow-xs">
              <CardContent className="flex flex-wrap items-start justify-between gap-3">
                <AdOpBody op={op} />
                <Badge variant={op.status === 'failed' ? 'destructive' : 'outline'}>{t(`ads.queue.status.${op.status as 'applied' | 'failed' | 'rejected'}`)}</Badge>
              </CardContent>
            </Card>
          )) : null}
        </div>
      ) : null}
    </section>
  )
}
