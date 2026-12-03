import { useEffect, useState } from 'react'
import { ChevronRight, FileText, Folder } from 'lucide-react'
import type { BrainTreeNode } from '@aios/shared'
import { cn } from '@/lib/utils'

export function collectFiles(nodes: BrainTreeNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.type === 'file') out.push(n.path)
    else if (n.children) collectFiles(n.children, out)
  }
  return out
}

function Node({ node, depth, open, toggle, selected, onSelect }: {
  node: BrainTreeNode
  depth: number
  open: Set<string>
  toggle: (p: string) => void
  selected: string | null
  onSelect: (p: string) => void
}) {
  const pad = { paddingLeft: 8 + depth * 14 }
  const row = 'flex min-h-11 w-full items-center gap-1.5 rounded-[8px] pr-2 text-left text-sm hover:bg-muted md:min-h-8'
  if (node.type === 'file') {
    return (
      <button type="button" style={pad} onClick={() => onSelect(node.path)} aria-current={selected === node.path ? 'true' : undefined}
        className={cn(row, selected === node.path && 'bg-tint font-medium text-tint-foreground hover:bg-tint')}>
        <FileText className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate">{node.name.replace(/\.md$/i, '')}</span>
      </button>
    )
  }
  const isOpen = open.has(node.path)
  return (
    <div>
      <button type="button" style={pad} onClick={() => toggle(node.path)} aria-expanded={isOpen} className={row}>
        <ChevronRight className={cn('size-4 shrink-0 transition-transform', isOpen && 'rotate-90')} />
        <Folder className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate">{node.name}</span>
      </button>
      {isOpen ? node.children?.map((c) => (
        <Node key={c.path} node={c} depth={depth + 1} open={open} toggle={toggle} selected={selected} onSelect={onSelect} />
      )) : null}
    </div>
  )
}

export function NoteTree({ nodes, selected, onSelect }: { nodes: BrainTreeNode[]; selected: string | null; onSelect: (p: string) => void }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  // mở các thư mục cha của ghi chú đang chọn
  useEffect(() => {
    if (!selected) return
    const parts = selected.split('/').slice(0, -1)
    if (!parts.length) return
    setOpen((prev) => {
      const next = new Set(prev)
      parts.forEach((_, i) => next.add(parts.slice(0, i + 1).join('/')))
      return next
    })
  }, [selected])
  const toggle = (p: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(p)) next.delete(p)
      else next.add(p)
      return next
    })
  return (
    <div role="tree" className="space-y-0.5">
      {nodes.map((n) => <Node key={n.path} node={n} depth={0} open={open} toggle={toggle} selected={selected} onSelect={onSelect} />)}
    </div>
  )
}
