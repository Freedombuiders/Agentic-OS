import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, Copy, ExternalLink, MessageSquare, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { workspaceI18n } from '@/i18n/workspace'
import { api } from '@/lib/api'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { STATUS_META, StatusDot, card, chatUrl, kindLabel, runTitle, statusLabel, timeAgo, type RunTask } from './run-utils'

const SUBJECT_ROUTES: Partial<Record<RunTask['kind'], { to: string; labelKey: 'runs.subject.dream-clone' | 'runs.subject.studio-video' | 'runs.subject.content' | 'runs.subject.jarvis' | 'runs.subject.ke-toan' }>> = {
  'dream-clone': { to: '/content/dream100', labelKey: 'runs.subject.dream-clone' },
  'studio-video': { to: '/studio', labelKey: 'runs.subject.studio-video' },
  'studio-setup': { to: '/studio', labelKey: 'runs.subject.studio-video' },
  'ugc-video': { to: '/studio?tab=ugc', labelKey: 'runs.subject.studio-video' },
  'ugc-hunt': { to: '/studio?tab=ugc', labelKey: 'runs.subject.studio-video' },
  'kane-produce': { to: '/content', labelKey: 'runs.subject.content' },
  'kane-review': { to: '/content', labelKey: 'runs.subject.content' },
  'kane-publish': { to: '/content', labelKey: 'runs.subject.content' },
  'kane-formats': { to: '/content/format', labelKey: 'runs.subject.content' },
  'kane-ideas': { to: '/content', labelKey: 'runs.subject.content' },
  jarvis: { to: '/jarvis', labelKey: 'runs.subject.jarvis' },
  'ke-toan': { to: '/accounting', labelKey: 'runs.subject.ke-toan' },
}

function Step({ label, detail, state }: { label: string; detail?: string; state: 'done' | 'now' | 'warn' | 'error' }) {
  const dot = { done: 'bg-emerald-500', now: 'bg-violet-500', warn: 'bg-amber-500', error: 'bg-destructive' }[state]
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      <span className="absolute top-4 bottom-0 left-[5px] w-px bg-border last:hidden" />
      <span className={cn('mt-1.5 size-[11px] shrink-0 rounded-full', dot)} />
      <div className="min-w-0 flex-1">
        <b className="text-sm font-semibold">{label}</b>
        {detail && <div className="text-[12.5px] text-muted-foreground">{detail}</div>}
      </div>
    </li>
  )
}

export function RunDetailPage() {
  const { id = '' } = useParams()
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['agent-tasks', id], queryFn: () => api<{ task: RunTask }>(`/agent-tasks/${encodeURIComponent(id)}`), refetchInterval: 8000 })
  const [open, setOpen] = useState(false)
  const [msg, setMsg] = useState('')
  const follow = useMutation({
    mutationFn: (message: string) => api(`/agent-tasks/${encodeURIComponent(id)}/follow-up`, { method: 'POST', body: JSON.stringify({ message }) }),
    onSuccess: () => { toast.success(t('runs.detail.sentFollowUp')); setMsg(''); void qc.invalidateQueries({ queryKey: ['agent-tasks'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  const task = q.data?.task

  const fmt = (iso: string) => new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z').toLocaleString(intlLocale(locale))

  if (q.isLoading) return <Page><p className="text-sm text-muted-foreground">{t('runs.detail.loading')}</p></Page>
  if (!task) return <Page><PageTitle title={t('runs.detail.notFound')} description={q.error instanceof Error ? q.error.message : undefined} actions={<Button variant="outline" asChild><Link to="/runs">{t('runs.detail.backToRuns')}</Link></Button>} /></Page>

  const st = STATUS_META[task.status] ?? { pill: 'bg-muted text-muted-foreground' }
  const resultTo = task.contentId ? (task.kind.startsWith('kane-') ? (task.subjectId ? `/content/posts/${encodeURIComponent(task.subjectId)}` : null) : '/content/all') : null
  const subject = SUBJECT_ROUTES[task.kind]
  const copy = () => { void navigator.clipboard?.writeText(task.id).then(() => toast.success(t('runs.detail.copiedId'))) }

  return (
    <Page>
      <div className="flex flex-col gap-3">
        <Link to="/runs" className="text-[13px] text-muted-foreground hover:text-foreground">{t('runs.detail.allRuns')}</Link>
        <PageTitle
          title={runTitle(task, locale)}
          description={<span className="inline-flex items-center gap-2"><span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold', st.pill)}><StatusDot status={task.status} />{statusLabel(task.status, locale)}</span>{t('runs.detail.startedAgo', { ago: timeAgo(task.createdAt, locale) })}</span>}
          actions={<>
            {task.genbotBotId && <Button variant="outline" asChild><Link to={chatUrl(task)}><MessageSquare />{t('runs.detail.openChat')}</Link></Button>}
            {resultTo && <Button asChild><Link to={resultTo}><ExternalLink />{t('runs.detail.openResult')}</Link></Button>}
            <Button variant="outline" onClick={copy}><Copy />{t('runs.detail.copyId')}</Button>
          </>}
        />
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[2_1_540px] flex-col gap-4">
          <section className={cn(card, 'p-5')}>
            <h2 className="mb-4 text-[16px] font-semibold">{t('runs.detail.timeline')}</h2>
            <ul>
              <Step label={t('runs.detail.stepSent')} detail={`${task.botName || t('runs.detail.bot')} · ${fmt(task.createdAt)}`} state="done" />
              {task.status === 'queued' && <Step label={statusLabel('queued', locale)} state="warn" />}
              {task.status === 'sent' && <Step label={t('runs.detail.stepWorking')} detail={t('runs.detail.stepWorkingDetail')} state="now" />}
              {task.status === 'needs_approval' && <Step label={t('runs.detail.stepApproval')} detail={t('runs.detail.stepApprovalDetail')} state="warn" />}
              {task.status === 'done' && <Step label={t('runs.detail.stepDone')} detail={`${fmt(task.updatedAt)}${task.contentId ? t('runs.detail.resultSaved') : ''}`} state="done" />}
              {task.status === 'error' && <Step label={t('runs.detail.stepError')} detail={fmt(task.updatedAt)} state="error" />}
            </ul>
            {task.status === 'error' && task.error && (
              <div className="mt-4 rounded-[10px] border border-destructive/40 bg-destructive/10 p-3 text-[13px] whitespace-pre-wrap text-destructive">{task.error}</div>
            )}
          </section>

          {task.note && (
            <section className={cn(card, 'p-5')}>
              <h2 className="mb-2 text-[16px] font-semibold">{t('runs.detail.yourNote')}</h2>
              <p className="text-sm whitespace-pre-wrap">{task.note}</p>
            </section>
          )}

          <section className={cn(card, 'p-5')}>
            <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
              <h2 className="text-[16px] font-semibold">{t('runs.detail.instruction')}</h2>
              <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
            </button>
            {open && (task.message
              ? <pre className="mt-3 max-h-[420px] overflow-auto rounded-[10px] border bg-inner p-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap">{task.message}</pre>
              : <p className="mt-3 text-sm text-muted-foreground">{t('runs.detail.noInstruction')}</p>)}
          </section>

          <section className={cn(card, 'flex flex-col gap-3 p-5')}>
            <h2 className="text-[16px] font-semibold">{t('runs.detail.messageBot')}</h2>
            <Textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} placeholder={t('runs.detail.followUpPlaceholder')} className="bg-inner" />
            <div className="flex justify-end">
              <Button disabled={!msg.trim() || follow.isPending || !task.thread} onClick={() => follow.mutate(msg.trim())}>
                {follow.isPending ? <Check /> : <Send />}{follow.isPending ? t('runs.detail.sending') : t('runs.detail.send')}
              </Button>
            </div>
            {!task.thread && <p className="text-xs text-muted-foreground">{t('runs.detail.noThread')}</p>}
          </section>
        </div>

        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
          <section className={cn(card, 'p-5')}>
            <h2 className="mb-3 text-[16px] font-semibold">{t('runs.detail.about')}</h2>
            <dl className="text-[13.5px]">
              {[
                [t('runs.detail.engine'), 'GenBot'],
                [t('runs.detail.bot'), task.botName || '–'],
                [t('runs.detail.kind'), kindLabel(task.kind, locale)],
                [t('runs.detail.subject'), task.subjectId || '–'],
                [t('runs.detail.started'), fmt(task.createdAt)],
                [t('runs.detail.updated'), fmt(task.updatedAt)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b py-2 last:border-0"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 truncate text-right font-medium" title={v}>{v}</dd></div>
              ))}
            </dl>
          </section>
          <section className={cn(card, 'flex flex-col gap-2 p-5')}>
            <h2 className="mb-1 text-[16px] font-semibold">{t('runs.detail.touched')}</h2>
            {subject && <Link to={subject.to} className="text-sm font-medium text-violet-600 hover:underline dark:text-violet-300">{t(subject.labelKey)} →</Link>}
            {resultTo && <Link to={resultTo} className="text-sm font-medium text-violet-600 hover:underline dark:text-violet-300">{t('runs.detail.resultInLibrary')}</Link>}
            {task.genbotBotId && <Link to={chatUrl(task)} className="text-sm font-medium text-violet-600 hover:underline dark:text-violet-300">{t('runs.detail.genBotChat')}</Link>}
          </section>
        </div>
      </div>
    </Page>
  )
}
