import { useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import type { CareThread } from '@aios/shared'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { useCareMutations, useTags } from './care-api'

/**
 * Dải thẻ dưới khung chat: mọi thẻ của page/nick, thẻ đang gắn tô màu đậm. Bấm để gắn/gỡ
 * (thẻ Pancake được gắn trên Pancake trước, lỗi thì không đổi).
 */
export function ThreadTagBar({ thread }: { thread: CareThread }) {
  const tr = careI18n.useT()
  const tags = (useTags(thread.accountId).data?.tags ?? []).filter((x) => !x.archived || thread.tags.some((t) => t.id === x.id))
  const { setTags, createTag } = useCareMutations()
  const [name, setName] = useState('')
  const on = new Set(thread.tags.map((x) => x.id))

  const toggle = (id: number) => {
    const next = on.has(id) ? [...on].filter((x) => x !== id) : [...on, id]
    setTags.mutate({ id: thread.id, tagIds: next }, { onError: (e) => toast.error(e.message) })
  }
  const create = () => {
    const n = name.trim()
    if (!n) return
    createTag.mutate({ accountId: thread.accountId, name: n }, {
      onSuccess: (r) => { setName(''); setTags.mutate({ id: thread.id, tagIds: [...on, r.tag.id] }, { onError: (e) => toast.error(e.message) }) },
      onError: (e) => toast.error(e.message),
    })
  }

  return (
    <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-t bg-card px-2 py-1" role="group" aria-label={tr('tags.title')}>
      {tags.length === 0 ? <span className="truncate px-1 text-[11px] text-muted-foreground">{tr('tags.none')}</span> : null}
      {tags.map((x) => {
        const active = on.has(x.id)
        return (
          <button
            key={x.id}
            type="button"
            disabled={setTags.isPending}
            onClick={() => toggle(x.id)}
            aria-pressed={active}
            title={x.description || x.name}
            className={cn(
              'h-6 shrink-0 rounded-[5px] px-2 text-[11px] font-medium transition-opacity disabled:opacity-60',
              active ? 'text-white shadow-xs' : 'text-foreground/70 opacity-80 hover:opacity-100',
            )}
            style={active ? { backgroundColor: x.color ?? '#64748b' } : { backgroundColor: `${x.color ?? '#64748b'}26` }}
          >
            {x.name}
          </button>
        )
      })}
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" aria-label={tr('tags.new')} title={tr('tags.new')} className="ml-auto flex size-6 shrink-0 items-center justify-center rounded-[5px] text-muted-foreground hover:bg-muted">
            <Plus className="size-3.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent side="top" align="end" className="w-64 p-2">
          <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); create() }}>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={tr('tags.new')} className="h-8 text-sm" />
            <Button size="sm" type="submit" disabled={!name.trim() || createTag.isPending}>{tr('tags.create')}</Button>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  )
}
