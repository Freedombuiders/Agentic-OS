---
name: reel-visual-codes
description: Làm trọn gói reel dọc 10 giây kiểu "visual codes" (mẫu Cindie Zhu ~4,7M view) - 1 ảnh của KOL biến thành 4 góc/kiểu ảnh qua 4 lệnh /tenlenh trên màn hình chat AI, chỉ có nhạc, CTA comment từ khoá; kèm bộ tự trả lời comment + tin nhắn riêng gửi 4 prompt. Có sẵn công cụ tạo ảnh (ChatGPT Images), dựng mock chat đúng nhịp, đo nhạc, soạn và cài mẫu trả lời. Dùng khi cần "reel visual codes", "reel 4 prompt biến ảnh", "làm lại reel Genie drone/fisheye", reel AI tips xem không tiếng vẫn hiểu cho Genie, Tony Trieu hoặc Trọng Docon.
---

# Reel "visual codes" · trọn gói

Bản chuẩn: reel Genie đăng 30/11/2026 10:19 trên Page Genie Daily, anh Tony duyệt "ok rồi":
https://www.facebook.com/reel/1197168846308884/ (post `1366868683181877_122114965563525912`).
Toàn bộ cấu hình của bản đó nằm ở `mau-du-an/lenh.json`. Muốn làm reel mới thì chép file này rồi sửa.
Nguồn học: reel Cindie Zhu https://www.facebook.com/reel/1410681634463306. Chỉ học cấu trúc, nhịp và format; không dùng ảnh, nhạc hay caption của Cindie.

## Công thức
- 9:16, 1080×1920, 30 fps, **308 khung = 10,267 s**. Không lời đọc, không chữ chèn, chỉ có nhạc.
- 4 vòng: gõ `/tenlenh` (khung 0 là đang gõ, chính là hook) → bấm gửi → ảnh mới hiện trong chat → cắt cứng sang ảnh toàn màn hình. Video kết đột ngột ở ảnh cuối để tự lặp.
- Điểm cắt lấy đúng số khung của Cindie, khớp onset nhạc trong ±1 khung: `references/nhip.md`.
- Caption gồm 1 câu tả cái người xem vừa thấy, cộng CTA comment từ khoá, cộng 5 hashtag. Chỉ hứa đúng số prompt có thật.

## Bộ file
Nằm ở `~/.claude/skills/reel-visual-codes/`, bản sao lưu ở `~/Github/freedom_os/skills-local/claude/reel-visual-codes/`. Đường dẫn bên dưới tính từ thư mục skill.

| File | Làm gì |
|---|---|
| `mau-du-an/lenh.json` | Cấu hình 1 reel: KOL, Page, ảnh gốc, 4 lệnh (`prompt` đầy đủ để tạo ảnh, `dm` bản ngắn ngôi thứ nhất gửi khách), caption, hashtag, nhạc, mẫu trả lời. |
| `scripts/tao-anh.mts` | Tạo 4 ảnh bằng ChatGPT Images (gói ChatGPT, 0đ thêm, 30–60 s/ảnh), ra `anh/` kèm `cau-hinh.json`. Có `--dm` để thử bản prompt gửi khách. |
| `mau-build/dung.sh` + `render.py` | Dựng mock màn hình chat tối (không logo bên thứ ba) thành mp4 im lặng để đăng. Dựng lại bản chuẩn mất khoảng 4 s, PSNR 50 dB so với file đã đăng. |
| `scripts/do-nhip.py`, `scripts/khop-nhac.py` | Đo BPM và xếp hạng bài nhạc theo độ khớp với điểm cắt. |
| `scripts/soan-tra-loi.mts` | Sinh `tra-loi/mau.json` và `luat.json` từ `lenh.json`, chặn nếu tin nhắn riêng quá 1.000 ký tự. |
| `scripts/lay-bai-moi.mts` | Lấy postId của bài vừa đăng (chỉ đọc). |
| `scripts/dat-tra-loi.sh` | Cài mẫu và luật riêng bài lên Freedom OS, rồi chấm thử 4 câu. Không gửi gì. |

Chạy các lệnh `npx tsx` từ `~/Github/freedom_os`. Python dùng `uv run --with pillow --with numpy python`.

## Quy trình (ai làm · cổng duyệt)
1. **Chốt KOL và kênh** (Elon). Người đặt việc không mặc định là KOL. Phải dùng đúng mặt, brand, CTA và hàng chờ duyệt của KOL đó. Hiện chỉ Facebook Page có tự trả lời comment. Nếu đăng Instagram, dùng caption không có CTA comment.
2. **Chọn 4 lệnh** (Jimmy/Demis). Bộ đã đạt và các hướng mở rộng nằm ở `references/prompts.md`. Vòng 4 phải "wow" nhất. Viết `prompt` (ngôi thứ ba, có keep) và `dm` (ngôi thứ nhất, ngắn) vào `lenh.json`.
3. **Ảnh gốc** (Jony duyệt): ảnh thật của KOL có quyền dùng, ngoài trời, mặc quần dài hoặc váy dài, thấy rõ đầu, mặt và vai.
4. **Tạo ảnh**: chạy `npx tsx …/scripts/tao-anh.mts <dự án>`. Lệnh nào hỏng mặt, mất vai hoặc thêm đồ lạ thì chạy lại riêng lệnh đó. Ghép ảnh gốc với 4 kết quả thành 1 tấm. **Cổng 1: chủ duyệt ảnh.**
5. **Thử bản gửi khách**: chạy `tao-anh.mts <dự án> --dm`. Cả 4 phải ra đúng góc máy thì mới hứa trong CTA.
6. **Dựng** (Casey): chạy `mau-build/dung.sh <dự án>/anh <dự án>/reel-nomusic.mp4`. Xem still ở các khung 0, 50, 122, 216 và 285 bằng `render.py <anh> --still …`. Ảnh không đúng 9:16 thì được fit trên nền blur, không crop.
7. **Caption** (Jimmy): giọng của KOL, có từ khoá CTA, không chèn `{ten}` vào câu tiếng Anh (khi thiếu tên, hệ thống thay `{ten}` bằng chữ "bạn").
8. **QC** (Casey): làm theo checklist ở `references/dang-bai.md` mục QC, ghi vào `qc.md`. **Cổng 2: chủ duyệt reel, caption, nhạc và mẫu trả lời.** Câu "đăng ngay" vẫn phải qua QC.
9. **Đăng** (sau khi chủ duyệt): làm theo `references/dang-bai.md` (Meta Business Suite, chọn nhạc trong thư viện).
10. **Cài tự trả lời**: lấy postId bằng `lay-bai-moi.mts`, chạy `soan-tra-loi.mts`, rồi chạy `dat-tra-loi.sh`. Chỉ báo xong khi chấm thử 3 câu có từ khoá đều khớp, còn "hello" bị bỏ qua.
11. **Đo kết quả** sau 48 giờ và sau 7 ngày, so với trung bình reel của chính kênh: view, tỉ lệ xem hết, số comment có từ khoá, số tin nhắn riêng đã gửi, lượt lưu và chia sẻ. Không bịa số.

## Đầu ra mỗi lần
Thư mục dự án gồm: `lenh.json`, `anh/`, `anh-dm/`, tấm duyệt ảnh, `reel-nomusic.mp4`, `qc.md`, `tra-loi/`. Báo lại link bài, postId, id mẫu trả lời và kết quả chấm thử.
