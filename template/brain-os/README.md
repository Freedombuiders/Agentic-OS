# Brain OS Starter cho Agentic OS

Bộ mẫu gồm vault Obsidian bảy tầng, 14 plugin, 16 hồ sơ bot và 50 skill video. Trên máy mới, bạn có thể dùng riêng vault, hoặc chạy cả AIOS và GenBot. Bản này lấy từ **Brain OS Starter – Agentic OS**, hướng dẫn v1.5 ngày 15/12/2026.

## Bắt đầu

Cài Node.js 24 và GenBot Desktop theo [hướng dẫn cài đặt](../../INSTALLATION-GUIDE.md). Tại thư mục gốc chứa `package.json`, chạy lần lượt hai lệnh sau.

```bash
npm run brain:setup
npm start
```

Sau lần đầu, chỉ cần `npm start`. Muốn mở vault trước khi cài GenBot, chạy `npm ci` rồi `npm run brain:vault`.

| Bạn muốn làm gì? | Mở ở đâu? |
|---|---|
| Đăng nhập nhà cung cấp AI, chọn mô hình, hỏi trực tiếp Jarvis | [GenBot riêng](http://127.0.0.1:9799) |
| Xem 6 nhóm và tuyến báo cáo của 16 bot | [Cấu trúc → Brain OS](http://127.0.0.1:4580/structure?team=brain-os). Di chuột lên một bot để xem hồ sơ, bấm tên để mở chat |
| Xem 16 bot trong văn phòng 3D | [Bot City → Brain OS](http://127.0.0.1:4580/bot-city?team=brain-os). Bấm tên để mở chat. Chọn **Bảng** để xem vai trò, quản lý và công việc theo trạng thái |
| Xem mọi bot trong AIOS | [Bot City](http://127.0.0.1:4580/bot-city) hoặc [GenBot trong AIOS](http://127.0.0.1:4580/genbot) |
| Sửa tài liệu đã duyệt và xem bản nháp | [Kho kiến thức](http://127.0.0.1:4580/brain) |
| Viết ghi chú cá nhân, dùng Pie Agent và xem sơ đồ | Obsidian Desktop → **Open folder as vault** → chọn đúng `data/brain-os/` |

**Luôn nhập dữ liệu riêng vào bản làm việc trong `data/`.** Thư mục [vault/](vault/) trong Git là bản phát hành cho mọi người. Giữ cả `.env` và `data/` trong bản sao lưu riêng. Đừng gửi hai mục này khi chia sẻ template.

## Đọc gì trước?

1. [START HERE](vault/START%20HERE%20-%20Brain%20OS%20Guide%20%28Hướng%20Dẫn%20Brain%20OS%29.md) hướng dẫn Obsidian, 14 mini app, lộ trình sử dụng và đội bot ở mục 15–16.
2. [Kiến trúc và quy tắc](vault/Brain%20OS%20Architecture%20%26%20Rules%20%28Cấu%20Trúc%20%26%20Quy%20Tắc%20Tổng%20Thể%29.md) giải thích quyền đọc, nơi ghi nháp và ba quyết định cần chủ duyệt.
3. [Bàn giao phòng ban và skill](vault/6%20BUSINESS%20BRAIN%20%28Não%20Công%20Ty%29/09%20Bộ%20Não%20AI/Đội%20Ngũ%20Bot%20%28Agentic%20OS%29/Bàn%20Giao%20Agentic%20OS%20—%20Phòng%20Ban%20%26%20Skill.md) có KPI, luồng phối hợp và lịch ví dụ. [15 JD gốc](vault/6%20BUSINESS%20BRAIN%20%28Não%20Công%20Ty%29/09%20Bộ%20Não%20AI/Đội%20Ngũ%20Bot%20%28Agentic%20OS%29/Mô%20Tả%20Công%20Việc%20%28JD%29/) nằm cùng thư mục.
4. [Cài skill video](vault/5%20EQUIP%20%28Hộp%20Công%20Cụ%29/Guides%20%28Hướng%20Dẫn%29/Hướng%20Dẫn%20Cài%20Đặt%20Agentic%20OS%20%28Đội%20Bot%20%26%20Skill%20Video%29.md) giải thích các công cụ và biến cần thay. Những liên kết dạng `[[tên note]]` và ảnh nhúng được hiển thị đầy đủ trong Obsidian.

## Cách dùng bộ não

CIRCLE nối sáu tầng cá nhân và công cụ với tầng doanh nghiệp. Một ghi chú đi từ thu thập, qua kiểm chứng, đến ứng dụng. Kết quả thực tế trở thành bằng chứng cho lần sau. Chủ duyệt định hướng, tri thức chính thức và quyết định xây hệ thống.

| Tầng trong `data/brain-os/` | Dùng cho | Việc đầu tiên |
|---|---|---|
| 0 COMPASS | Định hướng cá nhân | Chọn mục tiêu 90 ngày, xác định điều cần giải quyết |
| 1 INBOX | Ý tưởng, đường dẫn, hội thoại AI | Ghi một quan sát của khách hàng vào Quick Capture |
| 2 REFINE | Nguồn, phân tích, nhật ký và ôn tập | Tách điều quan sát được khỏi suy luận |
| 3 CORE | Kiến thức đã kiểm chứng, bản đồ và mô hình | Duyệt một bài học có bằng chứng |
| 4 LAUNCH | Vấn đề, dự án, hệ thống và bảng việc cá nhân | Chọn một thử nghiệm có thước đo |
| 5 EQUIP | Mẫu, ảnh, hướng dẫn, skill và dashboard | Đọc hướng dẫn của skill trước khi gọi |
| 6 BUSINESS BRAIN | Tri thức công ty, bản nháp, kết quả và đội AI | Điền định vị ở 01, mục tiêu ở 02, sản phẩm ở 03 và giới hạn ở 08 |

Trong Obsidian, kiểm tra **Settings → Community plugins**. Chỉ bật plugin sau khi đã xem và tin cậy nguồn. Có thể đọc Markdown khi tắt plugin. Pie Agent cần profile AI riêng ở **Settings → Pie Agent**. Thử “Đọc START HERE và hướng dẫn tôi thiết lập Compass”. Quy tắc sắp xếp ghi chú nằm trong [`_agent/routing-rules.md`](vault/_agent/routing-rules.md). Hai skill `thiet-lap-compass` và `xay-doi-ngu-bot-doanh-nghiep` dùng cho khởi tạo và thiết kế đội, tính riêng với 50 skill video.

### Quyền và nơi lưu

AIOS đăng ký một kho **Brain OS · Não công ty** với mã `chinh` tại `data/brain-os/`. Chủ có thể xem và tìm kiếm cả bảy tầng trong AIOS. Thư mục ẩn `.obsidian` chứa cấu hình và plugin, không xuất hiện trong cây ghi chú.

| Phạm vi | Cách dùng |
|---|---|
| Tầng 0–5 và `_agent` | Chủ quản lý. Công cụ tra cứu kiến thức của bot không trả nội dung tại đây |
| `6 BUSINESS BRAIN (Não Công Ty)/` | Cả hai đội cùng đọc phần công ty khi được cấp quyền |
| `6 BUSINESS BRAIN (Não Công Ty)/00 Nháp/` | Bot có quyền ghi lưu bản nháp. Chủ duyệt rồi chuyển đến mục chính thức |
| `05 Marketing & Nội dung/45 KOL AI` trong tầng 6 | Hồ sơ và ảnh KOL của bản cài |
| `09 Bộ Não AI` trong tầng 6 | JD, kỹ năng, công thức, bộ nhớ và bài học |

Quyền này áp dụng cho công cụ kho khi bot khai đúng danh tính. MCP dùng chung của AIOS không xác thực riêng từng bot theo tên, và công cụ dòng lệnh có thể có quyền đọc tệp của người dùng máy. Nếu dữ liệu nhạy cảm cần cách ly tuyệt đối, dùng tài khoản hệ điều hành hoặc môi trường tách biệt. Kiểm tra quyền của bot cũ ở [Thư mục](http://127.0.0.1:4580/brain?tab=folders), nhất là khi đã tự thêm các kho bên ngoài.

## Ai làm việc gì?

| Nhóm | Người phụ trách | Đầu ra mẫu |
|---|---|---|
| Điều phối | Jarvis → Elon (CEO), Genie hỗ trợ chủ | Ưu tiên tuần, điểm chờ duyệt và tổng hợp kết quả |
| Nghiên cứu | Demis | Đề xuất công nghệ đi kèm bằng chứng |
| Tăng trưởng | Gary quản lý Jimmy, Jony và Sheryl. Jimmy quản lý Yiming và Casey | Xu hướng, bài viết, thiết kế, video và đề xuất quảng cáo |
| Đào tạo | Sal và Oprah | Bài giảng, tư vấn, phản hồi học viên |
| Công nghệ | Jensen và Bill | Đặc tả, nguyên mẫu, kiểm tra kỹ thuật |
| Vận hành | Warren và Reed | Báo cáo tài chính, đánh giá hiệu suất đội |

Bản bàn giao mô tả Jarvis ở mục 2, còn các bot khác có JD riêng. Trình cài ghép [nhiệm vụ Jarvis](jarvis.md), phần **Sứ mệnh** từ từng JD, [quy tắc chung](operating-rules.md) và [phân công](team.json) thành chỉ dẫn SOUL tương ứng. JD đầy đủ vẫn đọc được từ kho. Trên máy mới, thanh Jarvis dùng Jarvis cho thoại và Elon cho chat CEO. Live call cần cấu hình dịch vụ thoại. AIOS dùng Jimmy cho vai nội dung, Oprah cho vai chăm sóc, các bot khác thuộc nhóm trợ lý. Phân công từng kênh bán hàng riêng trước khi dùng với khách thật.

**MausBot và Freedom OS trong tài liệu gốc** là ngữ cảnh của đội mẫu. Dự án này dùng GenBot và MCP `aios`. Các lệnh như `mission-cli`, biến `{{agent.*}}`, lịch họp, lịch đăng và các dịch vụ nội bộ của đội gốc là ví dụ. Trình cài không tạo lịch của đội gốc, kết nối tài khoản khách, đăng bài hay đặt ngân sách.

## Thử một việc từ đầu đến cuối

1. Trong **Não công ty → 03 Offer & Sản Phẩm**, chủ tạo ghi chú `Gói học thử.md` với nội dung “Gói thử gồm một buổi trực tuyến 30 phút. Chưa công bố giá.” Đây là dữ liệu thử, có thể thay bằng thông tin đã duyệt của bạn.
2. Trong GenBot, hỏi Jarvis “Chỉ lập kế hoạch video 30 giây về gói học thử, cho biết ai làm từng bước. Chờ tôi duyệt trước khi giao.” Kiểm tra thứ tự **Yiming → Jimmy → Jony → Casey → chủ duyệt**.
3. Mở chat Jimmy và yêu cầu “Dùng kien_thuc_tim và kien_thuc_doc, tên bot Jimmy, kho chinh, tìm Gói học thử. Soạn 3 câu mở đầu và dẫn nguồn. Lưu bằng kien_thuc_ghi vào kho chinh, đường dẫn 6 BUSINESS BRAIN (Não Công Ty)/00 Nháp/Hook-hoc-thu.md. Không đăng bài.”
4. Xem **6 BUSINESS BRAIN → 00 Nháp**. Bản nháp phải nêu đúng thời lượng và không tự đặt giá. Kiểm tra tài liệu gốc không đổi. Nếu thiếu công cụ MCP, xem [xử lý sự cố](../../INSTALLATION-GUIDE.md#xử-lý-sự-cố).

## Video và Claude Code

[Bộ skill video](vault/5%20EQUIP%20%28Hộp%20Công%20Cụ%29/Agent%20Skills%20%28Kỹ%20Năng%20Agent%29/Skill%20Tạo%20Video/) có bốn nhóm. Phân công sau là cấu hình khởi đầu của repo.

| Nhóm | Số skill | Được gắn cho |
|---|---:|---|
| D · Nền tảng dựng hình | 8 | Casey |
| B · Kịch bản và kế hoạch | 9 | Jimmy |
| C · Dựng, hậu kỳ và kiểm tra | 12 | Casey, trong đó Jony cũng dùng `youtube-thumbnail` và `kol-studio` |
| A · Làm video trọn gói | 21 | Casey |

Có **52 lượt gắn cho 50 skill riêng biệt**. GenBot có thể hiển thị thêm skill chung từ máy. Các tệp phụ trợ được chép vào thư mục làm việc của bot. Xem `SKILL.md` và `QUY-TAC-BO-SUNG.md` nếu có. Một số quy trình gọi thẳng đường dẫn Claude Code. Để cài thêm cho tài khoản hiện tại, chạy lệnh dưới đây, rồi mở phiên Claude Code mới.

```bash
npm run brain:skills
```

Lệnh chép từng thư mục vào `~/.claude/skills/` theo thứ tự D → B → C → A, bỏ qua thư mục đã có. Chạy riêng `npm install` trong thư mục `motion-studio` của bản bạn sử dụng nếu cần dựng bằng công cụ này. Cài FFmpeg, Python, HyperFrames và kết nối công cụ ảnh, giọng, video theo hướng dẫn của từng skill. Thay `TEN-MAY-CUA-BAN`, `EMAIL-CUA-BAN`, `PAGE_ID`, `SOCIAL_ACCOUNT_ID`, `ASSET_ID`, `AVATAR_LOOK_ID`, `VOICE_ID` trong **bản sử dụng**. Giữ tài khoản và khoá riêng tư.

Những bước phụ thuộc Freedom OS trong `kol-studio`, `video-create`, `video-edit`, `video-produce` và quy trình đăng bài cần hệ thống tương ứng hoặc tích hợp thay thế. Đóng gói skill không cung cấp mã nguồn Freedom OS, tài khoản, credit, mẫu giọng hoặc quyền dùng nhận diện của người khác. Xem thêm [Video Studio](../../CLAUDE.md).

## Lệnh quản trị

| Lệnh chạy tại gốc repo | Tác dụng |
|---|---|
| `npm run brain:setup` | Cài theo lockfile, build cả [Google Flow MCP](../../docs/FLOW.md#cài-một-lần), cài vault và đồng bộ đội GenBot |
| `npm run brain:check` | Kiểm tra mẫu, hồ sơ, plugin và skill sau khi cài thư viện, không cần GenBot |
| `npm run brain:vault` | Chép vault và lập chỉ mục một kho 7 tầng, không tạo bot |
| `npm run brain:sync` | Bổ sung file thiếu, tạo và liên kết bot, gắn skill còn thiếu, giữ SOUL đã tuỳ chỉnh và quyền đã chỉnh |
| `npm run brain:skills` | Cài thêm 50 skill cho Claude Code, tuỳ chọn |
| `npm run template:sync` | Dành riêng cho [bộ 8 bot bán hàng](../README.md) |

Khi chạy lại, tệp mẫu bị xoá có thể được tạo lại. Nếu bot đổi tên hoặc trùng tên với bot ngoài đội, trình cài dừng để tránh sửa nhầm. Skill bị tắt được giữ nguyên. Để cá nhân hoá bot đã tạo, sửa SOUL từ GenBot. Để thay đổi mẫu cho đợt cài sau, sửa các tệp trong Git rồi chạy `npm run brain:check`.

### Những điểm đã chuẩn hoá từ ZIP

- Khôi phục tên tiếng Việt, giữ thư mục rỗng bằng `.gitkeep`, giữ cả tài nguyên mẫu của Motion Studio và bỏ năm bản sao lưu cấu hình plugin.
- Sửa cú pháp YAML trong sáu skill. Rút gọn ba mô tả vượt giới hạn GenBot, giữ phần đầy đủ trong thân tài liệu.
- Bỏ thông tin OAuth Antigravity nhúng trong Pie Agent và tắt hai lịch bảo trì mặc định của plugin. Nếu dùng kết nối này, cần cấu hình tương thích của riêng bạn. Đã tắt telemetry trong mã `media-use` đóng gói. Với công cụ HyperFrames cài riêng, xem tuỳ chọn `HYPERFRAMES_NO_TELEMETRY=1`.
