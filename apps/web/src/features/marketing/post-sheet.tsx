import { Check, ExternalLink, Loader2, RefreshCw, X } from 'lucide-react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import type { MktPost } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { GradeBadge, POST_TYPE_LABEL, StatusPill, VerdictBadge, fbEmbedSrc, fbHref, isVerticalPost, isVideoPost, useChMap } from './post-ui'
import { PlatformAvatar } from './mkt-common'
import { PLATFORM_NAME, fmtCompact, fmtDateTime, fmtNum, useReanalyze } from './marketing-api'
import { usePostCurve } from './channel-api'

const curveConfig = { me: { label: 'Bài này', color: 'var(--primary)' }, med: { label: 'Trung vị Page', color: 'var(--muted-foreground)' } } satisfies ChartConfig
const MS_ORDER = ['1h', '6h', '24h', '3d', '7d', '28d']

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-card px-2.5 py-1.5">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="font-semibold tabular-nums">{children}</div>
    </div>
  )
}

function Curve({ postId }: { postId: string }) {
  const c = usePostCurve(postId)
  if (!c.data) return null
  const useReach = c.data.curve.some((p) => p.reach !== null)
  const key = useReach ? 'reach' : 'views'
  const pts = MS_ORDER.map((m) => ({
    m, me: c.data.curve.find((p) => p.milestone === m)?.[key] ?? null, med: c.data.medianCurve.find((p) => p.milestone === m)?.[key] ?? null,
  })).filter((p) => p.me !== null || p.med !== null)
  if (pts.filter((p) => p.me !== null).length < 1) return <p className="text-xs text-muted-foreground">Chưa có số theo mốc để vẽ đường cong.</p>
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-medium">{useReach ? 'Tiếp cận' : 'Lượt xem'} theo mốc</span>
        <span className="flex items-center gap-3 text-muted-foreground"><span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-primary" />Bài này</span><span className="flex items-center gap-1"><span className="w-4 border-t-2 border-dashed border-muted-foreground" />Trung vị Page</span></span></div>
      <ChartContainer config={curveConfig} className="h-36 w-full">
        <LineChart data={pts} margin={{ left: 0, right: 8, top: 4 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="m" tickLine={false} axisLine={false} />
          <YAxis width={44} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmtCompact(v)} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={(l) => `Mốc ${l}`} />} />
          <Line isAnimationActive={false} dataKey="med" type="monotone" stroke="var(--color-med)" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls />
          <Line isAnimationActive={false} dataKey="me" type="monotone" stroke="var(--color-me)" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
        </LineChart>
      </ChartContainer>
    </div>
  )
}

function Metrics({ post }: { post: MktPost }) {
  const m = post.metrics
  const c = usePostCurve(m ? post.id : undefined)
  if (!m) return null
  const st = c.data?.stats
  const pctWatch = st && st.avgWatchS !== null && st.lengthS ? (st.avgWatchS / st.lengthS) * 100 : null
  const d1 = (n: number | null | undefined) => (n === null || n === undefined ? '—' : new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(n))
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2 text-sm">
        <Stat label="Views">{fmtNum(m.views)}</Stat>
        <Stat label="Reach">{fmtNum(m.reach)}</Stat>
        <Stat label="Cảm xúc">{fmtNum(m.reactions)}</Stat>
        <Stat label="Bình luận">{fmtNum(m.comments)}</Stat>
        <Stat label="Chia sẻ">{fmtNum(m.shares)}</Stat>
        <Stat label="Vượt nền">
          <span className="flex items-center gap-1.5">{m.outlier !== null ? `×${m.outlier.toFixed(1).replace('.', ',')}` : '—'}<GradeBadge grade={m.grade} /></span>
        </Stat>
        {st ? (
          <>
            <Stat label="Xem TB">{st.avgWatchS !== null ? `${d1(st.avgWatchS)}s` : '—'}</Stat>
            <Stat label="Độ dài">{st.lengthS ? `${d1(st.lengthS)}s` : '—'}</Stat>
            <Stat label="% xem">{pctWatch !== null ? `${d1(pctWatch)}%` : '—'}</Stat>
            <Stat label="Click">{fmtNum(st.clicks)}</Stat>
            <Stat label="Follow">{fmtNum(st.follows)}</Stat>
          </>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Đo lúc {fmtDateTime(m.capturedAt)}{m.ageHours !== null ? ` (tuổi bài ${Math.round(m.ageHours)}h)` : ''}
      </p>
      <Curve postId={post.id} />
    </div>
  )
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <><dt>{k}</dt><dd className="min-w-0 break-words text-foreground">{children}</dd></>
}

function Analysis({ post }: { post: MktPost }) {
  const re = useReanalyze()
  const a = post.analysis
  const done = a && a.status === 'done'
  return (
    <div className="space-y-3 rounded-xl border p-3">
      <div className="flex items-center gap-2">
        <h4 className="font-semibold">Phân tích nội dung</h4>
        {a ? <VerdictBadge verdict={a.verdict} /> : null}
        <Button variant="outline" size="sm" className="ml-auto h-8" disabled={re.isPending} onClick={() => re.mutate(post.id)}>
          {re.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}Phân tích lại
        </Button>
      </div>
      {re.isError ? <p className="text-xs text-destructive">{re.error instanceof Error ? re.error.message : 'Không phân tích được.'}</p> : null}
      {!done ? (
        <p className="text-sm text-muted-foreground">{a?.status === 'pending' ? 'Đang chờ phân tích.' : a?.status === 'error' ? 'Phân tích lỗi, thử lại.' : 'Chưa phân tích bài này.'}</p>
      ) : (
        <>
          {a.hook ? <blockquote className="border-l-2 border-primary pl-3 italic">“{a.hook}”</blockquote> : null}
          <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-y-1.5 text-muted-foreground">
            <Row k="Kiểu hook">{a.hookTypeLabel ?? '—'}</Row>
            <Row k="Công thức">{a.formulaLabel ?? '—'}</Row>
            <Row k="Trụ">{a.pillar ? `Trụ ${a.pillar}${a.pillarLabel ? ` · ${a.pillarLabel}` : ''}` : '—'}</Row>
            <Row k="Dạng 4A">{a.format4a ?? '—'}</Row>
            <Row k="CTA">{a.cta ?? '—'}</Row>
            <Row k="Điểm hook">{a.hookScore !== null ? `★ ${a.hookScore}/5` : '—'}{a.reason ? <span className="block text-xs text-muted-foreground">{a.reason}</span> : null}</Row>
          </dl>
          {a.checks.length > 0 ? (
            <ul className="space-y-1">
              {a.checks.map((c) => (
                <li key={c.key} className="flex items-start gap-1.5">
                  {c.ok ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <X className="mt-0.5 size-4 shrink-0 text-destructive" />}
                  <span className="min-w-0"><span className={c.ok ? '' : 'font-medium'}>{c.label}</span>{c.note ? <span className="text-muted-foreground"> — {c.note}</span> : null}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </div>
  )
}

export function PostSheet({ post, onClose }: { post: MktPost | null; onClose: () => void }) {
  const { meta } = useChMap()
  const m = post ? meta(post) : null
  const video = post ? isVideoPost(post) || isVerticalPost(post) : false
  const src = post ? fbEmbedSrc(post, video ? 320 : 500) : null
  return (
    <Sheet open={!!post} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="overflow-y-auto sm:max-w-xl">
        {post && m ? (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2"><PlatformAvatar url={m.avatarUrl} name={m.name} />{m.name}</SheetTitle>
              <SheetDescription>{PLATFORM_NAME[post.platform] ?? post.platform}</SheetDescription>
            </SheetHeader>
            <div className="space-y-4 px-4 pb-4 text-sm">
              {src ? (
                <div className="space-y-1">
                  <div className={`mx-auto w-full overflow-hidden rounded-lg border bg-muted ${video ? 'aspect-[9/16] max-w-[320px]' : 'h-[500px] max-w-[500px]'}`}>
                    <iframe key={src} src={src} title="Xem trước bài" loading="lazy" className="size-full border-0"
                      allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowFullScreen />
                  </div>
                  <p className="text-center text-xs text-muted-foreground">
                    Không xem trước được? <a href={fbHref(post) ?? '#'} target="_blank" rel="noreferrer" className="text-primary underline">Mở bài trên Facebook</a>
                  </p>
                </div>
              ) : post.thumbnailUrl ? (
                <img src={post.thumbnailUrl} alt="" className={`mx-auto rounded-lg border object-cover ${isVerticalPost(post) ? 'aspect-[9/16] max-w-[260px]' : 'max-h-96 object-contain'}`} />
              ) : null}
              <div className="flex items-center gap-2"><StatusPill status={post.status} /></div>
              {post.errorMessage ? <p className="rounded-lg bg-destructive/10 p-3 text-destructive">{post.errorMessage}</p> : null}
              <Metrics post={post} />
              <Analysis post={post} />
              {post.title ? <h3 className="text-base font-semibold leading-snug">{post.title}</h3> : null}
              <p className="whitespace-pre-wrap break-words">{post.text || '(Không có nội dung)'}</p>
              <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-y-2 text-muted-foreground">
                <dt>Page</dt><dd className="text-foreground">{m.name}</dd>
                <dt>Nền tảng</dt><dd className="text-foreground">{PLATFORM_NAME[post.platform] ?? post.platform}</dd>
                <dt>Loại</dt><dd className="text-foreground">{post.postType ? POST_TYPE_LABEL[post.postType] ?? post.postType : '—'}</dd>
                <dt>Nguồn</dt><dd className="text-foreground">{post.source === 'scheduler' ? 'Lên lịch qua Rocket' : 'Đọc từ Page'}</dd>
                <dt>Hẹn lúc</dt><dd className="text-foreground">{fmtDateTime(post.scheduledAt)}</dd>
                <dt>Đăng lúc</dt><dd className="text-foreground">{fmtDateTime(post.publishedAt)}</dd>
                <dt>Số media</dt><dd className="text-foreground">{post.mediaCount ?? '—'}</dd>
              </dl>
              {post.permalink ? (
                <Button asChild variant="outline" className="h-9">
                  <a href={post.permalink} target="_blank" rel="noreferrer"><ExternalLink />Mở bài</a>
                </Button>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
