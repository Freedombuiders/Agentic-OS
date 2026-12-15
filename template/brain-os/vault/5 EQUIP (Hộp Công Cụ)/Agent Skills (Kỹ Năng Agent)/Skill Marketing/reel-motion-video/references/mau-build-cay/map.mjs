// CONTENT of this video — rewrite per video. The engine (engine.mjs) does the drawing, camera and pen.
// Times come from the voice: bs(block) = start of SRT block, wt(block, 'phrase') = when that phrase is said.
import { roughRect, INK, PAPER, C } from './shared.mjs';
import { createMap, OVER, WIDE, HL } from './engine.mjs';

// n · label · accent (brand purple — branch colours are not data) · cell [col,row] · node (cell-local) · curve controls (world) · voice block that opens the branch
// Cells: 3 columns × 4 rows of 1080 × 1440; hub sits in the middle column (cells [1,1] + [1,2]).
// Node near the hub side of its cell; top row → node low (y≈1130), details above (y 320–1040); other rows → node high (y≈390), details below (to y≈1270).
// Landing safe area in a cell: x 70–1010 · y 320–1280 (brand label above, captions from y 1330).
export const BR = [
  { n: 1, name: 'Claude App', color: C.brand, cell: [0, 0], node: [760, 1130], c1: [1560, 2250], c2: [1180, 1250], blk: 4 },
  { n: 2, name: 'Cowork', color: C.brand, cell: [1, 0], node: [540, 1130], c1: [1630, 2300], c2: [1610, 1650], blk: 7 },
  { n: 3, name: 'Claude Code', color: C.brand, cell: [2, 0], node: [395, 1130], c1: [1690, 2250], c2: [2080, 1250], blk: 11, sub: 'cho dân lập trình', subAt: [650, 1102, 'l'] },
  { n: 4, name: 'Claude Science', color: C.brand, cell: [2, 1], node: [440, 390], c1: [1950, 2650], c2: [2150, 1760], blk: 15, sub: 'cho nhà nghiên cứu · beta' },
  { n: 5, name: 'Claude cho M365', color: C.brand, cell: [2, 2], node: [455, 390], c1: [1980, 2950], c2: [2150, 3150], blk: 17, sub: 'Microsoft 365' },
  { n: 6, name: 'Claude Tag', color: C.brand, cell: [2, 3], node: [380, 390], c1: [1790, 3400], c2: [2100, 4560], blk: 19, sub: 'đồng đội trong Slack · beta' },
  { n: 7, name: 'Models', color: C.brand, cell: [1, 3], node: [540, 390], c1: [1620, 3400], c2: [1625, 4100], blk: 21, sub: 'phần gốc · bộ não' },
  { n: 8, name: 'Chức năng', color: C.brand, cell: [0, 3], node: [720, 390], c1: [1450, 3400], c2: [1120, 4560], blk: 28, sub: 'dùng chung cho mọi nhánh' },
  { n: 9, name: 'Claude Platform', color: C.brand, cell: [0, 2], node: [700, 390], c1: [1260, 2950], c2: [1090, 3150], blk: 32, sub: 'cho developer' },
  { n: 10, name: 'Doanh nghiệp', color: C.brand, cell: [0, 1], node: [720, 390], c1: [1290, 2650], c2: [1100, 1760], blk: 35 },
];

// Styles for the content pieces of this video (engine styles live in engine.mjs → BASE_CSS).
export const CSS = `
.chat{position:absolute;width:800px;height:560px;background:${PAPER};border:4px solid ${INK};border-radius:34px;box-shadow:0 40px 70px -34px rgba(19,22,40,.38);padding:30px 34px}
.ch-hd{font:800 40px/1 'BVP';display:flex;align-items:center;gap:14px}
.ch-dot{width:26px;height:26px;border-radius:50%;background:${C.brand}}
.ch-mn{margin-left:auto;color:${C.control};letter-spacing:4px}
.ch-u{margin:38px 0 0 auto;width:fit-content;max-width:640px;background:${C.soft};border-radius:24px 24px 6px 24px;padding:18px 24px;font:500 32px/1.3 'BVP'}
.ch-u .tx{display:inline-block;white-space:nowrap}
.ch-a{margin-top:30px;display:flex;flex-direction:column;gap:16px}
.ch-a i{display:block;height:20px;border-radius:10px;background:${C.border};transform-origin:0 50%}
.ch-in{position:absolute;left:34px;right:34px;bottom:30px;height:86px;border:3px solid ${C.border};border-radius:22px;font:500 30px/80px 'BVP';color:${C.control};padding-left:24px}
.ch-in b{position:absolute;right:14px;top:12px;width:56px;height:56px;border-radius:50%;background:${C.brand}}
.leaf{position:absolute;width:220px;height:220px;opacity:0}
.note{position:absolute;background:${C.soft};border-left:10px solid ${C.brand};border-radius:12px;padding:22px 30px;font:600 36px/1.3 'BVP';color:${INK};box-shadow:0 22px 36px -26px rgba(19,22,40,.4);opacity:0;white-space:nowrap}
.pbar{position:absolute;width:250px;height:24px;border:3px solid;border-radius:12px;overflow:hidden;opacity:0;background:${PAPER}}
.pbar i{display:block;height:100%}
.orb{position:absolute;left:-17px;top:-17px;width:34px;height:34px;border-radius:50%;opacity:0;border:6px solid ${C.soft}}
.tile{position:absolute;width:210px;height:170px;border:5px solid;border-radius:22px;background:${PAPER};display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 18px 30px -20px rgba(19,22,40,.35);opacity:0}
.tile b{font:800 80px/1 'BVP'}
.tile span{font:600 30px/1.2 'BVP';color:${INK};margin-top:8px}
.slack{position:absolute;width:920px;height:720px;background:${PAPER};border:4px solid ${INK};border-radius:28px;box-shadow:0 40px 60px -36px rgba(19,22,40,.42);overflow:hidden;opacity:0}
.sl-hd{height:84px;border-bottom:3px solid ${C.border};background:${C.surface};font:800 38px/84px 'BVP';padding:0 30px;color:${INK}}
.sl-hd span{color:${C.brand};margin-right:6px}
.sl-hd em{float:right;font:500 28px/84px 'BVP';color:${C.muted};font-style:normal}
.sl-m{position:absolute;left:28px;right:28px;height:112px;display:flex;gap:20px;opacity:0}
.av{flex:none;width:68px;height:68px;border-radius:16px;font:800 34px/68px 'BVP';text-align:center;color:#fff}
.av.claude{background:${C.brand}}.av.lan{background:${INK}}.av.minh{background:${C.muted}}
.sl-n{font:800 30px/1.2 'BVP';color:${INK}}
.sl-n em{font:500 28px 'BVP';color:${C.muted};font-style:normal;margin-left:12px}
.sl-t{font:500 30px/1.3 'BVP';color:${INK};margin-top:6px;white-space:nowrap}
.sl-t b{color:${C.hover};background:${C.soft};border-radius:6px;padding:0 4px;font-weight:600}
.sl-t i{color:${C.muted}}
.bar{position:absolute;width:130px;border:5px solid ${INK};border-bottom:none;border-radius:10px 10px 0 0;background:repeating-linear-gradient(135deg,var(--c) 0 10px,transparent 10px 20px)}
.bar.locked{border:5px dashed ${C.error};border-bottom:none;background:repeating-linear-gradient(135deg,rgba(180,35,24,.22) 0 10px,transparent 10px 20px)}
.dev{position:absolute;width:940px;height:145px;background:${INK};border-radius:22px;box-shadow:0 26px 40px -26px rgba(19,22,40,.55);padding:20px 30px;opacity:0}
.dev b{font:700 40px/1.2 'BVP';color:${PAPER}}
.dev em{position:absolute;right:30px;top:24px;font:500 34px/1.2 'BVP';color:${C.mutedDark};font-style:normal}
.dev code{display:block;margin-top:16px;font:500 28px/1.2 'JBM';color:${C.onDark};white-space:nowrap}
.dev code .tx{display:inline-block}
.s1a{font-size:54px;line-height:1.2;color:${INK}}
.s1a s{text-decoration-color:${C.error};text-decoration-thickness:5px}
.s1b{font-size:60px;line-height:1.25;color:${INK};margin-top:10px}
.s2a{font-size:84px;line-height:1.2;color:${PAPER}}
.s2b{font-size:44px;color:${C.onDark};margin-top:26px}
`;

export function buildMap(B, TOTAL) {
  const M = createMap({ B, TOTAL, branches: BR, hubLabel: 'Anthropic', start: [1620, 2900] });
  const { wt, bs, be, r2, id, svg, html, hud, fx, op, text, icon, path, draw, write, pop, fadeIn, fadeOut, chip, showChip, hlSweep, arrow,
    camTo, drift, flightAt, G, drawHub, showSkeleton, openBranch, pulse, setCell } = M;

  // ── intro: the chat box is only a leaf ──
  setCell(0);
  html(`<div id="chat" class="chat" style="left:1220px;top:2730px">
    <div class="ch-hd"><span class="ch-dot"></span>Claude<span class="ch-mn">•••</span></div>
    <div class="ch-u"><span class="tx">Viết giúp mình email xin nghỉ phép</span></div>
    <div class="ch-a"><i style="width:88%"></i><i style="width:72%"></i><i style="width:46%"></i></div>
    <div class="ch-in">Hỏi Claude bất cứ điều gì…<b></b></div></div>`);
  const a1 = text(1620, 2510, 'Anthropic =<br><span id="a1k">khung chat?</span>', 'lbl', { align: 'c', size: 80, style: 'font-weight:800;line-height:1.2' });
  const strike = path('M1360 2674 C1530 2660 1700 2668 1880 2654', C.error, 8); // through 'khung chat?' (line 2 of the hook)
  const a2 = text(1620, 3150, 'chỉ là 1 chiếc lá thôi', 'lbl', { align: 'c', size: 64, color: C.brand });
  html(`<div id="leaf" class="leaf" style="left:1510px;top:2900px"><svg viewBox="0 0 100 100" width="220" height="220"><path d="M14 86 C14 42 48 14 88 12 C86 52 60 84 14 86 Z" fill="${C.soft}" stroke="${C.brand}" stroke-width="3.5" stroke-linejoin="round"/><path d="M14 86 C36 64 56 44 76 26" stroke="${C.brand}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M14 86 L6 94" stroke="${C.brand}" stroke-width="3.5" stroke-linecap="round"/></svg></div>`);

  drift(0, 5.33, 1.04);
  op({ k: 'ft', s: '#chat', t: 0, d: 0.55, a: { scale: 0.94 }, b: { scale: 1 }, e: 'power2.out' });
  op({ k: 'ft', s: '.ch-u .tx', t: 0.35, d: 0.9, a: { clipPath: 'inset(0% 101% 0% 0%)' }, b: { clipPath: 'inset(0% 0% 0% 0%)' }, e: 'none' });
  op({ k: 'ft', s: '.ch-a i', t: 1.45, d: 0.35, a: { scaleX: 0 }, b: { scaleX: 1 }, e: 'power2.out', g: 0.18 });
  write(a1, 0.2, 0.7);
  fx(0.35, 'typing', 0.16, 1.0); fx(0.2, 'pen-short', 0.2); fx(1.5, 'click-soft', 0.25);
  draw(strike, 3.47, 0.3); fx(3.47, 'pen-short', 0.3);
  op({ k: 'ft', s: '#chat', t: 3.75, d: 0.5, a: { scale: 1, rotation: 0, opacity: 1 }, b: { scale: 0.08, rotation: -22, opacity: 0 }, e: 'power3.in', ir: false });
  op({ k: 'ft', s: '#leaf', t: 4.05, d: 0.55, a: { scale: 0, rotation: -40, opacity: 0 }, b: { scale: 1, rotation: 0, opacity: 1 }, e: 'back.out(2.2)' });
  fx(4.05, 'sparkle', 0.32); fx(3.75, 'whoosh-short', 0.25);
  write(a2, 4.35, 0.55);
  fadeOut(`#${a1}, #${a2}, #${strike}`, 5.3, 0.3);
  camTo(5.33, 1.12, WIDE.F, WIDE.s, { dip: 1, rot: 0 }); fx(5.33, 'whoosh', 0.3);
  drawHub(5.5);
  const leafAt = [G[0].N[0] + G[0].rx + 18, G[0].N[1] - 74];
  op({ k: 'ft', s: '#leaf', t: 5.65, d: 1.0, a: { x: 0, y: 0, scale: 1, rotation: 0 }, b: { x: leafAt[0] - 1620, y: leafAt[1] - 3010, scale: 0.55, rotation: 18 }, e: 'power2.inOut', ir: false });
  showSkeleton(6.0);
  fx(6.02, 'impact-bass-1', 0.28); fx(6.1, 'pen-short', 0.18); fx(6.4, 'pen-short', 0.15);
  drift(5.33 + 1.12, flightAt(1), 1.025);

  // ── 1 · Claude App ──
  let g = G[0]; let land = openBranch(g); let { X, Y, color: col } = g;
  [['web', 150, 'web', 'trên web'], ['laptop', 475, 'máy tính', 'máy tính'], ['phone', 800, 'điện thoại', 'điện thoại']].forEach(([ic, x, lab, ph]) => {
    const t0 = wt(5, ph); draw(icon(ic, X(x), Y(330), 130, col, { sw: 6 }), t0, 0.45); fx(t0, 'pen-short', 0.2);
    write(text(X(x + 65), Y(462), lab, 'ph', { align: 'c', size: 44, w: 320 }), t0 + 0.25);
  });
  [['chat', 'Chat', 100, 560, 'chat'], ['search', 'Nghiên cứu', 520, 560, 'nghiên cứu'], ['doc', 'Đọc tài liệu', 100, 680, 'đọc tài liệu'], ['mic', 'Nói bằng giọng', 520, 680, 'nói chuyện']].forEach(([ic, lab, x, y, ph]) => {
    const t0 = wt(5, ph); draw(icon(ic, X(x), Y(y), 90, INK), t0, 0.4); fx(t0, 'pen-short', 0.16);
    write(text(X(x + 108), Y(y + 14), lab, 'ph', { size: 46 }), t0 + 0.12);
  });
  draw(icon('waves', X(537), Y(678), 90, col), wt(5, 'nói chuyện') + 0.45, 0.35);
  [['Free', 165, 42, 'free'], ['Pro', 370, 52, 'pro'], ['Max', 595, 62, 'max']].forEach(([lab, x, size, ph]) => { showChip(chip(X(x), Y(860), lab, col, { size, font: 'lbl' }), wt(6, ph)); fx(wt(6, ph), 'pop', 0.2); });
  {
    const t0 = wt(6, 'đây là cửa chính');
    const glow = id('gl'); svg('icons', `<rect id="${glow}" x="${X(845)}" y="${Y(794)}" width="${120}" height="${132}" fill="${C.soft}" opacity="0"/>`);
    draw(icon('door', X(822), Y(782), 150, INK, { sw: 6 }), t0, 0.4);
    const leaf = icon('doorLeaf', X(822), Y(782), 150, col, { sw: 6, fill: PAPER });
    fadeIn(`#${leaf}`, t0 + 0.1, 0.2);
    op({ k: 'ft', s: `#${leaf}`, t: r2(t0 + 0.55), d: 0.6, a: { scaleX: 1 }, b: { scaleX: 0.28 }, e: 'power2.inOut', o: '0% 50%' });
    fadeIn(`#${glow}`, t0 + 0.6, 0.4, 1);
    write(text(X(880), Y(944), 'cửa chính', 'lbl', { align: 'c', size: 44, color: col, w: 360 }), t0 + 0.7);
    fx(t0 + 0.55, 'whoosh-short', 0.2);
  }
  drift(land, flightAt(2));

  // ── 2 · Cowork ──
  g = G[1]; land = openBranch(g); ({ X, Y, color: col } = g);
  {
    const hoi = text(X(170), Y(334), 'hỏi', 'ph', { size: 68, color: C.muted }); write(hoi, bs(8) + 0.15, 0.3);
    const st = path(`M${X(160)} ${Y(384)} C${X(200)} ${Y(378)} ${X(245)} ${Y(380)} ${X(290)} ${Y(374)}`, C.error, 8); draw(st, wt(8, 'không hỏi') + 0.35, 0.25); fx(wt(8, 'không hỏi') + 0.35, 'pen-short', 0.25);
    draw(icon('arrowR', X(320), Y(322), 110, INK), wt(8, 'mà giao việc') - 0.25, 0.35);
    write(text(X(460), Y(322), 'giao việc', 'lbl', { size: 80, color: col }), wt(8, 'mà giao việc')); fx(wt(8, 'mà giao việc'), 'pop', 0.22);
    const note = id('nt');
    html(`<div id="${note}" class="note" style="left:${X(90)}px;top:${Y(450)}px;width:900px">“Đọc hết thư mục này, làm báo cáo cho anh”</div>`);
    pop(`#${note}`, bs(9) + 0.05, { from: 0.8, rot: -2, y: 30 }); fx(bs(9) + 0.05, 'pop', 0.25);
    const steps = [['plan', 105, 'kế hoạch', 'lên kế hoạch'], ['folder', 335, 'mở file', 'mở file'], ['globe', 565, 'trình duyệt', 'dùng trình duyệt'], ['report', 795, 'kết quả', 'nộp kết quả']];
    steps.forEach(([ic, x, lab, ph], k) => {
      const t0 = wt(9, ph); draw(icon(ic, X(x), Y(585), 110, INK), t0, 0.4); fx(t0, 'pen-short', 0.16);
      write(text(X(x + 55), Y(700), lab, 'ph', { align: 'c', size: 40, w: 300 }), t0 + 0.15);
      const ck = icon('check', X(x + 84), Y(568), 44, col, { sw: 7 }); draw(ck, t0 + 0.45, 0.25); fx(t0 + 0.45, 'click-soft', 0.2);
      if (k < 3) draw(icon('arrowR', X(x + 122), Y(614), 52, C.control, { sw: 4 }), t0 + 0.3, 0.25);
    });
    const t10 = wt(10, 'gập laptop');
    draw(icon('laptopBase', X(120), Y(790), 160, INK, { sw: 6 }), t10 - 0.1, 0.3);
    const lid = icon('laptopLid', X(120), Y(790), 160, INK, { sw: 6, fill: PAPER }); draw(lid, t10 - 0.1, 0.3); fadeIn(`#${lid}`, t10 - 0.1, 0.15);
    op({ k: 'ft', s: `#${lid}`, t: r2(t10 + 0.45), d: 0.45, a: { scaleY: 1 }, b: { scaleY: 0.05 }, e: 'power2.in', o: '50% 100%' }); fx(t10 + 0.8, 'click', 0.22);
    pop(`#${text(X(290), Y(800), 'z z', 'ph', { size: 44, color: C.muted })}`, t10 + 0.95, { from: 0.4 });
    const tc = wt(10, 'việc vẫn chạy');
    fadeIn(`#${path(`M${X(300)} ${Y(900)} C${X(370)} ${Y(862)} ${X(450)} ${Y(862)} ${X(545)} ${Y(880)}`, C.control, 4, { attr: 'stroke-dasharray="10 12" opacity="0"' })}`, tc - 0.2, 0.3);
    draw(icon('cloud', X(560), Y(770), 170, col, { sw: 6 }), tc, 0.45); fx(tc, 'pen-short', 0.2);
    const bar = id('pb');
    html(`<div id="${bar}" class="pbar" style="left:${X(585)}px;top:${Y(915)}px;border-color:${col}"><i style="background:${col}"></i></div>`);
    fadeIn(`#${bar}`, tc + 0.3, 0.2);
    op({ k: 'ft', s: `#${bar} i`, t: r2(tc + 0.3), d: r2(flightAt(3) - tc), a: { scaleX: 0 }, b: { scaleX: 1 }, e: 'none', o: '0% 50%' });
    write(text(X(585), Y(952), 'vẫn chạy trên cloud', 'ph', { size: 40, color: col }), tc + 0.45);
    pop(`#${text(X(800), Y(800), 'beta', 'ph tag', { size: 32 })}`, tc + 0.6);
  }
  drift(land, flightAt(3));

  // ── 3 · Claude Code ──
  g = G[2]; land = openBranch(g); ({ X, Y, color: col } = g);
  {
    const task = chip(X(540), Y(555), 'task', col, { size: 46, font: 'lbl' }); showChip(task, bs(12)); fx(bs(12), 'pop', 0.2);
    const L4 = [['đọc dự án', 540, 323, 'đọc cả dự án'], ['sửa code', 830, 533, 'sửa code'], ['chạy test', 540, 743, 'chạy test'], ['tự sửa lỗi', 250, 533, 'lỗi thì tự sửa']];
    const arcs = [[[650, 383], [780, 395], [812, 485]], [[812, 610], [780, 703], [650, 733]], [[430, 733], [300, 703], [268, 610]], [[268, 485], [300, 395], [430, 383]]];
    L4.forEach(([lab, x, y, ph], k) => {
      const t0 = wt(12, ph); write(text(X(x), Y(y), lab, 'ph', { align: 'c', size: 50, w: 400 }), t0); fx(t0, 'pen-short', 0.14);
      const [p0, c, p1] = arcs[k]; draw(arrow([X(p0[0]), Y(p0[1])], [X(c[0]), Y(c[1])], [X(p1[0]), Y(p1[1])], col, 5), t0 + 0.2, 0.3);
    });
    const orbit = id('ob');
    svg('icons', `<path id="${orbit}" d="M${X(540)} ${Y(403)} A152 152 0 1 1 ${X(539.9)} ${Y(403)} Z" fill="none" stroke="none"/>`);
    html(`<div id="orb" class="orb" style="background:${col}"></div>`);
    fadeIn('#orb', be(12) - 0.2, 0.2);
    op({ k: 'mp', s: '#orb', p: `#${orbit}`, t: r2(be(12) - 0.2), d: r2(flightAt(4) - be(12) + 0.6), e: 'none', end: 3.2 });
    [['terminal', 180, 'terminal'], ['IDE', 395, 'trình soạn code'], ['web', 580, 'trên web'], ['Slack', 780, 'slack']].forEach(([lab, x, ph]) => { showChip(chip(X(x), Y(860), lab, col, { size: 44 }), wt(13, ph)); fx(wt(13, ph), 'pop', 0.18); });
    const t14 = bs(14);
    draw(icon('shield', X(70), Y(935), 110, col, { sw: 6 }), t14, 0.45); fx(t14, 'pen-short', 0.2);
    write(text(X(200), Y(940), 'Code Review', 'lbl', { size: 46 }), t14 + 0.15);
    write(text(X(202), Y(996), 'một đội agent soát lỗi', 'ph', { size: 38, color: C.muted }), wt(14, 'một đội agent'));
    const tA = wt(14, 'một đội agent');
    [640, 712, 784].forEach((x, k) => { const r = icon('robot', X(x), Y(932), 64, INK, { sw: 5 }); pop(`#${r}`, tA + k * 0.12, { from: 0.3 }); });
    fx(tA, 'pop', 0.2);
    const tB = wt(14, 'soát lỗi');
    const bug = icon('bug', X(866), Y(932), 64, C.error, { sw: 6 }); pop(`#${bug}`, tB, { from: 0.3 });
    draw(path(`M${X(862)} ${Y(928)} L${X(940)} ${Y(1004)} M${X(940)} ${Y(928)} L${X(862)} ${Y(1004)}`, C.error, 7), tB + 0.45, 0.3); fx(tB + 0.45, 'click-soft', 0.25);
    write(text(X(640), Y(1010), '✓ production', 'ph', { size: 38, color: C.success }), wt(14, 'production'));
  }
  drift(land, flightAt(4));

  // ── 4 · Claude Science ──
  g = G[3]; land = openBranch(g); ({ X, Y, color: col } = g);
  {
    const rows = [['database', 590, 'hàng chục kho dữ liệu khoa học', 'nối sẵn'], ['chart', 780, 'phân tích số liệu', 'phân tích'], ['flask', 970, 'chạy mô phỏng', 'chạy mô phỏng'], ['search', 1160, 'agent kiểm lại trích dẫn', 'có agent']];
    rows.forEach(([ic, y, lab, ph]) => {
      const t0 = wt(16, ph); draw(icon(ic, X(100), Y(y), 120, col, { sw: 6 }), t0, 0.45); fx(t0, 'pen-short', 0.18);
      write(text(X(262), Y(y + 32), lab, 'ph', { size: 46 }), t0 + 0.15);
      if (ic === 'chart') draw(icon('chartLine', X(100), Y(y), 120, INK, { sw: 7 }), t0 + 0.35, 0.8);
      if (ic === 'flask') { const bb = id('bb'); svg('icons', `<g id="${bb}">${[[150, 1065], [168, 1040], [140, 1020]].map(([x, yy], k) => `<circle cx="${X(x)}" cy="${Y(yy)}" r="${7 - k}" fill="none" stroke="${col}" stroke-width="3"/>`).join('')}</g>`); op({ k: 'ft', s: `#${bb} circle`, t: r2(t0 + 0.4), d: 0.9, a: { opacity: 0, y: 20 }, b: { opacity: 1, y: -18 }, e: 'power1.out', g: 0.15 }); }
      if (ic === 'search') { draw(icon('check', X(122), Y(y + 18), 52, C.success, { sw: 8 }), t0 + 0.5, 0.25); pop(`#${text(X(830), Y(y + 36), '[1] ✓', 'lbl', { size: 36, color: C.success })}`, t0 + 0.65); fx(t0 + 0.55, 'click-soft', 0.2); }
    });
  }
  drift(land, flightAt(5));

  // ── 5 · Claude cho Microsoft 365 ──
  g = G[4]; land = openBranch(g); ({ X, Y, color: col } = g);
  {
    [['W', 'Word', '#2B579A', 75, 'word'], ['X', 'Excel', '#1F7A45', 310, 'excel'], ['P', 'PowerPoint', '#C2461F', 545, 'powerpoint'], ['O', 'Outlook', '#0F6CBD', 780, 'outlook']].forEach(([L1, nm, c, x, ph]) => {
      const tl = id('tl');
      html(`<div id="${tl}" class="tile" style="left:${X(x)}px;top:${Y(570)}px;border-color:${c}"><b style="color:${c}">${L1}</b><span>${nm}</span></div>`);
      pop(`#${tl}`, wt(18, ph), { from: 0.5 }); fx(wt(18, ph), 'pop', 0.18);
    });
    const tA = wt(18, 'tài liệu thành slide');
    draw(icon('doc', X(90), Y(790), 110, INK), tA, 0.35); draw(icon('arrowR', X(212), Y(808), 76, C.muted, { sw: 4 }), tA + 0.25, 0.2); draw(icon('slide', X(300), Y(790), 110, col, { sw: 6 }), tA + 0.35, 0.4);
    write(text(X(450), Y(814), 'tài liệu → slide', 'ph', { size: 52 }), tA + 0.2); fx(tA, 'pen-short', 0.18);
    const tB = wt(18, 'làm bảng tính');
    draw(icon('table', X(90), Y(930), 110, INK), tB, 0.4);
    const cells = id('cl'); svg('icons', `<g id="${cells}" fill="${col}" opacity="0.45">${[[0, 0], [1, 1], [2, 0], [1, 2]].map(([cx, cy]) => `<rect x="${X(90 + 13 + cx * 27.5)}" y="${Y(930 + 20 + cy * 23)}" width="26" height="21"/>`).join('')}</g>`);
    op({ k: 'ft', s: `#${cells} rect`, t: r2(tB + 0.35), d: 0.2, a: { opacity: 0 }, b: { opacity: 1 }, e: 'none', g: 0.1 });
    write(text(X(240), Y(954), 'làm bảng tính', 'ph', { size: 52 }), tB + 0.15); fx(tB, 'pen-short', 0.18);
    const tC = wt(18, 'soạn email');
    draw(icon('mail', X(90), Y(1070), 110, INK), tC, 0.4);
    write(text(X(240), Y(1094), 'soạn email', 'ph', { size: 52 }), tC + 0.15); fx(tC, 'pen-short', 0.18);
    pop(`#${text(X(560), Y(1100), '✓ gửi', 'ph', { size: 42, color: C.success })}`, tC + 0.7, { from: 0.4 });
  }
  drift(land, flightAt(6));

  // ── 6 · Claude Tag ──
  g = G[5]; land = openBranch(g); ({ X, Y, color: col } = g);
  {
    const card = id('sl');
    const msgs = [
      ['claude', 'Claude', '<i>đã vào kênh #team-marketing</i>', bs(20) + 0.1],
      ['lan', 'Lan', '<b>@Claude</b> tóm tắt cuộc họp sáng nay giúp mình', wt(20, 'cả team') - 0.35],
      ['claude', 'Claude', 'Xong: 5 ý chính + 3 việc cần làm ✓', wt(20, 'cả team') + 0.45],
      ['minh', 'Minh', '<b>@Claude</b> nhắc cả team tiến độ vào thứ Sáu', wt(20, 'nhờ nó nhắc') - 0.45],
      ['claude', 'Claude', 'Đã đặt nhắc 9:00 thứ Sáu ✓', wt(20, 'nhờ nó nhắc') + 0.15],
    ];
    html(`<div id="${card}" class="slack" style="left:${X(80)}px;top:${Y(560)}px">
      <div class="sl-hd"><span>#</span> team-marketing<em>8 thành viên</em></div>
      ${msgs.map(([who, nm, msg], k) => `<div class="sl-m m${k}" style="top:${96 + k * 122}px"><div class="av ${who}">${who === 'claude' ? '✳' : nm[0]}</div><div class="sl-b"><div class="sl-n">${nm}<em>${['9:01', '9:02', '9:02', '9:04', '9:04'][k]}</em></div><div class="sl-t">${msg}</div></div></div>`).join('')}
    </div>`);
    pop(`#${card}`, bs(20) - 0.1, { from: 0.85, y: 40, e: 'expo.out' });
    msgs.forEach(([who], k) => { op({ k: 'ft', s: `#${card} .m${k}`, t: r2(msgs[k][3]), d: 0.35, a: { opacity: 0, y: 24 }, b: { opacity: 1, y: 0 }, e: 'power3.out' }); fx(msgs[k][3], who === 'claude' ? 'pop' : 'notification', who === 'claude' ? 0.18 : 0.16, 0.8); });
  }
  drift(land, flightAt(7));

  // ── 7 · Models (the root) ──
  g = G[6]; land = openBranch(g); ({ X, Y, color: col } = g);
  {
    draw(path(roughRect(X(80), Y(1202), 920, 0.1, 77).split(' L')[0] + ` L${X(1000)} ${Y(1200)}`, INK, 6), bs(22) - 0.5, 0.4);
    const M = [['Haiku', 170, 'rgba(111,0,255,.22)', ['nhanh, rẻ']], ['Sonnet', 260, 'rgba(111,0,255,.4)', ['hằng ngày']], ['Opus', 360, 'rgba(111,0,255,.62)', ['việc khó']], ['Fable', 470, C.brand, ['mạnh nhất', 'mở cho mọi người']], ['Mythos', 560, C.error, ['chỉ nhóm bảo mật', 'được duyệt']]];
    M.forEach(([nm, h, c, tags], k) => {
      const t0 = bs(22 + k); const x = 115 + k * 180; const bar = id('bar');
      html(`<div id="${bar}" class="bar${nm === 'Mythos' ? ' locked' : ''}" style="left:${X(x)}px;top:${Y(1200 - h)}px;height:${h}px;--c:${c}"></div>`);
      op({ k: 'ft', s: `#${bar}`, t: r2(t0), d: 0.6, a: { scaleY: 0 }, b: { scaleY: 1 }, e: 'back.out(1.4)', o: '50% 100%' });
      write(text(X(x + 65), Y(1216), nm, 'lbl', { align: 'c', size: 42, w: 300 }), t0 + 0.1);
      tags.forEach((tg, j) => pop(`#${text(X(x + 65 - (nm === 'Mythos' ? 50 : 0)), Y(1200 - h - 58 - (tags.length - 1 - j) * 44), tg, 'ph', { align: 'c', size: j ? 30 : 34, w: 360, color: j ? C.muted : INK })}`, t0 + 0.35 + j * 0.15, { from: 0.6 }));
      fx(t0, nm === 'Fable' || nm === 'Mythos' ? 'sparkle' : 'pop', 0.22);
      if (nm === 'Mythos') { const lk = icon('lock', X(x + 25), Y(1200 - h + 60), 80, C.error, { sw: 7 }); draw(lk, t0 + 0.5, 0.4); fx(t0 + 0.7, 'click', 0.25); }
    });
    // "every branch runs on these models": pull back, sap rises from the root and feeds the tree
    const t27 = bs(27);
    camTo(t27 - 0.05, 0.9, WIDE.F, WIDE.s, { dip: 1, rot: 0 }); fx(t27, 'whoosh', 0.25);
    pulse(g, t27 + 0.45, 0.6, { reverse: true });
    G.slice(0, 6).forEach((h, k) => pulse(h, t27 + 1.0 + k * 0.05, 0.75));
    fx(t27 + 1.0, 'sparkle', 0.28);
    drift(t27 + 0.85, flightAt(8), 1.02);
  }

  // ── 8 · Chức năng dùng chung ──
  g = G[7]; land = openBranch(g); ({ X, Y, color: col } = g);
  {
    const t29 = bs(29);
    draw(icon('plug', X(70), Y(590), 130, col, { sw: 6 }), t29, 0.45); fx(t29, 'pen-short', 0.2);
    write(text(X(240), Y(592), 'Connectors', 'lbl', { size: 56 }), t29 + 0.1);
    write(text(X(592), Y(612), 'chạy bằng MCP', 'ph', { size: 30, color: C.muted }), t29 + 0.5);
    [['Drive', 240, 'đờ rai'], ['GitHub', 420, 'github'], ['Slack', 620, 'slack']].forEach(([nm, x, ph]) => { const p = id('pill'); html(`<div id="${p}" class="pill" style="left:${X(x)}px;top:${Y(674)}px;border-color:${col}">${nm}</div>`); pop(`#${p}`, wt(29, ph), { from: 0.4 }); fx(wt(29, ph), 'pop', 0.16); });
    pop(`#${icon('spark', X(106), Y(726), 56, C.brand, { sw: 7 })}`, wt(29, 'đờ rai') + 0.1, { from: 0.2 });
    const t30 = bs(30);
    draw(icon('book', X(70), Y(830), 130, col, { sw: 6 }), t30, 0.45); fx(t30, 'pen-short', 0.2);
    write(text(X(240), Y(832), 'Skills', 'lbl', { size: 56 }), t30 + 0.1);
    write(text(X(240), Y(910), 'dạy Claude làm đúng cách của team', 'ph', { size: 40 }), wt(30, 'dạy claude'));
    const t31 = bs(31);
    const box = icon('box', X(70), Y(1070), 130, col, { sw: 6 }); draw(box, t31, 0.45); fx(t31, 'pen-short', 0.2);
    write(text(X(240), Y(1072), 'Plugins', 'lbl', { size: 56 }), t31 + 0.1);
    [['Skills', 600], ['Connectors', 760]].forEach(([nm, x], k) => {
      const p = id('pill'); html(`<div id="${p}" class="pill" style="left:${X(x)}px;top:${Y(1080)}px;border-color:${col}">${nm}</div>`);
      pop(`#${p}`, t31 + 0.15 + k * 0.1, { from: 0.4 });
      op({ k: 'ft', s: `#${p}`, t: r2(t31 + 0.75 + k * 0.08), d: 0.5, a: { x: 0, y: 0, scale: 1, opacity: 1 }, b: { x: X(120) - X(x), y: 20, scale: 0.2, opacity: 0 }, e: 'power2.in', ir: false });
    });
    op({ k: 'ft', s: `#${box}`, t: r2(t31 + 1.25), d: 0.4, a: { scale: 1.18 }, b: { scale: 1 }, e: 'back.out(3)', o: '50% 50%' }); fx(t31 + 1.25, 'pop', 0.22);
    write(text(X(240), Y(1148), 'gói Skills + Connectors', 'ph', { size: 44 }), t31 + 1.0);
    write(text(X(240), Y(1202), 'cài 1 lần → cả team dùng', 'ph', { size: 44, color: col }), wt(31, 'cài một lần'));
  }
  drift(land, flightAt(9));

  // ── 9 · Claude Platform ──
  g = G[8]; land = openBranch(g); ({ X, Y, color: col } = g);
  {
    [['Claude API', 'gọi model', 'client.messages.create(…)', 'ây pi ai'], ['Agent SDK', 'tự dựng agent', 'from claude_agent_sdk import query', 'agent ét'], ['Managed Agents', 'Anthropic chạy giùm', 'sandbox · lưu tiến độ · theo dõi', 'managed']].forEach(([tt, ds, code, ph], k) => {
      const c = id('cd'); const t0 = wt(33, ph);
      html(`<div id="${c}" class="dev" style="left:${X(70)}px;top:${Y(570 + k * 165)}px"><b>${tt}</b><em>${ds}</em><code><span class="tx">${code}</span></code></div>`);
      op({ k: 'ft', s: `#${c}`, t: r2(t0), d: 0.5, a: { opacity: 0, y: 50, rotationX: 30, transformPerspective: 1400 }, b: { opacity: 1, y: 0, rotationX: 0 }, e: 'expo.out' });
      op({ k: 'ft', s: `#${c} code .tx`, t: r2(t0 + 0.3), d: 0.75, a: { clipPath: 'inset(0% 101% 0% 0%)' }, b: { clipPath: 'inset(0% 0% 0% 0%)' }, e: 'steps(24)' });
      fx(t0, 'whoosh-short', 0.18); fx(t0 + 0.3, 'typing', 0.12, 0.75);
    });
    const t34 = bs(34);
    draw(path(roughRect(X(70), Y(1085), 940, 160, 91), col, 5), t34, 0.5);
    draw(icon('upload', X(100), Y(1110), 110, col, { sw: 6 }), t34 + 0.2, 0.4); fx(t34, 'pen-short', 0.22);
    write(text(X(250), Y(1175), 'nộp plugin cho người khác dùng', 'ph', { size: 42, color: C.muted }), t34 + 0.3);
    write(text(X(250), Y(1105), 'Build for Claude', 'lbl', { size: 50 }), wt(34, 'có build'));
    fx(wt(34, 'có build'), 'pop', 0.22);
  }
  drift(land, flightAt(10));

  // ── 10 · Doanh nghiệp ──
  g = G[9]; land = openBranch(g); ({ X, Y, color: col } = g);
  {
    showChip(chip(X(150), Y(610), 'Team', col, { size: 54, font: 'lbl' }), wt(36, 'team')); fx(wt(36, 'team'), 'pop', 0.2);
    showChip(chip(X(475), Y(610), 'Enterprise', col, { size: 54, font: 'lbl' }), wt(36, 'enterprise')); fx(wt(36, 'enterprise'), 'pop', 0.2);
    const tq = wt(36, 'có quản lý');
    draw(icon('shield', X(700), Y(535), 130, col, { sw: 6 }), tq, 0.45); fx(tq, 'pen-short', 0.2);
    write(text(X(765), Y(680), 'quản lý · bảo mật', 'ph', { align: 'c', size: 44, w: 500 }), tq + 0.2);
    write(text(X(80), Y(780), 'chạy trên cloud riêng:', 'ph', { size: 50, color: C.muted }), bs(37));
    [['Amazon Bedrock', 127, 'amazon'], ['Google Cloud', 447, 'google'], ['Microsoft Foundry', 762, 'microsoft']].forEach(([nm, x, ph]) => {
      const t0 = wt(37, ph); draw(icon('cloud', X(x), Y(840), 175, col, { sw: 6 }), t0, 0.4); fx(t0, 'pen-short', 0.18);
      write(text(X(x + 88), Y(1020), nm, 'ph', { align: 'c', size: 34, w: 400 }), t0 + 0.15);
    });
    const tg = wt(37, 'và claude for government');
    draw(icon('gov', X(80), Y(1095), 125, col, { sw: 6 }), tg, 0.45); fx(tg, 'pen-short', 0.2);
    write(text(X(240), Y(1102), 'Claude for Government', 'lbl', { size: 48 }), tg + 0.1);
    write(text(X(242), Y(1168), 'cho cơ quan nhà nước', 'ph', { size: 40, color: C.muted }), tg + 0.35);
  }
  drift(land, bs(38) - 0.4);

  // ── outro: the whole tree, then the owner's route ──
  setCell(0);
  const tO = bs(38) - 0.4;
  camTo(tO, 1.35, OVER.F, OVER.s, { dip: 0.9, rot: 0 }); fx(tO, 'whoosh-cinematic', 0.35);
  op({ k: 'ft', s: '#leaf', t: r2(tO + 1.3), d: 0.35, a: { scale: 0.55 }, b: { scale: 1.05 }, e: 'power2.out', ir: false });
  op({ k: 'ft', s: '#leaf', t: r2(tO + 1.65), d: 0.45, a: { scale: 1.05 }, b: { scale: 0.55 }, e: 'power2.inOut', ir: false });
  fx(tO + 1.3, 'ping', 0.25);
  const tP = wt(38, 'mà cả một hệ sinh thái');
  G.forEach((h, k) => pulse(h, tP + k * 0.06, 0.8));
  fx(tP, 'sparkle', 0.3); fx(tO + 1.35, 'impact-bass-2', 0.25);
  hud(`<div id="st1" class="sticky" data-layout-allow-overlap style="left:90px;top:650px;width:810px"><div class="ph s1a">Không chỉ là <s>1 chatbot</s></div><div class="lbl s1b">→ cả một ${HL('hệ sinh thái')}</div></div>`);
  pop('#st1', wt(38, 'anthropic không'), { from: 0.7, rot: -2.5, y: -30, e: 'back.out(1.6)' }); fx(wt(38, 'anthropic không'), 'pop', 0.3);
  hlSweep('#st1', wt(38, 'mà cả một hệ sinh thái') + 0.25);
  op({ k: 'ft', s: '#st1', t: r2(bs(39) - 0.1), d: 0.35, a: { opacity: 1, y: 0 }, b: { opacity: 0, y: -60 }, e: 'power2.in', ir: false });

  // owner's route: App → Cowork → Connectors
  const t39 = bs(39);
  op({ k: 'ft', s: '.c3, .c4, .c5, .c6, .c7, .c9, .c10', t: r2(t39), d: 0.5, a: { opacity: 1 }, b: { opacity: 0.22 }, e: 'power1.out', ir: false });
  const conn = [G[7].X(135), G[7].Y(655)];
  const r1 = path(`M760 1330 C1000 1450 1380 1450 1620 1330`, C.brand, 30, { layer: 'top', attr: 'opacity="0.9"' });
  const r2p = path(`M1620 1330 C850 1400 250 3300 ${conn[0]} ${conn[1] - 90}`, C.brand, 30, { layer: 'top', attr: 'opacity="0.9"' });
  const stops = [[760, 1330, '1', 'app'], [1620, 1330, '2', 'co-work'], [conn[0], conn[1] - 90, '3', 'connectors']];
  stops.forEach(([x, y, n, ph]) => { const b = id('rb'); html(`<div id="${b}" class="rbadge" style="left:${x - 90}px;top:${y - 90}px">${n}</div>`); pop(`#${b}`, wt(39, ph), { from: 0.2 }); fx(wt(39, ph), 'ping', 0.3); });
  draw(r1, wt(39, 'app') + 0.25, wt(39, 'co-work') - wt(39, 'app') - 0.25, 'power1.inOut');
  draw(r2p, wt(39, 'co-work') + 0.25, wt(39, 'connectors') - wt(39, 'co-work') - 0.25, 'power1.inOut');
  hud(`<div id="lg" class="sticky legend" data-layout-allow-overlap style="left:390px;top:560px">
    <div class="lg-h">Chủ doanh nghiệp<br>đi theo thứ tự</div>
    <div class="lg-r r1"><b>1</b>App <span>để quen</span></div>
    <div class="lg-r r2"><b>2</b>Cowork <span>giao việc</span></div>
    <div class="lg-r r3"><b>3</b>Connectors <span>nối dữ liệu</span></div></div>`);
  pop('#lg', t39 + 0.1, { from: 0.8, rot: -1.5, y: -30, e: 'back.out(1.6)' });
  stops.forEach(([, , n, ph]) => op({ k: 'ft', s: `#lg .r${n}`, t: r2(wt(39, ph)), d: 0.35, a: { opacity: 0, x: -30 }, b: { opacity: 1, x: 0 }, e: 'power3.out' }));

  // last question (navy card, key term on purple)
  const t40 = bs(40);
  op({ k: 'ft', s: '#lg', t: r2(t40 - 0.15), d: 0.3, a: { opacity: 1 }, b: { opacity: 0 }, e: 'power1.in', ir: false });
  hud('<div id="dim" class="dim"></div>');
  fadeIn('#dim', t40 - 0.1, 0.5, 1);
  hud(`<div id="st2" class="sticky big" data-layout-allow-overlap style="left:90px;top:560px;width:810px"><div class="lbl s2a">Bạn đang dùng<br>${HL('nhánh nào?')}</div><div class="ph s2b">Comment cho mình biết nhé</div></div>`);
  pop('#st2', t40 + 0.05, { from: 0.6, rot: 2, y: 40, e: 'back.out(1.7)' }); fx(t40 + 0.05, 'chime', 0.3);
  hlSweep('#st2', t40 + 0.5, PAPER);
  drift(t40 + 0.3, TOTAL, 1.04);

  return M.finish();
}
