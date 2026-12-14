// Ô lời giao có gợi ý @: gõ @ là hiện danh sách nhân vật, bối cảnh, sản phẩm (GET /api/refs); chọn thì chèn mã @.
// Bên dưới hiện chip các @ đã giải được (POST /api/refs/resolve), nhân vật kèm vai (người @ trước là người nói chính).
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { RefItem } from '@aios/shared'
import { cn } from 'cn'
import { Textarea } from '@/components/ui/textarea'
import { ugcI18n } from '@/i18n/ugc'
import { ugcApi } from './ugc-api'

/** Đoạn "@abc" ngay trước con trỏ (chưa có dấu cách), hoặc null. */
function mentionAt(text: string, caret: number): { start: number; q: string } | null {
  const m = /(^|[\s(,;])@([\p{L}\p{N}_/-]{0,40})$/u.exec(text.slice(0, caret))
  return m ? { start: caret - m[2]!.length - 1, q: m[2]! } : null
}

function useDebounced<T>(v: T, ms: number): T {
  const [d, setD] = useState(v)
  useEffect(() => { const h = setTimeout(() => setD(v), ms); return () => clearTimeout(h) }, [v, ms])
  return d
}

export function Thumb({ item, className }: { item: Pick<RefItem, 'thumbUrl' | 'name'>; className?: string }) {
  return item.thumbUrl
    ? <img src={item.thumbUrl} alt="" className={cn('size-6 shrink-0 rounded-full object-cover', className)} />
    : <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold', className)}>{item.name.slice(0, 1)}</span>
}

export function MentionInput({ value, onChange, placeholder, id, castMax }: {
  value: string; onChange: (v: string) => void; placeholder?: string; id?: string; castMax: number
}) {
  const t = ugcI18n.useT()
  const ref = useRef<HTMLTextAreaElement>(null)
  const [at, setAt] = useState<{ start: number; q: string } | null>(null)
  const [hi, setHi] = useState(0)
  const q = useDebounced(at?.q ?? null, 120)
  const sugg = useQuery({ queryKey: ['refs', 'suggest', q], queryFn: () => ugcApi.refs(q ?? ''), enabled: q !== null, staleTime: 30_000 })
  const items = at ? (sugg.data?.items ?? []) : []
  const brief = useDebounced(value, 400)
  const res = useQuery({ queryKey: ['refs', 'resolve', brief], queryFn: () => ugcApi.resolve(brief), enabled: /@/.test(brief), staleTime: 30_000 })
  const resolved = /@/.test(value) ? (res.data?.resolved ?? []) : []
  const unresolved = /@/.test(value) ? (res.data?.unresolved ?? []) : []
  let castIdx = 0

  function sync(el: HTMLTextAreaElement) {
    setAt(mentionAt(el.value, el.selectionStart ?? el.value.length))
    setHi(0)
  }
  function pick(it: RefItem) {
    const el = ref.current
    if (!el || !at) return
    // thay đúng đoạn "@abc" đang gõ (không dựa vào vị trí con trỏ, có thể đã cũ)
    const end = at.start + 1 + at.q.length
    const next = `${value.slice(0, at.start)}${it.mention} ${value.slice(end).replace(/^\s+/, '')}`
    onChange(next)
    setAt(null)
    const pos = at.start + it.mention.length + 1
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(pos, pos) })
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Textarea ref={ref} id={id} rows={3} value={value} placeholder={placeholder}
          onChange={(e) => { onChange(e.target.value); sync(e.target) }}
          onClick={(e) => sync(e.currentTarget)}
          onBlur={() => setTimeout(() => setAt(null), 150)}
          onKeyDown={(e) => {
            if (!at || !items.length) return
            if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => (h + 1) % items.length) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => (h - 1 + items.length) % items.length) }
            else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(items[hi]!) }
            else if (e.key === 'Escape') setAt(null)
          }} />
        {at && (items.length || sugg.isFetched) ? (
          <div role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-[10px] border bg-popover p-1 shadow-md">
            {items.length ? items.map((it, i) => (
              <button key={`${it.kind}:${it.id}`} type="button" role="option" aria-selected={i === hi}
                onMouseDown={(e) => { e.preventDefault(); pick(it) }} onMouseEnter={() => setHi(i)}
                className={cn('flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-sm', i === hi && 'bg-accent')}>
                <Thumb item={it} />
                <span className="min-w-0 flex-1 truncate">{it.name}<span className="ml-1.5 text-xs text-muted-foreground">{it.mention}</span></span>
                <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{it.kindLabel}</span>
              </button>
            )) : <p className="px-2 py-1.5 text-xs text-muted-foreground">{t('mention.none')}</p>}
          </div>
        ) : null}
      </div>
      {resolved.length || unresolved.length ? (
        <div className="flex flex-wrap gap-1.5">
          {resolved.map((r) => {
            const isCast = r.kind === 'nhan-vat'
            const role = isCast ? (castIdx++ === 0 ? t('role.lead') : t('role.second')) : null
            const over = isCast && castIdx > castMax
            return (
              <span key={`${r.kind}:${r.id}`} className={cn('inline-flex items-center gap-1.5 rounded-full border bg-card py-0.5 pl-0.5 pr-2 text-xs', over && 'border-destructive text-destructive')}>
                <Thumb item={r} className="size-5" />
                <span className="font-medium">{r.mention}</span>
                <span className="text-muted-foreground">{role ?? r.kindLabel}</span>
              </span>
            )
          })}
          {unresolved.map((u) => (
            <span key={u.said} className="inline-flex items-center rounded-full border border-amber-500/50 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">
              {t('mention.unresolved', { m: u.said })}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}
