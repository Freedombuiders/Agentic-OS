// Shared pieces for the tree-map template — generator only, not loaded at render.
import fs from 'fs';

// ── voice blocks (SRT) ─────────────────────────────────────────────
export function readSrt(file) {
  const sec = (x) => { const [h, m, r] = x.split(':'); const [s, ms] = r.split(','); return +h * 3600 + +m * 60 + +s + +ms / 1000; };
  return fs.readFileSync(file, 'utf8').trim().split(/\n\s*\n/).map((b) => {
    const L = b.split('\n'); const [a, c] = L[1].split(' --> ');
    return { i: +L[0], s: sec(a), e: sec(c), text: L.slice(2).join(' ').toLowerCase() };
  });
}
// Time a phrase is spoken inside block i (by character position — LucyLab reads at a steady pace).
export function wordTime(B, i, phrase) {
  const b = B.find((x) => x.i === i);
  if (!phrase) return b.s;
  const k = b.text.indexOf(phrase.toLowerCase());
  if (k < 0) throw new Error(`"${phrase}" not in block ${i}: ${b.text}`);
  return b.s + (k / b.text.length) * (b.e - b.s);
}

// ── sound effects ──────────────────────────────────────────────────
export const SFX_MEDIA = { typing: 0.4 };
export const SFX_LEN = { chime: 2.5, 'click-soft': 0.366, click: 0.366, 'impact-bass-1': 2.116, 'impact-bass-2': 2.592, notification: 2.456, pop: 0.72, sparkle: 1.802, typing: 1.5, 'whoosh-short': 0.575, whoosh: 0.575, 'whoosh-cinematic': 2.0, ping: 1.2, riser: 2.5, pen: 1.4, 'pen-short': 0.5 };
export const SFX_PRE = { whoosh: 0.065, 'whoosh-short': 0.065, pop: 0.11, click: 0.045, 'click-soft': 0.045, typing: 0.05, 'impact-bass-1': 0.045, 'impact-bass-2': 0.015, sparkle: 0.02, chime: 0.41, notification: 0.1, 'whoosh-cinematic': 0.3, ping: 0.02, riser: 2.2, pen: 0.03, 'pen-short': 0.02 };

// ── type + brand (Tony Hoang light theme — references/brand-video.md) ──
// One family: Be Vietnam Pro (700 labels, 800 hook/numbers, 500–600 body). JetBrains Mono only for code.
export const FONTS = `
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Regular.ttf');font-weight:400}
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Medium.ttf');font-weight:500}
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-SemiBold.ttf');font-weight:600}
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Bold.ttf');font-weight:700}
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-ExtraBold.ttf');font-weight:800}
@font-face{font-family:'JBM';src:url('assets/fonts/JetBrainsMono.ttf');font-weight:100 800}
`;
export const PAPER = '#FFFFFF';   // paper (white)
export const INK = '#131628';     // navy: strokes + text
export const C = {
  brand: '#6F00FF',   // purple accent: badges, key terms, route, pulse (5–10 % of the frame)
  hover: '#5800CC',   // accent text on soft purple
  soft: '#F1E8FF',    // soft fill instead of a highlighter (node fill, notes, tags)
  onDark: '#C9A7FF',  // accent text on navy
  surface: '#EFEFEE', // secondary areas
  muted: '#5B6070',   // secondary text on white
  mutedDark: '#C6C8D2', // secondary text on navy
  border: '#D9DCE5',
  control: '#74798B', // ghost strokes, placeholders
  success: '#167447', // ✓ (always with the mark)
  error: '#B42318',   // strike-through, bug, lock (always with the mark)
};

// ── deterministic hand-drawn geometry ──────────────────────────────
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const f1 = (v) => +v.toFixed(1);
// Smooth path through points (Catmull-Rom → cubic Bézier).
export function catmull(pts) {
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}
// A pencil loop around (cx, cy): starts at angle a0, overshoots ~40°, radius drifts so the ends do not meet.
export function roughEllipse(cx, cy, rx, ry, a0, seed) {
  const R = rng(seed); const n = 30; const span = Math.PI * 2 * 1.11; const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (span * i) / n; const k = 0.975 + 0.05 * (i / n) + (R() - 0.5) * 0.022;
    pts.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]);
  }
  return { d: catmull(pts), start: pts[0] };
}
// Rough rectangle (one pencil pass with slight overshoot).
export function roughRect(x, y, w, h, seed) {
  const R = rng(seed); const j = () => (R() - 0.5) * 6;
  const P = [[x + j(), y + j()], [x + w + j(), y + j()], [x + w + j(), y + h + j()], [x + j(), y + h + j()], [x + j(), y + 6 + j()]];
  return P.map((p, i) => `${i ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`).join(' ');
}
export function bezier(p0, c1, c2, p3) {
  const at = (t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1]]; };
  let L = 0, prev = p0; for (let i = 1; i <= 200; i++) { const q = at(i / 200); L += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; }
  return { d: `M${f1(p0[0])} ${f1(p0[1])} C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p3[0])} ${f1(p3[1])}`, L, at };
}

// ── line icons (100 × 100 box, strokes only) ───────────────────────
export const ICONS = {
  web: ['M10 22 H90 V80 H10 Z', 'M10 36 H90', 'M18 29 h2 M26 29 h2 M34 29 h2'],
  laptop: ['M22 28 H78 V66 H22 Z', 'M10 72 H90 L83 81 H17 Z'],
  laptopBase: ['M10 72 H90 L83 81 H17 Z'],
  laptopLid: ['M22 28 H78 V70 H22 Z', 'M40 49 h20'],
  phone: ['M36 10 H64 Q72 10 72 18 V82 Q72 90 64 90 H36 Q28 90 28 82 V18 Q28 10 36 10 Z', 'M45 80 H55'],
  chat: ['M14 20 H86 V66 H46 L28 82 V66 H14 Z', 'M28 37 H72 M28 50 H58'],
  search: ['M42 16 A26 26 0 1 1 41.9 16 Z', 'M61 61 L86 86'],
  doc: ['M24 10 H60 L78 28 V90 H24 Z', 'M60 10 V28 H78', 'M35 46 H66 M35 59 H66 M35 72 H54'],
  mic: ['M40 16 Q40 8 50 8 Q60 8 60 16 V44 Q60 54 50 54 Q40 54 40 44 Z', 'M28 42 Q28 66 50 66 Q72 66 72 42', 'M50 66 V82 M37 84 H63'],
  door: ['M24 8 H76 V92 H24 Z'],
  doorLeaf: ['M28 12 H72 V92 H28 Z', 'M62 52 h3'],
  folder: ['M10 26 H38 L46 34 H90 V80 H10 Z', 'M10 42 H90'],
  plan: ['M24 12 H76 V90 H24 Z', 'M33 32 l5 5 9-10 M54 34 H68 M33 52 l5 5 9-10 M54 54 H68 M33 72 l5 5 9-10 M54 74 H68'],
  globe: ['M50 12 A38 38 0 1 1 49.9 12 Z', 'M12 50 H88', 'M50 12 C30 32 30 68 50 88 M50 12 C70 32 70 68 50 88'],
  report: ['M24 10 H76 V90 H24 Z', 'M36 74 V60 M50 74 V44 M64 74 V52', 'M34 28 H66'],
  cloud: ['M30 72 H72 Q88 72 88 56 Q88 40 72 40 Q70 22 50 22 Q34 22 30 38 Q14 40 14 56 Q14 72 30 72 Z'],
  terminal: ['M10 18 H90 V82 H10 Z', 'M24 40 L36 50 L24 60 M44 62 H62'],
  code: ['M36 28 L16 50 L36 72 M64 28 L84 50 L64 72 M56 22 L44 78'],
  shield: ['M50 10 L84 22 V46 Q84 76 50 90 Q16 76 16 46 V22 Z', 'M34 50 L46 62 L68 38'],
  bug: ['M50 30 Q70 30 70 56 Q70 84 50 84 Q30 84 30 56 Q30 30 50 30 Z', 'M30 48 H16 M30 64 H16 M70 48 H84 M70 64 H84 M42 30 L36 18 M58 30 L64 18', 'M50 30 V84'],
  robot: ['M26 34 H74 V76 H26 Z', 'M41 52 h2 M57 52 h2', 'M50 34 V20 M46 18 h8', 'M42 64 H58', 'M26 52 H18 M74 52 H82'],
  database: ['M22 24 Q22 14 50 14 Q78 14 78 24 V76 Q78 86 50 86 Q22 86 22 76 Z', 'M22 24 Q22 34 50 34 Q78 34 78 24 M22 42 Q22 52 50 52 Q78 52 78 42 M22 60 Q22 70 50 70 Q78 70 78 60'],
  chart: ['M14 12 V86 H90'],
  chartLine: ['M22 72 L38 52 L52 60 L68 30 L86 38'],
  flask: ['M38 10 H62 M43 10 V38 L20 80 Q17 90 28 90 H72 Q83 90 80 80 L57 38 V10', 'M28 66 H72'],
  check: ['M18 52 L40 74 L84 26'],
  slide: ['M12 18 H88 V68 H12 Z', 'M50 68 V84 M34 86 H66', 'M24 58 L40 40 L52 52 L68 32'],
  table: ['M12 18 H88 V82 H12 Z', 'M12 39 H88 M12 60 H88 M37 18 V82 M62 18 V82'],
  mail: ['M12 24 H88 V78 H12 Z', 'M12 26 L50 54 L88 26'],
  plug: ['M38 10 V30 M62 10 V30', 'M26 30 H74 V48 Q74 70 50 70 Q26 70 26 48 Z', 'M50 70 V90'],
  book: ['M50 24 Q34 12 12 18 V78 Q34 72 50 84 Q66 72 88 78 V18 Q66 12 50 24 Z', 'M50 24 V84'],
  box: ['M50 12 L86 28 V70 L50 88 L14 70 V28 Z', 'M14 28 L50 44 L86 28 M50 44 V88'],
  braces: ['M40 16 Q28 16 28 30 Q28 46 16 50 Q28 54 28 70 Q28 84 40 84 M60 16 Q72 16 72 30 Q72 46 84 50 Q72 54 72 70 Q72 84 60 84'],
  upload: ['M50 66 V18 M30 38 L50 18 L70 38', 'M16 60 V84 H84 V60'],
  gov: ['M12 86 H88 M18 78 H82', 'M26 46 V78 M42 46 V78 M58 46 V78 M74 46 V78', 'M16 46 H84 L50 16 Z'],
  lock: ['M28 46 H72 V86 H28 Z', 'M37 46 V34 Q37 20 50 20 Q63 20 63 34 V46', 'M50 60 V72'],
  bolt: ['M58 8 L26 56 H48 L40 92 L76 40 H54 Z'],
  hash: ['M40 14 L32 86 M66 14 L58 86 M18 36 H86 M14 64 H82'],
  user: ['M50 16 A16 16 0 1 1 49.9 16 Z', 'M20 88 Q22 58 50 58 Q78 58 80 88'],
  spark: ['M50 10 V90 M10 50 H90 M22 22 L78 78 M22 78 L78 22'],
  arrowR: ['M10 50 H86 M66 32 L88 50 L66 68'],
  waves: ['M70 34 Q80 50 70 66', 'M80 24 Q96 50 80 76'],
};
