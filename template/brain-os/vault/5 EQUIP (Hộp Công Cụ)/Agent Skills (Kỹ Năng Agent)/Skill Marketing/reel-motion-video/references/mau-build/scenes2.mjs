import { STAR, PTR, chapterHtml } from './shared.mjs';

const EYE = `<svg viewBox="0 0 64 40" width="96" height="60"><path d="M3 20 C 15 3, 49 3, 61 20 C 49 37, 15 37, 3 20 Z" fill="none" stroke="#131628" stroke-width="4.5" stroke-linejoin="round"/><circle cx="32" cy="20" r="9" fill="#6F00FF"/><circle cx="32" cy="20" r="3.6" fill="#131628"/></svg>`;
const BROOM = `<svg viewBox="0 0 64 64" width="84" height="84"><line x1="50" y1="6" x2="28" y2="34" stroke="#131628" stroke-width="5" stroke-linecap="round"/><path d="M22 30 L36 40 L28 58 L6 50 Z" fill="#6F00FF" stroke="#131628" stroke-width="4" stroke-linejoin="round"/><line x1="14" y1="47" x2="20" y2="38" stroke="#131628" stroke-width="3"/><line x1="21" y1="51" x2="27" y2="42" stroke="#131628" stroke-width="3"/></svg>`;

// ───────────────────────── 4 · /context ─────────────────────────
// 72 squares: chat 27 · tools 16 · files 13 · free 16  → used 56/72 = 78%
const CAT = [...Array(27).fill('c'), ...Array(16).fill('t'), ...Array(13).fill('f'), ...Array(16).fill('e')];
export const s4 = {
  id: 's4', n: 4,
  css: `
.s4-a{position:absolute;left:34px;right:34px}
.s4-grid{display:grid;grid-template-columns:repeat(12,48px);gap:9px}
.s4-grid i{display:block;width:48px;height:48px;border-radius:9px;background:var(--line)}
.s4-pct{color:var(--on);font-weight:800}
.s4-leg{display:grid;grid-template-columns:1fr 1fr;column-gap:20px;font:600 28px/45px 'JBM'}
.s4-leg span b{display:inline-block;width:22px;height:22px;border-radius:5px;margin-right:12px;vertical-align:-3px}
.s4-card{left:96px;width:888px;height:196px;display:flex;align-items:center;gap:30px;padding:0 40px}
.s4-card .ic{width:110px;display:flex;justify-content:center;flex:none}
.s4-card .cm{font:800 56px/1 'JBM';color:var(--ink)}
.s4-card .cm span{color:var(--acc)}
.s4-card .vb{font:700 44px/1.1 'BVP';margin-top:12px}
.s4-mini{margin-left:auto;display:flex;gap:8px}
.s4-mini i{display:block;width:30px;height:30px;border-radius:6px;background:var(--acc)}
`,
  html: () => chapterHtml({
    id: 's4', n: 4, sub: 'Xem cái gì đang chiếm ngữ cảnh', path: '~/shop-app', variant: 'wipe',
    body: `                <div class="ln s4-a s4-in" style="top:24px"><span class="p">› </span><span class="tx">/context</span><span class="cur"></span></div>
                <div class="ln s4-a s4-head" style="top:76px">Ngữ cảnh đang dùng: <span class="s4-pct">0%</span></div>
                <div class="s4-a s4-grid" style="top:136px">${CAT.map((c) => `<i class="q${c}"></i>`).join('')}</div>
                <div class="s4-a s4-leg" style="top:490px">
                  <span class="s4-l1"><b style="background:#6F00FF"></b>Lịch sử chat 38%</span>
                  <span class="s4-l2"><b style="background:#C9A7FF"></b>Kết quả công cụ 22%</span>
                  <span class="s4-l3"><b style="background:#FFFFFF"></b>File dự án 18%</span>
                  <span class="s4-l4 d"><b style="background:#2E3350;border:2px solid #4A5070"></b>Còn trống 22%</span>
                </div>`,
    extras: `            <div class="card s4-card s4-c1" style="top:640px"><div class="ic">${EYE}</div><div><div class="cm"><span>/</span>context</div><div class="vb"><span class="hl">chỉ để xem</span></div></div><div class="s4-mini">${'<i></i>'.repeat(4)}</div></div>
            <div class="card s4-card s4-c2" style="top:862px"><div class="ic">${BROOM}</div><div><div class="cm"><span>/</span>compact</div><div class="vb"><span class="hl">mới là dọn</span></div></div><div class="s4-mini s4-sw">${'<i></i>'.repeat(4)}</div></div>`,
  }),
  js: (H) => {
    const { tl, $, $$ } = H;
    H.chapter({ variant: 'wipe', exit: 1.95, cmd: '/context' });
    const e = H.type('.s4-in .tx', 2.2, 26);
    tl.to($('.s4-in .cur'), { opacity: 0, duration: 0.01 }, e + 0.1);
    H.wipe('.s4-head', 2.6);
    // "vẽ ra một lưới màu"
    tl.fromTo($$('.s4-grid i'), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.32, ease: 'back.out(2)', stagger: { each: 0.011, grid: [6, 12], from: 'start' } }, 2.7);
    // "cái gì đang chiếm chỗ"
    const used = $$('.s4-grid i:not(.qe)');
    tl.to(used, { backgroundColor: '#5B6070', duration: 0.2, stagger: 0.008 }, 3.8);
    H.count('.s4-pct', 0, 78, 3.8, 1.0, (v) => Math.round(v) + '%');
    tl.to($$('.s4-grid .qc'), { backgroundColor: '#6F00FF', duration: 0.18, stagger: 0.012 }, 5.82); H.wipe('.s4-l1', 5.82);
    tl.to($$('.s4-grid .qt'), { backgroundColor: '#C9A7FF', duration: 0.18, stagger: 0.014 }, 6.6); H.wipe('.s4-l2', 6.6);
    tl.to($$('.s4-grid .qf'), { backgroundColor: '#FFFFFF', duration: 0.18, stagger: 0.014 }, 7.56); H.wipe('.s4-l3', 7.56); H.wipe('.s4-l4', 7.8);
    // "nhớ nha": context = look, compact = clean
    tl.to([$('.s4-grid'), $('.s4-leg'), $('.s4-head')], { opacity: 0.22, filter: 'blur(2px)', duration: 0.35 }, 8.75);
    H.rise('.s4-c1', 9.28, 200); H.hl('.s4-c1 .hl', 9.6);
    H.rise('.s4-c2', 10.55, 200); H.hl('.s4-c2 .hl', 10.87);
    tl.to($$('.s4-sw i'), { scale: 0, opacity: 0, duration: 0.22, ease: 'power3.in', stagger: 0.06 }, 11.05);
  },
  sfx: [[0.0, 'whoosh', 0.45], [0.42, 'typing', 0.25, 0.9], [2.0, 'whoosh-short', 0.3], [2.2, 'typing', 0.3, 0.4], [2.55, 'key-press', 0.5],
    [2.7, 'typing', 0.15, 0.9], [3.8, 'click-soft', 0.3], [5.82, 'pop', 0.25], [6.6, 'pop', 0.25], [7.56, 'pop', 0.25],
    [9.28, 'whoosh-short', 0.3], [10.55, 'whoosh-short', 0.3], [11.05, 'whoosh', 0.22]],
};

// ───────────────────────── 5 · /rewind ─────────────────────────
export const s5 = {
  id: 's5', n: 5,
  css: `
.s5-a{position:absolute;left:34px;right:34px}
.s5-r{position:absolute;right:0;top:0}
.s5-x{position:absolute;left:44px;width:330px;top:21px;height:4px;background:var(--bad);transform-origin:100% 50%}
.s5-box{border:2px solid var(--line);border-radius:14px;padding:6px 22px;background:var(--well)}
.s5-hl{position:absolute;left:8px;right:8px;height:45px;border-radius:8px;background:rgba(111,0,255,.35);border-left:5px solid var(--on)}
.s5-opt{position:relative}
.s5-flash{position:absolute;inset:0;background:#F28B82;opacity:0;pointer-events:none}
.s5-vhs{position:absolute;inset:58px 0 0 0;opacity:0;pointer-events:none;
  background:repeating-linear-gradient(0deg, rgba(255,255,255,.07) 0 3px, transparent 3px 9px)}
.s5-rw{position:absolute;right:40px;top:262px;font:800 64px/1 'JBM';color:var(--on);opacity:0}
.s5-chip{left:470px;top:806px;transform-origin:50% 100%}
`,
  html: () => chapterHtml({
    id: 's5', n: 5, sub: 'Quay về một mốc trước đó', path: '~/shop-app', variant: 'iris',
    body: `                <div class="ln s5-a s5-e" style="top:24px"><span class="a">✎</span> Sửa header.tsx<span class="s5-r bad">✗ test lỗi</span><i class="s5-x"></i></div>
                <div class="ln s5-a s5-e" style="top:69px"><span class="a">✎</span> Sửa form.tsx<span class="s5-r bad">✗ test lỗi</span><i class="s5-x"></i></div>
                <div class="ln s5-a s5-e" style="top:114px"><span class="a">✎</span> Xoá auth.ts<span class="s5-r bad">✗ build hỏng</span><i class="s5-x"></i></div>
                <div class="ln s5-a s5-in" style="top:178px"><span class="p">› </span><span class="tx">/rewind</span><span class="cur"></span></div>
                <div class="s5-a s5-box" style="top:232px">
                  <div class="ln d">Quay về trước tin nhắn nào?</div>
                  <div class="s5-opt"><div class="s5-hl"></div>
                    <div class="ln">  Xoá auth.ts</div>
                    <div class="ln">  Sửa form.tsx</div>
                    <div class="ln">  Sửa header.tsx</div>
                    <div class="ln">  Thêm nút đăng xuất  <span class="ok s5-good">✓ mốc tốt</span></div>
                  </div>
                </div>
                <div class="ln s5-a s5-done ok" style="top:500px">↺ Đã khôi phục code về mốc này</div>
                <div class="ln s5-a s5-git" style="top:552px"><span class="p">› </span><span class="tx">git commit -m "mốc an toàn"</span></div>
              </div>
              <div class="s5-vhs"></div><div class="s5-rw">◀◀</div><div class="s5-flash"></div>
              <div>`,
    extras: `            <div class="chip s5-chip">Việc quan trọng → <span class="hl">commit</span></div>`,
  }),
  js: (H) => {
    const { tl, $, $$ } = H;
    H.chapter({ variant: 'iris', exit: 1.95, cmd: '/rewind' });
    // "sửa một loạt mà đi sai hướng"
    const ed = $$('.s5-e');
    H.wipe(ed, 2.2, 0.38, 0.22);
    H.on($$('.s5-e .s5-r'), 2.45, 0.38);
    tl.fromTo($('.s5-flash'), { opacity: 0 }, { opacity: 0.22, duration: 0.06 }, 3.42);
    tl.to($('.s5-flash'), { opacity: 0, duration: 0.5, ease: 'power2.out' }, 3.5);
    H.shake('.term', 3.42, 12);
    // /rewind: tape runs backwards
    const e = H.type('.s5-in .tx', 4.4, 24);
    tl.to($('.s5-in .cur'), { opacity: 0, duration: 0.01 }, e + 0.08);
    tl.fromTo($('.s5-box'), { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.42, ease: 'power3.out' }, 4.85);
    tl.fromTo($('.s5-vhs'), { opacity: 0, backgroundPositionY: '0px' }, { opacity: 1, backgroundPositionY: '-180px', duration: 0.25 }, 4.9);
    tl.to($('.s5-vhs'), { backgroundPositionY: '-900px', duration: 1.1, ease: 'none' }, 5.15);
    tl.to($('.s5-vhs'), { opacity: 0, duration: 0.2 }, 6.2);
    tl.fromTo($('.s5-rw'), { opacity: 0 }, { opacity: 1, duration: 0.05 }, 4.9);
    tl.to($('.s5-rw'), { opacity: 0, duration: 0.15 }, 6.15);
    // edits un-done newest first (strike drawn right to left)
    const xs = $$('.s5-x');
    [2, 1, 0].forEach((k, i) => tl.fromTo(xs[k], { scaleX: 0 }, { scaleX: 1, duration: 0.22, ease: 'power2.out' }, 5.05 + i * 0.3));
    // highlight climbs to the good checkpoint
    tl.fromTo($('.s5-hl'), { y: 0 }, { y: 45, duration: 0.2, ease: 'power3.inOut' }, 5.3);
    tl.to($('.s5-hl'), { y: 90, duration: 0.2, ease: 'power3.inOut' }, 5.6);
    tl.to($('.s5-hl'), { y: 135, duration: 0.2, ease: 'power3.inOut' }, 5.9);
    H.on('.s5-good', 6.1);
    tl.to($('.s5-hl'), { backgroundColor: 'rgba(111,0,255,.7)', borderLeftColor: '#FFFFFF', duration: 0.2 }, 6.25);
    tl.to(ed, { opacity: 0.35, duration: 0.3 }, 6.25);
    H.wipe('.s5-done', 6.25);
    // important work: commit
    H.pop('.s5-chip', 6.9, 0, 0.6); H.hl('.s5-chip .hl', 7.02);
    H.off('.s5-git', 0); H.on('.s5-git', 7.9);
    H.type('.s5-git .tx', 7.95, 30);
  },
  sfx: [[0.02, 'whoosh', 0.45], [0.42, 'typing', 0.25, 0.8], [2.0, 'whoosh-short', 0.3], [2.45, 'click-soft', 0.25], [2.83, 'click-soft', 0.25],
    [3.21, 'click-soft', 0.25], [3.42, 'glitch-3', 0.4], [4.4, 'typing', 0.3, 0.4], [4.8, 'key-press', 0.5], [4.9, 'glitch-3', 0.3],
    [5.3, 'click-soft', 0.3], [5.6, 'click-soft', 0.3], [5.9, 'click-soft', 0.3], [6.25, 'chime', 0.32], [6.9, 'pop', 0.3], [7.95, 'typing', 0.28, 0.9]],
};

// ───────────────────────── 6 · /btw ─────────────────────────
const TESTS = ['test_tinh_tien', 'test_hoan_tien', 'test_giam_gia', 'test_the_loi', 'test_tien_te', 'test_hoa_don', 'test_tra_gop', 'test_ma_giam', 'test_phi_ship', 'test_vat'];
export const s6 = {
  id: 's6', n: 6,
  css: `
.s6-a{position:absolute;left:34px;right:34px}
.s6-bar{height:14px;border-radius:7px;background:var(--line);overflow:hidden}
.s6-fill{height:100%;width:10%;background:var(--acc);border-radius:7px}
.s6-vp{overflow:hidden;height:320px}
.s6-panel{position:absolute;left:22px;right:22px;bottom:22px;height:196px;background:var(--paper);border-radius:18px;padding:24px 28px;color:var(--ink);
  box-shadow:0 -20px 40px -16px rgba(0,0,0,.45)}
.s6-panel .q{font:700 30px/1.4 'JBM';white-space:pre}
.s6-panel .q b{color:var(--accd)}
.s6-panel .an{font:700 32px/1.4 'BVP';color:var(--ink);margin-top:14px}
.s6-bub{position:absolute;left:870px;top:560px;width:132px;height:132px;border-radius:50%;background:var(--paper);border:2px solid var(--border);
  font:800 92px/126px 'BVP';text-align:center;color:var(--acc);box-shadow:0 14px 28px -12px rgba(19,22,40,.45)}
.s6-ring{position:absolute;left:66px;top:574px;width:760px;height:120px;overflow:visible}
.s6-run{left:620px;top:690px;color:var(--acc)}
`,
  html: () => chapterHtml({
    id: 's6', n: 6, sub: 'Hỏi phụ, việc chính vẫn chạy', path: '~/shop-app', variant: 'slash',
    body: `                <div class="ln s6-a" style="top:24px"><span class="p">› </span>Viết test cho module thanh toán</div>
                <div class="ln s6-a s6-pl" style="top:80px">${STAR}Đang viết test… <span class="s6-n a w">3</span><span class="d">/30</span></div>
                <div class="s6-a s6-bar" style="top:136px"><div class="s6-fill"></div></div>
                <div class="s6-a s6-vp" style="top:170px"><div class="s6-list">
${TESTS.map((t) => `                  <div class="ln s6-t"><span class="ok">✓</span> ${t}</div>`).join('\n')}
                </div></div>
              </div>
              <div class="s6-panel"><div class="q"><b>/btw</b> <span class="tx">Hàm tinhTien trả về gì?</span></div><div class="an">→ Một số nguyên, đơn vị là đồng.</div></div>
              <div>`,
    extras: `            <div class="s6-bub">?</div>
            <svg class="s6-ring" viewBox="0 0 760 120"><path d="M30 64 C 40 14, 700 6, 736 52 C 760 96, 120 118, 40 84 C 20 74, 24 50, 60 36" stroke="#C9A7FF" stroke-width="7" fill="none" stroke-linecap="round"/></svg>
            <div class="chip s6-run">▶ vẫn chạy</div>`,
  }),
  js: (H) => {
    const { tl, $, $$ } = H;
    H.chapter({ variant: 'slash', exit: 2.05, cmd: '/btw' });
    // the main job keeps running through the whole scene
    H.spin('.s6-pl .star', 2.2, 9.9);
    H.count('.s6-n', 3, 28, 2.3, 7.4, (v) => String(Math.round(v)), 'none');
    tl.fromTo($('.s6-fill'), { width: '10%' }, { width: '93%', duration: 7.4, ease: 'none' }, 2.3);
    const ts = $$('.s6-t');
    H.wipe(ts, 2.5, 0.72, 0.2);
    tl.to($('.s6-list'), { y: -4 * 45, duration: 2.8, ease: 'none' }, 5.6);
    // "hỏi một câu nhỏ?"
    H.pop('.s6-bub', 3.78, 0, 0.3);
    // /btw side panel
    tl.fromTo($('.s6-panel'), { y: 260 }, { y: 0, duration: 0.5, ease: 'power3.out' }, 5.48);
    tl.to($('.s6-bub'), { scale: 0, opacity: 0, duration: 0.25, ease: 'power3.in' }, 5.5);
    H.type('.s6-panel .tx', 5.7, 34);
    H.wipe('.s6-panel .an', 6.5);
    // "việc chính vẫn chạy tiếp"
    H.draw('.s6-ring path', 6.85, 0.55);
    H.pop('.s6-run', 7.15, 0, 0.6);
    // "không bị cắt ngang": the side question closes, the job never stopped
    tl.to($('.s6-panel'), { y: 260, duration: 0.38, ease: 'power3.in' }, 8.55);
  },
  sfx: [[0.0, 'whoosh', 0.45], [0.42, 'typing', 0.22, 0.6], [2.1, 'whoosh-short', 0.3], [3.78, 'pop', 0.35], [5.48, 'whoosh-short', 0.3],
    [5.7, 'typing', 0.28, 0.7], [6.5, 'pop', 0.2], [6.85, 'click-soft', 0.25], [7.15, 'pop', 0.3], [8.55, 'whoosh-short', 0.25]],
};

// ───────────────────────── 7 · /model ─────────────────────────
export const s7 = {
  id: 's7', n: 7,
  css: `
.s7-a{position:absolute;left:34px;right:34px}
.s7-box{border:2px solid var(--line);border-radius:14px;padding:10px 14px;background:var(--well);height:360px}
.s7-hl{position:absolute;left:10px;right:10px;top:58px;height:96px;border-radius:12px;background:rgba(111,0,255,.3);border:2px solid var(--on)}
.s7-row{position:absolute;left:30px;right:30px;height:96px;padding-top:12px}
.s7-row .nm{font:800 34px/1.2 'JBM';color:var(--tx)}
.s7-row .ds{font:500 28px/1.3 'BVP';color:var(--dim)}
.s7-row .tg{position:absolute;right:0;top:28px;font:700 28px/1 'BVP';color:var(--dim);border:2px solid var(--line);border-radius:8px;padding:8px 12px}
.s7-ok2{position:absolute;left:0;top:0}
.s7-burst{position:absolute;left:286px;top:672px;width:120px;height:120px;overflow:visible}
.s7-speed{position:absolute;left:335px;top:918px;width:300px;height:60px;overflow:visible}
.m2,.m3{display:none}
`,
  html: () => chapterHtml({
    id: 's7', n: 7, sub: 'Xem và đổi model', path: '~/shop-app', variant: 'blinds',
    model: '<span class="m1">Sonnet 5.5</span><span class="m2">Opus 5.5</span><span class="m3">Haiku 5.5</span>',
    body: `                <div class="ln s7-a s7-in" style="top:24px"><span class="p">› </span><span class="tx">/model</span><span class="cur"></span></div>
                <div class="ln s7-a s7-now" style="top:76px"><span class="d">Đang dùng:</span> Sonnet 5.5</div>
                <div class="s7-a s7-box" style="top:134px">
                  <div class="ln d" style="padding-left:16px">Chọn model</div>
                  <div class="s7-hl"></div>
                  <div class="s7-row s7-r1" style="top:58px"><div class="nm">Opus 5.5</div><div class="ds">Cho việc khó, cần suy nghĩ sâu</div><span class="tg">mạnh nhất</span></div>
                  <div class="s7-row s7-r2" style="top:158px"><div class="nm">Sonnet 5.5</div><div class="ds">Cân bằng, dùng hằng ngày</div><span class="tg">cân bằng</span></div>
                  <div class="s7-row s7-r3" style="top:258px"><div class="nm">Haiku 5.5</div><div class="ds">Cho việc nhẹ, cần nhanh</div><span class="tg">nhanh nhất</span></div>
                </div>
                <div class="ln s7-a s7-ok ok" style="top:520px"><span class="s7-ok1">✓ Đã chuyển sang Opus 5.5</span><span class="s7-ok2">✓ Đã chuyển sang Haiku 5.5</span></div>`,
    extras: `            <svg class="s7-burst" viewBox="-60 -60 120 120"><g stroke="#C9A7FF" stroke-width="7" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<line x1="0" y1="-24" x2="0" y2="-38" transform="rotate(${a})"/>`).join('')}</g></svg>
            <svg class="s7-speed" viewBox="0 0 300 60"><g stroke="#C9A7FF" stroke-width="7" stroke-linecap="round"><line x1="10" y1="12" x2="170" y2="12"/><line x1="60" y1="30" x2="290" y2="30"/><line x1="30" y1="48" x2="200" y2="48"/></g></svg>`,
  }),
  js: (H) => {
    const { tl, $, $$ } = H;
    H.chapter({ variant: 'blinds', exit: 1.75, cmd: '/model' });
    const e = H.type('.s7-in .tx', 2.0, 22);
    tl.to($('.s7-in .cur'), { opacity: 0, duration: 0.01 }, e + 0.08);
    H.wipe('.s7-now', 2.45);
    tl.fromTo($('.s7-box'), { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.45, ease: 'power3.out' }, 2.6);
    H.wipe($$('.s7-row'), 2.7, 0.12);
    tl.fromTo($('.s7-hl'), { y: 100 }, { y: 100, duration: 0.01 }, 0); // starts on Sonnet
    tl.fromTo($('.s7-r2 .nm'), { color: '#FFFFFF' }, { color: '#C9A7FF', duration: 0.2 }, 2.9);
    // "việc khó thì chọn Opus 5.5"
    tl.to($('.s7-hl'), { y: 0, duration: 0.32, ease: 'power3.inOut' }, 6.12);
    tl.to($('.s7-r2 .nm'), { color: '#FFFFFF', duration: 0.15 }, 6.15);
    tl.to($('.s7-r1 .nm'), { color: '#C9A7FF', duration: 0.15 }, 6.3);
    tl.fromTo($('.s7-burst g'), { scale: 0.3, opacity: 0, svgOrigin: '0 0' }, { scale: 1.25, opacity: 1, duration: 0.3, ease: 'expo.out' }, 6.32);
    tl.to($('.s7-burst g'), { opacity: 0, duration: 0.3 }, 6.75);
    tl.to($('.m1'), { display: 'none', duration: 0.001 }, 6.3);
    tl.fromTo($('.m2'), { display: 'none' }, { display: 'inline', duration: 0.001 }, 6.3);
    H.off('.s7-ok2', 0);
    H.wipe('.s7-ok', 6.45);
    tl.set($('.cam'), { transformOrigin: '400px 790px' }, 6.3);
    tl.to($('.cam'), { scale: 1.12, duration: 0.55, ease: 'expo.out' }, 6.3);
    tl.to($('.cam'), { scale: 1, duration: 0.55, ease: 'power3.inOut' }, 7.4);
    // "việc nhẹ, cần nhanh thì chọn Haiku"
    tl.to($('.s7-hl'), { y: 200, duration: 0.36, ease: 'power3.inOut' }, 8.7);
    tl.to($('.s7-r1 .nm'), { color: '#FFFFFF', duration: 0.15 }, 8.75);
    tl.to($('.s7-r3 .nm'), { color: '#C9A7FF', duration: 0.15 }, 8.95);
    tl.fromTo($$('.s7-speed line'), { x: -160, opacity: 0 }, { x: 0, opacity: 1, duration: 0.25, ease: 'expo.out', stagger: 0.04 }, 8.98);
    tl.to($('.m2'), { display: 'none', duration: 0.001 }, 8.95);
    tl.fromTo($('.m3'), { display: 'none' }, { display: 'inline', duration: 0.001 }, 8.95);
    tl.to($('.s7-ok1'), { opacity: 0, duration: 0.05 }, 9.0);
    tl.to($('.s7-ok2'), { opacity: 1, duration: 0.05 }, 9.0);
  },
  sfx: [[0.0, 'whoosh', 0.45], [0.42, 'typing', 0.22, 0.6], [1.8, 'whoosh-short', 0.3], [2.0, 'typing', 0.3, 0.35], [2.35, 'key-press', 0.5],
    [2.6, 'pop', 0.22], [6.12, 'click', 0.5], [6.32, 'sparkle', 0.4], [8.7, 'click', 0.5], [8.98, 'whoosh-short', 0.3]],
};
