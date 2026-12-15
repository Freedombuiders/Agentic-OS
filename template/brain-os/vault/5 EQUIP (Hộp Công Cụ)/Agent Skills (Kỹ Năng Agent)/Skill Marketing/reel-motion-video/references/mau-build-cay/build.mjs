// node build/build.mjs  → writes index.html + compositions/{map,caps}.html
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readSrt, SFX_PRE, SFX_MEDIA, SFX_LEN, PAPER, INK, C, FONTS } from './shared.mjs';
import { sceneFile, runOps, BASE_CSS } from './engine.mjs';
import { buildMap, CSS } from './map.mjs';
import { buildCaptions } from './captions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (p, s) => { fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true }); fs.writeFileSync(path.join(ROOT, p), s); };
const r3 = (x) => +x.toFixed(3);

const B = readSrt(path.join(ROOT, 'assets/audio/voice.srt'));
const VOICE_END = B[B.length - 1].e;
const TAIL = 3.8;        // seconds of picture after the last word
const BGM_VOLUME = 0.16; // music under the voice (≈ 16 dB lower)
const TOTAL = r3(VOICE_END + TAIL);

const map = buildMap(B, TOTAL);
const caps = buildCaptions(B, TOTAL);
out('compositions/map.html', sceneFile({ id: 'map', css: BASE_CSS + CSS, html: map.markup, js: runOps, data: { ops: map.ops } }));
out('compositions/caps.html', sceneFile({ id: 'caps', css: caps.css, html: caps.html, js: caps.js, data: caps.data }));

// brand mark TONY HOANG / AI & GROWTH (brand-video.md, light theme): fixed on screen from 0 s to the end, above the map,
// under the captions. A feathered white plate (58 %: fades, does not hide) keeps it readable when the map passes under (wide shots);
// that layering is intentional (data-layout-allow-*). At landing (scale 1) map content stays below y 320 — keep it so.
const BRAND_CSS = `${FONTS}
#root{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.th-plate{position:absolute;left:0;top:170px;width:820px;height:150px;background:rgba(255,255,255,.58);
  -webkit-mask-image:linear-gradient(90deg,#000 0,#000 640px,transparent 800px),linear-gradient(180deg,transparent 0,#000 38px,#000 108px,transparent 146px);
  -webkit-mask-composite:source-in;mask-image:linear-gradient(90deg,#000 0,#000 640px,transparent 800px),linear-gradient(180deg,transparent 0,#000 38px,#000 108px,transparent 146px);mask-composite:intersect}
.th-mark{position:absolute;left:90px;top:228px;font:700 28px/1 'BVP';letter-spacing:.14em;color:${PAPER};white-space:nowrap}
.th-mark i{font-style:normal;margin:0 .45em;color:${C.onDark}}
.th-mark b{font-weight:700;color:${C.onDark}}
.light .th-mark{color:${INK}} .light .th-mark i,.light .th-mark b{color:${C.brand}}
`;
out('compositions/brand.html', sceneFile({ id: 'brand', css: BRAND_CSS, js: () => {}, data: {},
  html: `<div id="root" data-composition-id="brand" data-width="1080" data-height="1920"><div class="light" data-layout-allow-occlusion data-layout-allow-overlap><div class="th-plate"></div><div class="th-mark">TONY HOANG<i>/</i><b>AI &amp; GROWTH</b></div></div></div>` }));

// sound effects (each clip starts early by the file's peak offset); one clip per lane at a time
const fx = map.sfx.map(([t, name, vol, dur]) => {
  if (!(name in SFX_LEN)) throw new Error('unknown sfx ' + name);
  const len = SFX_LEN[name] - (SFX_MEDIA[name] || 0);
  return { at: r3(Math.max(0, t - (SFX_PRE[name] || 0))), name, vol, dur: r3(Math.min(dur || len, len)), ms: SFX_MEDIA[name] || 0 };
}).sort((a, b) => a.at - b.at);
const laneEnd = [];
for (const f of fx) { let k = laneEnd.findIndex((e) => e <= f.at - 0.01); if (k < 0) { k = laneEnd.length; laneEnd.push(0); } laneEnd[k] = f.at + f.dur; f.lane = 72 + k; }

const host = (id, z, kind = 'graphics') => `    <div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="0" data-duration="${TOTAL}" data-track-index="${z}" data-track-kind="${kind}" data-width="1080" data-height="1920" style="z-index:${z}"></div>`;
const index = `<!doctype html>
<html lang="vi" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/MotionPathPlugin.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: ${PAPER}; }
      #root { position: relative; width: 1080px; height: 1920px; overflow: hidden; }
      #bg { position: absolute; inset: 0; background: ${PAPER}; z-index: 0; }
      #vig { position: absolute; inset: 0; z-index: 88; pointer-events: none;
        background: radial-gradient(ellipse 88% 76% at 50% 46%, rgba(0,0,0,0) 62%, rgba(19,22,40,.06) 100%); }
      #grain { position: absolute; inset: 0; z-index: 89; pointer-events: none; opacity: .035; mix-blend-mode: multiply;
        background: url('assets/grain.png'); background-size: 256px 256px; }
    </style>
  </head>
  <body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="1080" data-height="1920">
    <div id="bg"></div>
${host('map', 1)}
${host('brand', 50)}
${host('caps', 60, 'captions')}
    <div id="vig"></div>
    <div id="grain"></div>
    <audio id="voice" class="clip" src="assets/audio/voice.wav" data-start="0" data-track-index="70" data-volume="1"></audio>
    <audio id="bgm" class="clip" src="assets/audio/bgm.wav" data-start="0" data-duration="${TOTAL}" data-track-index="71" data-volume="${BGM_VOLUME}" data-fade-in="0.6" data-fade-out="3"></audio>
${fx.map((f, k) => `    <audio id="fx-${String(k).padStart(3, '0')}" class="clip" src="assets/sfx/${f.name}.mp3" data-start="${f.at}" data-duration="${f.dur}"${f.ms ? ` data-media-start="${f.ms}"` : ''} data-track-index="${f.lane}" data-volume="${f.vol}"></audio>`).join('\n')}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    // paper grain: the tile jumps every 2 frames
    const steps = ${Math.round(TOTAL * 15)};
    tl.fromTo("#grain", { backgroundPosition: "0px 0px" }, { backgroundPosition: (173 * steps) + "px " + (97 * steps) + "px", duration: ${TOTAL}, ease: "steps(" + steps + ")" }, 0);
    window.__timelines["main"] = tl;
  </script>
  </body>
</html>
`;
out('index.html', index);
console.log(`TOTAL ${TOTAL}s · ops ${map.ops.length} · sfx ${fx.length} (lanes ${laneEnd.length}) · captions ${caps.count}`);
