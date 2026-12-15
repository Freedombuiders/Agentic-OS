// node build/build.mjs  → writes index.html + compositions/*.html
// All timing comes from assets/audio/voice.srt: a new voice only needs a new SRT.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LEAD, CH_BLOCKS, PRICE_BLOCK, OUTRO_BLOCK, SFX_PRE, SFX_MEDIA, SFX_LEN, sceneFile } from './shared.mjs';
import { intro, s1, s2, s3 } from './scenes1.mjs';
import { s4, s5, price, outro } from './scenes2.mjs';
import { srt, buildCaptions } from './captions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (p, s) => { fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true }); fs.writeFileSync(path.join(ROOT, p), s); };
const r3 = (x) => +x.toFixed(3);

const blocks = srt(path.join(ROOT, 'assets/audio/voice.srt'));
const at = (k) => blocks.find((b) => b.i === k);
const TOTAL = r3(blocks[blocks.length - 1].e + 3.4);

// scene starts
const starts = [0, ...CH_BLOCKS.map((k) => at(k).s - LEAD), at(PRICE_BLOCK).s - 0.35, at(OUTRO_BLOCK).s - 0.35];
const list = [intro, s1, s2, s3, s4, s5, price, outro];
const scenes = list.map((s, i) => {
  const start = starts[i];
  // a chapter scene stays until the next flood has covered it; a whip scene covers in 0.5 s
  const next = starts[i + 1];
  const end = next === undefined ? TOTAL : (list[i + 1].n ? next + LEAD + 0.1 : next + 0.55);
  const b = {}; for (const x of blocks) b[x.i] = [r3(x.s - start), r3(x.e - start)];
  return { ...s, start, dur: end - start, data: { ...(s.data || {}), b } };
});
const caps = buildCaptions(blocks, TOTAL);

for (const s of [...scenes, caps]) out(`compositions/${s.id}.html`, sceneFile({ id: s.id, css: s.css, html: s.html(), js: s.js, data: s.data }));

// sound effects (absolute times; each clip starts early by the file's peak offset)
const fx = [];
for (const s of scenes) for (const [t, name, vol, dur] of (s.sfx ? s.sfx(s.data) : [])) {
  const a = Math.max(0, s.start + t - (SFX_PRE[name] || 0));
  const len = SFX_LEN[name] - (SFX_MEDIA[name] || 0);
  fx.push({ at: r3(a), name, vol, dur: r3(Math.min(dur || len, len)), ms: SFX_MEDIA[name] || 0 });
}
fx.sort((a, b) => a.at - b.at);
// drop exact duplicates (two scenes asking for the same sound at the same moment)
for (let k = fx.length - 1; k > 0; k--) if (fx[k].name === fx[k - 1].name && Math.abs(fx[k].at - fx[k - 1].at) < 0.02) fx.splice(k, 1);
// one clip per lane at a time
const laneEnd = [];
for (const f of fx) { let k = laneEnd.findIndex((e) => e <= f.at - 0.01); if (k < 0) { k = laneEnd.length; laneEnd.push(0); } laneEnd[k] = f.at + f.dur; f.lane = 72 + k; }

const host = (s, z, kind = 'graphics') => `    <div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html" data-start="${r3(s.start)}" data-duration="${r3(s.dur)}" data-track-index="${z}" data-track-kind="${kind}" data-width="1080" data-height="1920" style="z-index:${z}"></div>`;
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
      #bg { position: absolute; inset: 0; background: #131628; z-index: 0; }
      #vig { position: absolute; inset: 0; z-index: 88; pointer-events: none;
        background: radial-gradient(ellipse 85% 75% at 50% 45%, rgba(0,0,0,0) 62%, rgba(6,7,16,.35) 100%); }
      #grain { position: absolute; inset: 0; z-index: 89; pointer-events: none; opacity: .13; mix-blend-mode: overlay;
        background: url('assets/grain.png'); background-size: 256px 256px; }
    </style>
  </head>
  <body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="1080" data-height="1920">
    <div id="bg"></div>
${scenes.map((s, i) => host(s, i + 1)).join('\n')}
${host(caps, 60, 'captions')}
    <div id="vig"></div>
    <div id="grain"></div>
    <audio id="voice" class="clip" src="assets/audio/voice.wav" data-start="0" data-track-index="70" data-volume="1"></audio>
    <audio id="bgm" class="clip" src="assets/audio/bgm.wav" data-start="0" data-duration="${TOTAL}" data-media-start="2" data-track-index="71" data-volume="0.15" data-fade-in="0.4" data-fade-out="3"></audio>
${fx.map((f, k) => `    <audio id="fx-${String(k).padStart(3, '0')}" class="clip" src="assets/sfx/${f.name}.mp3" data-start="${f.at}" data-duration="${f.dur}"${f.ms ? ` data-media-start="${f.ms}"` : ''} data-track-index="${f.lane}" data-volume="${f.vol}"></audio>`).join('\n')}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    // film grain: the tile jumps every 2 frames
    tl.fromTo("#grain", { backgroundPosition: "0px 0px" }, { backgroundPosition: "${173 * steps}px ${97 * steps}px", duration: ${TOTAL}, ease: "steps(${steps})" }, 0);
    window.__timelines["main"] = tl;
  </script>
  </body>
</html>
`;
out('index.html', index);
console.log('TOTAL', TOTAL, 'scenes:', scenes.map((s) => `${s.id}@${r3(s.start)}+${r3(s.dur)}`).join(' '));
console.log('captions:', (caps.html().match(/class="clip cap"/g) || []).length, 'sfx:', fx.length);
