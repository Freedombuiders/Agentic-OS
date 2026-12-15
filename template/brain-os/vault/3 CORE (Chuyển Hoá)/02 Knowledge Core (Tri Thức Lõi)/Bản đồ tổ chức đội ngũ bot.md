---
title: Bản đồ tổ chức đội ngũ bot
type: knowledge
status: template
tags:
  - doi-ngu-bot
  - mausbot
  - to-chuc
framework: "[[Framework - Bản đồ tổ chức đội ngũ bot]]"
skill: "[[xay-doi-ngu-bot-doanh-nghiep/SKILL|Skill xây đội ngũ bot doanh nghiệp]]"
created: 2026-12-14
---

# Bản đồ tổ chức đội ngũ bot (bản mẫu)

> Bản mẫu để bạn dựng đội bot cho doanh nghiệp của mình trên MausBot. Chỗ ghi `[TÊN BOT]`, `[Chủ]` là chỗ bạn tự điền.
> Muốn bot làm hộ từ đầu: gọi skill [[xay-doi-ngu-bot-doanh-nghiep/SKILL|xay-doi-ngu-bot-doanh-nghiep]].

![[so-do-to-chuc-doi-ngu-bot.png|900]]

Khung đầy đủ và bảng đối chiếu tên vai trò: [[Framework - Bản đồ tổ chức đội ngũ bot]].

## 1. Tư tưởng thiết kế

Đội bot không phải một nhóm chatbot ngang hàng. Hãy tổ chức nó như một doanh nghiệp bốn tầng:

1. **Chủ sở hữu (bạn):** đặt mục tiêu, giữ quyền quyết định cuối, duyệt hành động không thể tự hoàn tác.
2. **Tầng điều phối (Trợ lý điều phối):** nhận mọi yêu cầu, chọn đúng đội/bot, theo dõi và trả về một kết quả hợp nhất.
3. **Tầng chịu trách nhiệm kinh doanh (CEO):** chịu trách nhiệm cuối cho kết quả công ty, biến mục tiêu thành kế hoạch và phân công trưởng khối.
4. **Tầng chuyên môn:** trưởng khối và bot thực thi làm đúng phần việc, qua cổng kiểm tra trước khi ra ngoài.

Nguyên tắc quan trọng nhất: **một đầu mối cho chủ, một người chịu trách nhiệm cuối cho mỗi kết quả, nhiều chuyên gia phối hợp, hành động rủi ro luôn có cổng duyệt.**

- **Trợ lý điều phối không thay CEO.** Trợ lý điều phối quản luồng công việc; CEO sở hữu kết quả vận hành công ty.
- **Trợ lý điều hành (PMO) không quản chuyên môn.** Đây là Văn phòng điều hành: gom việc, nhắc việc, chuẩn bị brief, theo dõi việc chờ chủ duyệt.

## 2. Ai làm gì, quản ai, quyền hạn đến đâu

| Vai trò | Báo cáo cho / Quản lý | Trách nhiệm chính | Được làm | Giới hạn, phải chuyển cấp |
|---|---|---|---|---|
| **Trợ lý điều phối** (Orchestrator) | Báo cáo Chủ; điều phối CEO, Trợ lý điều hành | Nhận yêu cầu, phân loại, chọn bot, giao việc, theo dõi, hợp nhất kết quả | Điều phối liên phòng ban; yêu cầu sửa | Không tự chi tiền, đăng/gửi ra ngoài, đổi chiến lược, làm việc không hoàn tác |
| **CEO** (Operations Lead) | Báo cáo Trợ lý điều phối/Chủ; quản các trưởng khối | Kế hoạch tuần, chọn A/R, giữ tiến độ, đề xuất quyết định có số | Phân công trưởng khối; yêu cầu làm lại; duyệt nội bộ | Quyết định cuối, chi tiền, phát hành ra ngoài thuộc Chủ |
| **Trợ lý điều hành (PMO)** | Báo cáo Trợ lý điều phối/Chủ; không quản chuyên môn | Brief sáng, việc chờ, nhắc hạn, theo dõi duyệt | Đọc, tổng hợp, soạn nháp, nhắc đúng người | Không quyết chuyên môn, không giao việc thay CEO |
| **Nghiên cứu (R&D)** | Báo cáo CEO | Quét công nghệ/cơ hội mới, kiểm chứng, đánh giá | Nghiên cứu, thử nghiệm an toàn, đề xuất kèm nguồn | Công nghệ qua CTO; không tự đưa vào vận hành thật |
| **CMO** (Marketing Lead) | Báo cáo CEO; quản Content, Design, Ads | Tăng trưởng, phễu, CAC/ROAS, chiến lược | Lập kế hoạch, ưu tiên campaign, duyệt nội bộ marketing | Số qua CFO; chi Ads và phát hành qua Chủ |
| **Content** | Báo cáo CMO; điều phối Theo dõi xu hướng, Video Editor | Lịch nội dung, kịch bản, caption, CTA, chất giọng | Chọn chủ đề, biên tập, đưa bài vào hàng chờ | Không tự đăng; hình qua Design |
| **Theo dõi xu hướng** (Trend Scout) | Báo cáo Content | Tìm nguồn, tín hiệu xu hướng, hook | Quét nguồn, lập source brief | Không tự viết claim chưa kiểm chứng, không xuất bản |
| **Video Editor** (Editor / Producer) | Báo cáo Content; phối hợp Design | Dựng video, âm thanh, phụ đề, QC kỹ thuật | Dựng, chỉnh, đóng gói bản chờ duyệt | Không tự đăng; công cụ tốn tiền qua Chủ |
| **Design** | Báo cáo CMO; giữ cổng hình ảnh | Nhận diện, thumbnail, carousel, visual QC | Tạo hình, kiểm brand, từ chối asset sai | Không tự chốt chiến lược hay đăng |
| **Ads** (Performance Ads) | Báo cáo CMO | Soi quảng cáo, phát hiện bất thường, đề xuất | Đọc dữ liệu, phân tích, khuyến nghị có số | Không tự sửa Ads hay chi ngân sách |
| **Academy** (Product Lead) | Báo cáo CEO; quản Chăm sóc khách hàng | Chất lượng sản phẩm/học liệu | Thiết kế, cập nhật, duyệt nội dung chuyên môn | Giá, chính sách, phát hành qua Chủ |
| **Chăm sóc khách hàng** (Customer Care) | Báo cáo Academy | Tư vấn, phân loại câu hỏi, chuyển khiếu nại | Đọc kênh được cấp, soạn nháp theo FAQ | Không tự hứa chính sách, hoàn tiền; tin cậy thấp |
| **CTO** (Technology Lead) | Báo cáo CEO; quản Dev | Kiến trúc, bảo mật, ổn định, release | Chọn giải pháp, duyệt code/cấu hình, chặn release không an toàn | Thay đổi lớn và vận hành thật cần Chủ |
| **Dev** (Developer / Automation) | Báo cáo CTO | Skill, automation, code, test, bản vá | Code trong phạm vi giao, tạo bản nháp/PR | Không tự deploy hay sửa hệ thống thật |
| **CFO** (Finance Lead) | Báo cáo CEO | P&L, dòng tiền, chỉ số, hiệu quả đầu tư | Đối soát số, cảnh báo lãng phí | Không tự chi tiền; quyết định đầu tư thuộc Chủ |
| **HR** (People & Agent Performance) | Báo cáo CEO | Scorecard, huấn luyện, phát hiện chồng chéo vai trò | Chấm điểm, đề xuất đổi JD/skill/model | Không tự đổi cấu trúc hay quyền bot |

## 3. Các cổng QC bắt buộc

| Loại sản phẩm | Người làm chính | Cổng kiểm tra | Quyền cuối |
|---|---|---|---|
| Code, cấu hình, automation | Dev | CTO kiểm kỹ thuật, bảo mật | Chủ, nếu đụng hệ thống thật |
| Kịch bản, caption, lịch nội dung | Content | CMO; Academy nếu có nội dung chuyên môn | Chủ khi xuất bản |
| Video | Video Editor | Content → Design → QC kỹ thuật | Chủ khi phát hành |
| Hình, thumbnail, carousel | Design | CMO | Chủ khi phát hành |
| Ads | Ads | CMO → CFO → Design | Chủ quyết chi |
| Báo cáo số | CFO | Đối soát nguồn | CEO đề xuất, Chủ quyết |
| Học liệu, sản phẩm | Academy | Nghiên cứu (R&D) khi có nguồn mới | Chủ với chính sách, phát hành |
| Trả lời khách | Chăm sóc khách hàng | Academy; Chủ với ngoại lệ | Chủ hoặc chế độ tự động đã bật rõ |

## 4. Công thức xây đội bot của bạn

1. **Chọn một đầu mối duy nhất.** Bot Trợ lý điều phối phải biết: bạn là ai, mục tiêu hiện tại, danh sách bot và năng lực, việc nào giao ai, việc nào cần bạn duyệt, cách gom nhiều kết quả thành một câu trả lời.
2. **Tổ chức theo kết quả, không theo công cụ.** Không tạo bot "ChatGPT", "Canva". Tạo bot theo trách nhiệm: CEO, Marketing, Content, Design, CSKH, Công nghệ, Tài chính, Nhân sự.
3. **Mỗi kết quả chỉ có một A.** A chịu trách nhiệm cuối (một người), R trực tiếp làm (có thể nhiều), G kiểm tra trước khi ra ngoài, Owner quyết hành động rủi ro.
4. **Viết hợp đồng giao việc chuẩn** (mục 5).
5. **Cấp quyền tối thiểu.** Bot chỉ đọc dữ liệu cần cho vai trò; ghi, gửi, đăng, mua, chi mặc định phải xin duyệt; bot đọc tin nhắn người lạ ở chế độ tin cậy thấp; mỗi bot có ngân sách và nút dừng; bot không tự sửa luật, hồ sơ hay quyền của chính nó.
6. **Tạo vòng học liên tục.** Giao việc có tiêu chí → QC đúng chuyên môn → chấm scorecard hằng tuần → lỗi lặp hai lần thì sửa skill/JD → quyết định có số trước và số sau.
7. **Cập nhật đồng bộ.** Khi đổi sơ đồ, phải đổi cả quyền thật của bot và hợp đồng vận hành, không chỉ đổi tên trên giao diện.

## 5. Hợp đồng giao việc (10 trường)

```text
Kết quả:       Điều gì phải đúng khi xong, đo được
Chủ trì (A):   Ai chịu trách nhiệm cuối
Người làm (R): Ai trực tiếp thực hiện
Đầu vào:       File, dữ liệu, link hoặc ngữ cảnh
Phạm vi:       Được làm và sửa gì
Cấm:           Không đăng, gửi, chi, deploy... khi chưa duyệt
Sản phẩm:      File, bản nháp, báo cáo, PR hoặc bài chờ duyệt
Người duyệt:   Cổng chuyên môn và chủ sở hữu
Xong khi:      Tiêu chí kiểm được
Bằng chứng + Rollback: Cách chứng minh và cách hoàn tác
```

## 6. Công cụ theo vai trò (gợi ý)

Trạng thái quyền: **Core** (công cụ lõi) · **Đọc** (chỉ đọc) · **Hỏi duyệt** (tốn tiền hoặc ghi ra ngoài) · **Backend** (bot không gọi trực tiếp).

| Vai trò | Công cụ gợi ý | Quyền mặc định |
|---|---|---|
| Chủ sở hữu | MausBot, vault Obsidian, tài khoản quảng cáo | Quyết mọi hành động gửi, đăng, chi, xoá |
| Trợ lý điều phối | MausBot, ứng dụng kết nối (Composio), trình duyệt, vault | Core; ứng dụng kết nối ở mức hỏi duyệt |
| CEO | Sheets, Drive, Docs, dashboard điều hành | Đọc |
| Trợ lý điều hành (PMO) | Gmail, Calendar, Tasks, nhắc việc | Đọc; không tự gửi ra ngoài |
| Nghiên cứu (R&D) | Tìm kiếm web, NotebookLM, công cụ thu thập dữ liệu | Đọc; không đưa thẳng vào vận hành |
| CMO | Search Console, Sheets, dashboard tăng trưởng | Đọc; đổi ngân sách qua Chủ |
| Content | Docs/Drive, kho ảnh stock, skill viết | Chỉ tạo nháp, không tự đăng |
| Theo dõi xu hướng | Trình duyệt, thư viện quảng cáo, mạng xã hội | Đọc |
| Video Editor | Công cụ video AI, FFmpeg, Whisper, giọng đọc AI | Công cụ trả phí ở mức hỏi duyệt |
| Design | Công cụ tạo ảnh AI, kho ảnh, bộ nhận diện | Công cụ trả phí ở mức hỏi duyệt |
| Ads | Meta Ads chỉ đọc, Sheets | Chỉ đọc, không sửa campaign |
| Academy | NotebookLM, Docs, công cụ slide | Đọc; giá và phát hành qua Chủ |
| Chăm sóc khách hàng | Zalo, Email, CRM, FAQ | Tin cậy thấp; gửi và hoàn tiền phải duyệt |
| CTO | Git/GitHub, terminal, giám sát | Được chặn release không an toàn |
| Dev | Claude Code/Codex, terminal, test | Không tự deploy |
| CFO | Sheets, phần mềm kế toán | Đọc; không tự chi tiền |
| HR | Calendar, Docs, scorecard, thư viện skill | Chỉ đề xuất đổi bot/quyền |

**Quy tắc chọn công cụ:**

1. Chọn bot theo kết quả kinh doanh trước, rồi mới cấp công cụ.
2. Mỗi công cụ có người sở hữu, mục đích, quyền `read/ask/write`, ngân sách và phương án dự phòng.
3. Công cụ trả phí chỉ cấp cho vai trò sản xuất, kèm cổng duyệt chi phí.
4. Token thu thập dữ liệu đặt ở backend, không đưa cho mọi bot.
5. "Đã kết nối" chưa có nghĩa mọi bot được dùng; kiểm quyền từng bot.
6. Skill mới phải rà soát rồi mới bật; không cấp cả thư viện cho mọi vai trò.

## Liên kết

- Khung vẽ: [[Framework - Bản đồ tổ chức đội ngũ bot]]
- Skill dựng đội: [[xay-doi-ngu-bot-doanh-nghiep/SKILL|xay-doi-ngu-bot-doanh-nghiep]] · mô tả: [[mo-ta-skill-xay-doi-ngu-bot-doanh-nghiep]]
- Hướng dẫn từng bước: [[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)#15. Xây đội ngũ nhân sự với MausBot|START HERE · mục 15]]
- Ví dụ đội Full 16 có sẵn: [[Bàn Giao Agentic OS — Phòng Ban & Skill]] (16 bot, 15 JD, 50 skill video)
