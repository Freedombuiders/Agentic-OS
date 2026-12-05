import { useState } from 'react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { AlertTriangle, Check, Loader2, MessageSquare, Rocket, RotateCcw, Search, X } from 'lucide-react'
import { KANE_STEPS, type KaneJob, type KaneSettings, type KaneStage, type KaneStepState } from '@aios/shared'
import { useKaneLabels } from './labels-en'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { useScope, useScopedChannelIds } from '@/components/scope-bar'
import { useChannels } from '@/features/channels/channels-api'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { kaneI18n } from '@/i18n/kane'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { errMsg, fmtDateTime, kaneApi, kaneKeys, STAGE_ORDER, useBoard, useKaneMutation } from './kane-api'
import { Chip, scoreClass, TierChip } from './kane-ui'

const isBlocked = (j: KaneJob) => !!j.waitingFor || j.publications.some((p) => p.status === 'failed')
const FILTERS = ['review', 'blocked', 'low', 'render'] as const
type Filter = (typeof FILTERS)[number]

const STEP_KEY = { write: 'board.step.write', review: 'board.step.review', video: 'board.step.video' } as const
const stepClass = (s: KaneStepState) =>
  s === 'done' ? 'bg-ok text-ok-foreground' : s === 'doing' ? 'bg-tint text-tint-foreground' : 'bg-muted text-muted-foreground'
const stepMark = (s: KaneStepState) => (s === 'done' ? '✓' : s === 'doing' ? '…' : '·')

export function missingUrls(j: KaneJob) {
  if (j.stage !== 'published' && j.stage !== 'ranked') return []
  return j.platforms.filter((p) => { const pub = j.publications.find((x) => x.platform === p); return !pub || pub.status !== 'posted' || !pub.url })
}

function RedoDialog({ jobs, onClose }: { jobs: KaneJob[]; onClose: () => void }) {
  const t = kaneI18n.useT()
  const [msg, setMsg] = useState('')
  const redo = useKaneMutation(() => Promise.all(jobs.map((j) => kaneApi.redo(j.id, msg.trim()))), { ok: () => { setMsg(''); onClose() } })
  return (
    <Dialog open={jobs.length > 0} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent>
        <form onSubmit={(e) => { e.preventDefault(); if (msg.trim()) redo.mutate(undefined) }} className="space-y-3">
          <DialogHeader><DialogTitle>{t('board.redo.title')}</DialogTitle><DialogDescription>{t('board.redo.desc')}</DialogDescription></DialogHeader>
          <Textarea autoFocus aria-label={t('board.redo.aria')} rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t('board.redo.placeholder')} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={!msg.trim() || redo.isPending}>{redo.isPending ? <Loader2 className="animate-spin" /> : null} {t('board.redo.send')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function JobCard({ job, settings, onRedo, dragging, onDragStart, onDragEnd, selected, onSelect }: { job: KaneJob; settings: KaneSettings | undefined; onRedo: () => void; dragging: boolean; onDragStart: () => void; onDragEnd: () => void; selected: boolean; onSelect: () => void }) {
  const t = kaneI18n.useT()
  const locale = useLocale()
  const keys = [kaneKeys.board]
  const patch = useKaneMutation((stage: KaneStage) => kaneApi.patchJob(job.id, { stage }), { keys })
  const approve = useKaneMutation(() => kaneApi.approve(job.id), { keys, ok: t('board.approvedToast') })
  const publish = useKaneMutation(() => kaneApi.publish(job.id), { keys, ok: t('board.publishedToast') })
  const chData = useChannels().data
  const chName = (id: string) => job.publications.find((p) => p.channelId === id)?.channelName ?? chData?.channels.find((c) => c.channel.id === id)?.channel.name ?? id
  const posted = job.publications.filter((p) => p.status === 'posted').length
  const slot = job.publications.map((p) => p.slotAt).filter((x): x is string => !!x).sort()[0] ?? job.scheduledAt
  const missing = missingUrls(job)
  const busy = patch.isPending || approve.isPending || publish.isPending
  const total = job.score?.total
  return (
    <article draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', job.id); e.dataTransfer.effectAllowed = 'move'; onDragStart() }} onDragEnd={onDragEnd}
      className={cn('flex cursor-grab flex-col gap-2 rounded-[14px] border bg-card p-3 shadow-xs text-sm active:cursor-grabbing', dragging && 'opacity-50')}>
      <div className="flex items-start gap-2">
        <Checkbox className="mt-0.5" checked={selected} onCheckedChange={onSelect} aria-label={t('mc.selectJob', { title: job.title })} />
        <Link to={`/content/posts/${job.id}`} className="font-medium leading-snug hover:text-primary hover:underline">{job.title}</Link>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {job.channelIds.map((id) => <Chip key={id}>{chName(id)}</Chip>)}
      </div>
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <span>{t('mc.postedOf', { x: posted, y: job.publications.length || job.channelIds.length })}</span>
        {slot ? <span>{t('mc.slot', { time: fmtDateTime(slot, locale) })}</span> : null}
        {job.approval ? <Chip tone="ok">{job.approval.auto ? t('mc.approvedAuto') : t('mc.approvedBy', { by: job.approval.by })}</Chip> : null}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        {job.formatName ? <Chip>{job.formatName}</Chip> : null}
        {job.tier ? <TierChip tier={job.tier} /> : null}
        {job.ratio != null ? <Chip>x{job.ratio.toFixed(1)}</Chip> : null}
        {job.after === 'auto' ? <Chip tone="info">{t('board.autoPost')}</Chip> : null}
      </div>
      {job.stage === 'working' ? (
        <div className="flex flex-wrap gap-1 text-xs" aria-label={t('board.stepProgressAria')}>
          {KANE_STEPS.filter((k) => job.steps[k] !== 'off').map((k) => <span key={k} className={cn('rounded px-1.5 py-0.5', stepClass(job.steps[k]))}>{t(STEP_KEY[k])} {stepMark(job.steps[k])}</span>)}
        </div>
      ) : null}
      {total != null ? (
        <p className="flex items-baseline gap-1.5 text-xs text-muted-foreground">
          {t('board.score')} <b className={cn('text-base', scoreClass(total, settings?.autoMinScore))}>{total}</b>
          {job.score?.rewrites ? <span>{t('board.rewritten', { count: job.score.rewrites })}</span> : null}
          {total < (settings?.reviewMinScore ?? 0) ? <Chip tone="warn">{t('board.lowScore')}</Chip> : null}
        </p>
      ) : null}
      {job.waitingFor ? <p className="flex items-start gap-1 rounded border border-warn-border bg-warn p-1.5 text-xs text-warn-foreground"><MessageSquare className="mt-0.5 size-3 shrink-0" />{job.waitingFor}</p> : null}
      {missing.length ? <p className="flex items-start gap-1 text-xs text-warn-foreground"><AlertTriangle className="mt-0.5 size-3 shrink-0" />{t('board.missingUrl', { list: missing.join(', ') })}</p> : null}
      {job.stage === 'approved' ? <p className="text-xs text-muted-foreground">{job.scheduledAt ? t('board.autoAt', { time: fmtDateTime(job.scheduledAt, locale) }) : t('board.noSchedule')}</p> : null}
      {job.stage === 'published' ? <Milestones job={job} /> : null}
      <div className="flex flex-wrap items-center gap-1 pt-0.5">
        {job.stage === 'review' ? (
          <>
            <Button size="xs" disabled={busy} onClick={() => approve.mutate(undefined)}><Check /> {t('board.btn.approve')}</Button>
            <Button size="xs" variant="outline" disabled={busy} onClick={onRedo}><RotateCcw /> {t('board.btn.revise')}</Button>
          </>
        ) : null}
        {job.stage === 'approved' ? <Button size="xs" variant="outline" disabled={busy} onClick={() => patch.mutate('review')}><RotateCcw /> {t('mc.unapprove')}</Button> : null}
        {job.stage === 'approved' ? <Button size="xs" disabled={busy} onClick={() => publish.mutate(undefined)}><Rocket /> {t('board.btn.postNow')}</Button> : null}
        {job.stage === 'published' || job.stage === 'ranked' ? <Button size="xs" variant="outline" asChild><Link to={`/content/posts/${job.id}`}><Search /> {t('board.btn.analyze')}</Link></Button> : null}
        <Button size="xs" variant="ghost" disabled={busy} onClick={() => patch.mutate('discarded')}><X /> {t('common.discard')}</Button>
      </div>
    </article>
  )
}

export function BoardTab() {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const locale = useLocale()
  const board = useBoard()
  const [redo, setRedo] = useState<KaneJob[]>([])
  const scope = useScope()
  const scopedIds = useScopedChannelIds()
  // ?filter=review (vd nút "Lấp khung giờ trống" ở Lịch) bật sẵn bộ lọc nhanh tương ứng.
  const [params] = useSearchParams()
  const [filters, setFilters] = useState<Set<Filter>>(() => new Set(params.getAll('filter').filter((f): f is Filter => (FILTERS as readonly string[]).includes(f))))
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [drag, setDrag] = useState<KaneJob | null>(null)
  const [over, setOver] = useState<KaneStage | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const settings = board.data?.settings
  const save = useKaneMutation((b: Partial<KaneSettings>) => kaneApi.saveSettings(b), { keys: [kaneKeys.board, kaneKeys.settings] })
  const move = useKaneMutation(({ id, stage }: { id: string; stage: KaneStage }) => (stage === 'approved' ? kaneApi.approve(id) : kaneApi.patchJob(id, { stage })), { keys: [kaneKeys.board] })
  const allJobs = board.data?.jobs ?? []
  const minScore = settings?.reviewMinScore ?? 0
  const jobs = useMemo(() => allJobs.filter((j) => {
    if (scope.brandId && j.brandId !== scope.brandId) return false
    if (scopedIds && !j.channelIds.some((id) => scopedIds.has(id))) return false
    if (scope.ownerId && j.ownerId !== scope.ownerId) return false
    if (q.trim() && !j.title.toLowerCase().includes(q.trim().toLowerCase())) return false
    if (filters.has('review') && j.stage !== 'review') return false
    if (filters.has('blocked') && !isBlocked(j)) return false
    if (filters.has('low') && !(j.score && j.score.total < minScore)) return false
    if (filters.has('render') && j.steps.video !== 'doing') return false
    return true
  }), [allJobs, scope.brandId, scope.ownerId, scopedIds, q, filters, minScore])
  const chosen = jobs.filter((j) => sel.has(j.id))
  const toggleSel = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const toggleFilter = (f: Filter) => setFilters((s) => { const n = new Set(s); if (n.has(f)) n.delete(f); else n.add(f); return n })
  const bulkApprove = useKaneMutation(() => kaneApi.bulkApprove(chosen.map((j) => j.id)), { keys: [kaneKeys.board], ok: (r) => { for (const e of r.errors ?? []) toast.error(e); if (r.jobs?.length) toast.success(t('mc.bulkApproved', { count: r.jobs.length })); setSel(new Set()) } })
  const bulkDiscard = useKaneMutation(() => kaneApi.bulkDiscard(chosen.map((j) => j.id)), { keys: [kaneKeys.board], ok: () => setSel(new Set()) })

  const canDrop = (to: KaneStage) => !!drag && drag.stage !== to
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[14px] border bg-card px-4 py-2.5 text-sm shadow-xs">
        <label className="flex items-center gap-2 font-medium">
          <Switch checked={!!settings?.autoPublish} disabled={!settings || save.isPending} onCheckedChange={(v) => save.mutate({ autoPublish: v })} aria-label={t('board.autoPublishLabel')} /> {t('board.autoPublishLabel')}
        </label>
        <span className="text-xs text-muted-foreground">{settings?.autoPublish ? t('board.autoPublishOn', { score: settings.autoMinScore }) : t('board.autoPublishOff')}</span>
        <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">{t('board.postTime')}
          <Input type="time" aria-label={t('board.postTimeAria')} className="h-8 w-28" value={time ?? settings?.publishTime ?? '19:00'} onChange={(e) => setTime(e.target.value)}
            onBlur={() => { if (time && /^\d{2}:\d{2}$/.test(time) && time !== settings?.publishTime) save.mutate({ publishTime: time }); setTime(null) }} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input aria-label={t('mc.search')} placeholder={t('mc.search')} className="h-9 w-56 pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {FILTERS.map((f) => <button key={f} type="button" aria-pressed={filters.has(f)} onClick={() => toggleFilter(f)} className={cn('h-8 rounded-full border px-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring', filters.has(f) ? 'border-tint-border bg-tint text-tint-foreground' : 'text-muted-foreground hover:bg-accent')}>{t(`mc.f.${f}`)}</button>)}
      </div>
      {chosen.length ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[14px] border border-tint-border bg-tint px-3 py-2 text-sm text-tint-foreground">
          <b>{t('mc.selected', { count: chosen.length })}</b>
          <Button size="sm" disabled={bulkApprove.isPending} onClick={() => bulkApprove.mutate(undefined)}><Check /> {t('mc.bulkApprove')}</Button>
          <Button size="sm" variant="outline" onClick={() => setRedo(chosen)}><RotateCcw /> {t('mc.bulkRevise')}</Button>
          <Button size="sm" variant="outline" disabled={bulkDiscard.isPending} onClick={() => bulkDiscard.mutate(undefined)}><X /> {t('common.discard')}</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>{t('common.cancel')}</Button>
          <span className="w-full text-xs">{t('mc.approvalNote')}</span>
        </div>
      ) : null}
      {board.isError ? <p className="text-sm text-destructive">{t('board.loadError', { msg: errMsg(board.error, locale) })}</p> : null}
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-3">
        {board.isLoading ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-64 w-64 shrink-0" />) : STAGE_ORDER.map((st) => {
          const col = jobs.filter((j) => j.stage === st)
          const drop = over === st && canDrop(st)
          return (
            <section key={st} aria-label={labels.stage[st]}
              onDragOver={(e) => { if (canDrop(st)) { e.preventDefault(); setOver(st) } }} onDragLeave={() => setOver((o) => (o === st ? null : o))}
              onDrop={(e) => { e.preventDefault(); if (drag && canDrop(st)) move.mutate({ id: drag.id, stage: st }); setDrag(null); setOver(null) }}
              className={cn('flex w-64 shrink-0 flex-col gap-2 rounded-[14px] bg-inner p-2 xl:w-72', drop && 'ring-2 ring-primary')}>
              <header className="flex items-center justify-between px-1 text-sm"><h3 className="font-semibold">{labels.stage[st]}</h3><span className="text-xs text-muted-foreground">{col.length}</span></header>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain">
                {col.length === 0 ? <p className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">{st === 'working' ? t('board.emptyWorking') : t('board.emptyCol')}</p> : col.map((j) => (
                  <JobCard key={j.id} job={j} settings={settings} onRedo={() => setRedo([j])} dragging={drag?.id === j.id} selected={sel.has(j.id)} onSelect={() => toggleSel(j.id)} onDragStart={() => setDrag(j)} onDragEnd={() => { setDrag(null); setOver(null) }} />
                ))}
              </div>
            </section>
          )
        })}
        {drag ? (
          <section aria-label={t('mc.dropDiscard')} onDragOver={(e) => { e.preventDefault(); setOver('discarded') }} onDragLeave={() => setOver((o) => (o === 'discarded' ? null : o))}
            onDrop={(e) => { e.preventDefault(); if (drag) move.mutate({ id: drag.id, stage: 'discarded' }); setDrag(null); setOver(null) }}
            className={cn('flex w-40 shrink-0 items-center justify-center rounded-[14px] border-2 border-dashed p-2 text-sm text-muted-foreground', over === 'discarded' && 'border-destructive text-destructive')}>
            <X className="mr-1 size-4" /> {t('mc.dropDiscard')}
          </section>
        ) : null}
      </div>
      <RedoDialog jobs={redo} onClose={() => setRedo([])} />
    </div>
  )
}

const MILES = [{ key: 'h24', hours: 24, label: '24h' }, { key: 'h72', hours: 72, label: '72h' }, { key: 'd7', hours: 168, label: '7d' }] as const

/** Trạng thái từng mốc số đo của bài đã đăng: có số / đang chờ tới mốc / đã nhắc bot (không phân biệt được thì coi là chờ). */
function Milestones({ job }: { job: KaneJob }) {
  const t = kaneI18n.useT()
  const posted = job.publications.filter((p) => p.status === 'posted' && p.postedAt)
  if (!posted.length) return null
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground" title={t('board.milestonesTitle')}>
      {MILES.map((m) => {
        const have = posted.every((p) => p.metrics[m.key] !== null)
        const due = posted.every((p) => Date.now() - Date.parse(p.postedAt!) >= m.hours * 3_600_000)
        return <span key={m.key} className={have ? 'text-foreground' : undefined}>{m.label}: {have ? t('board.ms.have') : due ? t('board.ms.asked') : t('board.ms.waiting')}</span>
      })}
    </p>
  )
}
