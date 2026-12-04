import { useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ExternalLink, Film, Loader2, MessageSquare, Plus, RotateCw, Save, Upload } from 'lucide-react'
import { KANE_PLATFORMS, KANE_PLATFORM_LABELS, KANE_SCORE_DRIVERS, KANE_TIERS, KANE_TIER_LABELS, type KaneJob, type KanePlatform, type KanePublication, type KaneTier } from '@aios/shared'
import { useKaneLabels } from './labels-en'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { PlatformIcon } from '@/components/social-icons'
import { NoteMarkdown } from '@/features/brain/note-markdown'
import { kaneI18n } from '@/i18n/kane'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { errMsg, fmtDateTime, fmtNum, kaneApi, kaneKeys, TIER_CLASS, uploadFootage, useJob, useKaneMutation, useStudioJob } from './kane-api'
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

function PublicationRow({ job, platform, pub }: { job: KaneJob; platform: KanePlatform; pub: KanePublication | undefined }) {
  const t = kaneI18n.useT()
  const [url, setUrl] = useState<string | null>(null)
  const value = url ?? pub?.url ?? ''
  const selected = job.platforms.includes(platform)
  const keys = [kaneKeys.job(job.id), kaneKeys.board]
  const save = useKaneMutation(
    (u: string) => kaneApi.setPublication(job.id, platform, { url: u || null, status: u ? 'posted' : 'pending' }),
    { keys, ok: () => setUrl(null) },
  )
  const addPlatform = useKaneMutation(() => kaneApi.patchJob(job.id, { platforms: [...job.platforms, platform] }), { keys })
  const status = pub?.status ?? 'pending'
  const dirty = url !== null && url !== (pub?.url ?? '')
  return (
    <li className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <span className="flex w-28 items-center gap-1.5 font-medium"><PlatformIcon platform={platform} colored className="size-4" />{KANE_PLATFORM_LABELS[platform]}</span>
      {!selected ? (
        <>
          <span className="text-muted-foreground">{t('job.pub.notSelected')}</span>
          <Button size="xs" variant="outline" className="ml-auto" disabled={addPlatform.isPending} onClick={() => addPlatform.mutate(undefined)}><Plus /> {t('job.pub.addPlatform')}</Button>
        </>
      ) : (
        <>
          <Chip tone={status === 'posted' ? 'ok' : status === 'failed' ? 'warn' : 'muted'}>{t(PUB_STATUS_KEY[status])}</Chip>
          {pub?.account ? <span className="text-xs text-muted-foreground">{pub.account}</span> : null}
          {pub?.url ? <Chip tone={pub.auto ? 'info' : 'muted'}>{pub.auto ? t('job.pub.auto') : t('job.pub.pasted')}</Chip> : null}
          <Input aria-label={t('job.pub.urlAria', { platform: KANE_PLATFORM_LABELS[platform] })} placeholder={t('job.pub.urlPlaceholder')} className="h-8 min-w-48 flex-1" value={value} onChange={(e) => setUrl(e.target.value)} />
          <Button size="xs" disabled={!dirty || save.isPending} onClick={() => save.mutate(value.trim())}>{save.isPending ? <Loader2 className="animate-spin" /> : <Save />} {t('common.save')}</Button>
          {pub?.url ? <Button size="icon-xs" variant="ghost" asChild><a href={pub.url} target="_blank" rel="noreferrer" aria-label={t('job.pub.openAria', { platform: KANE_PLATFORM_LABELS[platform] })}><ExternalLink /></a></Button> : null}
          {pub?.error ? <p className="w-full text-xs text-destructive">{pub.error}</p> : null}
        </>
      )}
    </li>
  )
}

const FIELD_KEY = { h24: 'job.milestone.h24', h72: 'job.milestone.h72', d7: 'job.milestone.d7' } as const

function MetricInput({ job, platform, field, value }: { job: KaneJob; platform: KanePlatform; field: 'h24' | 'h72' | 'd7'; value: number | null }) {
  const t = kaneI18n.useT()
  const [v, setV] = useState<string | null>(null)
  const save = useKaneMutation((n: number | null) => kaneApi.setPublication(job.id, platform, { metrics: { [field]: n } }), { keys: [kaneKeys.job(job.id), kaneKeys.board], ok: () => setV(null) })
  return (
    <Input inputMode="numeric" aria-label={`${KANE_PLATFORM_LABELS[platform]} ${t(FIELD_KEY[field])}`} className="h-8 w-24 text-right" disabled={save.isPending}
      value={v ?? (value == null ? '' : String(value))} onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v === null) return; const txt = v.replace(/\D/g, ''); const n = txt === '' ? null : Number(txt); if (n !== value) save.mutate(n); else setV(null) }} />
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
            actions={job.agentTaskId || job.botName ? <Button variant="outline" size="sm" asChild><Link to={job.chatUrl ?? '/genbot'}><MessageSquare /> {t('job.openChat')}{job.botName ? ` (${job.botName})` : ''}</Link></Button> : null}
          />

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
              <Section title={t('job.section.publish')}>
                <ul className="divide-y">{KANE_PLATFORMS.map((p) => <PublicationRow key={p} job={job} platform={p} pub={job.publications.find((x) => x.platform === p)} />)}</ul>
                {job.publishedAt ? <p className="text-xs text-muted-foreground">{t('job.publishedAt', { time: fmtDateTime(job.publishedAt, locale) })}</p> : null}
              </Section>
              <Section title={t('job.section.metrics')}>
                {job.platforms.length === 0 ? <p className="text-sm text-muted-foreground">{t('job.noPlatform')}</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-1.5 font-medium">{t('job.colPlatform')}</th><th className="text-right font-medium">{t('job.milestone.h24')}</th><th className="text-right font-medium">{t('job.milestone.h72')}</th><th className="text-right font-medium">{t('job.milestone.d7')}</th></tr></thead>
                      <tbody>
                        {job.platforms.map((p) => {
                          const pub = job.publications.find((x) => x.platform === p)
                          return (
                            <tr key={p} className="border-b last:border-0">
                              <td className="py-1.5">{KANE_PLATFORM_LABELS[p]}</td>
                              {(['h24', 'h72', 'd7'] as const).map((f) => <td key={f} className="py-1 text-right"><MetricInput job={job} platform={p} field={f} value={pub?.metrics[f] ?? null} /></td>)}
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">{t('job.d7Note', { total: d7Total })}</p>
              </Section>
            </div>

            <div className="min-w-0 flex-[1_1_280px] space-y-4">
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
