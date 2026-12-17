# Xưởng UGC (Video Studio › Xưởng UGC)

Màn làm video bán hàng UGC theo quy trình 7 bước. AIOS lưu công việc, khung hình và tiến độ. Bot GenBot làm phần nặng
(kịch bản, ảnh, clip Flow, ghép), theo skill `codex-flow-video`.

| Bước | Ai làm | Ở đâu |
|---|---|---|
| 1. Săn sản phẩm | Bot (Kalodata) hoặc chủ thêm tay | Ô "Săn sản phẩm" → hàng chờ `ugc_hunt` |
| 2. Duyệt sản phẩm | **Chủ** | Bỏ / Để sau / Làm video |
| 3. Chọn kiểu video | Chủ | 6 kiểu: Clone TikTok, Soi gương, Cam trước, 2 nhân vật, Chuyên gia, Chép chuyển động |
| 4. Lời giao có @ | Chủ | Ô gõ @ có gợi ý (`/api/refs`), chip vai: người @ trước là người nói chính |
| 5. Keyframe | Bot tạo và tự kiểm | Khi đủ cảnh đạt kiểm tra, Flow dựng tiếp ngay. Có thể duyệt hoặc yêu cầu vẽ lại nếu việc ở trạng thái `review` |
| 6. Dựng video | Bot | Flow (keyframe làm khung đầu) hoặc chép chuyển động (công cụ tốn tiền, bot hỏi giá trước) |
| 7. Biên tập, phụ đề, kiểm tra | Bot | Rút khoảng lặng giữa lời trước khi trộn nhạc, soát thoại và tạo phụ đề theo bản đã cắt. Báo `ugc_job_update {status:"done", outputPath}` để phát video trên thẻ |

## Bot

Chọn ở ô "Bot làm video" (setting `ugc.bot_id`). Để trống thì dùng bot của mẫu Google Flow ở Video Studio › Cài đặt.
Chọn bot thì AIOS bật "Acts as me" cho bot đó (không có thì bot không gọi được công cụ MCP khi nhận việc qua Bot API).

## Trạng thái việc (`ugc_jobs.status`)

`queued` (chưa gửi, vd chưa chọn bot) → `sent` → `working` → `rendering` → `done` với Flow khi các khung hình đạt kiểm tra. Việc cần duyệt hiện trạng thái `review`.
Có thêm `error`, `cancelled`. Chủ yêu cầu vẽ lại thì việc quay về `working`. Cảnh đã duyệt mà bot gửi lại đúng file cũ
thì vẫn giữ "đã duyệt".

## Săn sản phẩm bằng Kalodata

Nút "Săn bằng Kalodata" giao bot lọc theo tiêu chí mặc định: 7 ngày, doanh thu ≥ 50k, ≤ 300 creator, tăng trưởng ≥ 5%,
≥ 100 đơn, hoa hồng ≥ 15% hoặc ≥ $15/đơn, ưu tiên sản phẩm brand đang chạy quảng cáo. Bot đổ kết quả về bằng `ugc_hunt_add`
(trùng link thì bỏ qua). Cần key Kalodata Open API ở trang Kết nối (`/connections`). Gói web Kalodata có thể không gồm API.

## Mã

- Dùng chung: `packages/shared/src/ugc.ts` (kiểu video `UGC_STYLES`, schema tạo việc, keyframe, duyệt, hàng chờ).
- Server: `apps/server/src/ugc/` (`service.ts`, `message.ts` lời giao bot, `routes.ts` tại `/api/ugc`, `tools.ts` công cụ MCP).
- Bảng: migration `pg/migrations/0011_ugc.ts` (`ugc_jobs`, `ugc_hunt`).
- Web: `apps/web/src/features/studio/ugc/` (`ugc-tab.tsx`, `mention-input.tsx`, `ugc-api.ts`), chữ ở `i18n/ugc.ts`.
- Việc giao bot: loại agent task `ugc-video` và `ugc-hunt` (hiện ở màn Runs).

## Công cụ MCP cho bot

| Công cụ | Dùng khi |
|---|---|
| `ugc_job_get {id}` | Bắt đầu việc: lấy kiểu, lời chủ, link, refs @ đã giải đầy đủ kèm howTo |
| `ugc_keyframes_submit {id, keyframes, note}` | Lưu keyframe có thật và điểm `cast_judge`. Dựng tiếp ngay khi nhận `rendering` |
| `ugc_job_update {id, status, note, outputPath, error}` | Báo tiến độ, báo xong (bắt buộc outputPath) |
| `ugc_jobs_list` | Xem việc gần đây |
| `ugc_hunt_add {items}` | Đổ sản phẩm săn được vào hàng chờ |

## Chưa làm

- Chép chuyển động chưa có công cụ riêng: lời giao bảo bot dùng công cụ motion transfer đang có (vd Kling Motion Control
  qua kết nối fal) và hỏi giá chủ trước. Flow chưa có chế độ này.
- Cảnh có 2 nhân vật cùng lên hình dùng hết 3 ảnh tham chiếu của Flow (2 mặt + bối cảnh), không còn chỗ cho ảnh sản phẩm:
  bot nên vẽ keyframe đó bằng ChatGPT.
- Chưa tự đăng video (bước đăng vẫn làm tay hoặc qua `brand_publish`).
