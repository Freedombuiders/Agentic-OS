// Shared design system for "10 lệnh Claude Code" — generator only, not loaded at render.
// Scene files in compositions/ are written by build.mjs from these pieces.

// Chapter starts = start of the "Số N: lệnh" voice block (seconds, from assets/audio/voice.srt).
export const T = [7.471, 17.903, 28.253, 38.847, 50.498, 59.537, 68.935, 78.345, 88.174, 97.084];
export const T_OUT = 106.669;
export const TOTAL = 117.0;
export const LEAD = 0.4; // each scene host starts LEAD s before its voice block (its flood covers the last scene)

export const CMDS = ['/init', '/plan', '/compact', '/context', '/rewind', '/btw', '/model', '/diff', '/usage', '/simplify'];

// Peak offset of each sound file (s): the clip starts this much before the picture hit.
export const SFX_MEDIA = { 'typing': 0.4 }; // skip a file's silent head
export const SFX_LEN = { 'chime': 2.5, 'click-soft': 0.366, 'click': 0.366, 'error': 1.62, 'glitch-3': 3.096, 'impact-bass-1': 2.116, 'impact-bass-2': 2.592, 'key-press': 0.4, 'notification': 2.456, 'pop': 0.72, 'sparkle': 1.802, 'typing': 1.5, 'whoosh-short': 0.575, 'whoosh': 0.575 };
export const SFX_PRE = {
  'whoosh': 0.065, 'whoosh-short': 0.065, 'pop': 0.11, 'click': 0.045, 'click-soft': 0.045,
  'key-press': 0.07, 'typing': 0.05, 'impact-bass-1': 0.045, 'impact-bass-2': 0.015,
  'sparkle': 0.02, 'chime': 0.41, 'error': 0.6, 'glitch-3': 0.24, 'notification': 0.1,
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

// Tony Hoang brand (references/brand-video.md): light theme — surface #EFEFEE, white cards with #D9DCE5 border,
// navy #131628 text, purple #6F00FF accent (5–10% of the frame); the terminal stays navy with white text and #C9A7FF commands.
// One font (Be Vietnam Pro); JetBrains Mono only for commands, code and file paths. No coloured glows.
// Layout 1080×1920: brand label y 228 (captions composition) · chapter cards cover y ≥ BAND so the label stays on the light band ·
// header title y 290 · terminal y 562 → 1266 · captions y 1330 · key rail y 1480 → 1670.
export const BAND = 280;      // chapter cards start below the brand label
export const CAM_Y = 96;      // the whole workspace (.cam) sits this much lower than the old cream layout
export const KEY_Y = 1560;    // key rail top (mascot sits 80 px above, clear of a two-line caption)

export const BASE_CSS = `
${FONTS}
#root{position:absolute;inset:0;overflow:hidden;font-family:'BVP',sans-serif;color:#131628;
  --brand:#6F00FF;--brand-hover:#5800CC;--soft:#F1E8FF;--on:#C9A7FF;--border:#D9DCE5;--muted-dark:#C6C8D2;
  --g:#EFEFEE;--g2:rgba(19,22,40,.05);--ink:#131628;--mut:#5B6070;--acc:#6F00FF;--accd:#6F00FF;
  --term:#131628;--bar:#1E2238;--line:#2E3350;--well:#1B1F35;--tx:#FFFFFF;--dim:#C6C8D2;--ok:#C9A7FF;--bad:#F28B82;--blu:#C9A7FF;--paper:#FFFFFF;
  --succ:#167447;--err:#B42318}
.world{position:absolute;inset:0;background:var(--g)}
.wm{position:absolute;right:-50px;top:420px;font:800 900px/0.78 'BVP';letter-spacing:-0.07em;color:var(--g2);white-space:nowrap}
.cam{position:absolute;left:0;top:${CAM_Y}px;width:1080px;height:1920px}
.cmd-title{position:absolute;left:90px;top:290px;z-index:32;font:800 132px/1.05 'JBM';letter-spacing:-0.04em;color:var(--ink);white-space:pre;transform-origin:0 0}
.cmd-title .tt span:first-child{color:var(--acc)}
.hdr-sub{position:absolute;left:92px;top:466px;z-index:31;font:700 46px/1.2 'BVP';color:var(--ink);white-space:nowrap}
.hdr-sub span{display:inline-block}
.term{position:absolute;left:54px;top:466px;width:972px;height:704px;background:var(--term);border-radius:26px;overflow:hidden;
  box-shadow:0 40px 70px -40px rgba(19,22,40,.45),0 14px 30px -18px rgba(19,22,40,.3),inset 0 1px 0 rgba(255,255,255,.06)}
.term-bar{height:58px;background:var(--bar);display:flex;align-items:center;gap:11px;padding:0 24px;font:500 28px/1 'JBM';color:var(--dim)}
.term-bar i{width:15px;height:15px;border-radius:50%;background:#3A3F5A;display:block}
.term-bar .path{margin-left:12px}
.term-bar .model{margin-left:auto;font:700 28px/1 'BVP';color:var(--on);border:2px solid rgba(201,167,255,.45);border-radius:8px;padding:5px 12px}
.term-body{position:absolute;left:0;right:0;top:58px;bottom:0;padding:24px 34px;font:500 29px/45px 'JBM';color:var(--tx)}
.ln{height:45px;white-space:pre;position:relative}
.p{color:var(--on)} .d{color:var(--dim)} .ok{color:var(--ok)} .bad{color:var(--bad)} .a{color:var(--on)} .bl{color:var(--blu)} .w{font-weight:800}
.cur{display:inline-block;width:15px;height:34px;background:var(--on);vertical-align:-6px;margin-left:2px}
.star{display:inline-block;width:30px;height:30px;vertical-align:-5px;margin-right:10px}
.card{position:absolute;background:var(--paper);border:2px solid var(--border);border-radius:22px;color:var(--ink);
  box-shadow:0 30px 60px -34px rgba(19,22,40,.35),0 10px 22px -12px rgba(19,22,40,.18)}
.chip{position:absolute;background:var(--paper);border:2px solid var(--border);border-radius:16px;padding:12px 24px;font:700 34px/1.2 'BVP';color:var(--ink);white-space:nowrap;
  box-shadow:0 14px 28px -14px rgba(19,22,40,.35)}
.chip .a{color:var(--acc)}
/* keyword in a purple box, white text — swept in left to right by H.hl */
.hl{display:inline-block;padding:0 .16em .05em;color:#fff;
  background:linear-gradient(var(--brand),var(--brand)) no-repeat 0 0/calc(var(--hx,1) * 100%) 100%}
.flood{position:absolute;left:0;right:0;top:${BAND}px;bottom:0;z-index:20;background:var(--ink);overflow:hidden}
.flood .num{position:absolute;left:0;right:0;top:50px;display:flex;justify-content:center;align-items:flex-end;gap:6px}
.dgs{display:flex;height:620px;overflow:hidden}
.dg{display:flex;flex-direction:column;flex:none;height:1240px}
.dg span{display:block;height:620px;font:800 640px/620px 'BVP';color:#fff;letter-spacing:-0.05em;text-align:center}
.of10{font:800 78px/1 'BVP';color:var(--on);margin-bottom:64px}
.blinds{position:absolute;left:0;right:0;top:${BAND}px;bottom:0;z-index:19}
.blinds i{display:block;height:${(1920 - BAND) / 8}px;background:var(--ink);transform-origin:0 50%}
.blinds i:nth-child(even){transform-origin:100% 50%}
.slashw{position:absolute;left:0;right:0;top:${BAND}px;bottom:0;z-index:21;overflow:hidden}
.slashz{position:absolute;left:0;top:-${BAND}px;width:1080px;height:1920px;display:flex;align-items:center;justify-content:center;font:800 640px/1 'JBM';color:var(--ink)}
.ptr{position:absolute;width:54px;height:66px;z-index:25}
`;

export const STAR = `<svg class="star" viewBox="-10 -10 20 20"><g stroke="#C9A7FF" stroke-width="2.8" stroke-linecap="round"><line x1="0" y1="-8" x2="0" y2="8"/><line x1="-8" y1="0" x2="8" y2="0"/><line x1="-5.7" y1="-5.7" x2="5.7" y2="5.7"/><line x1="-5.7" y1="5.7" x2="5.7" y2="-5.7"/></g></svg>`;
export const PTR = `<svg viewBox="0 0 27 33" width="54" height="66"><path d="M2 2 L2 27 L8.5 21 L13 31 L17.5 29 L13 19.5 L22 19.5 Z" fill="#FFFFFF" stroke="#131628" stroke-width="2.2" stroke-linejoin="round"/></svg>`;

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
  H.blur = (sel, t, gap) => { tl.fromTo(list(sel), { opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.2, ease: 'power2.out', stagger: gap || 0 }, t); };
  H.on = (sel, t, gap) => { tl.fromTo(list(sel), { opacity: 0 }, { opacity: 1, duration: 0.04, stagger: gap || 0 }, t); };
  // Brand keyword box (.hl): the purple box sweeps in left to right (250 ms) while the word turns from navy to white.
  H.hl = (sel, t, gap) => { tl.fromTo(list(sel), { '--hx': 0, color: '#131628' }, { '--hx': 1, color: '#FFFFFF', duration: 0.25, ease: 'power2.out', stagger: gap || 0 }, t); };
  H.off = (sel, t, d) => { tl.to(list(sel), { opacity: 0, duration: d || 0.04 }, t); };
  // Rise from a card below with a 3D tilt.
  H.rise = (sel, t, dist) => { tl.fromTo(list(sel), { y: dist || 160, rotationX: 24, opacity: 0, transformPerspective: 1600 }, { y: 0, rotationX: 0, opacity: 1, duration: 0.7, ease: 'expo.out' }, t); };
  // Per-word blur-in of an element's words.
  H.words = (sel, t, gap) => {
    const el = $(sel); const ws = el.textContent.split(' ');
    el.textContent = '';
    const sp = ws.map((w, i) => { const s = document.createElement('span'); s.textContent = w + (i < ws.length - 1 ? ' ' : ''); el.appendChild(s); return s; });
    tl.fromTo(sp, { opacity: 0, filter: 'blur(8px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.16, ease: 'power2.out', stagger: gap || 0.07 }, t);
  };
  // Number count.
  H.count = (sel, a, b, t, d, fmt, ease) => {
    const el = $(sel); const o = { v: a }; fmt = fmt || ((v) => String(Math.round(v)));
    el.textContent = fmt(a);
    tl.fromTo(o, { v: a }, { v: b, duration: d, ease: ease || 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); } }, t);
  };
  // Spinner asterisk rotation (linear: constant speed is the point).
  H.spin = (sel, t0, t1) => { tl.fromTo(list(sel), { rotation: 0 }, { rotation: 300 * (t1 - t0), duration: t1 - t0, ease: 'none' }, t0); };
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
  // Chapter card: flood in (variant), number rolls, command typed, then the card lifts and the title flies to the header.
  H.chapter = (c) => {
    const fl = $('.flood'), title = $('.cmd-title'), term = $('.term'), wm = $('.wm');
    const v = c.variant;
    // card coordinates are relative to .flood (top = BAND 280): the iris opens from the rail key (canvas y 1608)
    if (v === 'iris') tl.fromTo(fl, { clipPath: 'circle(0px at 540px 1328px)' }, { clipPath: 'circle(2300px at 540px 1328px)', duration: 0.46, ease: 'power3.in' }, 0);
    if (v === 'wipe') tl.fromTo(fl, { clipPath: 'polygon(0% 0%, 0% 0%, -45% 100%, -45% 100%)' }, { clipPath: 'polygon(0% 0%, 145% 0%, 100% 100%, -45% 100%)', duration: 0.42, ease: 'power3.inOut' }, 0);
    if (v === 'blinds') {
      tl.fromTo($$('.blinds i'), { scaleX: 0 }, { scaleX: 1, duration: 0.3, ease: 'power3.out', stagger: 0.022 }, 0);
      tl.fromTo(fl, { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.44);
      tl.fromTo($('.blinds'), { opacity: 1 }, { opacity: 0, duration: 0.01 }, 0.45);
    }
    if (v === 'slash') {
      const z = $('.slashz');
      tl.fromTo(z, { scale: 0.18, rotation: -10, opacity: 1 }, { scale: 24, rotation: 0, duration: 0.44, ease: 'power3.in' }, 0);
      tl.fromTo(fl, { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.38);
      tl.to(z, { opacity: 0, duration: 0.01 }, 0.42);
    }
    // number roll + "/10"
    tl.fromTo($$('.flood .dg'), { y: 0 }, { y: -620, duration: 0.62, ease: 'expo.out', stagger: 0.05 }, 0.28);
    // the scene's own world stays hidden until the flood has covered the last scene
    tl.fromTo($('.world'), { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.47);
    tl.fromTo($('.of10'), { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.4, ease: 'expo.out' }, 0.5);
    // command typed big on the card (header title sits at x 90, y 290; on the card at y 1090)
    const w = c.cmd.length * 132 * 0.56 * 1.3;
    const dx = (1080 - w) / 2 - 90, dy = 1090 - 290;
    H.type($('.cmd-title .tt'), 0.42, 34);
    // white with a lavender slash on the navy card, navy with a purple slash once it lands on the light header
    tl.fromTo(title, { color: '#FFFFFF' }, { color: '#131628', duration: 0.22 }, c.exit + 0.4);
    tl.fromTo($('.cmd-title .tt span'), { color: '#C9A7FF' }, { color: '#6F00FF', duration: 0.22 }, c.exit + 0.4);
    tl.fromTo(title, { x: dx, y: dy, scale: 1.3 }, { x: 0, y: 0, scale: 1, duration: 0.72, ease: 'expo.inOut' }, c.exit);
    tl.fromTo(title, { filter: 'blur(0px)' }, { filter: 'blur(5px)', duration: 0.3, ease: 'power2.in', immediateRender: false }, c.exit + 0.06);
    tl.to(title, { filter: 'blur(0px)', duration: 0.3, ease: 'power2.out' }, c.exit + 0.36);
    // the card lifts like a curtain
    tl.fromTo(fl, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.62, ease: 'power3.inOut', immediateRender: false }, c.exit);
    tl.to($('.flood .num'), { y: -220, duration: 0.62, ease: 'power3.in' }, c.exit);
    // workspace comes in under it
    tl.fromTo(wm, { y: 300 }, { y: 0, duration: 1.4, ease: 'expo.out' }, c.exit);
    tl.fromTo(term, { opacity: 0 }, { opacity: 1, duration: 0.01 }, c.exit + 0.04);
    tl.fromTo(term, { y: 560, rotationX: 32, scale: 0.9, transformPerspective: 1800, transformOrigin: '50% 0%' }, { y: 0, rotationX: 0, scale: 1, duration: 1.0, ease: 'expo.out' }, c.exit + 0.04);
    H.words('.hdr-sub', c.exit + 0.42, 0.07);
    return c.exit + 0.9; // time the workspace has landed
  };
  return H;
}

// Scene file wrapper. js is a function (H, D) => {...} serialized into the page.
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

// Markup for a chapter scene: world (watermark + camera with terminal + extras), header, flood card.
export function chapterHtml({ id, n, sub, path, model = 'Opus 5.5', body, extras = '', variant }) {
  const prev = n - 1;
  const digits = n < 10
    ? `<div class="dgs"><div class="dg"><span>${prev}</span><span>${n}</span></div></div>`
    : `<div class="dgs"><div class="dg"><span>0</span><span>1</span></div><div class="dg"><span>9</span><span>0</span></div></div>`;
  const cmd = CMDS[n - 1];
  return `      <div id="root" data-composition-id="${id}" data-width="1080" data-height="1920">
        <div class="world">
          <div class="wm" data-layout-ignore>${String(n).padStart(2, '0')}</div>
          <div class="cam">
            <div class="term">
              <div class="term-bar"><i></i><i></i><i></i><span class="path">${path}</span><b class="model">${model}</b></div>
              <div class="term-body">
${body}
              </div>
            </div>
${extras}
          </div>
        </div>
        <div class="hdr-sub">${sub}</div>
${variant === 'blinds' ? '        <div class="blinds">' + '<i></i>'.repeat(8) + '</div>' : ''}
        <div class="flood"><div class="num">${digits}<span class="of10">/10</span></div></div>
${variant === 'slash' ? '        <div class="slashw"><div class="slashz">/</div></div>' : ''}
        <div class="cmd-title"><span class="tt">${cmd}</span></div>
      </div>`;
}

// Times inside a chapter scene: local = absolute - (T[n-1] - LEAD).
export const base = (n) => T[n - 1] - LEAD;
