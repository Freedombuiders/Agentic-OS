import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { Loader2, MessageSquare } from 'lucide-react'
import { toast } from 'sonner'
import type { AgentTask, AgentTaskStatus, DreamVideoFull } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { BotSelect } from '@/features/care/bot-select'
import { studioApi } from './dream-api'

const STATUS_LABEL: Record<AgentTaskStatus, string> = {
  sent: 'Bot đang làm',
  needs_approval: 'Chờ anh duyệt',
  done: 'Đã có nội dung',
  error: 'Lỗi giao việc',
}

export function chatUrl(task: AgentTask): string {
  const q = new URLSearchParams({ bot: task.genbotBotId })
  if (task.thread) q.set('thread', task.thread)
  return `/genbot?${q.toString()}`
}

/** Việc clone mới nhất của từng video (id video → việc), tự làm mới mỗi 15 giây. */
export function useCloneTasks(): Map<string, AgentTask> {
  const q = useQuery({ queryKey: ['dream', 'clone-tasks'], queryFn: studioApi.cloneTasks, refetchInterval: 15000 })
  return new Map((q.data ?? []).map((t) => [t.subjectId, t]))
}

export function CloneStatusBadge({ task }: { task: AgentTask }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <Badge variant={task.status === 'error' ? 'destructive' : task.status === 'done' ? 'default' : 'secondary'}>{STATUS_LABEL[task.status]}</Badge>
      {task.status !== 'error' ? (
        <Link to={chatUrl(task)} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline">
          <MessageSquare className="size-3" /> Mở chat
        </Link>
      ) : null}
    </div>
  )
}

export function CloneVideoDialog({ video, open, onOpenChange }: { video: DreamVideoFull | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [note, setNote] = useState('')
  const tasks = useCloneTasks()
  const existing = video ? tasks.get(video.id) : undefined
  const bot = useQuery({ queryKey: ['dream', 'clone-bot'], queryFn: studioApi.getCloneBot, enabled: open })
  const cloneBot = bot.data

  const saveBot = useMutation({
    mutationFn: (id: string | null) => studioApi.saveCloneBot(id),
    onSuccess: (b) => qc.setQueryData(['dream', 'clone-bot'], b),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không lưu được bot.'),
  })
  const send = useMutation({
    mutationFn: () => studioApi.cloneVideo((video as DreamVideoFull).id, note.trim()),
    onSuccess: (task) => {
      void qc.invalidateQueries({ queryKey: ['dream', 'clone-tasks'] })
      if (task.status === 'error') {
        toast.error(task.error ?? 'Không giao được việc cho bot.')
        return
      }
      toast.success(`Đã giao ${task.botName}. Đang mở ô chat…`)
      setNote('')
      onOpenChange(false)
      navigate(chatUrl(task))
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không giao được việc cho bot.'),
  })

  const hasBot = !!cloneBot?.botId
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Clone video này</DialogTitle>
          <DialogDescription>Giao video cho bot làm lại thành nội dung của anh.</DialogDescription>
        </DialogHeader>
        {video ? (
          <div className="flex gap-3">
            {video.thumbnail ? <img src={video.thumbnail} alt="" referrerPolicy="no-referrer" className="h-16 w-28 shrink-0 rounded-md border object-cover" /> : null}
            <div className="min-w-0">
              <p className="line-clamp-2 text-sm font-medium">{video.title}</p>
              <p className="truncate text-xs text-muted-foreground">{video.channelHandle || video.channelName}</p>
            </div>
          </div>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor="clone-bot">Bot làm video</Label>
          <BotSelect id="clone-bot" value={cloneBot?.botId ?? null} onChange={(id) => saveBot.mutate(id)} noneLabel="Chưa chọn bot" />
          <p className="text-xs text-muted-foreground">Bot sẽ được bật "Acts as me" để dùng skill, trình duyệt khi nhận việc từ AIOS.</p>
          {hasBot && cloneBot?.actsAsOwner === false ? (
            <p className="text-xs text-destructive">Bot này chưa bật "Acts as me", có thể không dùng được skill và trình duyệt.</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="clone-note">Yêu cầu thêm (không bắt buộc)</Label>
          <Textarea id="clone-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: giọng vui, dưới 60 giây, đổi sang chủ đề của mình" />
        </div>
        {existing && existing.status !== 'error' ? (
          <div className="flex items-center justify-between gap-2 rounded-md border p-2">
            <CloneStatusBadge task={existing} />
            <Button size="sm" variant="outline" onClick={() => { onOpenChange(false); navigate(chatUrl(existing)) }}>Mở chat</Button>
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Huỷ</Button>
          <Button onClick={() => send.mutate()} disabled={!hasBot || !video || send.isPending || saveBot.isPending}>
            {send.isPending ? <Loader2 className="animate-spin" /> : null} {existing && existing.status !== 'error' ? 'Giao lại' : 'Giao bot clone'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
