import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ExternalLink, Loader2, MessageSquare, Plus, Save } from 'lucide-react'
import {
  KANE_ANGLE_LABELS, KANE_EOV_LABELS, KANE_MEDIA_LABELS, KANE_PLATFORMS, KANE_PLATFORM_LABELS, KANE_SCORE_DRIVERS, KANE_SCORE_LABELS, KANE_STAGE_LABELS, KANE_TIERS, KANE_TIER_LABELS,
  type KaneJob, type KanePlatform, type KanePublication, type KaneTier,
} from '@aios/shared'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { PlatformIcon } from '@/components/social-icons'
import { NoteMarkdown } from '@/features/brain/note-markdown'
import { cn } from '@/lib/utils'
import { errMsg, fmtDateTime, fmtNum, kaneApi, kaneKeys, TIER_CLASS, useJob, useKaneMutation } from './kane-api'
import { Chip, EmptyState, TierChip } from './kane-ui'

const EMPTY_IDS: ReadonlySet<string> = new Set()
const noop = () => {}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <Card><CardContent className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{title}</h2>{aside}</div>
      {children}
    </CardContent></Card>
  )
}

const PUB_STATUS = { pending: 'Chưa đăng', posted: 'Đã đăng', failed: 'Lỗi', skipped: 'Bỏ qua' } as const

function PublicationRow({ job, platform, pub }: { job: KaneJob; platform: KanePlatform; pub: KanePublication | undefined }) {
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
          <span className="text-muted-foreground">Chưa chọn đăng</span>
          <Button size="xs" variant="outline" className="ml-auto" disabled={addPlatform.isPending} onClick={() => addPlatform.mutate(undefined)}><Plus /> Đăng thêm</Button>
        </>
      ) : (
        <>
          <Chip tone={status === 'posted' ? 'ok' : status === 'failed' ? 'warn' : 'muted'}>{PUB_STATUS[status]}</Chip>
          {pub?.account ? <span className="text-xs text-muted-foreground">{pub.account}</span> : null}
          {pub?.url ? <Chip tone={pub.auto ? 'info' : 'muted'}>{pub.auto ? 'Tự động' : 'Dán tay'}</Chip> : null}
          <Input aria-label={`URL ${KANE_PLATFORM_LABELS[platform]}`} placeholder="Dán link bài đã đăng" className="h-8 min-w-48 flex-1" value={value} onChange={(e) => setUrl(e.target.value)} />
          <Button size="xs" disabled={!dirty || save.isPending} onClick={() => save.mutate(value.trim())}>{save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Lưu</Button>
          {pub?.url ? <Button size="icon-xs" variant="ghost" asChild><a href={pub.url} target="_blank" rel="noreferrer" aria-label={`Mở bài trên ${KANE_PLATFORM_LABELS[platform]}`}><ExternalLink /></a></Button> : null}
          {pub?.error ? <p className="w-full text-xs text-destructive">{pub.error}</p> : null}
        </>
      )}
    </li>
  )
}

const FIELD_LABEL = { h24: '24 giờ', h72: '72 giờ', d7: '7 ngày' } as const

function MetricInput({ job, platform, field, value }: { job: KaneJob; platform: KanePlatform; field: 'h24' | 'h72' | 'd7'; value: number | null }) {
  const [v, setV] = useState<string | null>(null)
  const save = useKaneMutation((n: number | null) => kaneApi.setPublication(job.id, platform, { metrics: { [field]: n } }), { keys: [kaneKeys.job(job.id), kaneKeys.board], ok: () => setV(null) })
  return (
    <Input inputMode="numeric" aria-label={`${KANE_PLATFORM_LABELS[platform]} ${FIELD_LABEL[field]}`} className="h-8 w-24 text-right" disabled={save.isPending}
      value={v ?? (value == null ? '' : String(value))} onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v === null) return; const t = v.replace(/\D/g, ''); const n = t === '' ? null : Number(t); if (n !== value) save.mutate(n); else setV(null) }} />
  )
}

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="space-y-0.5">
      <div className="flex justify-between text-xs"><span>{label}</span><span className="tabular-nums text-muted-foreground">{value}/{max}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${label}: ${value} trên ${max}`}><div className="h-full rounded-full bg-primary" style={{ width: `${(value / max) * 100}%` }} /></div>
    </div>
  )
}

export function JobDetailPage() {
  const { jobId = '' } = useParams()
  const q = useJob(jobId)
  const job = q.data
  const keys = useMemo(() => [kaneKeys.job(jobId), kaneKeys.board], [jobId])
  const setTier = useKaneMutation((tier: KaneTier | null) => kaneApi.patchJob(jobId, { tier }), { keys, ok: 'Đã lưu hạng.' })

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 lg:px-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/content/san-xuat">Kho nội dung</Link></BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/content/san-xuat">Sản xuất</Link></BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage className="max-w-64 truncate">{job?.title ?? 'Chi tiết bài'}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {q.isLoading ? <Skeleton className="h-96" /> : q.isError || !job ? <EmptyState title="Không mở được bài này.">{q.isError ? <p>{errMsg(q.error)}</p> : null}</EmptyState> : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <h1 className="text-xl font-semibold">{job.title}</h1>
              <div className="flex flex-wrap items-center gap-1.5">
                <Chip tone="info">{KANE_STAGE_LABELS[job.stage]}</Chip>
                {job.formatName ? <Chip>{job.formatName}</Chip> : null}
                <Chip>{KANE_MEDIA_LABELS[job.media]}</Chip>
                {job.tier ? <TierChip tier={job.tier} /> : null}
                {job.ratio != null ? <Chip>x{job.ratio.toFixed(1)} so với mức nền</Chip> : null}
                {job.botName ? <Chip>Bot: {job.botName}</Chip> : null}
              </div>
            </div>
            {job.agentTaskId || job.botName ? <Button variant="outline" size="sm" asChild><Link to={job.chatUrl ?? '/genbot'}><MessageSquare /> Mở chat GenBot{job.botName ? ` (${job.botName})` : ''}</Link></Button> : null}
          </div>

          {job.waitingFor ? <p className="rounded-md bg-amber-100 p-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">Bot đang chờ: {job.waitingFor}</p> : null}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="space-y-4">
              <Section title="Thành phẩm">
                {!job.assetUrl ? <p className="text-sm text-muted-foreground">Chưa có video hoặc ảnh thành phẩm.</p>
                  : /\.(mp4|mov|webm)(\?|$)/i.test(job.assetUrl) ? <video src={job.assetUrl} controls className="max-h-96 w-full rounded-md bg-black" />
                  : /\.(png|jpe?g|webp|gif)(\?|$)/i.test(job.assetUrl) ? <img src={job.assetUrl} alt="" className="max-h-96 rounded-md" />
                  : <Button variant="outline" size="sm" asChild><a href={job.assetUrl} target="_blank" rel="noreferrer"><ExternalLink /> Mở thành phẩm</a></Button>}
              </Section>
              <Section title="Ý đồ bài">
                <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">EOV</dt><dd>{job.intent.eov ? KANE_EOV_LABELS[job.intent.eov] : '—'}</dd>
                  <dt className="text-muted-foreground">Góc generalist</dt><dd>{job.intent.angle ? KANE_ANGLE_LABELS[job.intent.angle] : '—'}</dd>
                  <dt className="text-muted-foreground">Câu chốt</dt><dd>{job.intent.lastDab || '—'}</dd>
                  <dt className="text-muted-foreground">Giả thuyết</dt><dd>{job.intent.hypothesis || '—'}</dd>
                </dl>
              </Section>
              <Section title="Điểm Kane" aside={job.score ? <span className="text-lg font-bold">{job.score.total}<span className="text-xs font-normal text-muted-foreground">/100</span></span> : null}>
                {!job.score ? <p className="text-sm text-muted-foreground">Chưa được kiểm duyệt chấm điểm.</p> : (
                  <>
                    <div className="space-y-2">{KANE_SCORE_DRIVERS.map((k) => <Bar key={k} label={KANE_SCORE_LABELS[k]} value={job.score?.drivers?.[k] ?? 0} max={5} />)}</div>
                    {job.score.mix ? <p className="text-xs text-muted-foreground">Tỷ lệ: Cảm xúc {job.score.mix.feelings}% · Dữ kiện {job.score.mix.facts}% · Vui {job.score.mix.fun}%</p> : null}
                    {job.score.fixes?.length ? <ul className="list-disc space-y-0.5 pl-4 text-sm">{job.score.fixes.map((f, i) => <li key={i}>{f}</li>)}</ul> : null}
                  </>
                )}
              </Section>
            </div>

            <div className="space-y-4">
              <Section title="Đăng theo nền tảng">
                <ul className="divide-y">{KANE_PLATFORMS.map((p) => <PublicationRow key={p} job={job} platform={p} pub={job.publications.find((x) => x.platform === p)} />)}</ul>
                {job.publishedAt ? <p className="text-xs text-muted-foreground">Đăng lúc {fmtDateTime(job.publishedAt)}</p> : null}
              </Section>
              <Section title="Đo lường theo mốc">
                {job.platforms.length === 0 ? <p className="text-sm text-muted-foreground">Chưa chọn nền tảng nào.</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-1.5 font-medium">Nền tảng</th><th className="text-right font-medium">24 giờ</th><th className="text-right font-medium">72 giờ</th><th className="text-right font-medium">7 ngày</th></tr></thead>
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
                <p className="text-xs text-muted-foreground">Tổng 7 ngày: {fmtNum(job.publications.reduce((s, x) => s + (x.metrics.d7 ?? 0), 0))}. Bot Đăng &amp; Đo tự điền, anh cũng nhập tay được.</p>
              </Section>
              {job.stage === 'published' || job.stage === 'ranked' ? (
                <Section title="Hạng thủ công">
                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Chọn hạng">
                    {KANE_TIERS.map((t) => <button key={t} type="button" aria-pressed={job.tier === t} disabled={setTier.isPending} onClick={() => setTier.mutate(t)} className={cn('rounded-full px-3 py-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring', job.tier === t ? TIER_CLASS[t] : 'border text-muted-foreground hover:bg-accent')}>{KANE_TIER_LABELS[t]}</button>)}
                    {job.tier ? <Button size="xs" variant="ghost" onClick={() => setTier.mutate(null)}>Bỏ hạng</Button> : null}
                  </div>
                  <p className="text-xs text-muted-foreground">Dùng khi chưa đủ 5 bài để tự tính hạng.</p>
                </Section>
              ) : null}
            </div>
          </div>

          <Section title="Kịch bản">
            {job.script.trim() ? <div className="text-sm"><NoteMarkdown text={job.script} source="kane-script.md" ids={EMPTY_IDS} onOpen={noop} /></div> : <p className="text-sm text-muted-foreground">Bot chưa viết kịch bản.</p>}
          </Section>
          <Section title="Lịch sử">
            {job.events.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có sự kiện.</p> : (
              <ol className="space-y-1.5 border-l pl-4">{[...job.events].reverse().map((e, i) => <li key={i} className="text-sm"><span className="mr-2 text-xs text-muted-foreground">{fmtDateTime(e.at)}</span>{e.text}</li>)}</ol>
            )}
          </Section>
        </>
      )}
    </div>
  )
}
