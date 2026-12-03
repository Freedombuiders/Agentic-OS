import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import type { LearnLesson, LearnProposal, LearnState } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { learnI18n } from '@/i18n/learn'
import { learnApi } from './learn-api'

const STATE_KEY = {
  'gia-thuyet': 'state.gia-thuyet',
  'dang-thu': 'state.dang-thu',
  'da-kiem-chung': 'state.da-kiem-chung',
  'bi-bac-bo': 'state.bi-bac-bo',
} as const satisfies Record<LearnState, keyof typeof learnI18n.messages>

const NEXT = {
  'gia-thuyet': [{ to: 'dang-thu' as const, labelKey: 'action.startTesting' as const }, { to: 'bi-bac-bo' as const, labelKey: 'action.reject' as const }],
  'dang-thu': [{ to: 'da-kiem-chung' as const, labelKey: 'action.markVerified' as const }, { to: 'bi-bac-bo' as const, labelKey: 'action.reject' as const }],
  'da-kiem-chung': [{ to: 'dang-thu' as const, labelKey: 'action.backToTesting' as const }, { to: 'bi-bac-bo' as const, labelKey: 'action.reject' as const }],
  'bi-bac-bo': [{ to: 'gia-thuyet' as const, labelKey: 'action.reopen' as const }],
} satisfies Record<LearnState, Array<{ to: LearnState; labelKey: keyof typeof learnI18n.messages }>>

function NewLessonDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = learnI18n.useT()
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const save = useMutation({
    mutationFn: () => learnApi.createLesson({ title, text, area: 'noi-dung' }),
    onSuccess: () => { toast.success(t('playbook.addedToast')); setTitle(''); setText(''); onOpenChange(false); void qc.invalidateQueries({ queryKey: ['learn'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t('playbook.addHypothesis')}</DialogTitle><DialogDescription>{t('playbook.addDialogDesc')}</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="ln-title">{t('playbook.fieldTitle')}</Label><Input id="ln-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('playbook.titlePlaceholder')} /></div>
          <div className="space-y-1.5"><Label htmlFor="ln-text">{t('playbook.fieldDesc')}</Label><Textarea id="ln-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} /></div>
        </div>
        <DialogFooter><Button className="h-9" disabled={title.trim().length < 3 || save.isPending} onClick={() => save.mutate()}>{t('playbook.addBtn')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function LessonCard({ l, onChanged }: { l: LearnLesson; onChanged: () => void }) {
  const t = learnI18n.useT()
  const move = useMutation({
    mutationFn: (to: LearnState) => learnApi.transition(l.path, to),
    onSuccess: onChanged,
    onError: (e: Error) => toast.error(e.message),
  })
  const confirm = useMutation({ mutationFn: () => learnApi.confirm(l.path), onSuccess: () => { toast.success(t('playbook.confirmedToast')); onChanged() }, onError: (e: Error) => toast.error(e.message) })
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardContent className="space-y-2 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{l.title}</span>
          <Badge variant={l.state === 'da-kiem-chung' ? 'default' : 'secondary'}>{t(STATE_KEY[l.state])}</Badge>
          <Badge variant="outline">{l.areaLabel}</Badge>
          {l.proposedBy && <Badge variant="outline">{t('playbook.botProposed')}</Badge>}
        </div>
        {l.summary && <p className="text-sm text-muted-foreground">{l.summary}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>{t('playbook.evidence', { live: l.liveEvidence, total: l.evidence.length })}</span>
          {l.ruleText.length > 0 && <span>{t('playbook.rules', { rules: l.ruleText.join('; ') })}</span>}
          {l.trial && (
            <span>
              {t('playbook.trial', { measured: l.trial.measured, threshold: l.trial.threshold, label: l.trial.label })}
              {l.trial.medianEr !== null && t('playbook.trialMedian', { er: l.trial.medianEr, channel: l.trial.channelMedian ?? '—' })}
              {l.trial.measured < 5 && l.trial.measured > 0 ? t('playbook.exploratory') : ''}
            </span>
          )}
        </div>
        {l.state === 'da-kiem-chung' && !l.ownerVerified && (
          <p className="text-xs text-warn-foreground">{t('playbook.unverifiedWarn')}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {NEXT[l.state].map((n) => <Button key={n.to} variant="outline" className="h-9" disabled={move.isPending} onClick={() => move.mutate(n.to)}>{t(n.labelKey)}</Button>)}
          {l.state === 'da-kiem-chung' && !l.ownerVerified && <Button className="h-9" disabled={confirm.isPending} onClick={() => confirm.mutate()}>{t('playbook.confirmBtn')}</Button>}
        </div>
      </CardContent>
    </Card>
  )
}

export function PlaybookTab() {
  const t = learnI18n.useT()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const q = useQuery({ queryKey: ['learn', 'playbook'], queryFn: learnApi.playbook })
  const changed = () => void qc.invalidateQueries({ queryKey: ['learn'] })
  const evaluate = useMutation({ mutationFn: learnApi.evaluate, onSuccess: (r) => { toast.success(t('playbook.reevalToast', { moved: r.moved.length, proposed: r.proposed })); changed() } })
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button className="h-9" onClick={() => setOpen(true)}><Plus />{t('playbook.addHypothesis')}</Button>
        <Button variant="outline" className="h-9" disabled={evaluate.isPending} onClick={() => evaluate.mutate()}>{evaluate.isPending && <Loader2 className="animate-spin" />}{t('playbook.reevalBtn')}</Button>
      </div>
      {!q.data ? <Skeleton className="h-40 w-full" /> : q.data.lessons.length ? q.data.lessons.map((l) => <LessonCard key={l.path} l={l} onChanged={changed} />) : (
        <Card className="rounded-[14px] shadow-xs"><CardContent className="py-8 text-sm text-muted-foreground">{t('playbook.empty')}</CardContent></Card>
      )}
      <NewLessonDialog open={open} onOpenChange={setOpen} />
    </div>
  )
}

function ProposalCard({ p, onChanged }: { p: LearnProposal; onChanged: () => void }) {
  const t = learnI18n.useT()
  const accept = useMutation({ mutationFn: () => learnApi.accept(p.id), onSuccess: () => { toast.success(t('pending.appliedToast')); onChanged() }, onError: (e: Error) => toast.error(e.message) })
  const dismiss = useMutation({ mutationFn: () => learnApi.dismiss(p.id), onSuccess: onChanged, onError: (e: Error) => toast.error(e.message) })
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardContent className="space-y-2 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{p.title}</span>
          {p.kind === 'new' ? <Badge variant="secondary">{t('pending.newHypothesis')}</Badge> : <Badge variant="secondary">{p.from ? t(STATE_KEY[p.from]) : ''} → {p.to ? t(STATE_KEY[p.to]) : ''}</Badge>}
          <span className="text-xs text-muted-foreground">{p.proposedBy}</span>
        </div>
        {p.draft?.text && <p className="text-sm">{p.draft.text}</p>}
        <p className="text-sm text-muted-foreground">{p.reason}</p>
        <div className="flex gap-2">
          <Button className="h-9" disabled={accept.isPending} onClick={() => accept.mutate()}>{t('pending.approve')}</Button>
          <Button variant="outline" className="h-9" disabled={dismiss.isPending} onClick={() => dismiss.mutate()}>{t('pending.dismiss')}</Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function PendingTab() {
  const t = learnI18n.useT()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['learn', 'pending'], queryFn: learnApi.pending })
  const changed = () => void qc.invalidateQueries({ queryKey: ['learn'] })
  const suggest = useMutation({
    mutationFn: learnApi.suggest,
    onSuccess: (r) => { if (r.note) toast.info(r.note); else toast.success(t('pending.proposedToast', { count: r.added })); changed() },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <div className="space-y-3">
      <Button variant="outline" className="h-9" disabled={suggest.isPending} onClick={() => suggest.mutate()}>
        {suggest.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}{t('pending.askBot')}
      </Button>
      <p className="text-xs text-muted-foreground">{t('pending.hint')}</p>
      {!q.data ? <Skeleton className="h-32 w-full" /> : q.data.length ? q.data.map((p) => <ProposalCard key={p.id} p={p} onChanged={changed} />) : (
        <Card className="rounded-[14px] shadow-xs"><CardContent className="py-8 text-sm text-muted-foreground">{t('pending.empty')}</CardContent></Card>
      )}
    </div>
  )
}
