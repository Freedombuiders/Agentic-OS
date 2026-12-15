// node build/build.mjs → index.html
// Video lồng tiếng Việt: clip của video mẫu (đã xoá dấu kênh gốc, build/lam-clip.py) + thương hiệu KOL (thuong-hieu.json của project) + phụ đề Việt.
// Mọi nội dung ở build/cau-hinh.json; giờ phụ đề lấy từ assets/audio/voice.srt (build/dat-giong.py viết ra).
// Hai bố cục: "the" = nhãn + hàng kênh + tiêu đề phía trên, clip ở giữa (kiểu Founded CEO) · "toan-man" = clip phủ cả khung, chữ đè lên.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = JSON.parse(fs.readFileSync(path.join(ROOT, 'build/cau-hinh.json'), 'utf8'));
const CLIP = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/video/clip.json'), 'utf8'));
const r3 = (x) => +x.toFixed(3);
// Thương hiệu KOL: <project>/thuong-hieu.json (chép từ kol-reel/kol/<slug>/ ở khoi-tao.sh) — ten, nhan "TÊN / KHẨU HIỆU", mau_chinh (ô từ khoá, dấu xác minh), mau_chinh_sang, mau_dam (nền)
const TH = JSON.parse(fs.readFileSync(path.join(ROOT, 'thuong-hieu.json'), 'utf8'));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
const NEN = TH.mau_dam || '#141210', NEN_RGB = rgb(NEN), NHAN = TH.mau_chinh || '#FA4616', SANG = TH.mau_chinh_sang || '#FF8F66', SANG_RGB = rgb(SANG);
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const [NHAN_A, NHAN_B] = (TH.nhan || TH.ten).split('/').map((x) => x.trim());
const TEN = TH.ten, TEN_DAU = TEN.split(' ').slice(0, -1).join(' ') || TEN, TEN_CUOI = TEN.split(' ').length > 1 ? TEN.split(' ').slice(-1)[0] : '';
const AVATAR = fs.readdirSync(path.join(ROOT, 'assets/img')).find((f) => /^avatar\./.test(f)) || 'avatar.jpg';
const TOTAL = CLIP.dur;
const THE = (C.bo_cuc || 'the') === 'the';

// toạ độ khung 1080 × 1920; khung mẫu nhân k (clip phóng theo chiều rộng 1080)
const [cw, , , cy] = C.cat || [CLIP.mau_w, CLIP.mau_h, 0, 0];
// clip_khung: clip là thẻ bo góc có lề hai bên như mẫu (Elon "làm việc cật lực", 04/11/2026) — {trai, rong, bo_goc} theo khung 1080; trống = phủ bề ngang 1080
const CK = C.clip_khung || null;
const clipW = CK ? CK.rong : 1080;
const clipH = Math.round(CLIP.h * clipW / 1080);
const k = clipW / cw;
const clipTop = C.clip_top ?? (THE ? 692 : Math.round((1920 - clipH) / 2));
const XL = C.xoa_luc_hien && C.xoa_luc_hien.o && C.xoa_luc_hien.o.length ? C.xoa_luc_hien : null;
// hộp phụ đề (cao ≈ 84 px) đè đúng dải phụ đề in sẵn đã xoá; không có thì đặt theo brand (1330)
const capTop = C.phu_de?.top ?? (XL ? Math.round(clipTop + (XL.o[0][1] - cy + XL.o[0][3] / 2) * k - 42) : 1330);
const capMin = C.phu_de?.rong_toi_thieu ?? (XL ? 700 : 0);
// khoảng phụ đề in sẵn tắt (clip là hình gốc, không có vệt xoá) = phần bù của xoa_luc_hien.on
const OFF = [];
if (XL) { let t = 0; for (const [a, b] of XL.on) { if (a > t) OFF.push([t, a]); t = Math.max(t, b); } if (t < TOTAL) OFF.push([t, TOTAL]); }

function srt(file) {
  const sec = (x) => { const [h, m, r] = x.split(':'); const [s, ms] = r.split(','); return +h * 3600 + +m * 60 + +s + +ms / 1000; };
  return fs.readFileSync(file, 'utf8').trim().split(/\n\s*\n/).map((b) => { const L = b.split('\n'); const [a, c] = L[1].split(' --> '); return { i: +L[0], s: sec(a), e: sec(c) }; });
}

// cụm phụ đề: [chữ đọc (để chia giờ), chữ hiện]; `…` = từ khoá trắng trên ô tím; từ chưa đọc mờ, đọc tới thì trắng
const blocks = srt(path.join(ROOT, 'assets/audio/voice.srt'));
const CAPS = C.phu_de_cau || {};
const thieu = blocks.filter((b) => !CAPS[b.i]).map((b) => b.i);
if (thieu.length) throw new Error(`cau-hinh.json "phu_de_cau" thiếu khối ${thieu.join(', ')}`);
const chunks = [];
for (const b of blocks) {
  const list = CAPS[b.i];
  const L = list.reduce((n, [sp]) => n + sp.length, 0);
  let cum = 0;
  list.forEach(([sp, disp], j) => {
    const s = b.s + (cum / L) * (b.e - b.s); cum += sp.length;
    chunks.push({ s, e: b.s + (cum / L) * (b.e - b.s), disp, last: j === list.length - 1 });
  });
}
chunks.sort((a, b) => a.s - b.s);
chunks.forEach((c, n) => {
  const next = chunks[n + 1];
  // có dải phụ đề in sẵn đã xoá: nối liền cụm sau, không chừa khe 0,1 s — khe làm lộ vệt xoá (video Nam nữ mua hàng, 01/11/2026)
  const cap = next ? (XL ? r3(Math.max(0, next.s - 0.06)) : next.s - 0.1) : TOTAL;
  // câu cuối mỗi khối: có phụ đề in sẵn đã xoá thì giữ tới câu sau hoặc tới lúc phụ đề in sẵn tắt (che vệt xoá);
  // phu_de.giu_toi_cau_sau = true thì giữ tới câu sau (giữ phụ đề Anh in sẵn, giọng Việt ngắn hơn giọng gốc — video Bill Gates); không thì +0,35 s
  const off = XL ? OFF.map(([a]) => a).find((a) => a >= c.e) : undefined;
  const hold = XL ? (off === undefined ? cap : Math.max(off, c.e + 0.35)) : C.phu_de?.giu_toi_cau_sau ? cap : c.e + 0.35;
  c.start = r3(Math.max(0, c.s - 0.06));
  c.dur = r3((c.last ? Math.min(cap, hold) : cap) - c.start);
  const toks = [...c.disp.matchAll(/(\s*)(`[^`]+`|[^\s`]+)/g)].map((m) => ({ w: m[2], sp: m[1].length > 0 }));
  const tot = toks.reduce((n2, { w }) => n2 + w.replace(/`/g, '').length + 1, 0);
  let acc = 0;
  c.words = toks.map(({ w, sp }) => { const key = w.startsWith('`'); const txt = w.replace(/`/g, ''); const t = c.s + (acc / tot) * (c.e - c.s); acc += txt.length + 1; return { txt, key, sp, t: r3(Math.max(0, t - c.start)) }; });
});
// cụm nối liền cụm trước → hiện ngay, không mờ dần (hộp mờ dần để lộ vệt xoá qua nền nửa trong)
chunks.forEach((c, n) => { const p = chunks[n - 1]; c.noi = !!p && Math.abs(p.start + p.dur - c.start) < 0.02; });

const md = (s) => s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<em>$1</em>');
const kenh = THE || C.kenh;
const kenhTop = C.kenh_top ?? 350;
const tdTop = C.tieu_de_top ?? 448;
const capsHtml = chunks.map((c, n) => `    <div id="cap-${n}" class="clip cap"${c.noi ? ' data-noi="1"' : ''} data-start="${c.start}" data-duration="${c.dur}" data-track-index="1"><div class="ci">${c.words.map((w, i) => `${i && w.sp ? ' ' : ''}<span class="${w.key ? 'cw' : 'w'}" data-t="${w.t}">${w.txt}</span>`).join('')}</div></div>`).join('\n');
const goc = C.tieng_goc && fs.existsSync(path.join(ROOT, 'assets/audio/goc-ha.wav'));

const index = `<!doctype html>
<html lang="vi" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      @font-face { font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-Medium.ttf'); font-weight: 500; }
      @font-face { font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-SemiBold.ttf'); font-weight: 600; }
      @font-face { font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-Bold.ttf'); font-weight: 700; }
      @font-face { font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-ExtraBold.ttf'); font-weight: 800; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: ${NEN}; }
      /* thương hiệu KOL (thuong-hieu.json): nền mau_dam, chữ trắng, mau_chinh cho ô từ khoá + dấu xác minh, chỉ Be Vietnam Pro */
      #root { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: ${NEN}; font-family: 'BVP', sans-serif; color: #fff; }
      #clip { position: absolute; left: ${CK ? CK.trai : 0}px; top: ${clipTop}px; width: ${clipW}px; height: ${clipH}px; object-fit: cover;${CK ? ` border-radius: ${CK.bo_goc}px; overflow: hidden;` : ''} }
      /* bố cục toàn màn: dải tối mờ dần sau chữ phía trên để chữ đọc được trên hình */
      #toi { position: absolute; left: 0; right: 0; top: 0; height: ${THE ? 0 : (C.tieu_de ? tdTop + 260 : 340)}px; background: linear-gradient(180deg, rgba(${NEN_RGB},.82) 0%, rgba(${NEN_RGB},.55) 60%, rgba(${NEN_RGB},0) 100%); }
      .th-mark { position: absolute; left: 90px; top: 228px; font: 700 28px/1 'BVP'; letter-spacing: .14em; color: #fff; white-space: nowrap; }
      .th-mark i { font-style: normal; margin: 0 .45em; color: ${SANG}; }
      .th-mark b { font-weight: 700; color: ${SANG}; }
      /* hàng kênh: avatar + tên + dấu xác minh (thay logo + tên kênh gốc) */
      #kenh { position: absolute; left: 90px; top: ${kenhTop}px; height: 64px; display: flex; align-items: center; gap: 16px; }
      #kenh img { width: 64px; height: 64px; border-radius: 50%; border: 2px solid rgba(255,255,255,.18); object-fit: cover; }
      #kenh b { font: 700 38px/1 'BVP'; letter-spacing: -0.01em; }
      #kenh svg { width: 34px; height: 34px; }
      #tieu-de { position: absolute; left: 90px; top: ${tdTop}px; width: 830px; font: 500 54px/1.24 'BVP'; letter-spacing: -0.015em; }
      #tieu-de b { font-weight: 800; }
      #tieu-de em { font-style: normal; font-weight: 700; padding: 0 .14em .04em; color: #fff; white-space: nowrap;
        background: linear-gradient(${NHAN}, ${NHAN}) no-repeat 0 0 / calc(var(--hx, 1) * 100%) 100%; }
      /* dấu chìm trên clip, đúng chỗ logo kênh gốc */
      #dau { position: absolute; font: 700 30px/1 'BVP'; color: rgba(255,255,255,.72); white-space: nowrap; background: rgba(${NEN_RGB},.84); padding: 6px 12px; border-radius: 8px; }
      #dau span { color: rgba(${SANG_RGB},.9); }
      #nguon { position: absolute; right: 95px; top: ${clipTop + 32}px; font: 600 28px/1 'BVP'; color: rgba(255,255,255,.85); white-space: nowrap; background: rgba(${NEN_RGB},.84); padding: 6px 12px; border-radius: 8px; }
      /* nhãn người nói theo giây (nhan_luc): pill cam dưới phụ đề, trong vùng an toàn */
      .nhan-luc { position: absolute; left: 0; right: 0; top: ${C.nhan_luc_top ?? 1260}px; text-align: center; opacity: 0; }
      .nhan-luc span { display: inline-block; padding: 10px 26px; border-radius: 999px; background: ${NHAN}; color: #fff; font: 700 32px/1.2 'BVP'; letter-spacing: .02em; white-space: nowrap; }
      /* phụ đề: hộp navy, Be Vietnam Pro 700 46 px, từ khoá trắng trên ô tím */
      .cap { position: absolute; left: 60px; right: 60px; top: ${capTop}px; text-align: center; }
      .ci { display: inline-block; min-width: ${capMin}px; padding: 12px 24px; border-radius: 16px; background: rgba(${NEN_RGB},.9); font: 700 46px/1.3 'BVP'; color: rgba(255,255,255,.42); white-space: nowrap; }
      .w { color: rgba(255,255,255,.42); }
      .cw { padding: 0 .14em; border-radius: 4px; background: ${NHAN}; color: #fff; white-space: nowrap; }
    </style>
  </head>
  <body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="1080" data-height="1920">
    <video id="clip" class="clip" src="assets/video/clip.mp4" muted playsinline data-start="0" data-duration="${TOTAL}" data-track-index="2"></video>
${THE ? '' : '    <div id="toi"></div>\n'}    <div class="th-mark">${esc(NHAN_A).toUpperCase()}${NHAN_B ? `<i>/</i><b>${esc(NHAN_B).toUpperCase()}</b>` : ''}</div>
${kenh ? `    <div id="kenh"><img src="assets/img/${AVATAR}" alt="" /><b>${esc(TEN)}</b><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="${NHAN}" /><path d="M7 12.4 L10.4 15.6 L17 8.8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg></div>\n` : ''}${C.tieu_de ? `    <div id="tieu-de">${md(C.tieu_de)}</div>\n` : ''}${C.dau_chim ? `    <div id="dau" style="left:${C.dau_chim[0]}px;top:${C.dau_chim[1]}px">${esc(TEN_DAU)}${TEN_CUOI ? ` <span>${esc(TEN_CUOI)}</span>` : ''}</div>\n` : ''}${C.nguon_tac_gia ? `    <div id="nguon">${esc(C.nguon_tac_gia)}</div>\n` : ''}${capsHtml}${(C.nhan_luc || []).map((n, i) => `    <div class="nhan-luc" id="nl${i}"><span>${esc(n.chu)}</span></div>\n`).join('')}
    <audio id="voice" class="clip" src="assets/audio/voice.wav" data-start="0" data-duration="${TOTAL}" data-track-index="66" data-volume="1"></audio>
${goc ? `    <audio id="goc" class="clip" src="assets/audio/goc-ha.wav" data-start="0" data-duration="${TOTAL}" data-track-index="67" data-volume="1"></audio>\n` : ''}  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    // ô tím của tiêu đề quét từ trái sang (brand: 250 ms)
    if (document.querySelector("#tieu-de em")) tl.fromTo("#tieu-de em", { "--hx": 0 }, { "--hx": 1, duration: 0.25, ease: "power2.out" }, 0.4);
    document.querySelectorAll(".cap").forEach((cap) => {
      const t0 = +cap.dataset.start;
      // cụm mở đầu video (t0 ≤ 0,1 s) hiện ngay, không mờ dần: khung 0 (ảnh bìa FB) phải có hộp che dải phụ đề in sẵn đã xoá (26/11/2026)
      if (!cap.dataset.noi && t0 > 0.1) tl.fromTo(cap.querySelector(".ci"), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.18, ease: "power2.out" }, t0);
      cap.querySelectorAll(".w").forEach((w) => tl.to(w, { color: "#FFFFFF", duration: 0.08 }, t0 + +w.dataset.t));
    });
    // nguon_an: khoảng giây ẩn nhãn nguồn (khi nó đè chữ trên hình) · nhan_luc: nhãn người nói hiện theo giây
    ${JSON.stringify(C.nguon_an || [])}.forEach(([a, b]) => { tl.set("#nguon", { opacity: 0 }, a); tl.set("#nguon", { opacity: 1 }, b); });
    ${JSON.stringify(C.nhan_luc || [])}.forEach((n, i) => { tl.set("#nl" + i, { opacity: 1 }, n.on[0]); tl.set("#nl" + i, { opacity: 0 }, n.on[1]); });
    window.__timelines["main"] = tl;
  </script>
  </body>
</html>
`;
fs.writeFileSync(path.join(ROOT, 'index.html'), index);
console.log(`TOTAL ${TOTAL} s · bố cục ${THE ? 'the' : 'toan-man'} · clip y ${clipTop} · phụ đề y ${capTop} (${chunks.length} cụm) · tiếng gốc ${goc ? 'có' : 'tắt'}`);
