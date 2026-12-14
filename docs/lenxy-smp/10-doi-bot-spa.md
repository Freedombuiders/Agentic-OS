# 10 — Đội bot Spa (department GenBot "Lenxy Spa")

> Trạng thái: **đã làm đủ 14 vai** (12/2026). Màn **Lenxy SMP › Đội bot AI** (`/spa/bots`).

## 0. Đã làm thế nào

- 14 bot GenBot tên `lenxy-spa-<vai>`, gom trong department **`lenxy-spa`** bên GenBot. Nút **Tạo / Cập nhật đội bot**
  (quyền `bot.settings`) tự tạo bot nếu chưa có, ghi SOUL, liên kết Bot API với AIOS, bật "Acts as me", cài skill,
  gom department và ghi bối cảnh chung. Chạy lại bao nhiêu lần cũng được, không tạo trùng.
- Mã: `apps/server/src/modules/spa/bots/` (roles, soul, team, routes, tools), skill ở `bots/skills/<tên>/SKILL.md`
  (3 skill chung + 14 skill vai), tool đọc mới ở `modules/spa/agent-tools-ops.ts`, kiểu ở `packages/shared/src/spa/bots.ts`.
- Bot gọi `spa_bot_huong_dan` đầu tiên, rồi chỉ dùng tool đọc `spa_*` của vai mình. Không có tool ghi.
- Giao việc: `POST /api/spa/bots/ask` (quyền `bot.assign`) → agent_tasks kind `spa-bot`. Kết quả nằm trong chat của bot.
- Lịch chạy: công tắc trên từng thẻ tạo/xoá routine GenBot theo giờ gợi ý (mặc định TẮT, chủ tự bật).
- Cài đặt chung: tên phòng khám, kênh nhắn chính, người nhận chuyển tiếp. Lưu xong bấm "Cập nhật đội bot" để bot nhận.
- Quyền mới (migration 069): `bot.view`, `bot.assign` (Admin + Quản lý), `bot.settings` (Admin).
- Quyết định mặc định cho mục 5: giữ đủ 14 vai; KHÔNG loại tin nào được tự gửi (mọi tin là nháp); kênh mặc định
  Zalo cá nhân; người nhận chuyển tiếp mặc định "lễ tân". Đổi ở màn Đội bot.

## 1. Khung chung (dùng lại thứ đã có, không dựng mới)

- **Cấu trúc**: mỗi *vai* là một bot GenBot riêng trong department
  `lenxy-spa`; giao việc qua `agent-tasks`; mỗi vai có `SKILL.md` riêng trong `modules/spa/bots/skills/`.
- **Lịch chạy** (báo cáo sáng, quét khách cần chăm…) dùng GenBot routines (`/routines`).
- **Nhắn khách** đi qua outbox của bot CSKH (`care/`): mặc định **lưu nháp chờ duyệt**, chỉ tự gửi khi chủ bật
  riêng cho từng loại tin. Giữ giờ nghỉ, hạn mức, opt-out như hiện tại.
- **Luật cứng giữ nguyên từ `agent-tools.ts`:** bot chỉ ĐỌC dữ liệu spa. Không tạo đơn, không thu tiền, không trừ
  buổi, không phát hành/thu hồi thẻ, không lập phiếu thu chi, không sửa giá. Mọi việc chạm tiền: bot soạn đề xuất,
  người bấm.
- **Dữ liệu nhạy cảm:** hồ sơ y tế và ảnh da đầu chỉ đưa cho vai cần (Aftercare, KTV), che SĐT khi đưa vào
  prompt marketing; ảnh trước/sau chỉ dùng làm nội dung khi khách đã tick đồng ý.

## 2. Danh sách vai đề xuất

### A. Sale

| # | Vai | Việc chính | Đầu vào | Đầu ra |
|---|---|---|---|---|
| S1 | **Tư vấn viên SMP** | Trả lời khách mới trên Zalo/FB/IG: hỏi tình trạng (hói đỉnh, thưa, sẹo, vùng), xin ảnh, giải thích SMP, báo giá đúng bảng giá, mời đặt lịch tư vấn. Xin giảm giá / khiếu nại → chuyển người. | Danh mục dịch vụ spa, FAQ SMP, lịch trống | Tin trả lời, lead có ghi chú nhu cầu, lịch tư vấn *đề xuất* |
| S2 | **Bám lead** | Lead đã hỏi giá mà chưa đặt lịch: nhắc ở mốc 1 / 3 / 7 ngày, mỗi lần một góc khác (ảnh trước/sau, câu hỏi hay gặp, ưu đãi đang có). Dừng khi khách từ chối. | Hội thoại CSKH + lịch hẹn | Nháp tin follow-up, danh sách lead "nóng" cho lễ tân gọi |
| S3 | **Gia hạn & bảo dưỡng** | Thẻ sắp hết buổi; khách xong phác đồ 12–24 tháng → mời touch-up/bảo dưỡng; khách xong buổi 1 mà chưa đặt buổi 2. | `spa_cards_with_remaining_sessions` + lịch sử buổi | Nháp tin mời + gợi ý gói (lễ tân lên đơn) |

### B. Vận hành

| # | Vai | Việc chính | Đầu ra |
|---|---|---|---|
| O1 | **Điều phối lịch (lễ tân ảo)** | 7h sáng: tóm tắt lịch hôm nay theo KTV, lịch chưa xác nhận, KTV quá tải, giờ trống bán được. Nhắc khách trước 24h / 2h. Khách đặt online chưa ai nhận > 10 phút → báo. | Bản tin nhóm nội bộ, nháp tin nhắc lịch |
| O2 | **Aftercare SMP** | Sau mỗi buổi: gửi hướng dẫn chăm sóc (không gội, tránh nắng, mồ hôi, bơi…), hỏi thăm ngày 3 và ngày 7, nhắc buổi kế theo giãn cách phác đồ. Khách báo sưng, đỏ, chảy dịch → chuyển KTV ngay. | Tin chăm sóc, cờ "cần KTV xem" |
| O3 | **Kho** | Tồn thấp / âm, vật tư theo định mức (mực, kim, gây tê) so với lịch tuần tới, phiếu xuất không có phiếu nhập. | Đề xuất phiếu nhập (nháp), cảnh báo |
| O4 | **Soát dữ liệu** | Hằng ngày: đơn không có phương thức thanh toán, dịch vụ thời lượng 0, buổi đã trừ mà thiếu ghi chú/ảnh, hồ sơ trùng SĐT, lịch "đã đến" mà không có đơn. Đo đúng các chỉ tiêu ở `01-business-requirements.md` mục 2. | Danh sách việc cần sửa, gán người |

### C. Marketing

| # | Vai | Việc chính | Đầu ra |
|---|---|---|---|
| M1 | **Nội dung trước/sau** | Lấy ca đẹp (khách đã đồng ý), soạn caption, kịch bản reels/TikTok, đưa sang Video Studio dựng. Lịch đăng tuần. | Bản nháp bài + kịch bản, chờ duyệt |
| M2 | **Tái kích hoạt (win-back)** | Khách > 90 ngày chưa quay lại, thẻ còn buổi mà chưa đặt lịch ("tiền đã thu, dịch vụ chưa trả"). Phân nhóm, soạn tin cá nhân hoá. | Danh sách + nháp tin ZNS/Zalo |
| M3 | **Đánh giá & giới thiệu** | Khách xong phác đồ, hài lòng (aftercare không có cờ đỏ) → xin review Google/FB, mời chương trình giới thiệu bạn. | Nháp tin, theo dõi ai đã review |
| M4 | **Nguồn khách → doanh thu** | Nối nguồn khách (ads, TikTok, giới thiệu, vãng lai) với doanh thu thật từ đơn spa để ra chi phí/khách và ROAS thật; dùng chung module `marketing/` ads. | Báo cáo tuần: kênh nào ra tiền |

### D. Quản lý & tiền (chỉ đọc, chỉ đề xuất)

| # | Vai | Việc chính | Đầu ra |
|---|---|---|---|
| Q1 | **Báo cáo sáng cho chủ** | Doanh thu hôm qua / tháng, tiền thu vs ghi nợ, lịch hôm nay, khách mới, KPI từng KTV, cảnh báo từ O3/O4. | Một tin tóm tắt mỗi sáng |
| Q2 | **Nhắc công nợ** | Khoản nợ đến hạn / quá hạn: soạn tin nhắc lịch sự, theo mức tuổi nợ. Dùng lại skill `nhac-no-zalo`, `thu-hoi-no-qua-han` của Kế toán. | Nháp tin, không bao giờ tự gửi |
| Q3 | **Trợ lý nội bộ** | Nhân viên hỏi: giá, quy trình, chính sách hoàn, cách trừ buổi, SOP aftercare. Trả lời theo tài liệu spa. | Trả lời trong nhóm nội bộ |

## 3. Tool đọc cần thêm vào `agent-tools.ts`

Đang có: `spa_customers_needing_care`, `spa_cards_with_remaining_sessions`, `spa_open_debts`, `spa_revenue_summary`.

| Tool mới | Phục vụ |
|---|---|
| `spa_appointments_day` (theo ngày, KTV, trạng thái) | O1, Q1 |
| `spa_free_slots` (giờ trống theo KTV + thời lượng dịch vụ) | S1, S2, O1 |
| `spa_aftercare_due` (buổi vừa làm, buổi kế đến hạn theo giãn cách) | O2, S3 |
| `spa_low_stock` + `spa_material_forecast` | O3 |
| `spa_data_quality_issues` | O4 |
| `spa_customer_sources` (nguồn → số khách → doanh thu) | M4 |
| `spa_staff_kpi` (doanh thu, số buổi, hoa hồng theo KTV) | Q1 |
| `spa_service_catalog` (giá, thời lượng, mô tả công khai) | S1, Q3 |

Tất cả chỉ `SELECT`, giữ quy ước thiếu bảng → `partial: true`.

## 4. Đề xuất thứ tự làm

| Đợt | Vai | Vì sao trước |
|---|---|---|
| **1** | Q1 Báo cáo sáng, O1 Điều phối lịch, O4 Soát dữ liệu | Chỉ đọc, chỉ nhắn nội bộ → không rủi ro với khách; giúp chạy thật hệ thống mới tuần đầu cắt chuyển |
| **2** | O2 Aftercare, S3 Gia hạn & bảo dưỡng, M2 Win-back | Ra tiền trực tiếp từ khách cũ; đúng mục 3 ở roadmap v1.1 |
| **3** | S1 Tư vấn viên SMP, S2 Bám lead | Cần FAQ SMP + bảng giá chốt, và nối kênh Zalo/FB vào dữ liệu spa |
| **4** | M1, M3, M4, Q2, Q3, O3 | Cần ảnh trước/sau có đồng ý, kho đã chạy, dữ liệu nguồn khách đủ dài |

## 5. Cần chủ quyết (đã chọn mặc định, xem mục 0)

1. Giữ đủ 14 vai hay gộp (ví dụ S2 vào S1, M3 vào O2, Q3 vào S1) để chạy ít bot GenBot hơn?
2. Loại tin nào được **tự gửi** không cần duyệt? (gợi ý: chỉ nhắc lịch O1 và hướng dẫn aftercare O2)
3. Kênh nhắn khách chính: Zalo cá nhân, Zalo OA/ZNS hay Messenger?
4. Ai nhận chuyển tiếp (handoff) cho từng nhóm: lễ tân, KTV trưởng hay chủ?
