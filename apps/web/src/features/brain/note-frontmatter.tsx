import { ChevronRight } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import { brainI18n } from '@/i18n/brain'
import { resolveBrainLink } from './brain-links'

export type FmValue = string | string[]
export interface Frontmatter {
  entries: [string, FmValue][]
}

const unquote = (v: string) => v.trim().replace(/^(["'])([\s\S]*)\1$/, '$2')

function inlineList(v: string): string[] {
  const body = v.trim().slice(1, -1)
  // tách theo dấu phẩy nhưng giữ nguyên [[...]] và chuỗi trong ngoặc kép
  const out: string[] = []
  let cur = ''
  let depth = 0
  let quote = ''
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!
    if (quote) {
      if (c === quote) quote = ''
    } else if (c === '"' || c === "'") quote = c
    else if (body.startsWith('[[', i)) depth++
    else if (body.startsWith(']]', i) && depth) depth--
    if (c === ',' && !depth && !quote) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out.map(unquote).filter(Boolean)
}

/** Tách khối YAML đầu ghi chú (xử lý BOM, CRLF). */
export function splitFrontmatter(raw: string): { fm: Frontmatter | null; body: string } {
  const text = raw.replace(/^\uFEFF/, '')
  const m = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(text)
  if (!m) return { fm: null, body: text }
  const entries: [string, FmValue][] = []
  const lines = (m[1] ?? '').split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const km = /^([^\s#:][^:]*?)\s*:(?:\s+(.*)|\s*)$/.exec(lines[i]!)
    if (!km) continue
    const key = km[1]!.trim()
    const val = (km[2] ?? '').trim()
    if (!val || /^[|>][+-]?$/.test(val)) {
      const items: string[] = []
      const block: string[] = []
      while (i + 1 < lines.length && /^(?:\s+\S|\s*-(?:\s|$))/.test(lines[i + 1]!)) {
        const l = lines[++i]!
        const li = /^\s*-\s*(.*)$/.exec(l)
        if (li && !val) items.push(unquote(li[1]!))
        else block.push(l.trim())
      }
      if (items.length) entries.push([key, items.filter(Boolean)])
      else entries.push([key, val ? block.join(val.startsWith('>') ? ' ' : '\n') : ''])
    } else if (val.startsWith('[') && val.endsWith(']')) entries.push([key, inlineList(val)])
    else entries.push([key, unquote(val)])
  }
  return { fm: { entries }, body: text.slice(m[0].length) }
}

interface Props {
  fm: Frontmatter
  source: string
  ids: ReadonlySet<string>
  onOpen: (path: string) => void
}

/** Chữ có [[liên kết]] bấm được. */
function Rich({ value, source, ids, onOpen }: { value: string } & Omit<Props, 'fm'>): ReactNode {
  const t = brainI18n.useT()
  const parts = value.split(/(\[\[[^\]]+\]\])/g)
  return parts.map((p, i) => {
    const m = /^\[\[([^\]|]+)(?:\|([^\]]*))?\]\]$/.exec(p)
    if (!m) return <Fragment key={i}>{p}</Fragment>
    const target = resolveBrainLink(m[1]!.trim(), source, ids, true)
    const label = m[2]?.trim() || m[1]!.split('#')[0]!.split('/').pop()!.trim()
    return target ? (
      <button key={i} type="button" onClick={() => onOpen(target)} className="cursor-pointer text-primary underline underline-offset-2">{label}</button>
    ) : (
      <span key={i} className="text-muted-foreground" title={t('markdown.noteMissing')}>{label}</span>
    )
  })
}

/** Khối "Thuộc tính" giống Properties của Obsidian. */
export function NoteFrontmatter({ fm, source, ids, onOpen }: Props) {
  const t = brainI18n.useT()
  const [open, setOpen] = useState(true)
  if (!fm.entries.length) return null
  const rich = { source, ids, onOpen }
  return (
    <section className="mb-4 rounded-md border bg-muted/30 text-[13px]">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full cursor-pointer items-center gap-1 px-3 py-1.5 text-xs font-medium text-muted-foreground">
        <ChevronRight className={`size-3.5 transition-transform ${open ? 'rotate-90' : ''}`} />
        {t('markdown.properties')}
      </button>
      {open && (
        <dl className="grid grid-cols-[minmax(5rem,9rem)_1fr] gap-x-3 gap-y-1 px-3 pb-2.5">
          {fm.entries.map(([k, v]) => {
            const isTag = /^tags?$/i.test(k)
            return (
              <Fragment key={k}>
                <dt className="truncate py-0.5 text-muted-foreground" title={k}>{k}</dt>
                <dd className="flex min-w-0 flex-wrap items-center gap-1 break-words py-0.5">
                  {Array.isArray(v) ? (
                    v.length ? v.map((x, i) => (
                      <span key={i} className={`rounded-full px-2 py-0.5 text-xs ${isTag ? 'bg-primary/10 text-primary' : 'bg-muted'}`}>
                        {isTag ? `#${x.replace(/^#/, '')}` : <Rich value={x} {...rich} />}
                      </span>
                    )) : <span className="text-muted-foreground/60">—</span>
                  ) : v ? (
                    isTag ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">#{v.replace(/^#/, '')}</span> : <span className="whitespace-pre-wrap"><Rich value={v} {...rich} /></span>
                  ) : <span className="text-muted-foreground/60">—</span>}
                </dd>
              </Fragment>
            )
          })}
        </dl>
      )}
    </section>
  )
}
