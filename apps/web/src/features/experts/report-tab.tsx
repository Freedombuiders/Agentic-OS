import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { EXPERT_FORMAT_LABEL, type ExpertSignal } from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { errMsg, expertsApi, fmtDay, fmtNum, fmtRatio, PLATFORM_LABEL, SIGNAL_LABEL, useOverview } from './experts-api'

function SignalLine({ s }: { s: ExpertSignal }) {
  const what = [s.title, s.text].filter(Boolean).join(' · ').replace(/\s+/g, ' ').slice(0, 220)
  return (
    <li className="flex flex-wrap items-start gap-x-2 gap-y-1 text-sm">
      <Badge variant="outline">{s.id}</Badge>
      <span className="text-muted-foreground">{PLATFORM_LABEL[s.platform]} · {SIGNAL_LABEL[s.type]} · {s.people.join(', ')}</span>
      {s.ratio ? <Badge variant="secondary">{fmtRatio(s.ratio)}</Badge> : null}
      {s.engagement !== null && s.type !== 'co_star' ? <span className="text-xs text-muted-foreground">{fmtNum(s.engagement)} {s.type === 'new_repo' ? 'sao' : 'tương tác'}</span> : null}
      <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
        <span className="line-clamp-1 max-w-[28rem]">{what || s.url}</span><ExternalLink className="size-3 shrink-0" />
      </a>
    </li>
  )
}

export function ReportTab() {
  const qc = useQueryClient()
  const ov = useOverview()
  const list = useQuery({ queryKey: ['experts', 'reports'], queryFn: expertsApi.reports })
  const [day, setDay] = useState<string | null>(null)
  const current = (day && list.data?.some((r) => r.day === day) ? day : null) ?? list.data?.[0]?.day ?? null
  const report = useQuery({ queryKey: ['experts', 'report', current], queryFn: () => expertsApi.report(current!), enabled: !!current })
  const rerun = useMutation({
    mutationFn: () => expertsApi.rerun(current!),
    onSuccess: () => { toast.success('Đang viết lại báo cáo.'); void qc.invalidateQueries({ queryKey: ['experts', 'overview'] }) },
    onError: (e) => toast.error(errMsg(e)),
  })
  const running = ov.data?.running ?? false

  if (list.isLoading) return <Skeleton className="h-48 w-full" />
  if (!current) {
    return (
      <Card>
        <CardContent className="space-y-1 py-8 text-center text-sm text-muted-foreground">
          <p>Chưa có báo cáo nào.</p>
          <p>Thêm chuyên gia ở tab Chuyên gia, chọn bot ở tab Cài đặt, rồi bấm Quét ngay.</p>
        </CardContent>
      </Card>
    )
  }
  const r = report.data
  const byId = new Map((r?.signals ?? []).map((s) => [s.id, s]))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={current} onValueChange={setDay}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            {list.data!.map((x) => <SelectItem key={x.day} value={x.day}>{fmtDay(x.day)}{x.title ? ` · ${x.title.slice(0, 40)}` : ''}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={() => rerun.mutate()} disabled={running || rerun.isPending}>
          {running ? <Loader2 className="animate-spin" /> : <RefreshCw />} Viết lại báo cáo
        </Button>
        {r?.botName ? <span className="text-xs text-muted-foreground">Bot: {r.botName}</span> : null}
        {r?.notePath ? <span className="text-xs text-muted-foreground">Đã ghi vào Kho kiến thức: {r.notePath}</span> : null}
      </div>
      {report.isLoading || !r ? <Skeleton className="h-48 w-full" /> : (
        <>
          <Card>
            <CardHeader><CardTitle>{r.title ?? 'Báo cáo chuyên gia'}</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              {r.answer?.tom_tat ? <p>{r.answer.tom_tat}</p> : null}
              {r.status === 'empty' ? <p className="text-muted-foreground">Hôm nay chưa có tín hiệu nổi bật nên chưa nhờ bot viết báo cáo.</p> : null}
              {r.reason ? <Alert><AlertDescription>{r.reason}</AlertDescription></Alert> : null}
            </CardContent>
          </Card>
          {r.answer?.chu_de.map((t, i) => (
            <Card key={`${t.ten}-${i}`}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                  {i + 1}. {t.ten}
                  <Badge variant="secondary">{EXPERT_FORMAT_LABEL[t.dinh_dang]}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {t.vi_sao ? <p>{t.vi_sao}</p> : null}
                {t.y_tuong_video ? <p><span className="font-medium">Ý tưởng video:</span> {t.y_tuong_video}</p> : null}
                {t.hook ? <p><span className="font-medium">Câu mở đầu:</span> {t.hook}</p> : null}
                <ul className="space-y-1 border-t pt-2">
                  {t.nguon.map((id) => byId.get(id)).filter((s): s is ExpertSignal => !!s).map((s) => <SignalLine key={s.id} s={s} />)}
                </ul>
              </CardContent>
            </Card>
          ))}
          {r.signals.length ? (
            <Card>
              <CardHeader><CardTitle className="text-base">Tất cả tín hiệu ({r.signals.length})</CardTitle></CardHeader>
              <CardContent><ul className="space-y-1.5">{r.signals.map((s) => <SignalLine key={s.id} s={s} />)}</ul></CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  )
}
