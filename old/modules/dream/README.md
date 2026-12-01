# Dream 100

Học từ kênh mẫu: theo dõi tới 100 kênh, mỗi sáng quét video mới (khi chủ bật), tìm video vượt trội so với chính kênh đó, tải về đo nhịp cắt, gắn nhãn rồi xoá file. Video cùng nhãn thành công thức (chủ duyệt), mỗi sáng đề xuất bài theo công thức, bài đăng xong được so với kỳ vọng của công thức. Vẫn dán link video tay được.

## Trang

- **Kênh theo dõi** (`/m/dream`): danh sách kênh, trung vị lượt xem theo độ tuổi video, lỗi từng kênh, và khung **Lịch quét**.
- **Video nổi bật** (`/m/dream/videos`), **Công thức**, **Đề xuất mỗi sáng**.

## Nguồn đọc kênh (Lịch quét)

Chủ chọn nguồn cho từng nền tảng trong khung Lịch quét (hoặc cài đặt `source_tiktok`, `source_instagram`, `source_youtube` của module):

| Nền tảng | Mặc định | Chọn thêm được |
|---|---|---|
| YouTube | RSS (miễn phí, 15 video gần nhất, lượt xem) | Treg |
| TikTok | yt-dlp (miễn phí, máy cần yt-dlp) | Apify, Treg |
| Douyin | Douyin API tự chạy (miễn phí, Kết nối › Douyin API) | — |
| Instagram | Apify | Treg |
| Facebook | Apify | (Treg chưa có nguồn video có lượt xem) |

- **yt-dlp** (TikTok): đọc trang kênh công khai, không đăng nhập, bỏ qua config và cookie của máy (`--ignore-config --no-cookies`). Thiếu yt-dlp thì kênh TikTok chờ và báo, **không tự chuyển sang Apify**. Lần quét đầu qua nguồn miễn phí lấy 30 video (RSS: 15) để có trung vị ngay.
- **Douyin API tự chạy** ([Douyin_TikTok_Download_API](https://github.com/Evil0ctal/Douyin_TikTok_Download_API), Apache-2.0): chủ chạy bằng Docker với cookie tài khoản Douyin phụ. Douyin không công khai lượt xem nên video Douyin được chấm theo điểm tương tác: thích + 3×bình luận + 4×chia sẻ + 2×lưu.
- **Chấm điểm**: so với trung vị video cùng độ tuổi của chính kênh; nhóm tuổi nào chưa đủ 5 video thì dùng nhóm gộp (dưới 10 ngày / từ 10 ngày). Chỉ video từ 1.000 lượt xem mới được chọn để mổ xẻ. Ngày đăng TikTok thiếu thì đọc từ mã video.
- **Apify**: ngân sách tháng `apify_budget_usd` (0 = không dùng), giữ trước `apify_reserve_usd` mỗi lượt chạy. Token ở Kết nối › Apify.
- **Treg**: ngân sách tháng `treg_budget_usd` (0 = không dùng). Mỗi lượt gọi giữ trước 0,01 USD trong sổ chi chung và gửi số đó làm trần cho Treg (`X-Treg-Route-Max-Cost`), nên một lượt không bao giờ tính quá số đã giữ. Trần ngày, tháng, mỗi lượt ở Kết nối › Treg vẫn áp dụng. Chủ phải ghi `dream` vào ô **Module được dùng Treg** ở Kết nối › Treg.
- Nền tảng đã chọn Treg mà Dream 100 chưa được dùng Treg: khung Lịch quét nói rõ và có link tới Kết nối › Treg, lượt quét để các kênh đó chờ và nêu một mục Cần bạn. **Không bao giờ tự chuyển sang Apify.**
- Một nguồn hết ngân sách tháng, hoặc Treg từ chối cả lượt (chạm trần, hết số dư, token sai): chỉ nguồn đó dừng trong lượt quét, các nguồn khác chạy tiếp. Trạng thái lượt: `budget` (hết ngân sách) hoặc `partial` (Treg từ chối).
- Endpoint Treg ghim trong code (`modules/_lib/collect/treg-source.ts`), không tìm lúc quét, agent không chọn được. Xem [docs/dev/TREG.md](../../docs/dev/TREG.md).

Mọi lượt trả phí (Apify và Treg) ghi vào bảng `collect_spend` dùng chung với Radar: giữ tiền trước, ghi mã lượt chạy ngay khi có, chốt bằng chi phí nhà cung cấp báo. Lượt bị từ chối tính 0; lượt mất trả lời tính bằng số đã giữ.

## Agent

Agent không có action nào để thêm kênh, chạy quét, tiêu tiền hay sửa công thức. Tiêu đề, chú thích lấy từ mạng chỉ để hiển thị; phần gắn nhãn đọc phụ đề bọc `untrusted()`.

## Thử và kiểm tra

```bash
npx vitest run modules/dream modules/_lib/collect
```

Test không gọi dịch vụ thật: Apify, Treg (`modules/_lib/collect/treg-fake.ts`), yt-dlp, ffmpeg đều là bản giả.
