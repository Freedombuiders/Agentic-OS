# Mạng xã hội

Số liệu kênh YouTube và Instagram của shop: người theo dõi, video và bài của chính tài khoản, số đo theo mốc 1 giờ đến 28 ngày, một feed bền cho `learn`. Chỉ đọc, không đăng gì. Cần module `marketing` (cách tính ER và mốc đo).

## Trang

- **Mạng xã hội › YouTube**, **› Instagram** (`/m/social/youtube`, `/m/social/instagram`): chỉ số chính, 12 bài gần nhất, bảng bài theo mốc, trạng thái kết nối.

## Nguồn số liệu

Nối kênh luôn qua Composio (Kết nối › Composio, rồi "Theo dõi kênh này"). Sau đó chủ chọn nguồn đọc cho từng nền tảng ở cài đặt module (`source_youtube`, `source_instagram`):

| Nguồn | Có gì | Tốn gì |
|---|---|---|
| Composio (mặc định) | Số của kết nối shop; Instagram có reach, lượt xem, lưu, chia sẻ từng bài | Ngân sách gọi Composio mỗi giờ của Marketing |
| Treg | Số công khai: người theo dõi, số bài; YouTube lượt xem và ngày đăng gần đúng; Instagram thích, bình luận | Trả theo lượt: hai lượt gọi mỗi lần lấy một kênh (khoảng 0,002 USD) |

- Dùng Treg khi Composio không đọc được kênh (kết nối hết hạn, tài khoản Instagram không phải Business/Creator). Kênh đọc qua Treg vẫn chạy khi kết nối Composio hết hạn hay chưa có khoá Composio.
- Cần: ghi `social` vào ô **Module được dùng Treg** ở Kết nối › Treg, và đặt `treg_budget_usd` (ngân sách Treg mỗi tháng, 0 = không dùng). Trần chi ở Kết nối › Treg vẫn áp dụng. Treg đọc tối đa mỗi `treg_every_min` phút (mặc định 60); nút "Lấy số liệu mới" đọc ngay.
- Thiếu một trong hai: trang kênh nói rõ, có link sửa, Cần bạn có một mục. **Không tự chuyển sang Composio** cho nền tảng đã chọn Treg.
- YouTube không bao giờ có reach hay ER, dù đọc qua nguồn nào. Instagram đọc qua Treg cũng không có reach nên ER là "không biết".
- Đổi nguồn không nhân đôi bài: bài Instagram khớp theo shortcode trong link; ngày đăng gần đúng ("10 days ago") không ghi đè ngày đã lưu.
- Endpoint Treg ghim trong `server/treg-source.ts`. Mỗi lượt gọi đi qua sổ chi chung `collect_spend` (provider `treg`, module `social`). Xem [docs/dev/TREG.md](../../docs/dev/TREG.md).

## Thử và kiểm tra

```bash
npx vitest run modules/social
```

Test không gọi dịch vụ thật: Composio là kịch bản giả, Treg là `modules/_lib/collect/treg-fake.ts`.
