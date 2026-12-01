// Vẽ đồ thị ghi chú bằng canvas; layout lực chạy trong Web Worker. Kéo nền để di chuyển, kéo chấm để dời chấm,
// lăn chuột hoặc nút để thu phóng, bấm chấm để chọn. Phím: + / − thu phóng, mũi tên di chuyển, 0 xem toàn bộ.
import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { PointerEvent as RPointerEvent, KeyboardEvent as RKeyboardEvent } from 'react'
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react'
import type { BrainGraph } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { GAP_COLOR, groupKey, layoutInput, ORPHAN_COLOR, type ColorBy, type Legend } from './brain-graph'
import { startLayout, type LayoutHandle } from './graph-layout-client'

export interface GraphCanvasProps {
  graph: BrainGraph
  by: ColorBy
  groups: Legend[]
  degree: Map<string, number>
  /** ghi chú vẽ sáng, còn lại mờ. null = tất cả */
  lit: Set<string> | null
  /** tô đỏ ghi chú sáng (chế độ Còn thiếu) */
  gap: boolean
  selected: string | null
  onSelect: (path: string | null) => void
  /** ẩn nút thu phóng (đồ thị nhỏ) */
  compact?: boolean
}

type View = { k: number; x: number; y: number }
const MIN_K = 0.05
const MAX_K = 8
const EDGE_CHUNK = 2 * 32
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const short = (s: string, n = 30) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const cssVar = (el: Element, name: string, fallback: string) => getComputedStyle(el).getPropertyValue(name).trim() || fallback

interface Gesture { kind: 'pan' | 'node'; i: number; sx: number; sy: number; vx: number; vy: number; moved: boolean }

export function GraphCanvas({ graph, by, groups, degree, lit, gap, selected, onSelect, compact = false }: GraphCanvasProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pos = useRef<Float32Array | null>(null)
  const view = useRef<View>({ k: 1, x: 0, y: 0 })
  const size = useRef({ w: 0, h: 0, dpr: 1 })
  const touched = useRef(false)
  const hover = useRef(-1)
  const frame = useRef(0)
  const layout = useRef<LayoutHandle | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const drawRef = useRef<() => void>(() => {})
  const fitRef = useRef<() => void>(() => {})

  const index = useMemo(() => new Map(graph.nodes.map((n, i) => [n.path, i])), [graph])
  const pairs = useMemo(() => {
    const out: number[] = []
    for (const e of graph.edges) {
      const a = index.get(e.from)
      const b = index.get(e.to)
      if (a !== undefined && b !== undefined) out.push(a, b)
    }
    return Int32Array.from(out)
  }, [graph, index])
  const neighbours = useMemo(() => {
    const nb: number[][] = graph.nodes.map(() => [])
    for (let e = 0; e < pairs.length; e += 2) {
      nb[pairs[e]!]!.push(pairs[e + 1]!)
      nb[pairs[e + 1]!]!.push(pairs[e]!)
    }
    return nb
  }, [graph, pairs])
  const colorOf = useMemo(() => new Map(groups.map((d) => [d.key, d.color])), [groups])
  const radius = useMemo(() => Float32Array.from(graph.nodes, (n) => 3 + Math.min(Math.sqrt(degree.get(n.path) ?? 0), 6) * 0.9), [graph, degree])

  const live = useRef({ lit, gap, selected })
  live.current = { lit, gap, selected }

  const schedule = useCallback(() => {
    if (!frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        drawRef.current()
      })
    }
  }, [])

  fitRef.current = () => {
    const p = pos.current
    const { w, h } = size.current
    if (!p || !p.length || !w || !h) return
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!)
      y0 = Math.min(y0, p[i + 1]!); y1 = Math.max(y1, p[i + 1]!)
    }
    const pad = 40
    const k = clamp(Math.min((w - 2 * pad) / Math.max(x1 - x0, 1), (h - 2 * pad) / Math.max(y1 - y0, 1)), MIN_K, 2.5)
    view.current = { k, x: w / 2 - (k * (x0 + x1)) / 2, y: h / 2 - (k * (y0 + y1)) / 2 }
    schedule()
  }

  drawRef.current = () => {
    const c = canvas.current
    const p = pos.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const { w, h, dpr } = size.current
    const { k, x: tx, y: ty } = view.current
    const { lit: litSet, gap: gapMode, selected: sel } = live.current
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (!p) return
    const text = cssVar(c, '--foreground', '#e6e8ee')
    const muted = cssVar(c, '--muted-foreground', '#9aa3b2')
    const bg = cssVar(c, '--background', '#0f1115')
    const accent = cssVar(c, '--primary', '#6d8dff')
    const n = graph.nodes.length
    const isLit = (i: number) => !litSet || litSet.has(graph.nodes[i]!.path)
    const selI = sel ? (index.get(sel) ?? -1) : -1
    const focusI = hover.current >= 0 ? hover.current : selI

    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty)
    ctx.lineWidth = 1 / k
    ctx.strokeStyle = muted
    ctx.globalAlpha = litSet ? 0.07 : n > 800 ? 0.13 : 0.25
    ctx.beginPath()
    for (let e = 0; e < pairs.length; e += 2) {
      const a = pairs[e]!, b = pairs[e + 1]!
      ctx.moveTo(p[2 * a]!, p[2 * a + 1]!)
      ctx.lineTo(p[2 * b]!, p[2 * b + 1]!)
      if (e % EDGE_CHUNK === EDGE_CHUNK - 2) {
        ctx.stroke()
        ctx.beginPath()
      }
    }
    ctx.stroke()
    if (litSet && litSet.size) {
      ctx.globalAlpha = 0.3
      ctx.beginPath()
      let inPath = 0
      for (let e = 0; e < pairs.length; e += 2) {
        const a = pairs[e]!, b = pairs[e + 1]!
        if (!isLit(a) || !isLit(b)) continue
        ctx.moveTo(p[2 * a]!, p[2 * a + 1]!)
        ctx.lineTo(p[2 * b]!, p[2 * b + 1]!)
        if (++inPath * 2 >= EDGE_CHUNK) {
          ctx.stroke()
          ctx.beginPath()
          inPath = 0
        }
      }
      ctx.stroke()
    }
    if (focusI >= 0) {
      ctx.globalAlpha = 0.85
      ctx.strokeStyle = accent
      ctx.lineWidth = 1.5 / k
      ctx.beginPath()
      for (const b of neighbours[focusI] ?? []) {
        ctx.moveTo(p[2 * focusI]!, p[2 * focusI + 1]!)
        ctx.lineTo(p[2 * b]!, p[2 * b + 1]!)
      }
      ctx.stroke()
    }

    const minR = 1.6 / k
    const buckets = new Map<string, number[]>()
    const glow: number[] = []
    for (let i = 0; i < n; i++) {
      const node = graph.nodes[i]!
      const on = isLit(i)
      const orphan = !neighbours[i]!.length
      let color = orphan ? ORPHAN_COLOR : (colorOf.get(groupKey(node, by)) ?? text)
      if (gapMode && on && litSet) color = GAP_COLOR
      const alpha = on ? (orphan && !litSet ? 0.55 : 0.95) : 0.13
      if (on && litSet) glow.push(i)
      const key = `${color}|${alpha}`
      let list = buckets.get(key)
      if (!list) buckets.set(key, (list = []))
      list.push(i)
    }
    if (glow.length) {
      ctx.fillStyle = gapMode ? GAP_COLOR : text
      ctx.globalAlpha = 0.16
      ctx.beginPath()
      for (const i of glow) {
        const r = Math.max(radius[i]! * 2.4, minR * 3)
        ctx.moveTo(p[2 * i]! + r, p[2 * i + 1]!)
        ctx.arc(p[2 * i]!, p[2 * i + 1]!, r, 0, Math.PI * 2)
      }
      ctx.fill()
    }
    for (const [key, list] of buckets) {
      const [color, alpha] = key.split('|')
      ctx.fillStyle = color!
      ctx.globalAlpha = Number(alpha)
      ctx.beginPath()
      for (const i of list) {
        const r = Math.max(radius[i]!, minR)
        if (r * k < 1.5) ctx.rect(p[2 * i]! - r, p[2 * i + 1]! - r, 2 * r, 2 * r)
        else {
          ctx.moveTo(p[2 * i]! + r, p[2 * i + 1]!)
          ctx.arc(p[2 * i]!, p[2 * i + 1]!, r, 0, Math.PI * 2)
        }
      }
      ctx.fill()
    }
    ctx.globalAlpha = 1
    for (const i of [selI, hover.current]) {
      if (i < 0) continue
      ctx.strokeStyle = text
      ctx.lineWidth = 2 / k
      ctx.beginPath()
      ctx.arc(p[2 * i]!, p[2 * i + 1]!, Math.max(radius[i]!, minR) + 4 / k, 0, Math.PI * 2)
      ctx.stroke()
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    const sx = (i: number) => tx + p[2 * i]! * k
    const sy = (i: number) => ty + p[2 * i + 1]! * k
    const inView = (i: number) => sx(i) > -40 && sx(i) < w + 40 && sy(i) > -20 && sy(i) < h + 20
    const label = (i: number, strong: boolean) => {
      const node = graph.nodes[i]!
      const x = sx(i)
      const y = sy(i) + Math.max(radius[i]!, minR) * k + 14
      ctx.font = `${strong ? 600 : 500} 12px ui-sans-serif, system-ui, sans-serif`
      ctx.globalAlpha = strong || isLit(i) ? 1 : 0.4
      ctx.lineWidth = 3
      ctx.strokeStyle = bg
      const t = short(node.title || node.path)
      ctx.strokeText(t, x, y)
      ctx.fillStyle = text
      ctx.fillText(t, x, y)
    }
    const labelled = new Set<number>()
    if (compact) for (let i = 0; i < n; i++) labelled.add(i)
    else if (k >= 1.1) {
      const cands: number[] = []
      for (let i = 0; i < n; i++) if (inView(i)) cands.push(i)
      cands.sort((a, b) => neighbours[b]!.length - neighbours[a]!.length)
      for (const i of cands.slice(0, k >= 2 ? 160 : 60)) labelled.add(i)
    }
    if (focusI >= 0) for (const b of (neighbours[focusI] ?? []).slice(0, 24)) labelled.add(b)
    for (const i of labelled) if (i !== selI && i !== hover.current) label(i, false)
    if (selI >= 0) label(selI, true)
    if (hover.current >= 0 && hover.current !== selI) label(hover.current, true)

    if (k < 1.6 && !compact) {
      ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif'
      ctx.globalAlpha = 0.95
      for (const d of groups) {
        if (!d.key) continue
        let cx = 0, cy = 0, m = 0, top = Infinity
        for (let i = 0; i < n; i++) {
          if (groupKey(graph.nodes[i]!, by) !== d.key || !neighbours[i]!.length) continue
          cx += p[2 * i]!; cy += p[2 * i + 1]!; m++
        }
        if (m < 2) continue
        cx /= m; cy /= m
        for (let i = 0; i < n; i++) {
          if (groupKey(graph.nodes[i]!, by) !== d.key || !neighbours[i]!.length) continue
          if (Math.hypot(p[2 * i]! - cx, p[2 * i + 1]! - cy) < 260) top = Math.min(top, p[2 * i + 1]!)
        }
        const x = tx + cx * k
        const y = ty + (Number.isFinite(top) ? top : cy) * k - 10
        ctx.lineWidth = 4
        ctx.strokeStyle = bg
        ctx.strokeText(d.key, x, y)
        ctx.fillStyle = d.color ?? text
        ctx.fillText(d.key, x, y)
      }
    }
    ctx.globalAlpha = 1
  }

  // layout: chạy lại khi đồ thị hoặc cách tô nhóm đổi
  useEffect(() => {
    touched.current = false
    pos.current = null
    const input = layoutInput(graph, groups.map((d) => d.key), by)
    let first = true
    layout.current = startLayout(input, (p) => {
      pos.current = p
      if ((first || !touched.current) && !gesture.current) fitRef.current()
      first = false
      schedule()
    })
    return () => {
      layout.current?.stop()
      layout.current = null
    }
    // groups được tính từ graph + by nên chỉ cần hai giá trị này
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, by, schedule])

  useEffect(() => {
    const el = wrap.current
    const c = canvas.current
    if (!el || !c || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]!.contentRect
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      size.current = { w: r.width, h: r.height, dpr }
      c.width = Math.round(r.width * dpr)
      c.height = Math.round(r.height * dpr)
      if (!touched.current) fitRef.current()
      schedule()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [schedule])

  useEffect(() => schedule(), [lit, gap, selected, groups, schedule])
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const nodeAt = (sx: number, sy: number): number => {
    const p = pos.current
    if (!p) return -1
    const { k, x, y } = view.current
    const wx = (sx - x) / k
    const wy = (sy - y) / k
    let best = -1
    let bestD = Infinity
    for (let i = 0; i < graph.nodes.length; i++) {
      const d = (p[2 * i]! - wx) ** 2 + (p[2 * i + 1]! - wy) ** 2
      const r = Math.max(radius[i]! + 2, 12 / k)
      if (d < r * r && d < bestD) {
        best = i
        bestD = d
      }
    }
    return best
  }
  const zoomAt = (f: number, mx: number, my: number) => {
    touched.current = true
    const v = view.current
    const k = clamp(v.k * f, MIN_K, MAX_K)
    view.current = { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k }
    schedule()
  }
  const zoomRef = useRef(zoomAt)
  zoomRef.current = zoomAt

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = c.getBoundingClientRect()
      zoomRef.current(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top)
    }
    c.addEventListener('wheel', onWheel, { passive: false })
    return () => c.removeEventListener('wheel', onWheel)
  }, [])

  const onPointerDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return
    const m = local(e)
    const i = nodeAt(m.x, m.y)
    const v = view.current
    gesture.current = { kind: i >= 0 ? 'node' : 'pan', i, sx: m.x, sy: m.y, vx: v.x, vy: v.y, moved: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    const m = local(e)
    const g = gesture.current
    if (!g) {
      const i = nodeAt(m.x, m.y)
      if (i !== hover.current) {
        hover.current = i
        e.currentTarget.style.cursor = i >= 0 ? 'pointer' : 'grab'
        schedule()
      }
      return
    }
    if (!g.moved && Math.hypot(m.x - g.sx, m.y - g.sy) < 4) return
    g.moved = true
    touched.current = true
    if (g.kind === 'pan') {
      view.current = { ...view.current, x: g.vx + m.x - g.sx, y: g.vy + m.y - g.sy }
    } else {
      const { k, x, y } = view.current
      const wx = (m.x - x) / k
      const wy = (m.y - y) / k
      const p = pos.current
      if (p) {
        p[2 * g.i] = wx
        p[2 * g.i + 1] = wy
      }
      layout.current?.pin(g.i, wx, wy)
    }
    schedule()
  }
  const onPointerUp = () => {
    const g = gesture.current
    gesture.current = null
    if (!g) return
    if (g.kind === 'node') {
      if (g.moved) layout.current?.release(g.i)
      else onSelect(graph.nodes[g.i]!.path)
    } else if (!g.moved) onSelect(null)
  }
  const onKeyDown = (e: RKeyboardEvent<HTMLCanvasElement>) => {
    const { w, h } = size.current
    const step = 60
    if (e.key === '+' || e.key === '=') zoomAt(1.3, w / 2, h / 2)
    else if (e.key === '-' || e.key === '_') zoomAt(1 / 1.3, w / 2, h / 2)
    else if (e.key === '0') { touched.current = false; fitRef.current() }
    else if (e.key === 'Escape') onSelect(null)
    else if (e.key.startsWith('Arrow')) {
      const v = view.current
      view.current = { ...v, x: v.x + (e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0), y: v.y + (e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0) }
      touched.current = true
      schedule()
    } else return
    e.preventDefault()
  }

  return (
    <div ref={wrap} className="relative h-full w-full overflow-hidden rounded-md border bg-background">
      <canvas
        ref={canvas}
        className="block h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-ring"
        tabIndex={0}
        aria-label="Đồ thị ghi chú. Phím + và − để phóng to, thu nhỏ, mũi tên để di chuyển, 0 để xem toàn bộ."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          if (!gesture.current && hover.current >= 0) {
            hover.current = -1
            schedule()
          }
        }}
        onKeyDown={onKeyDown}
      />
      {!compact && (
        <div className="absolute right-2 top-2 flex flex-col gap-1" role="group" aria-label="Thu phóng đồ thị">
          <Button type="button" size="icon" variant="secondary" className="size-11 md:size-9" aria-label="Phóng to" onClick={() => zoomAt(1.4, size.current.w / 2, size.current.h / 2)}><ZoomIn /></Button>
          <Button type="button" size="icon" variant="secondary" className="size-11 md:size-9" aria-label="Thu nhỏ" onClick={() => zoomAt(1 / 1.4, size.current.w / 2, size.current.h / 2)}><ZoomOut /></Button>
          <Button type="button" size="icon" variant="secondary" className="size-11 md:size-9" aria-label="Xem toàn bộ đồ thị" onClick={() => { touched.current = false; fitRef.current() }}><Maximize2 /></Button>
        </div>
      )}
    </div>
  )
}
