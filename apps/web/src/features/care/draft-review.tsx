import { useState } from 'react'
import { Pencil, Send, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import type { CareDraft } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { careI18n } from '@/i18n/care'
import { newRequestId, useCareMutations } from './care-api'

/** Nháp của bot hiện như một bong bóng chờ duyệt ở cuối hội thoại (phía mình, viền nét đứt). */
export function DraftReview({ draft }: { draft: CareDraft }) {
  const t = careI18n.useT()
  const { approve, discard } = useCareMutations()
  const [text, setText] = useState(draft.text)
  const [editing, setEditing] = useState(false)
  const [requestId] = useState(newRequestId) // một nháp, một requestId: bấm đúp không gửi hai lần
  const [dropped, setDropped] = useState<string[]>([])
  const images = draft.images.filter((im) => !dropped.includes(im.slug))
  const busy = approve.isPending || discard.isPending

  const send = () =>
    approve.mutate(
      { id: draft.id, text: text !== draft.text ? text : undefined, requestId, expectedRevision: draft.revision, images: images.map((im) => im.slug) },
      {
        onSuccess: (r) => {
          if (r.imageErrors?.length) toast.warning(t('draft.imageErrors', { count: r.imageErrors.length, errors: r.imageErrors.join('; ') }))
          else toast.success(t('draft.sent'))
        }, onError: (e) => toast.error(e.message) },
    )

  return (
    <div className="flex justify-end px-4 pb-3">
      <div className="w-full max-w-[75%] rounded-lg border border-dashed border-zalo/60 bg-background/80 p-3 shadow-sm">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-zalo">
          <Sparkles className="size-3.5" />
          {t('draft.header')}
        </div>
        {editing ? (
          <Textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={3} className="bg-background text-[15px]" />
        ) : (
          <p className="text-[15px] leading-[1.4] whitespace-pre-wrap">{text}</p>
        )}
        {images.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {images.map((im) => (
              <div key={im.slug} className="relative">
                <img src={im.url} alt={im.name} title={im.name} referrerPolicy="no-referrer" className="h-20 rounded object-cover" />
                <button
                  type="button"
                  aria-label={t('draft.removeImage', { name: im.name })}
                  disabled={busy}
                  onClick={() => setDropped((d) => [...d, im.slug])}
                  className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground/80 text-background hover:bg-foreground"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 flex flex-wrap justify-end gap-1.5">
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => discard.mutate(draft.id, { onError: (e) => toast.error(e.message) })}>
            <X />
            {t('draft.discard')}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing((v) => !v)}>
            <Pencil />
            {editing ? t('common.done') : t('common.edit')}
          </Button>
          <Button size="sm" disabled={busy || !text.trim()} onClick={send} className="bg-zalo text-white hover:bg-zalo/90">
            <Send />
            {text !== draft.text ? t('draft.editAndSend') : t('draft.approveAndSend')}
          </Button>
        </div>
      </div>
    </div>
  )
}
