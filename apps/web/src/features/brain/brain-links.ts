// Giải liên kết ghi chú (cổng từ old/web/src/lib/brain-links.ts): liên kết chỉ dẫn tới ghi chú có trong chỉ mục.
export function resolveBrainLink(target: string, source: string, ids: ReadonlySet<string>, wiki = false): string | undefined {
  try {
    target = decodeURIComponent(target.split('#')[0] ?? '')
  } catch {
    return undefined
  }
  if (!target) return source
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(target) || target.includes('\\')) return undefined
  if (!/\.md$/i.test(target)) {
    if (!wiki) return undefined
    target += '.md'
  }
  const normalize = (value: string) => {
    const parts: string[] = []
    for (const part of value.split('/')) {
      if (part === '..') {
        if (!parts.length) return ''
        parts.pop()
      } else if (part && part !== '.') parts.push(part)
    }
    return parts.join('/')
  }
  const local = normalize(`${source.split('/').slice(0, -1).join('/')}/${target}`)
  const rooted = normalize(target)
  const candidates = wiki ? [rooted, local] : [local, rooted]
  for (const candidate of candidates) if (ids.has(candidate)) return candidate
  if (target.includes('/')) return undefined
  const matches = [...ids].filter((id) => id.split('/').pop() === target)
  return matches.length === 1 ? matches[0] : undefined
}

export const WIKI_SCHEME = 'brainwiki:'
/** Nhúng ![[tệp]] → ảnh markdown trỏ brainembed:<đích mã hoá>[@rộngxcao]; dựng phần tử ở NoteMarkdown. */
export const EMBED_SCHEME = 'brainembed:'

const FENCE = /((?:^|\n)[ \t]*(?:```|~~~)[\s\S]*?(?:\n[ \t]*(?:```|~~~)[^\n]*(?=\n|$)|$))/g

/** Đổi [[đích|tên]] thành liên kết brainwiki:<đích>, ![[tệp|cỡ]] thành brainembed:, xoá %%ghi chú%%; bỏ qua khối code. */
export function wikiToMarkdown(text: string): string {
  return text
    .split(FENCE)
    .map((block, bi) => {
      if (bi % 2 === 1) return block
      return block
        .replace(/%%[\s\S]*?%%/g, '')
        .split(/(`[^`\n]*`)/g)
        .map((part, i) => {
          if (i % 2 === 1) return part
          return part.replace(/(!?)\[\[([^\]\n|]+?)(?:\\?\|([^\]\n]*))?\]\]/g, (_m, bang: string, target: string, alias?: string) => {
            const t = target.trim()
            const opt = alias?.trim() ?? ''
            if (bang) {
              const size = /^\d+(?:x\d+)?$/.test(opt) ? opt : ''
              const alt = size ? '' : opt.replace(/[[\]|]/g, ' ')
              return `![${alt}](${EMBED_SCHEME}${encodeURIComponent(t)}${size ? `@${size}` : ''})`
            }
            const label = (opt || t.split('#')[0]?.split('/').pop() || t).replace(/[[\]]/g, '')
            return `[${label}](${WIKI_SCHEME}${encodeURIComponent(t)})`
          })
        })
        .join('')
    })
    .join('')
}

/** Tên hiển thị ngắn của một đường dẫn ghi chú. */
export const noteName = (path: string) => (path.split('/').pop() ?? path).replace(/\.md$/i, '')
