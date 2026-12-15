import { T, LEAD, STAR, PTR, chapterHtml, base } from './shared.mjs';

// ───────────────────────── INTRO (0 → T1) ─────────────────────────
const ROWS = [
  ['/add-dir', 'Add a new working directory'], ['/advisor', 'Let Claude consult a stronger model'],
  ['/autocompact', 'Set how full the context gets'], ['/branch', 'Create a branch of the conversation'],
  ['/btw', 'Ask a quick side question'], ['/bug', 'Report a bug or share your conversation'],
  ['/cd', 'Move this session to a new directory'], ['/compact', 'Free up context by summarizing'],
  ['/config', 'Open settings'], ['/context', 'Visualize current context usage'],
  ['/diff', 'View uncommitted changes'], ['/effort', 'Set effort level for model usage'],
  ['/export', 'Export the current conversation'], ['/feedback', 'Send feedback to Anthropic'],
  ['/fork', 'Spawn a background agent'], ['/goal', 'Set a goal Claude checks before stopping'],
  ['/help', 'Show help and available commands'], ['/hooks', 'View hook configurations'],
  ['/ide', 'Manage IDE integrations'], ['/init', 'Initialize a new CLAUDE.md file'],
  ['/insights', 'Analyze your Claude Code sessions'], ['/mcp', 'Manage MCP servers'],
  ['/memory', 'Edit CLAUDE.md files and memory'], ['/model', 'Set the AI model for Claude Code'],
  ['/plan', 'Enable plan mode or view the plan'], ['/recap', 'Generate a one-line session recap'],
  ['/rewind', 'Restore code or conversation'], ['/simplify', 'Review changed code, clean it up'],
  ['/skills', 'List available skills'], ['/usage', 'Show session cost and plan usage'],
];
const PICK = ['/init', '/plan', '/compact', '/context', '/rewind', '/btw', '/model', '/diff', '/usage', '/simplify'];

export const intro = {
  id: 'intro', start: 0, dur: T[0],
  css: `
.cam{top:0} /* the intro lays out its own vertical rhythm under the brand label */
.i-title{position:absolute;left:90px;top:300px;z-index:5;transform-origin:0 0}
.i-l1{display:flex;align-items:baseline;gap:28px}
.i-10{font:800 300px/0.86 'BVP';color:var(--acc);letter-spacing:-0.06em}
.i-lenh{font:800 210px/0.86 'BVP';letter-spacing:-0.04em}
.i-l2{font:800 72px/1.15 'BVP';margin-top:52px;letter-spacing:-0.02em;white-space:nowrap} /* clears the dot under "ệ" */
.i-term{top:716px;height:530px}
.i-vp{position:absolute;left:34px;right:34px;top:128px;bottom:20px;overflow:hidden} /* list starts under the "› /" prompt line */
.i-row{height:42px;display:flex;gap:22px;font:500 28px/42px 'JBM';white-space:nowrap}
.i-nm{width:230px;flex:none;color:var(--tx)}
.i-ds{color:var(--dim);overflow:hidden;text-overflow:ellipsis}
.i-row.pk .i-nm{color:var(--on);font-weight:800}
.i-chip{position:absolute;width:400px;height:64px;border:3px solid var(--on);border-radius:14px;background:var(--well);
  font:800 32px/58px 'JBM';color:var(--on);text-align:center}
.i-streaks{position:absolute;left:0;top:620px;width:1080px;height:420px;z-index:6}
.i-streaks i{position:absolute;left:0;height:16px;border-radius:8px;background:var(--acc)}
`,
  html: () => {
    const rows = ROWS.map(([n, d]) => `<div class="i-row${PICK.includes(n) ? ' pk' : ''}"><span class="i-nm">${n}</span><span class="i-ds">${d}</span></div>`).join('');
    const chips = PICK.map((c, i) => `<div class="i-chip" style="left:${i < 5 ? 50 : 522}px;top:${88 + (i % 5) * 84}px">${c}</div>`).join('');
    return `      <div id="root" data-composition-id="intro" data-width="1080" data-height="1920">
        <div class="world">
          <div class="cam">
            <div class="i-title">
              <div class="i-l1"><span class="i-10">10</span><span class="i-lenh">lệnh</span></div>
              <div class="i-l2">Claude Code <span class="hl i-hl">nên biết</span></div>
            </div>
            <div class="term i-term">
              <div class="term-bar"><i></i><i></i><i></i><span class="path">~/du-an</span><b class="model">Opus 5.5</b></div>
              <div class="term-body">
                <div class="ln"><span class="p">› </span>/<span class="cur"></span></div>
              </div>
              <div class="i-vp"><div class="i-list">${rows}</div></div>
              ${chips}
            </div>
            <div class="i-streaks"><i style="top:60px;width:520px"></i><i style="top:190px;width:760px"></i><i style="top:330px;width:420px"></i></div>
          </div>
        </div>
      </div>`;
  },
  js: (H) => {
    const { tl, $, $$ } = H;
    // frame 0 already moving: the long list of slash commands races by, then stops
    tl.fromTo($('.i-list'), { y: 0 }, { y: -860, duration: 2.7, ease: 'power2.out' }, 0);
    tl.to($('.i-vp'), { opacity: 0, filter: 'blur(8px)', duration: 0.3, ease: 'power2.in' }, 2.62);
    // the ten that matter
    tl.fromTo($$('.i-chip'), { scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: 'back.out(1.8)', stagger: 0.04 }, 2.78);
    tl.to($$('.i-chip'), { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF', color: '#131628', duration: 0.18 }, 3.28);
    tl.to($$('.i-chip'), { opacity: 0, duration: 0.01 }, 3.5); // the rail keys take over here
    // terminal drops away, title takes the middle
    tl.to($('.i-term'), { y: 820, rotationX: -28, opacity: 0, duration: 0.62, ease: 'power3.in', transformPerspective: 1600, transformOrigin: '50% 100%' }, 4.25);
    tl.to($('.i-title'), { y: 330, scale: 1.06, duration: 0.95, ease: 'expo.inOut' }, 4.4);
    // "nhanh hơn hẳn": speed streaks + the keyword box sweeps in
    tl.fromTo($$('.i-streaks i'), { x: -900 }, { x: 1250, duration: 0.42, ease: 'power2.in', stagger: 0.07 }, 4.92);
    H.hl('.i-hl', 5.1);
  },
  sfx: [[0, 'typing', 0.22, 1.6], [2.8, 'pop', 0.35], [3.5, 'whoosh', 0.4], [4.25, 'whoosh-short', 0.3], [4.95, 'whoosh', 0.45], [5.1, 'impact-bass-1', 0.35]],
};

// ───────────────────────── 1 · /init ─────────────────────────
export const s1 = {
  id: 's1', n: 1,
  css: `
.s1-tree{position:relative}
.s1-scan{position:absolute;left:-12px;right:420px;top:0;height:45px;background:rgba(111,0,255,.35);border-left:5px solid var(--on)}
.s1-st-b{position:absolute;left:0;top:0}
.s1-card{left:446px;top:592px;width:584px;height:560px;padding:34px 36px;transform-origin:0% 50%}
.s1-ch{font:800 40px/1.1 'JBM';color:var(--ink);margin-bottom:26px}
.s1-sec{margin-bottom:22px}
.s1-sec b{display:block;font:800 30px/1.3 'JBM';color:var(--accd)}
.s1-sec code{display:block;font:500 28px/1.4 'JBM';color:var(--mut)}
.s1-ok{position:absolute;left:36px;right:36px;bottom:30px;padding:12px 18px;border-radius:12px;background:var(--soft);color:var(--ink);font:700 29px/1.25 'BVP'}
.s1-ok b{color:var(--acc)}
`,
  html: () => chapterHtml({
    id: 's1', n: 1, sub: 'Giúp Claude hiểu dự án', path: '~/du-an-moi', variant: 'iris',
    body: `                <div class="ln s1-in"><span class="p">› </span><span class="tx">/init</span><span class="cur"></span></div>
                <div class="ln"> </div>
                <div class="ln s1-st">${STAR}<span class="s1-st-a">Đang đọc dự án…</span><span class="s1-st-b ok">✓ Đã đọc 5 mục</span></div>
                <div class="s1-tree">
                  <div class="ln s1-f"><span class="d">├─ </span>src/</div>
                  <div class="ln s1-f"><span class="d">├─ </span>tests/</div>
                  <div class="ln s1-f"><span class="d">├─ </span>package.json</div>
                  <div class="ln s1-f"><span class="d">├─ </span>README.md</div>
                  <div class="ln s1-f"><span class="d">└─ </span>pyproject.toml</div>
                  <div class="s1-scan"></div>
                </div>
                <div class="ln"> </div>
                <div class="ln s1-w"><span class="a">●</span> Viết CLAUDE.md…</div>`,
    extras: `            <div class="card s1-card">
              <div class="s1-ch"># CLAUDE.md</div>
              <div class="s1-sec s1-r1"><b>## Cách chạy</b><code>npm run dev</code></div>
              <div class="s1-sec s1-r2"><b>## Test</b><code>npm test</code></div>
              <div class="s1-sec s1-r3"><b>## Quy ước</b><code>Python 3.12 · biến tiếng Anh</code></div>
              <div class="s1-ok"><b>✓</b> Lần sau Claude tự đọc file này</div>
            </div>`,
  }),
  js: (H) => {
    const { tl, $ } = H;
    H.chapter({ variant: 'iris', exit: 1.65, cmd: '/init' });
    const e = H.type('.s1-in .tx', 2.62, 16);
    tl.to($('.s1-in .cur'), { opacity: 0, duration: 0.01 }, e + 0.12);
    H.on('.s1-st', e + 0.15); H.off('.s1-st-b', 0); H.spin('.s1-st .star', e + 0.15, 4.5);
    H.wipe('.s1-f', 3.3, 0.18, 0.25);
    tl.fromTo($('.s1-scan'), { y: 0, opacity: 0 }, { y: 4 * 45, opacity: 1, duration: 1.1, ease: 'power1.inOut' }, 3.3);
    tl.to($('.s1-scan'), { opacity: 0, duration: 0.2 }, 4.42);
    H.off('.s1-st-a', 4.5); tl.to($('.s1-st-b'), { opacity: 1, duration: 0.04 }, 4.5); H.off('.s1-st .star', 4.5);
    H.wipe('.s1-w', 4.6);
    // CLAUDE.md flies out of the terminal
    tl.fromTo($('.s1-card'), { x: 320, y: 90, rotationY: -50, rotationZ: 7, scale: 0.7, opacity: 0, transformPerspective: 1400 },
      { x: 0, y: 0, rotationY: 0, rotationZ: -1.5, scale: 1, opacity: 1, duration: 0.85, ease: 'expo.out' }, 4.85);
    H.wipe('.s1-r1', 6.85); H.wipe('.s1-r2', 7.46); H.wipe('.s1-r3', 8.08);
    H.pop('.s1-ok', 9.15, 0, 0.7);
    tl.set($('.cam'), { transformOrigin: '738px 872px' }, 9.05);
    tl.to($('.cam'), { scale: 1.07, duration: 0.6, ease: 'expo.out' }, 9.05);
  },
  sfx: [[0.02, 'whoosh', 0.45], [0.42, 'typing', 0.25, 0.7], [1.7, 'whoosh-short', 0.3], [2.62, 'typing', 0.3, 0.75], [3.42, 'key-press', 0.5],
    [4.85, 'whoosh', 0.4], [6.85, 'pop', 0.28], [7.46, 'pop', 0.28], [8.08, 'pop', 0.28], [9.15, 'chime', 0.35]],
};

// ───────────────────────── 2 · /plan ─────────────────────────
const S2_FILES = [['login.tsx', 96, 640], ['routes.ts', 600, 612], ['auth.ts', 330, 760], ['Button.tsx', 680, 820], ['session.ts', 150, 930], ['login.test.ts', 560, 1010]];
export const s2 = {
  id: 's2', n: 2,
  css: `
.s2-a{position:absolute;left:34px;right:34px}
.s2-st-b{position:absolute;left:0;top:0}
.s2-box{border-left:5px solid var(--acc);background:var(--well);border-radius:6px 14px 14px 6px;padding:12px 22px}
.s2-btns span{display:inline-block;padding:4px 22px;border:2px solid var(--line);border-radius:10px;margin-right:18px;font:700 28px/44px 'JBM';color:var(--dim)}
.s2-btns .s2-b1{border-color:var(--on);color:var(--on);position:relative}
.s2-b1 .y{position:absolute;inset:0;padding:4px 0;border:0;margin:0;text-align:center;color:#fff;white-space:nowrap}
.s2-file{position:absolute;padding:8px 18px;border-radius:12px;background:var(--paper);font:700 28px/1.2 'JBM';color:var(--ink);
  box-shadow:0 18px 30px -14px rgba(19,22,40,.35);border:2px solid var(--border)}
.s2-file b{color:var(--accd)}
.s2-ptr{left:150px;top:990px}
`,
  html: () => chapterHtml({
    id: 's2', n: 2, sub: 'Lên kế hoạch trước khi sửa', path: '~/shop-app', variant: 'slash',
    body: `                <div class="ln s2-a s2-in" style="top:24px"><span class="p">› </span><span class="tx">/plan Thêm đăng nhập Google</span><span class="cur"></span></div>
                <div class="ln s2-a s2-st" style="top:69px">${STAR}<span class="s2-st-a">Đang khảo sát 6 file…</span><span class="s2-st-b ok">✓ Đã khảo sát 6 file</span></div>
                <div class="s2-a s2-box" style="top:128px">
                  <div class="ln a w s2-bt">Kế hoạch</div>
                  <div class="ln s2-pl">1. Sửa login.tsx, routes.ts</div>
                  <div class="ln s2-pl">2. Thêm nút “Đăng nhập Google”</div>
                  <div class="ln s2-pl">3. Viết test đăng nhập</div>
                  <div class="ln s2-rk"><span class="a w">Rủi ro:</span> phiên cũ bị đăng xuất</div>
                </div>
                <div class="ln s2-a s2-q" style="top:398px">Bắt đầu sửa?</div>
                <div class="s2-a s2-btns" style="top:446px"><span class="s2-b1">Duyệt<span class="y">✓ Duyệt</span></span><span>Sửa kế hoạch</span></div>
                <div class="ln s2-a s2-go" style="top:512px"><span class="a">●</span> Đang sửa login.tsx…</div>
                <div class="ln s2-a s2-go" style="top:557px"><span class="ok">✓</span> routes.ts</div>`,
    extras: S2_FILES.map(([f, x, y]) => `            <div class="s2-file" style="left:${x}px;top:${y}px"><b>▤</b> ${f}</div>`).join('\n') +
      `\n            <div class="ptr s2-ptr">${PTR}</div>`,
  }),
  data: { files: S2_FILES },
  js: (H, D) => {
    const { tl, $, $$ } = H;
    H.chapter({ variant: 'slash', exit: 1.68, cmd: '/plan' });
    // "đụng nhiều file": files burst around the terminal
    tl.fromTo($$('.s2-file'), { scale: 0.3, opacity: 0, rotation: (i) => (i % 2 ? 14 : -14) }, { scale: 1, opacity: 1, rotation: (i) => (i % 2 ? 3 : -3), duration: 0.45, ease: 'back.out(1.7)', stagger: 0.07 }, 2.5);
    const e = H.type('.s2-in .tx', 3.55, 30);
    tl.to($('.s2-in .cur'), { opacity: 0, duration: 0.01 }, e + 0.1);
    // "khảo sát": Claude pulls the files in
    H.on('.s2-st', 4.9); H.off('.s2-st-b', 0); H.spin('.s2-st .star', 4.9, 5.85);
    tl.to($$('.s2-file'), { x: (i) => 200 - D.files[i][1] - 90, y: (i) => 615 - D.files[i][2] - 24, scale: 0.15, opacity: 0, duration: 0.5, ease: 'power3.in', stagger: 0.06 }, 4.95);
    H.off('.s2-st-a', 5.85); tl.to($('.s2-st-b'), { opacity: 1, duration: 0.04 }, 5.85); H.off('.s2-st .star', 5.85);
    tl.fromTo($('.s2-box'), { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5, ease: 'power3.out' }, 5.85);
    H.wipe('.s2-pl', 6.8, 0.2);
    H.wipe('.s2-rk', 7.58);
    tl.fromTo($('.s2-rk'), { backgroundColor: 'rgba(242,139,130,0.35)' }, { backgroundColor: 'rgba(242,139,130,0)', duration: 0.9, ease: 'power2.out', immediateRender: false }, 7.62);
    H.wipe('.s2-q', 8.12); H.pop('.s2-btns', 8.18, 0, 0.85);
    // the viewer approves
    H.off('.s2-b1 .y', 0);
    tl.fromTo($('.s2-ptr'), { x: 760, y: 260, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 0.55, ease: 'power3.inOut' }, 8.18);
    tl.to($('.s2-ptr'), { scale: 0.82, duration: 0.06 }, 8.75).to($('.s2-ptr'), { scale: 1, duration: 0.14 }, 8.81);
    tl.to($('.s2-b1'), { backgroundColor: '#6F00FF', borderColor: '#6F00FF', color: '#6F00FF', scale: 0.93, duration: 0.06 }, 8.75).to($('.s2-b1'), { scale: 1, duration: 0.22, ease: 'back.out(3)' }, 8.81);
    tl.to($('.s2-b1 .y'), { opacity: 1, duration: 0.04 }, 8.77);
    tl.to($('.s2-ptr'), { opacity: 0, duration: 0.2 }, 9.35);
    H.wipe('.s2-go', 9.1, 0.45);
  },
  sfx: [[0.02, 'whoosh', 0.45], [0.42, 'typing', 0.25, 0.7], [1.72, 'whoosh-short', 0.3], [2.5, 'pop', 0.3], [3.55, 'typing', 0.3, 1.0],
    [4.6, 'key-press', 0.5], [4.95, 'whoosh-short', 0.3], [5.85, 'pop', 0.25], [7.58, 'notification', 0.18], [8.75, 'click', 0.6], [9.1, 'click-soft', 0.3]],
};

// ───────────────────────── 3 · /compact ─────────────────────────
const LOG = [
  ['p', 'Sửa lỗi đăng nhập'], ['s', 'Đã đọc auth.ts (312 dòng)'], ['x', '3 test lỗi'], ['p', 'Thử lại với JWT'],
  ['s', 'Sửa token.ts'], ['x', '1 test qua · 2 lỗi'], ['p', 'Lược đồ DB thế nào?'], ['s', 'Đọc schema.sql (480 dòng)'],
  ['d', '  users, orders, sessions…'], ['p', 'Log server nói gì?'], ['s', 'Đọc server.log (2.140 dòng)'], ['x', '/login trả 500'],
  ['p', 'Thử thêm lần nữa'], ['s', 'Sửa session.ts'], ['x', '/login vẫn trả 500'], ['p', 'Xem lại middleware'],
  ['s', 'Đọc middleware.ts (220 dòng)'], ['d', '  cookie, cors, rate-limit…'], ['p', 'Thêm log chi tiết'], ['s', 'Sửa logger.ts'],
  ['x', 'token hết hạn sớm'], ['p', 'Vậy sửa hạn token'], ['s', 'Sửa config.ts'], ['d', '  ...'],
];
export const s3 = {
  id: 's3', n: 3,
  css: `
.s3-a{position:absolute;left:34px;right:34px}
.s3-vp{position:absolute;left:34px;right:34px;top:24px;height:500px;overflow:hidden;transform-origin:50% 30%}
.s3-meter{position:absolute;right:34px;top:30px;display:flex;align-items:center;gap:14px;font:600 28px/1 'JBM';color:var(--dim);z-index:2;
  background:var(--term);padding:6px 0 6px 14px}
.s3-bar{width:190px;height:16px;border-radius:8px;background:var(--line);overflow:hidden}
.s3-fill{height:100%;width:34%;background:var(--acc);border-radius:8px}
.s3-pct{width:74px;text-align:right;color:var(--tx);font-weight:800}
.s3-sum{border:2px solid var(--line);border-radius:14px;padding:14px 22px;background:var(--well);transform-origin:50% 0%}
.s3-k{border-radius:6px;padding:0 6px;margin:0 -6px}
.s3-chip{left:520px;top:986px;transform-origin:0% 100%}
`,
  html: () => chapterHtml({
    id: 's3', n: 3, sub: 'Thu gọn phiên làm việc dài', path: '~/shop-app', variant: 'blinds',
    body: `                <div class="s3-meter">Ngữ cảnh <div class="s3-bar"><div class="s3-fill"></div></div><span class="s3-pct">34%</span></div>
                <div class="s3-vp"><div class="s3-log">
${LOG.map(([k, t]) => `                  <div class="ln">${k === 'p' ? '<span class="p">› </span>' + t : k === 's' ? '<span class="a">✻ </span>' + t : k === 'x' ? '<span class="bad">✗ </span>' + t : '<span class="d">' + t + '</span>'}</div>`).join('\n')}
                </div></div>
                <div class="s3-a s3-sum" style="top:70px">
                  <div class="ln a w">✻ Tóm tắt phiên</div>
                  <div class="ln">• Đang làm: đăng nhập bằng JWT</div>
                  <div class="ln"><span class="s3-k s3-k1">• Quyết định: JWT · bảng users, orders</span></div>
                  <div class="ln"><span class="s3-k s3-k2">• Lỗi đang sửa: /login trả 500</span></div>
                </div>
                <div class="ln s3-a s3-in1" style="top:572px"><span class="p">› </span><span class="tx">/compact</span><span class="cur"></span></div>
                <div class="ln s3-a s3-in2" style="top:572px"><span class="p">› </span><span class="tx">/compact giữ lại sơ đồ bảng</span><span class="cur"></span></div>`,
    extras: `            <div class="chip s3-chip">Dặn thêm <span class="hl">điều cần giữ</span> ↓</div>`,
  }),
  js: (H) => {
    const { tl, $, $$ } = H;
    H.chapter({ variant: 'blinds', exit: 1.85, cmd: '/compact' });
    // "chat lâu quá": the session scrolls on and on, context fills up
    tl.fromTo($('.s3-log'), { y: 0 }, { y: -(24 - 10) * 45, duration: 2.3, ease: 'power1.in' }, 2.0);
    H.count('.s3-pct', 34, 92, 2.05, 2.1, (v) => Math.round(v) + '%', 'power1.in');
    tl.fromTo($('.s3-fill'), { width: '34%' }, { width: '92%', duration: 2.1, ease: 'power1.in' }, 2.05);
    tl.to($('.s3-fill'), { backgroundColor: '#F28B82', duration: 0.3 }, 3.4);
    tl.to($('.s3-pct'), { color: '#F28B82', duration: 0.3 }, 3.4);
    tl.to($('.term'), { scale: 1.035, duration: 0.22, ease: 'power2.out' }, 3.05);
    tl.to($('.term'), { scale: 1, duration: 0.5, ease: 'power3.out' }, 3.3);
    // /compact
    H.off('.s3-in2', 0);
    const e = H.type('.s3-in1 .tx', 4.45, 22);
    tl.to($('.s3-in1 .cur'), { opacity: 0, duration: 0.01 }, e + 0.08);
    tl.to($('.s3-vp'), { scaleY: 0.04, opacity: 0, filter: 'blur(6px)', duration: 0.48, ease: 'power3.in' }, 4.95);
    tl.fromTo($('.s3-sum'), { scaleY: 0.05, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.55, ease: 'expo.out' }, 5.42);
    H.count('.s3-pct', 92, 9, 5.45, 0.85, (v) => Math.round(v) + '%');
    tl.to($('.s3-fill'), { width: '9%', backgroundColor: '#6F00FF', duration: 0.85, ease: 'power2.out' }, 5.45);
    tl.to($('.s3-pct'), { color: '#C9A7FF', duration: 0.3 }, 5.45);
    tl.fromTo($('.s3-k1'), { backgroundColor: 'rgba(111,0,255,0)' }, { backgroundColor: 'rgba(111,0,255,0.5)', duration: 0.3 }, 6.88);
    tl.fromTo($('.s3-k2'), { backgroundColor: 'rgba(111,0,255,0)' }, { backgroundColor: 'rgba(111,0,255,0.5)', duration: 0.3 }, 7.86);
    // "dặn thêm": compact with an instruction
    H.off('.s3-in1', 8.72); H.on('.s3-in2', 8.74);
    H.type('.s3-in2 .tx', 8.78, 30);
    H.pop('.s3-chip', 9.72, 0, 0.6); H.hl('.s3-chip .hl', 9.84);
    tl.set($('.cam'), { transformOrigin: '540px 1110px' }, 9.0);
    tl.to($('.cam'), { scale: 1.06, duration: 0.6, ease: 'expo.out' }, 9.0);
  },
  sfx: [[0.0, 'whoosh', 0.45], [0.42, 'typing', 0.25, 0.8], [1.9, 'whoosh-short', 0.3], [2.05, 'typing', 0.18, 2.2], [3.5, 'error', 0.22],
    [4.45, 'typing', 0.3, 0.45], [4.9, 'key-press', 0.5], [4.98, 'whoosh', 0.4], [5.45, 'pop', 0.3], [6.88, 'click-soft', 0.3], [7.86, 'click-soft', 0.3],
    [8.78, 'typing', 0.28, 0.9], [9.72, 'pop', 0.3]],
};
