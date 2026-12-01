import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import type { LearnLesson, LearnProposal, LearnState } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { learnApi } from './learn-api'

const STATE_LABEL: Record<LearnState, string> = { 'gia-thuyet': 'Giả thuyết', 'dang-thu': 'Đang thử', 'da-kiem-chung': 'Đã kiểm chứng', 'bi-bac-bo': 'Bị bác bỏ' }
const NEXT: Record<LearnState, Array<{ to: LearnState; label: string }>> = {
  'gia-thuyet': [{ to: 'dang-thu', label: 'Bắt đầu thử' }, { to: 'bi-bac-bo', label: 'Bác bỏ' }],
  'dang-thu': [{ to: 'da-kiem-chung', label: 'Đã kiểm chứng' }, { to: 'bi-bac-bo', label: 'Bác bỏ' }],
  'da-kiem-chung': [{ to: 'dang-thu', label: 'Quay lại thử' }, { to: 'bi-bac-bo', label: 'Bác bỏ' }],
  'bi-bac-bo': [{ to: 'gia-thuyet', label: 'Mở lại' }],
}

function NewLessonDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const save = useMutation({
    mutationFn: () => learnApi.createLesson({ title, text, area: 'noi-dung' }),
    onSuccess: () => { toast.success('Đã thêm giả thuyết'); setTitle(''); setText(''); onOpenChange(false); void qc.invalidateQueries({ queryKey: ['learn'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Thêm giả thuyết</DialogTitle><DialogDescription>Ghi thành ghi chú bài học trong Kho kiến thức. Thêm bằng chứng và quy tắc kiểm được ngay trong ghi chú đó.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="ln-title">Tiêu đề</Label><Input id="ln-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Video dưới 45 giây tốt hơn" /></div>
          <div className="space-y-1.5"><Label htmlFor="ln-text">Mô tả</Label><Textarea id="ln-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} /></div>
        </div>
        <DialogFooter><Button className="h-9" disabled={title.trim().length < 3 || save.isPending} onClick={() => save.mutate()}>Thêm</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function LessonCard({ l, onChanged }: { l: LearnLesson; onChanged: () => void }) {
  const move = useMutation({
    mutationFn: (to: LearnState) => learnApi.transition(l.path, to),
    onSuccess: onChanged,
    onError: (e: Error) => toast.error(e.message),
  })
  const confirm = useMutation({ mutationFn: () => learnApi.confirm(l.path), onSuccess: () => { toast.success('Đã xác nhận'); onChanged() }, onError: (e: Error) => toast.error(e.message) })
  return (
    <Card>
      <CardContent className="space-y-2 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{l.title}</span>
          <Badge variant={l.state === 'da-kiem-chung' ? 'default' : 'secondary'}>{STATE_LABEL[l.state]}</Badge>
          <Badge variant="outline">{l.areaLabel}</Badge>
          {l.proposedBy && <Badge variant="outline">Bot đề xuất</Badge>}
        </div>
        {l.summary && <p className="text-sm text-muted-foreground">{l.summary}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>Bằng chứng còn tồn tại: {l.liveEvidence}/{l.evidence.length}</span>
          {l.ruleText.length > 0 && <span>Quy tắc: {l.ruleText.join('; ')}</span>}
          {l.trial && (
            <span>
              Thử: {l.trial.measured}/{l.trial.threshold} bài đã đo ở mốc {l.trial.label}
              {l.trial.medianEr !== null && ` · ER trung vị ${l.trial.medianEr}% so với kênh ${l.trial.channelMedian ?? '—'}%`}
              {l.trial.measured < 5 && l.trial.measured > 0 ? ' (thăm dò)' : ''}
            </span>
          )}
        </div>
        {l.state === 'da-kiem-chung' && !l.ownerVerified && (
          <p className="text-xs text-amber-600">Bài học này tự sửa tay thành "Đã kiểm chứng": chưa dùng để chấm bản nháp cho tới khi bạn xác nhận.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {NEXT[l.state].map((n) => <Button key={n.to} variant="outline" className="h-9" disabled={move.isPending} onClick={() => move.mutate(n.to)}>{n.label}</Button>)}
          {l.state === 'da-kiem-chung' && !l.ownerVerified && <Button className="h-9" disabled={confirm.isPending} onClick={() => confirm.mutate()}>Xác nhận đã kiểm chứng</Button>}
        </div>
      </CardContent>
    </Card>
  )
}

export function PlaybookTab() {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const q = useQuery({ queryKey: ['learn', 'playbook'], queryFn: learnApi.playbook })
  const changed = () => void qc.invalidateQueries({ queryKey: ['learn'] })
  const evaluate = useMutation({ mutationFn: learnApi.evaluate, onSuccess: (r) => { toast.success(`Đã xét lại: ${r.moved.length} bài học chuyển trạng thái, ${r.proposed} đề xuất mới`); changed() } })
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button className="h-9" onClick={() => setOpen(true)}><Plus />Thêm giả thuyết</Button>
        <Button variant="outline" className="h-9" disabled={evaluate.isPending} onClick={() => evaluate.mutate()}>{evaluate.isPending && <Loader2 className="animate-spin" />}Xét lại ngay</Button>
      </div>
      {!q.data ? <Skeleton className="h-40 w-full" /> : q.data.lessons.length ? q.data.lessons.map((l) => <LessonCard key={l.path} l={l} onChanged={changed} />) : (
        <Card><CardContent className="py-8 text-sm text-muted-foreground">Chưa có bài học nào. Thêm giả thuyết, hoặc để bot đề xuất ở tab Chờ duyệt. Máy tự chuyển sang "Đang thử" khi đủ 3 bằng chứng; "Đã kiểm chứng" luôn do bạn bấm.</CardContent></Card>
      )}
      <NewLessonDialog open={open} onOpenChange={setOpen} />
    </div>
  )
}

function ProposalCard({ p, onChanged }: { p: LearnProposal; onChanged: () => void }) {
  const accept = useMutation({ mutationFn: () => learnApi.accept(p.id), onSuccess: () => { toast.success('Đã áp dụng'); onChanged() }, onError: (e: Error) => toast.error(e.message) })
  const dismiss = useMutation({ mutationFn: () => learnApi.dismiss(p.id), onSuccess: onChanged, onError: (e: Error) => toast.error(e.message) })
  return (
    <Card>
      <CardContent className="space-y-2 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{p.title}</span>
          {p.kind === 'new' ? <Badge variant="secondary">Giả thuyết mới</Badge> : <Badge variant="secondary">{p.from ? STATE_LABEL[p.from] : ''} → {p.to ? STATE_LABEL[p.to] : ''}</Badge>}
          <span className="text-xs text-muted-foreground">{p.proposedBy}</span>
        </div>
        {p.draft?.text && <p className="text-sm">{p.draft.text}</p>}
        <p className="text-sm text-muted-foreground">{p.reason}</p>
        <div className="flex gap-2">
          <Button className="h-9" disabled={accept.isPending} onClick={() => accept.mutate()}>Duyệt</Button>
          <Button variant="outline" className="h-9" disabled={dismiss.isPending} onClick={() => dismiss.mutate()}>Bỏ</Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function PendingTab() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['learn', 'pending'], queryFn: learnApi.pending })
  const changed = () => void qc.invalidateQueries({ queryKey: ['learn'] })
  const suggest = useMutation({
    mutationFn: learnApi.suggest,
    onSuccess: (r) => { if (r.note) toast.info(r.note); else toast.success(`Bot đề xuất ${r.added} giả thuyết`); changed() },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <div className="space-y-3">
      <Button variant="outline" className="h-9" disabled={suggest.isPending} onClick={() => suggest.mutate()}>
        {suggest.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}Nhờ bot đề xuất
      </Button>
      <p className="text-xs text-muted-foreground">Không có gì được áp dụng khi bạn chưa bấm Duyệt.</p>
      {!q.data ? <Skeleton className="h-32 w-full" /> : q.data.length ? q.data.map((p) => <ProposalCard key={p.id} p={p} onChanged={changed} />) : (
        <Card><CardContent className="py-8 text-sm text-muted-foreground">Không có mục nào chờ duyệt.</CardContent></Card>
      )}
    </div>
  )
}
