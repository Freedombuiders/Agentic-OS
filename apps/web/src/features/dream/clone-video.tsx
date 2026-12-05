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
import { dreamI18n } from '@/i18n/dream'
import { studioApi } from './dream-api'

const STATUS_KEY = {
  queued: 'clone.status.queued',
  sent: 'clone.status.sent',
  needs_approval: 'clone.status.needs_approval',
  done: 'clone.status.done',
  error: 'clone.status.error',
} as const satisfies Record<AgentTaskStatus, keyof typeof dreamI18n.messages>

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
  const t = dreamI18n.useT()
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <Badge variant={task.status === 'error' ? 'destructive' : task.status === 'done' ? 'default' : 'secondary'}>{t(STATUS_KEY[task.status])}</Badge>
      {task.status !== 'error' ? (
        <Link to={chatUrl(task)} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline">
          <MessageSquare className="size-3" /> {t('clone.openChat')}
        </Link>
      ) : null}
    </div>
  )
}

export function CloneVideoDialog({ video, open, onOpenChange }: { video: DreamVideoFull | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = dreamI18n.useT()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [note, setNote] = useState('')
  const tasks = useCloneTasks()
  const existing = video ? tasks.get(video.id) : undefined
  // bài viết giao bot viết bài, video giao bot làm video (mỗi loại chọn bot riêng)
  const kind = video?.kind ?? 'video'
  const post = kind === 'post'
  const botKey = kind === 'post' ? ['dream', 'clone-bot', 'post'] : ['dream', 'clone-bot']
  const bot = useQuery({ queryKey: botKey, queryFn: () => studioApi.getCloneBotFor(kind), enabled: open })
  const cloneBot = bot.data

  const saveBot = useMutation({
    mutationFn: (id: string | null) => studioApi.saveCloneBot(id, kind),
    onSuccess: (b) => qc.setQueryData(botKey, b),
    onError: (e) => toast.error(e instanceof Error ? e.message : t('bot.saveError')),
  })
  const send = useMutation({
    mutationFn: () => studioApi.cloneVideo((video as DreamVideoFull).id, note.trim()),
    onSuccess: (task) => {
      void qc.invalidateQueries({ queryKey: ['dream', 'clone-tasks'] })
      if (task.status === 'error') {
        toast.error(task.error ?? t('clone.handoffError'))
        return
      }
      toast.success(t('clone.handoffSuccess', { bot: task.botName }))
      setNote('')
      onOpenChange(false)
      navigate(chatUrl(task))
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('clone.handoffError')),
  })

  const hasBot = !!cloneBot?.botId
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(post ? 'clone.titlePost' : 'clone.title')}</DialogTitle>
          <DialogDescription>{t(post ? 'clone.descPost' : 'clone.desc')}</DialogDescription>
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
          <Label htmlFor="clone-bot">{t(post ? 'clone.botLabelPost' : 'clone.botLabel')}</Label>
          <BotSelect id="clone-bot" value={cloneBot?.botId ?? null} onChange={(id) => saveBot.mutate(id)} noneLabel={t('clone.noBot')} />
          <p className="text-xs text-muted-foreground">{t('clone.actsHint')}</p>
          {hasBot && cloneBot?.actsAsOwner === false ? (
            <p className="text-xs text-destructive">{t('clone.actsWarn')}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="clone-note">{t('clone.noteLabel')}</Label>
          <Textarea id="clone-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t(post ? 'clone.notePlaceholderPost' : 'clone.notePlaceholder')} />
        </div>
        {existing && existing.status !== 'error' ? (
          <div className="flex items-center justify-between gap-2 rounded-[10px] border bg-inner p-2">
            <CloneStatusBadge task={existing} />
            <Button size="sm" variant="outline" onClick={() => { onOpenChange(false); navigate(chatUrl(existing)) }}>{t('clone.openChat')}</Button>
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button onClick={() => send.mutate()} disabled={!hasBot || !video || send.isPending || saveBot.isPending}>
            {send.isPending ? <Loader2 className="animate-spin" /> : null} {existing && existing.status !== 'error' ? t('clone.handoffAgain') : t('clone.handoffBtn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
