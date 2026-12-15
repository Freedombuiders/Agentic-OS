// node build/build.mjs  → writes index.html + compositions/*.html
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { T, T_OUT, TOTAL, LEAD, SFX_PRE, SFX_MEDIA, SFX_LEN, sceneFile, base } from './shared.mjs';
import { intro, s1, s2, s3 } from './scenes1.mjs';
import { s4, s5, s6, s7 } from './scenes2.mjs';
import { s8, s9, s10, outro } from './scenes3.mjs';
import { rail } from './rail.mjs';
import { buildCaptions } from './captions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (p, s) => { fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true }); fs.writeFileSync(path.join(ROOT, p), s); };
const r3 = (x) => +x.toFixed(3);

const chapters = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10].map((s, i) => {
  const start = base(i + 1);
  const end = i < 9 ? T[i + 1] : T_OUT; // stays until the next flood has covered it
  return { ...s, start, dur: end - start };
});
const caps = buildCaptions(path.join(ROOT, 'assets/audio/voice.srt'));
const scenes = [intro, ...chapters, outro];

// scene files
for (const s of [...scenes, rail, caps]) out(`compositions/${s.id}.html`, sceneFile({ id: s.id, css: s.css, html: s.html(), js: s.js, data: s.data }));

// sound effects (absolute times; each clip starts early by the file's peak offset)
const fx = [];
for (const s of scenes) for (const [t, name, vol, dur] of s.sfx || []) {
  const at = Math.max(0, s.start + t - (SFX_PRE[name] || 0));
  const len = SFX_LEN[name] - (SFX_MEDIA[name] || 0);
  fx.push({ at: r3(at), name, vol, dur: r3(Math.min(dur || len, len)), ms: SFX_MEDIA[name] || 0 });
}
// the rail: a key press at each chapter
T.forEach((t) => fx.push({ at: r3(t - LEAD - SFX_PRE['key-press']), name: 'key-press', vol: 0.55, dur: SFX_LEN['key-press'], ms: 0 }));
fx.sort((a, b) => a.at - b.at);
// one clip per lane at a time
const laneEnd = [];
for (const f of fx) { let k = laneEnd.findIndex((e) => e <= f.at - 0.01); if (k < 0) { k = laneEnd.length; laneEnd.push(0); } laneEnd[k] = f.at + f.dur; f.lane = 72 + k; }

const host = (s, z, kind = 'graphics') => `    <div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html" data-start="${r3(s.start)}" data-duration="${r3(s.dur)}" data-track-index="${z}" data-track-kind="${kind}" data-width="1080" data-height="1920" style="z-index:${z}"></div>`;

const index = `<!doctype html>
<html lang="vi" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: #EFEFEE; }
      #root { position: relative; width: 1080px; height: 1920px; overflow: hidden; }
      #bg { position: absolute; inset: 0; background: #EFEFEE; z-index: 0; }
      #vig { position: absolute; inset: 0; z-index: 88; pointer-events: none;
        background: radial-gradient(ellipse 85% 75% at 50% 45%, rgba(0,0,0,0) 62%, rgba(19,22,40,.10) 100%); }
      #grain { position: absolute; inset: 0; z-index: 89; pointer-events: none; opacity: .06; mix-blend-mode: overlay;
        background: url('assets/grain.png'); background-size: 256px 256px; }
    </style>
  </head>
  <body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="1080" data-height="1920">
    <div id="bg"></div>
${scenes.map((s, i) => host(s, i + 1)).join('\n')}
${host(rail, 50)}
${host(caps, 60, 'captions')}
    <div id="vig"></div>
    <div id="grain"></div>
    <audio id="voice" class="clip" src="assets/audio/voice.wav" data-start="0" data-track-index="70" data-volume="1"></audio>
    <audio id="bgm" class="clip" src="assets/audio/bgm.wav" data-start="0" data-duration="${TOTAL}" data-media-start="5" data-track-index="71" data-volume="0.13" data-fade-in="0.5" data-fade-out="3"></audio>
${fx.map((f, k) => `    <audio id="fx-${String(k).padStart(3, '0')}" class="clip" src="assets/sfx/${f.name}.mp3" data-start="${f.at}" data-duration="${f.dur}"${f.ms ? ` data-media-start="${f.ms}"` : ''} data-track-index="${f.lane}" data-volume="${f.vol}"></audio>`).join('\n')}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    // film grain: the tile jumps every 2 frames
    tl.fromTo("#grain", { backgroundPosition: "0px 0px" }, { backgroundPosition: "${173 * 1755}px ${97 * 1755}px", duration: ${TOTAL}, ease: "steps(1755)" }, 0);
    window.__timelines["main"] = tl;
  </script>
  </body>
</html>
`;
out('index.html', index);
console.log('scenes:', scenes.map((s) => `${s.id}@${r3(s.start)}+${r3(s.dur)}`).join(' '));
console.log('captions:', (caps.html().match(/class="clip cap"/g) || []).length, 'sfx:', fx.length);
