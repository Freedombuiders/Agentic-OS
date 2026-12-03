import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { LEARN_MILESTONES, type LearnCell, type LearnGroup } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { learnI18n } from '@/i18n/learn'
import { intlLocale, useLocale, type Locale } from '@/lib/i18n'
import { learnApi } from './learn-api'

const MILESTONE_KEYS = {
  '1h': 'milestone.1h',
  '6h': 'milestone.6h',
  '24h': 'milestone.24h',
  '3d': 'milestone.3d',
  '7d': 'milestone.7d',
  '28d': 'milestone.28d',
} as const

const pct = (v: number | null, locale: Locale) => (v === null ? '—' : `${v.toLocaleString(intlLocale(locale), { maximumFractionDigits: 2 })}%`)

/** Một ô: ER trung vị + số bài + nhãn ít mẫu / chưa thử / chưa đo. */
function CellView({ c }: { c: LearnCell }) {
  const t = learnI18n.useT()
  const locale = useLocale()
  if (c.notTried) return <Badge variant="outline">{t('analysis.notTried')}</Badge>
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {c.unmeasured ? <Badge variant="outline">{t('analysis.notMeasured')}</Badge> : <span className="font-medium">{pct(c.medianEr, locale)}</span>}
      <span className="text-xs text-muted-foreground">{t('analysis.postsCount', { n: c.n, posts: c.posts })}</span>
      {c.lowSample && <Badge variant="secondary">{t('analysis.lowSample')}</Badge>}
    </div>
  )
}

function GroupTable({ title, groups }: { title: string; groups: LearnGroup[] }) {
  const t = learnI18n.useT()
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {groups.length ? (
          <Table>
            <TableBody>{groups.map((g) => <TableRow key={g.key}><TableCell>{g.label}</TableCell><TableCell><CellView c={g} /></TableCell></TableRow>)}</TableBody>
          </Table>
        ) : <p className="text-sm text-muted-foreground">{t('analysis.noPosts')}</p>}
      </CardContent>
    </Card>
  )
}

export function AnalysisTab({ moc: defaultMoc }: { moc: string }) {
  const t = learnI18n.useT()
  const locale = useLocale()
  const [moc, setMoc] = useState(defaultMoc)
  const q = useQuery({ queryKey: ['learn', 'lab', moc], queryFn: () => learnApi.contentLab(moc, 90) })
  const stats = q.data?.stats
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">{t('analysis.compareLabel')}</span>
        <Select value={moc} onValueChange={setMoc}>
          <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
          <SelectContent>{LEARN_MILESTONES.map((m) => <SelectItem key={m} value={m}>{t(MILESTONE_KEYS[m])}</SelectItem>)}</SelectContent>
        </Select>
        {stats && <span className="text-muted-foreground">{t('analysis.totals', { posts: stats.totals.posts, measured: stats.totals.measured })}</span>}
      </div>
      {!stats ? <Skeleton className="h-48 w-full" /> : !stats.posts.length ? (
        <Card className="rounded-[14px] shadow-xs"><CardContent className="py-8 text-sm text-muted-foreground">{t('analysis.empty90d')}</CardContent></Card>
      ) : (
        <>
          <Card className="rounded-[14px] shadow-xs">
            <CardHeader><CardTitle className="text-base">{t('analysis.matrixTitle')}</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>{t('analysis.colFormat')}</TableHead>{stats.matrix.cols.map((c) => <TableHead key={c.key}>{c.label}</TableHead>)}</TableRow></TableHeader>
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
            <GroupTable title={t('analysis.byHook')} groups={stats.byHook} />
            <GroupTable title={t('analysis.byLength')} groups={stats.byLength} />
          </div>
          <Card className="rounded-[14px] shadow-xs">
            <CardHeader><CardTitle className="text-base">{t('analysis.postsTitle')}</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>{t('analysis.colPost')}</TableHead><TableHead>{t('analysis.colFormat')}</TableHead><TableHead>{t('analysis.colLength')}</TableHead><TableHead>{t('analysis.colPublished')}</TableHead><TableHead>{t('analysis.colEr')}</TableHead><TableHead>{t('analysis.colCheckpoints')}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {stats.posts.slice(0, 50).map((p) => (
                    <TableRow key={p.path}>
                      <TableCell className="max-w-72 truncate">{p.title}</TableCell>
                      <TableCell>{p.formatLabel}</TableCell>
                      <TableCell>{p.length ?? '—'}</TableCell>
                      <TableCell>{p.publishedAt?.slice(0, 10) ?? '—'}</TableCell>
                      <TableCell>{pct(p.er, locale)}</TableCell>
                      <TableCell>{p.measured.length ? p.measured.join(', ') : <span className="text-muted-foreground">{t('analysis.notMeasured')}</span>}</TableCell>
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
