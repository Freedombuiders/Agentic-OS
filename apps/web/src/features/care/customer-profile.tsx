import { useEffect, useState } from 'react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useCareMutations, useThreadDetail } from './care-api'

export function CustomerProfile({ conversationId }: { conversationId: number | null }) {
  const detail = useThreadDetail(conversationId)
  const { patchThread } = useCareMutations()
  const t = detail.data?.thread
  const [note, setNote] = useState('')
  useEffect(() => { if (t) setNote(t.note) }, [t?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return null
  const patch = (p: Parameters<typeof patchThread.mutate>[0]['patch']) => patchThread.mutate({ id: t.id, patch: p })
  return (
    <div className="space-y-4 overflow-y-auto p-4">
      <div className="flex items-center gap-3">
        <Avatar>
          {t.avatar ? <AvatarImage src={t.avatar} alt="" /> : null}
          <AvatarFallback>{t.name.slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="truncate font-medium">{t.name}</div>
          <div className="text-sm text-muted-foreground">{t.phone ?? 'Chưa có số điện thoại'}</div>
        </div>
      </div>
      <Separator />
      <div className="space-y-2 text-sm">
        <div className="font-medium">Trạng thái</div>
        {t.needsHuman ? (
          <div className="flex items-center justify-between gap-2 rounded border border-destructive/40 p-2">
            <Badge variant="destructive">Cần bạn</Badge>
            <Button size="sm" variant="outline" onClick={() => patch({ needsHuman: false })}>Trả lại cho bot</Button>
          </div>
        ) : null}
        {t.kind === 'dm' ? (
          <label className="flex items-center justify-between gap-2">
            Khách không nhận tin
            <Switch checked={t.optedOut} onCheckedChange={(v) => patch({ optedOut: v })} aria-label="Khách không nhận tin" />
          </label>
        ) : null}
      </div>
      <Separator />
      <div className="space-y-2 text-sm">
        <div className="font-medium">Ghi chú</div>
        <Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== t.note && patch({ note })} placeholder="Ghi chú về khách…" />
      </div>
      <Button size="sm" variant="outline" className="w-full" onClick={() => patch({ status: t.status === 'done' ? 'reply' : 'done' })}>
        {t.status === 'done' ? 'Mở lại hội thoại' : 'Đánh dấu đã xong'}
      </Button>
    </div>
  )
}
