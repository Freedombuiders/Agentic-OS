import { useMemo, useState } from 'react'
import { ArrowDownToLine, History, Link2, MessageCircleQuestion, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { BrainCommit } from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { brainApi, brainKeys, errMsg, fmtDateTime, useGraph, useNoteInfo } from './brain-api'
import { degrees, legend, neighbourhood } from './brain-graph'
import { noteName } from './brain-links'
import { GraphCanvas } from './graph-canvas'

function Section({ icon: Icon, title, children }: { icon: typeof Link2; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Icon className="size-4 text-muted-foreground" />{title}</h3>
      {children}
    </section>
  )
}
const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>

function LocalGraph({ folder, path, onOpen }: { folder: string; path: string; onOpen: (p: string) => void }) {
  const g = useGraph(folder)
  const sub = useMemo(() => (g.data ? neighbourhood(g.data, path) : null), [g.data, path])
  const groups = useMemo(() => (sub ? legend(sub, 'none') : []), [sub])
  const deg = useMemo(() => (sub ? degrees(sub) : new Map<string, number>()), [sub])
  if (g.isLoading) return <Skeleton className="h-48 w-full" />
  if (!sub || sub.nodes.length <= 1) return <Empty>Ghi chú này chưa nối với ghi chú nào.</Empty>
  return (
    <div className="h-52">
      <GraphCanvas key={`${folder}:${path}`} graph={sub} by="none" groups={groups} degree={deg} lit={null} gap={false} selected={path}
        onSelect={(p) => { if (p && p !== path) onOpen(p) }} compact />
    </div>
  )
}

/** Cột phải của màn Ghi chú: liên kết ngược, bot dùng hôm nay, lịch sử (hoàn tác), câu hỏi chưa trả lời, đồ thị nhỏ. */
export function NoteInfo({ folder, path, onOpen }: { folder: string; path: string; onOpen: (p: string) => void }) {
  const qc = useQueryClient()
  const info = useNoteInfo(folder, path)
  const [revert, setRevert] = useState<BrainCommit | null>(null)
  const doRevert = useMutation({
    mutationFn: (c: BrainCommit) => brainApi.revert(folder, path, c.hash),
    onSuccess: (f) => {
      qc.setQueryData(brainKeys.file(folder, path), f)
      void qc.invalidateQueries({ queryKey: brainKeys.noteInfo(folder, path) })
      toast.success('Đã hoàn tác ghi chú')
      setRevert(null)
    },
    onError: (e) => { toast.error(errMsg(e)); setRevert(null) },
  })

  return (
    <div className="space-y-5">
      <Section icon={Link2} title="Đồ thị quanh ghi chú"><LocalGraph folder={folder} path={path} onOpen={onOpen} /></Section>
      {info.isLoading ? <Skeleton className="h-40 w-full" /> : info.isError || !info.data ? (
        <Empty>Không tải được thông tin ghi chú. {errMsg(info.error)}</Empty>
      ) : (
        <>
          <Section icon={ArrowDownToLine} title="Ghi chú trỏ tới đây">
            {info.data.backlinks.length ? (
              <ul className="space-y-1">
                {info.data.backlinks.map((b) => (
                  <li key={b}><Button variant="link" className="h-auto min-h-11 justify-start px-0 text-left md:min-h-0" onClick={() => onOpen(b)}>{noteName(b)}</Button></li>
                ))}
              </ul>
            ) : <Empty>Chưa có ghi chú nào trỏ tới.</Empty>}
          </Section>

          <Section icon={Link2} title="Bot dùng hôm nay">
            {info.data.bots.length ? (
              <ul className="space-y-2">
                {info.data.bots.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-1.5 text-sm">
                    <span className="font-medium">{b.name}</span>
                    {b.paused ? <Badge variant="outline">Tạm dừng</Badge> : null}
                    {b.read ? <Badge variant="secondary">Đọc</Badge> : null}
                    {b.write ? <Badge variant="secondary">Ghi</Badge> : null}
                    <span className="ml-auto text-xs text-muted-foreground">{b.hitsToday} trúng · {b.missesToday} hụt</span>
                  </li>
                ))}
              </ul>
            ) : <Empty>Chưa bot nào có quyền với thư mục này.</Empty>}
          </Section>

          <Section icon={History} title="Lịch sử">
            {info.data.history.length ? (
              <ul className="space-y-2">
                {info.data.history.map((c, i) => (
                  <li key={c.hash} className="flex items-start gap-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="break-words">{c.message}</p>
                      <p className="text-xs text-muted-foreground">{fmtDateTime(c.at)} · {c.author}</p>
                    </div>
                    {i > 0 ? <Button size="sm" variant="outline" className="h-11 shrink-0 md:h-9" onClick={() => setRevert(c)}><Undo2 /> Hoàn tác</Button> : <Badge variant="outline">Hiện tại</Badge>}
                  </li>
                ))}
              </ul>
            ) : <Empty>Chưa có lịch sử. Lịch sử chỉ có khi thư mục là một kho git.</Empty>}
          </Section>

          <Section icon={MessageCircleQuestion} title="Câu bot chưa trả lời được">
            {info.data.questions.length ? (
              <ul className="space-y-1.5">
                {info.data.questions.map((q) => (
                  <li key={q.question} className="text-sm">
                    <span className="break-words">{q.question}</span>
                    <span className="ml-1 text-xs text-muted-foreground">({q.count} lần · {fmtDateTime(q.lastAt)})</span>
                  </li>
                ))}
              </ul>
            ) : <Empty>7 ngày qua không có câu nào bị thiếu kiến thức.</Empty>}
          </Section>
        </>
      )}

      <AlertDialog open={!!revert} onOpenChange={(o) => { if (!o) setRevert(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hoàn tác ghi chú về bản này?</AlertDialogTitle>
            <AlertDialogDescription>
              Nội dung ghi chú sẽ quay về bản &quot;{revert?.message}&quot; ({revert ? fmtDateTime(revert.at) : ''}). Việc hoàn tác cũng được ghi vào lịch sử nên có thể hoàn tác lại.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ</AlertDialogCancel>
            <AlertDialogAction disabled={doRevert.isPending} onClick={(e) => { e.preventDefault(); if (revert) doRevert.mutate(revert) }}>
              {doRevert.isPending ? 'Đang hoàn tác…' : 'Hoàn tác'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
