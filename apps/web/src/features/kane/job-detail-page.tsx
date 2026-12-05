import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ExternalLink, Film, Loader2, MessageSquare, RotateCw, Save, Shuffle, Upload } from 'lucide-react'
import { KANE_PLATFORM_LABELS, KANE_SCORE_DRIVERS, KANE_TIERS, KANE_TIER_LABELS, type KaneJob, type KanePublication, type KanePublicationInput, type KaneTier } from '@aios/shared'
import { useKaneLabels } from './labels-en'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useChannels } from '@/features/channels/channels-api'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { PlatformIcon } from '@/components/social-icons'
import { NoteMarkdown } from '@/features/brain/note-markdown'
import { kaneI18n } from '@/i18n/kane'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { errMsg, fmtDateTime, fmtNum, kaneApi, kaneKeys, TIER_CLASS, uploadFootage, useJob, useJobBundle, useKaneMutation, useStudioJob } from './kane-api'
import { Chip, EmptyState, TierChip } from './kane-ui'

const EMPTY_IDS: ReadonlySet<string> = new Set()
const noop = () => {}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <Card className="rounded-[14px] shadow-xs"><CardContent className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{title}</h2>{aside}</div>
      {children}
    </CardContent></Card>
  )
}

const PUB_STATUS_KEY = {
  pending: 'job.pub.pending',
  posted: 'job.pub.posted',
  failed: 'job.pub.failed',
  skipped: 'job.pub.skipped',
} as const
const FIELD_KEY = { h24: 'job.milestone.h24', h72: 'job.milestone.h72', d7: 'job.milestone.d7' } as const
const toLocalInput = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); return Number.isNaN(+d) ? '' : new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

function MetricInput({ job, pub, field }: { job: KaneJob; pub: KanePublication; field: 'h24' | 'h72' | 'd7' }) {
  const t = kaneI18n.useT()
  const [v, setV] = useState<string | null>(null)
  const value = pub.metrics[field]
  const save = useKaneMutation((n: number | null) => kaneApi.setChannel(job.id, pub.channelId, { metrics: { [field]: n } }), { keys: [kaneKeys.job(job.id), kaneKeys.board], ok: () => setV(null) })
  return (
    <Input inputMode="numeric" aria-label={`${pub.channelName ?? pub.channelId} ${t(FIELD_KEY[field])}`} className="h-8 w-20 text-right" disabled={save.isPending}
      value={v ?? (value == null ? '' : String(value))} onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v === null) return; const txt = v.replace(/\D/g, ''); const n = txt === '' ? null : Number(txt); if (n !== value) save.mutate(n); else setV(null) }} />
  )
}

function ChannelRow({ job, pub }: { job: KaneJob; pub: KanePublication }) {
  const t = kaneI18n.useT()
  const [f, setF] = useState<{ hook?: string; caption?: string; slot?: string; url?: string }>({})
  const keys = [kaneKeys.job(job.id), kaneKeys.board]
  const save = useKaneMutation((b: KanePublicationInput) => kaneApi.setChannel(job.id, pub.channelId, b), { keys, ok: () => setF({}) })
  const hook = f.hook ?? pub.hook
  const caption = f.caption ?? pub.caption
  const slot = f.slot ?? toLocalInput(pub.slotAt)
  const url = f.url ?? pub.url ?? ''
  const textDirty = hook !== pub.hook || caption !== pub.caption || slot !== toLocalInput(pub.slotAt)
  const urlDirty = url !== (pub.url ?? '')
  return (
    <li className="space-y-2 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 font-medium"><PlatformIcon platform={pub.platform} colored className="size-4" />{pub.channelName ?? pub.channelId}<span className="text-xs font-normal text-muted-foreground">{KANE_PLATFORM_LABELS[pub.platform]}</span></span>
        <Chip tone={pub.status === 'posted' ? 'ok' : pub.status === 'failed' ? 'warn' : 'muted'}>{t(PUB_STATUS_KEY[pub.status])}</Chip>
        {pub.tier ? <TierChip tier={pub.tier} /> : null}
        {pub.ratio != null ? <Chip>{t('mc.vsBaseline', { ratio: pub.ratio.toFixed(1) })}</Chip> : null}
        {pub.url ? <Chip tone={pub.auto ? 'info' : 'muted'}>{pub.auto ? t('job.pub.auto') : t('job.pub.pasted')}</Chip> : null}
        {pub.url ? <Button size="icon-xs" variant="ghost" asChild><a href={pub.url} target="_blank" rel="noreferrer" aria-label={t('job.pub.openAria', { platform: pub.channelName ?? '' })}><ExternalLink /></a></Button> : null}
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          {(['h24', 'h72', 'd7'] as const).map((k) => <label key={k} className="flex items-center gap-1">{k === 'h24' ? '24h' : k === 'h72' ? '72h' : '7d'}<MetricInput job={job} pub={pub} field={k} /></label>)}
        </span>
      </div>
      <div className="grid gap-2 lg:grid-cols-[1fr_1.5fr_11rem]">
        <Input aria-label={t('mc.hook')} placeholder={t('mc.hook')} value={hook} onChange={(e) => setF((x) => ({ ...x, hook: e.target.value }))} />
        <Input aria-label={t('mc.caption')} placeholder={t('mc.caption')} value={caption} onChange={(e) => setF((x) => ({ ...x, caption: e.target.value }))} />
        <Input type="datetime-local" aria-label={t('mc.slotLabel')} value={slot} onChange={(e) => setF((x) => ({ ...x, slot: e.target.value }))} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="xs" disabled={!textDirty || save.isPending} onClick={() => save.mutate({ hook, caption, slotAt: slot ? new Date(slot).toISOString() : null })}>{save.isPending ? <Loader2 className="animate-spin" /> : <Save />} {t('common.save')}</Button>
        {job.approval && textDirty ? <span className="text-xs text-warn-foreground">{t('mc.editWarn')}</span> : null}
        {pub.status !== 'skipped' ? (
          <>
            <Input aria-label={t('job.pub.urlAria', { platform: pub.channelName ?? '' })} placeholder={t('job.pub.urlPlaceholder')} className="h-8 min-w-48 flex-1" value={url} onChange={(e) => setF((x) => ({ ...x, url: e.target.value }))} />
            <Button size="xs" variant="outline" disabled={!urlDirty || save.isPending} onClick={() => save.mutate({ url: url.trim() || null, status: url.trim() ? 'posted' : 'pending' })}>{t('mc.saveUrl')}</Button>
          </>
        ) : null}
        {pub.status === 'failed' ? <Button size="xs" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ status: 'pending', error: null })}><RotateCw /> {t('mc.retry')}</Button> : null}
        {pub.error ? <p className="w-full text-xs text-destructive">{pub.error}</p> : null}
      </div>
    </li>
  )
}

function StepStrip({ job }: { job: KaneJob }) {
  const t = kaneI18n.useT()
  const posted = job.publications.some((p) => p.status === 'posted')
  const stages = ['working', 'review', 'approved', 'published', 'ranked']
  const reached = (st: string) => stages.indexOf(job.stage) >= stages.indexOf(st)
  const steps: Array<[string, boolean]> = [
    ['brief', true], ['sources', !!job.bundleAt], ['script', !!job.script.trim()], ['video', job.steps.video === 'done' || !!job.assetUrl],
    ['versions', job.publications.length > 0], ['approval', !!job.approval], ['publish', posted], ['results', reached('ranked') || job.publications.some((p) => p.metrics.h24 != null)],
  ]
  return (
    <ol className="flex flex-wrap items-center gap-1.5" aria-label={t('mc.steps.aria')}>
      {steps.map(([k, done], i) => (
        <li key={k} className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs', done ? 'border-transparent bg-ok text-ok-foreground' : 'text-muted-foreground')}>
          <span className="font-semibold">{done ? '✓' : i + 1}</span>{t(`mc.step.${k}` as 'mc.step.brief')}
        </li>
      ))}
    </ol>
  )
}

function ApprovalBox({ job }: { job: KaneJob }) {
  const t = kaneI18n.useT()
  const locale = useLocale()
  const keys = [kaneKeys.job(job.id), kaneKeys.board]
  const approve = useKaneMutation(() => kaneApi.approve(job.id), { keys, ok: t('board.approvedToast') })
  const unapprove = useKaneMutation(() => kaneApi.patchJob(job.id, { stage: 'review' }), { keys })
  return (
    <Section title={t('mc.approval.title')}>
      {job.approval ? (
        <p className="text-sm">{t(job.approval.auto ? 'mc.approval.auto' : 'mc.approval.by', { by: job.approval.by, time: fmtDateTime(job.approval.at, locale) })}</p>
      ) : <p className="text-sm text-muted-foreground">{t('mc.approval.none')}</p>}
      <p className="text-xs text-muted-foreground">{t('mc.approvalNote')}</p>
      <div className="flex gap-2">
        {job.stage === 'review' ? <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate(undefined)}>{t('board.btn.approve')}</Button> : null}
        {job.stage === 'approved' ? <Button size="sm" variant="outline" disabled={unapprove.isPending} onClick={() => unapprove.mutate(undefined)}>{t('mc.unapprove')}</Button> : null}
      </div>
    </Section>
  )
}

function BundleCard({ job }: { job: KaneJob }) {
  const t = kaneI18n.useT()
  const locale = useLocale()
  const [raw, setRaw] = useState(false)
  const q = useJobBundle(job.id, !!job.bundleAt)
  const b = q.data
  return (
    <Section title={t('mc.bundle.title')}>
      {!job.bundleAt ? <p className="text-sm text-muted-foreground">{t('mc.bundle.none')}</p> : q.isLoading ? <Skeleton className="h-20" /> : !b ? <p className="text-sm text-destructive">{q.error ? errMsg(q.error, locale) : t('mc.bundle.none')}</p> : (
        <div className="space-y-2 text-sm">
          <dl className="grid grid-cols-[6.5rem_1fr] gap-y-1 rounded-[10px] bg-inner p-3">
            <dt className="text-muted-foreground">{t('mc.brand')}</dt><dd>{b.brand?.name ?? '—'}</dd>
            <dt className="text-muted-foreground">{t('mc.channels')}</dt><dd>{b.channels.map((c) => c.name).join(', ') || '—'}</dd>
            <dt className="text-muted-foreground">{t('mc.bundle.lessons')}</dt><dd>{b.lessons.verified.length + b.lessons.recipes.length + b.lessons.hypotheses.length}</dd>
            <dt className="text-muted-foreground">{t('ideas.dlg.format')}</dt><dd>{b.format?.name ?? '—'}</dd>
            <dt className="text-muted-foreground">{t('mc.bundle.task')}</dt><dd>{b.task.title}</dd>
            <dt className="text-muted-foreground">{t('mc.bundle.frozen')}</dt><dd>{fmtDateTime(b.frozenAt, locale)}</dd>
          </dl>
          {b.warnings.length ? <ul className="list-disc space-y-0.5 rounded-[10px] border border-warn-border bg-warn p-2 pl-6 text-xs text-warn-foreground">{b.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul> : null}
          <Button size="xs" variant="ghost" onClick={() => setRaw((x) => !x)}>{raw ? t('mc.bundle.hideRaw') : t('mc.bundle.showRaw')}</Button>
          {raw ? <pre className="max-h-96 overflow-auto rounded-[10px] bg-inner p-2 text-xs">{JSON.stringify(b, null, 2)}</pre> : null}
        </div>
      )}
    </Section>
  )
}

function RemixButton({ job }: { job: KaneJob }) {
  const t = kaneI18n.useT()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [pick, setPick] = useState<Set<string>>(new Set())
  const [note, setNote] = useState('')
  const chData = useChannels().data
  const options = (chData?.channels ?? []).filter((c) => c.brandId === job.brandId && !job.channelIds.includes(c.channel.id))
  const remix = useKaneMutation(() => kaneApi.remix(job.id, { channelIds: [...pick], note }), {
    keys: [['kane', 'ideas']],
    ok: (r) => { toast.success(t('mc.remix.done', { count: r.length }), { action: { label: t('mc.remix.open'), onClick: () => navigate('/content/ideas') } }); setOpen(false); setPick(new Set()); setNote('') },
  })
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Shuffle /> {t('mc.remix.btn')}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('mc.remix.title')}</DialogTitle><DialogDescription>{t('mc.remix.desc')}</DialogDescription></DialogHeader>
          <div className="space-y-1.5">
            {options.length === 0 ? <p className="text-sm text-muted-foreground">{t('mc.remix.noOther')}</p> : options.map((c) => (
              <label key={c.channel.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={pick.has(c.channel.id)} onCheckedChange={() => setPick((s) => { const n = new Set(s); if (n.has(c.channel.id)) n.delete(c.channel.id); else n.add(c.channel.id); return n })} />
                <PlatformIcon platform={c.channel.platform} colored className="size-3.5" />{c.channel.name}
              </label>
            ))}
          </div>
          <Input aria-label={t('mc.remix.note')} placeholder={t('mc.remix.note')} value={note} onChange={(e) => setNote(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={pick.size === 0 || remix.isPending} onClick={() => remix.mutate(undefined)}>{remix.isPending ? <Loader2 className="animate-spin" /> : null} {t('mc.remix.go')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function VideoCard({ job }: { job: KaneJob }) {
  const t = kaneI18n.useT()
  const locale = useLocale()
  const sj = useStudioJob(job.studioJobId).data
  const file = useRef<HTMLInputElement>(null)
  const [pct, setPct] = useState<number | null>(null)
  const keys = [kaneKeys.job(job.id), kaneKeys.board, ['kane', 'studio-job', job.studioJobId]]
  const build = useKaneMutation(() => kaneApi.startVideo(job.id), { keys, ok: t('job.video.started') })
  const footage = job.videoMode === 'self-shot' || job.videoMode === 'ghost'
  const qc = useQueryClient()
  const onFile = async (f: File | undefined) => {
    if (!f) return
    setPct(0)
    try {
      await uploadFootage(job.id, f, setPct)
      toast.success(t('job.video.uploaded'))
      for (const k of keys) await qc.invalidateQueries({ queryKey: k })
    } catch (e) {
      toast.error(errMsg(e, locale))
    } finally {
      setPct(null)
      if (file.current) file.current.value = ''
    }
  }
  return (
    <Section title={t('job.section.video')} aside={<Film className="size-4 text-muted-foreground" />}>
      {sj ? (
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone={sj.status === 'done' ? 'ok' : sj.status === 'error' ? 'warn' : 'info'}>{sj.status}</Chip>
            <Chip>{sj.kind}</Chip>
            <span className="text-xs text-muted-foreground">{sj.templateName}</span>
          </div>
          {sj.error ? <p className="text-xs text-destructive">{t('job.video.error', { msg: sj.error })}</p> : null}
          {/* Ghi chú bot dựng (vd đổi mẫu, thiếu giọng VieNeu): chủ cần thấy trước khi duyệt. */}
          {sj.botNote ? <p className="whitespace-pre-wrap rounded-[10px] bg-inner p-2 text-xs text-muted-foreground">{sj.botNote}</p> : null}
          {sj.videoUrl ? <video src={sj.videoUrl} poster={sj.previewUrl ?? undefined} controls className="max-h-80 w-full rounded-[10px] bg-black" /> : null}
          <Button size="xs" variant="outline" asChild><Link to="/studio?tab=jobs"><ExternalLink /> {t('job.video.openStudio')}</Link></Button>
        </div>
      ) : <p className="text-sm text-muted-foreground">{t('job.video.none')}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {footage ? (
          <>
            <input ref={file} type="file" accept="video/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            <Button size="sm" disabled={pct !== null} onClick={() => file.current?.click()}>{pct !== null ? <Loader2 className="animate-spin" /> : <Upload />} {pct !== null ? t('job.video.uploading', { pct }) : t('job.video.upload')}</Button>
          </>
        ) : null}
        {!footage && job.videoMode !== 'none' && job.script.trim() ? (
          <Button size="sm" variant="outline" disabled={build.isPending} onClick={() => build.mutate(undefined)}>{build.isPending ? <Loader2 className="animate-spin" /> : sj ? <RotateCw /> : <Film />} {sj ? t('job.video.rebuild') : t('job.video.build')}</Button>
        ) : null}
      </div>
      {footage ? <p className="text-xs text-muted-foreground">{t('job.video.uploadHint')}</p> : null}
    </Section>
  )
}

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  const t = kaneI18n.useT()
  return (
    <div className="space-y-0.5">
      <div className="flex justify-between text-xs"><span>{label}</span><span className="tabular-nums text-muted-foreground">{value}/{max}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-inner" role="img" aria-label={t('job.barAria', { label, value, max })}><div className="h-full rounded-full bg-primary" style={{ width: `${(value / max) * 100}%` }} /></div>
    </div>
  )
}

export function JobDetailPage() {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const locale = useLocale()
  const { jobId = '' } = useParams()
  const q = useJob(jobId)
  const job = q.data
  const keys = useMemo(() => [kaneKeys.job(jobId), kaneKeys.board], [jobId])
  const setTier = useKaneMutation((tier: KaneTier | null) => kaneApi.patchJob(jobId, { tier }), { keys, ok: t('job.rankSavedToast') })

  const d7Total = job ? fmtNum(job.publications.reduce((s, x) => s + (x.metrics.d7 ?? 0), 0), locale) : '—'
  const scoreBlock = job ? (
    <Section title={t('job.scoreTitle')} aside={job.score ? <span className="text-lg font-bold">{job.score.total}<span className="text-xs font-normal text-muted-foreground">/100</span></span> : null}>
      {!job.score ? <p className="text-sm text-muted-foreground">{t('job.notScored')}</p> : (
        <>
          <div className="space-y-2">{KANE_SCORE_DRIVERS.map((k) => <Bar key={k} label={labels.score[k]} value={job.score?.drivers?.[k] ?? 0} max={5} />)}</div>
          {job.score.mix ? <p className="text-xs text-muted-foreground">{t('job.mix', { feelings: job.score.mix.feelings, facts: job.score.mix.facts, fun: job.score.mix.fun })}</p> : null}
          {job.score.fixes?.length ? <ul className="list-disc space-y-0.5 pl-4 text-sm">{job.score.fixes.map((f, i) => <li key={i}>{f}</li>)}</ul> : null}
        </>
      )}
    </Section>
  ) : null

  return (
    <Page>
      {q.isLoading ? <Skeleton className="h-96" /> : q.isError || !job ? <EmptyState title={t('job.openError')}>{q.isError ? <p>{errMsg(q.error, locale)}</p> : null}</EmptyState> : (
        <>
          <PageTitle
            title={job.title}
            description={<span className="flex flex-wrap items-center gap-1.5">
              <Link to="/content/production" className="hover:text-foreground hover:underline">{t('job.breadcrumb')}</Link>
              <Chip tone="info">{labels.stage[job.stage]}</Chip>
              {job.formatName ? <Chip>{job.formatName}</Chip> : null}
              <Chip>{labels.media[job.media]}</Chip>
              {job.tier ? <TierChip tier={job.tier} /> : null}
              {job.ratio != null ? <Chip>{t('job.ratioChip', { ratio: job.ratio.toFixed(1) })}</Chip> : null}
              {job.botName ? <Chip>{t('job.botChip', { name: job.botName })}</Chip> : null}
            </span>}
            actions={<div className="flex gap-2"><RemixButton job={job} />{job.agentTaskId || job.botName ? <Button variant="outline" size="sm" asChild><Link to={job.chatUrl ?? '/genbot'}><MessageSquare /> {t('job.openChat')}{job.botName ? ` (${job.botName})` : ''}</Link></Button> : null}</div>}
          />

          <StepStrip job={job} />
          {job.waitingFor ? <p className="rounded-[10px] border border-warn-border bg-warn p-2 text-sm text-warn-foreground">{t('job.waiting', { msg: job.waitingFor })}</p> : null}

          <div className="flex flex-wrap items-start gap-[22px]">
            <div className="min-w-0 flex-[2_1_540px] space-y-4">
              {job.videoMode !== 'none' && job.steps.video !== 'off' ? <VideoCard job={job} /> : null}
              <Section title={t('job.section.asset')}>
                {!job.assetUrl ? <p className="text-sm text-muted-foreground">{t('job.noAsset')}</p>
                  : /\.(mp4|mov|webm)(\?|$)/i.test(job.assetUrl) ? <video src={job.assetUrl} controls className="max-h-96 w-full rounded-[10px] bg-black" />
                  : /\.(png|jpe?g|webp|gif)(\?|$)/i.test(job.assetUrl) ? <img src={job.assetUrl} alt="" className="max-h-96 rounded-[10px]" />
                  : <Button variant="outline" size="sm" asChild><a href={job.assetUrl} target="_blank" rel="noreferrer"><ExternalLink /> {t('job.openAsset')}</a></Button>}
              </Section>
              <Section title={t('job.section.script')}>
                {job.script.trim() ? <div className="text-sm"><NoteMarkdown text={job.script} source="kane-script.md" ids={EMPTY_IDS} onOpen={noop} /></div> : <p className="text-sm text-muted-foreground">{t('job.noScript')}</p>}
              </Section>
              <Section title={t('mc.versions.title')}>
                {job.publications.length === 0 ? <p className="text-sm text-muted-foreground">{t('job.noPlatform')}</p> : <ul className="divide-y">{job.publications.map((p) => <ChannelRow key={p.channelId} job={job} pub={p} />)}</ul>}
                {job.publishedAt ? <p className="text-xs text-muted-foreground">{t('job.publishedAt', { time: fmtDateTime(job.publishedAt, locale) })}</p> : null}
                <p className="text-xs text-muted-foreground">{t('job.d7Note', { total: d7Total })}</p>
              </Section>
            </div>

            <div className="min-w-0 flex-[1_1_280px] space-y-4">
              <ApprovalBox job={job} />
              <BundleCard job={job} />
              <Section title={t('job.section.intent')}>
                <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5 rounded-[10px] bg-inner p-3 text-sm">
                  <dt className="text-muted-foreground">{t('job.intent.eov')}</dt><dd>{job.intent.eov ? labels.eov[job.intent.eov] : '—'}</dd>
                  <dt className="text-muted-foreground">{t('job.intent.angle')}</dt><dd>{job.intent.angle ? labels.angle[job.intent.angle] : '—'}</dd>
                  <dt className="text-muted-foreground">{t('job.intent.lastDab')}</dt><dd>{job.intent.lastDab || '—'}</dd>
                  <dt className="text-muted-foreground">{t('job.intent.hypothesis')}</dt><dd>{job.intent.hypothesis || '—'}</dd>
                </dl>
              </Section>
              {scoreBlock}
              {job.stage === 'published' || job.stage === 'ranked' ? (
                <Section title={t('job.section.manualRank')}>
                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('job.chooseRankAria')}>
                    {KANE_TIERS.map((ti) => <button key={ti} type="button" aria-pressed={job.tier === ti} disabled={setTier.isPending} onClick={() => setTier.mutate(ti)} className={cn('rounded-full px-3 py-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring', job.tier === ti ? TIER_CLASS[ti] : 'border text-muted-foreground hover:bg-accent')}>{KANE_TIER_LABELS[ti]}</button>)}
                    {job.tier ? <Button size="xs" variant="ghost" onClick={() => setTier.mutate(null)}>{t('job.clearRank')}</Button> : null}
                  </div>
                  <p className="text-xs text-muted-foreground">{t('job.manualRankHint')}</p>
                </Section>
              ) : null}
              <Section title={t('job.section.history')}>
                {job.events.length === 0 ? <p className="text-sm text-muted-foreground">{t('job.noEvents')}</p> : (
                  <ol className="space-y-1.5 border-l pl-4">{[...job.events].reverse().map((e, i) => <li key={i} className="text-sm"><span className="mr-2 text-xs text-muted-foreground">{fmtDateTime(e.at, locale)}</span>{e.text}</li>)}</ol>
                )}
              </Section>
            </div>
          </div>
        </>
      )}
    </Page>
  )
}
