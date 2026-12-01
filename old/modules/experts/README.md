# Theo dõi chuyên gia

Theo dõi tài khoản GitHub, Reddit, X của những chuyên gia chủ chọn. Mỗi sáng (khi chủ bật) hoặc khi bấm **Quét ngay**:

1. Đọc bài mới của từng tài khoản (tầng công cụ, code chạy, không có agent).
2. Chấm bài vượt trội so với chính người đăng, tìm repo nhiều chuyên gia cùng star, gom repo và bản phát hành mới.
3. Một lượt GenBot ngắn đọc các tín hiệu đó (bọc là dữ liệu không đáng tin) và viết báo cáo: chủ đề đang lên, ý tưởng video ngắn, câu mở đầu, định dạng, nguồn (tầng agent).
4. Bài có video: chủ bấm **Phân tích video bằng Dream 100**. Dream 100 tải video bằng yt-dlp, đo nhịp cắt, đọc phụ đề, gắn nhãn, ghi chú rồi xoá file.

## Trang

- **Báo cáo** (`/m/experts`): báo cáo theo ngày, các chủ đề kèm nguồn, mọi tín hiệu, nút viết lại báo cáo.
- **Chuyên gia** (`/m/experts/people`): thêm người với một đến ba tài khoản (tên hoặc link hồ sơ), xem từng tài khoản đọc được bao nhiêu bài, trung vị tương tác, lỗi; tạm dừng hoặc quét lại.
- **Bài nổi bật** (`/m/experts/posts`): bài vượt trội theo ngày, hoặc bài mới nhất của mọi người.

## Nguồn đọc

| Nền tảng | Nguồn | Giá | Có gì |
|---|---|---|---|
| GitHub | API công khai `GET /users/<tên>/events/public`, rồi `GET /repos/<repo>` cho tối đa 5 repo mới mỗi người | miễn phí; 60 lượt/giờ không token, 5.000 có token | repo mới, bản phát hành, repo người đó star, số sao |
| X | Treg `crawl4ai.x.user.posts` | khoảng 0,00045 USD/lượt có kết quả | 20 bài gần nhất: thích, đăng lại, trả lời, trích dẫn |
| Reddit | Treg `crawl4ai.reddit.user.posts` (mặc định) | khoảng 0,0009 USD/lượt có kết quả | 25 bài gần nhất: điểm, số bình luận, subreddit |
| Reddit | RSS `reddit.com/user/<tên>/submitted/.rss` (chủ chọn) | miễn phí | bài, không có điểm; Reddit hay chặn (429, 403) |

Endpoint Treg ghim trong `server/sources.ts`, không tìm lúc quét, agent không chọn được. Mọi lượt Treg đi qua sổ chi chung (`collect_spend`): giữ trước 0,01 USD, trần chi của chủ ở Kết nối › Treg, rồi **Ngân sách Treg mỗi tháng** của module (0 = không dùng Treg). Chủ phải ghi `experts` vào ô **Module được dùng Treg**. Xem [docs/dev/TREG.md](../../docs/dev/TREG.md).

Một nguồn không đi tiếp được (GitHub hết lượt, Treg chưa cho phép, hết ngân sách, chạm trần, hết số dư): nguồn đó dừng trong lượt quét, các nền tảng khác chạy tiếp, chủ nhận một mục Cần bạn. Một tài khoản lỗi không làm dừng lượt; lỗi 3 ngày liền thì tài khoản chuyển sang "Ngừng quét" cho tới khi chủ bấm quét lại.

## Chấm điểm

- Tương tác: X = thích + 2 × đăng lại + trả lời + trích dẫn; Reddit = điểm + bình luận; GitHub = số sao của repo.
- Trung vị của một tài khoản: 30 bài gần nhất cũ hơn 20 giờ, cần ít nhất 5 bài. Bài đăng lại và bài không có số (Reddit qua RSS) không được chấm.
- Vượt trội: gấp `outlier_ratio` lần (mặc định 3) trung vị đó, bài từ 20 giờ tới 7 ngày tuổi, chưa từng được chọn. Tối đa 15 bài mỗi ngày.
- GitHub không chấm theo trung vị. Tín hiệu là repo được ít nhất hai chuyên gia star trong 7 ngày, và repo, bản phát hành mới trong 48 giờ.

## Agent

- Một lượt lean mỗi ngày (bot đặt ở `analyst_agent`, mặc định `main`). Nội dung bài nằm trong khối không đáng tin; bot không có công cụ. Câu trả lời phải là một đối tượng JSON: chủ đề phải dẫn mã tín hiệu có thật, mọi chuỗi bị cắt ngắn và bỏ thẻ, định dạng nằm trong danh sách cố định. Link trong báo cáo luôn lấy từ bảng của module, không lấy từ câu trả lời.
- Bot lỗi hay trả lời sai mẫu: báo cáo vẫn có đủ tín hiệu thô và ghi lý do.
- Quyền `experts.read`: agent có quyền này được thêm vào ngữ cảnh tiêu đề và các chủ đề của báo cáo mới nhất.
- Agent không có action nào để thêm người, chạy quét hay tiêu tiền. Mọi route ghi nằm trong `OWNER_ROUTES` (`/api/m/experts/*`).

## Dữ liệu

Bảng `experts_people`, `experts_accounts`, `experts_posts`, `experts_runs`, `experts_reports`. Bài cũ hơn 90 ngày chưa từng vượt trội bị xoá khi quét. Báo cáo ghi thêm vào Second Brain `chuyen-gia/bao-cao/<ngày>.md` khi chủ đặt `brain_folder`.

## Thử và kiểm tra

```bash
npx vitest run modules/experts
```

Test không gọi dịch vụ thật: GitHub, Reddit là fetch giả, Treg là bản giả (`modules/_lib/collect/treg-fake.ts`), agent là lượt giả.

**Chưa thử với tài khoản thật:** Treg (X, Reddit) và GitHub chưa gọi thật từ app; dạng trả lời của X và Reddit lấy từ `example_response` trong danh mục treg.to ngày 29/11/2026.

## Còn lại

- Ảnh trong bài X chưa được đọc: endpoint X đang ghim không trả link ảnh, và bot qua GenBot hiện chỉ đọc chữ.
- Chưa tự nhận biết bài nào có video; chủ bấm gửi sang Dream 100, bài không có video thì Dream báo lỗi tải.
- Chưa có chế độ "tìm theo chủ đề" kiểu last30days (quét cả Reddit, X, HN theo từ khoá). Radar đã làm phần theo từ khoá cho Reddit, HN, GitHub.
