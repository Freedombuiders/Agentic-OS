# Vận hành nhiều kênh (/channels)

Ngày: 04/12/2026. Đợt 0–1 của `GROWTH-OS-ARCHITECTURE-REVIEW-2026-12-04.md`.

## Hồ sơ kênh là gì

Mỗi kênh mạng xã hội (`mkt_channels`) có một hồ sơ riêng trong `mkt_channel_profiles`: chủ đề, đối tượng, trụ nội dung, ngôn ngữ,
mục tiêu, nhân vật/diện mạo/giọng đọc mặc định, cách làm video, tỉ lệ khung hình, loại nội dung nhận, **khung giờ đăng trong tuần**,
người phụ trách + người duyệt, và **mức tự động**: `manual` (người bấm từng bước), `review` (bot làm, người duyệt rồi mới xếp lịch),
`auto` (tự đăng khi điểm và format đạt). Hợp đồng ở `packages/shared/src/channels.ts`.

Brand của kênh KHÔNG nằm trong SQLite mà trong hồ sơ Brain (`brand.channelIds`). `PUT .../profile` với `brandId` ghi lại hồ sơ Brain
(chỉ quản trị viên). Kênh chưa lưu hồ sơ dùng mặc định (`configured: false`).

Kênh "của mình" (cho Audit, phân tích bài, bảng kênh) là kênh thuộc một brand trong hồ sơ Brain. Chưa gán kênh nào cho brand
thì rơi về quy ước cũ (tên kênh có "Tony Hoang"). Audit nhận scope `mine`, `all`, `brand:<id>` hoặc một mã kênh.

## API

| Đường dẫn | Việc |
|---|---|
| `GET /api/channels` | `ChannelsResponse`: mọi kênh bật (và kênh tắt nhưng thuộc brand), brands, people, summary |
| `GET /api/channels/:id` | một `ChannelOverview`, 404 nếu không có kênh |
| `PUT /api/channels/:id/profile` | gộp các trường gửi lên vào hồ sơ; kiểm mã nhân vật/diện mạo/giọng có trong Brain; `brandId` (null = gỡ) cần quyền quản trị |
| `POST /api/channels/:id/ideas {count?}` | giao bot đề xuất ý tưởng cho kênh (`dispatchChannelIdeas`) |
| `POST /api/channels/top-up {channelIds?, count?}` | mặc định mọi kênh sắp hết bài; mỗi brand một lần giao; trả `{ tasks, errors }` |

Người phụ trách (`people`): chủ máy và người đã đăng nhập (email từ phiên) cùng người có passcode (`auth_passcodes`).

## Công cụ MCP

- `channels_list`: danh sách gọn {id, name, platform, brandId, brandName, topic, mode, daysLeft}.
- `channel_brief {channelId}`: hồ sơ kênh + nhân vật/diện mạo/giọng (kênh trước, brand sau) + `baseline`. Bot gọi trước khi viết cho một kênh.
- `instagram_post` / `linkedin_post` có `kaneJobId`: máy chủ kiểm việc ở cột `approved`/`published`, có `approved_hash`, và lần đăng nền tảng đó chưa `posted`. Không đạt thì từ chối bằng lỗi tiếng Việt; `ownerApproved` một mình không đủ.

## Runway và mức nền

- **Runway** (7 ngày tới): `slots` = số khung giờ của hồ sơ (`nextSlots`). `filled` = lần đăng của kênh có `slot_at` trong 7 ngày, đã `posted` hoặc `pending` thuộc việc đã duyệt.
  `daysLeft` = số ngày (làm tròn lên) tới khung đã xếp xa nhất; 0 nếu chưa xếp khung nào; `null` nếu kênh chưa có khung giờ.
  Kênh `daysLeft < 2` (`CHANNEL_LOW_DAYS`) là "sắp hết bài". `approvedUnscheduled` = bài đã duyệt chưa có `slot_at`; `inProduction` = việc đang làm/chờ duyệt nhắm tới kênh.
- **Baseline** = trung vị `d7` của 30 bài Kane đã đăng gần nhất của kênh (cần ≥ 5); thiếu thì trung vị lượt xem mới nhất của các bài đồng bộ (`mkt_posts` + `mkt_post_metrics`, 60 ngày, cần ≥ 5); không đủ thì `null`.
- `views7d` = tổng lượt xem (d7, rồi h72, rồi h24) của bài đăng 7 ngày qua, Kane + đồng bộ (bài đồng bộ trùng link với bài Kane chỉ tính một lần). `lift` = lượt xem trung bình / baseline. `winRate` = tỉ lệ bài 30 ngày có ratio ≥ 3 (`CHANNEL_GOLD_RATIO`).
- **Sức khoẻ**: `needs_reconnect` → `expiring`; `disconnected` → `disconnected`; có lần đăng lỗi trong 3 ngày → `failed`; còn lại `ok`.

## Hàng đợi giao việc bot

`dispatchAgentTask` ghi sổ `agent_tasks` (status `queued`, lưu nguyên lời giao) rồi mới gửi. GenBot trả 429/409 (giới hạn tốc độ, bot bận) thì giữ `queued`, `attempts+1`,
`next_at` = 20 giây sau; quá 10 lần thì `error`. `pumpAgentTasks` (mỗi 10 giây, `agentTasksFeature`) gửi việc tới hạn, cũ nhất trước, tối đa 3 việc mỗi lượt.
Nhắn tiếp vào việc còn `queued` thì nối vào lời giao (ngăn cách `---`). Trạng thái các việc Kane/Studio tự đóng theo đối tượng gốc (`refreshAgentTasksDone`).
`GET /api/agent-tasks/stats` có `queued` và `reviewTotal` (việc bot chờ duyệt + bài Kane chờ duyệt + nháp Zalo + thay đổi quảng cáo + video Studio chờ duyệt).
