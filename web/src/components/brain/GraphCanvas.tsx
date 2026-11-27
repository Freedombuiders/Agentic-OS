// Canvas drawing of the brain graph: thousands of dots stay smooth because the layout runs in a worker and each
// frame is a handful of batched paths. Drag the background to pan, drag a dot to move it, wheel or the buttons to
// zoom, click a dot to select it. Keyboard: + / − zoom, arrows pan, 0 fits, Esc clears the selection.
// The canvas is aria-hidden: the page renders the same notes as a table for screen readers.
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-preact';
import { GAP_COLOR, layoutInput, ORPHAN_COLOR, type GraphData } from '@/lib/brain-graph';
import { startLayout, type LayoutHandle } from '@/lib/graph-layout-client';

export interface GraphCanvasProps {
  graph: GraphData;
  /** top folders in cluster order, with their colour (null = text colour) */
  dirs: { dir: string; color: string | null }[];
  degree: Map<string, number>;
  /** notes drawn bright; the rest is dimmed. null = all */
  lit: Set<string> | null;
  /** colour lit notes red (mode "Còn thiếu") */
  gap: boolean;
  selected: string | null;
  onSelect: (path: string | null) => void;
  /** bump to centre the view on `selected` */
  focusKey?: number;
}

type View = { k: number; x: number; y: number };
const MIN_K = 0.05;
const MAX_K = 8;
/** edges per stroked path (x2: pairs) */
const EDGE_CHUNK = 2 * 32;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const short = (s: string, n = 30) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function cssVar(el: Element, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

export function GraphCanvas({ graph, dirs, degree, lit, gap, selected, onSelect, focusKey = 0 }: GraphCanvasProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pos = useRef<Float32Array | null>(null);
  const view = useRef<View>({ k: 1, x: 0, y: 0 });
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const touched = useRef(false);
  const hover = useRef(-1);
  const frame = useRef(0);
  const layout = useRef<LayoutHandle | null>(null);
  const gesture = useRef<{ kind: 'pan' | 'node'; i: number; sx: number; sy: number; vx: number; vy: number; moved: boolean; id: number } | null>(null);

  const index = useMemo(() => new Map(graph.nodes.map((n, i) => [n.path, i])), [graph]);
  const pairs = useMemo(() => {
    const out: number[] = [];
    for (const e of graph.edges) {
      const a = index.get(e.from);
      const b = index.get(e.to);
      if (a !== undefined && b !== undefined) out.push(a, b);
    }
    return Int32Array.from(out);
  }, [graph, index]);
  const neighbours = useMemo(() => {
    const nb: number[][] = graph.nodes.map(() => []);
    for (let e = 0; e < pairs.length; e += 2) {
      nb[pairs[e]!]!.push(pairs[e + 1]!);
      nb[pairs[e + 1]!]!.push(pairs[e]!);
    }
    return nb;
  }, [graph, pairs]);
  const colorOfDir = useMemo(() => new Map(dirs.map((d) => [d.dir, d.color])), [dirs]);
  const radius = useMemo(() => Float32Array.from(graph.nodes, (n) => 3 + Math.min(Math.sqrt(degree.get(n.path) ?? 0), 6) * 0.9), [graph, degree]);

  // the latest props for the draw function, which runs outside render
  const props = useRef({ lit, gap, selected });
  props.current = { lit, gap, selected };

  function schedule(): void {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }

  function fit(): void {
    const p = pos.current;
    const { w, h } = size.current;
    if (!p || !p.length || !w || !h) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!);
      y0 = Math.min(y0, p[i + 1]!); y1 = Math.max(y1, p[i + 1]!);
    }
    const pad = 40;
    const k = clamp(Math.min((w - 2 * pad) / Math.max(x1 - x0, 1), (h - 2 * pad) / Math.max(y1 - y0, 1)), MIN_K, 2.5);
    view.current = { k, x: w / 2 - (k * (x0 + x1)) / 2, y: h / 2 - (k * (y0 + y1)) / 2 };
    schedule();
  }

  function draw(): void {
    frame.current = 0;
    const c = canvas.current;
    const p = pos.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const { w, h, dpr } = size.current;
    const { k, x: tx, y: ty } = view.current;
    const { lit: litSet, gap: gapMode, selected: sel } = props.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!p) return;
    const text = cssVar(c, '--color-text', '#e6e8ee');
    const muted = cssVar(c, '--color-text-muted', '#9aa3b2');
    const bg = cssVar(c, '--color-bg', '#0f1115');
    const n = graph.nodes.length;
    const isLit = (i: number) => !litSet || litSet.has(graph.nodes[i]!.path);
    const selI = sel ? (index.get(sel) ?? -1) : -1;
    const focusI = hover.current >= 0 ? hover.current : selI;

    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty);
    // edges: one path for the quiet ones, one for those touching the focused dot
    ctx.lineWidth = 1 / k;
    ctx.strokeStyle = muted;
    ctx.globalAlpha = litSet ? 0.07 : n > 800 ? 0.13 : 0.2;
    // short paths: a software rasteriser (no GPU canvas) handles many small paths much faster than one huge one
    ctx.beginPath();
    for (let e = 0; e < pairs.length; e += 2) {
      const a = pairs[e]!, b = pairs[e + 1]!;
      ctx.moveTo(p[2 * a]!, p[2 * a + 1]!);
      ctx.lineTo(p[2 * b]!, p[2 * b + 1]!);
      if (e % EDGE_CHUNK === EDGE_CHUNK - 2) {
        ctx.stroke();
        ctx.beginPath();
      }
    }
    ctx.stroke();
    if (litSet && litSet.size) {
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      let inPath = 0;
      for (let e = 0; e < pairs.length; e += 2) {
        const a = pairs[e]!, b = pairs[e + 1]!;
        if (!isLit(a) || !isLit(b)) continue;
        ctx.moveTo(p[2 * a]!, p[2 * a + 1]!);
        ctx.lineTo(p[2 * b]!, p[2 * b + 1]!);
        if (++inPath * 2 >= EDGE_CHUNK) {
          ctx.stroke();
          ctx.beginPath();
          inPath = 0;
        }
      }
      ctx.stroke();
    }
    if (focusI >= 0) {
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = cssVar(c, '--color-accent', '#6d8dff');
      ctx.lineWidth = 1.5 / k;
      ctx.beginPath();
      for (const b of neighbours[focusI] ?? []) {
        ctx.moveTo(p[2 * focusI]!, p[2 * focusI + 1]!);
        ctx.lineTo(p[2 * b]!, p[2 * b + 1]!);
      }
      ctx.stroke();
    }

    // dots, batched by colour and brightness
    const minR = 1.6 / k;
    const buckets = new Map<string, number[]>();
    const glow: number[] = [];
    for (let i = 0; i < n; i++) {
      const node = graph.nodes[i]!;
      const on = isLit(i);
      const orphan = !neighbours[i]!.length;
      let color = orphan ? ORPHAN_COLOR : (colorOfDir.get(node.dir) ?? text);
      if (gapMode && on && litSet) color = GAP_COLOR;
      const alpha = on ? (orphan && !litSet ? 0.55 : 0.95) : 0.13;
      if (on && litSet) glow.push(i);
      const key = `${color}|${alpha}`;
      (buckets.get(key) ?? buckets.set(key, []).get(key)!).push(i);
    }
    if (glow.length) {
      ctx.fillStyle = gapMode ? GAP_COLOR : text;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      for (const i of glow) {
        const r = Math.max(radius[i]! * 2.4, minR * 3);
        ctx.moveTo(p[2 * i]! + r, p[2 * i + 1]!);
        ctx.arc(p[2 * i]!, p[2 * i + 1]!, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    for (const [key, list] of buckets) {
      const [color, alpha] = key.split('|');
      ctx.fillStyle = color!;
      ctx.globalAlpha = Number(alpha);
      ctx.beginPath();
      for (const i of list) {
        const r = Math.max(radius[i]!, minR);
        // a dot under ~1.5 px looks the same as a square, which is cheaper to fill without a GPU
        if (r * k < 1.5) ctx.rect(p[2 * i]! - r, p[2 * i + 1]! - r, 2 * r, 2 * r);
        else {
          ctx.moveTo(p[2 * i]! + r, p[2 * i + 1]!);
          ctx.arc(p[2 * i]!, p[2 * i + 1]!, r, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const i of [selI, hover.current]) {
      if (i < 0) continue;
      ctx.strokeStyle = text;
      ctx.lineWidth = 2 / k;
      ctx.beginPath();
      ctx.arc(p[2 * i]!, p[2 * i + 1]!, Math.max(radius[i]!, minR) + 4 / k, 0, Math.PI * 2);
      ctx.stroke();
    }

    // labels in screen space, so they stay crisp
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    const sx = (i: number) => tx + p[2 * i]! * k;
    const sy = (i: number) => ty + p[2 * i + 1]! * k;
    const inView = (i: number) => sx(i) > -40 && sx(i) < w + 40 && sy(i) > -20 && sy(i) < h + 20;
    const label = (i: number, strong: boolean) => {
      const node = graph.nodes[i]!;
      const x = sx(i);
      const y = sy(i) + Math.max(radius[i]!, minR) * k + 14;
      ctx.font = `${strong ? 600 : 500} 12px ui-sans-serif, system-ui, sans-serif`;
      ctx.globalAlpha = strong || isLit(i) ? 1 : 0.4;
      ctx.lineWidth = 3;
      ctx.strokeStyle = bg;
      const t = short(node.title || node.path);
      ctx.strokeText(t, x, y);
      ctx.fillStyle = text;
      ctx.fillText(t, x, y);
    };
    const labelled = new Set<number>();
    if (k >= 1.1) {
      const cands: number[] = [];
      for (let i = 0; i < n; i++) if (inView(i)) cands.push(i);
      cands.sort((a, b) => neighbours[b]!.length - neighbours[a]!.length);
      for (const i of cands.slice(0, k >= 2 ? 160 : 60)) labelled.add(i);
    }
    if (focusI >= 0) for (const b of (neighbours[focusI] ?? []).slice(0, 24)) labelled.add(b);
    for (const i of labelled) if (i !== selI && i !== hover.current) label(i, false);
    if (selI >= 0) label(selI, true);
    if (hover.current >= 0 && hover.current !== selI) label(hover.current, true);

    // folder names above their cluster (when zoomed out enough to see clusters)
    if (k < 1.6) {
      ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
      ctx.globalAlpha = 0.95;
      for (const d of dirs) {
        if (!d.dir) continue;
        let cx = 0, cy = 0, m = 0, top = Infinity;
        for (let i = 0; i < n; i++) {
          if (graph.nodes[i]!.dir !== d.dir || !neighbours[i]!.length) continue;
          cx += p[2 * i]!; cy += p[2 * i + 1]!; m++;
        }
        if (m < 2) continue;
        cx /= m; cy /= m;
        for (let i = 0; i < n; i++) {
          if (graph.nodes[i]!.dir !== d.dir || !neighbours[i]!.length) continue;
          const dist = Math.hypot(p[2 * i]! - cx, p[2 * i + 1]! - cy);
          if (dist < 260) top = Math.min(top, p[2 * i + 1]!);
        }
        const x = tx + cx * k;
        const y = ty + (Number.isFinite(top) ? top : cy) * k - 10;
        ctx.lineWidth = 4;
        ctx.strokeStyle = bg;
        ctx.strokeText(`${d.dir}/`, x, y);
        ctx.fillStyle = d.color ?? text;
        ctx.fillText(`${d.dir}/`, x, y);
      }
    }
    ctx.globalAlpha = 1;
  }

  // layout: (re)start when the graph changes
  useEffect(() => {
    touched.current = false;
    pos.current = null;
    const input = layoutInput(graph, dirs.map((d) => d.dir));
    let first = true;
    layout.current = startLayout(input, (p, done) => {
      pos.current = p;
      if ((first || !touched.current) && !gesture.current) fit();
      first = false;
      if (done) schedule();
      schedule();
    });
    return () => {
      layout.current?.stop();
      layout.current = null;
    };
  }, [graph]);

  // size the canvas to its box (device pixels)
  useEffect(() => {
    const el = wrap.current;
    const c = canvas.current;
    if (!el || !c || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]!.contentRect;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      size.current = { w: r.width, h: r.height, dpr };
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      if (!touched.current) fit();
      schedule();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => schedule(), [lit, gap, selected, dirs]);

  // centre on the selection when asked (search, table, folder list)
  useEffect(() => {
    if (!focusKey || !selected) return;
    const i = index.get(selected);
    const p = pos.current;
    if (i === undefined || !p) return;
    const { w, h } = size.current;
    const k = Math.max(view.current.k, 1.2);
    view.current = { k, x: w / 2 - p[2 * i]! * k, y: h / 2 - p[2 * i + 1]! * k };
    touched.current = true;
    schedule();
  }, [focusKey]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function local(e: PointerEvent | WheelEvent | MouseEvent) {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function nodeAt(sx: number, sy: number): number {
    const p = pos.current;
    if (!p) return -1;
    const { k, x, y } = view.current;
    const wx = (sx - x) / k;
    const wy = (sy - y) / k;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < graph.nodes.length; i++) {
      const d = (p[2 * i]! - wx) ** 2 + (p[2 * i + 1]! - wy) ** 2;
      const r = Math.max(radius[i]! + 2, 9 / k);
      if (d < r * r && d < bestD) {
        best = i;
        bestD = d;
      }
    }
    return best;
  }
  function zoomAt(f: number, mx: number, my: number): void {
    touched.current = true;
    const v = view.current;
    const k = clamp(v.k * f, MIN_K, MAX_K);
    view.current = { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k };
    schedule();
  }

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const m = local(e);
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), m.x, m.y);
    };
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => c.removeEventListener('wheel', onWheel);
  }, []);

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    const m = local(e);
    const i = nodeAt(m.x, m.y);
    const v = view.current;
    gesture.current = { kind: i >= 0 ? 'node' : 'pan', i, sx: m.x, sy: m.y, vx: v.x, vy: v.y, moved: false, id: e.pointerId };
    canvas.current?.setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    const m = local(e);
    const g = gesture.current;
    if (!g) {
      const i = nodeAt(m.x, m.y);
      if (i !== hover.current) {
        hover.current = i;
        if (canvas.current) canvas.current.style.cursor = i >= 0 ? 'pointer' : 'grab';
        schedule();
      }
      return;
    }
    if (!g.moved && Math.hypot(m.x - g.sx, m.y - g.sy) < 4) return;
    g.moved = true;
    touched.current = true;
    if (g.kind === 'pan') {
      view.current = { ...view.current, x: g.vx + m.x - g.sx, y: g.vy + m.y - g.sy };
    } else {
      const { k, x, y } = view.current;
      const wx = (m.x - x) / k;
      const wy = (m.y - y) / k;
      const p = pos.current;
      if (p) {
        p[2 * g.i] = wx;
        p[2 * g.i + 1] = wy;
      }
      layout.current?.pin(g.i, wx, wy);
    }
    schedule();
  }
  function onPointerUp() {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.kind === 'node') {
      if (g.moved) layout.current?.release(g.i);
      else onSelect(graph.nodes[g.i]!.path);
    } else if (!g.moved) onSelect(null);
  }
  function onKeyDown(e: KeyboardEvent) {
    const { w, h } = size.current;
    const step = 60;
    if (e.key === '+' || e.key === '=') zoomAt(1.3, w / 2, h / 2);
    else if (e.key === '-' || e.key === '_') zoomAt(1 / 1.3, w / 2, h / 2);
    else if (e.key === '0') { touched.current = false; fit(); }
    else if (e.key === 'Escape') onSelect(null);
    else if (e.key.startsWith('Arrow')) {
      const v = view.current;
      view.current = { ...v, x: v.x + (e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0), y: v.y + (e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0) };
      touched.current = true;
      schedule();
    } else return;
    e.preventDefault();
  }

  return (
    <div ref={wrap} class="bg-canvas-wrap">
      <canvas
        ref={canvas}
        class="bg-canvas"
        tabIndex={0}
        aria-label="Đồ thị ghi chú. Phím + và − để phóng to, mũi tên để di chuyển, 0 để xem toàn bộ. Danh sách ghi chú dạng bảng nằm dưới đồ thị."
        data-testid="graph-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => { if (!gesture.current && hover.current >= 0) { hover.current = -1; schedule(); } }}
        onKeyDown={onKeyDown}
      />
      <div class="bg-zoom" role="group" aria-label="Thu phóng đồ thị">
        <button type="button" class="bg-icon-btn" aria-label="Phóng to" onClick={() => zoomAt(1.4, size.current.w / 2, size.current.h / 2)}><ZoomIn size={16} /></button>
        <button type="button" class="bg-icon-btn" aria-label="Thu nhỏ" onClick={() => zoomAt(1 / 1.4, size.current.w / 2, size.current.h / 2)}><ZoomOut size={16} /></button>
        <button type="button" class="bg-icon-btn" aria-label="Xem toàn bộ đồ thị" onClick={() => { touched.current = false; fit(); }}><Maximize2 size={16} /></button>
      </div>
    </div>
  );
}
