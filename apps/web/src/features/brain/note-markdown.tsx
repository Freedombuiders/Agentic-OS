import {
  AlertTriangle, Bug, Check, CheckCircle2, ChevronDown, CircleHelp, ClipboardList, Flame, FileText, Info, List, Lightbulb, Pencil, Quote, XCircle, Zap,
  type LucideIcon,
} from 'lucide-react'
import { Children, useMemo, useState, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { brainI18n } from '@/i18n/brain'
import { EMBED_SCHEME, resolveBrainLink, WIKI_SCHEME, wikiToMarkdown } from './brain-links'
import { NoteFrontmatter, splitFrontmatter } from './note-frontmatter'
import { remarkObsidian } from './note-remark'

interface Props {
  text: string
  /** đường dẫn ghi chú đang xem (để giải liên kết tương đối) */
  source: string
  /** các ghi chú có trong thư mục */
  ids: ReadonlySet<string>
  onOpen: (path: string) => void
  /** id thư mục kiến thức; thiếu thì ảnh nội bộ hiện khung "không tìm thấy" */
  folder?: string
}

// ---- callout -------------------------------------------------------------
const CALLOUTS: Record<string, [color: string, Icon: LucideIcon]> = {}
const reg = (names: string, color: string, Icon: LucideIcon) => names.split(' ').forEach((n) => (CALLOUTS[n] = [color, Icon]))
reg('note', '68, 138, 255', Pencil)
reg('info', '68, 138, 255', Info)
reg('todo', '68, 138, 255', CheckCircle2)
reg('abstract summary tldr', '0, 191, 188', ClipboardList)
reg('tip hint important', '0, 191, 188', Flame)
reg('success check done', '8, 185, 78', Check)
reg('question help faq', '236, 117, 0', CircleHelp)
reg('warning caution attention', '236, 117, 0', AlertTriangle)
reg('failure fail missing', '233, 49, 71', XCircle)
reg('danger error', '233, 49, 71', Zap)
reg('bug', '233, 49, 71', Bug)
reg('example', '120, 82, 238', List)
reg('quote cite', '158, 158, 158', Quote)
CALLOUTS.tip![1] = Lightbulb

function Callout(props: Record<string, unknown> & { children?: ReactNode }) {
  const type = String(props['data-type'] ?? 'note')
  const fold = String(props['data-fold'] ?? '')
  const [open, setOpen] = useState(fold !== '-')
  const [color, Icon] = CALLOUTS[type] ?? CALLOUTS.note!
  const [title, ...body] = Children.toArray(props.children).filter((c) => typeof c !== 'string' || c.trim())
  const foldable = fold !== ''
  return (
    <div
      className="my-3 overflow-hidden rounded-md border-l-4 text-[15px]"
      style={{ borderLeftColor: `rgb(${color})`, backgroundColor: `rgba(${color}, 0.1)` }}
    >
      <div
        className={`flex items-center gap-2 px-3 py-2 font-medium ${foldable ? 'cursor-pointer select-none' : ''}`}
        style={{ color: `rgb(${color})` }}
        onClick={foldable ? () => setOpen((v) => !v) : undefined}
      >
        <Icon className="size-4 shrink-0" />
        <span className="min-w-0 flex-1">{title}</span>
        {foldable && <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? '' : '-rotate-90'}`} />}
      </div>
      {open && body.length > 0 && <div className="px-3 pb-2 text-foreground [&>*:first-child]:mt-0 [&>*:last-child]:mb-1">{body}</div>}
    </div>
  )
}

// ---- ảnh / nhúng ---------------------------------------------------------
const IMG = /^(png|jpe?g|gif|webp|svg|avif|bmp|ico|heic)$/i
const VIDEO = /^(mp4|webm|mov|m4v|ogv)$/i
const AUDIO = /^(mp3|wav|ogg|m4a|flac|aac)$/i
const FILE = /^(pdf|docx?|xlsx?|pptx?|csv|zip|canvas|excalidraw)$/i

const decode = (v: string) => {
  try {
    return decodeURIComponent(v)
  } catch {
    return v
  }
}

function Lightbox({ src, alt }: { src: string; alt: string }) {
  const t = brainI18n.useT()
  return (
    <DialogContent className="max-h-[92vh] max-w-[92vw] sm:max-w-[92vw] w-fit overflow-auto p-2">
      <DialogTitle className="sr-only">{alt || t('markdown.imageAlt')}</DialogTitle>
      <img src={src} alt={alt} className="max-h-[85vh] max-w-full object-contain" />
    </DialogContent>
  )
}

function Embed({ src, alt, folder, source, ids, onOpen }: { src: string; alt: string; folder?: string; source: string; ids: ReadonlySet<string>; onOpen: (p: string) => void }) {
  const t = brainI18n.useT()
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(false)
  let target = src
  let size: string | undefined
  let label = alt
  const embed = src.startsWith(EMBED_SCHEME)
  if (embed) {
    const [rawTarget, sz] = src.slice(EMBED_SCHEME.length).split('@')
    target = decode(rawTarget ?? '')
    size = sz
    label = alt || target
  } else {
    const parts = alt.split('|')
    const last = parts[parts.length - 1]!.trim()
    if (parts.length > 1 && /^\d+(?:x\d+)?$/.test(last)) {
      size = last
      label = parts.slice(0, -1).join('|')
    }
    target = decode(src)
  }
  const [width, height] = (size ?? '').split('x')
  const bare = target.split('#')[0]!
  const ext = /\.([a-z0-9]+)$/i.exec(bare)?.[1] ?? ''
  const name = bare.split('/').pop() || bare
  const external = /^(?:https?:)?\/\//i.test(target) || target.startsWith('data:')
  const url = external
    ? target
    : folder
      ? `/api/brain/asset?${new URLSearchParams({ folder, from: source, src: bare })}`
      : ''
  const missing = (
    <span className="my-1 inline-flex items-center gap-1.5 rounded-md border border-dashed px-2 py-1 text-xs text-muted-foreground">
      <FileText className="size-3.5" />
      {t('markdown.imageNotFound', { name })}
    </span>
  )
  if (IMG.test(ext) || (external && !VIDEO.test(ext) && !AUDIO.test(ext) && !FILE.test(ext) && !embed)) {
    if (!url || failed) return missing
    return (
      <Dialog open={zoom} onOpenChange={setZoom}>
        <img
          src={url}
          alt={label}
          loading="lazy"
          width={width}
          height={height}
          onError={() => setFailed(true)}
          onClick={() => setZoom(true)}
          className="my-1 inline-block h-auto max-w-full cursor-zoom-in rounded-md align-top"
        />
        {zoom && <Lightbox src={url} alt={label} />}
      </Dialog>
    )
  }
  if (VIDEO.test(ext)) return url ? <video src={url} controls preload="metadata" className="my-2 block max-w-full rounded-md" width={width} /> : missing
  if (AUDIO.test(ext)) return url ? <audio src={url} controls preload="metadata" className="my-2 block w-full max-w-md" /> : missing
  if (FILE.test(ext)) {
    return url ? (
      <a href={url} target="_blank" rel="noreferrer" className="my-1 flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm no-underline hover:bg-muted">
        <FileText className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="text-xs text-muted-foreground">{t('markdown.openFile')}</span>
      </a>
    ) : missing
  }
  // nhúng ghi chú khác
  const note = resolveBrainLink(bare, source, ids, true)
  const heading = target.includes('#') ? target.slice(target.indexOf('#') + 1) : ''
  return (
    <span className="my-2 block rounded-md border-l-4 border-primary/40 bg-muted/40 px-3 py-2 text-sm">
      <span className="block text-xs text-muted-foreground">{t('markdown.embeddedNote')}</span>
      {note ? (
        <button type="button" onClick={() => onOpen(note)} className="cursor-pointer font-medium text-primary underline underline-offset-2">
          {note.split('/').pop()?.replace(/\.md$/i, '')}
          {heading && <span className="font-normal text-muted-foreground"> › {heading}</span>}
        </button>
      ) : (
        <span className="text-muted-foreground" title={t('markdown.noteMissing')}>{name}</span>
      )}
    </span>
  )
}

// ---- kiểu chữ ------------------------------------------------------------
const base: Components = {
  h1: (p) => <h1 className="mt-8 mb-3 text-[1.7em] leading-tight font-bold first:mt-0" {...p} />,
  h2: (p) => <h2 className="mt-7 mb-2.5 text-[1.45em] leading-tight font-semibold first:mt-0" {...p} />,
  h3: (p) => <h3 className="mt-6 mb-2 text-[1.2em] leading-snug font-semibold first:mt-0" {...p} />,
  h4: (p) => <h4 className="mt-5 mb-1.5 text-[1.05em] font-semibold first:mt-0" {...p} />,
  h5: (p) => <h5 className="mt-4 mb-1 text-[0.95em] font-semibold first:mt-0" {...p} />,
  h6: (p) => <h6 className="mt-4 mb-1 text-[0.9em] font-semibold text-muted-foreground uppercase first:mt-0" {...p} />,
  p: (p) => <p className="my-3" {...p} />,
  ul: ({ className, ...p }) => (
    <ul className={`my-3 space-y-1 ${className?.includes('contains-task-list') ? 'list-none pl-1' : 'list-disc pl-6'}`} {...p} />
  ),
  ol: (p) => <ol className="my-3 list-decimal space-y-1 pl-6" {...p} />,
  li: ({ className, ...p }) => <li className={`marker:text-muted-foreground ${className?.includes('task-list-item') ? 'list-none' : ''} [&>ol]:my-1 [&>ul]:my-1`} {...p} />,
  input: ({ type, checked }) =>
    type === 'checkbox' ? (
      <input type="checkbox" checked={!!checked} disabled readOnly className="mr-2 size-3.5 translate-y-0.5 accent-primary" />
    ) : null,
  code: (p) => <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]" {...p} />,
  pre: (p) => <pre className="my-3 overflow-x-auto rounded-md border bg-muted p-3 text-[13px] leading-6 [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[1em]" {...p} />,
  blockquote: (p) => <blockquote className="my-3 border-l-4 pl-4 text-muted-foreground" {...p} />,
  mark: (p) => <mark className="rounded-sm bg-yellow-300/50 px-0.5 text-inherit dark:bg-yellow-400/30" {...p} />,
  table: (p) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-[0.93em]" {...p} />
    </div>
  ),
  th: (p) => <th className="border bg-muted/50 px-2.5 py-1.5 text-left font-semibold" {...p} />,
  td: (p) => <td className="border px-2.5 py-1.5 align-top" {...p} />,
  hr: () => <hr className="my-6" />,
}

/** Markdown của ghi chú giống chế độ đọc của Obsidian: thuộc tính, callout, ảnh nhúng, [[liên kết]]… */
export function NoteMarkdown({ text, source, ids, onOpen, folder }: Props) {
  const t = brainI18n.useT()
  const { fm, md } = useMemo(() => {
    const s = splitFrontmatter(text)
    return { fm: s.fm, md: wikiToMarkdown(s.body) }
  }, [text])
  const components = useMemo<Components>(
    () => ({
      ...base,
      img: ({ src = '', alt = '' }) => <Embed src={typeof src === 'string' ? src : ''} alt={alt} folder={folder} source={source} ids={ids} onOpen={onOpen} />,
      span: ({ node: _n, children, ...p }) => {
        const tag = (p as Record<string, unknown>)['data-tag']
        if (tag) return <span className="mx-0.5 inline-block rounded-full bg-primary/10 px-1.5 text-[0.85em] text-primary">{children}</span>
        return <span {...p}>{children}</span>
      },
      ...({
        callout: (p: Record<string, unknown> & { children?: ReactNode }) => <Callout {...p} />,
        calloutitle: ({ children }: { children?: ReactNode }) => <>{children}</>,
      } as unknown as Components),
      a: ({ href = '', children }) => {
        const wiki = href.startsWith(WIKI_SCHEME)
        const raw = wiki ? decodeURIComponent(href.slice(WIKI_SCHEME.length)) : href
        const internal = wiki || !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href)
        if (!internal) return <a className="text-primary underline underline-offset-2" href={href} target="_blank" rel="noreferrer">{children}</a>
        const target = resolveBrainLink(raw, source, ids, wiki)
        if (!target) {
          return (
            <span className="cursor-help text-muted-foreground underline decoration-dotted underline-offset-2" title={t('markdown.noteMissing')}>
              {children}
            </span>
          )
        }
        return (
          <button type="button" onClick={() => onOpen(target)} className="inline cursor-pointer text-primary underline underline-offset-2">
            {children}
          </button>
        )
      },
    }),
    [source, ids, onOpen, folder, t],
  )
  return (
    <div className="text-[15px] leading-7 break-words">
      {fm && <NoteFrontmatter fm={fm} source={source} ids={ids} onOpen={onOpen} />}
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkObsidian]} components={components} urlTransform={(u) => u}>
        {md}
      </ReactMarkdown>
    </div>
  )
}
