import { useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Loader2, MessageSquare, Rocket, RotateCcw, Search, X } from 'lucide-react'
import { KANE_STEPS, type KaneJob, type KaneSettings, type KaneStage, type KaneStepState } from '@aios/shared'
import { useKaneLabels } from './labels-en'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { kaneI18n } from '@/i18n/kane'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { errMsg, fmtDateTime, kaneApi, kaneKeys, STAGE_ORDER, useBoard, useKaneMutation } from './kane-api'
import { Chip, PlatformDots, scoreClass, TierChip } from './kane-ui'

const STEP_KEY = { write: 'board.step.write', review: 'board.step.review', video: 'board.step.video' } as const
const stepClass = (s: KaneStepState) =>
  s === 'done' ? 'bg-ok text-ok-foreground' : s === 'doing' ? 'bg-tint text-tint-foreground' : 'bg-muted text-muted-foreground'
const stepMark = (s: KaneStepState) => (s === 'done' ? '✓' : s === 'doing' ? '…' : '·')

export function missingUrls(j: KaneJob) {
  if (j.stage !== 'published' && j.stage !== 'ranked') return []
  return j.platforms.filter((p) => { const pub = j.publications.find((x) => x.platform === p); return !pub || pub.status !== 'posted' || !pub.url })
}

function RedoDialog({ job, onClose }: { job: KaneJob | null; onClose: () => void }) {
  const t = kaneI18n.useT()
  const [msg, setMsg] = useState('')
  const redo = useKaneMutation(() => kaneApi.redo((job as KaneJob).id, msg.trim()), { ok: () => { setMsg(''); onClose() } })
  return (
    <Dialog open={!!job} onOpenChange={(o) => { if (!o) onClose() }}>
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

function JobCard({ job, settings, onRedo, dragging, onDragStart, onDragEnd }: { job: KaneJob; settings: KaneSettings | undefined; onRedo: () => void; dragging: boolean; onDragStart: () => void; onDragEnd: () => void }) {
  const t = kaneI18n.useT()
  const locale = useLocale()
  const keys = [kaneKeys.board]
  const patch = useKaneMutation((stage: KaneStage) => kaneApi.patchJob(job.id, { stage }), { keys })
  const approve = useKaneMutation(() => kaneApi.approve(job.id), { keys, ok: t('board.approvedToast') })
  const publish = useKaneMutation(() => kaneApi.publish(job.id), { keys, ok: t('board.publishedToast') })
  const idx = STAGE_ORDER.indexOf(job.stage)
  const missing = missingUrls(job)
  const busy = patch.isPending || approve.isPending || publish.isPending
  const total = job.score?.total
  return (
    <article draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', job.id); e.dataTransfer.effectAllowed = 'move'; onDragStart() }} onDragEnd={onDragEnd}
      className={cn('flex cursor-grab flex-col gap-2 rounded-[14px] border bg-card p-3 shadow-xs text-sm active:cursor-grabbing', dragging && 'opacity-50')}>
      <Link to={`/content/posts/${job.id}`} className="font-medium leading-snug hover:text-primary hover:underline">{job.title}</Link>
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
      <PlatformDots platforms={job.platforms} />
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
        {job.stage === 'approved' ? <Button size="xs" disabled={busy} onClick={() => publish.mutate(undefined)}><Rocket /> {t('board.btn.postNow')}</Button> : null}
        {job.stage === 'published' || job.stage === 'ranked' ? <Button size="xs" variant="outline" asChild><Link to={`/content/posts/${job.id}`}><Search /> {t('board.btn.analyze')}</Link></Button> : null}
        <Button size="xs" variant="ghost" disabled={busy} onClick={() => patch.mutate('discarded')}><X /> {t('common.discard')}</Button>
        <span className="ml-auto flex">
          <Button size="icon-xs" variant="ghost" aria-label={t('board.movePrevAria')} disabled={busy || idx <= 0} onClick={() => patch.mutate(STAGE_ORDER[idx - 1])}><ArrowLeft /></Button>
          <Button size="icon-xs" variant="ghost" aria-label={t('board.moveNextAria')} disabled={busy || idx >= STAGE_ORDER.length - 1} onClick={() => patch.mutate(STAGE_ORDER[idx + 1])}><ArrowRight /></Button>
        </span>
      </div>
    </article>
  )
}

export function BoardTab() {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const locale = useLocale()
  const board = useBoard()
  const [redo, setRedo] = useState<KaneJob | null>(null)
  const [drag, setDrag] = useState<KaneJob | null>(null)
  const [over, setOver] = useState<KaneStage | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const settings = board.data?.settings
  const save = useKaneMutation((b: Partial<KaneSettings>) => kaneApi.saveSettings(b), { keys: [kaneKeys.board, kaneKeys.settings] })
  const move = useKaneMutation(({ id, stage }: { id: string; stage: KaneStage }) => kaneApi.patchJob(id, { stage }), { keys: [kaneKeys.board] })
  const jobs = board.data?.jobs ?? []

  const canDrop = (to: KaneStage) => !!drag && Math.abs(STAGE_ORDER.indexOf(to) - STAGE_ORDER.indexOf(drag.stage)) === 1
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
                  <JobCard key={j.id} job={j} settings={settings} onRedo={() => setRedo(j)} dragging={drag?.id === j.id} onDragStart={() => setDrag(j)} onDragEnd={() => { setDrag(null); setOver(null) }} />
                ))}
              </div>
            </section>
          )
        })}
      </div>
      <RedoDialog job={redo} onClose={() => setRedo(null)} />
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
