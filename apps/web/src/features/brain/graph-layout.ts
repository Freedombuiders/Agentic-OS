// Force layout for the brain graph, theo kiểu Obsidian / d3-force (không chép mã của d3). Mảng thuần, không DOM:
// chạy trong Web Worker (graph-layout.worker.ts), hoặc trên luồng chính khi không có worker (test). Các lực:
//   - kéo nhẹ mọi chấm về tâm (x/y về 0), như forceCenter/forceX/forceY;
//   - đẩy nhau (many-body) bằng cây tứ phân Barnes–Hut, O(n log n) mỗi tick, có tầm xa tối đa;
//   - lò xo theo liên kết với khoảng cách mục tiêu, độ cứng chia theo bậc nhỏ hơn để hub không bị giật;
//   - giảm tốc (velocity decay). Không có neo thư mục hay vòng ghi chú mồ côi: ghi chú không nối chỉ chịu lực đẩy
//     và lực tâm nên tự tản thành quầng mềm quanh cụm.

export interface ForceParams {
  /** 0..1: lực hút về tâm (Obsidian "Center force", mặc định 0.52) */
  center: number
  /** 0..20: lực đẩy (Obsidian "Repel force", mặc định 10) */
  repel: number
  /** 0..2: độ cứng lò xo liên kết (mặc định 1) */
  linkStrength: number
  /** 20..250: khoảng cách liên kết mục tiêu, đơn vị đồ thị (mặc định 70) */
  linkDistance: number
}

export const DEFAULT_FORCES: ForceParams = { center: 0.52, repel: 10, linkStrength: 1, linkDistance: 70 }

export interface LayoutInput {
  n: number
  /** pairs of node indexes: [a0, b0, a1, b1, …] */
  edges: Uint32Array
  params?: Partial<ForceParams>
  seed?: number
}

/** quy đổi số trên thanh trượt sang hệ số của lực */
const CENTER_K = 0.08
const REPEL_K = 4
const MAX_REACH = 450

const THETA2 = 0.81
const VELOCITY_DECAY = 0.4
const ALPHA_MIN = 0.003
const ALPHA_DECAY = 1 - Math.pow(ALPHA_MIN, 1 / 280)

interface Quad {
  x0: number;
  y0: number;
  size: number;
  /** centre of mass */
  cx: number;
  cy: number;
  mass: number;
  /** leaf: node index (−1 = internal or empty) */
  leaf: number;
  /** leaf with several nodes at the same spot */
  more?: number[];
  kids?: (Quad | undefined)[];
}

export class ForceLayout {
  readonly n: number
  readonly x: Float32Array
  readonly y: Float32Array
  private vx: Float32Array
  private vy: Float32Array
  private degree: Uint32Array
  private bias: Float32Array
  private strength: Float32Array
  private fixed = new Map<number, { x: number; y: number }>()
  private params: ForceParams
  private stack: Quad[] = []
  alpha = 1
  private alphaTarget = 0

  private input: LayoutInput

  constructor(input: LayoutInput) {
    this.input = input
    this.params = { ...DEFAULT_FORCES, ...input.params }
    const { n, edges } = input
    this.n = n
    this.x = new Float32Array(n)
    this.y = new Float32Array(n)
    this.vx = new Float32Array(n)
    this.vy = new Float32Array(n)
    this.degree = new Uint32Array(n)
    for (let i = 0; i < edges.length; i++) this.degree[edges[i]!]!++
    const m = edges.length / 2
    this.bias = new Float32Array(m)
    this.strength = new Float32Array(m)
    for (let e = 0; e < m; e++) {
      const a = edges[2 * e]!
      const b = edges[2 * e + 1]!
      this.bias[e] = this.degree[a]! / (this.degree[a]! + this.degree[b]!)
      this.strength[e] = 1 / Math.min(this.degree[a]!, this.degree[b]!)
    }
    // vị trí đầu theo hoa hướng dương (như d3): xác định, không cần số ngẫu nhiên
    const golden = Math.PI * (3 - Math.sqrt(5))
    // cộng thêm nhiễu xác định nhỏ để mạng xoắn ốc không giữ nguyên thành các vòng cung
    let seed = (input.seed ?? 7) >>> 0
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296 - 0.5
    }
    for (let i = 0; i < n; i++) {
      const r = 10 * Math.sqrt(0.5 + i)
      const a = i * golden
      this.x[i] = r * Math.cos(a) + rand() * 14
      this.y[i] = r * Math.sin(a) + rand() * 14
    }
  }

  /** settled: nothing moves enough to redraw */
  get done(): boolean {
    return this.alpha < ALPHA_MIN && this.alphaTarget === 0
  }

  /** đổi thông số lực khi đang chạy rồi đánh thức mô phỏng */
  setParams(p: Partial<ForceParams>): void {
    this.params = { ...this.params, ...p }
    this.reheat(0.3)
    this.cool()
  }

  /** wake the simulation (after a drag): alphaTarget 0.3 như Obsidian */
  reheat(target = 0.3): void {
    this.alphaTarget = target
    if (this.alpha < target) this.alpha = target
  }

  cool(): void {
    this.alphaTarget = 0
  }

  /** hold node i at (x, y) while it is dragged; null releases it */
  pin(i: number, at: { x: number; y: number } | null): void {
    if (at) this.fixed.set(i, at)
    else this.fixed.delete(i)
  }

  tick(): void {
    const { n, x, y, vx, vy } = this
    const alpha = (this.alpha += (this.alphaTarget - this.alpha) * ALPHA_DECAY)
    this.links(alpha)
    this.charge(alpha)
    const pull = this.params.center * CENTER_K * alpha
    for (let i = 0; i < n; i++) {
      vx[i]! -= x[i]! * pull
      vy[i]! -= y[i]! * pull
    }
    for (let i = 0; i < n; i++) {
      const f = this.fixed.get(i)
      if (f) {
        x[i] = f.x
        y[i] = f.y
        vx[i] = 0
        vy[i] = 0
        continue
      }
      vx[i]! *= 1 - VELOCITY_DECAY
      vy[i]! *= 1 - VELOCITY_DECAY
      x[i]! += vx[i]!
      y[i]! += vy[i]!
    }
  }

  private links(alpha: number): void {
    const { edges } = this.input
    const { x, y, vx, vy } = this
    const { linkStrength, linkDistance } = this.params
    const m = edges.length / 2
    for (let e = 0; e < m; e++) {
      const a = edges[2 * e]!
      const b = edges[2 * e + 1]!
      let dx = x[b]! + vx[b]! - x[a]! - vx[a]!
      let dy = y[b]! + vy[b]! - y[a]! - vy[a]!
      let l = Math.hypot(dx, dy) || 1e-6
      l = ((l - linkDistance) / l) * alpha * this.strength[e]! * linkStrength
      dx *= l
      dy *= l
      const bb = this.bias[e]!
      vx[b]! -= dx * bb
      vy[b]! -= dy * bb
      vx[a]! += dx * (1 - bb)
      vy[a]! += dy * (1 - bb)
    }
  }

  private charge(alpha: number): void {
    const { n, x, y, vx, vy } = this
    if (n < 2) return
    const root = buildTree(n, x, y)
    const strength = -this.params.repel * REPEL_K * alpha
    const maxD2 = MAX_REACH * MAX_REACH
    const stack = this.stack
    for (let i = 0; i < n; i++) {
      const xi = x[i]!
      const yi = y[i]!
      stack.length = 0
      stack.push(root)
      let fx = 0
      let fy = 0
      while (stack.length) {
        const q = stack.pop()!
        if (!q.mass) continue
        let dx = q.cx - xi
        let dy = q.cy - yi
        let l = dx * dx + dy * dy
        const isLeaf = !q.kids
        if (!isLeaf && (q.size * q.size) / THETA2 >= l) {
          for (const k of q.kids!) if (k) stack.push(k)
          continue
        }
        if (isLeaf && q.leaf === i && !q.more) continue
        if (l > maxD2) continue
        if (l === 0) {
          dx = (i % 7) - 3 || 1
          dy = (i % 5) - 2 || 1
          l = dx * dx + dy * dy
        }
        if (l < 1) l = Math.sqrt(l)
        // cửa sổ mượt về 0 ở tầm tối đa: không có mép cứng nên không sinh ra vòng tròn đồng tâm
        const win = 1 - l / maxD2
        const wgt = win * win
        // a leaf with several nodes counts the others, not itself
        const mass = isLeaf && (q.leaf === i || q.more?.includes(i)) ? q.mass - 1 : q.mass
        fx += (dx * strength * mass * wgt) / l
        fy += (dy * strength * mass * wgt) / l
      }
      vx[i]! += fx
      vy[i]! += fy
    }
  }

  /** positions as one interleaved array [x0, y0, x1, y1, …] (what the worker posts) */
  snapshot(): Float32Array {
    const out = new Float32Array(this.n * 2)
    for (let i = 0; i < this.n; i++) {
      out[2 * i] = this.x[i]!
      out[2 * i + 1] = this.y[i]!
    }
    return out
  }
}

/** Barnes–Hut quadtree over the current positions, with centres of mass. */
function buildTree(n: number, x: Float32Array, y: Float32Array): Quad {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    if (x[i]! < x0) x0 = x[i]!;
    if (y[i]! < y0) y0 = y[i]!;
    if (x[i]! > x1) x1 = x[i]!;
    if (y[i]! > y1) y1 = y[i]!;
  }
  const root: Quad = { x0, y0, size: Math.max(x1 - x0, y1 - y0, 1) + 1, cx: 0, cy: 0, mass: 0, leaf: -1 };

  const place = (q: Quad, i: number, depth: number): void => {
    const h = q.size / 2;
    const right = x[i]! >= q.x0 + h ? 1 : 0;
    const down = y[i]! >= q.y0 + h ? 1 : 0;
    const k = right + 2 * down;
    const kid = (q.kids![k] ??= { x0: q.x0 + right * h, y0: q.y0 + down * h, size: h, cx: 0, cy: 0, mass: 0, leaf: -1 });
    insert(kid, i, depth + 1);
  };
  const insert = (q: Quad, i: number, depth: number): void => {
    if (!q.kids && !q.mass) {
      q.leaf = i;
      q.mass = 1;
      return;
    }
    if (!q.kids) {
      // same spot (or too deep to split further): keep them together in this leaf
      if (depth > 24 || (x[q.leaf] === x[i] && y[q.leaf] === y[i])) {
        (q.more ??= []).push(i);
        q.mass++;
        return;
      }
      const old = [q.leaf, ...(q.more ?? [])];
      q.leaf = -1;
      q.more = undefined;
      q.kids = [undefined, undefined, undefined, undefined];
      for (const o of old) place(q, o, depth);
    }
    q.mass = 0; // recomputed by accumulate
    place(q, i, depth);
  };
  for (let i = 0; i < n; i++) insert(root, i, 0);

  const accumulate = (q: Quad): number => {
    if (!q.kids) {
      if (q.leaf < 0) return (q.mass = 0);
      let sx = x[q.leaf]!;
      let sy = y[q.leaf]!;
      for (const e of q.more ?? []) {
        sx += x[e]!;
        sy += y[e]!;
      }
      q.mass = 1 + (q.more?.length ?? 0);
      q.cx = sx / q.mass;
      q.cy = sy / q.mass;
      return q.mass;
    }
    let sx = 0;
    let sy = 0;
    let mass = 0;
    for (const k of q.kids) {
      if (!k) continue;
      const m = accumulate(k);
      if (!m) continue;
      sx += k.cx * m;
      sy += k.cy * m;
      mass += m;
    }
    q.mass = mass;
    if (mass) {
      q.cx = sx / mass;
      q.cy = sy / mass;
    }
    return mass;
  };
  accumulate(root);
  return root;
}
