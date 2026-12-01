// Dữ liệu đồ thị: màu theo thư mục cấp một, chế độ làm sáng, mảng cho layout lực.
import type { BrainGraph, BrainUsage, BrainUsageRow } from '@aios/shared'
import type { LayoutInput } from './graph-layout'

export type HighlightMode = 'all' | 'used' | 'gap'

export const MODES: { id: HighlightMode; label: string; hint: string }[] = [
  { id: 'all', label: 'Tất cả', hint: 'Mỗi chấm là một ghi chú, màu theo thư mục cấp một (hoặc loại ghi chú). Chấm xám là ghi chú chưa nối với ghi chú nào.' },
  { id: 'used', label: 'AI dùng hôm nay', hint: 'Chấm sáng là ghi chú các bot đã đưa vào câu trả lời hôm nay.' },
  { id: 'gap', label: 'Còn thiếu', hint: 'Chấm đỏ là ghi chú bot tìm tới nhưng không đủ ý để trả lời hôm nay.' },
]

export const COLORS = ['#6d8dff', '#46c28a', '#f0b24a', '#c79bff', '#5fd3e0', '#ff8f6b', '#e57ab8', '#a3c95a', '#8fb3c9', '#d9a066']
export const ORPHAN_COLOR = '#9aa3b2'
export const GAP_COLOR = '#f0647a'

export type ColorBy = 'dir' | 'loai'
export interface Legend { key: string; count: number; color: string | null }

/** Nhóm (thư mục cấp một hoặc `loai`), lớn trước. Nhóm rỗng ('') không có màu riêng. */
export function legend(g: BrainGraph, by: ColorBy): Legend[] {
  const counts = new Map<string, number>()
  for (const n of g.nodes) {
    const k = by === 'dir' ? n.dir : (n.loai ?? '')
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  const keys = [...counts.keys()].filter((d) => d !== '').sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b))
  const out: Legend[] = keys.map((key, i) => ({ key, count: counts.get(key)!, color: COLORS[i % COLORS.length]! }))
  if (counts.has('')) out.unshift({ key: '', count: counts.get('')!, color: null })
  return out
}

export const groupKey = (n: BrainGraph['nodes'][number], by: ColorBy) => (by === 'dir' ? n.dir : (n.loai ?? ''))

export function degrees(g: BrainGraph): Map<string, number> {
  const nb = new Map<string, Set<string>>()
  const add = (a: string, b: string) => {
    let s = nb.get(a)
    if (!s) nb.set(a, (s = new Set()))
    s.add(b)
  }
  for (const e of g.edges) {
    add(e.from, e.to)
    add(e.to, e.from)
  }
  return new Map(g.nodes.map((n) => [n.path, nb.get(n.path)?.size ?? 0]))
}

export function usageByPath(u: BrainUsage | null | undefined): Map<string, BrainUsageRow> {
  return new Map((u?.items ?? []).filter((r) => r.path).map((r) => [r.path, r]))
}

export function litPaths(nodes: BrainGraph['nodes'], usage: Map<string, BrainUsageRow>, mode: HighlightMode): Set<string> | null {
  if (mode === 'all') return null
  return new Set(
    nodes
      .filter((n) => {
        const u = usage.get(n.path)
        return mode === 'used' ? (u?.hits ?? 0) > 0 : (u?.misses ?? 0) > 0
      })
      .map((n) => n.path),
  )
}

export function layoutInput(g: BrainGraph, keys: string[], by: ColorBy): LayoutInput {
  const index = new Map(g.nodes.map((n, i) => [n.path, i]))
  const pairs: number[] = []
  for (const e of g.edges) {
    const a = index.get(e.from)
    const b = index.get(e.to)
    if (a !== undefined && b !== undefined && a !== b) pairs.push(a, b)
  }
  const groupOf = new Map(keys.map((d, i) => [d, i]))
  const groups = new Uint16Array(g.nodes.length)
  g.nodes.forEach((n, i) => (groups[i] = groupOf.get(groupKey(n, by)) ?? 0))
  const center = groupOf.get('')
  return {
    n: g.nodes.length,
    edges: new Uint32Array(pairs),
    groups,
    groupCount: Math.max(keys.length, 1),
    ...(center !== undefined ? { centerGroup: center } : {}),
    seed: g.nodes.length,
  }
}

/** Đồ thị con: ghi chú + hàng xóm trực tiếp. */
export function neighbourhood(g: BrainGraph, path: string): BrainGraph {
  const keep = new Set([path])
  for (const e of g.edges) {
    if (e.from === path) keep.add(e.to)
    if (e.to === path) keep.add(e.from)
  }
  return { nodes: g.nodes.filter((n) => keep.has(n.path)), edges: g.edges.filter((e) => keep.has(e.from) && keep.has(e.to)), truncated: false }
}
