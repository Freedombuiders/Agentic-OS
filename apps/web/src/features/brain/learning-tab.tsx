import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import {
  Bot,
  CalendarPlus,
  Check,
  FileText,
  PlugZap,
  RefreshCw,
  Send,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react'
import type {
  BotFeedbackAction,
  BotFeedbackArea,
  BotFeedbackEvent,
  BotFeedbackStatus,
  BotLearningProposal,
  BotLearningProposalKind,
  BrainHygieneIssue,
  McpConnectionUsageItem,
} from '@aios/shared'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { linkGenbotBot, useGenbotBots } from '@/features/genbot/bots-api'
import { brainI18n } from '@/i18n/brain'
import { api } from '@/lib/api'
import { useLocale } from '@/lib/i18n'
import { errMsg, fmtDateTime } from './brain-api'
import {
  useCreateLearningRoutine,
  useDecideLearningProposal,
  useDispatchLearning,
  useLearningOverview,
  useRunLearningScan,
  useUpdateFeedbackStatus,
} from './learning-api'

const KIND_LABELS: Record<BotLearningProposalKind, 'learning.kind.brain_note' | 'learning.kind.memory' | 'learning.kind.mcp_retire' | 'learning.kind.brain_hygiene'> = {
  brain_note: 'learning.kind.brain_note',
  memory: 'learning.kind.memory',
  mcp_retire: 'learning.kind.mcp_retire',
  brain_hygiene: 'learning.kind.brain_hygiene',
}

const AREA_LABELS: Record<BotFeedbackArea, 'learning.area.care' | 'learning.area.ads' | 'learning.area.content' | 'learning.area.other'> = {
  care: 'learning.area.care',
  ads: 'learning.area.ads',
  content: 'learning.area.content',
  other: 'learning.area.other',
}

const ACTION_LABELS: Record<BotFeedbackAction, 'learning.action.edited' | 'learning.action.discarded' | 'learning.action.rejected'> = {
  edited: 'learning.action.edited',
  discarded: 'learning.action.discarded',
  rejected: 'learning.action.rejected',
}

export function LearningTab({ onOpenNote }: { onOpenNote: (folderId: string, path: string) => void }) {
  const t = brainI18n.useT()
  const locale = useLocale()
  const [fbFilter, setFbFilter] = useState<BotFeedbackStatus | 'all'>('open')
  const [selectedBotId, setSelectedBotId] = useState<string>('')
  const [linkingBot, setLinkingBot] = useState(false)

  const overview = useLearningOverview(fbFilter, 30)
  const botsQuery = useGenbotBots()
  const scanMut = useRunLearningScan()
  const decideMut = useDecideLearningProposal()
  const fbStatusMut = useUpdateFeedbackStatus()
  const dispatchMut = useDispatchLearning()
  const routineMut = useCreateLearningRoutine()

  const bots = botsQuery.data ?? []
  const chosenBot = useMemo(() => {
    if (!bots.length) return null
    if (selectedBotId) return bots.find((b) => b.id === selectedBotId) ?? bots[0] ?? null
    return bots.find((b) => /jarvis|ceo/i.test(b.name)) ?? bots[0] ?? null
  }, [bots, selectedBotId])

  if (overview.isLoading) return <Skeleton className="h-64 w-full" />
  if (overview.isError || !overview.data) {
    return (
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>{t('common.serverNotReady')}</AlertTitle>
        <AlertDescription>{errMsg(overview.error)}</AlertDescription>
      </Alert>
    )
  }

  const d = overview.data
  const openProposals = d.proposals.filter((p) => p.status === 'open')
  const pastProposals = d.proposals.filter((p) => p.status !== 'open')

  async function handleDispatch() {
    if (!chosenBot) return
    let linkedId = chosenBot.linkedId
    if (!linkedId) {
      setLinkingBot(true)
      try {
        const linked = await linkGenbotBot(chosenBot.id)
        linkedId = linked.id
      } catch (e) {
        toast.error(errMsg(e))
        setLinkingBot(false)
        return
      }
      setLinkingBot(false)
    }
    dispatchMut.mutate(
      { botId: linkedId },
      {
        onSuccess: (res) => toast.success(t('learning.dispatchOk', { bot: res.task.botName })),
        onError: (e) => toast.error(errMsg(e)),
      },
    )
  }

  function handleCreateRoutine() {
    if (!chosenBot) return
    routineMut.mutate(
      { genbotBotId: chosenBot.id },
      {
        onSuccess: () => toast.success(t('learning.routineOk', { bot: chosenBot.name })),
        onError: (e) => toast.error(errMsg(e)),
      },
    )
  }

  async function handleDisableConn(conn: McpConnectionUsageItem) {
    try {
      await api(`/connections/${conn.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: false }),
      })
      toast.success(t('learning.mcpDisabled', { name: conn.name }))
      void overview.refetch()
    } catch (e) {
      toast.error(errMsg(e))
    }
  }

  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto pb-10">
      {/* Intro + hành động nhanh */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="size-4 text-tint-foreground" />
            <span>{t('learning.title')}</span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">{t('learning.intro')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={scanMut.isPending}
            onClick={() =>
              scanMut.mutate(30, {
                onSuccess: (r) =>
                  toast.success(
                    r.health.hasFindings
                      ? t('learning.scanFound', {
                          mcp: r.health.unusedConnections.length,
                          brain: r.health.hygieneIssues.length,
                        })
                      : t('learning.scanClean'),
                  ),
                onError: (e) => toast.error(errMsg(e)),
              })
            }
          >
            <RefreshCw className={scanMut.isPending ? 'animate-spin' : ''} />
            {t('learning.scanNow')}
          </Button>
          {bots.length > 0 && (
            <>
              <Select value={chosenBot?.id ?? ''} onValueChange={setSelectedBotId}>
                <SelectTrigger className="h-8 w-[170px] text-xs" aria-label={t('learning.pickBot')}>
                  <Bot className="size-3.5 shrink-0 text-muted-foreground" />
                  <SelectValue placeholder={t('learning.pickBot')} />
                </SelectTrigger>
                <SelectContent>
                  {bots.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" disabled={!chosenBot || dispatchMut.isPending || linkingBot} onClick={() => void handleDispatch()}>
                <Send />
                {t('learning.dispatchNow')}
              </Button>
              <Button variant="outline" size="sm" disabled={!chosenBot || routineMut.isPending} onClick={handleCreateRoutine}>
                <CalendarPlus />
                {t('learning.createRoutine')}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Chỉ số nhanh */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label={t('learning.stat.feedbacks')} value={d.stats.openFeedbacks} />
        <StatCard label={t('learning.stat.proposals')} value={d.stats.openProposals} highlight={d.stats.openProposals > 0} />
        <StatCard label={t('learning.stat.unusedMcp')} value={d.stats.unusedConnections} highlight={d.stats.unusedConnections > 0} />
        <StatCard label={t('learning.stat.hygiene')} value={d.stats.hygieneIssues} highlight={d.stats.hygieneIssues > 0} />
      </div>

      {/* 1. Đề xuất chờ duyệt */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">{t('learning.proposalsTitle', { count: openProposals.length })}</h2>
        </div>
        {openProposals.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
            {t('learning.proposalsEmpty')}
          </div>
        ) : (
          <div className="space-y-3">
            {openProposals.map((p) => (
              <ProposalCard
                key={p.id}
                proposal={p}
                busy={decideMut.isPending}
                onDecide={(decision) =>
                  decideMut.mutate(
                    { id: p.id, decision },
                    {
                      onSuccess: () => toast.success(decision === 'apply' ? t('learning.proposalApplied') : t('learning.proposalDismissed')),
                      onError: (e) => toast.error(errMsg(e)),
                    },
                  )
                }
              />
            ))}
          </div>
        )}
        {pastProposals.length > 0 && (
          <details className="rounded-lg border bg-muted/30 px-3 py-2 text-xs">
            <summary className="cursor-pointer font-medium text-muted-foreground">
              {t('learning.pastProposals', { count: pastProposals.length })}
            </summary>
            <ul className="mt-2 space-y-1.5">
              {pastProposals.slice(0, 12).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 border-t pt-1.5 first:border-0 first:pt-0">
                  <span className="truncate font-medium">{p.title}</span>
                  <div className="flex shrink-0 items-center gap-2 text-muted-foreground">
                    <Badge variant="outline" className="text-[11px]">
                      {p.status === 'applied' ? t('learning.status.applied') : t('learning.status.dismissed')}
                    </Badge>
                    <span>{fmtDateTime(p.decidedAt ?? p.createdAt, locale)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* 2. Phản hồi từ sửa nháp & từ chối duyệt */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{t('learning.feedbacksTitle')}</h2>
          <div className="flex items-center gap-1 rounded-lg border bg-muted p-0.5 text-xs">
            {(['open', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFbFilter(st)}
                className={`rounded-md px-2.5 py-1 transition-colors ${fbFilter === st ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {st === 'open' ? t('learning.filter.open') : t('learning.filter.all')}
              </button>
            ))}
          </div>
        </div>
        {d.feedbacks.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
            {t('learning.feedbacksEmpty')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {d.feedbacks.map((fb) => (
              <FeedbackCard
                key={fb.id}
                fb={fb}
                busy={fbStatusMut.isPending}
                onDismiss={() =>
                  fbStatusMut.mutate(
                    { id: fb.id, status: 'dismissed' },
                    { onError: (e) => toast.error(errMsg(e)) },
                  )
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* 3. Sức khỏe Brain OS & Kết nối MCP (30 ngày) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-2.5 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <PlugZap className="size-4 text-muted-foreground" />
              {t('learning.mcpTitle', { days: d.health.windowDays })}
            </h2>
            <Link to="/connections" className="text-xs text-tint-foreground hover:underline">
              {t('learning.openConnections')}
            </Link>
          </div>
          {d.health.connections.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('learning.mcpEmpty')}</p>
          ) : (
            <div className="divide-y text-xs">
              {d.health.connections.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span className="truncate">{c.name}</span>
                      {!c.enabled && <Badge variant="secondary">{t('learning.mcpOff')}</Badge>}
                      {c.suggestRetire && (
                        <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                          {t('learning.mcpSuggestOff')}
                        </Badge>
                      )}
                    </div>
                    <div className="text-muted-foreground">
                      {t('learning.mcpMeta', { tools: c.allowedTools, calls: c.callsInWindow, age: c.ageDays })}
                    </div>
                  </div>
                  {c.suggestRetire && (
                    <Button variant="outline" size="sm" className="h-7 shrink-0 text-xs" onClick={() => void handleDisableConn(c)}>
                      {t('learning.mcpDisableBtn')}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2.5 rounded-xl border bg-card p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <FileText className="size-4 text-muted-foreground" />
            {t('learning.hygieneTitle')}
          </h2>
          {d.health.hygieneIssues.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('learning.hygieneEmpty')}</p>
          ) : (
            <div className="divide-y text-xs">
              {d.health.hygieneIssues.slice(0, 15).map((issue, idx) => (
                <HygieneRow key={`${issue.kind}-${issue.path ?? issue.botId ?? idx}`} issue={issue} onOpenNote={onOpenNote} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function StatCard({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="rounded-xl border bg-card px-3.5 py-2.5">
      <div className="text-[11.5px] text-muted-foreground">{label}</div>
      <div className={`mt-0.5 text-xl font-semibold ${highlight ? 'text-amber-600 dark:text-amber-400' : ''}`}>{value}</div>
    </div>
  )
}

function ProposalCard({
  proposal: p,
  busy,
  onDecide,
}: {
  proposal: BotLearningProposal
  busy: boolean
  onDecide: (d: 'apply' | 'dismiss') => void
}) {
  const t = brainI18n.useT()
  const locale = useLocale()
  return (
    <div className="rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{t(KIND_LABELS[p.kind])}</Badge>
            <b className="text-sm font-semibold">{p.title}</b>
          </div>
          <div className="text-xs text-muted-foreground">
            {p.proposedBy} · {fmtDateTime(p.createdAt, locale)}
            {p.targetPath ? ` · ${p.targetPath}` : ''}
            {p.evidenceFeedbackIds.length > 0 ? ` · ${t('learning.evidenceCount', { n: p.evidenceFeedbackIds.length })}` : ''}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onDecide('dismiss')}>
            <X />
            {t('learning.dismiss')}
          </Button>
          <Button size="sm" disabled={busy} onClick={() => onDecide('apply')}>
            <Check />
            {t('learning.apply')}
          </Button>
        </div>
      </div>
      <p className="mt-2.5 text-xs leading-relaxed whitespace-pre-line text-foreground/90">{p.summary}</p>
      {p.proposedContent && (
        <pre className="mt-2.5 max-h-48 overflow-auto rounded-lg border bg-muted/40 p-2.5 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap">
          {p.proposedContent}
        </pre>
      )}
      {p.error && <p className="mt-2 text-xs text-destructive">{p.error}</p>}
    </div>
  )
}

function FeedbackCard({ fb, busy, onDismiss }: { fb: BotFeedbackEvent; busy: boolean; onDismiss: () => void }) {
  const t = brainI18n.useT()
  const locale = useLocale()
  return (
    <div className="rounded-xl border bg-card p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{t(AREA_LABELS[fb.area])}</Badge>
          <Badge variant={fb.action === 'edited' ? 'secondary' : 'destructive'}>{t(ACTION_LABELS[fb.action])}</Badge>
          {fb.botId && <span className="text-muted-foreground">· {fb.botId}</span>}
          <span className="text-muted-foreground">· {fmtDateTime(fb.createdAt, locale)}</span>
        </div>
        {fb.status === 'open' ? (
          <Button variant="ghost" size="sm" className="h-6 px-2 text-[11.5px]" disabled={busy} onClick={onDismiss}>
            {t('learning.ignoreFeedback')}
          </Button>
        ) : (
          <Badge variant="outline" className="text-[11px]">
            {fb.status === 'processed' ? t('learning.fbStatus.processed') : t('learning.fbStatus.dismissed')}
          </Badge>
        )}
      </div>
      {fb.contextSummary && <p className="mt-1.5 text-muted-foreground">{fb.contextSummary}</p>}
      <div className={`mt-2 grid gap-2 ${fb.finalText ? 'md:grid-cols-2' : ''}`}>
        <div className="rounded-lg border bg-muted/30 p-2.5">
          <div className="mb-1 text-[11px] font-medium text-muted-foreground">{t('learning.originalDraft')}</div>
          <div className="whitespace-pre-wrap">{fb.originalText}</div>
        </div>
        {fb.finalText && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5">
            <div className="mb-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">{t('learning.ownerEdited')}</div>
            <div className="whitespace-pre-wrap">{fb.finalText}</div>
          </div>
        )}
      </div>
      {fb.reason && (
        <p className="mt-2 text-muted-foreground">
          <b>{t('learning.reasonLabel')}:</b> {fb.reason}
        </p>
      )}
    </div>
  )
}

function HygieneRow({ issue, onOpenNote }: { issue: BrainHygieneIssue; onOpenNote: (folderId: string, path: string) => void }) {
  const t = brainI18n.useT()
  const canOpen = Boolean(issue.folderId && issue.path && issue.path.toLowerCase().endsWith('.md'))
  return (
    <div className="flex items-start justify-between gap-2 py-2">
      <div className="min-w-0 space-y-0.5">
        <div className="font-medium">{issue.label}</div>
        <div className="text-muted-foreground">{issue.detail}</div>
      </div>
      {canOpen && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 px-2 text-xs"
          onClick={() => onOpenNote(issue.folderId!, issue.path!)}
        >
          {t('learning.openNote')}
        </Button>
      )}
    </div>
  )
}
