---
name: video-quy-trinh-he-thong
description: Làm video NGANG 16:9 khoảng 3 phút kiểu "explainer quy trình hệ thống" — không người dẫn, giọng VieNeu nam, khoe một hệ thống bot/agentic làm ra sản phẩm qua từng khâu bằng màn hình, file và con số THẬT, nhịp nhanh dồn dập, motion graphic, cao trào con số + tường video, CTA bình luận từ khoá. Dùng khi anh Tony/anh Trọng nói "video quy trình hệ thống", "video thể hiện quy trình sản xuất", "explainer 16:9 cho khách hiểu hệ thống", "video bán Agentic OS", "làm giống video agentic xây kênh". Dùng cho video thương hiệu Freedom OS, video bán giải pháp Agentic OS của Trọng Docon, demo khách doanh nghiệp, YouTube dài. Không dùng cho reel dọc ngắn (reel-tu-link-trong-docon, mkt-reel-faceless-thang, thang-and-flow, reel-visual-codes).
source: person-rule
---

# Video quy trình hệ thống (explainer 16:9, ~3 phút)

Mẫu gốc đã làm và QC đạt ngày 04/12/2026:
`videos/brand/freedom-os/2026-12-04-agentic-xay-kenh/` (KICH-BAN.md v4, SOURCE.md, QC.md, scripts/, comp/index.html, thumbnail-alt-02.png).
Mở mẫu này trước — dùng lại scripts và comp thay vì dựng từ đầu.

## Mục tiêu
Khách xem một lần là hiểu: hệ thống gồm ai, mỗi khâu bot làm gì, ra cái gì, và con người chỉ đặt mục tiêu + bấm duyệt. Thông điệp chính 1 câu (vd: "hệ thống agentic xây kênh số lượng lớn").

## Phân vai
- **Elon**: viết kịch bản, chốt số liệu, QC cuối, gửi chủ.
- **Casey (Editor)**: giọng, dựng HyperFrames, mix, QC kỹ thuật, SOURCE.md, QC.md.
- **Jony (Design)**: 3 phương án thumbnail 16:9 bằng ChatGPT Images (GPT Image 2), QC dấu tiếng Việt.
- Giao song song bằng coordinate_bots; brief phải kèm đường dẫn mẫu gốc.

## Cấu trúc kịch bản (180 giây)
| Phần | Thời gian | Nội dung |
|---|---|---|
| Hook | 0–15s | Tường video/sản phẩm thật, đếm số lên, câu "không ai ngồi quay hay ngồi dựng" |
| Nỗi đau | 15–30s | Cách làm thủ công: nhiều người, nhiều giờ, vì sao doanh nghiệp bỏ cuộc |
| Đội bot | 30–45s | Ảnh sơ đồ đội thật + thẻ bot (avatar thật, tên, vai trò) |
| Các khâu | 45–135s | 5–7 khâu, mỗi khâu ~13s theo khuôn: **Khâu n/N · tên → ai làm → BOT LÀM → RA** + 1 bằng chứng thật (file có số dòng, ảnh chụp màn hình, video thành phẩm) |
| Cao trào | 135–160s | Vòng lặp hằng ngày, nhịp đăng thật từng kênh, nhịp dồn → "drop" tường video + con số lớn |
| Người + CTA | 160–180s | ① Đặt mục tiêu ② Bấm duyệt · "mọi bài qua tay bạn" · "Bình luận <TỪ KHOÁ>" |

Câu ngắn, 1 ý/câu, ~2,5–3 chữ/giây. Mỗi khâu có 1 chữ nhấn màu cam trong phụ đề.

## Hệ hình cố định
- 1920×1080, 30 fps, nền tối ấm + cam Freedom; font Be Vietnam Pro.
- Thanh tiến trình N khâu chạy suốt phần giữa, khâu đang nói sáng cam, khâu xong có dấu ✓.
- Thẻ "file thật": render đúng nội dung file trong repo, ghi đường dẫn + số dòng (`scripts/the.mjs`), xoay 3D nhẹ.
- Video dọc đặt trong khung điện thoại trên nền mờ chính nó — không crop mất đầu/mặt.
- Tường video (`scripts/wall.py`) từ khung đầu của các video đã đăng thật.
- Logo phải là logo thật (simple-icons, @lobehub/icons, nguồn chính chủ); model không có logo thì chỉ ghi chữ.
- Chuyển cảnh nhanh (glitch/flash/whip), nhạc trailer có beat drop ở cao trào.

## Âm thanh
- Giọng VieNeu "Hải Đăng" (nam), chạy local `~/.local/vieneu/.venv`, đọc từng đoạn (`scripts/tts_doan.py`); từ tiếng Anh khó đọc thì viết theo âm ("vai-ral").
- Nhạc: chỉ CC0/đã có quyền. Mua nhạc trailer = chi tiền → hỏi anh Tony trước.
- Mix `scripts/mix.py`: ducking nhạc thấp hơn giọng ~16 dB, tổng −14 LUFS, true peak ≤ −1 dBFS.

## Luật số liệu và quyền
- Mọi con số lấy từ nguồn thật (KOL Studio API, file trong repo, màn hình app) và ghi vào SOURCE.md: nguồn, cách đếm, ngày đo. Không có nguồn thì không dùng hoặc thay bằng số đọc được (ghi rõ).
- Không coi fixture/snapshot/bản nháp là bằng chứng production.
- Chi phí trên video: ghi "khoảng 20.000–50.000đ / video, tuỳ model" (anh Tony chốt 06/12/2026); không bày bảng giá từng model. Quy đổi tham khảo: 1.000 credit Gommo ≈ 800đ.
- Video có thể có KOL dẫn (vd Genie, đăng kênh Genie): cảnh KOL nói ra camera còn thiếu thì tạo thêm bằng Google Flow; vẫn 16:9. Độ dài theo yêu cầu (2–4 phút); bản cho khách nên đi trọn vòng: thông tin sản phẩm → sản xuất → nhân bản số lượng lớn (chi phí, thời gian) → đăng & đo → feedback loop tối ưu hằng ngày → hệ thống kênh.
- Hình sản phẩm/gương mặt của khách chưa xác nhận quyền: làm mờ logo, không nêu tên hãng; bỏ hẳn ô/khung lộ logo.
- Caption KOL người thật: không dòng công bố AI, không #AIGenerated.
- Từ khoá CTA chỉ bật khi quà đã lên Whop Gifts và Elon QC đạt.

## QC bắt buộc trước khi gửi chủ
1. ffprobe: 1920×1080, 30 fps, độ dài ±10s mục tiêu.
2. ebur128: I −14 LUFS.
3. Frame sheet mỗi 5s (`fps=1/5,tile`) — xem từng khung: chữ tràn, dấu tiếng Việt, khung tối/trống quá 0,5s, logo lạ.
4. Soi riêng các đoạn có hình khách/sản phẩm (fps=2) để chắc không lộ logo.
5. Whisper trên `voice.wav` từng đoạn so với kịch bản (bản mix nhạc to sẽ nghe nhầm — kiểm trên giọng riêng); đọc sai thì đọc lại đoạn đó.
6. Đối chiếu từng logo trong bảng QC.md.
7. Con số lớn trên hình khớp SOURCE.md.

## Giao hàng
- Thành phẩm: `<slug>-16x9.mp4` + bản nén `<slug>-16x9-chat.mp4` (~4 Mbps, < 100 MB) để gửi chat; nếu kho đính kèm đầy thì gửi link file.
- Kèm thumbnail đề xuất, liệt kê các điểm lệch kịch bản cần duyệt, ghi rõ "chưa đăng".
- Không đăng, không hẹn đăng khi chưa có anh Tony duyệt.
