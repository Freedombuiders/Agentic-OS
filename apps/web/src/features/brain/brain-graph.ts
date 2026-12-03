// Dữ liệu đồ thị: màu theo thư mục cấp một, chế độ làm sáng, mảng cho layout lực.
import type { BrainGraph, BrainUsage, BrainUsageRow } from '@aios/shared'
import type { ForceParams, LayoutInput } from './graph-layout'

export type HighlightMode = 'all' | 'used' | 'gap'

export const MODES: { id: HighlightMode; label: string; hint: string }[] = [
  { id: 'all', label: 'Tất cả', hint: 'Mỗi chấm là một ghi chú, chấm càng to càng nhiều liên kết. Bật tô màu trong phần Cài đặt đồ thị để phân biệt theo thư mục hoặc loại.' },
  { id: 'used', label: 'AI dùng hôm nay', hint: 'Chấm sáng là ghi chú các bot đã đưa vào câu trả lời hôm nay.' },
  { id: 'gap', label: 'Còn thiếu', hint: 'Chấm đỏ là ghi chú bot tìm tới nhưng không đủ ý để trả lời hôm nay.' },
]

export const COLORS = ['#6d8dff', '#46c28a', '#f0b24a', '#c79bff', '#5fd3e0', '#ff8f6b', '#e57ab8', '#a3c95a', '#8fb3c9', '#d9a066']
export const ORPHAN_COLOR = '#9aa3b2'
export const GAP_COLOR = '#f0647a'

export type ColorBy = 'none' | 'dir' | 'loai'
export interface Legend { key: string; count: number; color: string | null }

/** Nhóm (thư mục cấp một hoặc `loai`), lớn trước. Nhóm rỗng ('') không có màu riêng. */
export function legend(g: BrainGraph, by: ColorBy): Legend[] {
  if (by === 'none') return []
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

export const groupKey = (n: BrainGraph['nodes'][number], by: ColorBy) => (by === 'loai' ? (n.loai ?? '') : n.dir)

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

export function layoutInput(g: BrainGraph, params?: Partial<ForceParams>): LayoutInput {
  const index = new Map(g.nodes.map((n, i) => [n.path, i]))
  const pairs: number[] = []
  for (const e of g.edges) {
    const a = index.get(e.from)
    const b = index.get(e.to)
    if (a !== undefined && b !== undefined && a !== b) pairs.push(a, b)
  }
  return { n: g.nodes.length, edges: new Uint32Array(pairs), ...(params ? { params } : {}), seed: g.nodes.length }
}

export interface GraphFilter {
  text: string
  /** giữ cả ghi chú nối với ghi chú khớp */
  withNeighbours: boolean
  showOrphans: boolean
  /** tên thư mục cấp một, cách nhau bằng dấu phẩy */
  ignore: string
}

/** Lọc đồ thị như bộ lọc của Obsidian: bỏ thư mục, ẩn ghi chú mồ côi, chỉ giữ ghi chú khớp chữ (kèm hàng xóm). */
export function filterGraph(g: BrainGraph, f: GraphFilter, deg: Map<string, number>): BrainGraph {
  const skip = new Set(f.ignore.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
  const q = f.text.trim().toLowerCase()
  if (!skip.size && !q && f.showOrphans) return g
  let keep = new Set<string>()
  for (const n of g.nodes) {
    if (skip.has(n.dir.toLowerCase())) continue
    if (!f.showOrphans && !(deg.get(n.path) ?? 0)) continue
    keep.add(n.path)
  }
  if (q) {
    const hit = new Set(g.nodes.filter((n) => keep.has(n.path) && `${n.path} ${n.title}`.toLowerCase().includes(q)).map((n) => n.path))
    if (f.withNeighbours) {
      for (const e of g.edges) {
        if (hit.has(e.from) && keep.has(e.to)) hit.add(e.to)
        if (hit.has(e.to) && keep.has(e.from)) hit.add(e.from)
      }
    }
    keep = hit
  }
  return { ...g, nodes: g.nodes.filter((n) => keep.has(n.path)), edges: g.edges.filter((e) => keep.has(e.from) && keep.has(e.to)) }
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
