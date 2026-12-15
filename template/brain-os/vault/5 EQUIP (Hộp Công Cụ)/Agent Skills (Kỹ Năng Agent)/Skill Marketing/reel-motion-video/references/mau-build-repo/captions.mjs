import fs from 'fs';
import { FONTS } from './shared.mjs';

// Caption chunks per voice block (1-based SRT index): [spoken text (for timing), display text]. `backticks` = key term, white on a purple box.
// Look per references/brand-video.md: navy box, Be Vietnam Pro 700 46 px, unread words dim, read words white, top 1330, inside x 90–900.
const CAPS = {
  1: [['Nếu sáng nay tuyển được', 'Nếu sáng nay tuyển được'], ['hai trăm tám mươi ba chuyên gia,', '`283 chuyên gia`,'], ['bạn xếp họ vào đâu?', 'bạn xếp họ vào đâu?']],
  2: [['Cả đội ấy đã có hồ sơ sẵn,', 'Cả đội ấy đã có hồ sơ sẵn,'], ['công khai trên Gít hắp.', 'công khai trên `GitHub`']],
  3: [['Kho Ây giần xi ây-giờn-xờ,', 'Kho `Agency Agents`,'], ['một trăm sáu mươi lăm nghìn lượt gắn sao.', '`165 nghìn` lượt gắn sao']],
  4: [['Mở sơ đồ tổ chức ra:', 'Mở sơ đồ tổ chức ra:'], ['mười tám phòng ban.', '`18 phòng ban`']],
  5: [['Đông nhất là kỹ thuật,', 'Đông nhất là kỹ thuật,'], ['sáu mươi sáu người.', '`66 người`']],
  6: [['Rồi chuyên biệt năm mươi chín,', 'Rồi chuyên biệt `59`,'], ['ma két tinh ba mươi bảy.', 'marketing `37`']],
  7: [['Rút thử một hồ sơ phòng bán hàng:', 'Rút thử một hồ sơ phòng bán hàng:'], ['người huấn luyện kỹ năng hỏi khách.', 'người huấn luyện kỹ năng hỏi khách']],
  8: [['Thuộc lòng ba phương pháp', 'Thuộc lòng `3 phương pháp`'], ['bán hàng nổi tiếng.', 'bán hàng nổi tiếng']],
  9: [['Chia cuộc gọi ba mươi phút', 'Chia cuộc gọi `30 phút`'], ['thành bốn chặng.', 'thành `4 chặng`']],
  10: [['Mười tám phút giữa,', '`18 phút` giữa,'], ['phần lớn để hỏi về nỗi đau của khách.', 'phần lớn để hỏi về nỗi đau của khách']],
  11: [['Hai trăm tám mươi ba hồ sơ,', '`283 hồ sơ`,'], ['bộ nào cũng kỹ như vậy.', 'bộ nào cũng kỹ như vậy']],
  12: [['Giờ giao dự án:', 'Giờ giao dự án:'], ['làm trang bán hàng trong một ngày,', 'làm trang bán hàng trong `1 ngày`,'], ['cần bốn người.', 'cần `4 người`']],
  13: [['Sáng: viết nội dung và thiết kế', 'Sáng: viết nội dung và thiết kế'], ['chạy song song.', 'chạy `song song`']],
  14: [['Trưa dựng trang,', 'Trưa dựng trang,'], ['chiều tối ưu chuyển đổi.', 'chiều tối ưu chuyển đổi']],
  15: [['Ngày đầu đi làm: với Cờ lốt cốt,', 'Ngày đầu đi làm: với `Claude Code`,'], ['một lệnh là cả đội vào chỗ.', '`1 lệnh` là cả đội vào chỗ']],
  16: [['Cần ai, cứ nhắc tên trong câu giao việc', 'Cần ai, cứ nhắc tên trong câu giao việc'], ['là người đó vào cuộc.', 'là người đó vào cuộc']],
  17: [['Đổi công cụ cũng không phải tuyển lại:', 'Đổi công cụ cũng không phải tuyển lại:'], ['mười sáu công cụ khác,', '`16 công cụ` khác,'], ['từ Cơ-xơ tới Giê mi ni,', 'từ `Cursor` tới `Gemini`,'], ['đều nhận đội này.', 'đều nhận đội này']],
  18: [['Phòng nhân sự cũng có sẵn:', 'Phòng nhân sự cũng có sẵn:'], ['một ứng dụng để chọn người,', 'một `ứng dụng` để chọn người,'], ['cài bằng một cú bấm, tự cập nhật.', 'cài bằng một cú bấm, tự cập nhật']],
  19: [['Hợp đồng là giấy phép em ai ti:', 'Hợp đồng là giấy phép `MIT`:'], ['không tốn đồng nào,', 'không tốn đồng nào,'], ['đem vào công ty dùng thoải mái.', 'đem vào công ty dùng thoải mái']],
  20: [['Nhưng nhớ: hồ sơ đẹp', 'Nhưng nhớ: hồ sơ đẹp'], ['chưa phải nhân viên giỏi.', '`chưa phải` nhân viên giỏi']],
  21: [['Cho thử việc một việc nhỏ,', 'Cho thử việc một việc nhỏ,'], ['chấm bằng kết quả,', 'chấm bằng kết quả,'], ['rồi mới giao việc lớn.', 'rồi mới giao việc lớn']],
  22: [['Muốn đường dẫn kho mã,', 'Muốn đường dẫn kho mã,'], ['ứng dụng và lệnh cài?', 'ứng dụng và lệnh cài?']],
  23: [['Bình luận chữ ây-giờn-xờ,', 'Bình luận chữ `"agents"`,'], ['mình gửi bạn ngay.', 'mình gửi bạn ngay']],
  24: [['Người đầu tiên bạn tuyển', 'Người đầu tiên bạn tuyển'], ['sẽ làm việc gì?', 'sẽ làm việc gì?']],
};
// no chapter cards in this video
const AFTER_CARD = [];

export function srt(file) {
  const sec = (x) => { const [h, m, r] = x.split(':'); const [s, ms] = r.split(','); return +h * 3600 + +m * 60 + +s + +ms / 1000; };
  return fs.readFileSync(file, 'utf8').trim().split(/\n\s*\n/).map((b) => { const L = b.split('\n'); const [a, c] = L[1].split(' --> '); return { i: +L[0], s: sec(a), e: sec(c) }; });
}

export function buildCaptions(blocks, TOTAL) {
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
  chunks.forEach((c, k) => { c.vs = c.s - 0.06; if (AFTER_CARD.includes(c.block) && (k === 0 || chunks[k - 1].block !== c.block)) c.vs += 0.3; });
  chunks.forEach((c, k) => {
    const next = chunks[k + 1];
    const end = c.last ? Math.min(c.e + 0.35, next ? next.vs - 0.04 : TOTAL) : next.vs - 0.04;
    c.start = +c.vs.toFixed(3); c.dur = +(end - c.start).toFixed(3);
    // sp = a space before this token in the display text (so "`Claude Code`," keeps the comma glued to the box)
    const toks = [...c.disp.matchAll(/(\s*)(`[^`]+`|[^\s`]+)/g)].map((m) => ({ w: m[2], sp: m[1].length > 0 }));
    const tot = toks.reduce((n, { w }) => n + w.replace(/`/g, '').length + 1, 0);
    let acc = 0;
    c.words = toks.map(({ w, sp }) => { const code = w.startsWith('`'); const txt = w.replace(/`/g, ''); const t = c.s + (acc / tot) * (c.e - c.s); acc += txt.length + 1; return { txt, code, sp, t: +Math.max(0, t - c.start).toFixed(3) }; });
  });
  const html = `<div id="root" data-composition-id="caps" data-width="1080" data-height="1920">
${chunks.map((c, k) => `        <div id="cap-${k}" class="clip cap" data-start="${c.start}" data-duration="${c.dur}" data-track-index="1"><div class="ci">${c.words.map((w, i) => `${i && w.sp ? ' ' : ''}<span class="${w.code ? 'cw' : 'w'}" data-t="${w.t}">${w.txt}</span>`).join('')}</div></div>`).join('\n')}
      </div>`;
  return {
    id: 'caps', start: 0, dur: TOTAL, html: () => html,
    css: `${FONTS}
#root{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.cap{position:absolute;left:90px;right:180px;top:1330px;text-align:center}
.ci{display:inline-block;padding:12px 24px;border-radius:16px;background:rgba(19,22,40,.88);font:700 46px/1.3 'BVP';color:rgba(255,255,255,.42)}
.w{color:rgba(255,255,255,.42)}
.cw{padding:0 .14em;border-radius:4px;background:#6F00FF;color:#fff;white-space:nowrap}
`,
    data: { starts: chunks.map((c) => c.start) },
    js: (H, D) => {
      const { tl, $$ } = H;
      $$('.cap').forEach((cap, k) => {
        const t0 = D.starts[k];
        tl.fromTo(cap.querySelector('.ci'), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.18, ease: 'power2.out' }, t0);
        // read words turn white; key terms are always white on their purple box
        cap.querySelectorAll('.w').forEach((w) => {
          tl.to(w, { color: '#FFFFFF', duration: 0.08 }, t0 + +w.dataset.t);
        });
      });
    },
  };
}
