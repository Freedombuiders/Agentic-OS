// Lịch sử chạy AI của agent ngoài: danh sách lượt (mới nhất trước) và chi tiết một lượt (tin đã đọc, công cụ đã gọi
// với đầu vào/kết quả, câu trả lời, lý do, việc đã làm, token, lỗi). Tự tải lại mỗi 15 giây.
import { useState } from 'react'
import { Link } from 'react-router'
import { ExternalLink, ShieldAlert } from 'lucide-react'
import type { CareAgentRun } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { careAgentsI18n } from '@/i18n/care-agents'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useAgentRun, useAgentRuns } from './care-api'

const ALL = '__all__'
const ACTIONS = ['reply', 'template', 'email', 'handoff', 'skip', 'error'] as const
const ACTION_CLASS: Record<string, string> = {
  reply: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  template: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  email: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
  handoff: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  skip: 'bg-muted text-muted-foreground',
  error: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
}

function ActionBadge({ run }: { run: Pick<CareAgentRun, 'action' | 'blocked'> }) {
  const t = careAgentsI18n.useT()
  const key = (ACTIONS as readonly string[]).includes(run.action) ? run.action : 'error'
  return (
    <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium', ACTION_CLASS[key])}>
      {run.blocked ? <ShieldAlert className="size-3" /> : null}
      {run.blocked ? t('runs.blocked') : t(`runs.action.${key}` as 'runs.action.reply')}
    </span>
  )
}

export function AgentRunsTab({ agentId }: { agentId: string }) {
  const t = careAgentsI18n.useT()
  const locale = useLocale()
  const [action, setAction] = useState(ALL)
  const [kind, setKind] = useState(ALL)
  const q = useAgentRuns(agentId, { action: action === ALL ? undefined : action, kind: kind === ALL ? undefined : kind })
  const runs = q.data?.pages.flatMap((p) => p.runs) ?? []
  const [sel, setSel] = useState<number | null>(null)
  const fmt = (iso: string) => new Date(iso).toLocaleString(intlLocale(locale), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  return (
    <div className="space-y-3 pt-2">
      <p className="text-sm text-muted-foreground">{t('runs.hint')}</p>
      <div className="flex flex-wrap gap-2">
        <Select value={action} onValueChange={setAction}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('runs.allActions')}</SelectItem>
            {ACTIONS.map((a) => <SelectItem key={a} value={a}>{t(`runs.action.${a}` as 'runs.action.reply')}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={kind} onValueChange={setKind}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('runs.allKinds')}</SelectItem>
            <SelectItem value="live">{t('runs.live')}</SelectItem>
            <SelectItem value="simulate">{t('runs.simulate')}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-4 @min-[42rem]:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="space-y-1">
          {!q.isLoading && runs.length === 0 ? <p className="text-sm text-muted-foreground">{t('runs.empty')}</p> : null}
          {runs.map((r) => (
            <button
              key={r.id} type="button" onClick={() => setSel(r.id)}
              className={cn('w-full space-y-1 rounded-md border px-2.5 py-2 text-left text-sm hover:bg-muted', sel === r.id && 'border-primary bg-muted')}
            >
              <div className="flex items-center gap-2">
                <ActionBadge run={r} />
                <span className="truncate font-medium">{r.kind === 'simulate' ? t('runs.simulate') : r.customerName ?? `#${r.conversationId}`}</span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">{fmt(r.createdAt)}</span>
              </div>
              <p className="line-clamp-2 text-xs text-muted-foreground">{r.error ?? r.replyText ?? r.reason}</p>
            </button>
          ))}
          {q.hasNextPage ? <Button size="sm" variant="outline" className="w-full" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{t('runs.more')}</Button> : null}
        </div>
        {sel !== null ? <RunDetail agentId={agentId} runId={sel} /> : <p className="text-sm text-muted-foreground">{runs.length ? t('runs.pick') : null}</p>}
      </div>
    </div>
  )
}

const pretty = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2))

function RunDetail({ agentId, runId }: { agentId: string; runId: number }) {
  const t = careAgentsI18n.useT()
  const q = useAgentRun(agentId, runId)
  const r = q.data?.run
  if (!r) return <p className="text-sm text-muted-foreground">…</p>
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="grid gap-1 sm:grid-cols-[7rem_minmax(0,1fr)]"><span className="text-xs font-medium text-muted-foreground">{label}</span><div className="min-w-0 text-sm">{children}</div></div>
  )
  return (
    <div className="min-w-0 space-y-4 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <ActionBadge run={r} />
        <Badge variant="outline">{r.kind === 'simulate' ? t('runs.simulate') : t('runs.live')}</Badge>
        {r.model ? <Badge variant="secondary" className="font-mono text-[11px]">{r.model}</Badge> : null}
        <span className="text-xs text-muted-foreground">{(r.durationMs / 1000).toFixed(1)}s</span>
        {r.usage ? <span className="text-xs text-muted-foreground">{t('runs.tokens', { in: (r.usage.inputTokens ?? 0).toLocaleString(), out: (r.usage.outputTokens ?? 0).toLocaleString() })}</span> : null}
        {r.conversationId ? (
          <Button variant="link" size="sm" className="ml-auto h-auto p-0" asChild>
            <Link to={`/care?c=${r.conversationId}`}><ExternalLink />{t('runs.openChat')}</Link>
          </Button>
        ) : null}
      </div>
      {r.error ? <Row label={t('runs.error')}><p className="whitespace-pre-wrap text-destructive">{r.error}</p></Row> : null}
      {r.replyText ? <Row label={t('runs.answer')}><p className="whitespace-pre-wrap rounded bg-muted/60 p-2">{r.replyText}</p></Row> : null}
      {r.template ? <Row label={t('runs.template')}><code>/{r.template.shortcut}</code> {r.template.images ? t('runs.templateImages', { n: r.template.images }) : null}</Row> : null}
      {r.blocked ? <Row label={t('runs.blocked')}>{r.blocked.label}: “{r.blocked.match}” ({r.blocked.via})</Row> : null}
      <Row label={t('runs.reason')}><p className="whitespace-pre-wrap">{r.reason || '-'}</p></Row>
      {r.outcome ? <Row label={t('runs.did')}>{r.outcome}</Row> : null}
      <Row label={t('runs.read')}>
        <div className="space-y-1">
          {(r.input ?? []).map((m, i) => (
            <p key={i} className={cn('w-fit max-w-full whitespace-pre-wrap rounded px-2 py-1 text-[13px]', m.from === 'customer' ? 'bg-muted' : 'ml-auto bg-primary/10')}>{m.text}</p>
          ))}
        </div>
      </Row>
      <Row label={t('runs.steps')}>
        <ol className="space-y-2">
          {(r.steps ?? []).map((s, i) => (
            <li key={i} className="rounded border">
              <details>
                <summary className="cursor-pointer px-2 py-1 font-mono text-xs">{i + 1}. {s.tool} <span className="text-muted-foreground">{s.input ? pretty(s.input).replace(/\s+/g, ' ').slice(0, 90) : ''}</span></summary>
                <div className="space-y-2 border-t p-2">
                  <div><p className="text-xs font-medium text-muted-foreground">{t('runs.input')}</p><pre className="max-h-48 overflow-auto rounded bg-muted p-2 text-xs leading-5 whitespace-pre-wrap">{pretty(s.input)}</pre></div>
                  {s.output !== undefined ? <div><p className="text-xs font-medium text-muted-foreground">{t('runs.output')}</p><pre className="max-h-72 overflow-auto rounded bg-muted p-2 text-xs leading-5 whitespace-pre-wrap">{pretty(s.output)}</pre></div> : null}
                </div>
              </details>
            </li>
          ))}
        </ol>
      </Row>
    </div>
  )
}
