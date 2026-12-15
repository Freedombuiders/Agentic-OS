// Shared design system for "283 agent — tuyển cả công ty AI" — generator only, not loaded at render.
// Look = Tony Hoang brand, dark theme: read references/brand-video.md before changing colours or fonts.
// Scene files in compositions/ are written by build.mjs from these pieces.
// Timing: every scene gets D.b[k] = [start, end] of SRT block k, in seconds from the scene's own start.

export const LEAD = 0.4; // a scene starts LEAD s before its first voice block; the old scene stays 0.5 s longer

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

// Tony Hoang brand, dark (references/brand-video.md): navy, white type, #C9A7FF accent text, flat purple #6F00FF for
// buttons, step numbers, keyword boxes, highlight boxes and bars. No glow. Division colours come from the repo's divisions.json.
export const C = { bg: '#131628', brand: '#6F00FF', onDark: '#C9A7FF', tx: '#FFFFFF', mut: '#C6C8D2' };

// Screen layout (1080 × 1920): Reels bar 0–220 · brand label 228 (hud) · progress track 286 · kicker 312 · title 348
// · sub 440 · work area 480–1290 · captions 1330. Titles, subs and captions stay inside x 90–900.
export const BASE_CSS = `
${FONTS}
#root{position:absolute;inset:0;overflow:hidden;font-family:'BVP',sans-serif;color:#FFFFFF;
  --brand:#6F00FF;--brand-hover:#5800CC;--on-dark:#C9A7FF;--ink:#131628;--paper:#FFFFFF;--surface:#EFEFEE;
  --bg:#131628;--bg2:#1B1F36;--pane:#0E1122;--line:rgba(255,255,255,.10);--tx:#FFFFFF;--mut:#C6C8D2;--dim:rgba(198,200,210,.62);--seg:#3A3F5C}
.world{position:absolute;inset:0}
/* scene header: step kicker + title */
.kick{position:absolute;left:90px;top:312px;display:flex;align-items:center;gap:14px;font:700 28px/1 'BVP';letter-spacing:.1em;color:var(--on-dark);white-space:nowrap}
.kick i{display:block;width:90px;height:2px;background:linear-gradient(90deg,var(--on-dark),rgba(201,167,255,0))}
.ttl{position:absolute;left:90px;top:348px;font:700 64px/1.18 'BVP';letter-spacing:-0.02em;color:var(--tx);white-space:nowrap}
/* keyword in a purple box, white text (brand mark 4 = .hl of brand-video.md, drawn as a sized background so no z-index:-1);
   --hx sweeps the box in from the left (H.hl) */
.ttl em,.kbox{display:inline-block;padding:0 .16em .05em;font-style:normal;color:#fff;
  background:linear-gradient(var(--brand),var(--brand)) no-repeat 0 0/calc(var(--hx,1) * 100%) 100%}
.sub{position:absolute;left:90px;top:440px;font:600 28px/1.2 'BVP';color:var(--mut);white-space:nowrap}
/* card */
.card{position:absolute;border-radius:30px;background:linear-gradient(165deg,rgba(36,40,68,.96) 0%,rgba(24,27,50,.97) 62%);border:1.5px solid rgba(255,255,255,.10);
  box-shadow:0 50px 120px -40px rgba(5,6,16,.9),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden}
.card::before{content:'';position:absolute;left:50px;right:50px;top:0;height:2px;background:linear-gradient(90deg,rgba(201,167,255,0),var(--on-dark),rgba(201,167,255,0));opacity:.35}
.shine{position:absolute;top:-30%;left:0;width:220px;height:160%;background:linear-gradient(100deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.06) 50%,rgba(255,255,255,0) 100%);pointer-events:none}
/* browser frame around a real screenshot */
.brw{position:absolute;border-radius:24px;background:#0D1117;border:1.5px solid rgba(255,255,255,.14);overflow:hidden;box-shadow:0 60px 140px -40px rgba(5,6,16,.9)}
.brw-h{position:relative;z-index:2;height:54px;display:flex;align-items:center;gap:10px;padding:0 20px;background:#161B22;border-bottom:1px solid rgba(255,255,255,.08)}
.brw-h i{width:13px;height:13px;border-radius:50%;background:#2E333B;flex:none}
.brw-h span{margin-left:12px;flex:1;height:36px;border-radius:10px;background:#0D1117;font:500 28px/36px 'JBM';color:#8B949E;padding:0 14px;white-space:nowrap;overflow:hidden}
.brw img{display:block;width:100%}
.src{position:absolute;font:600 28px/1 'BVP';color:var(--dim);white-space:nowrap}
.chip{position:absolute;display:flex;align-items:center;gap:10px;padding:12px 20px;border-radius:16px;background:rgba(111,0,255,.16);border:1.5px solid var(--brand);
  font:700 28px/1 'BVP';color:var(--on-dark);white-space:nowrap}
.chip.dark{background:var(--bg2);border-color:rgba(255,255,255,.16);color:var(--tx)}
.chip.solid{background:var(--brand);border-color:var(--brand);color:#fff}
.big{font-weight:800;letter-spacing:-0.04em;line-height:.9;color:var(--tx)}
.mono{font-family:'JBM'}
.pane{position:absolute;background:var(--pane);border:1.5px solid rgba(255,255,255,.12);border-radius:24px;overflow:hidden}
.pane-h{height:56px;display:flex;align-items:center;gap:9px;padding:0 20px;font:600 28px/1 'JBM';color:#8A8FA3;border-bottom:1px solid rgba(255,255,255,.07);white-space:nowrap}
.pane-h i{width:12px;height:12px;border-radius:50%;background:#2C3150;flex:none}
.pane-h span{margin-left:8px}
.ln{font:500 28px/1.6 'JBM';color:#EFEFEE;white-space:pre}
.ln .k{color:#fff;font-weight:700} .ln .cmd{color:var(--on-dark)} .ln .p{color:var(--mut)} .ln .c{color:#7D8299} .ln .s{color:var(--on-dark)}
.stamp{position:absolute;padding:10px 26px;border-radius:14px;font:800 56px/1 'BVP';letter-spacing:.04em;color:#fff;white-space:nowrap;background:var(--brand)}
.illu{position:absolute;font:600 28px/1 'BVP';color:var(--mut);border:1px dashed rgba(255,255,255,.28);border-radius:8px;padding:5px 10px;white-space:nowrap}
`;

export const STAR = `<svg viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z" fill="#C9A7FF"/></svg>`;

// Runs in the browser: helpers bound to one scene root and one paused timeline.
export function HFX(id) {
  const root = document.querySelector('#root[data-composition-id="' + id + '"]') || document.querySelector('[data-composition-id="' + id + '"]');
  const $ = (s) => (typeof s === 'string' ? root.querySelector(s) : s);
  const $$ = (s) => Array.from(root.querySelectorAll(s));
  const tl = gsap.timeline({ paused: true });
  const H = { root, $, $$, tl };
  const list = (s) => (typeof s === 'string' ? $$(s) : Array.isArray(s) ? s.flatMap((x) => (typeof x === 'string' ? $$(x) : [x])) : [s]);

  // Type the text of an element character by character; returns the end time.
  H.type = (sel, t, cps) => {
    const el = $(sel); cps = cps || 28;
    const txt = el.textContent; el.textContent = '';
    const cs = Array.from(txt).map((c) => { const s = document.createElement('span'); s.textContent = c; el.appendChild(s); return s; });
    tl.fromTo(cs, { display: 'none' }, { display: 'inline', duration: 0.001, stagger: 1 / cps, ease: 'none' }, t);
    return t + cs.length / cps;
  };
  H.wipe = (sel, t, gap, d) => { tl.fromTo(list(sel), { clipPath: 'inset(-6% 100% -6% 0%)' }, { clipPath: 'inset(-6% 0% -6% 0%)', duration: d || 0.3, ease: 'power2.out', stagger: gap || 0 }, t); };
  H.pop = (sel, t, gap, from) => { tl.fromTo(list(sel), { scale: from || 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.42, ease: 'back.out(1.8)', stagger: gap || 0 }, t); };
  H.blur = (sel, t, gap, d) => { tl.fromTo(list(sel), { opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0px)', duration: d || 0.25, ease: 'power2.out', stagger: gap || 0 }, t); };
  H.on = (sel, t, gap) => { tl.fromTo(list(sel), { opacity: 0 }, { opacity: 1, duration: 0.04, stagger: gap || 0 }, t); };
  H.off = (sel, t, d) => { tl.to(list(sel), { opacity: 0, duration: d || 0.04 }, t); };
  H.out = (sel, t, d) => { tl.to(list(sel), { opacity: 0, filter: 'blur(8px)', duration: d || 0.25, ease: 'power2.in' }, t); };
  H.rise = (sel, t, dist, gap) => { tl.fromTo(list(sel), { y: dist || 160, rotationX: 24, opacity: 0, transformPerspective: 1600 }, { y: 0, rotationX: 0, opacity: 1, duration: 0.7, ease: 'expo.out', stagger: gap || 0 }, t); };
  H.words = (sel, t, gap) => {
    // one span per word; an element child (the <em> keyword box) moves as one word and keeps its box
    const el = $(sel); const sp = [];
    Array.from(el.childNodes).forEach((n) => {
      if (n.nodeType !== 3) { sp.push(n); return; }
      n.textContent.split(/(\s+)/).forEach((w) => {
        if (!w) return;
        if (/^\s+$/.test(w)) { el.insertBefore(document.createTextNode(w), n); return; }
        const s = document.createElement('span'); s.textContent = w; el.insertBefore(s, n); sp.push(s);
      });
      el.removeChild(n);
    });
    tl.fromTo(sp, { opacity: 0, filter: 'blur(8px)', y: 18 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: 0.24, ease: 'power2.out', stagger: gap || 0.07 }, t);
  };
  // Keyword box (.ttl em / .kbox): hidden from 0, sweeps in from the left at t (brand: scaleX 0 → 1, 250 ms).
  H.hl = (sel, t) => { tl.fromTo(list(sel), { '--hx': 0 }, { '--hx': 1, duration: 0.25, ease: 'power2.out' }, t); };
  H.count = (sel, a, b, t, d, fmt, ease) => {
    const el = $(sel); const o = { v: a }; fmt = fmt || ((v) => String(Math.round(v)));
    el.textContent = fmt(a);
    tl.fromTo(o, { v: a }, { v: b, duration: d, ease: ease || 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); } }, t);
  };
  H.thou = (v) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  H.grow = (sel, w, t, d, ease) => { tl.fromTo($(sel), { width: 0 }, { width: w, duration: d || 0.7, ease: ease || 'expo.out' }, t); };
  H.draw = (sel, t, d, ease, gap) => {
    list(sel).forEach((p, i) => { const L = p.getTotalLength(); p.style.strokeDasharray = L + ' ' + L; p.style.strokeDashoffset = L; p.style.opacity = 0;
      tl.fromTo(p, { opacity: 0 }, { opacity: 1, duration: 0.01 }, t + i * (gap || 0));
      tl.fromTo(p, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: d || 0.5, ease: ease || 'power2.inOut' }, t + i * (gap || 0)); });
  };
  H.shake = (sel, t, amp) => {
    amp = amp || 10; const el = $(sel);
    [1, -0.8, 0.6, -0.4, 0.2, 0].forEach((k, i) => tl.to(el, { x: amp * k, duration: 0.04, ease: 'none' }, t + i * 0.04));
  };
  H.stamp = (sel, t, rot) => { tl.fromTo($(sel), { scale: 2.4, rotation: (rot || -8) - 10, opacity: 0 }, { scale: 1, rotation: rot || -8, opacity: 1, duration: 0.3, ease: 'power4.in' }, t); };
  // Scene in / out: the world fades in over the last scene, and fades out 0.55 s before the scene ends.
  H.enter = (D) => { if (D.first) return; tl.fromTo($('.world'), { opacity: 0, y: 50, filter: 'blur(12px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.45, ease: 'power3.out' }, 0.02); };
  H.leave = (D) => { if (D.last) return; tl.to($('.world'), { opacity: 0, scale: 1.04, filter: 'blur(10px)', duration: 0.4, ease: 'power2.in' }, D.dur - 0.55); };
  // Clapperboard slate: background floods in, board rises, stick claps shut, number rolls, title in; then the board flies past the camera.
  H.slate = (c) => {
    const bg = $('.sl-bg'), board = $('.sl-board');
    tl.fromTo(bg, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.42, ease: 'power3.inOut' }, 0);
    tl.fromTo(board, { y: 420, rotationX: 38, opacity: 0, transformPerspective: 1800 }, { y: 0, rotationX: 0, opacity: 1, duration: 0.55, ease: 'expo.out' }, 0.06);
    tl.fromTo($('.sl-stick'), { rotation: -30 }, { rotation: 0, duration: 0.16, ease: 'power4.in' }, 0.3);
    tl.fromTo(board, { scale: 1.035 }, { scale: 1, duration: 0.3, ease: 'expo.out', immediateRender: false }, 0.46);
    tl.fromTo($('.sl-num .dg'), { y: 0 }, { y: -150, duration: 0.6, ease: 'expo.out' }, 0.44);
    H.words('.sl-title', 0.5, 0.08);
    H.blur('.sl-meta', 0.62);
    // the scene's own world stays hidden until the slate has covered the last scene
    tl.fromTo($('.world'), { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.44);
    tl.to(board, { scale: 1.6, y: -140, opacity: 0, filter: 'blur(16px)', duration: 0.5, ease: 'power2.in' }, c.exit);
    tl.to(bg, { opacity: 0, duration: 0.45, ease: 'power2.inOut' }, c.exit + 0.1);
    tl.set($('.slate'), { display: 'none' }, c.exit + 0.6);
    return c.exit + 0.35;
  };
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

