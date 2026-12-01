import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Play } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { errMsg, expertsApi, fmtDay, fmtTime, RUN_LABEL, useOverview } from './experts-api'
import { PeopleTab } from './people-tab'
import { PostsTab } from './posts-tab'
import { ReportTab } from './report-tab'
import { SettingsTab } from './settings-tab'

const TABS = ['report', 'people', 'posts', 'settings'] as const
type Tab = (typeof TABS)[number]

export function ExpertsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: Tab = raw && (TABS as readonly string[]).includes(raw) ? (raw as Tab) : 'report'
  const qc = useQueryClient()
  const ov = useOverview()
  const [pending, setPending] = useState(false)
  const scan = useMutation({
    mutationFn: expertsApi.scanNow,
    onMutate: () => setPending(true),
    onSuccess: (r) => {
      toast.success(r.started ? 'Bắt đầu quét và viết báo cáo.' : 'Đang có một lượt chạy.')
      void qc.invalidateQueries({ queryKey: ['experts', 'overview'] })
    },
    onError: (e) => toast.error(errMsg(e)),
    onSettled: () => setPending(false),
  })
  const o = ov.data
  const running = o?.running ?? false
  const run = o?.today
  return (
    <Tabs value={tab} onValueChange={(t) => setParams(t === 'report' ? {} : { tab: t }, { replace: true })} className="p-4 lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="report">Báo cáo</TabsTrigger>
          <TabsTrigger value="people">Chuyên gia</TabsTrigger>
          <TabsTrigger value="posts">Bài nổi bật</TabsTrigger>
          <TabsTrigger value="settings">Cài đặt</TabsTrigger>
        </TabsList>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted-foreground">
            {running
              ? 'Đang quét…'
              : run
                ? `Hôm nay (${fmtDay(run.day)}): ${RUN_LABEL[run.status]}, ${run.scanned}/${run.accounts} tài khoản, ${run.newPosts} bài mới, lúc ${fmtTime(run.finishedAt ?? run.startedAt)}.`
                : o?.settings.enabled
                  ? `Quét tự động lúc ${o.settings.hour} giờ mỗi sáng.`
                  : 'Quét tự động đang tắt.'}
          </span>
          <Button size="sm" onClick={() => scan.mutate()} disabled={running || pending || (o?.people ?? 0) === 0}>
            {running || pending ? <Loader2 className="animate-spin" /> : <Play />} Quét ngay
          </Button>
        </div>
      </div>
      <TabsContent value="report" className="mt-3"><ReportTab /></TabsContent>
      <TabsContent value="people" className="mt-3"><PeopleTab /></TabsContent>
      <TabsContent value="posts" className="mt-3"><PostsTab /></TabsContent>
      <TabsContent value="settings" className="mt-3"><SettingsTab /></TabsContent>
    </Tabs>
  )
}
