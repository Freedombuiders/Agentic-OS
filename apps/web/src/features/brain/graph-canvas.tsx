// Vẽ đồ thị ghi chú bằng canvas; layout lực chạy trong Web Worker. Kéo nền để di chuyển, kéo chấm để dời chấm,
// lăn chuột hoặc nút để thu phóng, bấm chấm để chọn. Phím: + / − thu phóng, mũi tên di chuyển, 0 xem toàn bộ.
// Mở đồ thị: ghi chú "mọc" dần từ các ghi chú trung tâm lan ra theo liên kết (revealOrder), chấm nảy ra, đường nối vẽ dài dần.
import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import type { PointerEvent as RPointerEvent, KeyboardEvent as RKeyboardEvent } from 'react'
import { Maximize2, Sparkles, ZoomIn, ZoomOut } from 'lucide-react'
import type { BrainGraph } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { brainI18n } from '@/i18n/brain'
import { GAP_COLOR, groupKey, layoutInput, type ColorBy, type Legend } from './brain-graph'
import { DEFAULT_FORCES, type ForceParams } from './graph-layout'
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
  /** thông số lực (mặc định kiểu Obsidian) */
  forces?: Partial<ForceParams>
  /** hệ số kích thước chấm / độ dày đường nối */
  display?: { nodeSize?: number; linkWidth?: number }
  /** nút thêm ở góc trên phải (bảng cài đặt) */
  extra?: ReactNode
  /** ẩn nút thu phóng (đồ thị nhỏ) */
  compact?: boolean
}

type View = { k: number; x: number; y: number }
const MIN_K = 0.05
const MAX_K = 8
const EDGE_CHUNK = 2 * 32
/** chữ hiện dần khi phóng to: trong suốt dưới TEXT_K0, đậm hẳn từ TEXT_K1 (như textFadeMultiplier của Obsidian) */
const TEXT_K0 = 0.5
const TEXT_K1 = 1.3
const DIM_MS = 150
/** hiệu ứng mọc: một chấm nảy ra trong NODE_MS, vòng sáng loé trong PULSE_MS, đường nối vẽ dài trong EDGE_MS */
const NODE_MS = 420
const PULSE_MS = 650
const EDGE_MS = 380
/** tổng thời gian mọc cả đồ thị: đồ thị to không làm người xem chờ lâu */
const revealSpan = (n: number) => clamp(900 + n * 7, 1200, 4000)
const easeOutBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Thứ tự mọc: BFS từ ghi chú nhiều liên kết nhất, mỗi cụm bắt đầu từ trung tâm của nó; ghi chú mồ côi cuối cùng. */
function revealOrder(neighbours: number[][]): Int32Array {
  const n = neighbours.length
  const seen = new Uint8Array(n)
  const out = new Int32Array(n)
  let w = 0
  const byDeg = Array.from({ length: n }, (_, i) => i).sort((a, b) => neighbours[b]!.length - neighbours[a]!.length)
  for (const start of byDeg) {
    if (seen[start]) continue
    seen[start] = 1
    out[w++] = start
    for (let r = w - 1; r < w; r++) {
      const cur = out[r]!
      const nb = [...neighbours[cur]!].sort((a, b) => neighbours[b]!.length - neighbours[a]!.length)
      for (const b of nb) {
        if (seen[b]) continue
        seen[b] = 1
        out[w++] = b
      }
    }
  }
  return out
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const short = (s: string, n = 30) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const cssVar = (el: Element, name: string, fallback: string) => getComputedStyle(el).getPropertyValue(name).trim() || fallback

interface Gesture { kind: 'pan' | 'node'; i: number; sx: number; sy: number; vx: number; vy: number; moved: boolean }

export function GraphCanvas({ graph, by, groups, degree, lit, gap, selected, onSelect, forces, display, extra, compact = false }: GraphCanvasProps) {
  const t = brainI18n.useT()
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
  const dim = useRef(0)
  const lastFocus = useRef(-1)
  const lastDraw = useRef(0)
  /** lúc (performance.now) từng chấm bắt đầu mọc; -Infinity = đã có sẵn */
  const born = useRef<Float64Array>(new Float64Array(0))
  const revealEnd = useRef(0)
  /** thời điểm mọc theo ghi chú: đồ thị đổi (thêm ghi chú, hay React chạy lại effect) thì ghi chú cũ giữ lịch cũ,
   *  chỉ ghi chú mới mọc ra; không phát lại cả đồ thị */
  const bornByPath = useRef<Map<string, number> | null>(null)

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
  const radius = useMemo(() => Float32Array.from(graph.nodes, (n) => 2.6 + Math.min(Math.sqrt(degree.get(n.path) ?? 0), 9) * 1.1), [graph, degree])

  const forcesRef = useRef(forces)
  forcesRef.current = forces
  const live = useRef({ lit, gap, selected, by, sz: display?.nodeSize ?? 1, lw: display?.linkWidth ?? 1 })
  live.current = { lit, gap, selected, by, sz: display?.nodeSize ?? 1, lw: display?.linkWidth ?? 1 }

  const schedule = useCallback(() => {
    if (!frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        drawRef.current()
      })
    }
  }, [])

  /** Đặt lịch mọc. all = phát lại cả đồ thị (nút Phát lại); lần mở đầu tiên cũng mọc cả đồ thị. */
  const startReveal = useCallback((all: boolean) => {
    const n = graph.nodes.length
    const now = performance.now()
    if (reducedMotion() || !n) {
      born.current = new Float64Array(n).fill(-Infinity)
      revealEnd.current = 0
      bornByPath.current = new Map(graph.nodes.map((x) => [x.path, -Infinity]))
      return
    }
    const tail = Math.max(NODE_MS, PULSE_MS, EDGE_MS)
    const order = revealOrder(neighbours)
    const prev = all ? null : bornByPath.current
    const b = new Float64Array(n)
    if (!prev) {
      const span = revealSpan(n)
      // nhịp chậm ở đầu (thấy từng ghi chú trung tâm) rồi tràn nhanh: thời điểm = span · (hạng/n)^0.62
      for (let r = 0; r < n; r++) b[order[r]!] = now + 120 + span * Math.pow(r / Math.max(n - 1, 1), 0.62)
      revealEnd.current = now + 120 + span + tail
    } else {
      let j = 0
      for (const i of order) {
        const old = prev.get(graph.nodes[i]!.path)
        b[i] = old ?? now + 150 + 90 * j++
      }
      revealEnd.current = Math.max(revealEnd.current, j ? now + 150 + 90 * j + tail : 0)
    }
    born.current = b
    bornByPath.current = new Map(graph.nodes.map((x, i) => [x.path, b[i]!]))
    schedule()
  }, [graph, neighbours, schedule])

  fitRef.current = () => {
    const p = pos.current
    const { w, h } = size.current
    if (!p || !p.length || !w || !h) return
    // bỏ 2% chấm xa nhất mỗi phía để vài ghi chú mồ côi bay xa không làm thu nhỏ cả đồ thị
    const m = p.length / 2
    const xs = new Float32Array(m)
    const ys = new Float32Array(m)
    for (let i = 0; i < m; i++) { xs[i] = p[2 * i]!; ys[i] = p[2 * i + 1]! }
    xs.sort(); ys.sort()
    const cut = m > 50 ? Math.floor(m * 0.02) : 0
    const x0 = xs[cut]!, x1 = xs[m - 1 - cut]!, y0 = ys[cut]!, y1 = ys[m - 1 - cut]!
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
    const { lit: litSet, gap: gapMode, selected: sel, by: colorBy, sz, lw } = live.current
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (!p) return
    const text = cssVar(c, '--foreground', '#e6e8ee')
    const muted = cssVar(c, '--muted-foreground', '#9aa3b2')
    const bg = cssVar(c, '--background', '#0f1115')
    const accent = cssVar(c, '--primary', '#6d8dff')
    const n = graph.nodes.length
    const isLit = (i: number) => !litSet || litSet.has(graph.nodes[i]!.path)
    const rad = (i: number) => radius[i]! * sz
    const selI = sel ? (index.get(sel) ?? -1) : -1
    const hoverI = hover.current
    // làm mờ dần (~150ms) khi rê chuột vào/ra một chấm
    const now = performance.now()
    const bornAt = born.current.length === n ? born.current : null
    const revealing = !!bornAt && now < revealEnd.current
    /** 0 = chưa mọc, 1 = xong (có thể vượt 1 một chút lúc nảy) */
    const grow = (i: number) => {
      if (!revealing) return 1
      const t = (now - bornAt![i]!) / NODE_MS
      return t <= 0 ? 0 : t >= 1 ? 1 : easeOutBack(t)
    }
    const shown = (i: number) => !revealing || now >= bornAt![i]!
    const dt = now - lastDraw.current > 100 ? 16 : now - lastDraw.current
    lastDraw.current = now
    const target = hoverI >= 0 ? 1 : 0
    if (hoverI >= 0) lastFocus.current = hoverI
    if (dim.current !== target) {
      const step = dt / DIM_MS
      dim.current = target > dim.current ? Math.min(target, dim.current + step) : Math.max(target, dim.current - step)
      schedule()
    }
    const d = dim.current
    const fi = hoverI >= 0 ? hoverI : d > 0 ? lastFocus.current : -1
    const inFocus = new Uint8Array(n)
    if (fi >= 0) {
      inFocus[fi] = 1
      for (const b of neighbours[fi]!) inFocus[b] = 1
    }
    const fade = 1 - 0.85 * d

    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty)
    ctx.lineWidth = Math.max(0.6, 0.8 * lw) / k
    ctx.strokeStyle = muted
    ctx.globalAlpha = (litSet ? 0.07 : n > 3000 ? 0.1 : n > 800 ? 0.16 : 0.3) * fade
    const edgeAlpha = ctx.globalAlpha
    const growing: number[] = []
    ctx.beginPath()
    for (let e = 0; e < pairs.length; e += 2) {
      const a = pairs[e]!, b = pairs[e + 1]!
      if (revealing) {
        const t = now - Math.max(bornAt![a]!, bornAt![b]!)
        if (t < 0) continue
        if (t < EDGE_MS) { growing.push(a, b); continue }
      }
      ctx.moveTo(p[2 * a]!, p[2 * a + 1]!)
      ctx.lineTo(p[2 * b]!, p[2 * b + 1]!)
      if (e % EDGE_CHUNK === EDGE_CHUNK - 2) {
        ctx.stroke()
        ctx.beginPath()
      }
    }
    ctx.stroke()
    // đường nối đang mọc: vẽ dài dần từ ghi chú có trước tới ghi chú vừa mọc, đậm hơn một chút cho dễ thấy
    if (growing.length) {
      ctx.strokeStyle = accent
      for (let g = 0; g < growing.length; g += 2) {
        let a = growing[g]!, b = growing[g + 1]!
        if (bornAt![a]! > bornAt![b]!) [a, b] = [b, a]
        const t = easeOutCubic(clamp((now - bornAt![b]!) / EDGE_MS, 0, 1))
        ctx.globalAlpha = Math.min(1, edgeAlpha * 2.5) * (1 - 0.5 * t) + edgeAlpha * 0.5 * t
        ctx.beginPath()
        ctx.moveTo(p[2 * a]!, p[2 * a + 1]!)
        ctx.lineTo(p[2 * a]! + (p[2 * b]! - p[2 * a]!) * t, p[2 * a + 1]! + (p[2 * b + 1]! - p[2 * a + 1]!) * t)
        ctx.stroke()
      }
      ctx.strokeStyle = muted
    }
    if (litSet && litSet.size) {
      ctx.globalAlpha = 0.3 * fade
      ctx.beginPath()
      let inPath = 0
      for (let e = 0; e < pairs.length; e += 2) {
        const a = pairs[e]!, b = pairs[e + 1]!
        if (!isLit(a) || !isLit(b) || !shown(a) || !shown(b)) continue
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
    if (fi >= 0 && d > 0) {
      ctx.globalAlpha = 0.9 * d
      ctx.strokeStyle = accent
      ctx.lineWidth = Math.max(1.1, 1.3 * lw) / k
      ctx.beginPath()
      for (const b of neighbours[fi]!) {
        ctx.moveTo(p[2 * fi]!, p[2 * fi + 1]!)
        ctx.lineTo(p[2 * b]!, p[2 * b + 1]!)
      }
      ctx.stroke()
    }

    const minR = 1.4 / k
    const buckets = new Map<string, number[]>()
    const glow: number[] = []
    const pulses: number[] = []
    for (let i = 0; i < n; i++) {
      if (!shown(i)) continue
      if (revealing && now - bornAt![i]! < PULSE_MS) pulses.push(i)
      const node = graph.nodes[i]!
      const on = isLit(i)
      const orphan = !neighbours[i]!.length
      let color = colorBy === 'none' ? muted : (colorOf.get(groupKey(node, colorBy)) ?? muted)
      if (gapMode && on && litSet) color = GAP_COLOR
      let alpha = on ? (orphan && !litSet ? 0.7 : 0.9) : 0.13
      if (on && litSet) glow.push(i)
      if (inFocus[i]) {
        color = accent
        alpha = alpha + (1 - alpha) * d
      } else alpha *= fade
      if (revealing) alpha *= clamp((now - bornAt![i]!) / (NODE_MS * 0.6), 0, 1)
      const key = `${color}|${alpha.toFixed(2)}`
      let list = buckets.get(key)
      if (!list) buckets.set(key, (list = []))
      list.push(i)
    }
    if (glow.length) {
      ctx.fillStyle = gapMode ? GAP_COLOR : text
      ctx.globalAlpha = 0.16
      ctx.beginPath()
      for (const i of glow) {
        const r = Math.max(rad(i) * 2.4, minR * 3)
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
        const r = Math.max(rad(i), minR) * grow(i)
        if (r * k < 1.5) ctx.rect(p[2 * i]! - r, p[2 * i + 1]! - r, 2 * r, 2 * r)
        else {
          ctx.moveTo(p[2 * i]! + r, p[2 * i + 1]!)
          ctx.arc(p[2 * i]!, p[2 * i + 1]!, r, 0, Math.PI * 2)
        }
      }
      ctx.fill()
    }
    // vòng sáng loé khi một ghi chú vừa mọc
    if (pulses.length) {
      ctx.strokeStyle = accent
      ctx.lineWidth = 1.6 / k
      for (const i of pulses) {
        const t = (now - bornAt![i]!) / PULSE_MS
        ctx.globalAlpha = 0.55 * (1 - t)
        ctx.beginPath()
        ctx.arc(p[2 * i]!, p[2 * i + 1]!, Math.max(rad(i), minR) * (1 + 2.2 * easeOutCubic(t)) + 2 / k, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
    for (const i of [selI, hoverI]) {
      if (i < 0) continue
      ctx.strokeStyle = i === selI ? accent : text
      ctx.lineWidth = 1.5 / k
      ctx.beginPath()
      ctx.arc(p[2 * i]!, p[2 * i + 1]!, Math.max(rad(i), minR) + 3 / k, 0, Math.PI * 2)
      ctx.stroke()
    }

    // chữ: hiện dần theo mức phóng, ghi chú đang chọn / rê chuột / hàng xóm luôn có chữ; bỏ nhãn nếu đè lên nhãn đã vẽ
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    ctx.font = `500 ${compact ? 11 : 12}px ui-sans-serif, system-ui, sans-serif`
    const sx = (i: number) => tx + p[2 * i]! * k
    const sy = (i: number) => ty + p[2 * i + 1]! * k
    const inView = (i: number) => sx(i) > -40 && sx(i) < w + 40 && sy(i) > -20 && sy(i) < h + 20
    const taBase = compact ? 1 : clamp((k - TEXT_K0) / (TEXT_K1 - TEXT_K0), 0, 1)
    const boxes: number[] = []
    const tryLabel = (i: number, alpha: number, strong: boolean): void => {
      if (revealing) alpha *= clamp((now - bornAt![i]! - NODE_MS * 0.5) / NODE_MS, 0, 1)
      if (alpha <= 0.02) return
      const node = graph.nodes[i]!
      const t = short(node.title || node.path)
      const tw = ctx.measureText(t).width
      const x = sx(i)
      const y = sy(i) + Math.max(rad(i), minR) * k + 13
      const x0 = x - tw / 2 - 2, x1 = x + tw / 2 + 2, y0 = y - 11, y1 = y + 4
      for (let b = 0; b < boxes.length; b += 4) {
        if (x0 < boxes[b + 2]! && x1 > boxes[b]! && y0 < boxes[b + 3]! && y1 > boxes[b + 1]!) return
      }
      boxes.push(x0, y0, x1, y1)
      ctx.globalAlpha = alpha * (strong || isLit(i) ? 1 : 0.4)
      ctx.lineWidth = 3
      ctx.strokeStyle = bg
      ctx.strokeText(t, x, y)
      ctx.fillStyle = strong ? text : muted
      ctx.fillText(t, x, y)
    }
    const done = new Set<number>()
    const order = (i: number, alpha: number, strong: boolean) => {
      if (done.has(i)) return
      done.add(i)
      tryLabel(i, alpha, strong)
    }
    if (selI >= 0) order(selI, 1, true)
    if (hoverI >= 0) order(hoverI, 1, true)
    if (fi >= 0 && d > 0) for (const b of neighbours[fi]!.slice(0, 40)) order(b, d, true)
    if (taBase > 0.02) {
      const cands: number[] = []
      for (let i = 0; i < n; i++) if (inView(i) && !done.has(i)) cands.push(i)
      cands.sort((a, b) => neighbours[b]!.length - neighbours[a]!.length)
      for (const i of cands.slice(0, compact ? 12 : 500)) order(i, taBase * (fade < 1 && !inFocus[i] ? fade : 1), false)
    }
    ctx.globalAlpha = 1
    if (revealing) schedule()
  }

  // layout: chạy lại khi đồ thị hoặc cách tô nhóm đổi
  useEffect(() => {
    touched.current = false
    pos.current = null
    startReveal(false)
    const input = layoutInput(graph, forcesRef.current)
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, schedule])

  // đổi thanh trượt lực: gửi cho worker rồi đánh thức mô phỏng
  const fc = { ...DEFAULT_FORCES, ...forces }
  const lastForces = useRef(JSON.stringify(fc))
  useEffect(() => {
    const j = JSON.stringify(fc)
    if (j === lastForces.current) return
    lastForces.current = j
    layout.current?.setParams(fc)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fc.center, fc.repel, fc.linkStrength, fc.linkDistance])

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

  useEffect(() => schedule(), [lit, gap, selected, groups, by, display?.nodeSize, display?.linkWidth, schedule])
  // Đặt lại frame.current: nếu chỉ huỷ mà giữ mã cũ, schedule() tưởng còn khung chờ và không bao giờ vẽ nữa
  // (React StrictMode gỡ rồi gắn lại component một lần ở bản dev, nên đồ thị trắng trơn).
  useEffect(() => () => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
  }, [])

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
    const b = born.current
    const now = performance.now()
    for (let i = 0; i < graph.nodes.length; i++) {
      if (b.length === graph.nodes.length && now < b[i]!) continue
      const d = (p[2 * i]! - wx) ** 2 + (p[2 * i + 1]! - wy) ** 2
      const r = Math.max(radius[i]! * live.current.sz + 2, 8 / k)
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
        aria-label={t('graphCanvas.aria')}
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
        <div className="absolute right-2 top-2 flex flex-col gap-1" role="group" aria-label={t('graphCanvas.zoomGroupAria')}>
          {extra}
          <Button type="button" size="icon" variant="secondary" className="size-11 md:size-9" aria-label={t('graphCanvas.zoomIn')} onClick={() => zoomAt(1.4, size.current.w / 2, size.current.h / 2)}><ZoomIn /></Button>
          <Button type="button" size="icon" variant="secondary" className="size-11 md:size-9" aria-label={t('graphCanvas.zoomOut')} onClick={() => zoomAt(1 / 1.4, size.current.w / 2, size.current.h / 2)}><ZoomOut /></Button>
          <Button type="button" size="icon" variant="secondary" className="size-11 md:size-9" aria-label={t('graphCanvas.fit')} onClick={() => { touched.current = false; fitRef.current() }}><Maximize2 /></Button>
          <Button type="button" size="icon" variant="secondary" className="size-11 md:size-9" aria-label={t('graphCanvas.replay')} title={t('graphCanvas.replay')} onClick={() => { touched.current = false; fitRef.current(); startReveal(true) }}><Sparkles /></Button>
        </div>
      )}
    </div>
  )
}
