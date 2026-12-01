# Hướng dẫn sử dụng Open AgenticOS (AIOS-Lite)

Open AgenticOS là hệ điều hành cho một đội agent AI, chạy trên máy của bạn. Mỗi agent là một bot **GenBot**. Các bot dùng chung Second Brain (ghi chú markdown của công ty), bộ nhớ và skill. Bạn thêm module khi cần: chăm sóc khách, Zalo, Gmail, Facebook, quảng cáo, tài chính, KOL, video. Dữ liệu nằm trong thư mục `data/` trên máy bạn.

**Góp ý, báo lỗi:** mở một issue trong repo của dự án.

Mục lục:

1. [Cài đặt lần đầu](#1-cài-đặt-lần-đầu)
2. [Thiết lập lần đầu](#2-thiết-lập-lần-đầu)
3. [Nối bot GenBot](#3-nối-bot-genbot)
4. [Thanh bên và trang Hôm nay](#4-thanh-bên-và-trang-hôm-nay)
5. [Giao việc, lịch định kỳ, trò chuyện](#5-giao-việc-lịch-định-kỳ-trò-chuyện)
6. [Đội AI · Bot và phân quyền](#6-đội-ai--bot-và-phân-quyền)
7. [Brain, Skills, Bộ nhớ](#7-brain-skills-bộ-nhớ)
8. [Module: thêm, gỡ, cài đặt](#8-module-thêm-gỡ-cài-đặt)
9. [Từng module](#9-từng-module)
10. [Kết nối và Integrations](#10-kết-nối-và-integrations)
11. [Mục Nâng cao](#11-mục-nâng-cao)
12. [Cài đặt và Dừng khẩn cấp](#12-cài-đặt-và-dừng-khẩn-cấp)
13. [Khoá bí mật, sao lưu, chuyển máy](#13-khoá-bí-mật-sao-lưu-chuyển-máy)
14. [Xử lý sự cố](#14-xử-lý-sự-cố)

---

## 1. Cài đặt lần đầu

Cần **Node.js 22** trở lên và git. Tải repo về, rồi chạy một lệnh trong thư mục repo:

```bash
./install.sh                                                   # macOS (Apple Silicon)
powershell -ExecutionPolicy Bypass -File .\install.ps1          # Windows
npm run setup                                                  # máy đã có Node
```

Lệnh cài kiểm Node, cài thư viện (`npm ci`), tạo `.env` kèm một khoá mã hoá ngẫu nhiên `AIOS_ENCRYPTION_KEY` (không ghi đè `.env` đã có), rồi chạy app và mở trình duyệt. Terminal in một liên kết **đăng nhập chủ**: mở nó một lần. Thứ duy nhất nằm ngoài thư mục dự án là app GenBot: lệnh cài **hỏi trước** khi cài; chạy không có người thì bỏ qua, trừ khi thêm `--yes`; không muốn cài lúc này thì thêm `--no-genbot`. Chạy lại bao nhiêu lần cũng được. Lệnh cài chạy bản dev: giao diện ở http://127.0.0.1:5173, API ở cổng 4380 (bản build một cổng: `npm run build && npm start`, mở http://127.0.0.1:4380). Chi tiết: [CAI-DAT.md](../CAI-DAT.md).

**Kiểm tra máy:** `npm run doctor` (tức `aios doctor`). Mỗi mục một dòng, thiếu gì thì có một dòng cách sửa: Node, các cổng, GenBot, các bot, yt-dlp và ffmpeg (cho Dream 100), cloudflared (nối điện thoại từ xa), git trong các thư mục brain. Doctor chỉ đọc.

## 2. Thiết lập lần đầu

Lần mở đầu, trang **Hôm nay** có một thanh mời bạn vào **Thiết lập lần đầu** (`/setup`). Có năm bước. Bước nào cũng bỏ qua được, và làm lại được ở **Cài đặt › Thiết lập lần đầu**.

1. **Brain cho công ty đầu tiên.** Trả lời năm câu hỏi (bán gì, khách là ai, khác người khác ở đâu, giọng nói, mục tiêu). App tạo thư mục `./brain/<tên-công-ty>` với `cong-ty.md`, `giong-noi.md`, `san-pham/tong-quan.md`, `chinh-sach/README.md`. Bạn sửa tiếp các ghi chú này lúc nào cũng được.
2. **Nối GenBot và kiểm tra** bằng doctor (xem mục 3).
3. **Cài đội ba bot**: gói **Đội AgenticOS mặc định** gồm Bot CSKH, Bot Nội dung, Bot Trợ lý, đọc brain của công ty.
4. **Zalo (tuỳ chọn).** Màn hình nói rõ: module `zalo` theo giấy phép **AGPL-3.0-only**, và dùng thư viện không chính thức (zca-js), nên nick có thể bị hạn chế hoặc bị khoá. Chỉ cài khi bạn đánh dấu đồng ý. Cài xong thì quét QR ở trang Zalo.
5. **Composio (tuỳ chọn).** Dán Project API key của Composio. App ghi khoá vào `.env` (`COMPOSIO_API_KEY`). Có khoá thì các module marketing, social, ads, learn được thêm.

**Bản gọn.** Cài mới tự thêm các module `care`, `crm`, `marketing`, `social`, `ads`, `learn`, `dream`. Module cần Composio thì chờ tới khi bạn nối Composio. Các module khác (`zalo`, `gmail`, `kol`, `video`, `radar`, `experts`, `finance`) bạn tự thêm ở trang **Module**. Muốn đổi danh sách: đặt `AIOS_DEFAULT_MODULES` trong `.env` (ví dụ `care,crm`; `off` là không thêm gì). Zalo không bao giờ được thêm tự động.

## 3. Nối bot GenBot

Mọi agent là một bot GenBot. Các động cơ cũ (Claude Code, Codex, Grok, Hermes) và Chợ Agent cũ đã bỏ. Mỗi lượt chạy (trả lời trong Trò chuyện, soạn trả lời khách, viết bài) đi qua bot GenBot đã nối. Hướng dẫn đầy đủ: [huong-dan-noi-genbot.md](huong-dan-noi-genbot.md).

1. Trong app GenBot: tạo bot, bật **Bot API**, chép khoá (chỉ hiện một lần) và mã bot.
2. Trong **Đội AI · Bot**: kiểm địa chỉ GenBot, bấm **Thêm bot GenBot** (hoặc **Sửa** bot có sẵn), điền mã bot, dán khoá, bấm **Kiểm tra rồi lưu**.

Mỗi cửa hàng nên có bot GenBot riêng, mỗi vai trò một bot. Khoá bot được mã hoá trong app, không ghi vào `agent.yaml` hay nhật ký.

## 4. Thanh bên và trang Hôm nay

Thanh bên chia thành các phần:

| Phần | Gồm |
|---|---|
| (trên cùng) | **Hôm nay**, **Gọi trợ lý** (chưa làm), **Trò chuyện** |
| BRAIN | **Đồ thị**, **Second Brain**, **Kho dữ liệu** |
| MARKETING | trang của các module marketing đã thêm (Pages, Lịch đăng, YouTube, Dream 100, Chuyên gia…) |
| SALE | nhóm **Chăm sóc khách hàng** (Hộp thư, Nháp chờ duyệt, Khách hàng, Việc chăm sóc…) và các kênh bán hàng đã thêm (Zalo, Gmail…) |
| ĐỘI AI VÀ HỆ THỐNG | **Đội AI · Bot**, **Công việc**, **Lịch định kỳ**, **Kết nối**, **Cài đặt**, nhóm **Nâng cao** (đóng sẵn): Gói Team, Skills, Bộ nhớ, Đề xuất cải tiến, Chi phí AI, Ngân sách AI, Nhật ký, Module. Trang Tài chính ở nhóm **Khác** |

**Hôm nay** (trước đây là Tổng quan) là trang đầu tiên khi mở app.

- **Cần bạn:** việc chờ duyệt, việc lỗi, lệnh chờ duyệt, cảnh báo của module. Bấm ✓ để đánh dấu đã xử lý. **AI đã tự làm:** việc bot chạy xong hôm nay. **Đội AI:** các bot đang bật.
- **Số liệu kinh doanh** theo kỳ 7 / 30 / 90 ngày, có so với kỳ trước: doanh thu và chi phí, lợi nhuận ước tính, ROAS (Tài chính); hiệu quả nội dung (Marketing); bán hàng qua Zalo, mặc định chỉ tính chat 1-1 (Zalo).
- **Theo dõi nhanh:** thẻ nhỏ của module (khách đang chờ, nháp chờ duyệt, bài sắp đăng, báo cáo Radar).
- Khối nào trống là module chưa được thêm hoặc chưa có dữ liệu. App không bịa số; chưa biết thì ghi "—".

## 5. Giao việc, lịch định kỳ, trò chuyện

- **Công việc:** bấm **Tạo việc**, chọn bot, viết yêu cầu. Việc đi qua *Chờ → Đang chạy → Chờ duyệt / Xong / Lỗi*. Mở một việc để xem từng lượt chạy, câu trả lời, bình luận. Bình luận vào việc sẽ gọi bot làm tiếp. Bot có thể chia việc con cho bot khác, ghi nhớ điều quan trọng, hoặc dừng ở *Chờ duyệt* khi cần bạn xem. Việc chờ bạn hiện ở **Cần bạn**.
- **Lịch định kỳ:** đặt lịch (ví dụ 8 giờ sáng mỗi ngày) để bot tự làm báo cáo, tổng hợp, kiểm tra.
- **Trò chuyện:** chat trực tiếp với một bot. Mỗi tin nhắn cũng là một việc, có nhật ký như việc thường. Việc không chỉ định bot thì về Bot Trợ lý (nếu đã có khoá).

## 6. Đội AI · Bot và phân quyền

**Đội AI · Bot** (`/bots`) thay cho trang Agents cũ. Mỗi bot một thẻ: mã bot, trạng thái khoá, lần kiểm tra gần nhất, số lượt hôm nay so với trần mỗi ngày, module nào đang dùng bot, thư mục brain được đọc và ghi. Nút: **Kiểm tra**, **Sửa**, **Đổi khoá**, **Tạm dừng**, **Xoá**. Thêm bot mới từ mẫu (CSKH Zalo, Nội dung, Trợ lý).

Nút **Lượt chạy, quyền** trên thẻ mở trang của bot với ba tab: Lượt chạy, Trò chuyện, Quyền.

- Tab **Quyền**: thư mục Second Brain được đọc hay ghi, bộ nhớ chung và riêng, skill, quyền trong từng module. Bot GenBot không dùng MCP hay integration, nên phần đó bị ẩn. Huy hiệu *Chặn cứng* là hệ thống chặn thật; *Chỉ dặn trong prompt* chỉ là lời nhắc, không phải rào bảo mật.
- Mặc định bot **không có quyền gì**. Mọi hành động ra ngoài (gửi Zalo, email, đăng Facebook) mặc định chỉ là **nháp** chờ bạn duyệt.
- `agent.yaml` cũ còn ghi Claude, Codex… vẫn được nạp nhưng không chạy; thẻ có nút **Chuyển sang GenBot**.

## 7. Brain, Skills, Bộ nhớ

- **Second Brain:** các thư mục ghi chú markdown (có thể là vault Obsidian của bạn). Bot đọc trong đó khi làm việc, chỉ ở thư mục được cấp quyền. **Đồ thị** cho thấy ghi chú nào liên kết với ghi chú nào.
- **Kho dữ liệu:** gói dữ liệu tải từ cloud của dự án (cần đăng nhập cloud). Mỗi lần cài gói có bản xem trước, rồi gói vào một thư mục brain bạn chọn. Cập nhật hoặc gỡ được.
- **Skills** (Nâng cao): thư viện kỹ năng, mỗi skill là một thư mục có `SKILL.md`. Bảng skill × bot cho bạn chọn bot nào dùng skill nào.
- **Bộ nhớ** (Nâng cao): điều ngắn bot cần nhớ lâu (giờ làm việc, quy ước). Bộ nhớ chung của cả đội hoặc riêng từng bot. Bạn thêm, sửa, ghim được.

## 8. Module: thêm, gỡ, cài đặt

Vào **Nâng cao › Module**.

- **Thêm:** menu của module hiện ngay, không cần khởi động lại. Có thể kèm bot mẫu. Thêm **Zalo** thì app hiện điều kiện giấy phép AGPL và rủi ro khoá nick, phải đánh dấu đồng ý (dòng lệnh: `npm run aios -- module add zalo --accept-license`).
- **Cài đặt:** công tắc và thông số của module (cho phép tự gửi, cho phép đăng bài, địa chỉ ERP…). Khoá bí mật nhập ở đây được mã hoá.
- **Gỡ (giữ dữ liệu):** tắt module, dữ liệu còn nguyên, thêm lại lúc nào cũng được. **Xoá dữ liệu:** chỉ khi đã gỡ, phải gõ đúng mã module, không hoàn tác được.

Module nào còn thiếu điều kiện (khoá Composio, module khác) thì thẻ module ghi rõ. Module chỉ đọc được khoá của những dịch vụ nó khai báo trong `module.json`.

## 9. Từng module

### Chăm sóc khách hàng (`care`)

Hộp thư chung cho mọi kênh (Zalo, Gmail…), ở nhóm **Chăm sóc khách hàng** trong phần **SALE** của thanh bên.

- **Hộp thư:** danh sách hội thoại, khung tin nhắn, ô trả lời và hồ sơ khách. Lọc theo *Chờ khách, Chưa giao, AI đang lo…*
- **Nháp chờ duyệt:** câu trả lời bot soạn sẵn. Duyệt, sửa, hoặc bỏ.
- **Khách hàng:** hồ sơ khách (thông tin, nhu cầu, lịch sử đa kênh). Có module `crm` thì mở các màn của CRM.
- **Kênh & agent:** gán bot phụ trách từng kênh và chế độ AI: *Tắt, Soạn nháp, Tự gửi*. Thêm **Việc chăm sóc**, **Quy tắc**, **Nhật ký CSKH**.
- **Cài đặt** của module: *Cho agent trả lời khách* (tắt là dừng khẩn cấp phần trả lời), *Cho phép chế độ Tự động gửi*, giờ nghỉ, độ trễ khi tự gửi.

Lời khuyên: bắt đầu với **Soạn nháp**, xem bot trả lời vài ngày rồi mới bật **Tự gửi**.

### Khách hàng (`crm`)

Mỗi khách của `care` có một ghi chú `khach-hang/<tên-khách>.md` trong Second Brain. App tự tạo và cập nhật ghi chú; bạn ghi thêm gì tuỳ ý ngoài các khối của máy. Cần chọn thư mục brain trong Cài đặt module, chưa chọn thì không ghi file. Màn hình: **Giai đoạn** (kéo thẻ khách giữa các cột), **Tất cả khách**, **Hồ sơ** (có đơn hàng và xếp hạng A/B/C), **Khách tốt nhất**. Đổi `giai_doan` trong Obsidian thì app đổi theo; các thông tin khác sửa trong app.

### Zalo (`zalo`)

- Không được thêm tự động. Phải đồng ý giấy phép AGPL-3.0-only và chấp nhận rủi ro nick bị hạn chế hoặc khoá (mục 2 và 8).
- **Zalo · Tài khoản:** thêm nick bằng **quét QR** bằng app Zalo trên điện thoại. Phiên được lưu, khởi động lại app không phải quét lại.
- Tin nhắn mới tự vào **Hộp thư** của module Chăm sóc khách hàng.
- **Giới hạn của Zalo:** tin 1-1 trước lúc đăng nhập không lấy về được; lịch sử nhóm hiện bị Zalo từ chối. Mọi tin từ lúc đăng nhập trở đi đều được lưu.
- **Chống khoá nick:** mỗi nick có hạn mức theo ngày và theo từng 30 giây cho gửi tin, đọc nhóm, tra cứu. App tự chờ khi chạm hạn mức nhanh và dừng khi hết hạn mức ngày.
- **Mẫu tin Zalo, Gửi nhóm, Gửi 1-1, Sinh nhật** (phần MARKETING): chiến dịch gửi tin. Chỉ chạy khi bật *Cho phép chạy chiến dịch Zalo* trong Cài đặt module.
- Mỗi nick Zalo chỉ nên đăng nhập ở **một** app tại một thời điểm.

### Gmail (`gmail`)

Cần module Chăm sóc khách hàng và khoá Composio.

1. Kết nối Gmail trong Composio (hoặc bấm kết nối trong trang Gmail).
2. Trang **Gmail** › **Làm mới tài khoản** để lấy danh sách hộp thư, bật đồng bộ cho hộp thư cần dùng.
3. Bật *Bật đồng bộ Gmail* trong Cài đặt module.

App đọc thư mới mỗi 2 phút và đưa vào **Hộp thư**. Thư đến **trước** lúc bật đồng bộ không được đưa vào. Mỗi hộp thư chỉ nên có **một** kết nối trong Composio.

### Marketing Facebook (`marketing`)

- **Pages:** các Fanpage đã kết nối qua Composio.
- **Kho nội dung, Lịch đăng:** soạn bài, lên lịch, duyệt. Bot soạn bài thì bài nằm ở trạng thái chờ duyệt.
- **Phân tích:** số liệu từng bài và từng Page.
- **Bình luận AI, Quy tắc bình luận:** bot đọc bình luận và soạn hoặc gửi trả lời theo quy tắc.
- Cài đặt module: *Bật Content Studio*, *Cho phép tự đăng bài*, *Cho phép trả lời bình luận tự động*. Hai công tắc tự động mặc định **tắt**. Nếu một hệ thống khác đang trả lời bình luận cho cùng Page thì đừng bật, để khách không nhận trả lời trùng.

### Mạng xã hội (`social`)

Số liệu kênh YouTube và Instagram của shop: người theo dõi, bài của chính tài khoản, số đo từ mốc 1 giờ tới 28 ngày. Chỉ đọc, không đăng gì. Cần `marketing` và Composio. Nguồn đọc chọn trong Cài đặt module: Composio (mặc định) hoặc Treg (khi Composio không đọc được kênh; cần ghi `social` ở Kết nối › Treg và đặt ngân sách tháng).

### Học từ bài đăng (`learn`)

Mỗi bài Facebook đăng qua `marketing` thành một ghi chú `noi-dung/bai/...` trong thư mục brain bạn chọn, kèm số đo theo mốc. Trang **Phân tích nội dung** cho biết dạng bài, kiểu mở đầu, độ dài nào hiệu quả. **Vòng học** có Sổ bài học, mục Chờ duyệt và Tổng kết tuần. Cần `marketing`; chưa chọn thư mục thì module không đọc, không ghi gì.

### Dream 100 (`dream`)

Học từ kênh mẫu: theo dõi tới 100 kênh, quét video mới mỗi sáng (khi bạn bật lịch), tìm video vượt trội so với chính kênh đó. Video cùng kiểu thành **Công thức** (bạn duyệt), rồi mỗi sáng có **Đề xuất** bài theo công thức. Nguồn đọc: RSS cho YouTube (miễn phí), Apify hoặc Treg, mỗi nguồn có ngân sách tháng. Cần yt-dlp và ffmpeg (`npm run doctor` báo nếu thiếu).

### Theo dõi chuyên gia (`experts`)

Theo dõi tài khoản GitHub, Reddit, X của những chuyên gia bạn chọn (mục **Chuyên gia**: một người, một đến ba tài khoản, dán tên hoặc link hồ sơ). Mỗi sáng (khi bạn bật lịch, mặc định 7h) hoặc khi bấm **Quét ngay**, app đọc bài mới, chấm bài nào vượt trội so với chính người đăng, tìm repo nhiều chuyên gia cùng star, rồi một bot viết **Báo cáo**: các chủ đề đang lên, mỗi chủ đề một ý tưởng video ngắn, câu mở đầu và nguồn. Báo cáo được ghi vào Second Brain (`chuyen-gia/bao-cao/`) nếu bạn chọn thư mục trong Cài đặt module. Bài có video: bấm **Phân tích video bằng Dream 100** để tải về, đo nhịp cắt và gắn nhãn.

- GitHub đọc miễn phí; hơn 15 chuyên gia thì nên nhập GitHub token trong Cài đặt module.
- X đọc qua Treg (khoảng 0,00045 USD mỗi người mỗi lần quét). Reddit qua Treg (mặc định) hoặc RSS miễn phí (không có điểm, Reddit hay chặn). Cần ghi `experts` vào ô Module được dùng Treg ở Kết nối › Treg và đặt **Ngân sách Treg mỗi tháng** trong Cài đặt module.

### Quảng cáo Meta (`ads`)

Chỉ đọc. Theo dõi chi tiêu, tin nhắn, CTR, CPM theo tài khoản và chiến dịch, chấm điểm bằng quy tắc, đặt **Mục tiêu**. Không bao giờ sửa quảng cáo trên Meta. Cần Composio.

### Tài chính (`finance`)

- **P&L & dòng tiền:** doanh thu, chi phí, lợi nhuận theo kỳ, chia theo chương trình và quỹ Ads.
- **Mô hình kinh doanh, Sổ thu chi:** nhập chi phí trực tiếp và vận hành (lương, công cụ, mặt bằng) để lợi nhuận sát thực tế.
- **ERP:** đọc dữ liệu ERP qua MCP (chỉ đọc).
- Nguồn doanh thu: ERP (địa chỉ và token MCP trong Cài đặt module), Whop (MCP), đơn Pancake (Kết nối › Integrations). Nếu cùng một đơn có ở cả ERP và Pancake thì chỉ nên kết nối một nguồn, tránh tính trùng. Đặt **tỷ giá USD** cho chi phí AI và Whop.

### Radar thị trường (`radar`)

Mỗi ngày ba phiên: AI trong nước (7h), Thế giới (12h), Ngành nghề (20h). Mặc định **tắt lịch**, bật *Bật quét theo lịch* trong Cài đặt module, hoặc bấm **Chạy ngay**. Chọn kênh theo dõi ở **Kênh & lịch**. Một số nguồn cần khoá (Apify, RSSHub) ở Kết nối › Integrations.

### KOL Studio (`kol`)

KOL ảo giữ nguyên khuôn mặt: tạo hồ sơ (thông tin, ngoại hình, tính cách, bộ ảnh khuôn mặt), tạo ảnh/video, thư viện, bài đăng đa nền tảng. Bài đăng Facebook đi qua module Marketing và phải được duyệt. Có hạn mức chi theo ngày, tháng và từng KOL. Cần Composio, và một trong: khoá Gemini, fal, Higgsfield, hoặc ChatGPT qua `codex login` (chỉ để tạo ảnh).

### AI Video Studio (`video`)

Dựng video quay sẵn (cắt, phụ đề, chỉnh), viết kịch bản và sản xuất video cùng KOL (HeyGen, Veo, fal, Pexels), xem trước bằng HyperFrames. Cần **ffmpeg** (`brew install ffmpeg` trên macOS). Bot đạo diễn phải có quyền `studio.write`.

## 10. Kết nối và Integrations

Vào **Kết nối**.

- **Integrations:** Pancake, Botcake, Composio + Google, Pexels, Freesound, ElevenLabs, FPT.AI, cùng các integration do module mang vào (fal, Higgsfield, HeyGen, Apify…). Nhập key, bấm **Lưu & kiểm tra**: chỉ lưu khi kiểm tra đạt.
- **Treg:** một token của [treg.to](https://treg.to) mở khoảng 4.200 nguồn dữ liệu (SEO, số liệu YouTube, TikTok, Instagram, thư viện quảng cáo Meta…), trả tiền theo lượt từ số dư nạp trên treg.to. Cách dùng:
  1. Tạo token của team trên treg.to (lệnh `treg org agent-new aios`). Token cá nhân thì nhập thêm tên team.
  2. Đặt **trần chi mỗi ngày**, **mỗi tháng** và **mỗi lượt gọi** (USD; để trống là 1, 10 và 0,1). Chạm trần thì app dừng gọi, không có yêu cầu nào gửi đi.
  3. Ghi tên các module được dùng, ví dụ `dream, social, experts`. Module không có tên trong ô này, hoặc không khai báo Treg trong `module.json`, không gọi được.
  4. Bấm **Lưu & kiểm tra**. Sau khi lưu, khung Treg hiện số dư, tiền đã chi hôm nay và tháng này, và các lượt gọi gần đây. Hết số dư thì nạp ở treg.to (Team › Billing).

  Token Treg không bao giờ được giao cho module hay bot: app gọi Treg thay chúng.
- **Chờ duyệt:** lệnh ghi xin chạy ở mức *Hỏi trước*. Bấm **Duyệt**, **Duyệt luôn lệnh y hệt** (lần sau tự chạy) hoặc **Từ chối**. Lệnh xoá hoặc huỷ luôn phải duyệt.
- **MCP & khoá:** các máy chủ MCP trong `config/connections.yaml`. File này chỉ ghi **tên biến** trong `.env`, không ghi khoá thật.

## 11. Mục Nâng cao

Nhóm **Nâng cao** ở cuối thanh bên, đóng sẵn. Ngoài Skills, Bộ nhớ (mục 7) và Module (mục 8):

- **Gói Team:** cả nhóm bot dựng sẵn (persona, skill, lịch), ví dụ **Đội AgenticOS mặc định**. Cài xong, bot chưa có quyền gì, lịch để tắt. Gói không bao giờ chứa khoá.
- **Đề xuất cải tiến:** gợi ý từ việc lỗi, chi phí, skill, module. Không có gì thay đổi cho tới khi bạn bấm **Áp dụng**.
- **Chi phí AI, Ngân sách AI:** chi phí và hạn mức tháng theo bot. GenBot không báo token hay tiền, nên lượt chạy qua GenBot không có số tiền và không chạm ngân sách. Muốn giới hạn một bot, dùng trần lượt mỗi ngày (`max_runs_day`, hiện trên thẻ bot).
- **Nhật ký:** mọi hành động quan trọng (ai, làm gì, lúc nào) để tra lại.

## 12. Cài đặt và Dừng khẩn cấp

- **Dừng khẩn cấp:** bật để ngừng giao việc mới cho mọi bot. Việc đang chạy vẫn tiếp tục tới khi xong hoặc bạn huỷ.
- **Thiết lập lần đầu:** trạng thái từng bước của mục 2, và nút mở lại trình thiết lập.
- **Điện thoại:** cho app AgenticOS trên điện thoại xem việc cần bạn qua một đường hầm riêng. Mặc định tắt. Cần đăng nhập cloud và có `cloudflared`.
- **Giao diện:** Tối, Sáng hoặc theo hệ thống. **Mã truy cập:** nếu máy chủ đặt `AIOS_TOKEN`, nhập token ở đây (lưu trong trình duyệt này).
- **Đăng nhập chủ:** gửi tin cho khách, duyệt hay đăng bài, cài đặt module, khoá và quyền bot chỉ chủ làm được. Lần đầu, mở liên kết "Đăng nhập chủ AIOS-Lite" in ở terminal đang chạy app, hoặc nhập mã đó vào màn hình đăng nhập hiện ra khi bị chặn. Phiên giữ 30 ngày trên trình duyệt đó.

## 13. Khoá bí mật, sao lưu, chuyển máy

- Khoá bí mật chỉ nằm trong file **`.env`** ở thư mục gốc (đã có trong `.gitignore`, **không bao giờ commit**). Biến nào để trống thì tính năng dùng khoá đó tắt. Khoá nhập trên giao diện (Kết nối, Cài đặt module, khoá bot GenBot) được mã hoá bằng `AIOS_ENCRYPTION_KEY` và lưu trong `data/aios.db`. Thư mục `data/` cũng không lên git.
- **Giữ kỹ `AIOS_ENCRYPTION_KEY`.** Mất khoá này thì không đọc lại được khoá API, tin Zalo, thư Gmail đã lưu.
- Khoá không bao giờ được đưa vào prompt của bot hay vào nhật ký. Module chỉ đọc được khoá của dịch vụ nó khai báo trong `module.json`.

| Biến | Dùng cho |
|---|---|
| `AIOS_ENCRYPTION_KEY` | Mã hoá dữ liệu nhạy cảm (lệnh cài tạo ngẫu nhiên) |
| `AIOS_TOKEN` | Bắt buộc mọi lời gọi API kèm token (nên đặt nếu mở app ra mạng nội bộ) |
| `AIOS_DEFAULT_MODULES` | Module thêm sẵn ở lần chạy đầu (`off` = không thêm gì) |
| `COMPOSIO_API_KEY` | Facebook Page, Meta Ads, YouTube, Instagram, Gmail (module marketing, social, ads, gmail, kol) |
| `GOOGLE_API_KEY` | Gemini, Veo (module kol, video) |
| `OPENAI_API_KEY`, `FAL_KEY`, `ELEVENLABS_API_KEY`, `HEYGEN_API_KEY` | Tạo ảnh, giọng, video (module kol, video) |

**Sao lưu:** file **`.env`** (có `AIOS_ENCRYPTION_KEY`), thư mục **`data/`** (`aios.db`, media, phiên Zalo), các thư mục brain, và `agents/`, `config/`, `skills/`, `teams/` nếu bạn đã sửa. Bot của GenBot nằm trong GenBot, sao lưu theo cách của GenBot. **Chuyển máy:** cài như mục 1, chép các thứ trên vào, rồi chạy lại lệnh cài. Thiếu đúng khoá mã hoá thì dữ liệu đã mã hoá không đọc được.

## 14. Xử lý sự cố

Luôn chạy `npm run doctor` trước: nó chỉ ra phần lớn lỗi kèm cách sửa.

| Hiện tượng | Cách xử lý |
|---|---|
| Cổng 4380 đang bận | Đổi `AIOS_PORT` trong `.env`, hoặc tắt tiến trình đang giữ cổng (`lsof -ti tcp:4380`). |
| Bot hiện "Chưa nối GenBot" | Điền mã bot và khoá ở Đội AI · Bot (**Sửa**, **Đổi khoá**). Xem mục 3. |
| Bot không trả lời | Mở app GenBot, bấm **Kiểm tra** trên thẻ bot. Xem bot đã bật Bot API chưa. |
| Thiếu marketing, social, ads, learn | Các module này chờ Composio (Thiết lập lần đầu, bước 5). |
| Zalo không nhận tin | Xem trạng thái nick ở Zalo · Tài khoản; hết phiên thì quét QR lại. Nick đang đăng nhập ở app khác có thể bị đẩy ra. |
| Gmail không có thư mới | Kiểm tra *Bật đồng bộ Gmail* trong Cài đặt module và hộp thư đã bật đồng bộ. Thư trước lúc bật không được lấy. |
| Một khối trên Hôm nay trống | Module chưa được thêm, nguồn dữ liệu chưa kết nối, hoặc kỳ đang chọn chưa có số liệu. |
| Bot không làm gì | Xem **Cần bạn** và trang việc: có thể đang chờ duyệt, thiếu quyền, chạm trần lượt mỗi ngày, hoặc đang bật Dừng khẩn cấp. |
