import { chapterHtml, SPARK } from './shared.mjs';

// time inside a scene: start of SRT block k, plus fraction f of that block (node side, for sfx)
const at = (D) => (k, f = 0) => D.b[k][0] + f * (D.b[k][1] - D.b[k][0]);

// ───────────────────────── INTRO (blocks 1–3) ─────────────────────────
const LIST = ['Làm việc dài hơi', 'Bảo mật', 'So với đối thủ', 'Khó lừa, trung thực hơn', 'Ai được dùng · giá bao nhiêu'];
export const intro = {
  id: 'intro',
  css: `
.i-kick{position:absolute;left:90px;top:176px;display:flex;align-items:center;gap:14px;font:700 40px/1 'BVP';color:var(--muted-dark)}
.i-t{position:absolute;left:88px;top:224px;transform-origin:0 0}
.i-t .l1{display:block;font:800 118px/1 'BVP';letter-spacing:-0.035em;color:#fff}
.i-t .l2{display:block;margin-top:6px;font:800 168px/0.98 'BVP';letter-spacing:-0.04em;color:#fff}
.i-hero{left:54px;top:540px;width:972px;height:600px;transform-origin:100% 50%}
.i-hero img{transform-origin:46% 50%}
.i-shine{position:absolute;top:-20%;left:0;width:260px;height:140%;background:linear-gradient(100deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.45) 50%,rgba(255,255,255,0) 100%)}
.i-best{left:84px;top:1036px;display:flex;align-items:center;gap:12px}
.i-ar{left:54px;top:705px;width:440px;height:262px}
.i-arrow{position:absolute;left:503px;top:806px;width:80px;height:60px}
.i-lab{position:absolute;top:986px;font:800 52px/1 'BVP';letter-spacing:-0.03em}
.i-lab small{display:block;font:600 30px/1.3 'BVP';color:var(--muted-dark);letter-spacing:0}
.ctr{position:absolute;left:0;right:0;display:flex;justify-content:center}
.ctr .chip{position:relative}
.i-list{left:54px;top:520px;width:972px;height:640px;padding:30px 40px}
.i-row{display:flex;align-items:center;gap:28px;height:116px;border-bottom:2px solid var(--line)}
.i-row:last-child{border-bottom:0}
.i-row b{flex:none;width:78px;height:78px;border-radius:50%;background:var(--brand);color:#fff;font:800 46px/78px 'BVP';text-align:center}
.i-row span{font:700 48px/1.1 'BVP';letter-spacing:-0.02em}
`,
  html: () => `      <div id="root" data-composition-id="intro" data-width="1080" data-height="1920">
        <div class="world">
          <div class="cam">
            <div class="i-kick">${SPARK('#C9A7FF', 40)}<span>Google vừa công bố</span></div>
            <div class="i-t"><span class="l1">Gemini 4</span><span class="l2"><span class="hl">Carbon</span></span></div>
            <div class="photo i-hero"><img src="assets/img/carbon-hero.png" alt=""><div class="i-shine"></div></div>
            <div class="chip i-best">${SPARK('#6F00FF', 34)}<span>Mạnh nhất của Google <span class="b">tới giờ</span></span></div>
            <div class="photo i-ar"><img src="assets/img/argon.png" alt=""></div>
            <svg class="i-arrow" viewBox="0 0 80 60"><path d="M6 30 H66 M46 12 L68 30 L46 48" stroke="#C9A7FF" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <div class="i-lab i-lab1" style="left:58px">Argon<small>2 tuần trước</small></div>
            <div class="i-lab i-lab2" style="left:594px;color:#C9A7FF">Carbon<small>hôm nay</small></div>
            <div class="ctr i-on" style="top:1082px"><div class="chip">Xây tiếp <span class="a">ngay trên Argon</span></div></div>
            <div class="card i-list">
${LIST.map((l, i) => `              <div class="i-row"><b>${i + 1}</b><span>${l}</span></div>`).join('\n')}
            </div>
          </div>
        </div>
      </div>`,
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    // frame 0 already moving: title snaps in over the hero, which drifts in
    tl.fromTo($('.i-hero img'), { scale: 1.22 }, { scale: 1.0, duration: B(2), ease: 'power1.out' }, 0);
    tl.fromTo($('.i-hero'), { y: 120, opacity: 0, rotationX: 18, transformPerspective: 1600 }, { y: 0, opacity: 1, rotationX: 0, duration: 0.7, ease: 'expo.out' }, 0);
    tl.fromTo($('.i-shine'), { x: -320, rotation: 14 }, { x: 1200, duration: 0.9, ease: 'power2.inOut' }, 0.55);
    H.blur('.i-kick', 0.05);
    tl.fromTo($('.i-t .l1'), { x: -60, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: 'expo.out' }, 0.12);
    tl.fromTo($('.i-t .l2'), { scale: 1.6, opacity: 0, filter: 'blur(12px)', transformOrigin: '0% 50%' }, { scale: 1, opacity: 1, filter: 'blur(0px)', duration: 0.5, ease: 'expo.out' }, 0.32);
    H.pop('.i-best', B(1, 0.46), 0, 0.7);
    // block 2: Argon two weeks ago → Carbon builds on it
    H.off('.i-best', B(2) - 0.05, 0.15);
    tl.to($('.i-hero'), { scale: 0.45, y: -10, duration: 0.6, ease: 'expo.inOut' }, B(2));
    tl.fromTo($('.i-ar'), { x: -520, rotation: -6, opacity: 0 }, { x: 0, rotation: 0, opacity: 1, duration: 0.6, ease: 'expo.out' }, B(2) + 0.15);
    H.draw('.i-arrow path', B(2) + 0.55, 0.35, 'power3.out');
    H.blur('.i-lab1', B(2) + 0.4); H.blur('.i-lab2', B(2) + 0.7);
    H.pop('.i-on .chip', B(2, 0.5), 0, 0.6);
    // block 3: five things
    H.out(['.i-hero', '.i-ar', '.i-arrow', '.i-lab1', '.i-lab2', '.i-on'].map((s) => $(s)), B(3) - 0.5);
    H.rise('.i-list', B(3) - 0.4, 260);
    tl.fromTo($$('.i-row'), { x: -40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.3, ease: 'expo.out', stagger: 0.09 }, B(3) - 0.2);
    tl.fromTo($$('.i-row b'), { scale: 0.3 }, { scale: 1, duration: 0.35, ease: 'back.out(2)', stagger: 0.09 }, B(3) - 0.2);
  },
  sfx: (D) => {
    const B = at(D);
    return [[0, 'whoosh', 0.45], [0.32, 'impact-bass-1', 0.4], [0.6, 'sparkle', 0.18], [B(1, 0.46), 'pop', 0.3], [B(2), 'whoosh', 0.4], [B(2) + 0.15, 'whoosh-short', 0.25],
      [B(2) + 0.55, 'pen-short', 0.3], [B(2, 0.5), 'pop', 0.28], [B(3) - 0.4, 'whoosh-short', 0.3],
      ...[0, 1, 2, 3, 4].map((i) => [B(3) - 0.2 + i * 0.09, 'click-soft', 0.22])];
  },
};

// ───────────────────────── 1 · Làm việc dài hơi (blocks 4–7) ─────────────────────────
export const s1 = {
  id: 's1', n: 1,
  css: `
.s1-box{left:54px;top:376px;width:972px;height:704px}
.s1-sky{position:absolute;left:0;right:0;top:58px;height:168px;overflow:hidden;background:linear-gradient(180deg,#C9A7FF 0%,#F1E8FF 100%)}
.s1-night{position:absolute;inset:0;background:linear-gradient(180deg,#131628 0%,#2A0F6B 100%);opacity:0}
.s1-sun{position:absolute;left:0;top:0;width:78px;height:78px;border-radius:50%;background:#fff}
.s1-moon{position:absolute;left:0;top:0;width:64px;height:64px;border-radius:50%;box-shadow:-16px 6px 0 0 #fff}
.s1-lbl{position:absolute;right:20px;bottom:14px;padding:8px 14px;border-radius:10px;background:var(--ink);font:700 32px/1 'BVP';color:#fff}
.s1-maze{position:absolute;left:46px;top:234px;width:880px;height:444px}
.s1-maze text{font-family:'BVP';font-weight:700}
.ctr{position:absolute;left:0;right:0;display:flex;justify-content:center}
.ctr .chip{position:relative}
`,
  html: () => chapterHtml({
    id: 's1', n: 1, title: 'Làm việc <span class="a">dài hơi</span>', sub: 'Chạy nhiều ngày, không bỏ cuộc', variant: 'iris',
    body: `            <div class="term s1-box">
              <div class="term-bar"><i></i><i></i><i></i><span class="path">Carbon · tác vụ dài</span><b class="model"><span class="s1-st1">đang chạy…</span><span class="s1-st2" style="display:none">✓ xong</span></b></div>
              <div class="s1-sky"><div class="s1-night"></div><div class="s1-sun"></div><div class="s1-moon"></div><span class="s1-lbl">liên tục nhiều ngày</span></div>
              <svg class="s1-maze" viewBox="0 0 912 460">
                <defs><pattern id="s1f" width="46" height="36" patternUnits="userSpaceOnUse"><rect x="4" y="6" width="34" height="22" rx="4" fill="#1D2036"/></pattern></defs>
                <rect class="s1-files" x="0" y="0" width="912" height="460" fill="url(#s1f)"/>
                <path class="s1-pa" d="M84 230 H330 V96 H520" stroke="#C9A7FF" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
                <path class="s1-pb" d="M330 230 H560 V364 H702" stroke="#C9A7FF" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
                <path class="s1-pc" d="M560 230 H828" stroke="#FFFFFF" stroke-width="13" fill="none" stroke-linecap="round"/>
                <g class="s1-x1"><path d="M504 80 L536 112 M536 80 L504 112" stroke="#C6C8D2" stroke-width="10" stroke-linecap="round"/><text x="520" y="58" fill="#C6C8D2" font-size="30" text-anchor="middle">ngõ cụt</text></g>
                <g class="s1-x2"><path d="M686 348 L718 380 M718 348 L686 380" stroke="#C6C8D2" stroke-width="10" stroke-linecap="round"/><text x="702" y="424" fill="#C6C8D2" font-size="30" text-anchor="middle">ngõ cụt</text></g>
                <g class="s1-s"><circle cx="84" cy="230" r="34" fill="#B42318"/><text x="84" y="241" fill="#FFFFFF" font-size="30" text-anchor="middle">!</text><text x="84" y="306" fill="#FFFFFF" font-size="30" text-anchor="middle">lỗi khó</text></g>
                <g class="s1-g"><circle cx="840" cy="230" r="40" fill="#6F00FF"/><path d="M822 231 L835 244 L860 218" stroke="#FFFFFF" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="840" y="312" fill="#C9A7FF" font-size="32" text-anchor="middle">đã vá</text></g>
              </svg>
            </div>
            <div class="ctr s1-on" style="top:1100px"><div class="chip">Giao việc dài · <span class="a">khỏi ngồi canh</span></div></div>`,
  }),
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    const w = H.chapter({ variant: 'iris', exit: B(4, 1) + 0.05 });
    H.rise('.s1-box', w - 0.55, 300);
    H.pop('.s1-s', w, 0, 0.3);
    // block 5: days pass — sun crosses, night falls, moon crosses, morning again
    const t0 = B(5), t1 = B(7), n = 4, cy = (t1 - t0) / n;
    for (let i = 0; i < n; i++) {
      const a = t0 + i * cy;
      tl.fromTo($('.s1-sun'), { x: -90, y: 120 }, { x: 980, duration: cy / 2, ease: 'none', immediateRender: i === 0 }, a);
      tl.fromTo($('.s1-sun'), { y: 120 }, { y: 24, duration: cy / 4, ease: 'sine.out', immediateRender: false }, a);
      tl.to($('.s1-sun'), { y: 120, duration: cy / 4, ease: 'sine.in' }, a + cy / 4);
      tl.to($('.s1-night'), { opacity: 1, duration: cy * 0.12 }, a + cy * 0.44);
      tl.fromTo($('.s1-moon'), { x: -90, y: 110 }, { x: 980, duration: cy / 2, ease: 'none', immediateRender: i === 0 }, a + cy / 2);
      tl.fromTo($('.s1-moon'), { y: 110 }, { y: 30, duration: cy / 4, ease: 'sine.out', immediateRender: false }, a + cy / 2);
      tl.to($('.s1-moon'), { y: 110, duration: cy / 4, ease: 'sine.in' }, a + cy * 0.75);
      tl.to($('.s1-night'), { opacity: 0, duration: cy * 0.12 }, a + cy * 0.94);
    }
    H.wipe('.s1-lbl', B(5, 0.5), 0, 0.4);
    // block 6: dead end, try again, dead end, find the root and patch
    H.draw('.s1-pa', B(6), 0.7, 'power1.inOut');
    H.pop('.s1-x1', B(6) + 0.7, 0, 0.3);
    tl.to($('.s1-pa'), { stroke: '#5B6070', duration: 0.3 }, B(6) + 0.95);
    H.draw('.s1-pb', B(6, 0.27), 0.7, 'power1.inOut');
    H.pop('.s1-x2', B(6, 0.27) + 0.7, 0, 0.3);
    tl.to($('.s1-pb'), { stroke: '#5B6070', duration: 0.3 }, B(6, 0.27) + 0.95);
    tl.fromTo($('.s1-files'), { opacity: 0.45 }, { opacity: 1, duration: 0.5 }, B(6, 0.55));
    H.draw('.s1-pc', B(6, 0.55), 0.9, 'power2.inOut');
    H.pop('.s1-g', B(6, 0.55) + 0.85, 0, 0.3);
    tl.to($('.s1-st1'), { display: 'none', duration: 0.001 }, B(6, 0.55) + 0.85);
    tl.to($('.s1-st2'), { display: 'inline', duration: 0.001 }, B(6, 0.55) + 0.85);
    // block 7: hand it off, no babysitting
    H.punch(B(7), 1.04, 540, 750, 1.4, 0.6, 0.6);
    tl.fromTo($('.s1-on .chip'), { scale: 2.2, rotation: -14, opacity: 0 }, { scale: 1, rotation: -3, opacity: 1, duration: 0.34, ease: 'back.out(1.8)' }, B(7, 0.55));
  },
  sfx: (D) => {
    const B = at(D);
    return [[0, 'whoosh', 0.45], [0.5, 'pop', 0.2], [B(4, 1) + 0.05, 'whoosh-short', 0.3], [B(5), 'riser', 0.12, B(7) - B(5)],
      [B(6) + 0.7, 'click', 0.4], [B(6, 0.27) + 0.7, 'click', 0.4], [B(6, 0.55) + 0.85, 'chime', 0.3], [B(7, 0.55), 'pop', 0.4]];
  },
};

// ───────────────────────── 2 · Bảo mật (blocks 8–12) ─────────────────────────
const S2 = [
  { lab: 'Tìm lỗ hổng', bm: 'SEC-bench Pro', img: 'secbench-pro', v: 88.2, fmt: 1, hl: [6.6, 25, 12.6, 58] },
  { lab: 'Khai thác', bm: 'ExploitGym', img: 'exploitgym', v: 54.8, fmt: 1, hl: [6.0, 23, 11.6, 60] },
  { lab: 'Vá lỗi', bm: 'CWE-bench', img: 'cwe-bench', v: 71, fmt: 0, hl: [6.6, 22, 9.0, 61] },
];
const ICON = [
  '<circle cx="26" cy="26" r="16" stroke="#C9A7FF" stroke-width="7" fill="none"/><path d="M38 38 L54 54" stroke="#C9A7FF" stroke-width="8" stroke-linecap="round"/>',
  '<path d="M34 4 L12 34 H30 L24 58 L50 24 H32 Z" fill="#C9A7FF"/>',
  '<path d="M30 4 L54 14 V30 C54 44 44 54 30 58 C16 54 6 44 6 30 V14 Z" fill="#C9A7FF"/><path d="M19 31 L27 39 L42 22" stroke="#131628" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
];
export const s2 = {
  id: 's2', n: 2, data: { S2 },
  css: `
.s2-t{position:absolute;top:378px;width:312px;height:204px;padding:22px 24px}
.s2-t svg{width:60px;height:62px;display:block}
.s2-t b{display:block;font:800 38px/1.1 'BVP';margin-top:12px;letter-spacing:-0.02em}
.s2-t small{display:block;font:600 28px/1.3 'BVP';color:var(--muted-dark)}
.s2-1{position:absolute;right:18px;top:18px;width:74px;height:74px;border-radius:50%;background:var(--brand);color:#fff;font:800 34px/74px 'BVP';text-align:center}
.s2-c{left:54px;top:612px;width:972px;height:547px;background:#fff}
.s2-hl{position:absolute;border:7px solid var(--brand);border-radius:14px;box-shadow:0 0 0 9999px rgba(19,22,40,.28)}
.s2-c .big{right:26px;top:92px;padding:10px 26px 14px}
.s2-c .big b{font-size:96px}
`,
  html: () => chapterHtml({
    id: 's2', n: 2, title: 'Bảo mật', sub: 'Đứng đầu cả 3 bài kiểm', variant: 'wipe',
    body: `${S2.map((s, i) => `            <div class="card s2-t s2-t${i}" style="left:${54 + i * 330}px"><svg viewBox="0 0 60 62">${ICON[i]}</svg><b>${s.lab}</b><small>${s.bm}</small><div class="s2-1">#1</div></div>`).join('\n')}
${S2.map((s, i) => `            <div class="photo s2-c s2-c${i}"><img src="assets/img/${s.img}.png" alt=""><div class="s2-hl" style="left:${s.hl[0]}%;top:${s.hl[1]}%;width:${s.hl[2]}%;height:${s.hl[3]}%"></div><div class="big"><b class="s2-n">0%</b><span>${s.lab} · ${s.bm}</span></div></div>`).join('\n')}`,
  }),
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    H.chapter({ variant: 'wipe', exit: B(8, 1) + 0.05 });
    const tiles = $$('.s2-t'), cards = $$('.s2-c');
    tl.set(cards, { opacity: 0 }, 0);
    // block 9: three tiles, each wins
    tl.fromTo(tiles, { y: 120, opacity: 0, rotationX: 30, transformPerspective: 1400 }, { y: 0, opacity: 1, rotationX: 0, duration: 0.6, ease: 'expo.out', stagger: 0.16 }, B(9) + 0.05);
    H.pop($$('.s2-1'), B(9, 0.3), 0.14, 0.2);
    // blocks 10–12: one chart each, Carbon's bar circled, the number counts up
    [10, 11, 12].forEach((k, i) => {
      const c = cards[i], s = D.S2[i], t = B(k);
      if (i > 0) tl.to(cards[i - 1], { y: -50, scale: 0.94, opacity: 0, filter: 'blur(6px)', duration: 0.35, ease: 'power2.in' }, t - 0.1);
      tl.fromTo(c, { y: 260, rotationX: 22, opacity: 0, transformPerspective: 1600 }, { y: 0, rotationX: 0, opacity: 1, duration: 0.7, ease: 'expo.out' }, t);
      tl.to(tiles[i], { y: -12, boxShadow: '0 0 0 6px #6F00FF, 0 40px 60px -30px rgba(0,0,0,.65)', duration: 0.3 }, t);
      if (i > 0) tl.to(tiles[i - 1], { y: 0, boxShadow: '0 40px 70px -34px rgba(0,0,0,.65), 0 12px 24px -12px rgba(0,0,0,.45)', duration: 0.3 }, t);
      tl.fromTo(c.querySelector('.s2-hl'), { opacity: 0, scale: 1.4 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, t + 0.55);
      H.pop(c.querySelector('.big'), B(k, 0.3), 0, 0.6);
      H.count(c.querySelector('.s2-n'), 0, s.v, B(k, 0.3), 0.9, s.fmt ? H.pct : ((v) => Math.round(v) + '%'));
    });
  },
  sfx: (D) => {
    const B = at(D);
    const out = [[0, 'whoosh', 0.45], [B(8, 1) + 0.05, 'whoosh-short', 0.3], [B(9) + 0.05, 'whoosh-short', 0.25], ...[0, 1, 2].map((i) => [B(9, 0.3) + i * 0.14, 'ping', 0.2])];
    [10, 11, 12].forEach((k) => out.push([B(k), 'whoosh-short', 0.3], [B(k) + 0.55, 'pen-short', 0.3], [B(k, 0.3) + 0.9, 'impact-bass-1', 0.3]));
    return out;
  },
};

// ───────────────────────── 3 · So với đối thủ (blocks 13–18) ─────────────────────────
const MODELS = [
  ['Gemini 4 Carbon', '#6F00FF', 0], ['GPT-6 Astra', '#74798B', 0.2], ['Claude Opus 5.5', '#74798B', 0.43], ['Claude Fable 5.1', '#74798B', 0.66],
];
const LOSS = [3, 6]; // table rows Carbon does not win: FrontierSWE 2 (GPT-6 Astra), OSWorld-2.1 (Opus 5.5)
export const s3 = {
  id: 's3', n: 3, data: { MODELS },
  css: `
.s3-m{position:absolute;width:478px;height:72px;border-radius:16px;border:3px solid;background:var(--card);color:#fff;display:flex;align-items:center;gap:14px;padding:0 22px;font:700 34px/1 'BVP';white-space:nowrap}
.s3-m i{width:22px;height:22px;border-radius:50%;flex:none}
.s3-m0{color:#fff}
.s3-tab{left:54px;top:572px;width:972px;height:580px;background:#fff}
.s3-tab img{height:auto;bottom:auto}
.s3-17{position:absolute;right:24px;bottom:24px;background:var(--ink);color:#fff;border-radius:18px;padding:12px 24px;font:700 34px/1 'BVP'}
.s3-17 b{font:800 64px/1 'BVP';color:var(--on-dark);margin-right:8px}
.s3-grid{position:absolute;left:140px;top:600px;width:800px;display:grid;grid-template-columns:repeat(6,120px);gap:16px}
.s3-sq{width:120px;height:120px;border-radius:20px;background:var(--brand);display:flex;align-items:center;justify-content:center;font:800 30px/1 'BVP';color:#fff}
.s3-sq svg{width:56px;height:56px}
.s3-sum{position:absolute;left:0;right:0;top:1006px;text-align:center;font:700 44px/1 'BVP';color:#fff}
.s3-sum b{font:800 120px/1 'BVP';color:var(--on-dark);letter-spacing:-0.03em;margin:0 10px}
.s3-cmp{left:54px;width:972px;height:262px;padding:24px 30px}
.s3-cmp h3{font:800 38px/1 'BVP';letter-spacing:-0.02em;margin-bottom:22px}
.s3-cmp h3 small{font:600 28px/1 'BVP';color:var(--muted-dark);margin-left:10px}
.s3-r{display:flex;align-items:center;height:76px}
.s3-r .n{width:280px;flex:none;font:700 30px/1.1 'BVP';white-space:nowrap}
.s3-r .bar{height:56px;border-radius:12px;display:flex;align-items:center;justify-content:flex-end;padding-right:16px;font:800 32px/1 'BVP';color:#fff;white-space:nowrap;overflow:hidden}
.s3-win{position:absolute;right:30px;top:22px;background:var(--paper);color:var(--ink);border-radius:12px;padding:8px 16px;font:700 28px/1 'BVP'}
.s3-stamp{position:absolute;left:150px;top:690px;width:780px;padding:22px 0;text-align:center;border:10px solid var(--brand);border-radius:22px;color:var(--brand);
  font:800 76px/1.05 'BVP';letter-spacing:-0.02em;background:rgba(255,255,255,.96);box-shadow:0 30px 60px -20px rgba(0,0,0,.6)}
.s3-stamp small{display:block;font:700 34px/1.3 'BVP';color:var(--ink)}
`,
  html: () => chapterHtml({
    id: 's3', n: 3, title: 'So với <span class="a">đối thủ</span>', sub: 'Bảng điểm Google công bố', variant: 'blinds',
    body: `${MODELS.map(([m, c], i) => `            <div class="s3-m s3-m${i}" style="left:${i % 2 ? 548 : 54}px;top:${i < 2 ? 380 : 468}px;border-color:${c};${i === 0 ? 'background:' + c : ''}"><i style="background:${i === 0 ? '#fff' : c}"></i>${m}</div>`).join('\n')}
            <div class="photo s3-tab"><img src="assets/img/evals-table.png" alt=""><div class="s3-17"><b class="s3-n">0</b>bài kiểm</div></div>
            <div class="s3-grid">${Array.from({ length: 17 }, (_, i) => `<div class="s3-sq" style="${LOSS.includes(i) ? 'background:#5B6070' : ''}">${LOSS.includes(i) ? (i === LOSS[0] ? 'GPT' : 'Opus') : '<svg viewBox="0 0 56 56"><path d="M12 29 L24 41 L45 16" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'}</div>`).join('')}</div>
            <div class="s3-sum">Carbon dẫn <b class="s3-15">0</b>/ 17</div>
            <div class="card s3-cmp s3-c1" style="top:590px" data-layout-allow-overlap><h3>FrontierSWE 2<small>· viết code</small></h3>
              <div class="s3-r"><span class="n">GPT-6 Astra</span><div class="bar s3-b1" style="background:#5B6070">65,5%</div></div>
              <div class="s3-r"><span class="n">Carbon</span><div class="bar s3-b2" style="background:#6F00FF">61,2%</div></div>
              <div class="s3-win s3-w1">GPT-6 Astra thắng</div></div>
            <div class="card s3-cmp s3-c2" style="top:878px" data-layout-allow-overlap><h3>OSWorld-2.1<small>· tự dùng máy tính</small></h3>
              <div class="s3-r"><span class="n">Claude Opus 5.5</span><div class="bar s3-b3" style="background:#5B6070">87,2%</div></div>
              <div class="s3-r"><span class="n">Carbon</span><div class="bar s3-b4" style="background:#6F00FF">81,5%</div></div>
              <div class="s3-win s3-w2">Opus 5.5 thắng</div></div>
            <div class="s3-stamp">Google tự công bố<small>xem thêm khi Carbon mở cho mọi người</small></div>`,
  }),
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    H.chapter({ variant: 'blinds', exit: B(13, 1) + 0.05 });
    // block 14: the line-up, then the table pans down its 17 rows
    $$('.s3-m').forEach((m, i) => H.pop(m, B(14, D.MODELS[i][2]) + (i === 0 ? 0.05 : 0), 0, 0.5));
    H.rise('.s3-tab', B(14) + 0.3, 300);
    tl.fromTo($('.s3-tab img'), { y: 0 }, { y: -237, duration: B(14, 1) - B(14) - 0.6, ease: 'power1.inOut' }, B(14) + 0.6);
    H.pop('.s3-17', B(14, 0.82), 0, 0.6);
    H.count('.s3-n', 0, 17, B(14, 0.82), 0.6);
    // block 15: 15 of 17
    H.out('.s3-tab', B(15) - 0.15);
    const sq = $$('.s3-sq');
    tl.fromTo(sq, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: 'back.out(2)', stagger: 0.035 }, B(15) - 0.05);
    H.blur('.s3-sum', B(15) + 0.1);
    H.count('.s3-15', 0, 15, B(15) + 0.1, 0.8);
    // blocks 16–17: the two it loses
    H.out(['.s3-grid', '.s3-sum'].map((s) => $(s)), B(16) - 0.15);
    H.rise('.s3-c1', B(16), 220);
    H.grow('.s3-b2', 61.2 * 7, B(16) + 0.35);
    H.grow('.s3-b1', 65.5 * 7, B(16, 0.6));
    H.pop('.s3-w1', B(16, 0.6) + 0.45, 0, 0.6);
    H.rise('.s3-c2', B(17), 220);
    H.grow('.s3-b4', 81.5 * 7, B(17) + 0.35);
    H.grow('.s3-b3', 87.2 * 7, B(17, 0.45));
    H.pop('.s3-w2', B(17, 0.45) + 0.45, 0, 0.6);
    // block 18: these are Google's own numbers
    tl.to(['.s3-c1', '.s3-c2', '.s3-m0', '.s3-m1', '.s3-m2', '.s3-m3'].map((s) => $(s)), { opacity: 0.45, duration: 0.3 }, B(18, 0.25));
    H.stamp('.s3-stamp', B(18, 0.3), -6);
  },
  sfx: (D) => {
    const B = at(D);
    return [[0, 'whoosh', 0.45], [B(13, 1) + 0.05, 'whoosh-short', 0.3], ...[0, 0.2, 0.43, 0.66].map((f) => [B(14, f), 'pop', 0.25]), [B(14) + 0.3, 'whoosh-short', 0.25],
      [B(14, 0.82), 'click', 0.35], [B(15) - 0.05, 'sparkle', 0.25], [B(15) + 0.9, 'impact-bass-1', 0.35], [B(16), 'whoosh-short', 0.3], [B(16, 0.6) + 0.45, 'ping', 0.25],
      [B(17), 'whoosh-short', 0.3], [B(17, 0.45) + 0.45, 'ping', 0.25], [B(18, 0.3) + 0.28, 'impact-bass-2', 0.45]];
  },
};
