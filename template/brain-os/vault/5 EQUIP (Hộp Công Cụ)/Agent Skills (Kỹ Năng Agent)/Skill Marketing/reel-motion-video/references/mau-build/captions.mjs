import fs from 'fs';
import { TOTAL, FONTS } from './shared.mjs';

// Caption chunks per voice block (1-based SRT index): [spoken text (for timing), display text].
// `backticks` = command / code token. Chapter blocks ("Số N: …") and the outro title lines are not captioned.
const CAPS = {
  1: [['Claude Code có cả chục lệnh gạch chéo.', 'Claude Code có cả chục lệnh `/` gạch chéo']],
  2: [['Nhưng chỉ cần nhớ mười lệnh này thôi,', 'Nhưng chỉ cần nhớ 10 lệnh này thôi,'], ['là bạn làm việc nhanh hơn hẳn.', 'là bạn làm việc nhanh hơn hẳn']],
  3: [['Đi lần lượt nha!', 'Đi lần lượt nha!']],
  5: [['Mở dự án mới, gõ init.', 'Mở dự án mới, gõ `/init`'], ['Claude đọc hết thư mục,', 'Claude đọc hết thư mục,'], ['rồi viết ra file Claude chấm em đê.', 'rồi viết ra file `CLAUDE.md`']],
  6: [['Cách chạy, cách test, quy ước của nhóm.', 'Cách chạy, cách test, quy ước của nhóm'], ['Lần sau khỏi phải dặn lại.', 'Lần sau khỏi phải dặn lại']],
  8: [['Việc lớn, đụng nhiều file,', 'Việc lớn, đụng nhiều file,'], ['thì gõ plan trước.', 'thì gõ `/plan` trước']],
  9: [['Claude khảo sát, đưa ra kế hoạch:', 'Claude khảo sát, đưa ra kế hoạch:'], ['sửa file nào, rủi ro gì.', 'sửa file nào, rủi ro gì'], ['Bạn duyệt xong,', 'Bạn duyệt xong,'], ['nó mới bắt tay vào sửa.', 'nó mới bắt tay vào sửa']],
  11: [['Chat lâu quá, lịch sử phình to.', 'Chat lâu quá, lịch sử phình to']],
  12: [['Compact gom cả phiên', '`/compact` gom cả phiên'], ['thành một bản tóm tắt gọn,', 'thành một bản tóm tắt gọn,'], ['giữ lại quyết định và lỗi đang sửa.', 'giữ lại quyết định và lỗi đang sửa'], ['Bạn còn dặn được nó cần giữ gì nữa đó.', 'Bạn còn dặn được nó cần giữ gì nữa đó']],
  14: [['Lệnh này vẽ ra một lưới màu,', 'Lệnh này vẽ ra một lưới màu,'], ['cho bạn thấy cái gì đang chiếm chỗ:', 'cho bạn thấy cái gì đang chiếm chỗ:'], ['lịch sử chat, kết quả công cụ,', 'lịch sử chat, kết quả công cụ,'], ['hay file dự án.', 'hay file dự án']],
  15: [['Nhớ nha: context chỉ để xem,', 'Nhớ nha: `/context` chỉ để xem,'], ['compact mới là dọn.', '`/compact` mới là dọn']],
  17: [['Claude sửa một loạt mà đi sai hướng?', 'Claude sửa một loạt mà đi sai hướng?']],
  18: [['Rewind cho bạn chọn một mốc trước đó', '`/rewind` cho bạn chọn một mốc trước đó'], ['để quay về.', 'để quay về'], ['Còn việc quan trọng,', 'Còn việc quan trọng,'], ['vẫn nên commit cho chắc.', 'vẫn nên `commit` cho chắc']],
  20: [['Claude đang làm việc lớn,', 'Claude đang làm việc lớn,'], ['bạn muốn hỏi một câu nhỏ?', 'bạn muốn hỏi một câu nhỏ?']],
  21: [['Gõ btw rồi hỏi luôn.', 'Gõ `/btw` rồi hỏi luôn'], ['Việc chính vẫn chạy tiếp,', 'Việc chính vẫn chạy tiếp,'], ['không bị cắt ngang.', 'không bị cắt ngang']],
  23: [['Xem mình đang dùng model nào,', 'Xem mình đang dùng model nào,'], ['rồi đổi ngay trong phiên.', 'rồi đổi ngay trong phiên']],
  24: [['Việc khó thì chọn Opus năm chấm năm.', 'Việc khó thì chọn `Opus 5.5`'], ['Việc nhẹ, cần nhanh, thì chọn Haiku.', 'Việc nhẹ, cần nhanh, thì chọn `Haiku`']],
  26: [['Claude báo sửa xong rồi?', 'Claude báo sửa xong rồi?'], ['Đừng vội tin.', 'Đừng vội tin']],
  27: [['Gõ diff, xem từng dòng được thêm,', 'Gõ `/diff`, xem từng dòng được thêm,'], ['dòng bị xoá, có lỡ đụng file khác không.', 'dòng bị xoá, có lỡ đụng file khác không'], ['Nhất là trước khi commit.', 'Nhất là trước khi `commit`']],
  29: [['Làm cả buổi rồi, mở usage', 'Làm cả buổi rồi, mở `/usage`'], ['xem đã dùng bao nhiêu, còn lại bao nhiêu.', 'xem đã dùng bao nhiêu, còn lại bao nhiêu']],
  30: [['Lệnh này chỉ để kiểm tra,', 'Lệnh này chỉ để kiểm tra,'], ['không cần mở liên tục.', 'không cần mở liên tục']],
  32: [['Code chạy được rồi, nhưng còn rối.', 'Code chạy được rồi, nhưng còn rối']],
  33: [['Simplify rà lại phần vừa sửa,', '`/simplify` rà lại phần vừa sửa,'], ['gộp chỗ lặp, bỏ chỗ thừa,', 'gộp chỗ lặp, bỏ chỗ thừa,'], ['mà vẫn giữ nguyên cách chạy.', 'mà vẫn giữ nguyên cách chạy']],
  35: [['Gặp vấn đề gì,', 'Gặp vấn đề gì,'], ['chọn đúng lệnh cho vấn đề đó.', 'chọn đúng lệnh cho vấn đề đó']],
};

function srt(file) {
  const sec = (x) => { const [h, m, r] = x.split(':'); const [s, ms] = r.split(','); return +h * 3600 + +m * 60 + +s + +ms / 1000; };
  return fs.readFileSync(file, 'utf8').trim().split(/\n\s*\n/).map((b) => { const L = b.split('\n'); const [a, c] = L[1].split(' --> '); return { i: +L[0], s: sec(a), e: sec(c) }; });
}

export function buildCaptions(srtFile) {
  const blocks = srt(srtFile);
  const chunks = [];
  for (const [bi, list] of Object.entries(CAPS)) {
    const b = blocks.find((x) => x.i === +bi);
    const L = list.reduce((n, [sp]) => n + sp.length, 0);
    let cum = 0;
    list.forEach(([sp, disp], j) => {
      const s = b.s + (cum / L) * (b.e - b.s); cum += sp.length;
      const e = b.s + (cum / L) * (b.e - b.s);
      chunks.push({ s, e, disp, last: j === list.length - 1, block: +bi });
    });
  }
  chunks.sort((a, b) => a.s - b.s);
  // the first line after a chapter card waits for the card to lift
  const AFTER_CARD = [5, 8, 11, 14, 17, 20, 23, 26, 29, 32];
  chunks.forEach((c, k) => { c.vs = c.s - 0.06; if (AFTER_CARD.includes(c.block) && (k === 0 || chunks[k - 1].block !== c.block)) c.vs += 0.3; });
  chunks.forEach((c, k) => {
    const next = chunks[k + 1];
    const end = c.last ? Math.min(c.e + 0.35, next ? next.vs - 0.04 : TOTAL) : next.vs;
    c.start = +c.vs.toFixed(3); c.dur = +(end - c.start).toFixed(3);
    // words: tokens split on spaces; `x` = code
    const toks = c.disp.match(/`[^`]+`|[^\s`]+/g);
    const tot = toks.reduce((n, w) => n + w.replace(/`/g, '').length + 1, 0);
    let acc = 0;
    c.words = toks.map((w) => { const code = w.startsWith('`'); const txt = w.replace(/`/g, ''); const t = c.s + (acc / tot) * (c.e - c.s); acc += txt.length + 1; return { txt, code, t: +Math.max(0, t - c.start).toFixed(3) }; });
  });
  // the brand label lives here because this composition spans the whole body video (0 → TOTAL)
  const html = `<div id="root" data-composition-id="caps" data-width="1080" data-height="1920">
        <div class="light"><div class="th-mark">TONY HOANG<i>/</i><b>AI &amp; GROWTH</b></div></div>
${chunks.map((c, k) => `        <div id="cap-${k}" class="clip cap" data-start="${c.start}" data-duration="${c.dur}" data-track-index="1"><div class="ci">${c.words.map((w) => `<span class="${w.code ? 'cw' : 'w'}" data-t="${w.t}">${w.txt}</span>`).join(' ')}</div></div>`).join('\n')}
      </div>`;
  return {
    id: 'caps', start: 0, dur: TOTAL, html: () => html,
    css: `${FONTS}
#root{position:absolute;inset:0;overflow:hidden;pointer-events:none;--brand:#6F00FF;--on-dark:#C9A7FF;--ink:#131628;--paper:#FFFFFF}
/* brand label (brand-video.md mark 1), light-theme colours */
.th-mark{position:absolute;left:90px;top:228px;font:700 28px/1 'BVP';letter-spacing:.14em;color:var(--paper);white-space:nowrap}
.th-mark i{font-style:normal;margin:0 .45em;color:var(--on-dark)}
.th-mark b{font-weight:700;color:var(--on-dark)}
.light .th-mark{color:var(--ink)} .light .th-mark i,.light .th-mark b{color:var(--brand)}
/* captions (mark 5): navy box, unread words dim, read words white, \`keywords\` white on purple */
.cap{position:absolute;left:90px;width:810px;top:1330px;text-align:center}
.ci{display:inline-block;padding:12px 24px;border-radius:16px;background:rgba(19,22,40,.88);font:700 46px/1.3 'BVP';color:rgba(255,255,255,.42)}
.cw{padding:0 .14em;border-radius:4px;background:var(--brand);color:#fff}
`,
    data: { starts: chunks.map((c) => c.start) },
    js: (H, D) => {
      const { tl, $$ } = H;
      $$('.cap').forEach((cap, k) => {
        const t0 = D.starts[k];
        tl.fromTo(cap.querySelector('.ci'), { opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.12, ease: 'power2.out' }, t0);
        // keywords are always white on purple; plain words light up as they are spoken
        cap.querySelectorAll('span.w').forEach((w) => {
          tl.to(w, { color: '#FFFFFF', duration: 0.08 }, t0 + +w.dataset.t);
        });
      });
    },
  };
}
