import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/page-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AnalysisTab } from './analysis-tab'
import { learnApi, useLearnStatus } from './learn-api'
import { PendingTab, PlaybookTab } from './playbook-tab'
import { ScoreBox } from './score-box'
import { WeeklyTab } from './weekly-tab'

function FolderSetup({ folders, state, folder }: { folders: { id: string; name: string }[]; state: 'no-folder' | 'folder-missing'; folder: string }) {
  const qc = useQueryClient()
  const [pick, setPick] = useState('')
  const save = useMutation({
    mutationFn: () => learnApi.setConfig({ folder: pick }),
    onSuccess: () => { toast.success('Đã chọn thư mục. Máy bắt đầu ghi chú các bài đã đăng.'); void qc.invalidateQueries({ queryKey: ['learn'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Card className="mx-4 mt-4 max-w-xl lg:mx-6">
      <CardHeader><CardTitle>{state === 'no-folder' ? 'Chọn thư mục để bắt đầu' : 'Thư mục đã chọn không còn'}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {state === 'no-folder'
            ? 'Học từ bài đăng ghi mỗi bài đã đăng thành một ghi chú trong Kho kiến thức, rồi tính dạng bài nào hiệu quả. Chưa chọn thư mục thì module không đọc và không ghi gì.'
            : `Thư mục "${folder}" không còn trong Kho kiến thức. Chọn lại thư mục khác.`}
        </p>
        <div className="flex gap-2">
          <Select value={pick} onValueChange={setPick}>
            <SelectTrigger className="h-9 w-64"><SelectValue placeholder="Chọn thư mục" /></SelectTrigger>
            <SelectContent>{folders.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
          </Select>
          <Button className="h-9" disabled={!pick || save.isPending} onClick={() => save.mutate()}>Dùng thư mục này</Button>
        </div>
        {!folders.length && <p className="text-xs text-muted-foreground">Chưa có thư mục nào: thêm ở Kho kiến thức trước.</p>}
      </CardContent>
    </Card>
  )
}

export function LearnPage() {
  const qc = useQueryClient()
  const status = useLearnStatus()
  const sync = useMutation({
    mutationFn: learnApi.sync,
    onSuccess: (r) => {
      toast.success(`Đã đồng bộ: ${r.result.created} ghi chú mới, ${r.result.updated} cập nhật`)
      if (r.result.error) toast.warning(r.result.error)
      void qc.invalidateQueries({ queryKey: ['learn'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const s = status.data
  if (!s) return <div className="space-y-3 p-4 lg:p-6"><Skeleton className="h-10 w-72" /><Skeleton className="h-64 w-full" /></div>
  if (s.state !== 'ok') return <><PageHeader /><FolderSetup folders={s.folders} state={s.state} folder={s.folder} /></>
  return (
    <>
      <PageHeader
        description={`Ghi vào thư mục "${s.folderName ?? s.folder}" · ${s.notes} bài · ${s.lessons} bài học`}
        actions={
          <Button variant="outline" className="h-9" disabled={sync.isPending} onClick={() => sync.mutate()}>
            {sync.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}Đồng bộ ngay
          </Button>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-3 lg:px-6">
        <Tabs defaultValue="phan-tich" className="flex min-h-0 flex-1 flex-col gap-3">
          <TabsList className="h-9 shrink-0 flex-wrap self-start">
            <TabsTrigger value="phan-tich">Phân tích nội dung</TabsTrigger>
            <TabsTrigger value="bai-hoc">Sổ bài học</TabsTrigger>
            <TabsTrigger value="cho-duyet">Chờ duyệt</TabsTrigger>
            <TabsTrigger value="tuan">Tổng kết tuần</TabsTrigger>
          </TabsList>
          <TabsContent value="phan-tich" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
            <Alert>
              <AlertTitle>Số đo lấy từ Rocket AI</AlertTitle>
              <AlertDescription>Rocket hiện chỉ trả số bình luận của bài; chưa có reach, cảm xúc, chia sẻ nên chưa tính được ER. Ô nào chưa có số hiện "chưa đo", không ghi 0.</AlertDescription>
            </Alert>
            <AnalysisTab moc={s.moc} />
            <ScoreBox />
          </TabsContent>
          <TabsContent value="bai-hoc" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
            <PlaybookTab />
            <ScoreBox />
          </TabsContent>
          <TabsContent value="cho-duyet" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
            <PendingTab />
            <ScoreBox />
          </TabsContent>
          <TabsContent value="tuan" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
            <WeeklyTab />
            <ScoreBox />
          </TabsContent>
        </Tabs>
      </div>
    </>
  )
}
