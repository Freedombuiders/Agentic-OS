---
name: mkt-reel-phan-tich-thang
description: "Làm Reel/Short dọc \"phân tích + showcase\" cho Thắng AI từ MỘT video người dùng gửi (link Instagram/Facebook/TikTok/YouTube): giữ nguyên hình video gốc làm nền (đúng size, không crop, cắt lại theo lời đọc), giọng clone MiniMax của Thắng kể và phân tích, chữ/chip/logo thật/ảnh 3D minh họa ở dải trên, mascot Nhịp v09 nhỏ ở góc dưới múa, nhép, nháy mắt và diễn theo lời. Dùng khi anh Tony gửi 1 link video kèm \"làm dạng này cho Thắng\", \"Thắng phân tích video này\", \"showcase video này giọng Thắng\", \"giống video Microduck/R1\". Tự viết kịch bản nếu không có. Không dùng cho faceless kem–cam (mkt-reel-faceless-thang), talking-head Flow (mkt-reel-talking-head-thang-flow) hay lồng tiếng giữ nguyên lời gốc (mkt-long-tieng)."
---

# Reel phân tích video · Thắng AI

Mẫu chuẩn là R1 Microduck, ngày 03/12/2026, nằm tại `videos/reel/thangaimaker/2026-12-03/R1-microduck/`. Thành phẩm cần giống mẫu này:
- Hình gốc chạy suốt, đúng khung 9:16, không crop người.
- Thắng đọc lời phân tích. Tiếng gốc (cười, câu nói đắt) vẫn còn nhưng được vặn nhỏ khi Thắng nói.
- Dải trên có chữ, chip và logo thật minh họa từng ý.
- Nhịp nhỏ ở góc dưới trái diễn theo lời.

Bộ dựng nằm trong `skills-local/claude/mkt-reel-phan-tich-thang/mau-build/`:
- Script: `dat_giong.py`, `nen.py`, `make_comp.py`, `khung.html`, `tron.py`.
- Tài sản: `assets/` gồm Nhịp v09 và font.
- Ví dụ đầy đủ của R1: `vi-du-*`.

## Quy trình (tự làm trọn, không hỏi lại)

**1. Nguồn.** Thư mục làm việc là `videos/reel/thangaimaker/<YYYY-MM-DD>/R<n>-<slug>/`.
- Tải video: `yt-dlp -f "bv*+ba/b" --merge-output-format mp4 -o nguon/goc.mp4 --write-description <link>`.
- Lấy bản chữ tiếng gốc: `mlx_whisper nguon/goc.mp4 --language en --model mlx-community/whisper-large-v3-turbo --output-format srt`.
- Làm ảnh tổng quan: `fps=1/3,tile=6x4` ra `nguon/sheet.jpg`.
- Tìm các điểm cắt cảnh bằng `ffmpeg … select='gt(scene,0.3)',showinfo`.
- Xác định dải hình thật: đo độ sáng từng hàng ảnh để biết video có viền mờ trên/dưới hay không.

**2. Kịch bản** (nếu anh Tony không gửi):
- Gồm 6–9 đoạn, tổng 50–70 giây. Giọng Thắng xưng "mình", gọi "bạn", kể như người đang xem cùng.
- Thứ tự: hook bằng khoảnh khắc đắt nhất → "nhìn kỹ đi" (là gì, của ai) → bối cảnh → diễn biến hài hoặc gây bất ngờ → "điểm hay nhất là…" → giải thích công nghệ thành 3 bước dễ hiểu → ý nghĩa với người xem → kết hoặc CTA "Theo dõi Thắng AI".
- Mọi tên, số liệu và tuyên bố phải lấy từ mô tả gốc, lời gốc hoặc trang chính chủ. Không bịa, và ghi rõ trong SOURCE.md.

**3. Ghi kịch bản vào `vi/doan.json`.** Định dạng: `{"doan":[{"id","canh","doc","hien"}]}`.
- `hien` là danh sách chữ của câu đọc, từ khóa bọc trong `` ` `` để tô cam (xem `vi-du-doan-r1.json`).
- Tên riêng tiếng Anh viết đúng trên phụ đề, nhưng khi đọc thì phiên âm, ví dụ: NVIDIA → "En-vi-đi-a", 1X → "Oan Ếch".

**4. Giọng Thắng.** Chạy từ gốc repo, mỗi đoạn một file:
`node dist/minimax-tts-cli.js --text-file <txt> --output <dự-án>/work/giong/doan-0N.mp3 --voice moss_audio_thang_current_20261104 --language Vietnamese --speed 1.1`
Sau đó chạy `python3 -I scripts/dat_giong.py .` để tạo `work/giong-dat.wav` và `vi/moc.json`, gồm mốc từng chữ và tổng thời lượng.

**5. Nền từ video gốc.** Viết `vi/canh.json` theo `vi-du-canh-r1.json`:
- `credit`: chủ video, ví dụ "NVIDIA".
- `order`: danh sách cảnh.
- `seg`: các đoạn [bắt đầu, kết thúc] của video gốc cho từng cảnh. Cắt đúng điểm chuyển cảnh và chọn hình khớp lời đọc.

Chạy `python3 -I scripts/nen.py .` để ra `comp/assets/nen.mp4` và `work/goc-am.wav`. Tốc độ co giãn mỗi cảnh nên nằm trong khoảng ×0,8–×1,25; vượt quá thì chọn lại đoạn.

**6. Minh họa.** Sao chép `vi-du-canh-r1.py` thành `scripts/canh.py` rồi viết lại cảnh cho video mới. Tái dùng các hàm `chip`, `lcard`, `IN/POP/OUT/STRIKE`, `count` và `w(đoạn, chữ)`, trong đó `w` là mốc của chữ thứ k trong đoạn.
- Chữ và chip chỉ đặt ở dải trên (y 0–580). Dải hình thật chỉ chứa khung ngắm hoặc nhãn nhỏ, không che người.
- Logo phải là logo thật, tải từ trang chính chủ hoặc Wikimedia, lưu vào `comp/assets/logo/`. Logo trắng thì đặt trên thẻ nền tối.
- Cần 1–2 ảnh 3D giải thích khái niệm. Vẽ bằng ChatGPT Images qua Codex: `CODEX_BIN=~/.local/bin/codex uv run -q --with pillow python3 skills-local/claude/mkt-reel-nhan-vat/scripts/ve-anh.py --prompt <md> --ra <png> --cho 600`. Prompt dùng nền kem #f7f1e7, nhấn cam #FA4616, không có chữ.
- **Nhịp v09 (bắt buộc):** đặt GB `[-30, 1320, None, .72]` ở góc dưới trái. Phần `nhip_js` lo việc nhảy, vẫy, vui, nháy mắt và nhép theo âm lượng giọng.
  - Thêm 2–3 động tác diễn đúng lời, ví dụ: ngã ra rồi đứng dậy, lộn vòng, lắc đầu, chỉ tay.
  - Nhịp có 2 tay, không chân, không bị crop, không đứng im.

**7. Dựng.**
- Sao chép `make_comp.py`, `khung.html`, `dat_giong.py`, `nen.py`, `tron.py` vào `scripts/`.
- Sao chép `hyperframes.json` và `assets/*` vào `comp/`, đặt Nhịp ở `comp/assets/nhip/`.
- Chạy `python3 -I scripts/make_comp.py .`, rồi `cd comp && npx hyperframes lint`. Kết quả chấp nhận được: 0 lỗi; cảnh báo nested_structure là bình thường.
- Chạy `npx hyperframes snapshot --at …` để soát từng cảnh.
- Chạy `npx hyperframes render --quality delivery --output ../work/hinh.mp4`.
- Chạy `python3 -I scripts/tron.py . R<n>-thang-ai.mp4`. Tiếng gốc ở mức 0,55, tự giảm khi có giọng, chuẩn −16 LUFS.

**8. QC** (ghi kết quả vào `QC.md`):
- File 1080×1920, 30 fps.
- Âm lượng −16 LUFS (đo bằng ebur128), 0 khung đen (blackdetect d=0.3).
- Bìa ở 0,6 giây có chữ hook và logo; lưu thành `thumbnail.png`.
- Làm ảnh tổng quan `qc/contact-sheet-final.jpg` và soát từng ảnh:
  - dấu tiếng Việt đúng;
  - phụ đề tối đa 3 chữ một lần;
  - logo đúng hãng;
  - chữ không che người;
  - Nhịp còn nguyên.
- Chuyển giọng thành chữ bằng whisper `--language vi` và so với kịch bản. Tên tiếng Anh bị nghe nhầm thì ghi lại để anh Tony nghe thử.

**9. Giao.** Thư mục dự án cần có:
- `R<n>-thang-ai.mp4`, `thumbnail.png`;
- `CAPTION.md`: không có dòng công bố AI, không #AIGenerated; có dòng "Video gốc: <chủ>"; có tiêu đề YouTube Shorts. Xem `vi-du-caption-r1.md`.
- `SOURCE.md`: ghi rõ rủi ro Content ID khi dùng hình của người khác;
- `QC.md`.

Báo anh Tony bằng link tương đối trong repo, vì kho đính kèm có thể đầy.

## Luật cứng
- **Không đăng, không hẹn lịch** khi anh Tony chưa duyệt rõ. Khi được duyệt, đăng cùng lúc lên Facebook, Instagram và YouTube Shorts của Thắng AI qua Composio Thang AI Maker.
- Giữ size gốc: dùng `object-fit: contain`, không zoom hay crop chủ thể.
- Hình là của chủ video: luôn ghi credit trên hình (`#cre`) và trong caption.
- Bảo toàn worktree; không in khóa API.
