import { useMemo } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { resolveBrainLink, WIKI_SCHEME, wikiToMarkdown } from './brain-links'

interface Props {
  text: string
  /** đường dẫn ghi chú đang xem (để giải liên kết tương đối) */
  source: string
  /** các ghi chú có trong thư mục */
  ids: ReadonlySet<string>
  onOpen: (path: string) => void
}

const base: Components = {
  h1: (p) => <h1 className="mt-4 mb-2 text-xl font-semibold first:mt-0" {...p} />,
  h2: (p) => <h2 className="mt-4 mb-2 text-lg font-semibold first:mt-0" {...p} />,
  h3: (p) => <h3 className="mt-3 mb-1.5 text-base font-semibold first:mt-0" {...p} />,
  p: (p) => <p className="my-2 text-sm leading-relaxed" {...p} />,
  ul: (p) => <ul className="my-2 list-disc space-y-1 pl-5 text-sm" {...p} />,
  ol: (p) => <ol className="my-2 list-decimal space-y-1 pl-5 text-sm" {...p} />,
  code: (p) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs" {...p} />,
  pre: (p) => <pre className="my-2 overflow-x-auto rounded-md bg-muted p-3 text-xs" {...p} />,
  blockquote: (p) => <blockquote className="my-2 border-l-2 pl-3 text-sm text-muted-foreground" {...p} />,
  table: (p) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-sm" {...p} />
    </div>
  ),
  th: (p) => <th className="border px-2 py-1 text-left font-medium" {...p} />,
  td: (p) => <td className="border px-2 py-1 align-top" {...p} />,
  hr: () => <hr className="my-3" />,
}

/** Markdown của ghi chú; [[liên kết]] và liên kết .md tương đối bấm được. */
export function NoteMarkdown({ text, source, ids, onOpen }: Props) {
  const md = useMemo(() => wikiToMarkdown(text), [text])
  const components = useMemo<Components>(
    () => ({
      ...base,
      a: ({ href = '', children }) => {
        const wiki = href.startsWith(WIKI_SCHEME)
        const raw = wiki ? decodeURIComponent(href.slice(WIKI_SCHEME.length)) : href
        const internal = wiki || !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href)
        if (!internal) return <a className="underline underline-offset-2" href={href} target="_blank" rel="noreferrer">{children}</a>
        const target = resolveBrainLink(raw, source, ids, wiki)
        if (!target) {
          return (
            <span className="cursor-help text-muted-foreground underline decoration-dotted underline-offset-2" title="Chưa có ghi chú này">
              {children}
            </span>
          )
        }
        return (
          <button type="button" onClick={() => onOpen(target)} className="inline cursor-pointer font-medium text-primary underline underline-offset-2">
            {children}
          </button>
        )
      },
    }),
    [source, ids, onOpen],
  )
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} urlTransform={(u) => u}>
      {md}
    </ReactMarkdown>
  )
}
