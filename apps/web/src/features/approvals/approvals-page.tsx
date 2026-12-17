import { DateFilter, useDateFilter } from '@/components/date-filter'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Check, ExternalLink, Film, ShieldCheck, MessagesSquare, Megaphone, Bot } from 'lucide-react'
import { toast } from 'sonner'
import { KANE_SCORE_DRIVERS, type AgentTask, type CareThread, type CareThreadDetail, type KaneBoard, type KaneJob, type MktAdOp } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { ScopeBar, useScopedChannelIds, useScope } from '@/components/scope-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { reviewI18n } from '@/i18n/review'
import { workspaceI18n } from '@/i18n/workspace'
import { api } from '@/lib/api'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { AdOpBody, useDecideOp } from '@/features/marketing/ads-agent'
import { mktApi } from '@/features/marketing/marketing-api'
import { newRequestId, useCareMutations } from '@/features/care/care-api'
import { card, chatUrl, runTitle, timeAgo } from '@/features/runs/run-utils'
import { useChannels } from '@/features/channels/channels-api'
import { useKaneLabels } from '@/features/kane/labels-en'
import { Chip } from '@/features/kane/kane-ui'
import { useApproveJob, useDiscardJob, useRedoJob } from '@/features/kane/growth-api'

type Kind = 'content' | 'zalo' | 'ads' | 'run'

function ReviewIcon({ kind }: { kind: Kind }) {
  const [Icon, color] = ({
    content: [Film, 'text-violet-500'], zalo: [MessagesSquare, 'text-blue-500'],
    ads: [Megaphone, 'text-amber-600'], run: [Bot, 'text-teal-500'],
  } as const)[kind]
  return <span className={cn('mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-current/10', color)}>
    <Icon className="size-5" aria-hidden />
  </span>
}
type Tab = 'all' | Kind
const POLL = 10_000

interface Item { key: string; kind: Kind; title: string; sub: string; timestamp: string; age: string; flag?: { text: string; tone: 'warn' | 'ok' | 'info' | 'muted' }; detail: () => React.ReactNode }

function Pane({ title, by, kindLabel, children, footer }: { title: string; by: string; kindLabel: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <section className={cn(card, 'flex min-h-0 flex-col overflow-hidden')}>
      <div className="flex items-center gap-3 px-[18px] pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <b className="block truncate text-[15px] font-semibold">{title}</b>
          <span className="text-[12.5px] text-muted-foreground">{by}</span>
        </div>
        <span className="rounded-full border border-tint-border bg-tint px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-tint-foreground">{kindLabel}</span>
      </div>
      <div className="mx-[18px] min-h-0 overflow-y-auto rounded-[10px] border bg-inner p-3.5 text-sm leading-relaxed whitespace-pre-line">{children}</div>
      <div className="flex flex-wrap items-center justify-end gap-2 px-[18px] pt-3.5 pb-4">{footer}</div>
    </section>
  )
}

function ZaloDetail({ thread, draft }: { thread: CareThread; draft: NonNullable<CareThreadDetail['draft']> }) {
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const r = reviewI18n.useT()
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
    <Pane kindLabel={r('review.kind.zalo')} title={t('approvals.replyTo', { name: thread.name })} by={t('approvals.fromAgo', { bot: thread.effective.botName ?? t('approvals.defaultZaloBot'), ago: timeAgo(draft.createdAt, locale) })}
      footer={<>
        <Button variant="outline" disabled={busy} onClick={() => discard.mutate(draft.id, { onError: (e) => toast.error(e.message) })}>{t('approvals.discard')}</Button>
        <Button variant="outline" disabled={busy} onClick={() => setEditing((v) => !v)}>{editing ? t('approvals.cancelEdit') : t('approvals.edit')}</Button>
        <Button disabled={busy || !text.trim()} onClick={send}><Check />{approve.isPending ? t('approvals.sending') : editing ? t('approvals.sendEdited') : t('approvals.approveSend')}</Button>
      </>}>
      {editing ? <Textarea autoFocus rows={4} value={text} onChange={(e) => setText(e.target.value)} className="bg-card" /> : text}
      {draft.images.length > 0 && (
        <div className="mt-2 text-xs text-muted-foreground">
          {draft.images.length === 1 ? t('approvals.imageAttachedOne', { n: draft.images.length }) : t('approvals.imageAttachedMany', { n: draft.images.length })}
        </div>
      )}
    </Pane>
  )
}

/** Chi tiết một việc Kane đang chờ duyệt. Phím tắt chỉ đăng ký khi đang mở và không gõ trong ô nhập. */
function KaneDetail({ job, brandName, onGone, onMove }: { job: KaneJob; brandName: string | null; onGone: () => void; onMove: (d: 1 | -1) => void }) {
  const r = reviewI18n.useT()
  const locale = useLocale()
  const labels = useKaneLabels()
  const [changing, setChanging] = useState(false)
  const [note, setNote] = useState('')
  const noteRef = useRef<HTMLInputElement>(null)
  const approve = useApproveJob(() => { toast.success(r('review.approved')); onGone() })
  const redo = useRedoJob(() => { toast.success(r('review.redone')); setNote(''); setChanging(false); onGone() })
  const discard = useDiscardJob(() => { toast.success(r('review.discarded')); onGone() })
  const busy = approve.isPending || redo.isPending || discard.isPending
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString(intlLocale(locale), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : r('review.noSlot'))

  const act = useRef({ busy, changing })
  act.current = { busy, changing }
  useEffect(() => { setChanging(false); setNote('') }, [job.id])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'j') onMove(1)
      else if (k === 'k') onMove(-1)
      else if (act.current.busy) return
      else if (k === 'a') approve.mutate(job.id)
      else if (k === 'x') discard.mutate(job.id)
      else if (k === 'r') { e.preventDefault(); setChanging(true); setTimeout(() => noteRef.current?.focus(), 0) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [job.id, onMove, approve, discard])

  const drivers = job.score?.drivers
  const pubs = job.publications.filter((p) => p.status !== 'skipped')
  return (
    <section className={cn(card, 'flex min-h-0 flex-col overflow-hidden')}>
      <div className="flex items-center gap-3 px-[18px] pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <b className="block truncate text-[15px] font-semibold">{job.title}</b>
          <span className="text-[12.5px] text-muted-foreground">{brandName ?? r('review.noBrand')} · {job.channelIds.length === 1 ? r('review.channelsOne') : r('review.channelsN', { n: job.channelIds.length })}{job.formatName ? ` · ${job.formatName}` : ''}</span>
        </div>
        <Button variant="ghost" size="sm" asChild><Link to={`/content/posts/${job.id}`}><ExternalLink />{r('review.open')}</Link></Button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-[18px] pb-3">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,220px)_1fr]">
          <div className="aspect-[9/16] max-h-[360px] overflow-hidden rounded-[10px] border bg-inner">
            {job.assetUrl ? <video src={job.assetUrl} controls playsInline className="size-full object-contain" />
              : <div className="flex size-full flex-col items-center justify-center gap-2 text-xs text-muted-foreground"><Film className="size-6" aria-hidden />{r('review.noVideo')}</div>}
          </div>
          <div className="min-w-0 space-y-3">
            <div>
              <h3 className="mb-1.5 text-[13px] font-semibold">{r('review.reviewerScore')}{job.score ? <span className="ml-2 text-primary">{job.score.total}/100</span> : null}</h3>
              {drivers ? (
                <ul className="space-y-1">
                  {KANE_SCORE_DRIVERS.map((d) => (
                    <li key={d} className="flex items-center gap-2 text-xs">
                      <span className="w-36 shrink-0 truncate text-muted-foreground">{labels.score[d]}</span>
                      <span className="h-1.5 flex-1 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${((drivers[d] ?? 0) / 5) * 100}%` }} /></span>
                      <span className="w-6 text-right tabular-nums">{drivers[d] ?? 0}/5</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-xs text-muted-foreground">{r('review.noScore')}</p>}
            </div>
            {job.score?.fixes && job.score.fixes.length > 0 && (
              <div>
                <h3 className="mb-1 text-[13px] font-semibold">{r('review.fixes')}</h3>
                <ul className="list-disc space-y-0.5 pl-4 text-[13px]">{job.score.fixes.map((f, i) => <li key={i}>{f}</li>)}</ul>
              </div>
            )}
          </div>
        </div>

        <div>
          <h3 className="mb-1.5 text-[13px] font-semibold">{r('review.versions')}</h3>
          <div className="space-y-2">
            {pubs.length === 0 && <p className="text-xs text-muted-foreground">{r('review.sameAsScript')}</p>}
            {pubs.map((p) => (
              <div key={p.channelId} className="rounded-[10px] border bg-inner p-2.5 text-[13px]">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <b className="text-foreground">{p.channelName ?? p.platform}</b>
                  <span>{p.slotAt ? r('review.slot', { at: fmt(p.slotAt) }) : r('review.noSlot')}</span>
                </div>
                {p.hook || p.caption ? <><p className="font-medium">{p.hook}</p><p className="whitespace-pre-line text-muted-foreground">{p.caption}</p></> : <p className="text-muted-foreground">{r('review.sameAsScript')}</p>}
              </div>
            ))}
          </div>
        </div>

        <p className="rounded-[10px] border border-tint-border bg-tint p-2.5 text-xs text-tint-foreground">
          {job.approval ? r('review.approvalNote', { by: job.approval.by, at: fmt(job.approval.at) }) : r('review.notApproved')}
        </p>
      </div>
      <div className="border-t px-[18px] py-3">
        {changing && (
          <div className="mb-2 flex gap-2">
            <Input ref={noteRef} value={note} onChange={(e) => setNote(e.target.value)} placeholder={r('review.changesPlaceholder')}
              onKeyDown={(e) => { if (e.key === 'Enter' && note.trim() && !busy) redo.mutate({ id: job.id, message: note.trim() }); if (e.key === 'Escape') setChanging(false) }} />
            <Button disabled={busy || !note.trim()} onClick={() => redo.mutate({ id: job.id, message: note.trim() })}>{r('review.sendChanges')}</Button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="hidden text-xs text-muted-foreground lg:block">{r('review.keys')}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy} onClick={() => discard.mutate(job.id)}>{r('review.discard')} <kbd className="ml-1 text-[10px] opacity-60">X</kbd></Button>
            <Button variant="outline" disabled={busy} onClick={() => { setChanging((v) => !v); setTimeout(() => noteRef.current?.focus(), 0) }}>{r('review.changes')} <kbd className="ml-1 text-[10px] opacity-60">R</kbd></Button>
            <Button disabled={busy} onClick={() => approve.mutate(job.id)}><Check />{r('review.approve')} <kbd className="ml-1 text-[10px] opacity-60">A</kbd></Button>
          </div>
        </div>
      </div>
    </section>
  )
}

export function ApprovalsPage() {
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const r = reviewI18n.useT()
  const scope = useScope()
  const scoped = useScopedChannelIds()
  const tasks = useQuery({ queryKey: ['agent-tasks', 'approvals'], queryFn: () => api<{ tasks: AgentTask[] }>('/agent-tasks?status=needs_approval'), refetchInterval: POLL })
  const threads = useQuery({ queryKey: ['care', 'threads', 'all', '', false, null], queryFn: () => api<{ threads: CareThread[] }>('/care/threads?tab=all'), refetchInterval: POLL })
  const board = useQuery({ queryKey: ['kane', 'board'], queryFn: () => api<KaneBoard>('/kane/board'), refetchInterval: 15_000 })
  const adOps = useQuery({ queryKey: ['mkt', 'ad-actions', '', 'pending'], queryFn: () => mktApi.adActions(undefined, 'pending'), refetchInterval: POLL, retry: false })
  const decideOp = useDecideOp()
  const channelsQ = useChannels()
  const withDraft = (threads.data?.threads ?? []).filter((th) => th.hasDraft)
  const details = useQueries({ queries: withDraft.map((th) => ({ queryKey: ['care', 'thread', th.id], queryFn: () => api<CareThreadDetail>(`/care/threads/${th.id}`), refetchInterval: POLL })) })
  const [tab, setTab] = useState<Tab>('all')
  const [sel, setSel] = useState<string | null>(null)

  const dates = useDateFilter()
  const queue = useMemo<Item[]>(() => {
    const out: Item[] = []
    const jobs = (board.data?.jobs ?? []).filter((j) => j.stage === 'review')
      .filter((j) => (!scope.brandId || j.brandId === scope.brandId) && (!scoped || j.channelIds.some((c) => scoped.has(c))))
    for (const j of jobs) {
      const total = j.score?.total
      out.push({
        key: `job-${j.id}`, kind: 'content', title: j.title,
        sub: `${j.formatName ?? r('review.kind.content')} · ${j.channelIds.length === 1 ? r('review.channelsOne') : r('review.channelsN', { n: j.channelIds.length })}`,
        timestamp: j.updatedAt, age: timeAgo(j.updatedAt, locale),
        flag: j.waitingFor ? { text: r('review.blocked', { msg: j.waitingFor }), tone: 'warn' } : total != null ? { text: r('review.score', { n: total }), tone: total >= 70 ? 'ok' : 'warn' } : { text: r('review.noScore'), tone: 'muted' },
        detail: () => null,
      })
    }
    withDraft.forEach((th, i) => {
      const draft = details[i]?.data?.draft
      if (draft) out.push({ key: `zalo-${draft.id}`, kind: 'zalo', title: t('approvals.replyTo', { name: th.name }), sub: draft.text.slice(0, 80), timestamp: draft.createdAt, age: timeAgo(draft.createdAt, locale), detail: () => <ZaloDetail key={draft.id} thread={th} draft={draft} /> })
    })
    for (const op of adOps.data ?? ([] as MktAdOp[])) {
      out.push({
        key: `ad-${op.id}`, kind: 'ads', title: op.accountName, sub: t('approvals.adsLive'), timestamp: op.createdAt, age: timeAgo(op.createdAt, locale),
        detail: () => (
          <Pane kindLabel={r('review.kind.ads')} title={op.accountName} by={`${t('approvals.adsLive')} · ${timeAgo(op.createdAt, locale)}`}
            footer={<>
              <Button variant="outline" disabled={decideOp.isPending} onClick={() => decideOp.mutate({ id: op.id, decision: 'reject' })}>{t('approvals.adsSkip')}</Button>
              <Button disabled={decideOp.isPending} onClick={() => decideOp.mutate({ id: op.id, decision: 'approve' })}><Check />{t('approvals.adsApprove')}</Button>
            </>}><AdOpBody op={op} /></Pane>
        ),
      })
    }
    for (const item of tasks.data?.tasks ?? []) {
      out.push({
        key: `run-${item.id}`, kind: 'run', title: runTitle(item, locale), sub: item.botName || t('approvals.defaultBot'), timestamp: item.updatedAt, age: timeAgo(item.updatedAt, locale),
        detail: () => (
          <Pane kindLabel={r('review.kind.run')} title={runTitle(item, locale)} by={t('approvals.fromAgo', { bot: item.botName || t('approvals.defaultBot'), ago: timeAgo(item.updatedAt, locale) })}
            footer={<>
              <Button variant="outline" asChild><Link to={`/runs/${item.id}`}>{t('approvals.runDetails')}</Link></Button>
              <Button asChild><Link to={chatUrl(item)}>{t('approvals.openGenBot')}</Link></Button>
            </>}>
            {t('approvals.waitingGenBot')}{item.note ? `\n\n${t('approvals.yourNote', { note: item.note })}` : ''}
          </Pane>
        ),
      })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.data, tasks.data, adOps.data, withDraft.length, details.map((d) => d.dataUpdatedAt).join(','), scope.brandId, scoped, locale, decideOp.isPending])

  const items = queue.filter(i => dates.matches(i.timestamp))
  const count = (k: Tab) => (k === 'all' ? items.length : items.filter((i) => i.kind === k).length)
  const shown = items.filter((i) => tab === 'all' || i.kind === tab)
  const cur = shown.find((i) => i.key === sel) ?? shown[0] ?? null
  const move = useRef<(d: 1 | -1) => void>(() => {})
  move.current = (d) => {
    if (!shown.length) return
    const i = Math.max(0, shown.findIndex((x) => x.key === cur?.key))
    setSel(shown[Math.min(shown.length - 1, Math.max(0, i + d))]!.key)
  }
  const onMove = useMemo(() => (d: 1 | -1) => move.current(d), [])
  const loading = adOps.isLoading || tasks.isLoading || threads.isLoading || board.isLoading
  const tabs: Array<[Tab, string]> = [['all', r('review.tab.all')], ['content', r('review.tab.content')], ['zalo', r('review.tab.zalo')], ['ads', r('review.tab.ads')], ['run', r('review.tab.runs')]]
  const curJob = cur?.kind === 'content' ? (board.data?.jobs ?? []).find((j) => `job-${j.id}` === cur.key) : null
  const brandName = curJob ? (channelsQ.data?.brands.find((b) => b.id === curJob.brandId)?.name ?? null) : null

  return (
    <Page className="min-h-full">
      <PageTitle title={r('review.title')} description={r('review.subtitle')} />
      <ScopeBar hide={['owner']} />
      <DateFilter range={dates.range} onChange={dates.setRange} />
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn('rounded-full border px-3 py-1 text-[13px] font-medium', tab === k ? 'border-tint-border bg-tint text-tint-foreground' : 'text-muted-foreground hover:bg-muted')}>
            {label} <span className="tabular-nums opacity-70">{count(k)}</span>
          </button>
        ))}
      </div>
      {!loading && shown.length === 0 ? (
        <section className={cn(card, 'flex flex-col items-center gap-2 px-6 py-16 text-center')}>
          <ShieldCheck className="size-7 text-muted-foreground" />
          <b className="text-[16px] font-semibold">{r('review.empty')}</b>
          <span className="text-sm text-muted-foreground">{r('review.emptyDesc')}</span>
        </section>
      ) : (
        <div className="grid min-h-0 gap-4 lg:grid-cols-[minmax(280px,380px)_1fr]">
          <ul className={cn(card, 'max-h-[calc(100vh-14rem)] divide-y overflow-y-auto')}>
            {shown.map((i) => (
              <li key={i.key}>
                <button type="button" onClick={() => setSel(i.key)} aria-current={cur?.key === i.key}
                  className={cn('flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-muted/50', cur?.key === i.key && 'bg-tint/60')}>
                  <ReviewIcon kind={i.kind} />
                  <span className="min-w-0 flex-1">
                    <b className="line-clamp-1 text-[13.5px] font-semibold">{i.title}</b>
                    <span className="line-clamp-1 text-xs text-muted-foreground">{i.sub}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Chip tone="info">{r(`review.kind.${i.kind}`)}</Chip>
                      {i.flag && <Chip tone={i.flag.tone}>{i.flag.text}</Chip>}
                      <span className="ml-auto text-[11px] text-muted-foreground">{i.age}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="min-w-0">
            {!cur ? <p className="text-sm text-muted-foreground">{r('review.pick')}</p>
              : curJob ? <KaneDetail key={curJob.id} job={curJob} brandName={brandName} onGone={() => setSel(null)} onMove={onMove} />
              : cur.detail()}
          </div>
        </div>
      )}
    </Page>
  )
}
