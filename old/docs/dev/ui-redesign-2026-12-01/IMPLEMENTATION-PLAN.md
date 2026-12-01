# Kế hoạch triển khai AIOS Lite với shadcn/ui

Yêu cầu người dùng: đánh giá toàn app, thiết kế lại chuyên nghiệp, dùng shadcn cho toàn bộ UI, sau đó chia nhiều agent làm song song.

## Mục tiêu và giới hạn

- Toàn bộ control, overlay, điều hướng và bề mặt dùng bộ shadcn chung. Component nghiệp vụ ghép từ bộ này; graph/media/editor giữ logic chuyên biệt.
- Đưa 33 trang đã khảo sát và các module UI còn lại về cùng hệ thống; không chỉ sửa Dream hoặc thêm CSS đổi màu.
- Giữ API, dữ liệu, quyền chủ, hành vi gửi/duyệt, quy tắc chi phí và trạng thái chưa có dữ liệu. Không bật module, chạy AI, gửi tin hay thao tác có phí để kiểm thử giao diện.
- Workspace có nhiều thay đổi đang có sẵn, gồm GenBot workspace và luồng Dream mới. Mỗi worker phải đọc bản mới nhất, giữ nguyên hành vi và không reset/checkout/commit toàn bộ workspace.
- Chưa ép chuyển React. Worker nền tảng phải thử component shadcn thực trên Preact compatibility hiện có; kiểm tra focus/portal/select. Nếu không đạt, báo coordinator để lên migration React trước khi nhân rộng. Không thay component thật bằng lookalike và gọi là shadcn.

## Hợp đồng chung

Nguồn UI: `web/src/components/ui/<component>.tsx`; utility `web/src/lib/utils.ts`; cấu hình `components.json`. Dùng source registry chính thức; dependency do worker nền tảng quản lý duy nhất. Cùng một backend primitive; không mỗi module chọn một thư viện.

API component dự kiến:

- `button`: `Button`, `buttonVariants`; variant default/secondary/outline/ghost/destructive/link; size default/sm/lg/icon.
- `input`, `textarea`, `label`, `native-select` (có thể dùng native select chuẩn hóa cho form hiện hữu).
- `card`: Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter.
- `badge`: Badge; trạng thái nghiệp vụ có wrapper riêng, luôn kèm chữ.
- `dialog`, `alert-dialog`, `sheet`: controlled open/onOpenChange và cấu trúc Trigger/Content/Title/Description/Footer.
- `tabs`, `table`, `switch`, `checkbox`, `separator`, `tooltip`, `dropdown-menu`, `popover`, `command`, `alert`, `skeleton`, `scroll-area`.
- Giữ exports cũ trong `components/ui.tsx`, `Modal`, `ConfirmModal`, `Toggle` bằng adapter sang primitive chung để chuyển dần caller.

Ưu tiên prop `className` trong component mới; hỗ trợ caller Preact hiện có theo cách thống nhất. Không nhân bản primitive tạm trong module. Nếu contract thực tế cần đổi, báo coordinator trước khi làm lan ra các task.

Visual contract: neutral slate/zinc, primary blue; light/dark semantic token; body 14px, metadata 12px, heading 26–28px; input 40px, button 36px, touch target mobile 44px; card radius 12px, control 8px; sidebar khoảng 240px, page gap 24px. Không gradient trang trí, emoji icon, card lồng nhiều tầng hoặc đoạn cấu hình dài ở đầu mọi trang.

## Đợt 1 — bốn worker song song

| Worker | Sở hữu file | Kết quả |
|---|---|---|
| UI Foundation | package/lock, cấu hình build liên quan khi cần, components.json, components/ui/**, lib/utils.ts, shared Modal/Toggle/ui/PageHeader/PageState/Pill/Toast; main.css/workspace.css/main.tsx | Component shadcn thực, token, adapter, compatibility evidence, gallery/test |
| App Shell | App.tsx, Sidebar, AppMain, CommandBar, CommandPalette; nav/routes và test tương ứng; sidebar-nav.css/command-bar.css; CSS shell riêng | Điều hướng nhất quán, responsive, trợ lý theo nhu cầu; giữ GenBot workspace mới |
| Dream | modules/dream/web/** | Bốn trang Dream, cấu hình, thêm kênh, bảng kênh, video feed/detail; giữ chức năng mới và toàn bộ API |
| Customer Care | modules/care/web/**, modules/crm/web/** | CSKH/CRM nhất quán, empty state hành động rõ, dùng shared UI; giữ ranh giới gửi/duyệt và tích hợp |

Các worker cùng workspace nhưng không cùng file. Các task trang có thể chuẩn bị migration theo hợp đồng, sau đó dùng nền tảng khi sẵn sàng. Chỉ worker nền tảng cài dependency. Worker không tự sửa file ngoài sở hữu để làm test xanh.

## Đợt 2 — sau khi nền tảng và đợt đầu đã được kiểm tra

1. Daily Operations: HomeDashboard, Bots/AgentDetail, Tasks/detail, Schedules, Chat, và các component nghiệp vụ liên quan.
2. Knowledge: Brain/SecondBrain/Graph, Memory, Skills, Packs, Teams; giữ editor và rendering canvas.
3. Administration: Settings/Setup, Connections, Modules, Audit, Usage/Budgets, Recos.
4. Remaining Modules: inventory mọi `modules/*/web` còn lại (ads, finance, gmail, kol, learn, marketing, radar, social, video, zalo, experts, template); đưa controls/overlay/common surfaces về shadcn theo mức cần thiết, không bỏ qua vì hiện chưa bật.

Phân vùng cụ thể của đợt 2 phải ghi vào spec trước khi dispatch để không trùng ownership component. Có thể chạy tối đa khoảng bốn worker mỗi đợt.

## Ghép, kiểm tra và điều kiện hoàn thành

Coordinator đọc kết quả từng worker, giải quyết contract/ownership và mở task sửa lỗi cần thiết. Không đánh dấu toàn app xong khi chỉ đợt 1 hoàn tất.

- Typecheck và build; test liên quan từng nhóm. Test đỏ từ thay đổi có sẵn phải được phân biệt và báo rõ, không xóa hay nới assertion.
- Browser kiểm tra app thực + mock có dữ liệu ở desktop 1440, 1024 và mobile 375/390/768; kiểm tra dark/light và bảng/overlay không tràn trang.
- Kiểm chứng luồng có ý nghĩa: focus vòng Dialog, trả focus, tab/keyboard, mở config, tìm/lọc, chuyển route, empty/error/loading; mock write API trong automation.
- Inventory raw controls còn lại: mỗi trường hợp phải được migrate hoặc có lý do thuộc renderer/editor/domain primitive. Sự hiện diện của folder `ui` không đủ nghiệm thu.
- Báo cáo cuối liệt kê nhóm đã hoàn tất, bằng chứng, phần còn lại và mọi giới hạn. Không gắn nhãn “100% shadcn” nếu kiểm kê còn thiếu.

## Trạng thái

- [x] Khảo sát 33 URL và lưu bằng chứng trước thay đổi.
- [x] Chốt hướng thiết kế và hợp đồng dùng shadcn toàn app.
- [x] Ghi phân vùng và trình tự phối hợp.
- [ ] Đợt 1.
- [ ] Đợt 2.
- [ ] Ghép và browser QA toàn app.
