// Force layout for the brain graph. Plain arrays, no DOM: runs in a Web Worker (graph-layout.worker.ts), or on the
// main thread when workers are unavailable (tests). Forces, in the spirit of d3-force (no code taken from it):
//   - springs along links (strength 1 / min(degree)), so hubs do not get yanked around;
//   - many-body repulsion with a Barnes–Hut quadtree, O(n log n) per tick: 2,000 notes stay cheap;
//   - a pull toward the anchor of the note's top-level folder, so folders form the coloured clusters of the design;
//   - notes with no link at all drift to an outer ring ("chưa liên kết").

export interface LayoutInput {
  n: number;
  /** pairs of node indexes: [a0, b0, a1, b1, …] */
  edges: Uint32Array;
  /** cluster index per node; `centerGroup` sits in the middle (root notes like ho-so.md) */
  groups: Uint16Array;
  groupCount: number;
  centerGroup?: number;
  seed?: number;
}

const THETA2 = 0.81;
const VELOCITY_DECAY = 0.4;
const ALPHA_MIN = 0.003;
const ALPHA_DECAY = 1 - Math.pow(ALPHA_MIN, 1 / 280);

/** Deterministic PRNG (mulberry32): the same brain gets the same picture. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
  readonly n: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private degree: Uint32Array;
  private ax: Float32Array;
  private ay: Float32Array;
  private bias: Float32Array;
  private strength: Float32Array;
  private fixed = new Map<number, { x: number; y: number }>();
  alpha = 1;
  private alphaTarget = 0;
  /** radius of the orphan ring: just outside the linked notes, updated as they spread */
  ring: number;

  private input: LayoutInput;

  constructor(input: LayoutInput) {
    this.input = input;
    const { n, edges, groups, groupCount } = input;
    this.n = n;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.degree = new Uint32Array(n);
    for (let i = 0; i < edges.length; i++) this.degree[edges[i]!]!++;
    const m = edges.length / 2;
    this.bias = new Float32Array(m);
    this.strength = new Float32Array(m);
    for (let e = 0; e < m; e++) {
      const a = edges[2 * e]!;
      const b = edges[2 * e + 1]!;
      this.bias[e] = this.degree[a]! / (this.degree[a]! + this.degree[b]!);
      // links across folders pull less, so each folder keeps its own cluster
      this.strength[e] = (groups[a] === groups[b] ? 1 : 0.3) / Math.min(this.degree[a]!, this.degree[b]!);
    }

    // cluster anchors on a circle, sized by how many notes each holds
    const sizes = new Array<number>(groupCount).fill(0);
    for (let i = 0; i < n; i++) if (this.degree[i]) sizes[groups[i]!]!++;
    const scale = 22 * Math.sqrt(Math.max(n, 1));
    const gx = new Float32Array(groupCount);
    const gy = new Float32Array(groupCount);
    const around = sizes.map((s, g) => ({ g, s })).filter((o) => o.g !== input.centerGroup);
    const total = around.reduce((t, o) => t + o.s, 0) || 1;
    let acc = 0;
    for (const { g, s } of around) {
      const angle = ((acc + s / 2) / total) * Math.PI * 2 - Math.PI / 2;
      acc += s;
      const r = around.length > 1 ? scale * 0.8 : 0;
      gx[g] = Math.cos(angle) * r;
      gy[g] = Math.sin(angle) * r * 0.72;
    }
    this.ring = scale * 1.3;
    this.ax = new Float32Array(n);
    this.ay = new Float32Array(n);
    const rand = rng(input.seed ?? 7);
    for (let i = 0; i < n; i++) {
      const g = groups[i]!;
      if (this.degree[i]) {
        this.ax[i] = gx[g]!;
        this.ay[i] = gy[g]!;
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * Math.sqrt(sizes[g]! + 1) * 14;
        this.x[i] = gx[g]! + Math.cos(a) * r;
        this.y[i] = gy[g]! + Math.sin(a) * r;
      } else {
        const a = rand() * Math.PI * 2;
        this.x[i] = Math.cos(a) * this.ring;
        this.y[i] = Math.sin(a) * this.ring * 0.78;
      }
    }
  }

  /** settled: nothing moves enough to redraw */
  get done(): boolean {
    return this.alpha < ALPHA_MIN && this.alphaTarget === 0;
  }

  /** wake the simulation (after a drag) */
  reheat(target = 0.3): void {
    this.alphaTarget = target;
    if (this.alpha < target) this.alpha = target;
  }

  cool(): void {
    this.alphaTarget = 0;
  }

  /** hold node i at (x, y) while it is dragged; null releases it */
  pin(i: number, at: { x: number; y: number } | null): void {
    if (at) this.fixed.set(i, at);
    else this.fixed.delete(i);
  }

  tick(): void {
    const { n, x, y, vx, vy } = this;
    const alpha = (this.alpha += (this.alphaTarget - this.alpha) * ALPHA_DECAY);
    this.links(alpha);
    this.charge(alpha);
    // pull to the folder anchor; orphans to a ring just outside the linked notes
    let outer = 0;
    for (let i = 0; i < n; i++) if (this.degree[i]) outer = Math.max(outer, Math.hypot(x[i]!, y[i]! / 0.78));
    if (outer) this.ring = outer * 1.12 + 30;
    for (let i = 0; i < n; i++) {
      if (this.degree[i]) {
        vx[i]! += (this.ax[i]! - x[i]!) * 0.07 * alpha;
        vy[i]! += (this.ay[i]! - y[i]!) * 0.07 * alpha;
      } else {
        const r = Math.hypot(x[i]!, y[i]! / 0.78) || 1;
        const k = ((this.ring - r) / r) * 0.12 * alpha;
        vx[i]! += x[i]! * k;
        vy[i]! += y[i]! * k;
      }
    }
    for (let i = 0; i < n; i++) {
      const f = this.fixed.get(i);
      if (f) {
        x[i] = f.x;
        y[i] = f.y;
        vx[i] = 0;
        vy[i] = 0;
        continue;
      }
      vx[i]! *= 1 - VELOCITY_DECAY;
      vy[i]! *= 1 - VELOCITY_DECAY;
      x[i]! += vx[i]!;
      y[i]! += vy[i]!;
    }
  }

  private links(alpha: number): void {
    const { edges } = this.input;
    const { x, y, vx, vy } = this;
    const m = edges.length / 2;
    for (let e = 0; e < m; e++) {
      const a = edges[2 * e]!;
      const b = edges[2 * e + 1]!;
      let dx = x[b]! + vx[b]! - x[a]! - vx[a]!;
      let dy = y[b]! + vy[b]! - y[a]! - vy[a]!;
      let l = Math.hypot(dx, dy) || 1e-6;
      const dist = this.input.groups[a] === this.input.groups[b] ? 26 : 90;
      l = ((l - dist) / l) * alpha * this.strength[e]!;
      dx *= l;
      dy *= l;
      const bb = this.bias[e]!;
      vx[b]! -= dx * bb;
      vy[b]! -= dy * bb;
      vx[a]! += dx * (1 - bb);
      vy[a]! += dy * (1 - bb);
    }
  }

  private charge(alpha: number): void {
    const { n, x, y, vx, vy } = this;
    if (n < 2) return;
    const root = buildTree(n, x, y);
    const strength = -38 * alpha;
    const maxD2 = (this.ring * 0.9) ** 2;
    for (let i = 0; i < n; i++) {
      const xi = x[i]!;
      const yi = y[i]!;
      // unlinked notes only feel their neighbours on the ring, not the mass of the clusters
      const reach2 = this.degree[i] ? maxD2 : 90 * 90;
      // iterative walk
      const stack: Quad[] = [root];
      let fx = 0;
      let fy = 0;
      while (stack.length) {
        const q = stack.pop()!;
        if (!q.mass) continue;
        let dx = q.cx - xi;
        let dy = q.cy - yi;
        let l = dx * dx + dy * dy;
        const isLeaf = !q.kids;
        if (!isLeaf && (q.size * q.size) / THETA2 >= l) {
          for (const k of q.kids!) if (k) stack.push(k);
          continue;
        }
        if (isLeaf && q.leaf === i && !q.more) continue;
        if (l > reach2) continue;
        if (l === 0) {
          dx = (i % 7) - 3 || 1;
          dy = (i % 5) - 2 || 1;
          l = dx * dx + dy * dy;
        }
        if (l < 1) l = Math.sqrt(l);
        // a leaf with several nodes counts the others, not itself
        const mass = isLeaf && (q.leaf === i || q.more?.includes(i)) ? q.mass - 1 : q.mass;
        fx += (dx * strength * mass) / l;
        fy += (dy * strength * mass) / l;
      }
      vx[i]! += fx;
      vy[i]! += fy;
    }
  }

  /** positions as one interleaved array [x0, y0, x1, y1, …] (what the worker posts) */
  snapshot(): Float32Array {
    const out = new Float32Array(this.n * 2);
    for (let i = 0; i < this.n; i++) {
      out[2 * i] = this.x[i]!;
      out[2 * i + 1] = this.y[i]!;
    }
    return out;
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
