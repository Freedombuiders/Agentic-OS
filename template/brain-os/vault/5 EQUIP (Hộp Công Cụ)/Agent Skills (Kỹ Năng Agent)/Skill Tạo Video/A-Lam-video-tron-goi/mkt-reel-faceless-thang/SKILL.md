---
name: mkt-reel-faceless-thang
description: "Làm Reel/Short/TikTok faceless riêng cho Trương Cảnh Thắng — Thắng AI theo phong cách kem–cam như video “53 AI agent”: mascot Nhịp dẫn chuyện, giọng clone MiniMax của Thắng, phụ đề động, screenshot/sơ đồ và CTA bình luận từ khóa; giao đủ MP4, thumbnail, caption, nguồn và QC. Dùng khi người dùng nói “video faceless Thắng”, “phong cách 2 Thắng AI”, “kiểu 53 AI agent”, “video kem cam cho Thắng” hoặc muốn một explainer không có talking-head cho kênh Thắng. Không dùng cho talking-head/HeyGen hoặc lồng tiếng giữ hình video người khác; việc đó dùng skill tương ứng."
---

# Reel faceless Thắng AI

Tạo video dọc faceless mang đúng nhận diện **Trương Cảnh Thắng — Thắng AI**. Đây là tuyến “phong cách 2”; tuyệt đối không trộn talking-head, Digital Twin hay nhận diện KOL khác.

Đọc [references/production-spec.md](references/production-spec.md) trước khi làm.

## Đầu vào

Chấp nhận một trong ba dạng:

1. Chủ đề cụ thể.
2. Link/video tham chiếu.
3. Brief có số liệu, công cụ hoặc quy trình cần giải thích.

Nếu người dùng cho phép tự chọn chủ đề hoặc nguồn, tự nghiên cứu và lưu nguồn. Mọi số liệu, tên ứng dụng và tuyên bố phải có nguồn; thiếu bằng chứng thì bỏ hoặc ghi rõ chưa xác minh. Không lấy lại video đã biên tập của creator khác làm hình nền; khi cần tư liệu người thật chỉ dùng nguồn gốc hợp lệ.

## Công thức nội dung

Viết lời tiếng Việt theo nhịp:

1. **Hook 0–3 giây:** một kết quả, nghịch lý hoặc con số đáng chú ý.
2. **Bản đồ vấn đề:** cho người xem biết video sẽ giải thích gì.
3. **3–5 khối giải thích:** mỗi khối có một ý, một bằng chứng hình và một kết quả.
4. **Quyền chủ duyệt/rào chắn:** nếu nói về automation hoặc AI agent, luôn chỉ rõ con người giữ quyền quyết định.
5. **CTA:** “Bình luận **<TỪ KHÓA>** để nhận <món quà đúng nội dung>.”

Giọng nội dung xưng **mình**, gọi **bạn**; thực tế, gần gũi, không phóng đại và không bịa trải nghiệm của Thắng. Mục tiêu 45–95 giây; dài hơn chỉ khi nội dung bắt buộc.

## Nhận diện khóa cứng

- Canvas 1080×1920, 30 fps.
- Nền kem; Ink `#141210`; Freedom Orange `#FA4616`; font Be Vietnam Pro.
- Mascot duy nhất là **Nhịp v09** từ `docs/crew/research/thang-ai-bot/v09/`: thân viên Ink 3D, mặt kem, seam/vòng cam, đúng hai tay và không chân.
- Dùng pose/state phù hợp nội dung; không crop mascot, không vẽ lại thành robot khác.
- Screenshot, sơ đồ và logo ứng dụng phải là asset thật, đúng ứng dụng và đúng vị trí. Không thay bằng chữ viết tắt hoặc icon na ná.
- Chữ bắt buộc đọc được phải nằm trong safe-zone của Facebook Reels, Instagram Reels, YouTube Shorts và TikTok.
- Không đưa dòng công bố AI, `#AIGenerated` hoặc câu mô tả nội dung “được làm bởi AI” vào caption/hình.

## Giọng MiniMax

Dùng giọng clone MiniMax mặc định của Thắng, Voice ID **`thang_current`**, ngôn ngữ Vietnamese. Không dùng VieNeu, Nam Minh, Hải Đăng hoặc giọng KOL khác cho tuyến này.

Ưu tiên một lượt đọc thống nhất; nếu chia đoạn, giữ nguyên model, speed, pitch, volume và emotion cho toàn bài. Dùng CLI đã có trong Freedom OS, không ghi hoặc in API key:

```bash
node dist/minimax-tts-cli.js \
  --text-file <loi-doc.txt> \
  --output <giong.mp3> \
  --voice thang_current \
  --language Vietnamese
```

MiniMax dùng hạn mức tài khoản. Chỉ tạo âm thanh khi yêu cầu hiện tại đã cho phép dùng giọng này; không tạo lại toàn bài nếu chỉ sai một câu. Đọc lại đúng đoạn lỗi, ghép vào cùng timeline rồi kiểm đồng bộ.

## Dựng

1. Tạo thư mục `videos/reel/thangaimaker/YYYY-MM-DD/<SLUG>-faceless/`.
2. Lưu lời đọc và cụm phụ đề theo từng beat/câu.
3. Dựng bằng HyperFrames; trước khi thực thi phải đọc các skill HyperFrames liên quan trong môi trường.
4. Mỗi beat phải có thay đổi thị giác rõ: mascot, screenshot, sơ đồ, số lớn hoặc chuyển động có ý nghĩa.
5. Giữ dashboard chi tiết làm bằng chứng phụ; đưa ý bắt buộc vào lớp chữ lớn.
6. Tạo thumbnail 1080×1920, hook ngắn, tiếng Việt đúng dấu. Đồng thời đặt thumbnail hoặc một cover tương đương ở 0,5–0,7 giây đầu để TikTok có frame bìa chọn được.
7. Trộn giọng, nhạc và hiệu ứng vừa đủ; lời luôn rõ hơn nhạc.

## QC bắt buộc

Không đánh dấu hoàn tất nếu thiếu bất kỳ mục nào:

- H.264, 1080×1920, 30 fps, yuv420p; audio AAC 48 kHz.
- Mục tiêu khoảng −16 LUFS; true peak không vượt −1 dBFS; không clipping.
- Không có frame đen từ 0,2 giây; không glitch, freeze, asset lỗi hoặc seam lộ.
- HyperFrames lint/runtime/layout/audio không có lỗi. Cảnh báo safe-zone phải được sửa hoặc ghi rõ lý do giữ.
- Nghe toàn bộ bản cuối và đối chiếu transcript; số, tên riêng, tên app, CTA và ý nghĩa phải đúng.
- Phụ đề khớp lời; không dùng phụ đề để che lỗi đọc sai.
- Mascot đúng hai tay, không chân, đủ thân; logo/icon thật; chữ tiếng Việt đúng dấu.
- Soi đầu, giữa, cuối, mọi seam và contact sheet toàn video.
- Claims khớp `SOURCE.md`; không có số bịa hoặc cam kết kết quả.
- Thumbnail khớp nội dung và cover đầu video.

## Bộ file bàn giao

Mỗi video phải có:

- `<SLUG>-thang-ai.mp4`
- `thumbnail.png`
- `CAPTION.md`
- `SOURCE.md`
- `QC.md`
- `qc/contact-sheet-final.jpg`
- bằng chứng kỹ thuật trong `qc/` như ffprobe, loudness, blackdetect và hash

Trong `QC.md`, ghi rõ điều đã đo, điều đã nhìn/nghe và điều chưa xác minh. Không coi file preview hoặc candidate là thành phẩm.

## Đăng bài

Mặc định chỉ sản xuất và giao file. Chỉ đăng khi người dùng ra lệnh rõ trong yêu cầu hiện tại. Khi đã được duyệt, đăng cùng thời điểm lên đúng bốn kênh Thắng: Facebook, Instagram, YouTube Shorts và TikTok; đọc lại link công khai từng kênh rồi mới báo hoàn tất.
