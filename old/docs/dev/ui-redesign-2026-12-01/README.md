# AIOS Lite — đánh giá giao diện và đề xuất thiết kế lại

Ngày khảo sát: 01/12/2026. Nguồn: app thật tại `http://127.0.0.1:4380`, mã nguồn hiện tại, skill `.codex/skills/ui-ux-pro-max/`, tài liệu chính thức shadcn/ui.

**Yêu cầu đã chốt:** toàn bộ giao diện dùng shadcn/ui làm nền. Component nghiệp vụ như đồ thị Brain, thẻ video, hội thoại và bảng công việc được xây trên cùng hệ thống này.

## 1. Kết luận

App có nhiều chức năng, nhưng cách trình bày đang giống một bảng quản trị kỹ thuật hơn một sản phẩm cho người vận hành doanh nghiệp. Nguyên nhân chính là thiếu phân cấp nội dung, component thiếu nhất quán và cấu hình xuất hiện quá sớm. Đổi màu hoặc bo góc sẽ không giải quyết được các vấn đề đó.

Đề xuất một giao diện làm việc rõ ràng, tiết chế: nền trung tính, màu xanh dương dùng cho thao tác chính, chữ dễ đọc, điều hướng theo công việc và cấu hình mở khi cần. Chuẩn hóa shadcn trước, sau đó đưa từng nhóm màn về cùng bộ mẫu.

Phạm vi đã xem: **33 URL**, ảnh desktop 1440 × 1000; thêm Dream sáng và bốn màn ở 390 × 844. Đã xem giao diện và nội dung của từng URL; phần lớn dữ liệu CSKH đang trống. Chưa đánh giá được trạng thái có dữ liệu thực của các màn đó, các module chưa bật, hay mọi dialog và thao tác nghiệp vụ. Không cài/bật module, gửi tin, chạy bot hoặc thay đổi dữ liệu để khảo sát.

Ảnh chụp và nội dung khảo sát nằm trong [evidence](./evidence/). Các ảnh chỉ phản ánh vùng nhìn thấy ở thời điểm khảo sát. File `audit-data.json` ghi nội dung và thông tin bố cục, không phải báo cáo kiểm thử tự động đầy đủ.

## 2. Hiện tại có dùng shadcn/ui không?

**Chưa tìm thấy nền tảng hay bộ component nguồn shadcn/ui trong code hiện tại.**

| Bằng chứng | Hiện trạng | Hướng thay thế |
|---|---|---|
| `package.json`, `vite.config.ts`, `web/tsconfig.json` | Preact, Tailwind 4, Lucide Preact; React được alias sang Preact compatibility | Chọn và kiểm chứng tuyến tích hợp shadcn trước khi nhân rộng |
| `components.json` | Chưa có tại gốc dự án | Khai báo đường dẫn UI, utils, CSS, theme và registry |
| `web/src/components/ui.tsx` | `Field`, `Card`, `Stat`, `Markdown` tự viết | Thư mục component shadcn riêng; giữ component nghiệp vụ ở lớp trên |
| Nút, input, select | HTML và chuỗi class được viết lặp trong từng màn | `Button`, `Input`, `Textarea`, `Field`, `Select` hoặc `Native Select` dùng chung |
| `Modal.tsx`, `ConfirmModal.tsx` | Overlay tự viết | `Dialog`, `Alert Dialog` |
| `Toggle.tsx` | Button tự viết với `role=switch` | `Switch` cho bật/tắt; `Toggle` chỉ dùng cho lựa chọn nhấn/không nhấn |
| `PageHeader.tsx`, `DreamHeader.tsx` | Tab tự viết, kiểu và cỡ khác nhau | Liên kết điều hướng hoặc `Tabs` đúng ngữ nghĩa; dùng chung mẫu header |
| `Sidebar.tsx`, `CommandPalette.tsx`, `ToastHost.tsx` | Component tự viết | `Sidebar`, `Command`, `Toast` theo registry đã chọn |
| `main.css`, `workspace.css`, CSS từng module | Token và rule chồng lên nhau | Semantic token thống nhất, map token cũ trong giai đoạn chuyển đổi |

Thiếu một dependency hoặc `components.json` riêng lẻ không đủ chứng minh một dự án không dùng shadcn: đây là hệ thống phân phối mã nguồn, cho phép sở hữu và tùy biến component. Kết luận trên dựa đồng thời vào cấu trúc nguồn, import, dependency, component và CSS đã kiểm tra. Không cần cài tất cả mục trong danh mục; mọi thành phần giao diện có sử dụng phải đi qua hệ thống chung.

Tham chiếu: [Giới thiệu shadcn](https://ui.shadcn.com/docs), [Cài đặt thủ công](https://ui.shadcn.com/docs/installation/manual), [Theming](https://ui.shadcn.com/docs/theming), [Danh mục component](https://ui.shadcn.com/docs/components).

## 3. Các vấn đề ưu tiên

### P0 — nền tảng component và khả năng thao tác

1. **Dialog chưa quản lý focus đầy đủ.** Kiểm tra trên `/schedules`: mở “Tạo lịch”, focus vẫn ở nút ngoài dialog; Tab đi qua “Tạo lịch đầu tiên” trước khi vào dialog và thoát ra liên kết “Nối bot” sau nút Lưu. Đây là lỗi hành vi, không chỉ là thẩm mỹ. Thay bằng primitive dialog, kiểm tra focus ban đầu, vòng Tab, Escape, trả focus và nested overlay.
2. **Trạng thái bot gây hiểu lầm giữa các màn.** Tổng quan hiển thị bot “Rảnh”, trong khi `/bots` báo chưa có mã bot/khóa; command bar báo chưa có bot dùng được. Cần phân biệt “Chưa kết nối”, “Sẵn sàng”, “Đang chạy”, “Tạm dừng”, “Lỗi”; trạng thái kết nối phải được ưu tiên trước trạng thái không có việc.
3. **Theme chưa đồng bộ.** Dream ở light mode vẫn có ô tìm nhanh và trạng thái sidebar nền rất tối. Trong code, token light và rule điều khiển được khai báo lại ở nhiều stylesheet. Cần chốt token theo vai trò và kiểm tra tương phản ở cả hai theme.

### P1 — tổ chức thông tin

4. **Sidebar quá dài.** CSKH có bảy liên kết cùng cấp; các mục đội AI/hệ thống xuống dưới vùng nhìn trên desktop 1000px. Giữ 6–8 điểm đến chính; trang con xuất hiện theo khu vực đang làm việc. “Gọi trợ lý” hiện chỉ là placeholder, nên đặt trong khu vực khám phá hoặc đánh dấu sắp có.
5. **Dream đưa cấu hình lên trên nội dung ở cả bốn tab.** Folder, agent, đường dẫn và đoạn giải thích tính năng chiếm chỗ lặp lại. Chuyển vào nút “Cấu hình”; lỗi đang chặn thao tác vẫn hiện ngắn gọn tại vùng làm việc kèm nút sửa.
6. **Form thêm kênh chiếm gần trọn nửa đầu trang.** Dùng nút “Thêm kênh” mở Dialog; bảng kênh trở thành nội dung chính. Import nhiều link là một chế độ trong dialog.
7. **Thông số kỹ thuật chiếm nhiều cột bảng.** Đường dẫn markdown, nguồn lấy dữ liệu và mô tả học tập dài làm bảng Dream khó quét bằng mắt. Bảng mặc định giữ kênh, nền tảng, lượt xem trung vị, video nổi bật, lần quét và trạng thái. Chi tiết mở trong Sheet; thao tác phụ nằm trong Dropdown Menu.
8. **Thanh ra lệnh cố định tạo cạnh tranh với mọi trang.** Mobile 844px có thanh cao khoảng 124px. Đề xuất nút “Trợ lý AI” mở Sheet; riêng trang Chat có composer đầy đủ. Trạng thái chưa nối bot có đường dẫn thiết lập rõ ràng.
9. **Trạng thái trống thiếu đường đi tiếp.** Dream Ideas hướng người dùng tạo công thức nhưng vùng chính gần như trống, trong khi cột giải thích lại rất dày. Cần empty state có một hành động và tiến trình “Theo dõi kênh → Phân tích video → Tạo công thức → Nhận ý tưởng”.

### P2 — hình thức và độ nhất quán

10. **Chữ 10–13px và nút 24–28px xuất hiện rộng rãi.** `.control-button` mặc định cao 28px, font 12px; heading chung 18px trong khi Dream 20px và Tổng quan lớn hơn. Chuẩn hóa chữ nội dung 14px, tiêu đề trang 26–28px, chú thích 12px; nút desktop 36px, input 40px; vùng chạm chính mobile 44px.
11. **Card lồng card và border quá nhiều.** Giảm lớp khung; dùng khoảng cách, heading và separator để phân đoạn. KPI chỉ hiện khi giúp quyết định.
12. **Tên gọi và điều hướng thiếu thống nhất.** Brain/Second Brain/Second Brains, Bot/Đội AI, Hộp thư Zalo trong màn đa kênh; CSKH có cả sidebar và hàng tab lặp. Thống nhất từ vựng hiển thị, giữ thuật ngữ kỹ thuật trong phần chi tiết.

Điểm nên giữ: Tổng quan đã có cấu trúc “Cần bạn / AI đã làm / Đội AI”; Dream Video đã có tìm kiếm, lọc và drawer chi tiết; nhiều màn phân biệt được “chưa có dữ liệu” với số 0. Giữ các ý tưởng này và đưa về cùng component.

## 4. Đề xuất cho các màn đã xem

| Màn / URL | Nhận xét | Thiết kế lại |
|---|---|---|
| Tổng quan `/` | Cấu trúc hợp lý nhưng quá nhiều khối trống và trạng thái bot chưa đúng nghĩa | Việc cần xử lý ở trên; hoạt động gần đây ở giữa; đội AI bên phải; onboarding gọn |
| Chat `/chat` | Nhiều khoảng trống; hướng dẫn nối bot dài ở vùng soạn | Composer làm tâm điểm; trạng thái chưa kết nối gọn, CTA “Kết nối bot” |
| Gọi trợ lý `/voice` | Trang chủ yếu báo chưa có tính năng | Chuyển về khám phá, badge “Sắp có”; không chiếm điểm đến thường xuyên |
| Brain `/brain` | Mở ngay đồ thị, công dụng với người mới chưa rõ | Danh sách/ghi chú làm chế độ mặc định; Đồ thị là chế độ xem phụ |
| Đồ thị `/brain/graph` | Trùng vai trò với Brain, nhãn và ghi chú lẻ tẻ | Một workspace Brain, đổi view Danh sách/Đồ thị; panel chi tiết dùng chung |
| Tìm Brain `/brain/search` | Bố cục ba cột có nền tảng nhưng chữ nhỏ, chưa có hướng dẫn khi trống | Cây thư mục, danh sách kết quả, editor; Resizable ở desktop; từng cấp ở mobile |
| Quản lý Brain `/brain/all` | Đường dẫn và nhiều thao tác cạnh tranh | Bảng vault với trạng thái, quyền đọc/ghi; chỉnh qua Sheet |
| Kho dữ liệu `/packs` | Form đăng nhập dài ở một góc | Một thẻ kết nối có lợi ích rõ, nút đăng nhập chính; catalog khi đã đăng nhập |
| Đội AI `/bots` | Cấu hình kết nối và khóa đứng trước danh sách; mỗi card quá nhiều thông tin | Card vai trò, trạng thái, việc gần nhất; nút Kết nối/Xem; quyền và runtime trong Sheet |
| Công việc `/tasks` | Sáu cột kanban phần lớn rỗng, ít dữ liệu vẫn trải ngang | Mặc định List; Board tùy chọn; lọc trạng thái/bot/nguồn; giữ trạng thái lỗi rõ |
| Lịch `/schedules` | Empty state có CTA nhưng khung chung nhỏ | Danh sách lịch: tên, lần chạy kế tiếp, bot, công tắc; Dialog tạo với preset giờ |
| Gói Team `/teams` | Card dày chữ và thuật ngữ | Template card theo kết quả sử dụng; preview bot/quyền/cấu hình trước khi cài |
| Skills `/skills` | Tên kỹ thuật lặp, markdown chi tiết xuất hiện ngay | Danh sách có mô tả và agent sử dụng; Sheet chi tiết; Tabs thư viện/nguồn/quyền |
| Bộ nhớ `/memory` | Trống nhưng chưa có CTA ngay empty state | Empty có “Thêm ghi nhớ”; danh sách filter theo bot, chỉnh qua Dialog |
| Đề xuất `/recos` | Nhiều đoạn dài và ba thao tác ngang hàng | Một câu vấn đề + tác động + CTA; chi tiết thay đổi mở Accordion/Sheet |
| Chi phí `/usage` | Dữ liệu ít nhưng nhiều bảng; có giá chưa biết | Summary + xu hướng; drilldown qua Tabs; giữ “chưa có giá” và độ phủ dữ liệu |
| Ngân sách `/budgets` | Form và bảng trải rộng, thiếu thứ bậc | Summary tháng; progress ngân sách; form giới hạn trong Sheet; không suy diễn lượt chưa có giá |
| Module `/modules` | Dồn catalog, tài liệu, điều kiện, phân quyền | Catalog có tìm kiếm/filter; card ngắn; trang chi tiết chứa prerequisites và quyền |
| Kết nối `/connections` | 17 dịch vụ và hướng dẫn lặp, nhóm cao thấp không đều | Đã kết nối / Khám phá; tìm kiếm; Dialog kết nối từng dịch vụ; phê duyệt tách rõ |
| Nhật ký `/audit` | Bảng nhỏ, action code khó đọc | Table có lọc ngày/người/hành động; label dễ đọc + mã gốc ở Sheet chi tiết |
| Cài đặt `/settings` | Dừng khẩn cấp đứng đầu; onboarding, điện thoại, theme, token trộn nhau | Navigation cục bộ: Chung / Giao diện / Kết nối / Điện thoại / Nâng cao; hành động nhạy cảm gom vùng riêng |
| Thiết lập `/setup` | Một màn dài nhiều nội dung, trình tự hợp lý | Stepper 5 bước; mỗi bước một mục tiêu; kiểm tra kết quả và bước kế tiếp |
| Hộp thư `/m/care/inbox` | Empty nhiều cột, gọi Zalo dù mô tả đa kênh | Hộp thư đa kênh; empty có “Kết nối kênh”; mobile chọn hội thoại rồi chuyển màn |
| Nháp `/m/care/drafts` | Điều hướng lặp, hai cột trống | Queue + preview + hành động duyệt; empty thống nhất; phân biệt đã duyệt/chưa giao |
| Khách `/m/care/customers` | Cảnh báo folder chiếm ưu tiên dù vẫn đọc được dữ liệu | Table khách, filter giai đoạn; nhắc lưu Brain trong khu vực cấu hình; hồ sơ 360 ở Sheet |
| Việc chăm sóc `/m/care/followups` | Tên Công việc dễ nhầm với công việc agent | Tên “Việc chăm sóc”; Hôm nay/Quá hạn/Sắp tới; liên kết hồ sơ khách |
| Kênh `/m/care/channels` | Tài khoản, rule, câu trả lời nhanh cùng màn | Accounts trước; mỗi account có bot/chế độ; cấu hình nâng cao qua tab/Sheet |
| Quy tắc `/m/care/rules` | Lặp phần đã có ở trang Kênh; luật ưu tiên khó đọc | Rule table; editor theo “Khi… thì…”; kiểm tra rule hiệu lực trong drawer |
| Hoạt động `/m/care/activity` | Tương tự nhật ký nhưng khác mẫu | Timeline/Table dùng chung bộ lọc; giải thích trạng thái, giữ giới hạn không hiển thị nội dung khách |
| Kênh Dream `/m/dream` | Form + bảng 9 cột + lịch quét + cấu hình trên cùng | Header, summary, toolbar, bảng 6 cột; thêm kênh ở Dialog; lịch và ngân sách ở Cấu hình |
| Video `/m/dream/videos` | Feed có nền tảng tốt; cấu hình lặp, form phân tích nằm sau feed dài | CTA “Phân tích link”; toolbar gọn; thumbnail giữ tỷ lệ gốc; trạng thái phân tích bằng Badge; chi tiết ở Sheet |
| Công thức `/m/dream/formulas` | Empty chưa nối luồng học video, metadata dày | Hướng dẫn tạo từ video; collection/list + panel bằng chứng; số liệu dưới ngưỡng vẫn ghi thăm dò |
| Ý tưởng `/m/dream/ideas` | Nội dung chính trống, giải thích dài ở cột phụ | Empty có CTA đến video/công thức; khi có dữ liệu: card mở đầu, nguồn, kỳ vọng, nút giao bot; phần giải thích thu gọn |

## 5. Hệ thống thiết kế đề xuất

**Hướng: workspace chuyên nghiệp, trung tính, dễ đọc.** Light là bản đề xuất trình bày chính; dark dùng cùng cấu trúc và token. Đây là đề xuất, chưa thay tùy chọn giao diện hiện tại của người dùng.

- Nền light `#F8FAFC`, card `#FFFFFF`, chữ chính `#0F172A`, chữ phụ `#475569`, border `#E2E8F0`.
- Primary `#2563EB`, foreground trên primary `#FFFFFF`. Chỉ dùng primary cho hành động chính và trạng thái đang chọn; xanh lá/vàng/đỏ diễn đạt trạng thái có kèm nhãn.
- Dark: nền `#0B1018`, card `#131B28`, chữ `#F1F5F9`, chữ phụ `#A8B5C7`, primary `#60A5FA`, foreground primary `#0B1018`.
- Font system UI có hỗ trợ tiếng Việt; một font cho toàn app. Body 14/21, label 13/18, metadata 12/18, section 16/24, page title 28/34, KPI 28/34.
- Nhịp khoảng cách 4–8–12–16–24–32. Page padding desktop 32, tablet 24, mobile 16. Radius control 8, card 12; shadow chỉ dùng cho overlay và bề mặt nổi.
- Sidebar khoảng 232–240px, thu gọn có tooltip; topbar 56px. Khu nội dung thường tối đa khoảng 1280px; editor/inbox/board dùng toàn chiều rộng khi có ích.
- Bảng có hàng cao 52–60px; nút 36px, input 40px, vùng chạm mobile 44px. Có chế độ compact khi thực sự cần mật độ dữ liệu cao.
- Ít card lồng nhau; một page header, một thao tác chính, một toolbar. Tách trạng thái hệ thống khỏi trạng thái xử lý công việc.

Kết quả tìm kiếm skill tự động đầu tiên thiên về landing page và màu teal/orange, không phù hợp hoàn toàn với ứng dụng đang vận hành. Đã đối chiếu thêm mẫu Data-Dense Dashboard, UX navigation/empty state và stack shadcn; quyết định cuối dựa vào ảnh app và nhu cầu thao tác, không áp mẫu hero/CTA landing page lên ứng dụng.

### Cấu trúc điều hướng

1. **Hôm nay**.
2. **Trợ lý**: Chat; gọi thoại khi sẵn sàng.
3. **Công việc**: danh sách, bảng, lịch định kỳ.
4. **Tri thức**: ghi chú, đồ thị, bộ nhớ, kho dữ liệu.
5. **Chăm sóc khách**: hộp thư, nháp, khách hàng, việc chăm sóc; cấu hình đặt trong khu vực này.
6. **Nội dung**: Dream 100 và các module nội dung đang bật; module chưa bật nằm trong catalog.
7. **Đội AI**: bot, skill, gói team.
8. **Cài đặt** ở footer: kết nối, module, chi phí/ngân sách, nhật ký, hệ thống.

Giữ URL hiện có và deep link khi thay menu. Menu con chỉ mở theo khu vực; tìm nhanh bằng Command hỗ trợ truy cập các trang ít dùng. Các label chỉ mang nghĩa hiển thị, không đổi permission hay ranh giới dữ liệu giữa các công ty.

## 6. Áp dụng toàn bộ shadcn

### Bộ component nền bắt buộc

| Phạm vi | Component |
|---|---|
| App shell | Sidebar, Breadcrumb, Separator, Tooltip, Scroll Area, Sheet |
| Thao tác | Button, Button Group, Dropdown Menu, Context Menu khi cần |
| Form | Field/Label, Input, Textarea, Select/Native Select, Checkbox, Radio Group, Switch |
| Nội dung | Card, Badge, Avatar, Tabs, Accordion, Collapsible |
| Dữ liệu | Table + pattern Data Table, Pagination, Progress, Calendar/Date Picker khi cần |
| Overlay | Dialog, Alert Dialog, Sheet, Popover, Combobox |
| Phản hồi | Alert, Empty, Skeleton, Spinner, Toast |
| Công cụ | Command, Kbd, Resizable cho workspace nhiều pane |

`PageHeader`, `FilterBar`, `EmptyState`, `StatusBadge`, `BotCard`, `VideoCard`, `TaskRow` là component nghiệp vụ ghép từ các primitive trên. Đồ thị, editor, media renderer và biểu đồ dữ liệu vẫn cần logic chuyên biệt; các control và bề mặt bao quanh chúng dùng shadcn. shadcn không thay thế thuật toán vẽ đồ thị hay xử lý video.

### Quyết định framework

Tài liệu Vite hiện tại của shadcn hướng đến React; code này dùng Preact và signals. **Đề xuất tuyến dài hạn: React + Vite + Tailwind + shadcn/ui**, giữ nguyên backend và hợp đồng module. Cần một hạng mục migration rõ ràng: hooks, signals, router, kiểu component và test hiện tại đều có liên quan.

Có thể đánh giá `preact/compat` bằng một thử nghiệm nhỏ nếu việc giữ Preact là ràng buộc. Alias hiện có không chứng minh Dialog, Portal, focus, Select, Command và form tương thích đầy đủ. Chỉ quyết định giữ sau khi kiểm chứng. Tài liệu này chưa thực hiện thử nghiệm tương thích và chưa quyết định thay framework trong source app.

Khi triển khai: chọn một primitive backend được registry shadcn hỗ trợ tại thời điểm cài; dùng nhất quán. Không giả định chỉ Radix mới là shadcn: tài liệu hiện tại có các tuyến component Base UI. Lưu cấu hình và phiên bản đã chọn để tái lập.

Tham chiếu: [shadcn trên Vite](https://ui.shadcn.com/docs/installation/vite), [Dialog](https://ui.shadcn.com/docs/components/dialog), [Preact compatibility aliases](https://preactjs.com/guide/v10/getting-started/#aliasing-react-to-preact).

## 7. Trình tự triển khai và nghiệm thu

| Chặng | Kết quả có thể kiểm tra |
|---|---|
| 1. Nền tảng | Chốt framework/primitive; thêm cấu hình shadcn; semantic tokens; component gallery đủ trạng thái light/dark, hover, focus, disabled, loading, error |
| 2. Khung ứng dụng | Sidebar mới, page header, Command, trợ lý mở theo nhu cầu, responsive; đường dẫn và quyền được giữ |
| 3. Dream làm mẫu chuẩn | Cả bốn trang + cấu hình + thêm kênh + video Sheet; có thể kiểm tra danh sách đầy/trống/lỗi |
| 4. Hoạt động hằng ngày | Tổng quan, Bot, Công việc, Lịch, Chat; trạng thái bot thống nhất |
| 5. Tri thức và CSKH | Brain, memory, skill; inbox, drafts, customers, followups, channels, rules, activity |
| 6. Quản trị | Connections, Modules, Teams, Packs, Usage, Budgets, Audit, Settings, Setup |

Tiêu chí hoàn thành:

- Mọi module import UI từ bộ component chung; raw HTML vẫn hợp lệ bên trong implementation primitive, editor và nội dung ngữ nghĩa. Không dùng quy tắc cấm mọi thẻ `<button>` trong toàn repo vì chính primitive cũng cần HTML.
- Component shadcn có nguồn gốc/cấu hình rõ ràng; phần tùy biến tập trung, không copy chuỗi class làm nút/dialog khác nhau trong từng trang.
- Một semantic token system; bỏ rule chồng chéo sau khi migrate, không tiếp tục thêm một stylesheet override toàn app.
- Kiểm tra 375, 390, 768, 1024, 1440px; bảng rộng cuộn trong vùng bảng, không tràn ngang cả trang; inbox/Brain chuyển pane phù hợp trên mobile.
- Keyboard: Tab, Shift+Tab, Escape, Arrow cho từng primitive; quản lý focus và trả focus; accessible name; màu không là dấu hiệu duy nhất.
- Loading, empty, filtered empty, error/retry, missing configuration, disconnected, processing và success có hành vi cụ thể.
- Test luồng quan trọng: tạo/sửa lịch, thêm kênh, filter/video detail, duyệt nháp, nối bot; mock API ghi trong test. Với dữ liệu thật, chỉ chạy thao tác nằm trong phạm vi được cho phép.
- Typecheck, build, test liên quan và kiểm thử browser. Không nghiệm thu chỉ qua ảnh screenshot.

## 8. Chuyển sang triển khai

Sau phần khảo sát, người dùng yêu cầu dùng shadcn cho toàn bộ UI và chia nhiều agent thực hiện song song. Vì vậy bản prototype HTML riêng được thay bằng kế hoạch triển khai trực tiếp, có phân vùng file và cổng kiểm thử. Xem [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md). Các nhận xét và ảnh trong tài liệu này mô tả thời điểm trước khi triển khai.
