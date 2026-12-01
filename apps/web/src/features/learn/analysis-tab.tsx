import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { LEARN_MILESTONES, LEARN_MILESTONE_LABELS, type LearnCell, type LearnGroup } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { learnApi } from './learn-api'

const pct = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`)

/** Một ô: ER trung vị + số bài + nhãn ít mẫu / chưa thử / chưa đo. */
function CellView({ c }: { c: LearnCell }) {
  if (c.notTried) return <Badge variant="outline">chưa thử</Badge>
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {c.unmeasured ? <Badge variant="outline">chưa đo</Badge> : <span className="font-medium">{pct(c.medianEr)}</span>}
      <span className="text-xs text-muted-foreground">{c.n}/{c.posts} bài</span>
      {c.lowSample && <Badge variant="secondary">ít mẫu</Badge>}
    </div>
  )
}

function GroupTable({ title, groups }: { title: string; groups: LearnGroup[] }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {groups.length ? (
          <Table>
            <TableBody>{groups.map((g) => <TableRow key={g.key}><TableCell>{g.label}</TableCell><TableCell><CellView c={g} /></TableCell></TableRow>)}</TableBody>
          </Table>
        ) : <p className="text-sm text-muted-foreground">Chưa có bài nào.</p>}
      </CardContent>
    </Card>
  )
}

export function AnalysisTab({ moc: defaultMoc }: { moc: string }) {
  const [moc, setMoc] = useState(defaultMoc)
  const q = useQuery({ queryKey: ['learn', 'lab', moc], queryFn: () => learnApi.contentLab(moc, 90) })
  const stats = q.data?.stats
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">So các bài cùng một mốc đo:</span>
        <Select value={moc} onValueChange={setMoc}>
          <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
          <SelectContent>{LEARN_MILESTONES.map((m) => <SelectItem key={m} value={m}>{LEARN_MILESTONE_LABELS[m]}</SelectItem>)}</SelectContent>
        </Select>
        {stats && <span className="text-muted-foreground">{stats.totals.posts} bài trong 90 ngày, {stats.totals.measured} bài đã đo ở mốc này</span>}
      </div>
      {!stats ? <Skeleton className="h-48 w-full" /> : !stats.posts.length ? (
        <Card><CardContent className="py-8 text-sm text-muted-foreground">Chưa có bài đăng nào trong 90 ngày. Kết nối Rocket AI và đồng bộ ở Kênh & kết nối, rồi bấm "Đồng bộ ngay".</CardContent></Card>
      ) : (
        <>
          <Card>
            <CardHeader><CardTitle className="text-base">ER trung vị: định dạng × trụ cột</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Định dạng</TableHead>{stats.matrix.cols.map((c) => <TableHead key={c.key}>{c.label}</TableHead>)}</TableRow></TableHeader>
                <TableBody>
                  {stats.matrix.rows.map((r, i) => (
                    <TableRow key={r.key}>
                      <TableCell className="font-medium">{r.label}</TableCell>
                      {stats.matrix.cells[i]!.map((c, j) => <TableCell key={j}><CellView c={c} /></TableCell>)}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            <GroupTable title="Theo kiểu mở đầu" groups={stats.byHook} />
            <GroupTable title="Theo độ dài" groups={stats.byLength} />
          </div>
          <Card>
            <CardHeader><CardTitle className="text-base">Các bài</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Bài</TableHead><TableHead>Định dạng</TableHead><TableHead>Độ dài</TableHead><TableHead>Đăng lúc</TableHead><TableHead>ER</TableHead><TableHead>Mốc đã đo</TableHead></TableRow></TableHeader>
                <TableBody>
                  {stats.posts.slice(0, 50).map((p) => (
                    <TableRow key={p.path}>
                      <TableCell className="max-w-72 truncate">{p.title}</TableCell>
                      <TableCell>{p.formatLabel}</TableCell>
                      <TableCell>{p.length ?? '—'}</TableCell>
                      <TableCell>{p.publishedAt?.slice(0, 10) ?? '—'}</TableCell>
                      <TableCell>{pct(p.er)}</TableCell>
                      <TableCell>{p.measured.length ? p.measured.join(', ') : <span className="text-muted-foreground">chưa đo</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </>
  )
}
