# Daily Ops: check-in, check-out hằng ngày qua bot Telegram

Mục tiêu: mỗi người trong đội báo việc hằng ngày trong 2–3 phút ngay trên Telegram. Quản lý xem tiến độ, kết quả, số liệu
và điểm nghẽn ở một màn trong AIOS, đồng thời nhận báo cáo sáng và tối qua Telegram. Chủ thiết kế: anh Thắng, chốt
ngày 07/12/2026 (bản chạy thử trên máy anh).

## 1. Luồng một ngày

| Giờ (mặc định) | Ai | Việc |
|---|---|---|
| 08:45 | Bot | Nhắc người chưa check-in |
| trước 09:00 | Nhân sự | 🟢 Check-in: bỏ chọn việc JD không làm hôm nay, thêm việc khác, chọn 1–3 việc ưu tiên ⭐, gõ kết quả dự kiến (có thể bỏ qua) |
| 09:15 | Bot → quản lý | Báo cáo sáng: ai đã vào, ai trễ, ai chưa, ưu tiên của từng người, nghẽn đang mở |
| trong ngày | Nhân sự | 📋 Hôm nay: bấm vào việc để đánh dấu xong. Dán link vào chat để gắn bằng chứng (việc được đánh dấu xong). ⚠️ Báo nghẽn: gõ nội dung, chọn người cần hỗ trợ |
| trong ngày | Người được nhờ, quản lý | Nhận tin nghẽn có nút ✅ Đã xử lý. Bấm xong thì mọi tin đã báo tự sửa thành "đã xử lý", người báo được báo lại |
| 20:30 | Bot | Nhắc người chưa check-out |
| trước 21:00 | Nhân sự | 🔴 Check-out: tick việc đã xong, điền 1 con số; ngày kiểm (thứ Hai, thứ Năm) điền thêm 2–3 số cộng dồn tháng; ghi chú; chọn chuyển việc chưa xong sang hôm sau |
| 21:15 | Bot → quản lý | Báo cáo tối theo khối: ai đã check-out, việc xong, ưu tiên xong, số hôm nay, nghẽn mở, ai chậm nhịp tháng |

- Check-in sau giờ chốt tính trễ; check-out sau giờ chốt (hoặc sau nửa đêm) tính trễ. Trước 4h sáng vẫn tính cho ngày hôm trước.
- Nghỉ: nhân sự gõ `/nghi lý do`. Ngày đó không bị nhắc và không tính thiếu.
- Việc ngoài JD chưa xong, nếu chọn "Chuyển hết", sẽ hiện sẵn (↪️) ở lần check-in sau.
- Quản lý có thêm nút 📊 Báo cáo đội trên Telegram để xem báo cáo tối bất cứ lúc nào; `/sang` xem báo cáo sáng.
- Việc chuẩn bị cho lịch (mục 5) tự có sẵn trong check-in (🧰) của người phụ trách cho tới khi tick xong; báo cáo sáng có thêm lịch hôm nay và 3 ngày tới.

Nguyên tắc số liệu (anh Thắng chốt 07/12): hằng ngày chỉ điền 1 số; chỉ số quan trọng (đăng ký, đơn, chi phí...) kiểm
mỗi thứ Hai và thứ Năm, điền số cộng dồn từ đầu tháng. Số nào hệ thống khác đã có thì giai đoạn 2 sẽ tự lấy, không bắt gõ lại.

## 2. Cài đặt lần đầu (chủ máy, khoảng 10 phút)

1. Telegram › mở @BotFather › gửi `/newbot` › đặt tên (ví dụ "Freedom Daily Ops") và username kết thúc bằng `bot`.
2. Chép token BotFather gửi về.
3. AIOS › Daily Ops › Cài đặt › dán token › **Lưu và kết nối**. Chấm xanh "Đang đọc tin" là bot đã chạy.
4. Daily Ops › Nhân sự › mỗi người bấm **Chép link mời** rồi gửi riêng cho người đó (Zalo, Telegram). Người nhận bấm link,
   bấm Start là liên kết xong. Không bấm được link thì gửi bot mã 6 ký tự.
5. Bật **Nhận báo cáo** cho người cần nhận báo cáo sáng/tối và mọi điểm nghẽn (mặc định: Tony Triệu, Thắng, Nương, Thảo Linh).
6. Sửa việc hằng ngày, số cần điền, KPI tháng của từng người ở nút **Sửa việc và số liệu**.

Bot đọc tin bằng long-poll (AIOS gọi ra Telegram), nên chạy được trên máy cá nhân, không cần domain hay mở cổng. Máy tắt
hoặc AIOS tắt thì bot không trả lời và không nhắc; tin nhân sự gửi trong lúc đó Telegram giữ lại 24 giờ, AIOS bật lại sẽ
đọc tiếp. Khi chuyển lên máy 24/7 (docs/DEPLOY.md) thì chép `data/` và khoá `AIOS_ENCRYPTION_KEY` như các phần khác.

Một token chỉ được một chương trình đọc tin. Nếu hai máy cùng chạy AIOS với cùng token, màn Cài đặt báo lỗi 409: tắt một bên.

## 3. Dữ liệu và quyền

- Bảng `dops_staff`, `dops_days`, `dops_blockers`, `dops_sessions`, `dops_sent`, `dops_audit` (migration `044_daily_ops.sql`).
- Cấu hình từng người (`dops_staff.config`): `tasks` (việc hằng ngày), `metrics` (số cần điền: `daily` hỏi mỗi tối, `periodic`
  chỉ hỏi ngày kiểm; `sum` cộng dồn các ngày, `latest` lấy số mới nhất; `target` mục tiêu tháng), `kpis` (KPI tháng để hiển thị).
- [BW] Bản Bluewind không nạp đội mặc định bên dưới: danh sách nhân sự để trống, quản trị tự thêm người ở Daily Ops › Nhân sự.
- Đội mặc định 14 người nạp một lần từ `apps/server/src/daily-ops/seed.ts` (bộ máy 07/12). Người chưa xác nhận từng phần
  dùng phương án đề xuất; sửa trên màn Nhân sự, không cần sửa code.
- Token bot lưu mã hoá bằng `AIOS_ENCRYPTION_KEY` (settings `dailyOps.telegramToken`).
- `/api/daily-ops/*` chỉ Quản trị gọi được (`auth/policy.ts`). Nhân sự không vào AIOS, chỉ dùng Telegram.
- Bot chỉ trả lời chat riêng. Người lạ phải có mã liên kết; nhập sai 5 lần thì khoá 15 phút.

## 4. Bot GenBot đọc được Daily Ops (MCP)

Bốn công cụ chỉ đọc trong MCP `aios`: `daily_ops_hom_nay` (tình hình một ngày, số tháng so với nhịp), `daily_ops_tuan`
(bảng 7 ngày), `daily_ops_nghen` (điểm nghẽn), `daily_ops_lich` (lịch chung và tiến độ chuẩn bị). Gợi ý lời dặn cho một bot "Trợ lý vận hành":

```
Bạn là trợ lý vận hành của Freedom Builders. Khi chủ hỏi về tiến độ đội, gọi daily_ops_hom_nay (hoặc daily_ops_tuan cho
cả tuần, daily_ops_nghen cho điểm nghẽn). Chỉ nêu số có trong kết quả công cụ; số null nghĩa là chưa điền, nói rõ là chưa
điền. Tóm tắt theo khối: ai chưa check-in/check-out, ai có nghẽn, chỉ số nào dưới 80% mức cần đạt (expected). Đề xuất
1–3 việc quản lý nên làm hôm nay. Trả lời tiếng Việt, ngắn.
```

## 5. Lịch chung (Google Calendar làm gốc, Telegram nhập và nhắc)

Mục tiêu: mọi người thấy lịch của nhau (lịch hỗ trợ khách, Zoom tư vấn, Zoom của các thầy, Zoom phễu, bootcamp, sự kiện
công ty, lịch riêng) và được nhắc trước để chuẩn bị. Chốt cách làm ngày 10/12/2026.

**Tạo lịch trên Telegram.** Gõ `/lich` kèm một dòng, hoặc bấm 🗓 Lịch › ➕ Tạo lịch:

```
/lich Zoom tư vấn DN An Phát 15/12 14h-15h với thầy Trọng, Doan https://zoom.us/j/123
/lich Bootcamp tháng 2 26-28/2 cả công ty
/lich Kiểm máy khách anh Minh mai 8h tối, Cường
/lich Họp giao ban thứ 2 tuần sau 8h30
```

Bot đọc ngày (`15/12`, `26-28/2`, `hôm nay`, `mai`, `thứ 5`, `thứ 2 tuần sau`), giờ (`14h`, `14h30`, `14h-15h30`,
`8h tối`; `2h` không kèm buổi hiểu là 14h), người (tên, tên bỏ "Thầy/Chị/Anh", chữ cuối của tên nếu không trùng ai;
`cả công ty` = cả đội), link Zoom, email khách. Loại lịch đoán theo từ khoá (tư vấn, bootcamp, workshop/phễu, kiểm máy/hỗ trợ,
đồng hành/coaching, họp/sự kiện, riêng). Bot luôn hiện **thẻ xác nhận** để đổi loại, chọn người, rồi mới lưu; sai thì gõ lại cả
dòng. Không dùng AI: quy tắc cố định trong `apps/server/src/daily-ops/calendar-parse.ts`, có test.

- Quản lý và người trong danh sách "Được tạo lịch chung" (mặc định Thảo Linh, chị Nương, Doan) tạo mọi loại lịch. Người khác chỉ
  tạo **lịch riêng**.
- Sau khi lưu: người tham gia nhận tin "🗓 Lịch mới" trên Telegram; Google Calendar gửi lời mời qua email cho người có email.
- ➕ Việc chuẩn bị: mỗi dòng một việc, kèm người sau dấu gạch (`Thuê hội trường - Chị Nương`). Người được giao nhận tin, việc vào
  check-in của họ (🧰) các ngày trước sự kiện; tick ở 📋 Hôm nay, ở check-out hoặc trên thẻ lịch đều cập nhật cùng một chỗ.
- 🗓 Lịch trên bàn phím bot: lịch của mình 7 ngày tới, 🏢 Lịch cả đội 14 ngày, bấm vào lịch để xem, tick chuẩn bị, huỷ lịch.

**Nhắc.** Mốc mặc định (sửa ở Cài đặt › Nhắc lịch, dạng `5n, 3n, 1n, 2g, 30p`):

| Loại | Mốc nhắc |
|---|---|
| Bootcamp, đào tạo · Sự kiện công ty | còn 5, 3, 2, 1 ngày và 2 giờ |
| Zoom phễu, workshop | còn 3 ngày, 1 ngày, 2 giờ, 30 phút |
| Zoom tư vấn · Buổi của các thầy · Hỗ trợ khách · Khác | còn 1 ngày và 1 giờ |
| Lịch riêng | còn 1 giờ |

Nhắc theo ngày gửi lúc 08:30 (đổi được), tới 21:00 vẫn gửi nếu máy bật muộn. Nhắc theo giờ gửi đúng mốc. Người nhận: người
tham gia, người được giao chuẩn bị, người tạo. Tin nhắc có danh sách chuẩn bị còn thiếu. Lịch vừa tạo trong 2 giờ thì bỏ các
mốc theo ngày (mọi người vừa nhận tin "Lịch mới"). Lịch chung chạy cả cuối tuần.

**Biết ai đã nhận, nhắc lại.** Mỗi thẻ lịch ở Daily Ops › Lịch có dòng "📨 Telegram: đã báo 9/14 người · ⏳ 4 người chưa nối
bot · ❌ 1 người gửi lỗi"; bấm vào để xem nhật ký từng tin (lịch mới, từng mốc nhắc, ai nhận lúc nào, ai lỗi vì sao). Người cần
báo = người tham gia, người chuẩn bị, người tạo. Gửi lỗi (vd. đã chặn bot) thì bot nhắn riêng các quản lý đã nối, một lần mỗi
người mỗi lịch. Nút **🔔 Nhắc lại** (web, và trên thẻ lịch trong bot cho người được sửa lịch) gửi ngay tin nhắc kèm thời gian
còn lại và việc chuẩn bị còn thiếu; trên web chọn thêm **Email** để Google gửi lại thư "lời mời đã cập nhật" cho người có email
(có gửi hay không do Google quyết định). Bot chặn bấm liền tay: 2 phút một lần. Tick việc chuẩn bị cũng cập nhật mô tả lịch trên
Google nhưng không gửi thư cho khách mời. Bảng `dops_event_log` (migration `046_daily_ops_send_log.sql`).

**Nhóm Telegram chung.** Thêm bot vào nhóm của đội, một quản lý gõ `/nhomlich@<tên bot>` trong nhóm (`/bonhomlich@<tên bot>` để
bỏ). Nhóm nhận lịch mới, đổi giờ, huỷ và các mốc nhắc của loại lịch được chọn (mặc định Bootcamp, Sự kiện công ty, Zoom phễu).

**Nối Google Calendar (một lần, khoảng 10 phút).** Daily Ops › Cài đặt › Google Calendar có hướng dẫn và địa chỉ redirect cần dán:

1. console.cloud.google.com › tạo project › APIs & Services › bật **Google Calendar API**.
2. OAuth consent screen: External, thêm tài khoản Google công ty làm test user, rồi **Publish app**. Không publish thì Google
   thu hồi quyền sau 7 ngày, phải nối lại.
3. Credentials › Create OAuth client ID › **Web application** › Authorized redirect URIs: dán địa chỉ màn Cài đặt hiện
   (`<địa chỉ đang mở AIOS>/api/daily-ops/google/callback`). Mở AIOS bằng địa chỉ nào thì đăng ký đúng địa chỉ đó
   (`http://localhost:4480`, `http://localhost:5273`, domain công khai…).
4. Dán Client ID, Client secret › Lưu › **Kết nối Google** bằng tài khoản công ty. AIOS tạo lịch "Freedom – Lịch chung" trên tài
   khoản này, đẩy các lịch đã có lên.
5. Tab Nhân sự › Sửa › điền **Email Google** từng người, rồi Cài đặt › **Chia sẻ lịch cho cả đội** (quản lý và người tạo lịch được
   sửa, người khác xem).

Đồng bộ hai chiều mỗi 3 phút (và ngay khi tạo/sửa trên AIOS): ai thêm, đổi giờ, huỷ thẳng trên Google Calendar thì AIOS đọc về,
báo người tham gia, nhắc theo giờ mới. Lịch tạo trên Google được đoán loại theo tiêu đề. Chưa nối Google thì lịch vẫn lưu trên
AIOS và nhắc qua Telegram; nối sau thì AIOS đẩy lên. Máy tắt thì không nhắc, không đồng bộ; bật lại sẽ đẩy phần còn chờ.

Dữ liệu: bảng `dops_events` (bản sao cục bộ, `pending = 1` là chưa đẩy lên Google), `dops_event_prep` (migration
`045_daily_ops_calendar.sql`). Client secret và refresh token Google mã hoá bằng `AIOS_ENCRYPTION_KEY` (settings
`dailyOps.google.*`). Web: Daily Ops › Lịch (xem 7–60 ngày, tạo lịch, tick/thêm việc chuẩn bị, huỷ). MCP: `daily_ops_lich`.

## 6. Giai đoạn 2 (chưa làm)

- Tự lấy số từ Ads Manager, sheet lead, CRM, thanh toán thay cho số nhân sự gõ ngày kiểm.
- Nghiệm thu bằng chứng (người giao việc duyệt), việc giao có hạn và người nghiệm thu như bản Rocket Daily Ops.
- Đẩy điểm KPI tháng sang Sheet "KPI tháng Freedom 2027" và hiện điểm tạm tính hằng ngày.
- Nhận check-in qua Zalo nếu đội cần.
