# Dream 100 › Đề xuất clone

Theo dõi kênh Dream 100, để rule của chủ lọc video đáng clone, chủ duyệt danh sách rồi giao bot clone cả loạt.
Rule **chỉ đề xuất**, không tự giao bot.

## Luồng

1. **Thêm kênh** (Dream 100 › Kênh theo dõi). Thêm xong AIOS quét ngay kênh đó, lấy video đăng trong **3 tháng gần nhất**
   (`DREAM_FIRST_SCAN_DAYS = 90`, trần số bài theo nền tảng trong `apps/server/src/dream/sources.ts`). Các lần quét sau
   (lịch hằng ngày hoặc bấm "Quét ngay") chỉ lấy bài mới.
2. **Rule** (tab Đề xuất clone › Rule mới): kênh, nền tảng, like ≥, comment ≥, lượt xem ≥, hệ số vượt trội ≥, đăng quá N giờ,
   trong vòng N ngày, chỉ video, caption có / không có từ khoá. Có mẫu nhanh (Like ≥ 1.000, Vượt trội ×2…) và khung xem trước
   hiện ngay số video khớp.
3. **Đề xuất**: rule chạy khi lưu rule, sau mỗi lượt quét và khi bấm "Chạy rule ngay". Video khớp chưa có trong danh sách
   thì vào mục *Đề xuất*.
4. **Duyệt**: lọc theo rule (chip trên cùng) và theo kênh, chọn video:
   - *Giao bot clone*: mỗi video một việc GenBot (`agent_tasks` kind `dream-clone`, cùng lời giao như nút Clone ở thẻ video),
     video sang mục *Đã giao bot*.
   - *Bỏ qua*: sang mục *Đã bỏ qua*, rule không đề xuất lại. *Đưa lại vào đề xuất* để khôi phục.
5. Ở tab Video có thể tick chọn video rồi bấm *Thêm vào đề xuất clone* (đề xuất tay, nhãn "Bạn tự thêm").

## Quy tắc tính

- Instagram, LinkedIn, Douyin không công khai lượt xem: ngưỡng lượt xem bỏ qua ở các nền tảng này, dùng like/comment.
- Hệ số vượt trội = số đo của video ÷ trung vị cùng nhóm tuổi của chính kênh (`outliers.ts`); video dưới 48 giờ chưa có hệ số.
- Sửa rule: đề xuất chưa duyệt của rule đó được tính lại theo ngưỡng mới; video đã giao bot hoặc đã bỏ qua giữ nguyên.
- Video đã giao bot từ trước (nút Clone ở thẻ video) không bị đề xuất lại, vào thẳng *Đã giao bot*.

## Dữ liệu

- `dream_clone_rules`, `dream_clone_picks` (migration `051_dream_clone_picks.sql`).
- Mã: `apps/server/src/dream/clone-picks.ts` (rule, khớp, danh sách, giao bot), `clone-picks-routes.ts`,
  web `apps/web/src/features/dream/clone-picks-tab.tsx`.

## API (`/api/dream`)

| Lệnh | Việc |
|---|---|
| `GET /clone-rules` | Danh sách rule kèm `pending` |
| `POST /clone-rules`, `PUT /clone-rules/:id`, `DELETE /clone-rules/:id` | Tạo/sửa/xoá; tạo và sửa trả `added` (số đề xuất mới) |
| `POST /clone-rules/preview` | Xem trước rule chưa lưu: `{count, videos}` |
| `POST /clone-rules/run` | Chạy mọi rule đang bật |
| `POST /clone-picks/search` | `{status, channels?, ruleId?, limit?}` → `{picks, counts}` |
| `POST /clone-picks/action` | `{ids, action: dismiss \| restore \| add \| clone, note?}` |
| `POST /scan` | `{channelIds?}`: chỉ quét các kênh này |

## MCP (`aios`)

- `dream_clone_rules`: đọc rule.
- `dream_clone_rule_save`: tạo/sửa/xoá rule theo lời chủ; `dryRun` để xem trước số video khớp.
- `dream_clone_suggestions`: danh sách đề xuất (lọc trạng thái, kênh, rule; `refresh` chạy lại rule).
- `dream_clone_decide`: `dismiss`, `restore`, `add`, `clone` (chỉ clone khi chủ đã duyệt).

## Instagram

`py/ig_run.py` chỉ đọc số liệu có sẵn trong trang danh sách bài (like, comment, caption, ảnh bìa, ngày đăng), không mở từng
bài: mở từng bài tốn ~2 giây/bài và làm Instagram giới hạn tốc độ. Vì vậy thời lượng video và link file video thường trống
(không cần khi chỉ duyệt thông tin; bot clone tự tải khi làm).

Không đăng nhập thì Instagram giới hạn số lượt đọc theo IP, nên lượt đầu của kênh Instagram chỉ lấy ~30 bài gần nhất
(không đủ 3 tháng với kênh đăng nhiều). Bị chặn giữa chừng thì giữ các bài đã lấy, báo BLOCKED ngay thay vì treo chờ.
Các lần quét sau lấy 20 bài mới nhất.
