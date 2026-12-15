import { T_OUT, TOTAL, LEAD, STAR, chapterHtml } from './shared.mjs';

// ───────────────────────── 8 · /diff ─────────────────────────
export const s8 = {
  id: 's8', n: 8,
  css: `
.s8-a{position:absolute;left:34px;right:34px}
.s8-del,.s8-add{margin:0 -14px;padding:0 14px;border-radius:6px}
.s8-del{background:rgba(242,139,130,.14);color:#F28B82}
.s8-add{background:rgba(111,0,255,.3);color:#C9A7FF}
.s8-st{position:absolute;left:58px;width:470px;top:21px;height:4px;background:var(--bad);transform-origin:0 50%}
.s8-q{position:absolute;left:720px;top:530px;font:800 120px/1 'BVP';color:var(--on);transform-origin:50% 80%}
.s8-ring{position:absolute;left:40px;top:916px;width:470px;height:104px;overflow:visible}
.s8-lbl{position:absolute;left:530px;top:922px;padding:8px 16px 10px;background:var(--brand);font:800 46px/1 'BVP';color:#fff;transform-origin:0% 50%}
.s8-chip{left:500px;top:1060px}
`,
  html: () => chapterHtml({
    id: 's8', n: 8, sub: 'Xem chính xác Claude đã sửa gì', path: '~/shop-app', variant: 'wipe',
    body: `                <div class="ln s8-a" style="top:24px"><span class="p">› </span>Sửa giúp mình lỗi đăng nhập</div>
                <div class="ln s8-a s8-done" style="top:69px"><span class="ok">●</span> Đã sửa xong!</div>
                <div class="ln s8-a s8-in" style="top:128px"><span class="p">› </span><span class="tx">/diff</span><span class="cur"></span></div>
                <div class="s8-a s8-f1" style="top:184px">
                  <div class="ln w">src/login.tsx  <span class="ok">+2</span> <span class="bad">−1</span></div>
                  <div class="ln d">  12   const user = await find(id)</div>
                  <div class="ln s8-del">− 13   if (!user) return null<i class="s8-st"></i></div>
                  <div class="ln s8-add">+ 13   if (!user) throw new LoiDangNhap()</div>
                  <div class="ln s8-add">+ 14   log.info('đăng nhập', id)</div>
                </div>
                <div class="s8-a s8-f2" style="top:420px">
                  <div class="ln w">src/config.ts  <span class="ok">+1</span> <span class="bad">−1</span></div>
                  <div class="ln s8-del">−  8   timeout: 30</div>
                  <div class="ln s8-add">+  8   timeout: 5</div>
                </div>`,
    extras: `            <div class="s8-q">?</div>
            <svg class="s8-ring" viewBox="0 0 470 104"><path d="M40 70 C 10 40, 90 10, 240 12 C 400 14, 470 40, 446 70 C 420 100, 120 104, 50 84 C 20 76, 30 52, 70 40" stroke="#C9A7FF" stroke-width="7" fill="none" stroke-linecap="round"/></svg>
            <div class="s8-lbl">lỡ đụng?</div>
            <div class="chip s8-chip">Xem trước khi <span class="hl">git commit</span></div>`,
  }),
  js: (H) => {
    const { tl, $, $$ } = H;
    H.chapter({ variant: 'wipe', exit: 1.8, cmd: '/diff' });
    H.wipe('.s8-done', 2.0);
    // "đừng vội tin"
    tl.fromTo($('.s8-q'), { scale: 3, rotation: -28, opacity: 0 }, { scale: 1, rotation: -10, opacity: 1, duration: 0.36, ease: 'back.out(2.2)' }, 3.48);
    const e = H.type('.s8-in .tx', 4.58, 22);
    tl.to($('.s8-in .cur'), { opacity: 0, duration: 0.01 }, e + 0.08);
    tl.to($('.s8-q'), { opacity: 0, scale: 0.6, duration: 0.2, ease: 'power2.in' }, 4.6);
    const f1 = $$('.s8-f1 .ln');
    H.wipe(f1.slice(0, 2), 4.98, 0.1);
    // "dòng được thêm"
    H.wipe(f1.slice(3), 5.15, 0.16);
    tl.fromTo(f1.slice(3), { backgroundColor: 'rgba(111,0,255,0.7)' }, { backgroundColor: 'rgba(111,0,255,0.3)', duration: 0.9, ease: 'power2.out', immediateRender: false }, 5.3);
    // "dòng bị xoá"
    H.wipe(f1[2], 6.32);
    tl.fromTo($('.s8-st'), { scaleX: 0 }, { scaleX: 1, duration: 0.3, ease: 'power2.out' }, 6.5);
    // "có lỡ đụng file khác không"
    H.wipe($$('.s8-f2 .ln'), 7.08, 0.12);
    H.draw('.s8-ring path', 7.45, 0.5);
    tl.fromTo($('.s8-lbl'), { scale: 0.4, opacity: 0, rotation: -8 }, { scale: 1, opacity: 1, rotation: -4, duration: 0.4, ease: 'back.out(2)' }, 7.7);
    tl.set($('.cam'), { transformOrigin: '300px 950px' }, 7.45);
    tl.to($('.cam'), { scale: 1.08, duration: 0.55, ease: 'expo.out' }, 7.45);
    tl.to($('.cam'), { scale: 1, duration: 0.5, ease: 'power3.inOut' }, 8.5);
    // "trước khi commit"
    H.pop('.s8-chip', 8.9, 0, 0.6); H.hl('.s8-chip .hl', 9.02);
  },
  sfx: [[0.0, 'whoosh', 0.45], [0.42, 'typing', 0.22, 0.5], [1.85, 'whoosh-short', 0.3], [2.0, 'pop', 0.22], [3.48, 'impact-bass-1', 0.42],
    [4.58, 'typing', 0.3, 0.3], [4.9, 'key-press', 0.5], [5.15, 'whoosh-short', 0.18], [6.5, 'click-soft', 0.3], [7.08, 'pop', 0.22],
    [7.45, 'notification', 0.2], [8.9, 'pop', 0.3]],
};

// ───────────────────────── 9 · /usage ─────────────────────────
export const s9 = {
  id: 's9', n: 9,
  css: `
.s9-a{position:absolute;left:34px;right:34px}
.s9-row{display:flex;justify-content:space-between;font:600 29px/45px 'JBM'}
.s9-row b{color:var(--tx);font-weight:800}
.s9-bar{height:18px;border-radius:9px;background:var(--line);overflow:hidden;position:relative}
.s9-fill{position:absolute;left:0;top:0;bottom:0;width:0%;background:var(--acc);border-radius:9px}
.s9-rest{position:absolute;left:42%;right:0;top:0;bottom:0;border-radius:9px;
  background:repeating-linear-gradient(45deg, rgba(201,167,255,.55) 0 8px, rgba(201,167,255,.2) 8px 16px)}
.s9-x{position:absolute;left:30px;width:200px;top:21px;height:4px;background:var(--bad);transform-origin:0 50%}
.s9-chip{left:470px;top:1004px;color:var(--ink)}
.s9-chip b{color:var(--succ)}
.s9-no{left:470px;top:1092px;color:var(--err);transform-origin:0% 50%}
`,
  html: () => chapterHtml({
    id: 's9', n: 9, sub: 'Kiểm tra mức sử dụng', path: '~/shop-app', variant: 'iris',
    body: `                <div class="ln s9-a" style="top:24px"><span class="d">Phiên làm việc:</span> <span class="s9-clk">0 giờ 00 phút</span></div>
                <div class="ln s9-a s9-in" style="top:80px"><span class="p">› </span><span class="tx">/usage</span><span class="cur"></span></div>
                <div class="s9-a s9-u1" style="top:146px"><div class="s9-row"><span>Phiên hiện tại</span><b class="s9-p1">0%</b></div><div class="s9-bar"><div class="s9-rest"></div><div class="s9-fill s9-f1"></div></div></div>
                <div class="s9-a s9-u2" style="top:252px"><div class="s9-row"><span>Tuần này</span><b class="s9-p2">0%</b></div><div class="s9-bar"><div class="s9-fill s9-f2"></div></div></div>
                <div class="ln s9-a s9-left" style="top:352px"><span class="ok w">Còn lại 58%</span> <span class="d">· đặt lại sau 2 giờ</span></div>
${[0, 1, 2, 3].map((i) => `                <div class="ln s9-a s9-rep" style="top:${420 + i * 45}px"><span class="p">› </span>/usage<i class="s9-x"></i></div>`).join('\n')}`,
    extras: `            <div class="chip s9-chip"><b>✓</b> Chỉ để <span class="hl">kiểm tra</span></div>
            <div class="chip s9-no">✗ Không cần mở liên tục</div>`,
  }),
  js: (H) => {
    const { tl, $, $$ } = H;
    H.chapter({ variant: 'iris', exit: 2.0, cmd: '/usage' });
    // "làm cả buổi rồi"
    H.count('.s9-clk', 0, 192, 2.25, 0.9, (v) => { const m = Math.round(v); return Math.floor(m / 60) + ' giờ ' + String(m % 60).padStart(2, '0') + ' phút'; });
    const e = H.type('.s9-in .tx', 3.17, 22);
    tl.to($('.s9-in .cur'), { opacity: 0, duration: 0.01 }, e + 0.08);
    // "đã dùng bao nhiêu"
    H.wipe([$('.s9-u1'), $('.s9-u2')], 3.6, 0.15);
    H.off('.s9-rest', 0);
    tl.fromTo($('.s9-f1'), { width: '0%' }, { width: '42%', duration: 0.9, ease: 'power3.out' }, 3.75);
    H.count('.s9-p1', 0, 42, 3.75, 0.9, (v) => Math.round(v) + '%', 'power3.out');
    tl.fromTo($('.s9-f2'), { width: '0%' }, { width: '17%', duration: 0.8, ease: 'power3.out' }, 4.05);
    H.count('.s9-p2', 0, 17, 4.05, 0.8, (v) => Math.round(v) + '%', 'power3.out');
    // "còn lại bao nhiêu"
    tl.to($('.s9-rest'), { opacity: 1, duration: 0.25 }, 4.96);
    H.wipe('.s9-left', 5.0);
    tl.set($('.cam'), { transformOrigin: '700px 900px' }, 4.98);
    tl.to($('.cam'), { scale: 1.08, duration: 0.55, ease: 'expo.out' }, 4.98);
    tl.to($('.cam'), { scale: 1, duration: 0.5, ease: 'power3.inOut' }, 6.0);
    // "chỉ để kiểm tra, không cần mở liên tục"
    H.pop('.s9-chip', 6.35, 0, 0.6); H.hl('.s9-chip .hl', 6.47);
    H.on($$('.s9-rep'), 7.8, 0.12);
    tl.fromTo($$('.s9-x'), { scaleX: 0 }, { scaleX: 1, duration: 0.18, ease: 'power2.out', stagger: 0.06 }, 8.32);
    tl.to($$('.s9-rep'), { opacity: 0.3, duration: 0.2 }, 8.55);
    tl.fromTo($('.s9-no'), { scale: 0.5, opacity: 0, rotation: -10 }, { scale: 1, opacity: 1, rotation: -3, duration: 0.38, ease: 'back.out(2)' }, 8.4);
  },
  sfx: [[0.02, 'whoosh', 0.45], [0.42, 'typing', 0.22, 0.5], [2.05, 'whoosh-short', 0.3], [2.25, 'typing', 0.14, 0.9], [3.17, 'typing', 0.3, 0.3],
    [3.5, 'key-press', 0.5], [3.75, 'whoosh-short', 0.18], [4.96, 'pop', 0.3], [6.35, 'pop', 0.3], [7.8, 'key-press', 0.3], [7.92, 'key-press', 0.3],
    [8.04, 'key-press', 0.3], [8.16, 'key-press', 0.3], [8.4, 'error', 0.2]],
};

// ───────────────────────── 10 · /simplify ─────────────────────────
const k = (s) => `<span class="bl">${s}</span>`;
const n = (i) => `<span class="d">${String(i).padStart(2, ' ')}  </span>`;
const CODE_A = [
  `${k('function')} tongTien(ds) {`, `  ${k('let')} t = 0`, `  ${k('for')} (${k('const')} x ${k('of')} ds) t += x.gia * x.sl`, `  ${k('return')} t`, `}`,
  `${k('function')} tongTienGiam(ds, giam) {`, `  ${k('let')} t = 0`, `  ${k('for')} (${k('const')} x ${k('of')} ds) t += x.gia * x.sl`, `  ${k('return')} t * (1 - giam)`, `}`,
];
const CODE_B = [`${k('function')} tongTien(ds, giam = 0) {`, `  ${k('let')} t = 0`, `  ${k('for')} (${k('const')} x ${k('of')} ds) t += x.gia * x.sl`, `  ${k('return')} t * (1 - giam)`, `}`];
const CODE_C = [`${k('function')} tongTien(ds, giam = 0) {`, `  ${k('const')} t = ds.reduce((s, x) =>`, `      s + x.gia * x.sl, 0)`, `  ${k('return')} t * (1 - giam)`, `}`];
export const s10 = {
  id: 's10', n: 10,
  css: `
.s10-a{position:absolute;left:34px;right:34px}
.s10-g .ln{padding-left:4px}
.s10-dup{border-radius:6px}
.s10-badge{position:absolute;right:30px;top:518px;padding:6px 16px;border-radius:10px;background:var(--brand);border:2px solid var(--brand);color:#fff;font:800 28px/1.3 'JBM';z-index:2}
.s10-scan{position:absolute;left:20px;right:20px;top:24px;height:45px;background:rgba(111,0,255,.3);border-top:3px solid var(--on)}
.s10-sq{position:absolute;left:96px;width:640px;height:20px;overflow:visible}
.s10-ring{position:absolute;left:700px;top:1028px;width:300px;height:80px;overflow:visible}
.s10-chip{left:190px;top:870px}
`,
  html: () => chapterHtml({
    id: 's10', n: 10, sub: 'Rà lại cho code gọn hơn', path: '~/shop-app/gio-hang.ts', variant: 'slash',
    body: `                <div class="s10-badge"><span class="s10-b12">12</span><span class="s10-bn">0</span>/12 test ✓</div>
                <div class="s10-scan"></div>
                <div class="s10-a s10-g s10-A" style="top:24px">
${CODE_A.map((l, i) => `                  <div class="ln${[1, 2, 6, 7].includes(i) ? ' s10-dup' : ''}${i >= 5 ? ' s10-two' : ''}">${n(i + 1)}${l}</div>`).join('\n')}
                </div>
                <div class="s10-a s10-g s10-B" style="top:24px">
${CODE_B.map((l, i) => `                  <div class="ln${[1, 2].includes(i) ? ' s10-xb' : ''}">${n(i + 1)}${l}</div>`).join('\n')}
                </div>
                <div class="s10-a s10-g s10-C" style="top:24px">
${CODE_C.map((l, i) => `                  <div class="ln">${n(i + 1)}${l}</div>`).join('\n')}
                </div>
                <div class="ln s10-a s10-in" style="top:572px"><span class="p">› </span><span class="tx">/simplify</span><span class="cur"></span></div>`,
    extras: `            <svg class="s10-sq" style="top:668px" viewBox="0 0 640 20"><path d="M0 10 q 10 -10 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0" stroke="#F28B82" stroke-width="4" fill="none"/></svg>
            <svg class="s10-sq" style="top:893px" viewBox="0 0 640 20"><path d="M0 10 q 10 -10 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0" stroke="#F28B82" stroke-width="4" fill="none"/></svg>
            <svg class="s10-ring" viewBox="0 0 300 80"><rect x="8" y="8" width="284" height="64" rx="18" stroke="#C9A7FF" stroke-width="6" fill="none"/></svg>
            <div class="chip s10-chip">10 dòng → <span class="hl">5 dòng</span>, vẫn chạy y nguyên</div>`,
  }),
  js: (H) => {
    const { tl, $, $$ } = H;
    H.chapter({ variant: 'slash', exit: 2.2, cmd: '/simplify' });
    H.off('.s10-B', 0); H.off('.s10-C', 0);
    // "code chạy được rồi"
    tl.fromTo($('.s10-badge'), { scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.4, ease: 'back.out(2)' }, 2.5);
    // "nhưng còn rối": the repeated lines
    tl.to($$('.s10-dup'), { backgroundColor: 'rgba(242,139,130,0.22)', duration: 0.25, stagger: 0.05 }, 3.6);
    H.draw('.s10-sq path', 3.7, 0.5);
    const e = H.type('.s10-in .tx', 4.85, 26);
    tl.to($('.s10-in .cur'), { opacity: 0, duration: 0.01 }, e + 0.08);
    // "rà lại phần vừa sửa"
    tl.fromTo($('.s10-scan'), { y: 0, opacity: 0 }, { y: 9 * 45, opacity: 1, duration: 1.0, ease: 'power1.inOut' }, 5.35);
    tl.to($('.s10-scan'), { opacity: 0, duration: 0.15 }, 6.35);
    // "gộp chỗ lặp": the second function folds into the first
    tl.to($$('.s10-sq'), { opacity: 0, duration: 0.2 }, 6.5);
    tl.to($$('.s10-two'), { y: -5 * 45, opacity: 0, filter: 'blur(6px)', duration: 0.45, ease: 'power3.inOut' }, 6.55);
    tl.to($('.s10-A'), { opacity: 0, filter: 'blur(8px)', duration: 0.15 }, 6.88);
    tl.fromTo($('.s10-B'), { opacity: 0, filter: 'blur(8px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.15, immediateRender: false }, 6.95);
    // "bỏ chỗ thừa": the loop becomes one reduce
    tl.to($$('.s10-xb'), { backgroundColor: 'rgba(242,139,130,0.22)', duration: 0.2 }, 7.27);
    tl.to($('.s10-B'), { opacity: 0, filter: 'blur(8px)', duration: 0.15 }, 7.62);
    tl.fromTo($('.s10-C'), { opacity: 0, filter: 'blur(8px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.15, immediateRender: false }, 7.7);
    // "vẫn giữ nguyên cách chạy": tests re-run green
    tl.set($('.s10-b12'), { display: 'none' }, 8.05);
    tl.fromTo($('.s10-bn'), { display: 'none' }, { display: 'inline', duration: 0.001 }, 8.05);
    H.count('.s10-bn', 0, 12, 8.05, 0.5, (v) => String(Math.round(v)), 'none');
    H.draw('.s10-ring rect', 8.1, 0.5);
    H.pop('.s10-chip', 8.9, 0, 0.6); H.hl('.s10-chip .hl', 9.02);
  },
  sfx: [[0.0, 'whoosh', 0.45], [0.42, 'typing', 0.22, 0.8], [2.25, 'whoosh-short', 0.3], [2.5, 'pop', 0.25], [3.6, 'error', 0.16],
    [4.85, 'typing', 0.3, 0.4], [5.25, 'key-press', 0.5], [5.35, 'whoosh-short', 0.15], [6.55, 'whoosh', 0.35], [7.6, 'whoosh-short', 0.25],
    [8.1, 'chime', 0.35], [8.9, 'pop', 0.3]],
};

// ───────────────────────── OUTRO ─────────────────────────
const ROWS = [
  ['Mở dự án mới', '/init'], ['Việc lớn, nhiều file', '/plan'], ['Phiên quá dài', '/context · /compact'], ['Đi sai hướng', '/rewind'],
  ['Hỏi nhanh bên lề', '/btw'], ['Việc khó hay việc nhẹ', '/model'], ['Trước khi commit', '/diff · /simplify'], ['Xem hạn mức', '/usage'],
];
export const outro = {
  id: 'outro', start: T_OUT - LEAD, dur: TOTAL - (T_OUT - LEAD),
  css: `
.o-world{position:absolute;inset:0;background:var(--g)}
.o-t{position:absolute;left:90px;top:300px;font:800 100px/1.08 'BVP';letter-spacing:-0.035em;color:var(--ink);white-space:nowrap}
.o-t span{display:inline-block}
.o-tab{position:absolute;left:54px;top:560px;width:972px;height:690px;background:var(--term);border-radius:26px;padding:26px 40px;
  box-shadow:0 40px 70px -40px rgba(19,22,40,.45),0 14px 30px -18px rgba(19,22,40,.3)}
.o-hd{display:flex;justify-content:space-between;font:700 28px/48px 'BVP';color:var(--dim);border-bottom:2px solid var(--line);margin-bottom:8px}
.o-r{display:flex;justify-content:space-between;align-items:center;height:71px;border-bottom:1px solid #252A42}
.o-r .l{font:600 32px/1 'BVP';color:var(--tx)}
.o-r .c{font:800 32px/1 'JBM';color:var(--on)}
.o-cta{position:absolute;left:300px;top:1214px;padding:22px 32px;border-radius:16px;background:var(--brand);font:800 46px/1 'BVP';color:#fff;
  box-shadow:0 18px 32px -14px rgba(19,22,40,.45);white-space:nowrap}
`,
  html: () => `      <div id="root" data-composition-id="outro" data-width="1080" data-height="1920">
        <div class="o-world">
          <div class="o-t o-t1"><span>Không</span> <span>cần</span><br><span class="hl">học thuộc</span></div>
          <div class="o-t o-t2"><span>Bạn</span> <span>hay</span> <span>dùng</span><br><span>lệnh</span> <span>nào</span> <span class="hl">nhất?</span></div>
          <div class="o-tab">
            <div class="o-hd"><span>Gặp vấn đề gì</span><span>Dùng lệnh</span></div>
${ROWS.map(([l, c]) => `            <div class="o-r"><span class="l">${l}</span><span class="c">${c}</span></div>`).join('\n')}
          </div>
          <div class="o-cta">Comment cho mình nha</div>
        </div>
      </div>`,
  js: (H) => {
    const { tl, $, $$ } = H;
    // the closing page rises over the last scene like a whip pan
    tl.fromTo($('.o-world'), { yPercent: 100 }, { yPercent: 0, duration: 0.5, ease: 'power3.inOut' }, 0);
    tl.fromTo($$('.o-t1 span'), { opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.18, stagger: 0.09 }, 0.55);
    H.hl('.o-t1 .hl', 1.72);
    // the cheat sheet
    H.rise('.o-tab', 2.85, 240);
    H.wipe('.o-hd', 3.0);
    H.wipe($$('.o-r'), 3.08, 0.17, 0.26);
    // "bạn hay dùng lệnh nào nhất?"
    tl.to($$('.o-t1 span'), { opacity: 0, filter: 'blur(10px)', duration: 0.16, stagger: 0.02 }, 5.6);
    tl.fromTo($$('.o-t2 span'), { opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.18, stagger: 0.08 }, 5.74);
    H.hl('.o-t2 .hl', 6.3);
    tl.fromTo($('.o-cta'), { scale: 2.2, rotation: -16, opacity: 0 }, { scale: 1, rotation: -5, opacity: 1, duration: 0.34, ease: 'back.out(1.8)' }, 7.12);
  },
  sfx: [[0.05, 'whoosh', 0.45], [1.72, 'whoosh-short', 0.3], [2.85, 'whoosh-short', 0.25], [5.74, 'impact-bass-2', 0.35], [7.12, 'pop', 0.45]],
};
