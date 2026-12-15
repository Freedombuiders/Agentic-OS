---
name: boc-framework-video
description: Bóc framework từ một video (Reel, Short, TikTok, YouTube, tệp .mp4) cho vault Tony Brain — tách lời nói bằng whisper, chụp khung hình, hiểu cả hình lẫn lời, rồi lưu thành note Capture (FN) + bản đọc .md (bảng ảnh trái · chữ phải để copy-paste) + bản đồ .canvas xếp đúng thứ tự tác giả nói, mỗi framework đặt tên theo công dụng. Dùng khi Hoàng đưa đường dẫn video hay link và nói "bóc framework", "phân tích toàn bộ video này", "chụp lại hình trong video", "lưu video này dạng short", "đóng gói framework từ video", "vẽ canvas các framework trong video" — kể cả khi chỉ gửi tệp .mp4 kèm tên tác giả.
---

# Bóc framework từ video

Đầu vào: một video (tệp trên máy hoặc URL). Đầu ra — bốn thứ, đặt đúng chỗ trong vault:

1. **Tệp gốc:** video ở `_ASSETS/Videos/<Tác giả — chủ đề>/` · khung hình ở `_ASSETS/Images/<Tác giả — chủ đề>/`.
2. **Note FN** ở `10 CAPTURE/04 Web Clips/` — nội dung, nguyên văn lời nói, phiếu điều hướng chờ Hoàng chọn.
3. **`<Tác giả> — <chủ đề> — N Framework.md`** — bản đọc, copy-paste: mỗi framework một hàng bảng, ảnh trái chữ phải.
4. **`<…> — N Framework.canvas`** — bản đồ trực quan theo đúng thứ tự trong video: ảnh chụp · sơ đồ vẽ lại · giải thích.

Mỗi framework được đóng gói giống nhau: **tên theo công dụng** (tên gốc của tác giả ghi ngay dưới) · 🎯 Dùng để · ⏱️ Dùng khi · 🧩 Cấu trúc · ✅ Tự kiểm · 📤 Đầu ra · 💬 Lời gốc. Ví dụ đã chạy thật (Hormozi, 23/10/2026): [references/vi-du-hormozi.json](references/vi-du-hormozi.json) — ba đầu ra nằm ở `10 CAPTURE/04 Web Clips/`.

## Luật — không được phá

1. **Clip ngắn ở 10 CAPTURE** (LUAT 5.8): Reel, Short, clip ngắn → note FN; không tạo LN, không bóc SC, không tạo Framework ở tầng 50. Video dài là nguồn thật (khoá học, bài giảng, đã rõ tác giả) → hỏi Hoàng trước: a) FN ở 10 như clip ngắn · b) nạp làm LN ở 20 theo luồng nguồn của plugin · c) chỉ làm bản .md / .canvas.
2. **Framework là của tác giả.** Ghi tác giả ở cả ba bản; không bao giờ trình bày như của Hoàng (LUAT 5.17).
3. **Nguyên văn giữ nguyên.** Lời nói giữ đúng chữ máy nghe — không sửa, không rút gọn. Chỗ máy nghe sai: đối chiếu chữ trên hình, ghi riêng (`ghi_chu_loi_goc`, AI Processing).
4. **AI chỉ đóng gói, không thêm ý.** Dùng để · Dùng khi · Tự kiểm · Đầu ra bám đúng điều tác giả nói; ghi rõ là AI soạn. Không bịa số. Ý ngoài video (kiến thức nền của AI) phải ghi rõ là AI thêm.
5. **Chỗ của Hoàng để trống.** *Vì sao tôi lưu?* chỉ ghi lời Hoàng khi gửi + chừa chỗ bổ sung; `route`, `loi_ra` trống; `review: pending`.
6. Tiếng Việt; từ khoá tiếng Anh kèm nghĩa trong ( ); không viết tắt trơn. Hỏi Hoàng luôn kèm a / b / c.
7. **Không tạo ảnh AI mặc định** — ảnh chụp từ video giữ đúng 100% chữ gốc. Hoàng muốn infographic → skill `rocket-infographic` (đọc `_SYSTEM/Phương Pháp Luận 10X OS/04 Visual Brand & Tạo Ảnh.md` trước).
8. Tệp tải về để trong thư mục nháp riêng; không ghi đè đầu ra đã có khi chưa xem (`dung-ban-do.py` đòi `--ghi-de`).

## Quy trình

Đặt `K=.claude/skills/boc-framework-video` và `NHAP=<scratchpad>/video-<tên ngắn>`.

1. **Chuẩn bị** — `python3 -I $K/scripts/chuan-bi.py "<tệp | URL>" --ra $NHAP [--lang en|vi]` → JSON: thời lượng, mốc chuyển cảnh, `loi/loi.srt` + `loi/loi-dong.md` (lời nói), tờ ảnh xem nhanh `luoi/g_XX.jpg`. URL Facebook / Instagram thường cần đăng nhập → nhờ Hoàng tải về rồi đưa đường dẫn.
2. **Hiểu** — đọc lời nói và mở **mọi** tờ ảnh (ô thứ i của tờ k ≈ giây (k-1)×24 + i×2). Lập danh sách framework **theo thứ tự nói**: mốc giây · màn đồ hoạ minh hoạ · câu nguyên văn. Nhận ra cấu trúc lớn (cấp, bước) nếu tác giả có. Đối chiếu chữ trên hình để bắt lỗi nghe.
3. **Chụp khung** — chọn giây **giữa cảnh**, cách mốc chuyển cảnh kế tiếp ≥ 0,7 giây, khi màn đã hiện đủ chữ:
   `python3 -I $K/scripts/cat-khung.py $NHAP/video/goc.mp4 --ra "_ASSETS/Images/<Tác giả — chủ đề>" --kiem $NHAP/kiem --tien-to <tiền-tố>- 01-ten:giay 02-ten:giay …`
   Script tự cắt nền phẳng thừa. **Mở xem mọi tờ kiểm**; khung sai cảnh thì chụp lại ở giây khác — thay ảnh thì đổi tên file. Tiền tố riêng để tên ảnh không trùng trong vault.
4. **Tra vault** — trùng chưa (grep Media ID, cụm từ khoá); note `20 SOURCES/People/<tác giả>.md`; LN / SC / Framework liên quan; sách gốc trong `_ASSETS/Attachments/books/` (grep **phân biệt hoa thường** cho tên viết hoa như CLOSER). Ghi điều tìm được và không tìm được.
5. **Chép video** vào `_ASSETS/Videos/<Tác giả — chủ đề>/`.
6. **Viết FN** theo [references/mau-fn.md](references/mau-fn.md).
7. **Viết spec** `$NHAP/spec.json` theo [references/khuon-spec.md](references/khuon-spec.md): tên theo công dụng, đủ các trường, chọn kiểu sơ đồ giống hình tác giả vẽ. Rồi:
   `python3 -I $K/scripts/dung-ban-do.py $NHAP/spec.json` → `.md` + `.canvas` cạnh FN. Kiểm callout đầu FN có link tới cả hai.
8. **Kiểm** — `python3 -I $K/scripts/kiem.py $NHAP/spec.json --chup $NHAP/chup --ten-vault tony-brain` → phải `KIỂM: OK`, rồi **mở xem từng ảnh chụp**: chữ bị cắt, chữ hoa bị bẻ, ảnh sai cảnh. Sửa spec (rút chữ, đổi kiểu sơ đồ) → chạy lại bước 7 với `--ghi-de` và bước 8.
9. **Báo Hoàng ngắn** — đã lưu gì, ở đâu · bảng framework (tên theo công dụng ↔ tên gốc) · điều AI phát hiện (lỗi nghe, truy nguồn, link chết) · lối ra a / b / c / d để Hoàng chọn. Đây là capture, không đổi hệ thống → **không** ghi System Update Log.

**Hoàng chọn đưa lên tầng 20 / 50** → làm tay theo LUAT 5, đọc mục 6 trong [references/bai-hoc.md](references/bai-hoc.md): Framework là bản copy y hệt `.md` + canvas (trường `frontmatter` trong spec), không dùng khuôn v2 của plugin.

## Cải tiến skill

Hoàng sửa cách làm hoặc gặp lỗi mới → ghi một dòng vào [references/bai-hoc.md](references/bai-hoc.md) và sửa **đúng một chỗ** (script · khuôn spec · mẫu FN · tệp này). Đổi skill là đổi hệ thống → ghi System Update Log trong `README-10XOS.md` (luật 8.7). Đọc mục *Lỗi đã gặp* trong `bai-hoc.md` trước mỗi lần chạy.

## Liên quan

- Luật: `LUAT-10XOS.md` mục 5 (Capture · Nguồn · Solution Components · Framework) và 2.3 (AI không được).
- Skill kề bên: `json-canvas` (cú pháp canvas) · `obsidian-cli` (mở, chụp Obsidian) · `rocket-infographic` (infographic khi Hoàng muốn).
- Công cụ máy: `ffmpeg` · `whisper-cli` + `~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin` · `yt-dlp` · Python có Pillow · Obsidian CLI.