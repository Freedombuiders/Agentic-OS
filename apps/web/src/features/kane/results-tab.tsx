import { Link } from 'react-router'
import { ArrowRight, BookOpen, TrendingUp } from 'lucide-react'
import { KANE_MEDIA_LABELS, KANE_PLATFORM_LABELS } from '@aios/shared'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ContentListTab } from '@/features/marketing/content/content-list'
import { errMsg, fmtDate, fmtNum, useBoard } from './kane-api'
import { EmptyState, TierChip } from './kane-ui'

export function ResultsTab() {
  const board = useBoard()
  const jobs = (board.data?.jobs ?? []).filter((j) => j.stage === 'ranked' || j.stage === 'published').sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pb-6">
      <div className="grid gap-3 md:grid-cols-2">
        {[
          { to: '/social', icon: TrendingUp, title: 'Đăng & đo lường đầy đủ', desc: 'Lịch đăng, số đo từng bài và biểu đồ theo kênh.' },
          { to: '/marketing/learn', icon: BookOpen, title: 'Sổ bài học', desc: 'Giả thuyết, bài học đã kiểm chứng và bị bác bỏ.' },
        ].map((c) => (
          <Link key={c.to} to={c.to} className="group rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className="transition-colors group-hover:border-primary"><CardContent className="flex items-center gap-3 p-4">
              <c.icon className="size-5 text-primary" aria-hidden />
              <div className="min-w-0 flex-1"><p className="font-semibold">{c.title}</p><p className="text-sm text-muted-foreground">{c.desc}</p></div>
              <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
            </CardContent></Card>
          </Link>
        ))}
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Bài đã đăng và đã xếp hạng</h2>
        {board.isLoading ? <Skeleton className="h-40" /> : board.isError ? <p className="text-sm text-destructive">Không tải được: {errMsg(board.error)}</p> : jobs.length === 0 ? (
          <EmptyState title="Chưa có bài nào được đăng."><p>Bài sẽ hiện ở đây sau khi đăng, kèm hạng Gold / Silver / Bronze sau 7 ngày.</p></EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[680px] text-sm">
              <thead><tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Bài</th><th className="font-medium">Hạng</th><th className="text-right font-medium">Hệ số</th><th className="px-3 font-medium">Format</th><th className="font-medium">Nền tảng</th><th className="text-right font-medium">Lượt 7 ngày</th><th className="px-3 text-right font-medium">Ngày đăng</th>
              </tr></thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} className="border-b last:border-0">
                    <td className="max-w-72 px-3 py-2"><Link to={`/content/bai/${j.id}`} className="line-clamp-2 font-medium hover:text-primary hover:underline">{j.title}</Link><span className="text-xs text-muted-foreground">{KANE_MEDIA_LABELS[j.media]}</span></td>
                    <td>{j.tier ? <TierChip tier={j.tier} /> : <span className="text-xs text-muted-foreground">Đang đo</span>}</td>
                    <td className="text-right tabular-nums">{j.ratio != null ? `x${j.ratio.toFixed(1)}` : '—'}</td>
                    <td className="px-3">{j.formatName ?? '—'}</td>
                    <td className="text-xs">{j.platforms.map((p) => KANE_PLATFORM_LABELS[p]).join(', ')}</td>
                    <td className="text-right tabular-nums">{fmtNum(j.publications.reduce((s, x) => s + (x.metrics.d7 ?? 0), 0) || null)}</td>
                    <td className="px-3 text-right">{fmtDate(j.publishedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Mọi nội dung GenBot đã tạo</h2>
        <ContentListTab />
      </section>
    </div>
  )
}
