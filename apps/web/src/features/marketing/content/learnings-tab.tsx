import { useState } from 'react'
import type { ContentAxisGroup } from '@aios/shared'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { marketingI18n } from '@/i18n/marketing'
import { ErrorCard } from '../mkt-common'
import { fmtEr, fmtInt, useLearnings } from './content-api'

const byEr = (a: ContentAxisGroup, b: ContentAxisGroup) =>
  a.medianEr == null ? (b.medianEr == null ? 0 : 1) : b.medianEr == null ? -1 : b.medianEr - a.medianEr

function AxisTable({ title, rows }: { title: string; rows: ContentAxisGroup[] }) {
  const t = marketingI18n.useT()
  const sorted = [...rows].sort(byEr)
  const best = sorted[0]?.medianEr != null ? sorted[0].key : null
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {!sorted.length ? <p className="text-sm text-muted-foreground">{t('common.noDataYet')}</p> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('learnings.col.group')}</TableHead><TableHead className="text-right">{t('learnings.col.posts')}</TableHead><TableHead className="text-right">{t('learnings.col.measured')}</TableHead>
                <TableHead className="text-right">{t('learnings.col.medianEr')}</TableHead><TableHead className="text-right">{t('learnings.col.medianReach')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((g) => (
                <TableRow key={g.key} className={cn(g.key === best && 'bg-ok')}>
                  <TableCell className="font-medium">{g.label}</TableCell>
                  <TableCell className="text-right">{fmtInt(g.n)}</TableCell>
                  <TableCell className="text-right">{fmtInt(g.measured)}</TableCell>
                  <TableCell className="text-right">{fmtEr(g.medianEr)}</TableCell>
                  <TableCell className="text-right">{fmtInt(g.medianReach)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

export function LearningsTab() {
  const t = marketingI18n.useT()
  const [days, setDays] = useState('90')
  const q = useLearnings(Number(days))
  const l = q.data?.learnings
  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="h-9 w-40" aria-label={t('learnings.timeRangeAria')}><SelectValue /></SelectTrigger>
          <SelectContent>
            {[30, 90, 180].map((d) => <SelectItem key={d} value={String(d)}>{t('common.lastDays', { n: d })}</SelectItem>)}
          </SelectContent>
        </Select>
        {l && <p className="text-sm text-muted-foreground">{t('learnings.totals', { contents: fmtInt(l.totals.contents), published: fmtInt(l.totals.published), measured: fmtInt(l.totals.measured) })}</p>}
      </div>
      {q.isPending ? <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
        : q.isError ? <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
        : l && (
          <>
            {q.data.note && <p className="rounded-md border px-3 py-2 text-xs text-muted-foreground">{q.data.note}</p>}
            <p className="text-xs text-muted-foreground">{t('learnings.mediansNote', { moc: l.moc })}</p>
            <div className="grid gap-4 xl:grid-cols-2">
              <AxisTable title={t('contentSheet.field.scriptType')} rows={l.byScriptType} />
              <AxisTable title={t('contentSheet.field.hookType')} rows={l.byHookType} />
              <AxisTable title={t('contentSheet.field.pillar')} rows={l.byPillar} />
              <AxisTable title={t('contentSheet.field.4a')} rows={l.byFormat4a} />
            </div>
            <Card className="rounded-[14px] shadow-xs">
              <CardHeader><CardTitle className="text-base">{t('learnings.verifiedTitle')}</CardTitle></CardHeader>
              <CardContent>
                {!l.verifiedLessons.length ? <p className="text-sm text-muted-foreground">{t('learnings.verifiedEmpty')}</p> : (
                  <ul className="space-y-3">
                    {l.verifiedLessons.map((v) => (
                      <li key={v.path}><p className="text-sm font-medium">{v.title}</p><p className="text-xs text-muted-foreground">{v.summary}</p></li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
    </div>
  )
}
