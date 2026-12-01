import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { useZaloAccounts } from '@/components/nav-status'
import { useGenbotBots } from '@/features/genbot/bots-api'

const PHASES = [
  { id: 'P0', title: 'Nền móng', desc: 'Monorepo, React 19 + shadcn, server Hono, SQLite', status: 'Xong' },
  { id: 'P1', title: 'GenBot', desc: 'Kết nối Bot API, quản lý bot, nhúng GenBot', status: 'Gần xong' },
  { id: 'P2', title: 'Chăm sóc Zalo', desc: 'QR đăng nhập, hộp thư, bot soạn nháp, duyệt, tự gửi', status: 'Đang chạy thử' },
  { id: 'P3', title: 'Sales / CRM', desc: 'Khách 360, pipeline, việc chăm sóc', status: 'Chưa' },
  { id: 'P4', title: 'Dream 100', desc: 'Kênh mẫu, video vượt trội, công thức, đề xuất', status: 'Đang chạy (quét + vượt trội)' },
  { id: 'P5', title: 'Marketing', desc: 'Lịch nội dung, Facebook Page, bình luận', status: 'Chưa' },
]

interface CareOverview { needReply: number; botMissing: boolean; botMessage: string | null }
interface ScanLatest { run: { finishedAt: string | null; status: string; channelsOk: number; channelsTotal: number; videosSeen: number } | null }

function StatCard({ to, label, value, loading, badge, footer }: {
  to: string; label: string; value: ReactNode; loading: boolean; badge?: ReactNode; footer: ReactNode
}) {
  return (
    <Link to={to} className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="@container/card h-full transition-colors hover:bg-muted/40">
        <CardHeader>
          <CardDescription>{label}</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
            {loading ? <Skeleton className="h-8 w-16" /> : value}
          </CardTitle>
          {badge ? <CardAction>{badge}</CardAction> : null}
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1 text-sm text-muted-foreground">{footer}</CardFooter>
      </Card>
    </Link>
  )
}

const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '—'

function SectionCards() {
  const care = useQuery({ queryKey: ['care', 'overview'], queryFn: () => api<CareOverview>('/care/overview'), refetchInterval: 30_000 })
  const zalo = useZaloAccounts()
  const outliers = useQuery({ queryKey: ['dream', 'videos', 'outliers'], queryFn: () => api<{ videos: unknown[] }>('/dream/videos?outliersOnly=1') })
  const scan = useQuery({ queryKey: ['dream', 'scan', 'latest'], queryFn: () => api<ScanLatest>('/dream/scan/latest') })
  const bots = useGenbotBots()

  const accounts = zalo.data?.accounts ?? []
  const connected = accounts.filter((a) => a.connection === 'connected').length
  const sent = accounts.reduce((n, a) => n + (a.sentToday ?? 0), 0)
  const cap = accounts.reduce((n, a) => n + (a.dailyCap ?? 0), 0)

  const botList = bots.data ?? []
  const linked = botList.filter((b) => b.linked).length
  const run = scan.data?.run

  return (
    <div className="grid grid-cols-1 gap-4 px-4 pt-4 *:data-[slot=card]:shadow-xs sm:grid-cols-2 lg:px-6 xl:grid-cols-4">
      <StatCard
        to="/care" label="Khách đang chờ" loading={care.isLoading} value={care.isError ? '—' : care.data?.needReply ?? '—'}
        badge={care.data?.botMissing ? <Badge variant="outline">Thiếu bot</Badge> : undefined}
        footer={care.data?.botMissing && care.data.botMessage ? care.data.botMessage : 'Cần trả lời ở hộp thư'}
      />
      <StatCard
        to="/care" label="Nick Zalo" loading={zalo.isLoading}
        value={zalo.isError ? '—' : <>{connected}<span className="text-lg text-muted-foreground">/{accounts.length}</span></>}
        badge={<Badge variant="outline">{connected > 0 ? 'Đã kết nối' : 'Chưa đăng nhập'}</Badge>}
        footer={zalo.isError ? 'Không tải được' : `Đã gửi hôm nay ${sent}/${cap}`}
      />
      <StatCard
        to="/dream" label="Video vượt trội" loading={outliers.isLoading} value={outliers.isError ? '—' : outliers.data?.videos.length ?? '—'}
        footer={run ? `Quét ${fmtTime(run.finishedAt)} · ${run.channelsOk}/${run.channelsTotal} kênh · ${run.videosSeen} video` : 'Chưa quét lần nào'}
      />
      <StatCard
        to="/genbot" label="Bot GenBot" loading={bots.isLoading} value={bots.isError ? '—' : botList.length}
        badge={<Badge variant="outline">{linked} đã liên kết</Badge>}
        footer={bots.isError ? 'Không lấy được bot từ GenBot' : `${linked}/${botList.length} bot dùng được trong Founder Agentic OS`}
      />
    </div>
  )
}

export function DashboardPage() {
  return (
    <>
      <SectionCards />
      <div className="px-4 pt-4 pb-6 lg:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Lộ trình</CardTitle>
            <CardDescription>docs/KE-HOACH.md</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PHASES.map((p) => (
              <div key={p.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span>{p.id} · {p.title}</span>
                  <Badge variant={p.status === 'Chưa' ? 'outline' : 'secondary'}>{p.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{p.desc}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
