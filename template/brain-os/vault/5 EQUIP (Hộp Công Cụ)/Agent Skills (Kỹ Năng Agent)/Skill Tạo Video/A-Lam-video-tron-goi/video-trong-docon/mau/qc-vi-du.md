# QC · trong-docon-openjarvis-stanford.mp4

Casey tự QC ngày 04/12/2026. **Chưa đăng, chưa hẹn đăng.** File chờ anh Trọng duyệt.

## Kỹ thuật
| Mục | Kết quả |
|---|---|
| Khung hình | 1080×1920, 30 fps, H.264 + AAC 48 kHz ✅ |
| Thời lượng | 68,44 s (mục tiêu 70 ± 3 s) ✅ |
| Âm lượng | −16,0 LUFS, đỉnh −0,5 dBFS ✅ |
| Nhạc bản quyền | Không có ✅ |
| Contact sheet | `qc/contact-sheet.jpg`, 1 khung mỗi 2,1 s ✅ |

## Khuôn v6 đen cam
- Nền ink #141210 có lưới mờ. Chữ kem #f7efd9, từ khoá trong ô cam #fa4616, font Be Vietnam Pro ✅
- Khung anh Trọng viền cam ở nửa dưới, motion graphic ở nửa trên, Genbot nhỏ ở góc phải trên ✅
- Footer "TRỌNG DOCON · AGENTIC OS" chỉ hiện khi không có khung anh Trọng (25,4–54,6 s) ✅
- Anh Trọng đủ đầu, mặt, cằm và vai ở mọi cảnh, không bị crop mất chủ thể ✅
- Cảnh Flow không có chữ hay phụ đề in sẵn ✅. Mặt đồng nhất qua 5 clip ✅

## Đủ cảnh gốc, đúng thứ tự
| Cảnh gốc | Bản Việt | Thời điểm |
|---|---|---|
| Lõi Jarvis phát sáng | Quả cầu cam + "PHÒNG LAB AI STANFORD VỪA TẠO RA" | 0:00 |
| Đồng hồ 3:00 | Vòng đếm 3:00 "PHÚT · TỪ CÀI ĐẶT TỚI XONG" | 0:04 |
| Trang GitHub | Quay trang thật, highlight cam, "MÃ NGUỒN MỞ · 20 NGHÌN SAO" | 0:09 |
| "Not a coder?" | "Không phải dân code?" | 0:13 |
| Claude Code dán link và gõ lệnh | Dán link, gõ "Install this for me", dòng dịch "Cài cái này cho tôi", "✓ Đã cài OpenJarvis · 3 phút" | 0:15 |
| Sơ đồ app | Gmail · Lịch · Tin nhắn · Giấc ngủ (Oura), logo thật, tích ✓ theo lời | 0:19 |
| 8:13 + laptop | "8:13 SÁNG THỨ BA", laptop mở nắp | 0:25 |
| Jarvis đọc bản tin | Chào sếp → ngủ 5 tiếng → 40 thư: 37 rác, 3 quan trọng → đề xuất hạn 12:00 → họp sau 47 phút → Mẹ nhắn 2 tin | 0:29–0:51 |
| "Didn't open a single app" | Bảng tóm tắt + "0 app phải mở" | 0:52 |
| $0/tháng, brain on laptop | "? ĐỒNG / THÁNG" → "0 ĐỒNG / THÁNG" → laptop "BỘ NÃO AI · CHẠY TRÊN LAPTOP" → "KHÔNG THUÊ BAO" | 0:55 |
| Tony Stark cần tỉ đô, 1 link | Bộ đếm lên 1.000.000.000 $ → "BẠN CHỈ CẦN" + link repo | 1:02 |
| CTA | "Bình luận" + ô cam "JARVIS" + "mình gửi bạn cách cài" | 1:05 |

## Lời và chữ
- Dịch đủ 33 câu, xưng "mình", gọi "bạn"; Jarvis gọi "sếp". Bản đối chiếu: `vi/doan.json` ✅
- Phụ đề lấy từ lines.json và được assert khớp từng chữ với lời đọc ✅. Đã soát dấu tiếng Việt trên các khung ✅
- Whisper nghe lại bản cuối: đủ 33 câu, đúng thứ tự. Một số chữ máy nghe nhầm:
  - "Cloud" thay vì Claude, "cờ load code" thay vì Claude Code (lỗi thường gặp khi whisper đọc tên tiếng Anh).
  - "email" thay vì Gmail.
  - "app đó rớt ngủ" thay vì "app đo giấc ngủ" (0:22).
  - Các câu này đã đạt khi whisper nghe từng câu TTS riêng.
  - ⚠️ **Cần người nghe kiểm lại ở 0:16 và 0:21–0:23.**
- Giọng Jarvis khác hẳn giọng Trọng: Minh Đức + lọc loa trợ lý ✅

## Thương hiệu và luật
- Logo app là logo thật, đối chiếu `qc/logo-sheet.png` ✅
- Không có logo Claude, Marvel hay Iron Man, không có mặt Tony Stark, không có handle hay watermark kênh gốc ✅
- Không có dòng công bố AI ✅

## Thumbnail
- 1080×1920. Dấu đúng ở **JARVIS CỦA TONY STARK / 0 ĐỒNG / CHẠY TRÊN LAPTOP**. 4 logo thật đúng thứ tự ✅
- Khung 1:1 và 3:4 ở giữa chứa đủ hook và mặt, sau khi Casey dời hình 80 px ✅

## Cần anh Trọng lưu ý khi duyệt
1. **0 đồng:** đúng với bộ não AI chạy cục bộ (Ollama), nhưng giọng đọc bản tin mặc định của OpenJarvis dùng Cartesia (cloud, có thể tốn phí). Video giữ nguyên ý của bản gốc. Nếu anh muốn chặt hơn, có thể sửa caption thành "bộ não AI 0 đồng".
2. **Cảnh CTA (1:02–1:08)** dùng lại clip scene-04 vì Flow chặn tạo clip mới với lỗi "unusual activity", không bị trừ credit. Hình trông giống cảnh 0:19 nhưng khẩu hình vẫn khớp lời.
3. **"a British voice"** được dịch thành "một giọng trợ lý", không giả giọng Anh.

## QC cuối của Elon · 04/12/2026 14:20
- Anh Trọng duyệt video + thumbnail lúc 14:06 ("ok rồi đó hãy phủ các kênh cho anh đi").
- Đã xem contact sheet, thumbnail (dấu đúng), thông số 1080×1920 30 fps 68,4 s −16 LUFS; nghe lại 0:14–0:28.
- Caption ghi rõ "bộ não AI 0 đồng", nêu Claude Code cần gói trả phí, giọng cloud cần API key; không dòng công bố AI; ghi Ý tưởng @pragmaticcoder.ai.
- Quà 🎁 JARVIS đã đăng Whop Gifts (post_1ChgGHx1B8n74MnzVQV1Es), 7/7 link HTTP 200; mẫu tự trả lời ID 26 bật, thử từ khoá đạt, câu không liên quan không khớp.

KẾT LUẬN QC: ĐẠT
