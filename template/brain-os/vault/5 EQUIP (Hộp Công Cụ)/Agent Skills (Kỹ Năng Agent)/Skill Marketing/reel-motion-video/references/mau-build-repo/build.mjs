// node build/build.mjs  → writes index.html + compositions/*.html
// All timing comes from assets/audio/voice.srt: a new voice only needs a new SRT.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LEAD, SFX_PRE, SFX_MEDIA, SFX_LEN, sceneFile } from './shared.mjs';
import { DIVS, ORG, STARS } from './data.mjs';
import { sA, sB, sC, sD, sE, sF, sG, hud } from './scenes.mjs';
import { threeLayer } from './three.mjs';
import { srt, buildCaptions } from './captions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (p, s) => { fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true }); fs.writeFileSync(path.join(ROOT, p), s); };
const r3 = (x) => +x.toFixed(3);

const blocks = srt(path.join(ROOT, 'assets/audio/voice.srt'));
const at = (k) => blocks.find((b) => b.i === k);
const F = (k, f) => at(k).s + f * (at(k).e - at(k).s);
const TOTAL = r3(blocks[blocks.length - 1].e + 3.4);

// scene A choreography (absolute s): the 3D cards and the DOM labels share these
const fly = { t0: r3(at(4).s - 0.15), row: 0.05, cell: 0.004, dur: 1.1 };
const focus = [[r3(at(5).s + 0.05), [0]], [r3(F(6, 0.05)), [1]], [r3(F(6, 0.5)), [1, 2]], [r3(at(7).s - 0.35), null]];
const emph = [[r3(at(5).s + 0.05), 0, 1], [r3(F(6, 0.05)), 0, 0], [r3(F(6, 0.05)), 1, 1], [r3(F(6, 0.5)), 2, 1], [r3(at(7).s - 0.35), 1, 0], [r3(at(7).s - 0.35), 2, 0]];
const pickRow = DIVS.findIndex((d) => d.id === 'sales');
const pick = r3(F(7, 0.12));
const frame = { cx: 540, cy: 480 + (54 + 972 * 1191 / 1600) / 2, w: 972, h: 54 + 972 * 1191 / 1600 }; // coach.jpg is 1600 × 1191
const land = r3(pick + 0.88);

// scenes start LEAD s before their first block; each one stays 0.5 s into the next
const list = [sA, sB, sC, sD, sE, sF, sG];
const starts = list.map((s, i) => (i === 0 ? 0 : r3(at(s.k).s - LEAD)));
const extra = { sA: { fly, focus, emph, pick, pickRow, divs: DIVS.map((d) => d.n), stars: STARS }, sB: { land } };
const scenes = list.map((s, i) => {
  const start = starts[i];
  const end = i === list.length - 1 ? TOTAL : starts[i + 1] + 0.5;
  const b = {}; for (const x of blocks) b[x.i] = [r3(x.s - start), r3(x.e - start)];
  const ex = { ...(extra[s.id] || {}) };
  // absolute → scene-relative for scene B
  if (s.id === 'sB') ex.land = r3(land - start);
  return { ...s, start, dur: r3(end - start), data: { ...(s.data || {}), b, dur: r3(end - start), first: i === 0, last: i === list.length - 1, ...ex } };
});

// HUD: one step per scene B…F (E has two: app, contract) — step 1 = org chart (block 4)
const stepAt = [at(4).s - 0.2, starts[1], starts[2], starts[3], starts[4], at(19).s - 0.2, starts[5]].map(r3);
const H = hud({ total: TOTAL, steps: stepAt, sweeps: starts.slice(1), hideAt: r3(starts[6] + 0.1) });
const caps = buildCaptions(blocks, TOTAL);

for (const s of [...scenes, H, caps]) out(`compositions/${s.id}.html`, sceneFile({ id: s.id, css: s.css, html: s.html(s.data), js: s.js, data: s.data }));

const T3 = { hide: r3(land + 0.4), fade: r3(land + 0.05), s2: r3(at(2).s), fly, focus, pick, pickRow, frame, org: ORG, divs: DIVS.map((d) => ({ n: d.n, c: d.c })) };

// sound effects (absolute times; each clip starts early by the file's peak offset)
const fx = [];
for (const s of [...scenes]) for (const [t, name, vol, dur] of (s.sfx ? s.sfx(s.data) : [])) {
  const a = Math.max(0, s.start + t - (SFX_PRE[name] || 0));
  const len = SFX_LEN[name] - (SFX_MEDIA[name] || 0);
  fx.push({ at: r3(a), name, vol, dur: r3(Math.min(dur || len, len)), ms: SFX_MEDIA[name] || 0 });
}
fx.sort((a, b) => a.at - b.at);
for (let k = fx.length - 1; k > 0; k--) if (fx[k].name === fx[k - 1].name && Math.abs(fx[k].at - fx[k - 1].at) < 0.02) fx.splice(k, 1);
const laneEnd = [];
for (const f of fx) { let k = laneEnd.findIndex((e) => e <= f.at - 0.01); if (k < 0) { k = laneEnd.length; laneEnd.push(0); } laneEnd[k] = f.at + f.dur; f.lane = 72 + k; }

const host = (s, z, kind = 'graphics') => `    <div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html" data-start="${r3(s.start)}" data-duration="${r3(s.dur)}" data-track-index="${z}" data-track-kind="${kind}" data-width="1080" data-height="1920" style="z-index:${z}"></div>`;

// background dust: fixed positions, slow drift up
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const DUST = Array.from({ length: 34 }, () => ({ x: Math.round(rnd() * 1080), y: Math.round(200 + rnd() * 1500), s: +(1.5 + rnd() * 3).toFixed(1), o: +(0.15 + rnd() * 0.4).toFixed(2), d: Math.round(60 + rnd() * 160) }));
const steps = Math.round(TOTAL * 15);

const index = `<!doctype html>
<html lang="vi" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: #131628; }
      #root { position: relative; width: 1080px; height: 1920px; overflow: hidden; }
      /* Tony Hoang brand, dark (references/brand-video.md): navy, the bottom fades to deep purple; no coloured glow */
      #bg { position: absolute; inset: 0; z-index: 0; background: linear-gradient(180deg, #131628 0%, #131628 64%, #1B1442 86%, #2A0F6B 100%); }
      #orb1 { position: absolute; z-index: 0; border-radius: 50%; pointer-events: none; left: -260px; top: 160px; width: 900px; height: 900px; background: radial-gradient(circle, rgba(111,0,255,.10) 0%, rgba(111,0,255,0) 65%); }
      #floorg { position: absolute; z-index: 0; left: -700px; top: 1020px; width: 2480px; height: 1300px; transform: perspective(700px) rotateX(72deg); transform-origin: 50% 0;
        background-image: linear-gradient(rgba(201,167,255,.05) 2px, transparent 2px), linear-gradient(90deg, rgba(201,167,255,.05) 2px, transparent 2px); background-size: 120px 120px;
        -webkit-mask-image: linear-gradient(180deg, transparent 0%, #000 35%); mask-image: linear-gradient(180deg, transparent 0%, #000 35%); }
      .dust { position: absolute; z-index: 0; border-radius: 50%; background: #C9A7FF; pointer-events: none; }
      #vig { position: absolute; inset: 0; z-index: 98; pointer-events: none; background: radial-gradient(ellipse 88% 78% at 50% 45%, rgba(8,9,20,0) 58%, rgba(8,9,20,.4) 100%); }
      #grain { position: absolute; inset: 0; z-index: 99; pointer-events: none; opacity: .06; mix-blend-mode: overlay; background: url('assets/grain.png'); background-size: 256px 256px; }
    </style>
  </head>
  <body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="1080" data-height="1920">
    <div id="bg"></div><div id="orb1"></div><div id="floorg"></div>
${DUST.map((d, i) => `    <div class="dust" id="dust${i}" style="left:${d.x}px;top:${d.y}px;width:${d.s}px;height:${d.s}px;opacity:${d.o}" data-d="${d.d}"></div>`).join('\n')}
${threeLayer(T3, 5)}
${scenes.map((s, i) => host(s, (i + 1) * 10)).join('\n')}
${host(H, 90)}
${host(caps, 95, 'captions')}
    <div id="vig"></div>
    <div id="grain"></div>
    <audio id="voice" class="clip" src="assets/audio/voice.wav" data-start="0" data-track-index="66" data-volume="1"></audio>
    <audio id="bgm" class="clip" src="assets/audio/bgm.wav" data-start="0" data-duration="${TOTAL}" data-media-start="0" data-track-index="67" data-volume="0.14" data-fade-in="0.4" data-fade-out="3"></audio>
${fx.map((f, k) => `    <audio id="fx-${String(k).padStart(3, '0')}" class="clip" src="assets/sfx/${f.name}.mp3" data-start="${f.at}" data-duration="${f.dur}"${f.ms ? ` data-media-start="${f.ms}"` : ''} data-track-index="${f.lane}" data-volume="${f.vol}"></audio>`).join('\n')}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    // film grain: the tile jumps every 2 frames
    tl.fromTo("#grain", { backgroundPosition: "0px 0px" }, { backgroundPosition: "${173 * steps}px ${97 * steps}px", duration: ${TOTAL}, ease: "steps(${steps})" }, 0);
    // the faint floor grid creeps toward the viewer, the purple light drifts, the dust rises
    tl.fromTo("#floorg", { backgroundPosition: "0px 0px" }, { backgroundPosition: "0px ${Math.round(TOTAL * 30)}px", duration: ${TOTAL}, ease: "none" }, 0);
    tl.fromTo("#orb1", { x: 0, y: 0 }, { x: 260, y: 220, duration: ${TOTAL}, ease: "sine.inOut" }, 0);
    document.querySelectorAll(".dust").forEach((d) => tl.fromTo(d, { y: 0 }, { y: -(+d.dataset.d), duration: ${TOTAL}, ease: "none" }, 0));
    // the 3D layer hands over to the screenshot frame of scene B
    tl.fromTo("#three-wrap", { opacity: 1 }, { opacity: 0, duration: 0.3, ease: "power1.in", immediateRender: false }, ${T3.fade});
    window.__timelines["main"] = tl;
  </script>
  </body>
</html>
`;
out('index.html', index);
console.log('TOTAL', TOTAL, 'scenes:', scenes.map((s) => `${s.id}@${r3(s.start)}+${r3(s.dur)}`).join(' '));
console.log('three hide', T3.hide, 'pick', pick, 'land', land, 'fly', JSON.stringify(fly));
console.log('captions:', (caps.html().match(/class="clip cap"/g) || []).length, 'sfx:', fx.length);
