import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronDown, Loader2, Play } from 'lucide-react'
import type { AuditDimension, ContentAudit } from '@aios/shared'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { auditI18n } from '@/i18n/audit'
import { useLocale } from '@/lib/i18n'
import { fmtAgo, useAudit, useAuditOverview, useRunAudit, useTagAll } from './audit-api'
import { DetailCard } from './detail-card'
import { ExecutionCard } from './execution-card'
import { FormulaCard } from './formula-card'
import { PerformanceCard } from './performance-card'

const msg = (e: unknown, fb: string) => (e instanceof Error ? e.message : fb)

function Body({ audit, onRetry }: { audit: ContentAudit; onRetry: () => void }) {
  const t = auditI18n.useT()
  const [dimension, setDimension] = useState<AuditDimension>('topic')
  const [sel, setSel] = useState<Record<string, string>>({})
  const buckets = audit.buckets[dimension] ?? []
  const key = sel[dimension] && buckets.some((b) => b.key === sel[dimension]) ? sel[dimension] : (buckets.find((b) => b.verdict !== 'thin') ?? buckets[0])?.key ?? null
  if (audit.status === 'error') return (
    <div className="rounded-[14px] border border-destructive/40 bg-card p-6 text-sm shadow-xs" role="alert">
      <p className="font-semibold text-destructive">{t('error')}</p>
      {audit.error && <p className="mt-1 text-muted-foreground">{audit.error}</p>}
      <Button className="mt-3" onClick={onRetry}>{t('retry')}</Button>
    </div>
  )
  if (audit.status !== 'done') return (
    <div className="space-y-3" role="status">
      <p className="flex items-center gap-2 text-sm font-medium text-primary"><Loader2 className="size-4 animate-spin" aria-hidden />{t('writing')}</p>
      <div className="grid gap-3 lg:grid-cols-2"><Skeleton className="h-72 rounded-[14px]" /><Skeleton className="h-72 rounded-[14px]" /></div>
    </div>
  )
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <PerformanceCard dimension={dimension} onDimension={setDimension} buckets={buckets} selected={key} onSelect={(k) => setSel((s) => ({ ...s, [dimension]: k }))} />
        <DetailCard audit={audit} dimension={dimension} bucket={buckets.find((b) => b.key === key)} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <FormulaCard key={audit.id} audit={audit} />
        <ExecutionCard audit={audit} />
      </div>
    </div>
  )
}

export function AuditSection() {
  const t = auditI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const [scope, setScope] = useState('mine')
  const [pickedId, setPickedId] = useState<string | null>(null)
  const overview = useAuditOverview(scope)
  const activeId = pickedId ?? overview.data?.latest?.id ?? null
  const auditQ = useAudit(activeId)
  const run = useRunAudit()
  const tagAll = useTagAll()
  const audit = auditQ.data ?? (overview.data?.latest?.id === activeId ? overview.data?.latest : undefined) ?? undefined
  const status = audit?.status
  useEffect(() => { if (status === 'done' || status === 'error') void qc.invalidateQueries({ queryKey: ['audit', 'overview'] }) }, [status, qc])
  useEffect(() => { setPickedId(null) }, [scope])

  const start = () => run.mutate({ scope }, { onSuccess: (a) => setPickedId(a.id), onError: (e) => toast.error(msg(e, t('failed'))) })
  const o = overview.data
  const cov = o?.coverage
  const channel = o?.channels.find((c) => c.id === scope)
  const ago = (iso: string) => fmtAgo(iso, locale, t('ago.now'))

  return (
    <section className="space-y-3" aria-labelledby="audit-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="audit-title" className="text-xl font-bold">{t('title')}</h2>
          <p className="text-sm text-muted-foreground">{t('subtitle', { n: audit?.basis.limit ?? 50 })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {o && o.channels.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger aria-label={t('scope.aria')} className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm font-medium outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-ring">
                {channel && <ChannelAvatar c={channel} />}{channel ? channel.name : scope === 'all' ? t('scope.all') : t('scope.mine')}<ChevronDown className="size-3.5" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setScope('mine')}>{t('scope.mine')}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setScope('all')}>{t('scope.all')}</DropdownMenuItem>
                {o.channels.map((c) => <DropdownMenuItem key={c.id} onSelect={() => setScope(c.id)}><ChannelAvatar c={c} />{c.name}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {audit && o && o.history.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger aria-label={t('history')} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-ring">
                {t('generated', { when: ago(audit.createdAt) })}<ChevronDown className="size-3.5" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {o.history.map((h) => <DropdownMenuItem key={h.id} onSelect={() => setPickedId(h.id)}>{t('historyItem', { when: ago(h.createdAt), n: h.posts })}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button onClick={start} disabled={run.isPending || status === 'computing' || status === 'writing'}>
            {run.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4" aria-hidden />}{run.isPending ? t('running') : t('run')}
          </Button>
        </div>
      </div>

      {cov && cov.pendingTagging > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border bg-inner px-4 py-2.5 text-sm">
          <span>{t('coverage', { tagged: cov.tagged, posts: cov.posts, pending: cov.pendingTagging })}</span>
          <Button size="sm" variant="outline" disabled={tagAll.isPending}
            onClick={() => tagAll.mutate(scope, { onSuccess: () => toast.success(t('tagStarted')), onError: (e) => toast.error(msg(e, t('failed'))) })}>{t('tagAll')}</Button>
        </div>
      )}

      {overview.isLoading || (activeId && !audit && auditQ.isLoading) ? <Skeleton className="h-72 rounded-[14px]" />
        : overview.isError ? <p className="text-sm text-destructive">{t('loadError', { msg: msg(overview.error, t('failed')) })}</p>
        : !audit ? (
          <div className="rounded-[14px] border bg-card p-8 text-center shadow-xs">
            <p className="font-semibold">{t('empty.title')}</p>
            <p className="mx-auto mt-1 max-w-xl text-sm text-muted-foreground">{t('empty.desc')}</p>
            <Button className="mt-4" onClick={start} disabled={run.isPending}><Play className="size-4" aria-hidden />{t('run')}</Button>
          </div>
        ) : <Body audit={audit} onRetry={start} />}
    </section>
  )
}

function ChannelAvatar({ c }: { c: { name: string; avatarUrl: string | null } }) {
  return <Avatar className="size-5"><AvatarImage src={c.avatarUrl ?? undefined} alt="" /><AvatarFallback className="text-[9px]">{c.name.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>
}
