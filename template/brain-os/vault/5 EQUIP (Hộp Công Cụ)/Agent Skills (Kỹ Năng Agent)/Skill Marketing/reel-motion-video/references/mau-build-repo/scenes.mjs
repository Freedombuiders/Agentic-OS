// Scenes of "283 agent — tuyển cả công ty AI". Each scene: { id, k (first voice block), css, html(), js(H, D), sfx(D) }.
// Look: Tony Hoang brand, dark (references/brand-video.md) — purple #6F00FF only for boxes, bars, buttons, step numbers; no glow.
// Inside js/sfx: B(k, f) = time (s, from the scene start) at fraction f of voice block k.
import { DIVS, ORG, TOOLS, TEAM, STARS } from './data.mjs';
import { STAR } from './shared.mjs';

const rows = DIVS.map((d, i) => ({ ...d, top: ORG.y0 + i * ORG.pitch }));

// ───────────── A · hook → GitHub → org chart (3D cards live in index.html behind this scene)
export const sA = {
  id: 'sA', k: 1,
  css: `
.h-num{position:absolute;left:0;right:0;top:500px;text-align:center;font:800 420px/1 'BVP';letter-spacing:-0.06em}
.h-out{color:transparent;-webkit-text-stroke:4px rgba(201,167,255,.75)}
.h-fill{color:#fff}
.h-l1{position:absolute;left:0;right:0;top:930px;text-align:center;font:800 76px/1.15 'BVP';letter-spacing:-0.03em}
.h-q{position:absolute;left:0;right:0;top:1040px;text-align:center;font:700 48px/1.2 'BVP';color:var(--mut)}
.h-q b{font-weight:700}
.b-repo{left:54px;top:500px;width:972px}
.zm{position:relative;transform-origin:940px 84px}
.ring{position:absolute;left:853px;top:62px;width:104px;height:46px;border:4px solid var(--brand);border-radius:12px;background:rgba(111,0,255,.12)}
.starbox{position:absolute;left:84px;top:960px;display:flex;align-items:center;gap:20px}
.starbox svg{width:100px;height:100px}
.sn{font:800 136px/1 'BVP';letter-spacing:-0.05em;color:#fff}
.star-l{position:absolute;left:90px;top:1110px;font:700 30px/1 'BVP';color:var(--mut)}
.s-repo{left:90px;top:1166px}
.t-gh2{font-family:'JBM';font-weight:800;letter-spacing:-0.03em}
.ol{position:absolute;left:54px;width:250px;height:${ORG.pitch}px;font:700 28px/${ORG.pitch}px 'BVP';color:var(--tx);white-space:nowrap}
.ol i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:12px;vertical-align:1px}
.oc{position:absolute;height:${ORG.pitch}px;font:800 28px/${ORG.pitch}px 'BVP';color:var(--tx);transform-origin:0 50%}
`,
  html: () => `<div id="root" data-composition-id="sA" data-width="1080" data-height="1920">
        <div class="world">
          <div class="hook">
            <div class="h-num h-out">283</div>
            <div class="h-num h-fill">283</div>
            <div class="h-l1">chuyên gia AI</div>
            <div class="h-q">Bạn xếp họ <b class="kbox">vào đâu?</b></div>
          </div>
          <div class="gh">
            <div class="kick k-gh"><span>HỒ SƠ CÔNG KHAI · GITHUB</span><i></i></div>
            <div class="ttl t-gh1">Hồ sơ <em>có sẵn</em></div>
            <div class="ttl t-gh2" style="opacity:0">agency-agents</div>
            <div class="brw b-repo"><div class="brw-h"><i></i><i></i><i></i><span>github.com/msitarzewski/agency-agents</span></div><div class="zm"><img src="assets/img/repo.jpg" /><div class="ring" style="opacity:0"></div></div></div>
            <div class="starbox" style="opacity:0">${STAR}<span class="sn">0</span></div>
            <div class="star-l" style="opacity:0">lượt gắn sao · 29/10/2026</div>
            <div class="src s-repo">Ảnh chụp trang GitHub · 29/10/2026</div>
          </div>
          <div class="org">
            <div class="kick k-org"><span>01 · SƠ ĐỒ TỔ CHỨC</span><i></i></div>
            <div class="ttl t-org">18 phòng ban · <em>283</em> người</div>
            <div class="sub s-org">Mỗi vạch màu là một hồ sơ agent</div>
${rows.map((r) => `            <div class="ol" style="top:${r.top}px"><i style="background:${r.c}"></i>${r.vi}</div>
            <div class="oc" style="top:${r.top}px;left:${ORG.cellX + r.n * ORG.cellP + 10}px">${r.n}</div>`).join('\n')}
          </div>
        </div>
      </div>`,
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    // hook: the number is there from frame 0 as an outline and fills while it is read
    tl.fromTo($('.h-out'), { scale: 0.92 }, { scale: 1, duration: 3.6, ease: 'power1.out' }, 0);
    tl.fromTo($('.h-fill'), { clipPath: 'inset(0% 100% 0% 0%)', scale: 0.92 }, { clipPath: 'inset(0% 0% 0% 0%)', scale: 0.97, duration: B(1, 0.6) - B(1, 0.24), ease: 'power1.inOut' }, B(1, 0.24));
    tl.to($('.h-fill'), { scale: 1, duration: 3.6 - B(1, 0.6), ease: 'power1.out' }, B(1, 0.6));
    H.rise('.h-l1', B(1, 0.55), 70);
    H.blur('.h-q', B(1, 0.7)); H.hl('.h-q b', B(1, 0.7) + 0.15);
    tl.to($('.hook'), { y: -140, scale: 0.7, opacity: 0, filter: 'blur(14px)', duration: 0.35, ease: 'power2.in' }, B(2, 0) + 0.05);
    // GitHub page
    H.blur('.k-gh', B(2, 0.1)); H.words('.t-gh1', B(2, 0.12)); H.hl('.t-gh1 em', B(2, 0.12) + 0.3);
    H.rise('.b-repo', B(2, 0.2), 140); H.blur('.s-repo', B(2, 0.5));
    H.out('.t-gh1', B(3, 0) - 0.12, 0.18);
    tl.fromTo($('.t-gh2'), { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.35, ease: 'expo.out', immediateRender: false }, B(3, 0));
    tl.fromTo($('.ring'), { scale: 1.7, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'power3.out', immediateRender: false }, B(3, 0.38));
    tl.fromTo($('.starbox'), { opacity: 0, scale: 0.7, transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.8)', immediateRender: false }, B(3, 0.4));
    H.count('.sn', 0, D.stars, B(3, 0.42), 1.5, H.thou, 'expo.out');
    tl.fromTo($('.star-l'), { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, B(3, 0.5));
    tl.fromTo($('.zm'), { scale: 1 }, { scale: 1.6, duration: 0.9, ease: 'power3.inOut', immediateRender: false }, B(3, 0.2));
    H.out('.gh', D.fly.t0 - 0.05, 0.35);
    // org chart: labels arrive with their row of cards, counts when the last card lands
    tl.set($('.org'), { opacity: 0 }, 0); tl.set($('.org'), { opacity: 1 }, B(4, 0) - 0.1);
    tl.set([...$$('.ol'), ...$$('.oc')], { opacity: 0 }, 0);
    H.blur('.k-org', B(4, 0)); H.words('.t-org', B(4, 0.05)); H.hl('.t-org em', B(4, 0.05) + 0.4); H.blur('.s-org', B(4, 0.45));
    const ol = $$('.ol'), oc = $$('.oc');
    ol.forEach((el, i) => tl.fromTo(el, { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power2.out', immediateRender: false }, D.fly.t0 + 0.35 + i * D.fly.row));
    oc.forEach((el, i) => tl.fromTo(el, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)', immediateRender: false }, D.fly.t0 + i * D.fly.row + (D.divs[i] - 1) * D.fly.cell + D.fly.dur - 0.08));
    // focus: same events as the 3D cards
    D.focus.forEach(([te, rs]) => ol.forEach((el, i) => tl.to([el, oc[i]], { opacity: !rs || rs.includes(i) ? 1 : 0.26, duration: 0.3 }, te)));
    D.emph.forEach(([te, i, on]) => tl.to(oc[i], { scale: on ? 1.5 : 1, color: on ? '#C9A7FF' : '#FFFFFF', duration: 0.3, ease: on ? 'back.out(2)' : 'power2.out' }, te));
    tl.to(ol[D.pickRow], { color: '#C9A7FF', duration: 0.2 }, D.pick - 0.3);
    H.out('.org', D.pick + 0.15, 0.45);
  },
  sfx: (D) => {
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    return [[0, 'whoosh-cinematic', 0.32], [B(1, 0.24), 'impact-bass-1', 0.5], [B(1, 0.55), 'pop', 0.3],
      [B(2, 0) - 0.2, 'whoosh', 0.4], [B(2, 0.15), 'click', 0.35], [B(3, 0.38), 'ping', 0.35], [B(3, 0.42) + 1.5, 'chime', 0.22],
      [D.fly.t0, 'whoosh-cinematic', 0.4], [D.fly.t0 + 1.8, 'sparkle', 0.3],
      ...D.emph.filter((e) => e[2]).map((e) => [e[0], 'pop', 0.35]), [D.pick, 'whoosh', 0.45]];
  },
};

// ───────────── B · one CV: the real file, then what is in it
const SEG = [[2, 'Mở đầu'], [18, 'Khai thác'], [6, 'Giới thiệu'], [4, 'Bước tiếp']];
const BAR_W = 820;
export const sB = {
  id: 'sB', k: 7,
  css: `
.f-coach{left:54px;top:480px;width:972px}
.hl{position:absolute;border:4px solid var(--brand);border-radius:12px;background:rgba(111,0,255,.10)}
.s-file{font-family:'JBM';font-size:28px}
.cv{left:90px;top:500px;width:900px;height:680px}
.av{position:absolute;left:40px;top:40px;width:112px;height:112px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#2E3358,#161A33);border:2px solid rgba(201,167,255,.55);
  display:flex;align-items:center;justify-content:center;font-size:56px}
.cv-n{position:absolute;left:180px;top:48px;font:800 54px/1 'BVP';letter-spacing:-0.03em;white-space:nowrap}
.cv-d{position:absolute;left:182px;top:116px;font:700 28px/1 'BVP';letter-spacing:.06em;color:#10B981;white-space:nowrap}
.cv-l{position:absolute;left:40px;font:700 28px/1 'BVP';color:var(--mut);white-space:nowrap}
.m3{top:244px;left:40px} .m3:nth-of-type(2){left:0}
.bar{position:absolute;left:40px;top:390px;width:${BAR_W}px;height:60px;border-radius:14px;overflow:hidden;display:flex;background:rgba(255,255,255,.05)}
.sg{height:100%;display:flex;align-items:center;justify-content:center;font:800 28px/1 'BVP';color:#fff;border-right:3px solid #1B1E38;transform-origin:0 50%}
.sg:last-child{border-right:0}
.sgn{position:absolute;top:466px;font:700 28px/1 'BVP';color:var(--tx);white-space:nowrap}
.call{position:absolute;left:40px;top:540px;font:700 32px/1.25 'BVP';color:var(--on-dark);white-space:nowrap}
.call-s{position:absolute;left:40px;top:600px;font:600 28px/1 'BVP';color:var(--dim);white-space:nowrap}
.brk{position:absolute;top:516px;height:14px;border:3px solid var(--on-dark);border-top:0;border-radius:0 0 8px 8px}
.wall{position:absolute;left:81px;top:500px;width:918px;height:722px;display:grid;grid-template-columns:repeat(21,38px);grid-auto-rows:46px;gap:6px}
.wc{border-radius:6px;box-shadow:inset 0 2px 0 rgba(255,255,255,.25)}
.wall-n{position:absolute;left:190px;right:190px;top:700px;height:330px;border-radius:40px;background:rgba(19,22,40,.92);box-shadow:0 30px 80px 10px rgba(10,12,26,.8);
  text-align:center;padding-top:34px}
.wall-n b{display:block;font:800 200px/1 'BVP';letter-spacing:-0.06em;color:#fff}
.wall-n span{display:block;margin-top:14px;font:700 44px/1.1 'BVP';color:var(--tx)}
`,
  html: () => {
    let x = 40;
    const segs = SEG.map(([m, n], i) => { const w = (m / 30) * BAR_W; const s = { m, n, w, x }; x += w; return s; });
    const nameX = (s, i) => (i === 0 ? s.x : s.x + s.w / 2);
    let cells = '';
    DIVS.forEach((d) => { for (let j = 0; j < d.n; j++) cells += `<div class="wc" style="background:${d.c}"></div>`; });
    return `<div id="root" data-composition-id="sB" data-width="1080" data-height="1920">
        <div class="world">
          <div class="kick"><span>02 · ĐỌC MỘT HỒ SƠ</span><i></i></div>
          <div class="ttl">Phòng <em>bán hàng</em></div>
          <div class="sub s-file">sales/sales-discovery-coach.md</div>
          <div class="brw f-coach" style="opacity:0"><div class="brw-h"><i></i><i></i><i></i><span>github.com/…/sales/sales-discovery-coach.md</span></div><img src="assets/img/coach.jpg" /></div>
          <div class="hl hl1" style="left:${D_HL.l}px;top:${D_HL.t1}px;width:${D_HL.w}px;height:${D_HL.h}px;opacity:0"></div>
          <div class="hl hl2" style="left:${D_HL.l}px;top:${D_HL.t2}px;width:${D_HL.w}px;height:${D_HL.h}px;opacity:0"></div>
          <div class="card cv" style="opacity:0"><div class="shine"></div>
            <div class="av">🔍</div>
            <div class="cv-n">Discovery Coach</div>
            <div class="cv-d">● PHÒNG BÁN HÀNG</div>
            <div class="cv-l" style="top:196px">3 phương pháp hỏi khách</div>
            <div class="chip dark m3a" style="left:40px;top:240px">SPIN Selling</div>
            <div class="chip dark m3b" style="left:262px;top:240px">Gap Selling</div>
            <div class="chip dark m3c" style="left:476px;top:240px">Sandler Pain Funnel</div>
            <div class="cv-l" style="top:346px">Một cuộc gọi 30 phút</div>
            <div class="bar">${segs.map((s, i) => `<div class="sg sg${i}" style="width:${s.w.toFixed(1)}px;background:${i === 1 ? '#6F00FF' : '#3A3F5C'}">${s.m}'</div>`).join('')}</div>
            ${segs.map((s, i) => `<div class="sgn sgn${i}" style="left:${nameX(s, i).toFixed(1)}px;${i === 0 ? '' : 'transform:translateX(-50%)'}">${s.n}</div>`).join('')}
            <div class="brk" style="left:${(segs[1].x + 20).toFixed(1)}px;width:${(segs[1].w - 40).toFixed(1)}px;opacity:0"></div>
            <div class="call" style="opacity:0">60–70% thời gian: hỏi hiện trạng &amp; nỗi đau</div>
            <div class="call-s" style="opacity:0">trích tệp gốc · Discovery Phase</div>
          </div>
          <div class="wall">${cells}</div>
          <div class="wall-n" style="opacity:0"><b>283</b><span>hồ sơ, bộ nào cũng kỹ</span></div>
        </div>
      </div>`;
  },
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    H.enter(D); H.hl('.ttl em', 0.35);
    // the 3D card lands exactly on the frame, then the frame takes over
    tl.fromTo($('.f-coach'), { opacity: 0 }, { opacity: 1, duration: 0.18, immediateRender: false }, D.land);
    tl.fromTo($('.hl1'), { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power3.out', immediateRender: false }, D.land + 0.35);
    tl.fromTo($('.hl2'), { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power3.out', immediateRender: false }, B(7, 0.68));
    // the CV card rises over the dimmed file
    tl.to($$('.hl'), { opacity: 0, duration: 0.2 }, B(8, 0) - 0.25);
    tl.to($('.f-coach'), { opacity: 0.16, scale: 0.92, filter: 'blur(4px)', duration: 0.45, ease: 'power2.inOut' }, B(8, 0) - 0.25);
    H.rise('.cv', B(8, 0) - 0.15, 120);
    tl.fromTo($('.cv .shine'), { x: -300 }, { x: 1200, duration: 1.1, ease: 'power2.inOut' }, B(8, 0.1));
    H.pop(['.m3a', '.m3b', '.m3c'], B(8, 0.35), 0.16);
    // 30-minute call: bar grows segment by segment, names under it
    tl.set($$('.sg'), { scaleX: 0 }, 0); tl.set($$('.sgn'), { opacity: 0 }, 0);
    $$('.sg').forEach((el, i) => tl.to(el, { scaleX: 1, duration: 0.32, ease: 'expo.out' }, B(9, 0.35) + i * 0.16));
    $$('.sgn').forEach((el, i) => tl.to(el, { opacity: 1, duration: 0.2 }, B(9, 0.35) + i * 0.16 + 0.12));
    // the long middle: others dim, bracket + callout
    tl.to([$('.sg0'), $('.sg2'), $('.sg3'), $('.sgn0'), $('.sgn2'), $('.sgn3')], { opacity: 0.3, duration: 0.3 }, B(10, 0.05));
    tl.fromTo($('.brk'), { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.3, ease: 'power2.out', immediateRender: false }, B(10, 0.3));
    tl.fromTo($('.call'), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out', immediateRender: false }, B(10, 0.35));
    tl.fromTo($('.call-s'), { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, B(10, 0.6));
    // 283 CVs: the card shrinks into a wall of every agent
    tl.to([$('.cv'), $('.f-coach')], { scale: 0.2, opacity: 0, filter: 'blur(8px)', duration: 0.45, ease: 'power3.in' }, B(11, 0) - 0.25);
    const wc = $$('.wc'); tl.set(wc, { opacity: 0, scale: 0.3 }, 0);
    wc.forEach((el, i) => tl.to(el, { opacity: 1, scale: 1, duration: 0.25, ease: 'back.out(2)' }, B(11, 0) + ((i * 37) % 283) / 283 * 0.9));
    tl.fromTo($('.wall-n'), { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.6)', immediateRender: false }, B(11, 0.15));
    H.leave(D);
  },
  sfx: (D) => {
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    return [[D.land, 'click', 0.4], [D.land + 0.35, 'pen-short', 0.3], [B(7, 0.68), 'pen-short', 0.3], [B(8, 0) - 0.15, 'whoosh', 0.35],
      [B(8, 0.35), 'pop', 0.3], [B(8, 0.35) + 0.16, 'pop', 0.3], [B(8, 0.35) + 0.32, 'pop', 0.3],
      [B(9, 0.35), 'pen', 0.3], [B(10, 0.05), 'ping', 0.32], [B(11, 0), 'sparkle', 0.35], [B(11, 0.15), 'impact-bass-2', 0.35]];
  },
};
// highlight boxes on the screenshot (frame left 54, top 480; image 972 wide under a 54 px bar) — measured on the snapshot
const D_HL = { l: 80, w: 924, h: 44, t1: 585, t2: 765 };

// ───────────── C · a project: landing page in one day, four agents
const COLS = [54, 382, 710]; // 316 wide, 12 gap
const COL_W = 316;
export const sC = {
  id: 'sC', k: 12,
  css: `
.s-ex{font-size:28px}
.col-h{position:absolute;top:500px;width:${COL_W}px;text-align:center;font:700 28px/1 'BVP';letter-spacing:.1em;color:var(--mut)}
.col-g{position:absolute;top:545px;width:2px;height:380px;background:repeating-linear-gradient(180deg,rgba(255,255,255,.18) 0 8px,transparent 8px 16px)}
.sun{position:absolute;left:0;top:0;width:28px;height:28px;border-radius:50%;background:var(--on-dark)}
.gb{position:absolute;height:66px;width:${COL_W}px;border-radius:16px;background:var(--brand);display:flex;align-items:center;gap:12px;padding:0 18px;
  font:700 28px/1 'BVP';color:#fff;white-space:nowrap;transform-origin:0 50%}
.gb .e{font-size:34px}
.gn{position:absolute;font:700 28px/66px 'BVP';color:var(--mut);white-space:nowrap}
.par{position:absolute;left:640px;top:566px;height:144px;width:30px;border:3px solid var(--on-dark);border-left:0;border-radius:0 12px 12px 0}
.par-t{position:absolute;left:686px;top:618px;font:700 28px/1 'BVP';color:var(--on-dark);white-space:nowrap}
.lp{left:54px;top:950px;width:972px;height:300px}
.f-land{left:54px;top:520px;width:972px}
.hl{position:absolute;border:4px solid var(--brand);border-radius:12px;background:rgba(111,0,255,.10)}
.hl-land{left:86px;top:858px;width:528px;height:218px}
.lp-b{position:absolute;left:0;right:0;top:54px;bottom:0;padding:22px 30px}
.lp-h{font:800 40px/1.15 'BVP';color:var(--tx);white-space:nowrap}
.lp-s{margin-top:10px;font:600 28px/1.2 'BVP';color:var(--mut);white-space:nowrap}
.lp-btn{position:absolute;left:30px;top:140px;width:220px;height:56px;border-radius:14px;border:3px dashed rgba(255,255,255,.35);font:700 28px/50px 'BVP';text-align:center;color:var(--mut)}
.lp-f{position:absolute;top:140px;width:150px;height:84px;border-radius:12px;border:3px dashed rgba(255,255,255,.3)}
.lp-chart{position:absolute;left:770px;top:90px;width:170px;height:130px}
.lp-chart path{fill:none;stroke:var(--on-dark);stroke-width:6;stroke-linecap:round;stroke-linejoin:round}
.lp-ct{position:absolute;left:712px;top:226px;font:700 28px/1 'BVP';color:var(--on-dark);white-space:nowrap}
`,
  html: () => `<div id="root" data-composition-id="sC" data-width="1080" data-height="1920">
        <div class="world">
          <div class="kick"><span>03 · GIAO MỘT DỰ ÁN</span><i></i></div>
          <div class="ttl">Trang bán hàng · <em>1 ngày</em></div>
          <div class="sub s-ex">4 người · theo examples/workflow-landing-page.md</div>
          <div class="brw f-land" style="opacity:0"><div class="brw-h"><i></i><i></i><i></i><span>github.com/…/examples/workflow-landing-page.md</span></div><img src="assets/img/landing.jpg" /></div>
          <div class="hl hl-land" style="opacity:0"></div>
          ${['SÁNG', 'TRƯA', 'CHIỀU'].map((t, i) => `<div class="col-h ch${i}" style="left:${COLS[i]}px">${t}</div>`).join('')}
          <div class="col-g" style="left:${COLS[1] - 7}px"></div><div class="col-g" style="left:${COLS[2] - 7}px"></div>
          <div class="sun"></div>
          ${TEAM.map((a, i) => {
            const top = 566 + i * 78 + (i >= 2 ? 0 : 0);
            const x = COLS[a.when];
            const nameLeft = a.when === 2 ? `right:${1080 - x + 20}px;text-align:right` : `left:${x + COL_W + 20}px`;
            return `<div class="gb g${i}" style="left:${x}px;top:${top}px"><span class="e">${a.e}</span>${a.vi}</div>
          <div class="gn n${i}" style="${nameLeft};top:${top}px">${a.n}</div>`;
          }).join('\n          ')}
          <div class="par" style="opacity:0"></div><div class="par-t" style="opacity:0">song song</div>
          <div class="brw lp"><div class="brw-h"><i></i><i></i><i></i><span>flowsync.example · trang bán hàng</span></div>
            <div class="lp-b">
              <div class="lp-h">FlowSync</div>
              <div class="lp-s">Nối hai công cụ SaaS trong 5 phút</div>
              <div class="lp-btn">Dùng thử</div>
              <div class="lp-f" style="left:290px"></div><div class="lp-f" style="left:460px"></div><div class="lp-f" style="left:630px;width:100px"></div>
              <svg class="lp-chart" viewBox="0 0 170 130"><path d="M6 118 L48 96 L84 102 L122 58 L164 14" /></svg>
              <div class="lp-ct">chuyển đổi ↑ · minh hoạ</div>
            </div>
          </div>
        </div>
      </div>`,
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    H.enter(D); H.hl('.ttl em', 0.35);
    H.rise('.f-land', B(12, 0) - 0.3, 100);
    tl.fromTo($('.hl-land'), { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power3.out', immediateRender: false }, B(12, 0.3));
    tl.to([$('.f-land'), $('.hl-land')], { opacity: 0, scale: 0.94, filter: 'blur(8px)', duration: 0.3, ease: 'power2.in' }, B(12, 0.62));
    H.blur(['.col-h', '.col-g'], B(12, 0.66), 0.06);
    // the sun crosses the day: morning → noon → afternoon
    const sx = [196, 540, 868], arc = (x) => 532 - 30 * Math.sin(Math.PI * (x - 150) / 780);
    tl.set($('.sun'), { x: sx[0] - 14, y: arc(sx[0]) - 14, opacity: 0 }, 0);
    tl.to($('.sun'), { opacity: 1, duration: 0.3 }, B(13, 0));
    const half = (B(14, 1) - B(13, 0.2)) / 2;
    tl.to($('.sun'), { x: sx[2] - 14, duration: 2 * half, ease: 'none' }, B(13, 0.2));
    tl.to($('.sun'), { y: arc(540) - 14, duration: half, ease: 'sine.out' }, B(13, 0.2));
    tl.to($('.sun'), { y: arc(sx[2]) - 14, duration: half, ease: 'sine.in' }, B(13, 0.2) + half);
    // bars: four people, placed in time
    const bars = $$('.gb'), names = $$('.gn');
    tl.set(bars, { scaleX: 0 }, 0); tl.set(names, { opacity: 0 }, 0);
    const when = [B(12, 0.7), B(12, 0.78), B(12, 0.86), B(12, 0.94)];
    bars.forEach((b, i) => { tl.to(b, { scaleX: 1, duration: 0.35, ease: 'expo.out' }, when[i]); tl.to(names[i], { opacity: 1, duration: 0.25 }, when[i] + 0.15); });
    // morning: the two run side by side
    tl.to([bars[2], bars[3], names[2], names[3]], { opacity: 0.3, duration: 0.25 }, B(13, 0));
    tl.to([$('.ch1'), $('.ch2')], { opacity: 0.35, duration: 0.25 }, B(13, 0));
    tl.to($('.ch0'), { color: '#C9A7FF', duration: 0.25 }, B(13, 0));
    tl.fromTo($('.par'), { opacity: 0, scaleY: 0 }, { opacity: 1, scaleY: 1, duration: 0.3, ease: 'power2.out', immediateRender: false }, B(13, 0.55));
    tl.fromTo($('.par-t'), { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.25, immediateRender: false }, B(13, 0.62));
    // noon builds, afternoon optimises
    tl.to([bars[0], bars[1], names[0], names[1], $('.par'), $('.par-t')], { opacity: 0.3, duration: 0.25 }, B(14, 0));
    tl.to([bars[2], names[2], $('.ch1')], { opacity: 1, duration: 0.25 }, B(14, 0));
    tl.to($('.ch1'), { color: '#C9A7FF', duration: 0.25 }, B(14, 0)); tl.to($('.ch0'), { color: '#C6C8D2', opacity: 0.35, duration: 0.25 }, B(14, 0));
    tl.to([bars[3], names[3], $('.ch2')], { opacity: 1, duration: 0.25 }, B(14, 0.45));
    tl.to($('.ch2'), { color: '#C9A7FF', duration: 0.25 }, B(14, 0.45)); tl.to($('.ch1'), { color: '#C6C8D2', opacity: 0.35, duration: 0.25 }, B(14, 0.45));
    // the page itself: copy and wireframe in the morning, built at noon, the curve in the afternoon
    H.rise('.lp', B(12, 0.8), 80);
    tl.set([$('.lp-h'), $('.lp-s'), $('.lp-btn'), ...$$('.lp-f'), $('.lp-ct')], { opacity: 0 }, 0);
    H.wipe('.lp-h', B(13, 0.15), 0, 0.5); H.wipe('.lp-s', B(13, 0.3), 0, 0.5);
    tl.to([$('.lp-h'), $('.lp-s')], { opacity: 1, duration: 0.01 }, B(13, 0.15));
    H.pop(['.lp-btn', ...$$('.lp-f')], B(13, 0.55), 0.08);
    tl.to($('.lp-btn'), { backgroundColor: '#6F00FF', borderColor: '#6F00FF', borderStyle: 'solid', color: '#FFFFFF', duration: 0.3 }, B(14, 0.05));
    tl.to($$('.lp-f'), { backgroundColor: 'rgba(201,167,255,.16)', borderColor: 'rgba(201,167,255,.6)', borderStyle: 'solid', duration: 0.3, stagger: 0.08 }, B(14, 0.1));
    H.draw('.lp-chart path', B(14, 0.5), 0.6);
    tl.fromTo($('.lp-ct'), { opacity: 0 }, { opacity: 1, duration: 0.25, immediateRender: false }, B(14, 0.7));
    H.leave(D);
  },
  sfx: (D) => {
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    return [[0.05, 'whoosh', 0.4], [B(12, 0.3), 'pen-short', 0.3], [B(12, 0.7), 'pop', 0.28], [B(12, 0.78), 'pop', 0.28], [B(12, 0.86), 'pop', 0.28], [B(12, 0.94), 'pop', 0.28],
      [B(13, 0.15), 'typing', 0.25, 0.9], [B(13, 0.55), 'pen-short', 0.3], [B(14, 0.05), 'click', 0.35], [B(14, 0.5), 'pen', 0.28], [B(14, 0.7), 'sparkle', 0.3]];
  },
};

// ───────────── D · day one: one command in Claude Code, then 16 other tools
export const sD = {
  id: 'sD', k: 15,
  css: `
.cc-logo{position:absolute;left:910px;top:340px;width:96px;height:96px}
.f-rd{left:54px;top:500px;width:972px}
.hl{position:absolute;border:4px solid var(--brand);border-radius:12px;background:rgba(111,0,255,.10)}
.hl-rd{left:100px;top:1012px;width:460px;height:48px}
.term{left:54px;top:500px;width:972px;height:330px}
.term .tb{padding:22px 30px}
.chat{left:54px;top:870px;width:972px;height:340px}
.chat .tb{padding:24px 30px}
.ask{font:600 32px/1.4 'BVP';color:var(--tx);white-space:normal}
.ask b{color:var(--on-dark);font-weight:700}
.ask i{font-style:normal;color:var(--dim);font-family:'JBM'}
.got{left:30px;top:200px}
.ex{right:24px;top:8px}
.grid{position:absolute;left:54px;top:520px;width:972px;height:692px;display:grid;grid-template-columns:repeat(4,228px);grid-auto-rows:158px;gap:20px}
.tile{position:relative;border-radius:22px;background:linear-gradient(165deg,rgba(36,40,68,.95),rgba(24,27,50,.97));border:1.5px solid rgba(255,255,255,.1)}
.tile img{position:absolute;left:78px;top:24px;width:72px;height:72px;object-fit:contain}
.tile img.mono{filter:brightness(0) invert(1)}
.tile span{position:absolute;left:0;right:0;top:110px;text-align:center;font:700 28px/1 'BVP';color:var(--tx);white-space:nowrap}
.tile.txt span{top:62px;font-size:30px;font-weight:700;color:var(--mut)}
.t-cc{opacity:0}
`,
  html: () => `<div id="root" data-composition-id="sD" data-width="1080" data-height="1920">
        <div class="world">
          <div class="kick"><span>04 · NGÀY ĐẦU ĐI LÀM</span><i></i></div>
          <div class="ttl t1">Claude Code: <em>1 lệnh</em></div>
          <div class="ttl t2" style="opacity:0">Đổi công cụ? <em>+16</em></div>
          <img class="cc-logo" src="assets/img/logos/claude-code-color.svg" />
          <div class="sub s1">Lệnh lấy từ README của kho mã</div>
          <div class="sub s2" style="opacity:0">Theo tools.json · 17 công cụ, kể cả Claude Code</div>
          <div class="brw f-rd" style="opacity:0"><div class="brw-h"><i></i><i></i><i></i><span>github.com/msitarzewski/agency-agents · README</span></div><img src="assets/img/readme-cai.jpg" /></div>
          <div class="hl hl-rd" style="opacity:0"></div>
          <div class="pane term"><div class="pane-h"><i></i><i></i><i></i><span>~/agency-agents — zsh</span></div>
            <div class="tb">
              <div class="ln"><span class="k">$</span> <span class="cmd">./scripts/install.sh --tool claude-code</span></div>
              <div class="ln o1"><span class="c">→</span> <span class="p">~/.claude/agents/</span></div>
              <div class="ln o2"><span class="k">✓</span> <span class="cnt">0</span><span class="c">/283 agent</span></div>
              <div class="ln o3"><span class="k">Cả đội đã vào chỗ</span></div>
            </div>
          </div>
          <div class="pane chat"><div class="pane-h"><i></i><i></i><i></i><span>Claude Code</span></div>
            <div class="tb"><div class="ask"><i>&gt;</i> <span class="q">Dùng <b>Discovery Coach</b> soạn bộ câu hỏi cho cuộc gọi khách ngày mai</span></div></div>
            <div class="chip solid got">🔍 Discovery Coach vào cuộc</div>
            <div class="illu ex">ví dụ</div>
          </div>
          <div class="grid">
${TOOLS.map((t, i) => `            <div class="tile${t.logo ? '' : ' txt'} tl${i}">${t.logo ? `<img class="${t.mono ? 'mono' : ''}" src="assets/img/logos/${t.logo}" />` : ''}<span>${t.n}</span></div>`).join('\n')}
          </div>
        </div>
      </div>`,
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    H.enter(D); H.hl('.t1 em', 0.35);
    H.pop('.cc-logo', B(15, 0.3));
    H.rise('.f-rd', 0.05, 100);
    tl.fromTo($('.hl-rd'), { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power3.out', immediateRender: false }, B(15, 0.1));
    tl.to([$('.f-rd'), $('.hl-rd')], { opacity: 0.14, filter: 'blur(3px)', duration: 0.4, ease: 'power2.inOut' }, B(15, 0.42));
    H.rise('.term', B(15, 0.42), 80);
    const tEnd = H.type('.cmd', B(15, 0.5), 30);
    tl.set([$('.o1'), $('.o2'), $('.o3')], { opacity: 0 }, 0);
    H.on('.o1', tEnd + 0.1); H.on('.o2', tEnd + 0.3);
    H.count('.cnt', 0, 283, tEnd + 0.3, 0.9, null, 'power1.inOut');
    H.blur('.o3', tEnd + 1.25);
    // a task by name
    H.rise('.chat', B(16, 0) - 0.1, 80);
    H.words('.q', B(16, 0.1), 0.06);
    H.pop('.got', B(16, 0.72));
    H.blur('.ex', B(16, 0.3));
    // the same team in 16 other tools
    tl.to([$('.term'), $('.chat'), $('.s1'), $('.t1'), $('.cc-logo'), $('.f-rd'), $('.hl-rd')], { opacity: 0, y: -40, filter: 'blur(8px)', duration: 0.35, ease: 'power2.in' }, B(17, 0) - 0.2);
    tl.fromTo($('.t2'), { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.35, ease: 'expo.out', immediateRender: false }, B(17, 0.05));
    H.hl('.t2 em', B(17, 0.05) + 0.3);
    tl.fromTo($('.s2'), { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, B(17, 0.2));
    const tiles = $$('.tile');
    tl.set(tiles, { opacity: 0 }, 0);
    tiles.forEach((el, i) => tl.fromTo(el, { opacity: 0, scale: 0.6, y: 30 }, { opacity: 1, scale: 1, y: 0, duration: 0.35, ease: 'back.out(1.7)', immediateRender: false }, B(17, 0.36) + i * 0.045));
    const hot = { borderColor: '#6F00FF', boxShadow: '0 0 0 3px #6F00FF', scale: 1.08, duration: 0.25, ease: 'back.out(2)' };
    tl.to($('.tl4'), hot, B(17, 0.6));
    tl.to($('.tl1'), hot, B(17, 0.72));
    H.leave(D);
  },
  sfx: (D) => {
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    return [[0.05, 'whoosh', 0.4], [B(15, 0.3), 'pop', 0.3], [B(15, 0.1), 'pen-short', 0.3], [B(15, 0.5), 'typing', 0.3, 1.4], [B(15, 0.5) + 1.7, 'ping', 0.3],
      [B(16, 0.1), 'typing', 0.22, 1.3], [B(16, 0.72), 'notification', 0.25], [B(17, 0) - 0.2, 'whoosh', 0.35],
      ...[0, 4, 8, 12].map((i) => [B(17, 0.36) + i * 0.045, 'pop', 0.22]), [B(17, 0.6), 'click', 0.35], [B(17, 0.72), 'click', 0.35]];
  },
};

// ───────────── E · HR app, then the contract (MIT)
export const sE = {
  id: 'sE', k: 18,
  css: `
.app{left:130px;top:500px;width:820px;height:690px}
.app .im{position:absolute;left:0;top:54px;width:820px}
.os{top:1218px}
.doc{left:90px;top:500px;width:900px;height:720px}
.doc-h{position:absolute;left:44px;top:40px;font:700 30px/1 'BVP';letter-spacing:.1em;color:var(--on-dark)}
.doc-p{position:absolute;left:44px;top:96px;font:700 30px/1.3 'BVP';color:var(--tx);white-space:nowrap}
.doc-p span{color:var(--mut);font-weight:600}
.lic{position:absolute;left:44px;top:170px;width:812px;border-radius:16px;overflow:hidden;border:1.5px solid rgba(255,255,255,.12)}
.lic img{display:block;width:100%}
.ok{position:absolute;font:700 30px/1.15 'BVP';color:var(--tx);white-space:nowrap}
.ok b{color:var(--on-dark);margin-right:10px}
.ok.note{color:var(--mut);font-weight:700}
.st-mit{right:60px;top:40px;font-size:72px}
.e2{opacity:0}
`,
  html: () => `<div id="root" data-composition-id="sE" data-width="1080" data-height="1920">
        <div class="world">
          <div class="e1">
            <div class="kick"><span>05 · PHÒNG NHÂN SỰ</span><i></i></div>
            <div class="ttl">Ứng dụng <em>Agency Agents</em></div>
            <div class="sub">Ảnh chụp agencyagents.app · 29/10/2026</div>
            <div class="brw app"><div class="brw-h"><i></i><i></i><i></i><span>agencyagents.app</span></div><img class="im" src="assets/img/app.jpg" /></div>
            ${['macOS', 'Linux', 'Windows'].map((t, i) => `<div class="chip dark os os${i}" style="left:${[150, 330, 500][i]}px">${t}</div>`).join('')}
            <div class="chip solid os os3" style="left:720px">Tự cập nhật</div>
          </div>
          <div class="e2">
            <div class="kick"><span>06 · HỢP ĐỒNG</span><i></i></div>
            <div class="ttl">Giấy phép <em>MIT</em></div>
            <div class="sub">Tệp LICENSE của kho mã · ảnh chụp 29/10/2026</div>
            <div class="card doc"><div class="shine"></div>
              <div class="doc-h">HỢP ĐỒNG LAO ĐỘNG</div>
              <div class="doc-p">Bên A <span>công ty bạn</span> · Bên B <span>283 agent</span></div>
              <div class="lic"><img src="assets/img/license.jpg" /></div>
              <div class="ok ok0" style="left:44px;top:500px"><b>✓</b>Không tốn đồng nào</div>
              <div class="ok ok1" style="left:470px;top:500px"><b>✓</b>Dùng cho công ty</div>
              <div class="ok ok2" style="left:44px;top:566px"><b>✓</b>Sửa tuỳ ý</div>
              <div class="ok note ok3" style="left:470px;top:566px"><b>·</b>Giữ dòng bản quyền</div>
              <div class="stamp st-mit" style="opacity:0">MIT</div>
            </div>
          </div>
        </div>
      </div>`,
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    H.enter(D); H.hl('.e1 .ttl em', 0.35);
    H.rise('.app', B(18, 0) - 0.2, 100);
    tl.fromTo($('.app .im'), { y: 0 }, { y: -320, duration: B(18, 1) - B(18, 0.3), ease: 'power1.inOut' }, B(18, 0.3));
    H.pop($$('.os'), B(18, 0.55), 0.1);
    // contract
    tl.to($('.e1'), { opacity: 0, y: -40, filter: 'blur(10px)', duration: 0.35, ease: 'power2.in' }, B(19, 0) - 0.3);
    tl.fromTo($('.e2'), { opacity: 0 }, { opacity: 1, duration: 0.01, immediateRender: false }, B(19, 0) - 0.05);
    H.hl('.e2 .ttl em', B(19, 0) + 0.2);
    H.rise('.doc', B(19, 0) - 0.05, 120);
    H.stamp('.st-mit', B(19, 0.18), 8);
    tl.set($$('.ok'), { opacity: 0 }, 0);
    H.blur(['.ok0', '.ok1', '.ok2', '.ok3'], B(19, 0.42), 0.18);
    H.leave(D);
  },
  sfx: (D) => {
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    return [[0, 'whoosh', 0.4], [B(18, 0.55), 'pop', 0.25], [B(18, 0.55) + 0.2, 'pop', 0.25], [B(18, 0.55) + 0.3, 'pop', 0.3],
      [B(19, 0) - 0.25, 'whoosh', 0.35], [B(19, 0.18) + 0.28, 'impact-bass-1', 0.45], [B(19, 0.42), 'click-soft', 0.3]];
  },
};

// ───────────── F · probation
export const sF = {
  id: 'sF', k: 20,
  css: `
.pc{top:540px;width:380px;height:400px}
.pc1{left:70px} .pc2{left:630px}
.pc .av2{position:absolute;left:40px;top:40px;width:90px;height:90px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#2E3358,#161A33);border:2px solid rgba(201,167,255,.55);
  display:flex;align-items:center;justify-content:center;font-size:44px}
.skl{position:absolute;left:40px;height:20px;border-radius:10px;background:rgba(255,255,255,.12)}
.stars{position:absolute;left:40px;top:250px;font:800 46px/1 'BVP';color:var(--on-dark);letter-spacing:.06em}
.pl{position:absolute;left:0;right:0;bottom:36px;text-align:center;font:700 32px/1.15 'BVP'}
.neq{position:absolute;left:470px;top:640px;width:140px;text-align:center;font:800 150px/1 'BVP';color:#fff}
.qm{position:absolute;left:0;right:0;top:80px;text-align:center;font:800 190px/1 'BVP';color:var(--dim)}
.ck{position:absolute;left:0;right:0;top:80px;text-align:center;font:800 190px/1 'BVP';color:var(--on-dark)}
.path{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:visible;pointer-events:none}
.path line{stroke:rgba(201,167,255,.7);stroke-width:5;stroke-linecap:round;stroke-dasharray:2 14}
.nd{position:absolute;top:1010px;width:96px;height:96px;margin-left:-48px;border-radius:50%;background:var(--brand);
  display:flex;align-items:center;justify-content:center;font:800 44px/1 'BVP';color:#fff}
.ndl{position:absolute;top:1126px;width:300px;margin-left:-150px;text-align:center;font:700 30px/1.2 'BVP';color:var(--tx)}
`,
  html: () => `<div id="root" data-composition-id="sF" data-width="1080" data-height="1920">
        <div class="world">
          <div class="kick"><span>07 · THỬ VIỆC</span><i></i></div>
          <div class="ttl">Hồ sơ đẹp <em>≠</em> làm giỏi</div>
          <div class="card pc pc1"><div class="av2">🔍</div>
            <div class="skl" style="top:160px;width:260px"></div><div class="skl" style="top:196px;width:200px"></div>
            <div class="stars">★★★★★</div><div class="pl">Trên hồ sơ</div></div>
          <div class="neq">≠</div>
          <div class="card pc pc2"><div class="qm">?</div><div class="ck" style="opacity:0">✓</div><div class="pl">Làm thật</div></div>
          <svg class="path" viewBox="0 0 1080 1920"><line x1="190" y1="1058" x2="890" y2="1058" /></svg>
          ${[['1', 'Việc nhỏ', 190], ['2', 'Chấm kết quả', 540], ['3', 'Giao việc lớn', 890]].map(([n, t, x], i) => `<div class="nd nd${i}" style="left:${x}px">${n}</div><div class="ndl ndl${i}" style="left:${x}px">${t}</div>`).join('')}
        </div>
      </div>`,
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    H.enter(D); H.hl('.ttl em', 0.35);
    H.rise('.pc1', B(20, 0.1), 80);
    tl.fromTo($('.neq'), { opacity: 0, scale: 2 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power4.in' }, B(20, 0.5));
    H.rise('.pc2', B(20, 0.55), 80);
    // probation path
    tl.set([...$$('.nd'), ...$$('.ndl')], { opacity: 0 }, 0);
    H.draw('.path line', B(21, 0), B(21, 0.75) - B(21, 0), 'none');
    [0.0, 0.33, 0.66].forEach((f, i) => { H.pop('.nd' + i, B(21, f)); H.blur('.ndl' + i, B(21, f) + 0.1); });
    tl.to($('.qm'), { opacity: 0, scale: 0.6, duration: 0.2 }, B(21, 0.8));
    tl.fromTo($('.ck'), { opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)', immediateRender: false }, B(21, 0.82));
    tl.to($('.pc2'), { borderColor: '#6F00FF', boxShadow: '0 0 0 3px #6F00FF', duration: 0.3 }, B(21, 0.82));
    H.leave(D);
  },
  sfx: (D) => {
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    return [[0, 'whoosh', 0.4], [B(20, 0.5) + 0.25, 'impact-bass-2', 0.3], [B(21, 0), 'pop', 0.3], [B(21, 0.33), 'pop', 0.3], [B(21, 0.66), 'pop', 0.3], [B(21, 0.82), 'chime', 0.3]];
  },
};

// ───────────── G · call to action: comment "agents"
export const sG = {
  id: 'sG', k: 22,
  css: `
.gt{top:330px}
.gi{top:480px;width:300px;height:170px}
.gi .ic{position:absolute;left:0;right:0;top:28px;height:60px;text-align:center;font:800 48px/60px 'JBM';color:var(--on-dark)}
.gi .ic img{width:60px;height:60px;filter:brightness(0) invert(1)}
.gi span{position:absolute;left:0;right:0;top:108px;text-align:center;font:700 30px/1.1 'BVP';color:var(--tx)}
.cl{position:absolute;left:90px;top:720px;font:700 40px/1 'BVP';color:var(--mut)}
.cmt{position:absolute;left:54px;top:780px;width:972px;height:260px;border-radius:44px;background:var(--bg2);border:2px solid rgba(201,167,255,.35);box-shadow:0 30px 80px -30px rgba(5,6,16,.9)}
.cmt .ava{position:absolute;left:36px;top:80px;width:100px;height:100px;border-radius:50%;background:linear-gradient(135deg,#2A0F6B,#6F00FF)}
.kw{position:absolute;left:170px;top:30px;font:800 180px/1.1 'BVP';letter-spacing:-0.04em;color:#fff;white-space:nowrap}
.caret{display:inline-block;width:10px;height:150px;margin-left:10px;background:var(--on-dark);vertical-align:-14px}
.send{left:90px;top:1080px}
.qq{position:absolute;left:90px;right:180px;top:1180px;text-align:center;font:700 40px/1.25 'BVP';color:var(--tx)}
`,
  html: () => `<div id="root" data-composition-id="sG" data-width="1080" data-height="1920">
        <div class="world">
          <div class="ttl gt">Muốn nhận <em>link?</em></div>
          ${[['<img src="assets/img/logos/github.svg" />', 'Kho mã GitHub'], ['⬇', 'Ứng dụng'], ['&gt;_', 'Lệnh cài']].map(([ic, t], i) => `<div class="card gi gi${i}" style="left:${[54, 390, 726][i]}px"><div class="ic">${ic}</div><span>${t}</span></div>`).join('')}
          <div class="cl">Bình luận chữ</div>
          <div class="cmt"><div class="ava"></div><div class="kw"><span class="kwt kbox">agents</span><i class="caret"></i></div></div>
          <div class="chip solid send">📩 Mình gửi link qua tin nhắn</div>
          <div class="qq">Người đầu tiên bạn tuyển sẽ làm việc gì?</div>
        </div>
      </div>`,
  js: (H, D) => {
    const { tl, $, $$ } = H;
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    H.enter(D);
    H.words('.gt', B(22, 0), 0.08); H.hl('.gt em', B(22, 0) + 0.3);
    H.rise(['.gi0', '.gi1', '.gi2'], B(22, 0.3), 80, 0.12);
    H.blur('.cl', B(23, 0));
    H.rise('.cmt', B(23, 0) + 0.05, 60);
    const end = H.type('.kwt', B(23, 0.2), 14);
    // the word is typed, then its purple keyword box sweeps in behind it
    H.hl('.kwt', end);
    tl.fromTo($('.caret'), { opacity: 1 }, { opacity: 0, duration: 0.01, repeat: 9, yoyo: true, repeatDelay: 0.4 }, end + 0.2);
    H.pop('.send', B(23, 0.62));
    H.words('.qq', B(24, 0), 0.06);
  },
  sfx: (D) => {
    const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);
    return [[0, 'whoosh', 0.4], [B(22, 0.3), 'pop', 0.25], [B(22, 0.3) + 0.12, 'pop', 0.25], [B(22, 0.3) + 0.24, 'pop', 0.25],
      [B(23, 0.2), 'typing', 0.32, 0.5], [B(23, 0.2) + 0.45, 'impact-bass-2', 0.4], [B(23, 0.62), 'notification', 0.3]];
  },
};

// ───────────── HUD: brand label for the whole body video + 7-step hiring track + a thin line sweep at every scene change
export function hud({ total, steps, sweeps, hideAt }) {
  const W = (900 - 6 * 10) / 7; // track x 90–990, under the brand label
  return {
    id: 'hud', start: 0, dur: total,
    css: `
/* brand mark 1: TONY HOANG / AI & GROWTH from frame 0 to the end of the body video (brand-video.md) */
.th-mark{position:absolute;left:90px;top:228px;font:700 28px/1 'BVP';letter-spacing:.14em;color:var(--paper);white-space:nowrap}
.th-mark i{font-style:normal;margin:0 .45em;color:var(--on-dark)}
.th-mark b{font-weight:700;color:var(--on-dark)}
.tr{position:absolute;top:286px;height:8px;width:${W.toFixed(1)}px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden}
.tr i{display:block;height:100%;width:100%;background:var(--brand);transform-origin:0 50%}
.sw{position:absolute;left:0;right:0;top:0;height:2px;background:linear-gradient(90deg,rgba(201,167,255,0),var(--on-dark),rgba(201,167,255,0))}
`,
    html: () => `<div id="root" data-composition-id="hud" data-width="1080" data-height="1920">
        <div class="th-mark">TONY HOANG<i>/</i><b>AI &amp; GROWTH</b></div>
        <div class="track">${steps.map((s, i) => `<div class="tr" style="left:${(90 + i * (W + 10)).toFixed(1)}px"><i></i></div>`).join('')}</div>
        <div class="sw"></div>
      </div>`,
    data: { steps, sweeps, hideAt },
    js: (H, D) => {
      const { tl, $, $$ } = H;
      const tr = $$('.tr'), fill = $$('.tr i');
      tl.set($('.track'), { opacity: 0 }, 0);
      tl.to($('.track'), { opacity: 1, duration: 0.3 }, D.steps[0] - 0.1);
      tl.set(fill, { scaleX: 0 }, 0);
      D.steps.forEach((t, i) => {
        tl.to(fill[i], { scaleX: 1, duration: 0.45, ease: 'expo.out' }, t);
        if (i > 0) tl.to(fill[i - 1], { opacity: 0.45, duration: 0.3 }, t);
      });
      tl.to($('.track'), { opacity: 0, duration: 0.3 }, D.hideAt);
      tl.set($('.sw'), { opacity: 0 }, 0);
      D.sweeps.forEach((t) => {
        tl.fromTo($('.sw'), { y: 310, opacity: 0 }, { y: 1300, opacity: 0.6, duration: 0.42, ease: 'power2.inOut', immediateRender: false }, t);
        tl.to($('.sw'), { opacity: 0, duration: 0.12 }, t + 0.32);
      });
    },
  };
}
