import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Textarea } from '@/components/ui/textarea'
import { formatTime, newRequestId, useCareMutations, useThreadDetail } from './care-api'
import { ThreadBotControls } from './thread-bot-controls'
import { DraftReview } from './draft-review'

export function ChatPanel({ conversationId, onBack }: { conversationId: number | null; onBack: () => void }) {
  const detail = useThreadDetail(conversationId)
  const { send, askBot, markRead } = useCareMutations()
  const [text, setText] = useState('')
  const [requestId, setRequestId] = useState(newRequestId)
  const endRef = useRef<HTMLDivElement>(null)
  const data = detail.data
  const lastId = data?.messages.at(-1)?.id

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [lastId, conversationId])
  useEffect(() => { setText(''); setRequestId(newRequestId()) }, [conversationId])
  useEffect(() => {
    if (conversationId != null && data && data.thread.unread > 0) markRead.mutate(conversationId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, data?.thread.unread])

  if (conversationId == null) {
    return <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">Chọn một hội thoại để xem.</div>
  }
  if (!data) {
    return <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">{detail.isError ? 'Không tải được hội thoại.' : 'Đang tải…'}</div>
  }
  const t = data.thread

  const submit = () => {
    const body = text.trim()
    if (!body || send.isPending) return
    send.mutate(
      { id: t.id, text: body, requestId },
      {
        onSuccess: () => { setText(''); setRequestId(newRequestId()) },
        // Lỗi (chặn, từ chối): đổi requestId để lần bấm sau là một yêu cầu mới.
        onError: (e) => { toast.error(e.message); setRequestId(newRequestId()) },
      },
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <Button size="icon" variant="ghost" className="lg:hidden" onClick={onBack} aria-label="Quay lại danh sách">
          <ArrowLeft />
        </Button>
        <span className="font-medium">{t.name}</span>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={askBot.isPending || t.kind === 'group'}
          onClick={() =>
            askBot.mutate(t.id, {
              onSuccess: (r) => (r.ok ? (r.action === 'reply' ? toast.success('Bot đã soạn nháp.') : toast.info(r.reason ?? 'Bot không soạn nháp.')) : toast.error(r.reason ?? 'Bot chưa soạn được.')),
              onError: (e) => toast.error(e.message),
            })
          }
        >
          {askBot.isPending ? 'Bot đang soạn…' : 'Nhờ bot soạn'}
        </Button>
      </div>
      <ThreadBotControls thread={t} />
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-2 p-4">
          {data.messages.length === 0 ? <p className="text-center text-sm text-muted-foreground">Chưa có tin nhắn.</p> : null}
          {data.messages.map((m) => {
            const mine = m.sender !== 'customer'
            return (
              <div key={m.id} className={`max-w-[80%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${mine ? 'self-end bg-primary text-primary-foreground' : 'self-start bg-muted'}`}>
                {m.text || <em className="opacity-70">[{m.kind === 'image' ? 'Ảnh' : m.kind === 'file' ? 'Tệp' : 'Tin đính kèm'}, chưa xem được trong app]</em>}
                <div className="mt-1 text-xs opacity-70">
                  {formatTime(m.sentAt)}
                  {m.sender === 'self' ? ' · gửi từ điện thoại' : m.sender === 'agent' ? ' · bot' : ''}
                </div>
              </div>
            )
          })}
          <div ref={endRef} />
        </div>
      </ScrollArea>
      {data.draft ? <DraftReview key={`${data.draft.id}-${data.draft.revision}`} draft={data.draft} /> : null}
      <div className="flex items-end gap-2 border-t p-3">
        <Textarea
          rows={2}
          placeholder={t.optedOut ? 'Khách đã nhờ không nhắn nữa.' : 'Nhập tin nhắn…'}
          value={text}
          disabled={t.optedOut}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit() } }}
        />
        <Button disabled={!text.trim() || send.isPending || t.optedOut} onClick={submit}>{send.isPending ? 'Đang gửi…' : 'Gửi'}</Button>
      </div>
    </div>
  )
}
