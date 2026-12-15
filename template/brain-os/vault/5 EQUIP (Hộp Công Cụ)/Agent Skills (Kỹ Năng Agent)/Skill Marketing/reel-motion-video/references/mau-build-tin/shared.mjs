// Shared design system for "Gemini 4 Carbon" — generator only, not loaded at render.
// Look: Tony Hoang brand, dark theme — see references/brand-video.md (palette, fonts, label, captions).
// Scene files in compositions/ are written by build.mjs from these pieces.
// Timing: every scene gets D.b[k] = [start, end] of SRT block k, in seconds from the scene's own start.

export const LEAD = 0.4; // a chapter scene starts LEAD s before its "Số N" block (its flood covers the last scene)
export const NCH = 5;
// SRT blocks that open each chapter, the price scene and the outro (1-based, see loi-thoai.txt).
export const CH_BLOCKS = [4, 8, 13, 19, 24];
export const PRICE_BLOCK = 27;
export const OUTRO_BLOCK = 32;

// Peak offset of each sound file (s): the clip starts this much before the picture hit.
export const SFX_MEDIA = { 'typing': 0.4 }; // skip a file's silent head
export const SFX_LEN = { 'chime': 2.5, 'click-soft': 0.366, 'click': 0.366, 'impact-bass-1': 2.116, 'impact-bass-2': 2.592, 'key-press': 0.4, 'notification': 2.456,
  'pen-short': 0.5, 'pen': 1.4, 'ping': 1.32, 'pop': 0.72, 'riser': 10.03, 'sparkle': 1.802, 'typing': 1.5, 'whoosh-cinematic': 5.54, 'whoosh-short': 0.575, 'whoosh': 0.575 };
export const SFX_PRE = {
  'whoosh': 0.065, 'whoosh-short': 0.065, 'pop': 0.11, 'click': 0.045, 'click-soft': 0.045, 'key-press': 0.07, 'typing': 0.05,
  'impact-bass-1': 0.045, 'impact-bass-2': 0.015, 'sparkle': 0.02, 'chime': 0.41, 'notification': 0.1, 'ping': 0.02, 'pen': 0.05, 'pen-short': 0.03,
  'riser': 0, 'whoosh-cinematic': 0.3,
};

export const FONTS = `
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Regular.ttf');font-weight:400}
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Medium.ttf');font-weight:500}
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-SemiBold.ttf');font-weight:600}
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Bold.ttf');font-weight:700}
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-ExtraBold.ttf');font-weight:800}
@font-face{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Black.ttf');font-weight:900}
@font-face{font-family:'JBM';src:url('assets/fonts/JetBrainsMono.ttf');font-weight:100 800}
`;

export const BASE_CSS = `
${FONTS}
/* Tony Hoang brand, dark theme (references/brand-video.md): navy, bottom fades to deep purple; white text;
   #C9A7FF = accent text on dark; #6F00FF = bars, buttons, keyword boxes, step numbers. No glow: only dark drop shadows. */
#root{position:absolute;inset:0;overflow:hidden;font-family:'BVP',sans-serif;color:#fff;
  --ink:#131628;--deep:#2A0F6B;--paper:#FFFFFF;--surface:#EFEFEE;--brand:#6F00FF;--brand-hover:#5800CC;--brand-soft:#F1E8FF;
  --on-dark:#C9A7FF;--muted:#5B6070;--muted-dark:#C6C8D2;--border:#D9DCE5;
  --card:#1D2036;--line:rgba(255,255,255,.12);--term:#0C0E1C;--bar:rgba(255,255,255,.06);--rival:#5B6070;--error:#B42318;
  --shadow:0 40px 70px -34px rgba(0,0,0,.65),0 12px 24px -12px rgba(0,0,0,.45)}
.world{position:absolute;left:0;right:0;top:120px;bottom:-120px;background:linear-gradient(180deg,var(--ink) 0%,var(--ink) 50%,var(--deep) 100%)} /* content sits 120 px lower: Reels top bar above, captions + Reels text below */
.wm{position:absolute;right:-40px;top:440px;font:800 900px/0.78 'BVP';letter-spacing:-0.07em;color:rgba(201,167,255,.06);white-space:nowrap}
.cam{position:absolute;inset:0}
/* y 220–275 on screen belongs to the TONY HOANG label (captions.mjs): headers start at screen 300.
   Titles, captions and numbers stay inside x 90–900 (Reels buttons on the right). */
.hdr-t{position:absolute;left:90px;top:180px;z-index:31;font:800 84px/1.05 'BVP';letter-spacing:-0.03em;color:#fff;white-space:nowrap}
.hdr-t .a{color:#fff}
.hdr-sub{position:absolute;left:92px;top:290px;z-index:31;font:600 42px/1.2 'BVP';color:var(--muted-dark);white-space:nowrap}
.hdr-sub span{display:inline-block}
/* keyword in a purple box (brand mark 4) — max 1–2 per line; box painted on the span itself (no z-index:-1 pseudo) */
.hl,.hdr-t .a,.chip .a{position:relative;display:inline-block;padding:0 .16em .05em;color:#fff;background:var(--brand)}
.term{position:absolute;background:var(--term);border:2px solid var(--line);border-radius:26px;overflow:hidden;box-shadow:var(--shadow)}
.term-bar{height:58px;background:var(--bar);display:flex;align-items:center;gap:11px;padding:0 24px;font:600 28px/1 'BVP';color:var(--muted-dark)}
.term-bar i{width:15px;height:15px;border-radius:50%;background:rgba(255,255,255,.22);display:block}
.term-bar .path{margin-left:12px}
.term-bar .model{margin-left:auto;font-weight:700;color:var(--on-dark);border:2px solid rgba(201,167,255,.45);border-radius:8px;padding:5px 12px}
.card{position:absolute;background:var(--card);border:2px solid var(--line);border-radius:24px;color:#fff;box-shadow:var(--shadow)}
.photo{position:absolute;border-radius:24px;overflow:hidden;box-shadow:var(--shadow)}
.photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.chip{position:absolute;background:var(--paper);border-radius:14px;padding:10px 22px;font:700 34px/1.2 'BVP';color:var(--ink);white-space:nowrap;
  box-shadow:0 18px 36px -14px rgba(0,0,0,.6)}
.chip .b{color:var(--brand);font-weight:800}
.big{position:absolute;border-radius:22px;background:var(--brand);color:#fff;padding:14px 30px 18px;white-space:nowrap;
  box-shadow:0 30px 60px -26px rgba(0,0,0,.7)}
.big b{display:block;font:800 104px/1 'BVP';letter-spacing:-0.03em}
.big span{display:block;font:600 28px/1.2 'BVP';margin-top:6px}
/* chapter card: deep purple → navy, the reverse of the world, so the flood reads against it */
.flood{position:absolute;inset:0;z-index:20;background:linear-gradient(180deg,var(--deep) 0%,var(--ink) 100%);overflow:hidden}
.flood .num{position:absolute;left:0;right:90px;top:300px;display:flex;justify-content:center;align-items:flex-end;gap:6px}
.dgs{display:flex;height:620px;overflow:hidden}
.dg{display:flex;flex-direction:column;flex:none;height:1240px}
.dg span{display:block;height:620px;font:800 640px/620px 'BVP';color:#fff;letter-spacing:-0.05em;text-align:center}
.of10{font:800 78px/1 'BVP';color:var(--on-dark);margin-bottom:64px}
.ct{position:absolute;left:90px;right:180px;top:900px;text-align:center;font:800 100px/1.12 'BVP';letter-spacing:-0.03em;color:#fff}
.ct span{display:inline-block}
.blinds{position:absolute;inset:0;z-index:19}
.blinds i{display:block;height:240px;background:linear-gradient(180deg,var(--deep) 0%,var(--ink) 100%);background-size:1080px 1920px;transform-origin:0 50%}
.blinds i:nth-child(even){transform-origin:100% 50%}
.sparkz{position:absolute;left:0;top:0;width:1080px;height:1920px;z-index:21;display:flex;align-items:center;justify-content:center}
.sparkz svg{width:300px;height:300px}
`;

// Gemini-like four-point sparkle (generic shape, not a logo).
export const SPARK = (c = '#C9A7FF', s = 40) => `<svg width="${s}" height="${s}" viewBox="-50 -50 100 100"><path d="M0 -50 C 4 -12, 12 -4, 50 0 C 12 4, 4 12, 0 50 C -4 12, -12 4, -50 0 C -12 -4, -4 -12, 0 -50Z" fill="${c}"/></svg>`;

// Runs in the browser: helpers bound to one scene root and one paused timeline.
export function HFX(id) {
  const root = document.querySelector('#root[data-composition-id="' + id + '"]') || document.querySelector('[data-composition-id="' + id + '"]');
  const $ = (s) => (typeof s === 'string' ? root.querySelector(s) : s);
  const $$ = (s) => Array.from(root.querySelectorAll(s));
  const tl = gsap.timeline({ paused: true });
  const H = { root, $, $$, tl };
  const list = (s) => (typeof s === 'string' ? $$(s) : Array.isArray(s) ? s : [s]);

  // Type the text of an element character by character; returns the end time.
  H.type = (sel, t, cps) => {
    const el = $(sel); cps = cps || 28;
    const txt = el.textContent; el.textContent = '';
    const cs = Array.from(txt).map((c) => { const s = document.createElement('span'); s.textContent = c; el.appendChild(s); return s; });
    tl.fromTo(cs, { display: 'none' }, { display: 'inline', duration: 0.001, stagger: 1 / cps, ease: 'none' }, t);
    return t + cs.length / cps;
  };
  // Reveal: wipe (left to right), pop, blur, on (instant).
  H.wipe = (sel, t, gap, d) => { tl.fromTo(list(sel), { clipPath: 'inset(-6% 100% -6% 0%)' }, { clipPath: 'inset(-6% 0% -6% 0%)', duration: d || 0.3, ease: 'power2.out', stagger: gap || 0 }, t); };
  H.pop = (sel, t, gap, from) => { tl.fromTo(list(sel), { scale: from || 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.42, ease: 'back.out(1.8)', stagger: gap || 0 }, t); };
  H.blur = (sel, t, gap) => { tl.fromTo(list(sel), { opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.22, ease: 'power2.out', stagger: gap || 0 }, t); };
  H.on = (sel, t, gap) => { tl.fromTo(list(sel), { opacity: 0 }, { opacity: 1, duration: 0.04, stagger: gap || 0 }, t); };
  H.off = (sel, t, d) => { tl.to(list(sel), { opacity: 0, duration: d || 0.04 }, t); };
  H.out = (sel, t) => { tl.to(list(sel), { opacity: 0, filter: 'blur(8px)', duration: 0.25, ease: 'power2.in' }, t); };
  // Rise from below with a 3D tilt.
  H.rise = (sel, t, dist) => { tl.fromTo(list(sel), { y: dist || 160, rotationX: 24, opacity: 0, transformPerspective: 1600 }, { y: 0, rotationX: 0, opacity: 1, duration: 0.7, ease: 'expo.out' }, t); };
  // Per-word blur-in of an element's words.
  H.words = (sel, t, gap) => {
    const el = $(sel); const ws = el.textContent.split(' ');
    el.textContent = '';
    const sp = ws.map((w, i) => { const s = document.createElement('span'); s.textContent = w + (i < ws.length - 1 ? ' ' : ''); el.appendChild(s); return s; });
    tl.fromTo(sp, { opacity: 0, filter: 'blur(8px)', y: 14 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: 0.2, ease: 'power2.out', stagger: gap || 0.07 }, t);
  };
  // Number count with a formatter.
  H.count = (sel, a, b, t, d, fmt, ease) => {
    const el = $(sel); const o = { v: a }; fmt = fmt || ((v) => String(Math.round(v)));
    el.textContent = fmt(a);
    tl.fromTo(o, { v: a }, { v: b, duration: d, ease: ease || 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); } }, t);
  };
  H.pct = (v) => v.toFixed(1).replace('.', ',') + '%';
  // Grow a bar's width from 0 (px).
  H.grow = (sel, w, t, d) => { tl.fromTo($(sel), { width: 0 }, { width: w, duration: d || 0.7, ease: 'expo.out' }, t); };
  // Draw an SVG stroke.
  H.draw = (sel, t, d, ease) => {
    list(sel).forEach((p) => { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; tl.fromTo(p, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: d || 0.5, ease: ease || 'power2.inOut' }, t); });
  };
  // Camera punch-in on a point of the workspace, then back out.
  H.punch = (t, s, ox, oy, hold, din, dout) => {
    const cam = $('.cam');
    tl.set(cam, { transformOrigin: ox + 'px ' + oy + 'px' }, t);
    tl.to(cam, { scale: s, duration: din || 0.5, ease: 'expo.out' }, t);
    tl.to(cam, { scale: 1, duration: dout || 0.5, ease: 'power3.inOut' }, t + hold);
  };
  // Short horizontal shake (deterministic keyframes).
  H.shake = (sel, t, amp) => {
    amp = amp || 10; const el = $(sel);
    [1, -0.8, 0.6, -0.4, 0.2, 0].forEach((k, i) => tl.to(el, { x: amp * k, duration: 0.04, ease: 'none' }, t + i * 0.04));
  };
  // Stamp: drop in big and rotated, land with a thump.
  H.stamp = (sel, t, rot) => { tl.fromTo($(sel), { scale: 2.4, rotation: (rot || -8) - 10, opacity: 0 }, { scale: 1, rotation: rot || -8, opacity: 1, duration: 0.3, ease: 'power4.in' }, t); };
  // Chapter card: flood in (variant), number rolls, title words in, then the card lifts and the header writes in.
  H.chapter = (c) => {
    const fl = $('.flood'), wm = $('.wm');
    const v = c.variant;
    if (v === 'iris') tl.fromTo(fl, { clipPath: 'circle(0px at 540px 1468px)' }, { clipPath: 'circle(2300px at 540px 1468px)', duration: 0.46, ease: 'power3.in' }, 0);
    if (v === 'wipe') tl.fromTo(fl, { clipPath: 'polygon(0% 0%, 0% 0%, -45% 100%, -45% 100%)' }, { clipPath: 'polygon(0% 0%, 145% 0%, 100% 100%, -45% 100%)', duration: 0.42, ease: 'power3.inOut' }, 0);
    if (v === 'blinds') {
      tl.fromTo($$('.blinds i'), { scaleX: 0 }, { scaleX: 1, duration: 0.3, ease: 'power3.out', stagger: 0.022 }, 0);
      tl.fromTo(fl, { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.44);
      tl.fromTo($('.blinds'), { opacity: 1 }, { opacity: 0, duration: 0.01 }, 0.45);
    }
    if (v === 'spark') {
      const z = $('.sparkz');
      tl.fromTo(z, { scale: 0.15, rotation: -60, opacity: 1 }, { scale: 16, rotation: 0, duration: 0.44, ease: 'power3.in' }, 0);
      tl.fromTo(fl, { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.38);
      tl.to(z, { opacity: 0, duration: 0.01 }, 0.42);
    }
    tl.fromTo($$('.flood .dg'), { y: 0 }, { y: -620, duration: 0.62, ease: 'expo.out', stagger: 0.05 }, 0.28);
    // the scene's own world stays hidden until the flood has covered the last scene
    tl.fromTo($('.world'), { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.47);
    tl.fromTo($('.of10'), { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.4, ease: 'expo.out' }, 0.5);
    H.words('.ct', 0.5, 0.08);
    // the card lifts like a curtain
    tl.fromTo(fl, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.62, ease: 'power3.inOut', immediateRender: false }, c.exit);
    tl.to([$('.flood .num'), $('.ct')], { y: -260, duration: 0.62, ease: 'power3.in' }, c.exit);
    tl.fromTo(wm, { y: 300 }, { y: 0, duration: 1.4, ease: 'expo.out' }, c.exit);
    H.wipe('.hdr-t', c.exit + 0.18, 0, 0.45);
    H.words('.hdr-sub', c.exit + 0.4, 0.06);
    return c.exit + 0.75; // header written, workspace free
  };
  // Whip-in for scenes without a chapter card: the page slides up over the last scene.
  H.whip = () => { tl.fromTo($('.world'), { yPercent: 100 }, { yPercent: 0, duration: 0.5, ease: 'power3.inOut' }, 0); };
  return H;
}

// Scene file wrapper. js is a function (H, D) => {...} serialized into the page (no outer variables).
export function sceneFile({ id, css = '', html, js, data = {} }) {
  return `<!doctype html>
<html>
  <head><meta charset="UTF-8" /></head>
  <body>
    <template>
      <style>
${BASE_CSS}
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

// Markup for a chapter scene: world (watermark + camera with the scene body), header, flood card.
export function chapterHtml({ id, n, title, sub, body, variant }) {
  const digits = `<div class="dgs"><div class="dg"><span>${n - 1}</span><span>${n}</span></div></div>`;
  return `      <div id="root" data-composition-id="${id}" data-width="1080" data-height="1920">
        <div class="world">
          <div class="wm" data-layout-ignore>${String(n).padStart(2, '0')}</div>
          <div class="cam">
${body}
          </div>
          <div class="hdr-t">${title}</div>
          <div class="hdr-sub">${sub}</div>
        </div>
${variant === 'blinds' ? '        <div class="blinds">' + Array.from({ length: 8 }, (_, k) => `<i style="background-position:0 -${k * 240}px"></i>`).join('') + '</div>' : ''}
        <div class="flood"><div class="num">${digits}<span class="of10">/${NCH}</span></div><div class="ct">${title.replace(/<[^>]+>/g, '')}</div></div>
${variant === 'spark' ? `        <div class="sparkz">${SPARK('#2A0F6B', 300)}</div>` : ''}
      </div>`;
}
