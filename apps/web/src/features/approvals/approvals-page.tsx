import { useState } from 'react'
import { Link } from 'react-router'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Check, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import type { AgentTask, MktAdOp, CareThread, CareThreadDetail, KaneBoard } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { workspaceI18n } from '@/i18n/workspace'
import { api } from '@/lib/api'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { AdOpBody, useDecideOp } from '@/features/marketing/ads-agent'
import { mktApi } from '@/features/marketing/marketing-api'
import { newRequestId, useCareMutations } from '@/features/care/care-api'
import { card, chatUrl, runTitle, timeAgo } from '@/features/runs/run-utils'

type Kind = 'zalo' | 'run' | 'content' | 'ads'
const POLL = 10_000

function Shell({ kind, title, by, children, footer }: { kind: Kind; title: string; by: string; children: React.ReactNode; footer: React.ReactNode }) {
  const t = workspaceI18n.useT()
  const kindLabel: Record<Kind, string> = {
    zalo: t('approvals.kind.zalo'),
    run: t('approvals.kind.run'),
    content: t('approvals.kind.content'),
    ads: t('approvals.kind.ads'),
  }
  return (
    <section className={cn(card, 'overflow-hidden')}>
      <div className="flex items-center gap-3 px-[18px] pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <b className="block truncate text-[15px] font-semibold">{title}</b>
          <span className="text-[12.5px] text-muted-foreground">{by}</span>
        </div>
        <span className="rounded-full border border-tint-border bg-tint px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-tint-foreground">{kindLabel[kind]}</span>
      </div>
      <div className="mx-[18px] rounded-[10px] border bg-inner p-3.5 text-sm leading-relaxed whitespace-pre-line">{children}</div>
      <div className="flex flex-wrap items-center justify-end gap-2 px-[18px] pt-3.5 pb-4">{footer}</div>
    </section>
  )
}

function ZaloDraft({ thread, draft }: { thread: CareThread; draft: NonNullable<CareThreadDetail['draft']> }) {
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const { approve, discard } = useCareMutations()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(draft.text)
  const [requestId] = useState(newRequestId)
  const busy = approve.isPending || discard.isPending
  const send = () =>
    approve.mutate(
      { id: draft.id, text: text !== draft.text ? text : undefined, requestId, expectedRevision: draft.revision, images: draft.images.map((i) => i.slug) },
      { onSuccess: () => toast.success(t('approvals.approvedSending')), onError: (e) => toast.error(e.message) },
    )
  return (
    <Shell kind="zalo" title={t('approvals.replyTo', { name: thread.name })} by={t('approvals.fromAgo', { bot: thread.effective.botName ?? t('approvals.defaultZaloBot'), ago: timeAgo(draft.createdAt, locale) })}
      footer={<>
        <Button variant="outline" disabled={busy} onClick={() => discard.mutate(draft.id, { onError: (e) => toast.error(e.message) })}>{t('approvals.discard')}</Button>
        <Button variant="outline" disabled={busy} onClick={() => setEditing((v) => !v)}>{editing ? t('approvals.cancelEdit') : t('approvals.edit')}</Button>
        <Button disabled={busy || !text.trim()} onClick={send}><Check />{approve.isPending ? t('approvals.sending') : editing ? t('approvals.sendEdited') : t('approvals.approveSend')}</Button>
      </>}>
      {editing ? <Textarea autoFocus rows={4} value={text} onChange={(e) => setText(e.target.value)} className="bg-card" /> : text}
      {draft.images.length > 0 && (
        <div className="mt-2 text-xs text-muted-foreground">
          {draft.images.length === 1
            ? t('approvals.imageAttachedOne', { n: draft.images.length })
            : t('approvals.imageAttachedMany', { n: draft.images.length })}
        </div>
      )}
    </Shell>
  )
}

export function ApprovalsPage() {
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const tasks = useQuery({ queryKey: ['agent-tasks', 'approvals'], queryFn: () => api<{ tasks: AgentTask[] }>('/agent-tasks?status=needs_approval'), refetchInterval: POLL })
  const threads = useQuery({ queryKey: ['care', 'threads', 'all', '', false, null], queryFn: () => api<{ threads: CareThread[] }>('/care/threads?tab=all'), refetchInterval: POLL })
  const board = useQuery({ queryKey: ['kane', 'board'], queryFn: () => api<KaneBoard>('/kane/board'), refetchInterval: 15_000 })
  const adOps = useQuery({ queryKey: ['mkt', 'ad-actions', '', 'pending'], queryFn: () => mktApi.adActions(undefined, 'pending'), refetchInterval: POLL, retry: false })
  const decideOp = useDecideOp()
  const withDraft = (threads.data?.threads ?? []).filter((th) => th.hasDraft)
  const details = useQueries({ queries: withDraft.map((th) => ({ queryKey: ['care', 'thread', th.id], queryFn: () => api<CareThreadDetail>(`/care/threads/${th.id}`), refetchInterval: POLL })) })

  const runItems = tasks.data?.tasks ?? []
  const zalo = withDraft.flatMap((th, i) => (details[i]?.data?.draft ? [{ thread: th, draft: details[i].data!.draft! }] : []))
  const contentItems = (board.data?.jobs ?? []).filter((j) => j.stage === 'review')
  const adItems: MktAdOp[] = adOps.data ?? []
  const total = runItems.length + zalo.length + contentItems.length + adItems.length
  const loading = adOps.isLoading || tasks.isLoading || threads.isLoading || board.isLoading

  return (
    <Page>
      <PageTitle title={t('approvals.title')} description={t('approvals.description')} />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-4">
          {zalo.map(({ thread, draft }) => <ZaloDraft key={draft.id} thread={thread} draft={draft} />)}
          {runItems.map((item) => (
            <Shell key={item.id} kind="run" title={runTitle(item, locale)} by={t('approvals.fromAgo', { bot: item.botName || t('approvals.defaultBot'), ago: timeAgo(item.updatedAt, locale) })}
              footer={<>
                <Button variant="outline" asChild><Link to={`/runs/${item.id}`}>{t('approvals.runDetails')}</Link></Button>
                <Button asChild><Link to={chatUrl(item)}>{t('approvals.openGenBot')}</Link></Button>
              </>}>
              {t('approvals.waitingGenBot')}{item.note ? `\n\n${t('approvals.yourNote', { note: item.note })}` : ''}
            </Shell>
          ))}
          {adItems.map((op) => (
            <Shell key={`ad-${op.id}`} kind="ads" title={op.accountName} by={`${t('approvals.adsLive')} · ${timeAgo(op.createdAt, locale)}`}
              footer={<>
                <Button variant="outline" disabled={decideOp.isPending} onClick={() => decideOp.mutate({ id: op.id, decision: 'reject' })}>{t('approvals.adsSkip')}</Button>
                <Button disabled={decideOp.isPending} onClick={() => decideOp.mutate({ id: op.id, decision: 'approve' })}><Check />{t('approvals.adsApprove')}</Button>
              </>}>
              <AdOpBody op={op} />
            </Shell>
          ))}
          {contentItems.map((j) => (
            <Shell key={j.id} kind="content" title={j.title} by={`${t('approvals.waitingReview')}${j.formatName ? ` · ${j.formatName}` : ''} · ${timeAgo(j.updatedAt, locale)}`}
              footer={<Button asChild><Link to={`/content/posts/${j.id}`}>{t('approvals.open')}</Link></Button>}>
              {j.script ? (j.script.length > 400 ? `${j.script.slice(0, 400)}…` : j.script) : t('approvals.noScript')}
            </Shell>
          ))}
          {!loading && total === 0 && (
            <section className={cn(card, 'flex flex-col items-center gap-2 px-6 py-16 text-center')}>
              <ShieldCheck className="size-7 text-muted-foreground" />
              <b className="text-[16px] font-semibold">{t('approvals.emptyTitle')}</b>
              <span className="text-sm text-muted-foreground">{t('approvals.emptyDesc')}</span>
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
          <section className={cn(card, 'flex flex-col gap-2 p-5')}>
            <h2 className="text-[16px] font-semibold">{t('approvals.safetyTitle')}</h2>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">{t('approvals.safetyDesc')}</p>
          </section>
          <section className={cn(card, 'p-5')}>
            <h2 className="mb-2 text-[16px] font-semibold">{t('approvals.waitingNow')}</h2>
            {([[t('approvals.countZalo'), zalo.length], [t('approvals.countRuns'), runItems.length], [t('approvals.countContent'), contentItems.length], [t('approvals.countAds'), adItems.length]] as const).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b py-1.5 text-[13.5px] last:border-0"><span className="text-muted-foreground">{k}</span><b className="font-semibold">{v}</b></div>
            ))}
          </section>
        </div>
      </div>
    </Page>
  )
}
