import { T, T_OUT, TOTAL, LEAD, CMDS, FONTS, KEY_Y } from './shared.mjs';

// The keyboard rail that runs under the whole film: ten keys, one pixel mascot pressing them in turn.
// Sits under the captions (KEY_Y in shared.mjs): white keys with #D9DCE5 border, pressed = purple with white text.
const PITCH = 194, KEY_W = 176, TRACK_LEFT = 540 - KEY_W / 2; // key 0 centred at x=540
// Where the intro's ten chips sit (centres, canvas px) — keys fly from there to the rail.
const CHIPS = CMDS.map((_, i) => [i < 5 ? 304 : 776, 836 + (i % 5) * 84]); // intro terminal top 716 + 88 + 32

export const rail = {
  id: 'rail', start: 0, dur: TOTAL,
  html: () => `<div id="root" data-composition-id="rail" data-width="1080" data-height="1920">
        <div class="rl-all">
          <div class="rl-track">
${CMDS.map((c, i) => `            <div class="rl-key" style="left:${i * PITCH}px"><div class="rl-top">${c}</div></div>`).join('\n')}
          </div>
          <div class="rl-m">
            <div class="rl-shadow"></div>
            <svg class="rl-svg" viewBox="0 0 110 80" width="110" height="80"><g class="rl-b">
              <rect x="20" y="0" width="70" height="60" fill="#6F00FF"/>
              <rect class="rl-arm-l" x="0" y="30" width="20" height="10" fill="#6F00FF"/>
              <rect class="rl-arm-r" x="90" y="30" width="20" height="10" fill="#6F00FF"/>
              <rect x="20" y="60" width="10" height="20" fill="#6F00FF"/><rect x="40" y="60" width="10" height="20" fill="#6F00FF"/>
              <rect x="60" y="60" width="10" height="20" fill="#6F00FF"/><rect x="80" y="60" width="10" height="20" fill="#6F00FF"/>
              <rect class="rl-eye" x="35" y="15" width="10" height="20" fill="#FFFFFF"/><rect class="rl-eye" x="65" y="15" width="10" height="20" fill="#FFFFFF"/>
            </g></svg>
          </div>
        </div>
      </div>`,
  css: `${FONTS}
#root{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.rl-all{position:absolute;inset:0;transform-origin:540px ${KEY_Y + 48}px}
.rl-track{position:absolute;left:${TRACK_LEFT}px;top:${KEY_Y}px;width:${PITCH * 10}px;height:130px}
.rl-key{position:absolute;top:0;width:${KEY_W}px;height:110px}
.rl-top{position:absolute;left:0;top:0;width:${KEY_W}px;height:96px;border-radius:18px;background:#FFFFFF;border:2px solid #D9DCE5;
  box-shadow:0 14px 0 #C3C7D3,0 26px 30px -10px rgba(19,22,40,.3);font:800 30px/92px 'JBM';color:#131628;text-align:center;letter-spacing:-0.02em;white-space:nowrap}
.rl-m{position:absolute;left:485px;top:${KEY_Y - 80}px;width:110px;height:80px}
.rl-shadow{position:absolute;left:12px;top:72px;width:86px;height:14px;border-radius:50%;background:rgba(19,22,40,.2)}
.rl-svg{position:absolute;left:0;top:0;overflow:visible;shape-rendering:crispEdges}
`,
  data: { T, T_OUT, LEAD, PITCH, KEY_Y, TRACK_LEFT, KEY_W, CHIPS },
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const keys = $$('.rl-key'), tops = $$('.rl-top'), m = $('.rl-m'), b = $('.rl-b'), track = $('.rl-track');
    const UP = { y: 0, backgroundColor: '#FFFFFF', borderColor: '#D9DCE5', boxShadow: '0 14px 0 #C3C7D3,0 26px 30px -10px rgba(19,22,40,.3)' };
    const DOWN = { y: 10, backgroundColor: '#6F00FF', borderColor: '#6F00FF', color: '#FFFFFF', boxShadow: '0 4px 0 #5800CC,0 10px 16px -8px rgba(19,22,40,.3)' };
    const press = (i, t) => tl.to(tops[i], { ...DOWN, duration: 0.08, ease: 'power2.out' }, t);
    const release = (i, t) => tl.to(tops[i], { ...UP, color: '#6F00FF', duration: 0.15, ease: 'power2.out' }, t);
    const squash = (t, k) => tl.fromTo(b, { scaleX: 1 + 0.28 * k, scaleY: 1 - 0.32 * k, svgOrigin: '55 80' }, { scaleX: 1, scaleY: 1, duration: 0.5, ease: 'elastic.out(1,0.45)', immediateRender: false }, t);
    const hop = (t0, h, d) => { tl.to(m, { y: -h, duration: d / 2, ease: 'power2.out' }, t0); tl.to(m, { y: 0, duration: d / 2, ease: 'power2.in' }, t0 + d / 2); };
    const wave = (t0, n) => { for (let i = 0; i < n; i++) { tl.to($('.rl-arm-r'), { y: -16, duration: 0.1, ease: 'power2.out' }, t0 + i * 0.24); tl.to($('.rl-arm-r'), { y: 0, duration: 0.12, ease: 'power2.in' }, t0 + i * 0.24 + 0.11); } };

    // intro: the ten chips fly out of the terminal and become keys
    tl.fromTo(keys, { opacity: 0 }, { opacity: 1, duration: 0.01 }, 3.5);
    keys.forEach((k, i) => {
      const sx = D.TRACK_LEFT + i * D.PITCH + D.KEY_W / 2, sy = D.KEY_Y + 48;
      tl.fromTo(k, { x: D.CHIPS[i][0] - sx, y: D.CHIPS[i][1] - sy, scaleX: 2.27, scaleY: 0.67, rotation: i % 2 ? -7 : 7 },
        { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, duration: 0.8, ease: 'power3.inOut' }, 3.5 + i * 0.045);
    });
    // mascot drops in on "đi lần lượt nha", waves, stomps key 1
    tl.fromTo(m, { opacity: 0, y: -1000 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.in' }, 6.0);
    squash(6.42, 1);
    wave(6.55, 2);
    hop(6.83, 40, 0.24);
    press(0, D.T[0] - D.LEAD); squash(D.T[0] - D.LEAD, 0.6);
    // each chapter: hop to the next key, the rail slides under, press
    for (let k = 1; k < 10; k++) {
      const P = D.T[k] - D.LEAD;
      hop(P - 0.45, 64, 0.45);
      tl.to(track, { x: -k * D.PITCH, duration: 0.45, ease: 'power2.inOut' }, P - 0.45);
      release(k - 1, P - 0.45);
      press(k, P);
      squash(P, 0.8);
    }
    // blinks
    for (let t = 2.2; t < 116; t += 3.37) {
      tl.to($$('.rl-eye'), { scaleY: 0.1, transformOrigin: '50% 50%', duration: 0.05 }, t);
      tl.to($$('.rl-eye'), { scaleY: 1, duration: 0.07 }, t + 0.09);
    }
    // outro: pull back to show the whole set, keys light up with their rows, mascot celebrates
    const O = D.T_OUT - D.LEAD;
    release(9, O + 0.2);
    tl.to(track, { x: -(D.TRACK_LEFT + 10 * D.PITCH / 2 - 9 - 540), duration: 0.9, ease: 'expo.inOut' }, O + 0.6);
    tl.to($('.rl-all'), { scale: 0.52, duration: 0.9, ease: 'expo.inOut' }, O + 0.6);
    [[0], [1], [3, 2], [4], [5], [6], [7, 9], [8]].forEach((ks, r) => ks.forEach((i) => tl.to(tops[i], { backgroundColor: '#6F00FF', borderColor: '#6F00FF', color: '#FFFFFF', duration: 0.15 }, O + 3.08 + r * 0.17)));
    hop(O + 6.95, 90, 0.4); squash(O + 7.35, 0.8);
    hop(O + 7.5, 90, 0.4); squash(O + 7.9, 0.8);
    wave(O + 8.1, 4);
  },
};
