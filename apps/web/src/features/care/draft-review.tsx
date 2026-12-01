import { useState } from 'react'
import { toast } from 'sonner'
import type { CareDraft } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { newRequestId, useCareMutations } from './care-api'

export function DraftReview({ draft }: { draft: CareDraft }) {
  const { approve, discard } = useCareMutations()
  const [text, setText] = useState(draft.text)
  const [editing, setEditing] = useState(false)
  const [requestId] = useState(newRequestId) // một nháp, một requestId: bấm đúp không gửi hai lần
  const busy = approve.isPending || discard.isPending

  const send = () =>
    approve.mutate(
      { id: draft.id, text: text !== draft.text ? text : undefined, requestId, expectedRevision: draft.revision },
      { onSuccess: () => toast.success('Đã gửi.'), onError: (e) => toast.error(e.message) },
    )

  return (
    <Card size="sm" className="m-3">
      <CardHeader>
        <CardTitle>Nháp của bot chờ duyệt</CardTitle>
        <CardDescription>Chỉ gửi khi bạn bấm duyệt.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {editing ? <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} /> : <p className="whitespace-pre-wrap text-sm">{text}</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy || !text.trim()} onClick={send}>{editing ? 'Sửa rồi gửi' : 'Duyệt gửi'}</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing((v) => !v)}>{editing ? 'Xong' : 'Sửa'}</Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => discard.mutate(draft.id, { onError: (e) => toast.error(e.message) })}
          >
            Bỏ
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
