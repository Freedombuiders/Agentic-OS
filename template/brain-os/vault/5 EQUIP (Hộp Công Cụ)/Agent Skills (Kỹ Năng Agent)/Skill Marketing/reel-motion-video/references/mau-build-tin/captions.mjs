import fs from 'fs';
import { FONTS } from './shared.mjs';

// Caption chunks per voice block (1-based SRT index): [spoken text (for timing), display text].
// `backticks` = key number or term, white on a purple box. Chapter blocks ("Số N: …") are not captioned (the card shows them).
// This composition spans the whole video, so it also carries the brand label TONY HOANG / AI & GROWTH (brand-video.md, mark 1).
const CAPS = {
  1: [['Gu gồ vừa ra Giê mi ni bốn Các bon,', 'Google vừa ra Gemini 4 Carbon,'], ['mô hình ây ai mạnh nhất của Gu gồ tới giờ.', 'mô hình AI mạnh nhất của Google tới giờ']],
  2: [['Mới hai tuần trước Gu gồ ra A gon,', 'Mới 2 tuần trước Google ra Argon,'], ['giờ Các bon xây tiếp ngay trên A gon.', 'giờ Carbon xây tiếp ngay trên Argon']],
  3: [['Năm điều bạn cần biết nha.', '5 điều bạn cần biết nha']],
  5: [['Đội của Gu gồ cho Các bon', 'Đội của Google cho Carbon'], ['chạy liên tục nhiều ngày liền.', 'chạy liên tục nhiều ngày liền']],
  6: [['Gặp ngõ cụt thì tìm đường khác,', 'Gặp ngõ cụt thì tìm đường khác,'], ['không bỏ cuộc giữa chừng,', 'không bỏ cuộc giữa chừng,'], ['ví dụ lần ra gốc một lỗi khó', 'ví dụ lần ra gốc một lỗi khó'], ['trong cả kho cốt lớn rồi tự vá.', 'trong cả kho code lớn rồi tự vá']],
  7: [['Ai đang để ây ai tự làm việc', 'Ai đang để AI tự làm việc'], ['sẽ thấy ngay giá trị:', 'sẽ thấy ngay giá trị:'], ['giao việc dài, khỏi phải ngồi canh.', 'giao việc dài, khỏi phải ngồi canh']],
  9: [['Các bon đứng đầu cả ba bài kiểm bảo mật', 'Carbon đứng đầu cả 3 bài kiểm bảo mật'], ['Gu gồ đưa ra.', 'Google đưa ra']],
  10: [['Tìm lỗ hổng, tám mươi tám phẩy hai phần trăm.', 'Tìm lỗ hổng: `88,2%`']],
  11: [['Thử khai thác lỗ hổng, năm mươi tư phẩy tám phần trăm.', 'Thử khai thác lỗ hổng: `54,8%`']],
  12: [['Vá lỗi tận gốc, bảy mươi mốt phần trăm.', 'Vá lỗi tận gốc: `71%`']],
  14: [['Gu gồ đặt Các bon cạnh Chi Pi Ti sáu Át tra,', 'Google đặt Carbon cạnh GPT-6 Astra,'], ['Cờ lốt Ô pớt năm chấm năm', 'Claude Opus 5.5'], ['và Cờ lốt Phây bồ năm chấm một,', 'và Claude Fable 5.1,'], ['trên mười bảy bài kiểm.', 'trên `17` bài kiểm']],
  15: [['Các bon dẫn đầu mười lăm bài.', 'Carbon dẫn đầu `15` bài']],
  16: [['Thua hai bài: một bài viết cốt,', 'Thua 2 bài: một bài viết code,'], ['vào tay Chi Pi Ti sáu Át tra.', 'vào tay GPT-6 Astra']],
  17: [['Và bài tự dùng máy tính,', 'Và bài tự dùng máy tính,'], ['vào tay Cờ lốt Ô pớt năm chấm năm.', 'vào tay Claude Opus 5.5']],
  18: [['Nhớ nha, đây là bảng điểm Gu gồ tự công bố.', 'Nhớ nha: đây là bảng điểm Google tự công bố']],
  20: [['Lệnh độc giấu trong dữ liệu,', 'Lệnh độc giấu trong dữ liệu,'], ['gọi là prom in giéc sần:', 'gọi là `prompt injection`:'], ['không lần tấn công nào lọt qua,', 'không lần tấn công nào lọt qua,'], ['không phần trăm.', '`0%`']],
  21: [['Gian lận để bài cốt giả vờ chạy qua:', 'Gian lận để bài code giả vờ chạy qua:'], ['cũng không phần trăm.', 'cũng `0%`']],
  22: [['Nói điều không có căn cứ', 'Nói điều không có căn cứ'], ['thì giảm khoảng một nửa so với A gon.', 'thì giảm khoảng một nửa so với Argon']],
  23: [['Thiếu gì, nó nói thẳng là thiếu,', 'Thiếu gì, nó nói thẳng là thiếu,'], ['không bịa cho xong việc.', 'không bịa cho xong việc']],
  25: [['Tuần này Các bon chỉ mở cho', 'Tuần này Carbon chỉ mở cho'], ['một nhóm nhỏ chuyên gia phòng thủ mạng,', 'một nhóm nhỏ chuyên gia phòng thủ mạng,'], ['rồi tới các đối tác tin cậy.', 'rồi tới các đối tác tin cậy']],
  26: [['Lập trình viên, doanh nghiệp và người dùng thường', 'Lập trình viên, doanh nghiệp và người dùng thường'], ['thì Gu gồ hẹn sớm nhất có thể,', 'thì Google hẹn sớm nhất có thể,'], ['chưa có ngày cụ thể.', 'chưa có ngày cụ thể']],
  27: [['Giá mở màn: hai đô cho một triệu tô cần đầu vào,', 'Giá mở màn: `$2` / 1 triệu token đầu vào,'], ['mười đô cho một triệu tô cần đầu ra.', '`$10` / 1 triệu token đầu ra']],
  28: [['So với giá niêm yết:', 'So với giá niêm yết:'], ['Cờ lốt Ô pớt năm chấm năm là bốn đô và hai mươi đô.', 'Claude Opus 5.5 là `$4` và `$20`']],
  29: [['Chi Pi Ti sáu Át tra là mười đô và năm mươi đô.', 'GPT-6 Astra là `$10` và `$50`']],
  30: [['Tức là lúc mở màn, Các bon rẻ bằng nửa Ô pớt,', 'Tức là lúc mở màn, Carbon rẻ bằng nửa Opus,'], ['và chỉ bằng một phần năm Chi Pi Ti sáu Át tra.', 'và chỉ bằng `1/5` GPT-6 Astra']],
  31: [['Hết giai đoạn mở màn, Các bon lên bốn đô và hai mươi đô,', 'Hết giai đoạn mở màn, Carbon lên `$4` và `$20`,'], ['ngang Ô pớt,', 'ngang Opus,'], ['vẫn rẻ hơn Chi Pi Ti sáu Át tra hai lần rưỡi.', 'vẫn rẻ hơn GPT-6 Astra `2,5` lần']],
  32: [['Còn bạn, đang dùng Giê mi ni, Cờ lốt hay Chi Pi Ti?', 'Còn bạn, đang dùng Gemini, Claude hay GPT?']],
  33: [['Giê mi ni giá rẻ hơn rõ rệt đó,', 'Gemini giá rẻ hơn rõ rệt đó,'], ['bạn có định chuyển không?', 'bạn có định chuyển không?'], ['Bình luận cho mình biết nha.', 'Bình luận cho mình biết nha']],
};
// the first line after a chapter card waits for the card to lift
const AFTER_CARD = [5, 9, 14, 20, 25];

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
    const toks = c.disp.match(/`[^`]+`|[^\s`]+/g);
    const tot = toks.reduce((n, w) => n + w.replace(/`/g, '').length + 1, 0);
    let acc = 0;
    c.words = toks.map((w) => { const code = w.startsWith('`'); const txt = w.replace(/`/g, ''); const t = c.s + (acc / tot) * (c.e - c.s); acc += txt.length + 1; return { txt, code, t: +Math.max(0, t - c.start).toFixed(3) }; });
  });
  const html = `<div id="root" data-composition-id="caps" data-width="1080" data-height="1920">
        <div class="th-mark">TONY HOANG<i>/</i><b>AI &amp; GROWTH</b></div>
${chunks.map((c, k) => `        <div id="cap-${k}" class="clip cap" data-start="${c.start}" data-duration="${c.dur}" data-track-index="1"><div class="ci">${c.words.map((w) => `<span class="${w.code ? 'cw' : 'w'}" data-t="${w.t}">${w.txt}</span>`).join(' ')}</div></div>`).join('\n')}
      </div>`;
  return {
    id: 'caps', start: 0, dur: TOTAL, html: () => html,
    css: `${FONTS}
#root{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.th-mark{position:absolute;left:90px;top:228px;font:700 28px/1 'BVP';letter-spacing:.14em;color:#FFFFFF;white-space:nowrap}
.th-mark i{font-style:normal;margin:0 .45em;color:#C9A7FF}
.th-mark b{font-weight:700;color:#C9A7FF}
/* captions inside x 90–900 (180 px kept free for the Reels buttons on the right) */
.cap{position:absolute;left:90px;width:810px;top:1330px;text-align:center}
.ci{display:inline-block;padding:12px 24px;border-radius:16px;background:rgba(19,22,40,.88);font:700 46px/1.3 'BVP';color:rgba(255,255,255,.42)}
.cw{padding:0 .14em;border-radius:4px;background:#6F00FF;color:#fff}
`,
    data: { starts: chunks.map((c) => c.start) },
    js: (H, D) => {
      const { tl, $$ } = H;
      $$('.cap').forEach((cap, k) => {
        const t0 = D.starts[k];
        tl.fromTo(cap.querySelector('.ci'), { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'power2.out' }, t0);
        // unread words are faded, a word turns white when it is spoken; key terms stay white on purple
        cap.querySelectorAll('span.w').forEach((w) => {
          tl.to(w, { color: '#fff', duration: 0.08 }, t0 + +w.dataset.t);
        });
      });
    },
  };
}
