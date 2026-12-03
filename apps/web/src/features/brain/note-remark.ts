// Plugin remark cho cú pháp Obsidian: ==tô sáng==, #thẻ, callout `> [!loại]`.
import type { Blockquote, Parent, PhrasingContent, Root, Text } from 'mdast'
import { SKIP, visit } from 'unist-util-visit'

type Hast = { hName: string; hProperties?: Record<string, unknown> }
const withHast = <T extends object>(node: T, h: Hast): T => {
  const n = node as { data?: unknown }
  n.data = { ...(n.data as object), hName: h.hName, hProperties: h.hProperties }
  return node
}
const text = (value: string): Text => ({ type: 'text', value })

const INLINE_RE = /==([^=\n](?:[^\n]*?[^=\n])?)==|(^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_/-][\p{L}\p{N}_/-]*)/gu

/** Tách ==tô sáng== và #thẻ trong các nút văn bản (bỏ qua code, liên kết, tiêu đề). */
function inlineSyntax(tree: Root) {
  visit(tree, (node, index, parent) => {
    if (node.type === 'heading' || node.type === 'code' || node.type === 'inlineCode' || node.type === 'link' || node.type === 'definition') return SKIP
    if (node.type !== 'text' || !parent || index === undefined) return
    const value = node.value
    INLINE_RE.lastIndex = 0
    const out: PhrasingContent[] = []
    let last = 0
    for (let m = INLINE_RE.exec(value); m; m = INLINE_RE.exec(value)) {
      if (m[1] !== undefined) {
        if (m.index > last) out.push(text(value.slice(last, m.index)))
        out.push(withHast<PhrasingContent>({ type: 'emphasis', children: [text(m[1])] }, { hName: 'mark' }))
      } else {
        const start = m.index + (m[2]?.length ?? 0)
        if (start > last) out.push(text(value.slice(last, start)))
        out.push(withHast<PhrasingContent>({ type: 'emphasis', children: [text(`#${m[3]}`)] }, { hName: 'span', hProperties: { 'data-tag': m[3] } }))
      }
      last = m.index + m[0].length
    }
    if (!out.length) return
    if (last < value.length) out.push(text(value.slice(last)))
    ;(parent as Parent).children.splice(index, 1, ...out)
    return index + out.length
  })
}

const CALLOUT_RE = /^\[!([\w-]+)\]([+-])?[ \t]*/

/** Đổi blockquote `[!loại]± Tiêu đề` thành phần tử <callout>: con đầu là tiêu đề, còn lại là nội dung. */
function callouts(tree: Root) {
  visit(tree, 'blockquote', (bq: Blockquote) => {
    const p = bq.children[0]
    const first = p?.type === 'paragraph' ? p.children[0] : undefined
    if (p?.type !== 'paragraph' || first?.type !== 'text') return
    const m = CALLOUT_RE.exec(first.value)
    if (!m) return
    const type = m[1]!.toLowerCase()
    const rest = first.value.slice(m[0].length)
    const title: PhrasingContent[] = []
    const body: PhrasingContent[] = []
    let inBody = false
    const nl = rest.indexOf('\n')
    if (nl >= 0) {
      title.push(text(rest.slice(0, nl)))
      body.push(text(rest.slice(nl + 1)))
      inBody = true
    } else title.push(text(rest))
    for (const c of p.children.slice(1)) {
      if (inBody) body.push(c)
      else if (c.type === 'break') inBody = true
      else if (c.type === 'text' && c.value.includes('\n')) {
        const i = c.value.indexOf('\n')
        title.push(text(c.value.slice(0, i)))
        body.push(text(c.value.slice(i + 1)))
        inBody = true
      } else title.push(c)
    }
    const hasTitle = title.some((t) => t.type !== 'text' || t.value.trim())
    if (!hasTitle) title.splice(0, title.length, text(type.charAt(0).toUpperCase() + type.slice(1)))
    const kids: Blockquote['children'] = [withHast<Blockquote['children'][number]>({ type: 'paragraph', children: title }, { hName: 'calloutitle' })]
    if (body.some((t) => t.type !== 'text' || t.value.trim())) kids.push({ type: 'paragraph', children: body })
    kids.push(...bq.children.slice(1))
    bq.children = kids
    withHast(bq, { hName: 'callout', hProperties: { 'data-type': type, 'data-fold': m[2] ?? '' } })
  })
}

export function remarkObsidian() {
  return (tree: Root) => {
    callouts(tree)
    inlineSyntax(tree)
  }
}
