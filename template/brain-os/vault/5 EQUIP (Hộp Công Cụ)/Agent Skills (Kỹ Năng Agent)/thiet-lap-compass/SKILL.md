---
name: thiet-lap-compass
description: Dẫn chủ vault (học viên Brain OS) dựng xong Compass (La Bàn) trong Obsidian bằng phỏng vấn trắc nghiệm — Hiện tại → Bản sắc → Con người tương lai → Mục tiêu & Khoảng cách → Vấn đề, đo theo 15 miền cuộc sống. Dùng khi người dùng nói "thiết lập Compass", "làm la bàn", "chấm 15 miền", "đặt mục tiêu năm", "tìm vấn đề gốc".
version: 0.1
source: Đúc kết từ các phiên dựng Compass thực tế, 12/2026 (chỉ giữ khung, không chứa dữ liệu cá nhân)
---

# Thiết lập Compass (La Bàn)

Compass là lớp **Bản sắc & Định hướng** của Brain OS: biết mình đang ở đâu, mình là ai, muốn thành ai, cách bao xa, và vấn đề nào chặn đường. Mọi hệ thống, dự án, nội dung trong vault đều phải truy ngược được về Compass.

## Nguyên tắc
1. **Làm đúng thứ tự 5 phần**, xong phần nào chốt phần đó rồi mới sang phần sau.
2. **Hỏi trắc nghiệm**: mỗi lượt tối đa 4 câu, mỗi câu 3–5 lựa chọn + "Khác — tự ghi". Đánh dấu lựa chọn AI đề xuất. Người dùng chọn, thiếu đâu tự bổ sung.
3. **15 miền là trục xuyên suốt** phần 1–4; phần 5 chỉ đào 3–4 miền có khoảng cách lớn nhất.
4. **AI đề xuất, người duyệt.** Mọi nhận định của AI ghi rõ "AI đề xuất"; mỗi note có mục Human Review.
5. **Riêng tư:** note Compass gắn `privacy: 🔒`, không chép ra ngoài vault.
6. **Sao lưu trước khi sửa**, nâng `version` và `updated` mỗi lần chốt.
7. **Không bịa số.** Chưa có số liệu thì chấm theo dải, ghi vào "Việc còn mở".

## 15 miền
01 Sức Khoẻ · 02 Gia Đình · 03 Mối Quan Hệ · 04 Sự Nghiệp · 05 Tài Sản · 06 Tình Yêu · 07 Con Cái · 08 Phát Triển Bản Thân · 09 Lối Sống · 10 Tài Chính · 11 Di Sản · 12 Điều Tử Tế · 13 Trải Nghiệm · 14 Thu Nhập Chủ Động · 15 Thu Nhập Thụ Động

## Thư mục
`0 COMPASS (La Bàn)/` → `01 Current Reality (Hiện Tại)` · `02 Identity (Bản Sắc)` · `03 Future Self (Con Người Tương Lai)` · `04 Goals & Gaps (Mục Tiêu & Khoảng Cách)` · `05 Problems (Vấn Đề)` (kèm `Problem Registry.base`).

## Phần 1 — Hiện tại (templates/01 Current Reality.md)
**Hỏi:**
- Mỗi miền chấm theo dải: 1–3 Báo động · 4–5 Đang hụt · 6–7 Ổn · 8–10 Rất tốt · — Chưa áp dụng.
- Cụm tiền hỏi số theo dải: tổng thu/tháng, tổng chi/tháng (hoặc "chưa ghi"), nợ, thu nhập thụ động, số tháng dự phòng.
- Chọn 3 miền ưu tiên 12 tháng.
**Xong khi:** đủ 15 miền có điểm + ghi chú, có bảng cụm 🟢🟡🟠🔴, 3–4 nhận định AI, 3 miền ưu tiên, danh sách số liệu còn thiếu.

## Phần 2 — Bản sắc (templates/02 Identity.md)
**Hỏi:** Tôi là ai (1 câu vai trò) · 3–5 giá trị cốt lõi · người tôi phục vụ (nhóm chính + nhóm phụ) · sứ mệnh · năng lực độc nhất · mặt tối (shadow) · anti-identity.
**Mẹo:** mỗi mặt tối phải kèm **một cách hệ thống canh chừng** (vd: chặn lịch, quy tắc 24 giờ, bộ lọc giá trị).
**Xong khi:** đủ 7 mục, mỗi shadow có cách canh.

## Phần 3 — Con người tương lai (templates/03 Future Self.md)
**Hỏi:** Đích dài (7–10 năm) và mốc giữa (3 năm) cho từng miền; bức tranh đích dài một đoạn; câu chuyện mốc giữa ở thì quá khứ ("Cuối năm X, tôi đã…").
**Kiểm tra thực tế (bắt buộc):** tính ngược số tiền/tháng cần để chạm mốc tài chính. Không khả thi → đề xuất hạ mốc an toàn, nâng khi có bằng chứng.
**Xong khi:** 15 miền có mốc giữa + đích dài, có kiểm tra thực tế, có câu chuyện.

## Phần 4 — Mục tiêu & Khoảng cách (templates/04 Goals & Gaps.md)
**Cách tính:** Khoảng cách = Điểm đích mốc giữa − Hiện tại. Mặc định chạm mốc giữa = 8/10 (miền đang ≥ 8 giữ nguyên).
**Hỏi:** mục tiêu cuối năm tới cho các miền khoảng cách ≥ 3 (cụ thể, đo được); các miền nhỏ hơn chỉ cần "giữ nhịp".
**Xong khi:** bảng 15 miền sắp theo khoảng cách, top 3 đối chiếu với 3 miền ưu tiên, khoảng cách #1 có phép tính và cảnh báo nếu thiếu số liệu.

## Phần 5 — Vấn đề (templates/05 Problem Card.md)
Mỗi khoảng cách lớn → 1 Problem Card, đi 4 bước:
1. **Problem Landscape** — hỏi trắc nghiệm "vì sao", "tiền/thời gian đi đâu", "điều gì chặn".
2. **Priority Problem** — 1 câu nguyên nhân gốc.
3. **Question** — 1 câu hỏi dẫn đường "Làm sao để…".
4. **Knowledge Demand** — cần biết/đo thêm gì.
Thêm **System idea** để đăng ký sang System Registry. Xếp ưu tiên theo **đòn bẩy** (gỡ cái nào mở khoá nhiều miền nhất), không chỉ theo độ lớn khoảng cách.
**Xong khi:** 3–4 thẻ, mỗi thẻ đủ 4 bước + system idea, hiện trong Problem Registry.

## Sau Compass
- Vấn đề → System Card (4 LAUNCH/0 Systems) → Dự án.
- Review lại Compass mỗi quý; chấm lại 15 miền mỗi tháng nếu có dữ liệu.
