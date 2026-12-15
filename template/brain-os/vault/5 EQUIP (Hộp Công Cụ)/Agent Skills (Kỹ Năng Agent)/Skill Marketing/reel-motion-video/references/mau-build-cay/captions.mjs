import { FONTS, C } from './shared.mjs';

// Caption chunks per voice block (1-based SRT index): [spoken text (for timing), display text].
// `backticks` = key term: white on a purple box (brand mark 4) — at most 1–2 per chunk; plain lists stay plain.
// Branch-title blocks ("Nhánh N: …") are not captioned — the node being drawn on screen carries the name.
const CAPS = {
  1: [['Nhắc tới Anthropic,', 'Nhắc tới `Anthropic`,'], ['đa số chỉ nghĩ tới khung chat Claude.', 'đa số chỉ nghĩ tới khung chat `Claude`']],
  2: [['Nhưng đó mới là một chiếc lá.', 'Nhưng đó mới là một chiếc lá']],
  3: [['Để mình vẽ cả cái cây cho bạn xem.', 'Để mình vẽ cả cái cây cho bạn xem']],
  5: [['Trên web, máy tính, điện thoại:', 'Trên web, máy tính, điện thoại:'], ['chat, nghiên cứu, đọc tài liệu,', 'chat, nghiên cứu, đọc tài liệu,'], ['nói chuyện bằng giọng.', 'nói chuyện bằng giọng']],
  6: [['Gói Free, Pro, Max.', 'Gói Free, Pro, Max'], ['Đây là cửa chính để vào Claude.', 'Đây là `cửa chính` để vào Claude']],
  8: [['Ở đây bạn không hỏi, mà giao việc.', 'Ở đây bạn không hỏi, mà `giao việc`']],
  9: [['Đọc hết thư mục này, làm báo cáo cho anh.', '“Đọc hết thư mục này, làm báo cáo cho anh”'], ['Claude tự lên kế hoạch, mở file,', 'Claude tự lên kế hoạch, mở file,'], ['dùng trình duyệt, rồi nộp kết quả.', 'dùng trình duyệt, rồi nộp kết quả']],
  10: [['Gập laptop lại,', 'Gập laptop lại,'], ['việc vẫn chạy tiếp trên cloud.', 'việc vẫn chạy tiếp trên cloud']],
  12: [['Nó đọc cả dự án, sửa code,', 'Nó đọc cả dự án, sửa code,'], ['chạy test, lỗi thì tự sửa.', 'chạy test, lỗi thì tự sửa']],
  13: [['Chạy trong terminal, trình soạn code,', 'Chạy trong terminal, trình soạn code,'], ['trên web, cả trong Slack.', 'trên web, cả trong `Slack`']],
  14: [['Thêm Code Review:', 'Thêm `Code Review`:'], ['một đội agent soát lỗi', 'một đội agent soát lỗi'], ['trước khi lên production.', 'trước khi lên production']],
  16: [['Nối sẵn hàng chục kho dữ liệu khoa học,', 'Nối sẵn hàng chục kho dữ liệu khoa học,'], ['phân tích số liệu, chạy mô phỏng,', 'phân tích số liệu, chạy mô phỏng,'], ['có agent kiểm lại trích dẫn.', 'có agent kiểm lại trích dẫn']],
  18: [['Ngay trong Word, Excel, PowerPoint, Outlook:', 'Ngay trong Word, Excel, PowerPoint, Outlook:'], ['tài liệu thành slide,', 'tài liệu thành slide,'], ['làm bảng tính, soạn email.', 'làm bảng tính, soạn email']],
  20: [['Mời Claude vào kênh Slack như một đồng đội,', 'Mời Claude vào kênh `Slack` như một đồng đội,'], ['cả team cùng giao việc,', 'cả team cùng giao việc,'], ['nhờ nó nhắc tiến độ.', 'nhờ nó nhắc tiến độ']],
  22: [['Hai cu nhanh và rẻ.', '`Haiku` nhanh và rẻ']],
  23: [['Sonnet dùng hằng ngày.', '`Sonnet` dùng hằng ngày']],
  24: [['Opus cho việc khó.', '`Opus` cho việc khó']],
  25: [['Fable mạnh nhất đang mở cho mọi người.', '`Fable` mạnh nhất đang mở cho mọi người']],
  26: [['Mythos còn mạnh hơn,', '`Mythos` còn mạnh hơn,'], ['nhưng chỉ mở cho nhóm bảo mật được duyệt.', 'nhưng chỉ mở cho nhóm bảo mật được duyệt']],
  27: [['Mọi nhánh đều chạy trên mấy model này.', 'Mọi nhánh đều chạy trên mấy model này']],
  29: [['Connectors nối Claude với Đờ rai, GitHub, Slack.', '`Connectors` nối Claude với Drive, GitHub, Slack']],
  30: [['Sờ kiu dạy Claude làm đúng cách của team.', '`Skills` dạy Claude làm đúng cách của team']],
  31: [['Plugins gói cả hai lại,', '`Plugins` gói cả hai lại,'], ['cài một lần, cả team dùng.', 'cài một lần, cả team dùng']],
  33: [['Ây pi ai để gọi model,', '`API` để gọi model,'], ['Agent ét đi kây để tự dựng agent,', '`Agent SDK` để tự dựng agent,'], ['Managed Agents thì Anthropic chạy giùm.', '`Managed Agents` thì Anthropic chạy giùm']],
  34: [['Muốn làm plugin cho người khác dùng,', 'Muốn làm plugin cho người khác dùng,'], ['có Build for Claude.', 'có `Build for Claude`']],
  36: [['Gói Team và Enterprise,', 'Gói `Team` và `Enterprise`,'], ['có quản lý, có bảo mật.', 'có quản lý, có bảo mật']],
  37: [['Muốn chạy trên cloud riêng:', 'Muốn chạy trên cloud riêng:'], ['Amazon Bedrock, Google Cloud, Microsoft Foundry,', 'Amazon Bedrock, Google Cloud, Microsoft Foundry,'], ['và Claude for Government cho nhà nước.', 'và `Claude for Government` cho nhà nước']],
  38: [['Nhìn cả cái cây mới thấy,', 'Nhìn cả cái cây mới thấy,'], ['Anthropic không làm một con chatbot,', 'Anthropic không làm một con chatbot,'], ['mà cả một hệ sinh thái.', 'mà cả một `hệ sinh thái`']],
  39: [['Chủ doanh nghiệp thì đi theo thứ tự:', 'Chủ doanh nghiệp thì đi theo thứ tự:'], ['App để quen, Co-work để giao việc,', '`App` để quen, `Cowork` để giao việc,'], ['Connectors để nối dữ liệu công ty.', '`Connectors` để nối dữ liệu công ty']],
  40: [['Bạn đang dùng tới nhánh nào rồi?', 'Bạn đang dùng tới nhánh nào rồi?'], ['Comment cho mình biết nhé.', 'Comment cho mình biết nhé']],
};

export function buildCaptions(B, TOTAL) {
  const chunks = [];
  for (const [bi, list] of Object.entries(CAPS)) {
    const b = B.find((x) => x.i === +bi);
    const L = list.reduce((n, [sp]) => n + sp.length, 0);
    let cum = 0;
    list.forEach(([sp, disp], j) => {
      const s = b.s + (cum / L) * (b.e - b.s); cum += sp.length;
      const e = b.s + (cum / L) * (b.e - b.s);
      chunks.push({ s, e, disp, last: j === list.length - 1 });
    });
  }
  chunks.sort((a, b) => a.s - b.s);
  chunks.forEach((c, k) => {
    c.vs = c.s - 0.06;
    const next = chunks[k + 1];
    const end = c.last ? Math.min(c.e + 0.35, next ? next.s - 0.1 : TOTAL) : next.s - 0.1;
    c.start = +c.vs.toFixed(3); c.dur = +(end - c.start).toFixed(3);
    // words: `x y` = one highlighted token
    const toks = c.disp.match(/`[^`]+`|[^\s`]+/g);
    const tot = toks.reduce((n, w) => n + w.replace(/`/g, '').length + 1, 0);
    let acc = 0;
    c.words = toks.map((w) => { const code = w.startsWith('`'); const txt = w.replace(/`/g, ''); const t = c.s + (acc / tot) * (c.e - c.s); acc += txt.length + 1; return { txt, code, t: +Math.max(0, t - c.start).toFixed(3) }; });
  });
  const html = `<div id="root" data-composition-id="caps" data-width="1080" data-height="1920">
${chunks.map((c, k) => `        <div id="cap-${k}" class="clip cap" data-start="${c.start}" data-duration="${c.dur}" data-track-index="1"><div class="ci">${c.words.map((w) => `<span class="${w.code ? 'cw' : 'w'}" data-t="${w.t}">${w.txt}</span>`).join(' ')}</div></div>`).join('\n')}
      </div>`;
  return {
    id: 'caps', html,
    css: `${FONTS}
#root{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.cap{position:absolute;left:90px;width:810px;top:1330px;text-align:center}
.ci{display:inline-block;padding:12px 24px;border-radius:16px;background:rgba(19,22,40,.88);
  font:700 46px/1.3 'BVP';color:rgba(255,255,255,.42)}
.cw{padding:0 .14em;border-radius:4px;background:${C.brand};color:#fff}
`,
    data: { starts: chunks.map((c) => c.start) },
    js: (H, D) => {
      const { tl, root } = H;
      root.querySelectorAll('.cap').forEach((cap, k) => {
        const t0 = D.starts[k];
        tl.fromTo(cap.querySelector('.ci'), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.2, ease: 'power2.out' }, t0);
        // read words turn white; key terms (.cw) stay white on purple
        cap.querySelectorAll('span.w').forEach((w) => {
          tl.to(w, { color: '#fff', duration: 0.08 }, t0 + +w.dataset.t);
        });
      });
    },
    count: chunks.length,
  };
}
