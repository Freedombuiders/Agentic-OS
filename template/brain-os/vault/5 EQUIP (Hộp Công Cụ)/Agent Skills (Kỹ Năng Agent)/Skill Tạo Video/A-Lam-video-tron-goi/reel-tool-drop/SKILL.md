---
name: reel-tool-drop
description: "Reel Tool Drop (kiểu Nick Saraev): video dọc 35–45 giây giới thiệu MỘT công cụ/plugin AI theo công thức 'Kết quả như hãng lớn → Nỗi đau chi phí → Công cụ miễn phí → Bằng chứng số → Cách dùng 3 nhịp → CTA bình luận từ khoá'. Dùng khi anh Tony muốn làm video giới thiệu công cụ, plugin, repo, app AI mới cho kênh Tony Trieu (hoặc KOL khác)."
---

# Reel Tool Drop — giới thiệu một công cụ AI

**Tên concept:** Tool Drop (giới thiệu công cụ) — biến thể "Comment-to-Get" của Nick Saraev.
Học từ: https://www.instagram.com/nick_saraev/reel/DgSm2zDPdWz/ (OpenMotion, ~1,8K thích / 2,2K bình luận sau 2 ngày — bình luận vượt lượt thích nhờ CTA từ khoá).
Bản mẫu đã duyệt 01/12/2026: `~/Github/freedom_os/videos/reel/tony-trieu/2026-12-01/OpenMotion video ra mắt như Anthropic/` (Kịch bản.md + source/ render lại được).

## Ai làm
- Jarvis/CEO chọn công cụ, giao **Casey · Editor** dựng (luật: mọi video giao Casey). Casey dựng bằng skill `mkt-reel-nhan-vat` (khuôn HyperFrames index.html + build/generate.py), có thể chép project mẫu `kol-reel/projects/tony-openmotion-video-ra-mat/` làm khung.
- Sau khi đăng: giao Genie hoặc Jimmy trả lời bình luận chứa từ khoá (gửi link/cách cài).

## Khi nào dùng
Công cụ/plugin/repo AI mới, có thể nói "miễn phí" hoặc "rẻ", có demo hình đẹp, và có link để gửi qua bình luận.

## Kịch bản 9 nhịp (13 câu ngắn, mỗi câu 1 ý, ~3 giây/câu)
1. **Hook kết quả:** "[Thứ đẹp/xịn] như [hãng lớn], giờ tự làm được."
2. **Bằng chứng so sánh:** hãng lớn chi rất nhiều tiền cho việc này.
3. **Nỗi đau:** doanh nghiệp nhỏ / người thường thường bỏ qua.
4. **Bẻ lái (cận mặt KOL):** "Giờ chỉ cần một công cụ miễn phí: [Tên]."
5. **Bằng chứng số:** mã nguồn mở / số sao GitHub / số mẫu / số người dùng — chỉ số đã kiểm ở nguồn chính chủ.
6–8. **Cách dùng 3 nhịp:** chọn/thả đầu vào → nó phân tích → nó dựng lại cho bạn.
9. **Điều kiện trung thực:** cài vào đâu, phần nào cần khoá API/trả phí (nói "chi phí tuỳ nhà cung cấp" nếu không có số).
10. **Trấn an:** vẫn chỉnh được trước khi xuất.
11. **CTA (cận mặt + ô bình luận gõ từ khoá):** "Bình luận [TỪ KHOÁ], tôi gửi anh chị cách cài."

Từ khoá CTA: 1 từ in hoa, là tên công cụ hoặc chủ đề (MOTION, CLAUDE…).

## Hình
- Bố cục 3 tầng: **khung demo sản phẩm ở trên** (bo góc, khung chọn 4 tay nắm) · **chữ phụ đề to ở giữa** (2–3 từ khoá/cảnh, từ nhấn trên dải màu thương hiệu) · **thẻ người dẫn nhỏ ở dưới**.
- Câu bẻ lái và CTA chuyển sang cận mặt KOL. Giữ đủ đầu–mặt–cằm–vai.
- B-roll là chính sản phẩm: ảnh chụp trang chính chủ, thư viện mẫu, GitHub, logo thật từng hãng được nhắc (lấy từ nguồn chính chủ, đối chiếu từng logo).
- Cắt theo từng câu (~1–1,5 giây/cảnh đổi chuyển động), nền tối có hạt/lưới mờ theo brand Tony (đỏ–đen–trắng), một font Be Vietnam Pro.
- Ảnh bìa = khung đầu: "[KẾT QUẢ] / NHƯ [HÃNG LỚN]" + dải "[TÊN] · MIỄN PHÍ" + KOL biểu cảm ngạc nhiên.
- Outro 3–4 giây chuẩn của kênh.

## Caption mẫu
```
[Kết quả] như [hãng lớn], giờ [đối tượng] cũng tự làm được.

[Tên] là [loại công cụ], [miễn phí/mã nguồn mở], [bằng chứng số]:
• [Điểm 1: thư viện/mẫu/tính năng]
• [Điểm 2: cách dùng]
• [Điểm 3: kết quả]
• [Điều kiện cài đặt / chi phí trung thực]

Bình luận [TỪ KHOÁ], tôi gửi anh chị cách cài.

#TonyTrieu #FreedomBuilders
```
YouTube Shorts: "[Kết quả] như [hãng lớn] bằng công cụ miễn phí [Tên] #shorts".
Không có dòng công bố AI; không viết "ảnh/video được làm bởi AI".

## Luật bắt buộc
- Lời và hình tự viết/tự dựng; chỉ học nhịp, hook, bố cục — không chép nguyên tác.
- Mọi con số kiểm ở nguồn chính chủ (README, trang chủ, GitHub) trong ngày dựng; số nào không xác minh được thì bỏ. Ảnh chụp không được có số lệch với lời nói.
- Tránh để mặt người nổi tiếng/creator khác trong B-roll nếu không cần.
- Tên riêng tiếng Anh (Claude Code…) viết theo âm trong lời thoại cho máy đọc và **phải nghe lại bằng tai**.
- QC 4 phần trước khi trình duyệt: lời/ý, giọng, chữ-logo-hình, caption-kỹ thuật (9:16 1080×1920, ~−16 LUFS, h264/aac).
- Trình anh Tony duyệt trước. Khi duyệt: đăng cùng lúc Facebook, Instagram (Reel), YouTube Shorts qua KOL Studio; YouTube cách video trước ≥ 60 phút.
- Đã đăng → giao người trả lời bình luận từ khoá.
