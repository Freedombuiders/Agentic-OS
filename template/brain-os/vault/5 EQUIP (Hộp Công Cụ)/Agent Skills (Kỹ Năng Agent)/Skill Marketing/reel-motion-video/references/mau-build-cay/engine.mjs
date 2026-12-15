// Tree-map engine — reusable, do not edit per video (content lives in map.mjs).
// The whole tree lives on one paper "world" (3 × 4 cells of 1080 × 1440, hub in the middle column).
// A two-layer camera flies cell to cell; everything is emitted as data (`ops`) that a tiny
// interpreter in the page (`runOps`) turns into tweens on one paused timeline.
import { wordTime, roughEllipse, bezier, ICONS, INK, PAPER, FONTS, C, rng } from './shared.mjs';

export const W = 3240, H = 5760, CW = 1080, CH = 1440;
export const HUB = [1620, 2880];
export const HL = (s) => `<span class="hl"><i></i><span>${s}</span></span>`; // key term: white on purple
export const OVER = { F: [1620, 2160], s: 1 / 3 }; // whole world fills the frame
export const WIDE = { F: [1620, 2160], s: 0.37 };   // most of the tree (row-0 nodes stay below the brand label)

// branches: [{ n, name, color (accent for the branch content), cell:[col,row], node:[x,y] cell-local, c1, c2 (world curve controls), blk (voice block that opens it), sub?, subAt? }]
// Look (brand-video.md, light): navy strokes + text, soft-purple node fill, purple number badge / pulse.
export function createMap({ B, TOTAL, branches, hubLabel, start = [1620, 2900] }) {
  const wt = (i, p) => wordTime(B, i, p);
  const bs = (i) => B.find((x) => x.i === i).s;
  const be = (i) => B.find((x) => x.i === i).e;
  const LAYERS = ['lines', 'fills', 'outl', 'icons', 'top'];
  const L = Object.fromEntries(LAYERS.map((k) => [k, {}]));
  const HT = {}, HUD = [], ops = [], sfx = [];
  let cell = 0, uid = 0;
  const id = (p) => `${p}${++uid}`;
  const svg = (layer, s) => { (L[layer][cell] ||= []).push(s); };
  const html = (s) => { (HT[cell] ||= []).push(s); };
  const hud = (s) => HUD.push(s);
  const fx = (t, name, vol, dur) => sfx.push([+t.toFixed(3), name, vol, dur]);
  const op = (o) => ops.push(o);
  const r2 = (v) => +v.toFixed(3);

  // ── primitives ──
  function text(x, y, str, cls, o = {}) {
    const i = id('t'); const w = o.w || 1400;
    const pos = o.align === 'c' ? `left:${x - w / 2}px;width:${w}px;text-align:center` : o.align === 'r' ? `left:${x - w}px;width:${w}px;text-align:right` : `left:${x}px`;
    (o.hud ? hud : html)(`<div id="${i}" class="t ${cls}" style="${pos};top:${y}px;${o.color ? `color:${o.color};` : ''}${o.size ? `font-size:${o.size}px;` : ''}${o.style || ''}"><span class="tx">${str}</span></div>`);
    return i;
  }
  function icon(name, x, y, size, color, o = {}) {
    const i = id('i'); const k = size / 100; const sw = o.sw || 5;
    svg(o.layer || 'icons', `<g transform="translate(${x} ${y}) scale(${k})"><g id="${i}" stroke="${color}" stroke-width="${(sw / k).toFixed(2)}" fill="${o.fill || 'none'}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name].map((d) => `<path d="${d}"/>`).join('')}</g></g>`);
    return i;
  }
  function path(d, color, sw, o = {}) {
    const i = id('p');
    svg(o.layer || 'icons', `<path id="${i}" d="${d}" stroke="${color}" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-linejoin="round"${o.attr ? ' ' + o.attr : ''}/>`);
    return i;
  }
  const draw = (i, t, d = 0.45, e) => op({ k: 'draw', s: `#${i}${i.startsWith('i') ? ' path' : ''}`, t: r2(t), d, e, g: 0.06 });
  const write = (i, t, d = 0.28) => op({ k: 'ft', s: `#${i} .tx`, t: r2(t), d: Math.min(d, 0.28), a: { clipPath: 'inset(-40% 101% -40% -4%)' }, b: { clipPath: 'inset(-40% -4% -40% -4%)' }, e: 'power1.inOut' });
  const pop = (sel, t, o = {}) => op({ k: 'ft', s: sel, t: r2(t), d: o.d || 0.42, a: { opacity: 0, scale: o.from || 0.55, rotation: o.rot || 0, y: o.y || 0 }, b: { opacity: 1, scale: 1, rotation: o.rot || 0, y: 0 }, e: o.e || 'back.out(2)', g: o.g || 0 });
  const fadeIn = (sel, t, d = 0.3, to = 1) => op({ k: 'ft', s: sel, t: r2(t), d, a: { opacity: 0 }, b: { opacity: to }, e: 'power1.out' });
  const fadeOut = (sel, t, d = 0.3, from = 1) => op({ k: 'ft', s: sel, t: r2(t), d, a: { opacity: from }, b: { opacity: 0 }, e: 'power1.in', ir: false });
  function chip(cx, cy, label, color, o = {}) {
    const size = o.size || 46; const w = label.length * size * 0.48 + 56, h = size * 1.2 + 26;
    const e = roughEllipse(cx, cy, w / 2, h / 2, -2.6, o.seed || uid * 7 + 3);
    const p = path(e.d, color, 4.5);
    const t = text(cx, cy - size * 0.62, label, o.font || 'ph', { align: 'c', size, w: 700, color: o.ink || INK });
    return { p, t };
  }
  const showChip = (c, t) => { draw(c.p, t, 0.4, 'power1.inOut'); pop(`#${c.t}`, t + 0.1, { from: 0.7 }); };
  // key term in a purple box (brand mark 4): put HL('term') in the markup, sweep the box in at t (scaleX 0 → 1, 250 ms);
  // until then the term reads in `from` (navy on a light card; pass PAPER on a navy card), then turns white.
  const hlSweep = (sel, t, from = INK) => {
    op({ k: 'ft', s: `${sel} .hl>i`, t: r2(t), d: 0.25, a: { scaleX: 0 }, b: { scaleX: 1 }, e: 'power2.out', o: '0% 50%' });
    if (from !== PAPER) op({ k: 'ft', s: `${sel} .hl>span`, t: r2(t), d: 0.2, a: { color: from }, b: { color: PAPER }, e: 'none' });
  };
  function arrow(p0, c, p1, color, sw = 5) {
    const ang = Math.atan2(p1[1] - c[1], p1[0] - c[0]); const hl = 18;
    const h1 = [p1[0] - hl * Math.cos(ang - 0.5), p1[1] - hl * Math.sin(ang - 0.5)], h2 = [p1[0] - hl * Math.cos(ang + 0.5), p1[1] - hl * Math.sin(ang + 0.5)];
    return path(`M${p0[0]} ${p0[1]} Q${c[0]} ${c[1]} ${p1[0]} ${p1[1]} M${h1[0].toFixed(1)} ${h1[1].toFixed(1)} L${p1[0]} ${p1[1]} L${h2[0].toFixed(1)} ${h2[1].toFixed(1)}`, color, sw);
  }

  // ── camera: A = anchor + zoom + tilt (origin 0 0), B = pan to focus point F ──
  const cam = { F: start, s: 1 };
  const flightAt = (n) => bs(branches[n - 1].blk) - 0.4;
  op({ k: 'set', s: '.camA', t: 0, v: { x: 540, y: 720, scale: 1, rotation: 0, transformOrigin: '0px 0px' } });
  op({ k: 'set', s: '.camB', t: 0, v: { x: -cam.F[0], y: -cam.F[1] } });
  op({ k: 'set', s: '.paper', t: 0, v: { backgroundPosition: `${-cam.F[0] * 0.3}px ${-cam.F[1] * 0.3}px` } });
  function camTo(t, d, F, s, o = {}) {
    const dip = o.dip ?? 0.84, rot = o.rot ?? -1.4, mid = Math.min(cam.s, s) * dip;
    op({ k: 'ft', s: '.camB', t: r2(t), d, a: { x: -cam.F[0], y: -cam.F[1] }, b: { x: -F[0], y: -F[1] }, e: o.e || 'power3.inOut', ir: false });
    op({ k: 'ft', s: '.camA', t: r2(t), d: d / 2, a: { scale: cam.s, rotation: 0 }, b: { scale: mid, rotation: rot }, e: 'sine.in', ir: false });
    op({ k: 'ft', s: '.camA', t: r2(t + d / 2), d: d / 2, a: { scale: mid, rotation: rot }, b: { scale: s, rotation: 0 }, e: 'sine.out', ir: false });
    op({ k: 'ft', s: '.paper', t: r2(t), d, a: { backgroundPosition: `${r2(-cam.F[0] * 0.3)}px ${r2(-cam.F[1] * 0.3)}px` }, b: { backgroundPosition: `${r2(-F[0] * 0.3)}px ${r2(-F[1] * 0.3)}px` }, e: o.e || 'power3.inOut', ir: false });
    cam.F = F; cam.s = s;
  }
  // slow push-in while the camera rests (never overlap a flight)
  function drift(t0, t1, k = 1.03) {
    if (t1 - t0 < 0.2) return;
    op({ k: 'ft', s: '.camA', t: r2(t0), d: r2(t1 - t0), a: { scale: cam.s }, b: { scale: cam.s * k }, e: 'sine.inOut', ir: false });
    cam.s *= k;
  }

  // ── the pen rides the strokes it draws ──
  const penWin = [];
  const penDraw = (pid, t, d, e) => { op({ k: 'pen', s: '.pen', p: `#${pid}`, t: r2(t), d, e }); penWin.push([t, t + d]); };

  // ── hub + branch skeleton ──
  cell = 0;
  const hubE = roughEllipse(HUB[0], HUB[1], 330, 112, -2.3, 11);
  svg('fills', `<ellipse id="hubfill" cx="${HUB[0]}" cy="${HUB[1]}" rx="322" ry="106" fill="${PAPER}"/>`);
  const hubO = path(hubE.d, INK, 7, { layer: 'outl' });
  const hubT = text(HUB[0], HUB[1] - 56, hubLabel, 'lbl', { align: 'c', size: 84, style: 'font-weight:800' });

  const G = branches.map((b) => {
    cell = b.n;
    const O = [b.cell[0] * CW, b.cell[1] * CH];
    const N = [O[0] + b.node[0], O[1] + b.node[1]];
    const rx = Math.max(170, b.name.length * 15.5 + 72), ry = 68;
    const th = Math.atan2(b.c2[1] - N[1], b.c2[0] - N[0]);
    const el = roughEllipse(N[0], N[1], rx, ry, th, 100 + b.n * 13);
    const ln = bezier(HUB, b.c1, b.c2, el.start);
    const ghost = path(ln.d, C.control, 5, { layer: 'lines', attr: 'stroke-dasharray="14 18" opacity="0"' });
    const line2 = path(ln.d, INK, 3, { layer: 'lines', attr: 'transform="translate(4 5)" opacity="0.18"' });
    const line = path(ln.d, INK, 9, { layer: 'lines' });
    const pulse = path(ln.d, C.brand, 18, { layer: 'lines', attr: `stroke-dasharray="150 ${Math.ceil(ln.L + 300)}" stroke-dashoffset="150" opacity="0.95"` });
    const gN = id('gn');
    svg('outl', `<ellipse id="${gN}" cx="${N[0]}" cy="${N[1]}" rx="${rx}" ry="${ry}" fill="none" stroke="${C.control}" stroke-width="4" stroke-dasharray="12 14" opacity="0"/>`);
    const fill = id('nf');
    svg('fills', `<ellipse id="${fill}" cx="${N[0]}" cy="${N[1]}" rx="${rx - 6}" ry="${ry - 6}" fill="${C.soft}" opacity="0"/>`);
    const outl = path(el.d, INK, 6, { layer: 'outl' });
    const gT = text(N[0], N[1] - 34, b.name, 'lbl ghostlbl', { align: 'c', size: 56 });
    const lab = text(N[0], N[1] - 34, b.name, 'lbl', { align: 'c', size: 56 });
    const badge = id('bd');
    html(`<div id="${badge}" class="badge" style="left:${N[0] - rx - 82}px;top:${N[1] - 32}px;background:${C.brand}">${b.n}</div>`);
    const R = rng(b.n * 31); const dots = id('sp');
    svg('icons', `<g id="${dots}">${[0, 1, 2, 3, 4, 5].map((k) => { const a = (k / 6) * Math.PI * 2 + R(); return `<circle cx="${(N[0] + (rx + 26 + R() * 30) * Math.cos(a)).toFixed(1)}" cy="${(N[1] + (ry + 22 + R() * 24) * Math.sin(a)).toFixed(1)}" r="${(5 + R() * 6).toFixed(1)}" fill="${C.onDark}"/>`; }).join('')}</g>`);
    let sub = null;
    if (b.sub) { const [sx, sy, al] = b.subAt || [b.node[0], b.node[1] + 88, 'c']; sub = text(O[0] + sx, O[1] + sy, b.sub, 'ph', { align: al, size: 40, color: C.muted, w: 900, style: 'font-weight:600' }); }
    return { ...b, O, N, rx, ry, ln, ghost, line, line2, pulse, gN, fill, outl, gT, lab, badge, dots, sub, X: (x) => O[0] + x, Y: (y) => O[1] + y, C: [O[0] + 540, O[1] + 720] };
  });
  cell = 0;

  // draw the hub loop and write its name
  function drawHub(t) {
    draw(hubO, t, 0.66, 'power1.inOut'); penDraw(hubO, t, 0.66, 'power1.inOut'); fx(t, 'pen', 0.3);
    write(hubT, t + 0.28, 0.42);
  }
  // dashed ghost of every branch (the plan of the tree)
  function showSkeleton(t) {
    G.forEach((g, k) => { fadeIn(`#${g.ghost}, #${g.gN}`, t + k * 0.06, 0.25, 1); fadeIn(`#${g.gT}`, t + 0.05 + k * 0.06, 0.25, 0.75); });
  }
  // one branch: fly, draw the line into the node, loop the node, write the name → returns landing time
  function openBranch(g) {
    cell = g.n;
    const f = bs(g.blk) - 0.4;
    camTo(f, 1.05, g.C, 1); fx(f, 'whoosh', 0.28);
    draw(g.line, f + 0.05, 0.95, 'power2.inOut'); draw(g.line2, f + 0.1, 0.95, 'power2.inOut');
    penDraw(g.line, f + 0.05, 0.95, 'power2.inOut'); fx(f + 0.12, 'pen', 0.26);
    fadeOut(`#${g.ghost}`, f + 0.9, 0.2, 1);
    draw(g.outl, f + 1.0, 0.55, 'power1.inOut'); penDraw(g.outl, f + 1.0, 0.55, 'power1.inOut'); fx(f + 1.0, 'pen-short', 0.26);
    fadeIn(`#${g.fill}`, f + 1.0, 0.3);
    fadeOut(`#${g.gN}`, f + 1.0, 0.25, 1); fadeOut(`#${g.gT}`, f + 1.1, 0.2, 0.75);
    write(g.lab, f + 1.2, 0.42); fx(f + 1.25, 'pop', 0.18);
    pop(`#${g.badge}`, f + 1.45, { from: 0.3 });
    op({ k: 'ft', s: `#${g.dots} circle`, t: r2(f + 1.5), d: 0.5, a: { opacity: 0, scale: 0 }, b: { opacity: 1, scale: 1 }, e: 'back.out(3)', g: 0.03 });
    fadeOut(`#${g.dots}`, f + 2.4, 0.5);
    if (g.sub) write(g.sub, f + 1.6, 0.5);
    return f + 1.05;
  }
  // a purple dash runs along a branch line (hub → node; reverse: node → hub)
  const pulsed = new Set();
  function pulse(g, t, d = 0.75, o = {}) {
    const L = Math.ceil(g.ln.L);
    const [a, b] = o.reverse ? [-L, 150] : [150, -L];
    const v = { k: 'ft', s: `#${g.pulse}`, t: r2(t), d, a: { strokeDashoffset: a }, b: { strokeDashoffset: b }, e: o.e || (o.reverse ? 'power1.in' : 'power1.out') };
    if (pulsed.has(g.n)) v.ir = false;
    pulsed.add(g.n); op(v);
  }

  // ── close: pen visibility + markup ──
  function finish() {
    penWin.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const w of penWin) { const m = merged[merged.length - 1]; if (m && w[0] - m[1] < 0.35) m[1] = Math.max(m[1], w[1]); else merged.push([...w]); }
    merged.forEach(([a, b]) => { op({ k: 'ft', s: '.pen', t: r2(a - 0.12), d: 0.12, a: { opacity: 0 }, b: { opacity: 1 }, e: 'none', ir: false }); op({ k: 'ft', s: '.pen', t: r2(b + 0.05), d: 0.25, a: { opacity: 1 }, b: { opacity: 0 }, e: 'none', ir: false }); });
    const cells = [0, ...branches.map((b) => b.n)];
    const svgLayer = (k) => `<g class="ly-${k}">${cells.map((c) => (L[k][c] ? `<g class="cg c${c}">${L[k][c].join('')}</g>` : '')).join('')}</g>`;
    const markup = `<div id="root" data-composition-id="map" data-width="1080" data-height="1920">
        <div class="paper"></div>
        <div class="camA"><div class="camB"><div class="world">
          <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${LAYERS.map(svgLayer).join('\n')}</svg>
          ${cells.map((c) => (HT[c] ? `<div class="cg c${c}">${HT[c].join('\n')}</div>` : '')).join('\n')}
          <div class="pen"><svg viewBox="0 0 120 120" width="120" height="120"><path d="M50 90 L92 8 L114 30 L30 70 Z" fill="${C.brand}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M30 70 L50 90 L8 112 Z" fill="${INK}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M8 112 L30 90" stroke="${PAPER}" stroke-width="2.5"/><path d="M60 64 L98 22" stroke="${C.onDark}" stroke-width="4" stroke-linecap="round"/></svg></div>
        </div></div></div>
        <div class="hud">${HUD.join('\n')}</div>
      </div>`;
    return { markup, ops, sfx };
  }

  return {
    B, TOTAL, wt, bs, be, r2, id, svg, html, hud, fx, op,
    text, icon, path, draw, write, pop, fadeIn, fadeOut, chip, showChip, hlSweep, arrow,
    cam, camTo, drift, flightAt, penDraw, G, hubO, hubT, drawHub, showSkeleton, openBranch, pulse,
    setCell: (n) => { cell = n; }, finish,
  };
}

// The map's ops interpreter (runs in the browser).
export function runOps(H, D) {
  const { tl, root } = H;
  gsap.registerPlugin(MotionPathPlugin);
  const Q = (s) => Array.from(root.querySelectorAll(s));
  gsap.set(Q('.camA'), { x: 540, y: 720, scale: 1, rotation: 0, transformOrigin: '0px 0px' });
  for (const o of D.ops) {
    const els = Q(o.s);
    if (!els.length) { console.warn('[map] missing', o.s); continue; }
    if (o.k === 'set') { tl.set(els, o.v, o.t); continue; }
    if (o.k === 'draw') {
      els.forEach((p, i) => {
        const L = Math.ceil(p.getTotalLength()) + 2;
        p.style.strokeDasharray = L + ' ' + L;
        tl.fromTo(p, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: o.d, ease: o.e || 'power2.inOut' }, o.t + i * (o.g || 0));
      });
      continue;
    }
    if (o.k === 'pen' || o.k === 'mp') {
      tl.to(els, { motionPath: { path: root.querySelector(o.p), start: 0, end: o.end || 1 }, duration: o.d, ease: o.e || 'power2.inOut', immediateRender: false }, o.t);
      continue;
    }
    els.forEach((el) => { if (o.o) gsap.set(el, { transformOrigin: o.o }); else if (el instanceof SVGElement) gsap.set(el, { transformOrigin: '50% 50%' }); });
    const b = Object.assign({ duration: o.d, ease: o.e || 'power2.out', stagger: o.g || 0 }, o.b);
    if (o.ir === false) b.immediateRender = false;
    tl.fromTo(els, o.a, b, o.t);
  }
}

// Browser helper: one paused timeline per composition.
function HFX(id) {
  const root = document.querySelector('#root[data-composition-id="' + id + '"]') || document.querySelector('[data-composition-id="' + id + '"]');
  return { root, tl: gsap.timeline({ paused: true }) };
}
export function sceneFile({ id, css, html, js, data }) {
  return `<!doctype html>
<html>
  <head><meta charset="UTF-8" /></head>
  <body>
    <template>
      <style>
${css}
      </style>
      ${html}
      <script>
        (function () {
          const HFX = ${HFX.toString()};
          const H = HFX(${JSON.stringify(id)});
          (${js.toString()})(H, ${JSON.stringify(data)});
          window.__timelines[${JSON.stringify(id)}] = H.tl;
        })();
      </script>
    </template>
  </body>
</html>
`;
}

// Paper, camera, type, node badges, pen, HUD notes — every tree video needs these.
// Brand: white paper (faint navy dot grid), navy ink, Be Vietnam Pro only, purple accent, soft-purple fills, no glow.
export const BASE_CSS = `${FONTS}
#root{position:absolute;inset:0;overflow:hidden;color:${INK}}
.paper{position:absolute;inset:0;background-color:${PAPER};background-image:radial-gradient(rgba(19,22,40,.09) 2px,transparent 2.6px);background-size:46px 46px}
.camA,.camB{position:absolute;left:0;top:0;width:1px;height:1px}
.world{position:absolute;left:0;top:0;width:3240px;height:5760px}
.world>svg{position:absolute;left:0;top:0;overflow:visible}
.cg{position:absolute;left:0;top:0;width:1px;height:1px}
.t{position:absolute;white-space:nowrap;line-height:1.22;color:${INK}}
.t .tx{display:inline-block}
.lbl{font-family:'BVP',sans-serif;font-weight:700;letter-spacing:-0.01em}
.ph{font-family:'BVP',sans-serif;font-weight:500}
.mono{font-family:'JBM',monospace;font-weight:700}
.tag .tx{color:${C.hover};background:${C.soft};border-radius:10px;padding:2px 14px;font-weight:600}
.ghostlbl{color:${C.control};opacity:0}
.badge{position:absolute;width:64px;height:64px;border-radius:50%;color:${PAPER};font:800 34px/64px 'BVP';text-align:center;box-shadow:0 6px 14px -6px rgba(19,22,40,.35);opacity:0}
.pill{position:absolute;border:3px solid;border-radius:30px;padding:2px 20px;font:600 34px/1.3 'BVP';color:${INK};background:${PAPER};opacity:0;white-space:nowrap}
.rbadge{position:absolute;width:180px;height:180px;border-radius:50%;background:${C.brand};color:${PAPER};font:800 110px/164px 'BVP';text-align:center;border:8px solid ${PAPER};box-shadow:0 20px 40px -16px rgba(19,22,40,.45);opacity:0}
.pen{position:absolute;left:0;top:0;width:1px;height:1px;opacity:0}
.pen svg{position:absolute;left:-8px;top:-112px;filter:drop-shadow(6px 10px 5px rgba(19,22,40,.22))}
.hud{position:absolute;inset:0}
.sticky{position:absolute;background:${PAPER};border-left:14px solid ${C.brand};border-radius:18px;padding:30px 40px;box-shadow:0 30px 60px -28px rgba(19,22,40,.42);opacity:0}
.legend{padding:26px 34px}
.legend .lg-h{font:600 36px/1.25 'BVP';color:${C.muted};margin-bottom:12px}
.lg-r{font:700 44px/1.5 'BVP';color:${INK};opacity:0;white-space:nowrap}
.lg-r b{display:inline-block;width:54px;height:54px;border-radius:50%;background:${C.brand};color:${PAPER};font:800 32px/54px 'BVP';text-align:center;margin-right:14px;vertical-align:4px}
.lg-r span{font:500 36px 'BVP';color:${C.muted};margin-left:12px}
.dim{position:absolute;inset:0;background:rgba(255,255,255,.8);opacity:0}
.sticky.big{padding:50px 54px;text-align:center;background:${INK};border-left:none;color:${PAPER}}
/* key term: white on a purple box; the box sweeps in from the left (hlSweep) */
.hl{position:relative;display:inline-block;padding:0 .16em .05em;color:${PAPER}}
.hl>i{position:absolute;inset:0;background:${C.brand};transform-origin:0 50%}
.hl>span{position:relative}
`;
