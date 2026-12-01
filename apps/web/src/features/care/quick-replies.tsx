import { useState } from 'react'
import { Plus, Trash2, Zap } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

// Tin nhắn nhanh lưu trong trình duyệt này (tiện ích cá nhân, không cần đồng bộ).
const KEY = 'care.quickReplies'
const DEFAULTS = [
  'Dạ em chào anh/chị, em có thể hỗ trợ gì cho mình ạ?',
  'Anh/chị cho em xin số điện thoại để em gọi tư vấn kỹ hơn nhé.',
  'Em cảm ơn anh/chị đã quan tâm ạ!',
]

function load(): string[] {
  try {
    const raw = localStorage.getItem(KEY)
    const v = raw ? (JSON.parse(raw) as unknown) : null
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : DEFAULTS
  } catch {
    return DEFAULTS
  }
}
function save(list: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* trình duyệt chặn lưu: vẫn dùng được trong phiên */ }
}

export function QuickReplies({ onPick, disabled }: { onPick: (text: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [list, setList] = useState(load)
  const [adding, setAdding] = useState('')
  const update = (next: string[]) => { setList(next); save(next) }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label="Tin nhắn nhanh"
          title="Tin nhắn nhanh"
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-zalo disabled:opacity-40"
        >
          <Zap className="size-[18px]" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-96 p-0">
        <div className="border-b px-3 py-2 text-sm font-medium">Tin nhắn nhanh</div>
        <ul className="max-h-60 overflow-y-auto py-1">
          {list.length === 0 ? <li className="px-3 py-4 text-center text-sm text-muted-foreground">Chưa có mẫu nào.</li> : null}
          {list.map((t, i) => (
            <li key={`${i}-${t}`} className="group flex items-start gap-1 px-1">
              <button
                type="button"
                className="min-w-0 flex-1 rounded-md px-2 py-1.5 text-left text-sm hover:bg-zalo-soft"
                onClick={() => { onPick(t); setOpen(false) }}
              >
                <span className="line-clamp-2 whitespace-pre-wrap">{t}</span>
              </button>
              <button
                type="button"
                aria-label="Xoá mẫu"
                className="mt-1 rounded-md p-1 text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-destructive"
                onClick={() => update(list.filter((_, j) => j !== i))}
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-end gap-2 border-t p-2">
          <Textarea rows={2} className="min-h-0 text-sm" placeholder="Thêm mẫu mới…" value={adding} onChange={(e) => setAdding(e.target.value)} />
          <Button
            size="icon"
            variant="outline"
            aria-label="Thêm mẫu"
            disabled={!adding.trim()}
            onClick={() => { update([...list, adding.trim()]); setAdding('') }}
          >
            <Plus />
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
