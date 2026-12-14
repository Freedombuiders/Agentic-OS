import { useEffect, useMemo, useRef, useState } from 'react'
import { ImageIcon, Plus, Search, Trash2, Zap } from 'lucide-react'
import { toast } from 'sonner'
import type { CareQuickReply } from '@aios/shared'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { useCareMutations, useQuickReplies } from './care-api'

// Mẫu trả lời nhanh: mẫu của page/nick lưu ở máy chủ (Pancake đồng bộ về + mẫu tạo trong AIOS),
// thêm mẫu cũ lưu trong trình duyệt (bản trước chỉ lưu ở đây).
const KEY = 'care.quickReplies'

function loadSaved(): string[] {
  try {
    const raw = localStorage.getItem(KEY)
    const v = raw ? (JSON.parse(raw) as unknown) : null
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
function save(list: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* trình duyệt chặn lưu: vẫn dùng được trong phiên */ }
}

/** Tìm không phân biệt dấu. */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

/** onPickReply: chọn mẫu của page (kèm ảnh); thiếu thì chỉ chèn chữ qua onPick. */
export function QuickReplies({ onPick, onPickReply, disabled, accountId }: { onPick: (text: string) => void; onPickReply?: (r: CareQuickReply) => void; disabled?: boolean; accountId?: string | null }) {
  const tr = careI18n.useT()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [topic, setTopic] = useState<string | null>(null)
  const [device, setDevice] = useState<string[]>(loadSaved)
  const [adding, setAdding] = useState('')
  const server = useQuickReplies(accountId ?? null)
  const { createQuickReply, deleteQuickReply } = useCareMutations()
  const all = server.data?.quickReplies ?? []

  const topics = useMemo(() => {
    const m = new Map<string, string | null>()
    for (const r of all) if (r.topic) m.set(r.topic, r.topicColor)
    return [...m.entries()]
  }, [all])
  const needle = fold(q.trim().replace(/^\//, ''))
  const match = (r: CareQuickReply) => (!topic || r.topic === topic) && (!needle || fold(`${r.shortcut} ${r.text}`).includes(needle))
  const shown = all.filter(match)
  const deviceShown = topic ? [] : device.filter((t) => !needle || fold(t).includes(needle))

  const pick = (text: string) => { onPick(text); setOpen(false); setQ('') }
  const add = () => {
    const text = adding.trim()
    if (!text) return
    if (accountId) {
      createQuickReply.mutate({ accountId, text }, { onSuccess: () => setAdding(''), onError: (e) => toast.error(e.message) })
    } else {
      const next = [...device, text]
      setDevice(next); save(next); setAdding('')
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={tr('quick.title')}
          title={tr('quick.title')}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-zalo disabled:opacity-40"
        >
          <Zap className="size-[18px]" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-[28rem] p-0">
        <div className="space-y-2 border-b p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('quick.search')} className="h-8 pl-7 text-sm" />
          </div>
          {topics.length ? (
            <div className="flex flex-wrap gap-1">
              <TopicChip active={topic === null} onClick={() => setTopic(null)}>{tr('quick.allTopics')}</TopicChip>
              {topics.map(([name, color]) => (
                <TopicChip key={name} active={topic === name} color={color} onClick={() => setTopic(topic === name ? null : name)}>{name}</TopicChip>
              ))}
            </div>
          ) : null}
        </div>
        <ul className="max-h-80 overflow-y-auto py-1">
          {shown.length === 0 && deviceShown.length === 0 ? <li className="px-3 py-4 text-center text-sm text-muted-foreground">{tr('quick.empty')}</li> : null}
          {shown.map((r) => {
            const images = r.parts.reduce((n, p) => n + p.images.length, 0)
            return (
              <li key={r.id} className="group flex items-start gap-1 px-1">
                <button type="button" className="min-w-0 flex-1 rounded-md px-2 py-1.5 text-left text-sm hover:bg-zalo-soft" onClick={() => { if (onPickReply) { onPickReply(r); setOpen(false); setQ('') } else pick(r.text) }}>
                  <span className="mb-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {r.shortcut ? <code className="rounded bg-muted px-1 font-mono">/{r.shortcut}</code> : null}
                    {r.topic ? <span className="rounded px-1 font-medium text-white" style={{ backgroundColor: r.topicColor ?? '#64748b' }}>{r.topic}</span> : null}
                    <span>{r.source === 'pancake' ? tr('quick.fromPancake') : tr('quick.mine')}</span>
                  </span>
                  <span className="line-clamp-3 whitespace-pre-wrap">{r.text}</span>
                  {images ? <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground"><ImageIcon className="size-3" />{tr('quick.withImages', { count: images })}</span> : null}
                </button>
                {r.source === 'local' ? (
                  <button
                    type="button"
                    aria-label={tr('quick.deleteAria')}
                    className="mt-1 rounded-md p-1 text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-destructive"
                    onClick={() => deleteQuickReply.mutate(r.id, { onError: (e) => toast.error(e.message) })}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                ) : null}
              </li>
            )
          })}
          {deviceShown.length ? <li className="px-3 pb-0.5 pt-2 text-[11px] font-medium text-muted-foreground">{tr('quick.onDevice')}</li> : null}
          {deviceShown.map((t, i) => (
            <li key={`d-${i}-${t}`} className="group flex items-start gap-1 px-1">
              <button type="button" className="min-w-0 flex-1 rounded-md px-2 py-1.5 text-left text-sm hover:bg-zalo-soft" onClick={() => pick(t)}>
                <span className="line-clamp-2 whitespace-pre-wrap">{t}</span>
              </button>
              <button
                type="button"
                aria-label={tr('quick.deleteAria')}
                className="mt-1 rounded-md p-1 text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-destructive"
                onClick={() => { const next = device.filter((x) => x !== t); setDevice(next); save(next) }}
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-end gap-2 border-t p-2">
          <Textarea rows={2} className="min-h-0 text-sm" placeholder={accountId ? tr('quick.addShared') : tr('quick.addPlaceholder')} value={adding} onChange={(e) => setAdding(e.target.value)} />
          <Button size="icon" variant="outline" aria-label={tr('quick.addAria')} disabled={!adding.trim() || createQuickReply.isPending} onClick={add}>
            <Plus />
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function TopicChip({ active, color, onClick, children }: { active: boolean; color?: string | null; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors', active ? 'border-transparent text-white' : 'bg-background text-muted-foreground hover:bg-muted')}
      style={active ? { backgroundColor: color ?? '#0f172a' } : undefined}
    >
      {children}
    </button>
  )
}

/** Xếp mẫu theo chữ sau "/": ký tự tắt bắt đầu bằng chữ gõ trước, rồi ký tự tắt chứa chữ gõ, rồi nội dung chứa chữ gõ. */
export function rankSlash(all: CareQuickReply[], q: string): CareQuickReply[] {
  const n = fold(q)
  if (!n) return all.slice(0, 40)
  const score = (r: CareQuickReply) => {
    const s = fold(r.shortcut)
    if (s.startsWith(n)) return 0
    if (s.includes(n)) return 1
    if (fold(r.text).includes(n)) return 2
    return -1
  }
  return all.map((r) => [r, score(r)] as const).filter(([, s]) => s >= 0).sort((a, b) => a[1] - b[1]).slice(0, 40).map(([r]) => r)
}

/** Gợi ý tin nhắn mẫu khi gõ "/" trong ô soạn (giống Pancake). */
export function SlashReplyList({ items, active, onPick, onHover }: { items: CareQuickReply[]; active: number; onPick: (r: CareQuickReply) => void; onHover: (i: number) => void }) {
  const tr = careI18n.useT()
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => { listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }) }, [active])
  return (
    <div ref={listRef} role="listbox" aria-label={tr('quick.title')} className="absolute bottom-full left-3 right-3 z-20 mb-1 max-h-72 min-w-[20rem] overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
      {items.length === 0 ? <p className="px-2 py-3 text-center text-sm text-muted-foreground">{tr('quick.empty')}</p> : null}
      {items.map((r, i) => {
        const images = r.parts.reduce((n, p) => n + p.images.length, 0)
        return (
          <button
            key={r.id}
            data-i={i}
            type="button"
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => { e.preventDefault(); onPick(r) }}
            onMouseEnter={() => onHover(i)}
            className={cn('flex w-full items-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm', i === active && 'bg-zalo-soft')}
          >
            <code className="mt-px shrink-0 rounded bg-muted px-1 font-mono text-[11px] text-muted-foreground">/{r.shortcut || '…'}</code>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 whitespace-pre-wrap">{r.text}</span>
              {r.topic || images ? (
                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  {r.topic ? <span className="rounded px-1 font-medium text-white" style={{ backgroundColor: r.topicColor ?? '#64748b' }}>{r.topic}</span> : null}
                  {images ? <><ImageIcon className="size-3" />{tr('quick.withImages', { count: images })}</> : null}
                </span>
              ) : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}
