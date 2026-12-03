import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { LearnWeekRow } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { learnI18n } from '@/i18n/learn'
import { learnApi } from './learn-api'

function WeekView({ row }: { row: LearnWeekRow }) {
  const t = learnI18n.useT()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['learn', 'week', row.year, row.week], queryFn: () => learnApi.week(row.year, row.week) })
  const [picked, setPicked] = useState<number[]>([])
  const approve = useMutation({
    mutationFn: () => learnApi.approve(row.year, row.week, picked),
    onSuccess: () => { toast.success(t('weekly.approvedToast')); void qc.invalidateQueries({ queryKey: ['learn'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  const w = q.data
  if (!w) return <Skeleton className="h-40 w-full" />
  // Phần số và lời nằm trong ghi chú; bỏ khối kế hoạch (hiện riêng bên dưới để chọn).
  const text = w.body.replace(/## Đề xuất tuần này[\s\S]*$/, '').trim()
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader><CardTitle className="text-base">{t('weekly.header', { week: w.week, year: w.year, from: w.from, to: w.to })}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <pre className="whitespace-pre-wrap font-sans text-sm">{text}</pre>
        <div className="space-y-2">
          <div className="font-medium">{t('weekly.proposalsTitle')}</div>
          {w.plan.length ? w.plan.map((p, i) => (
            <label key={i} className="flex items-start gap-2 text-sm">
              <Checkbox disabled={w.approved} checked={w.approved ? false : picked.includes(i)} onCheckedChange={(c) => setPicked((s) => (c ? [...s, i] : s.filter((x) => x !== i)))} />
              <span>{p.viec}{p.ly_do && <span className="text-muted-foreground"> — {p.ly_do}</span>}</span>
            </label>
          )) : <p className="text-sm text-muted-foreground">{t('weekly.noProposals')}</p>}
          {w.plan.length > 0 && (w.approved ? <Badge>{t('weekly.approved')}</Badge> : (
            <Button className="h-9" disabled={!picked.length || approve.isPending} onClick={() => approve.mutate()}>{t('weekly.approveBtn')}</Button>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function WeeklyTab() {
  const t = learnI18n.useT()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['learn', 'weeks'], queryFn: learnApi.weeks })
  const [sel, setSel] = useState<string | null>(null)
  const run = useMutation({
    mutationFn: learnApi.runWeekly,
    onSuccess: (r) => { toast.success(r.result?.created ? t('weekly.wroteToast') : t('weekly.existsToast')); void qc.invalidateQueries({ queryKey: ['learn'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  const rows = q.data ?? []
  const cur = rows.find((r) => `${r.year}-${r.week}` === sel) ?? rows[0]
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" className="h-9" disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending && <Loader2 className="animate-spin" />}{t('weekly.writeBtn')}</Button>
        {rows.map((r) => (
          <Button key={`${r.year}-${r.week}`} variant={r === cur ? 'default' : 'outline'} className="h-9" onClick={() => setSel(`${r.year}-${r.week}`)}>{t('weekly.weekBtn', { week: r.week })}</Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t('weekly.autoHint')}</p>
      {!q.data ? <Skeleton className="h-40 w-full" /> : cur ? <WeekView key={`${cur.year}-${cur.week}`} row={cur} /> : (
        <Card className="rounded-[14px] shadow-xs"><CardContent className="py-8 text-sm text-muted-foreground">{t('weekly.empty')}</CardContent></Card>
      )}
    </div>
  )
}
