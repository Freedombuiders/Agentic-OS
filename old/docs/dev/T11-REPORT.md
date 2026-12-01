# T11 · Đồ thị brain và màn Tệp: báo cáo

27/11/2026 · nhánh `worktree-agent-abda0d5e8b0acf1cc`

## Đã làm

- `GET /api/brain/graph?folder=`: chấm từ `brain_docs`, cạnh từ `brain_links`, liên kết được giải như Obsidian (đường dẫn đủ, rồi tên file, ưu tiên cùng thư mục). Liên kết tới ghi chú không có, liên kết tự trỏ và liên kết lặp bị bỏ. Tối đa 5.000 chấm (`truncated`).
- Migration `007_brain_usage` (đổi số khi gộp, vì 006 đã là `006_devices`): `brain_usage(folder_id, path, agent_id, day, hits, misses)` đúng khoá chính của task, thêm `brain_misses` giữ câu hỏi (cắt 500 ký tự) cho màn Tệp. Giữ 180 ngày.
- `context.ts` báo các ghi chú đã chèn vào prompt qua `recordBrainUse`; `brain.usage.recordHits` gom lại và ghi một giao dịch ở tick sau, lỗi chỉ ghi log. Lượt bị từ chối vì quá ngân sách không tính.
- `brain.reportMiss(folderId, path | null, agentId, question)` ở lõi và ở `ctx.brain.reportMiss` cho module. Chưa có nơi gọi (đúng task: `learn`, `care` gọi sau).
- `GET /api/brain/usage?day=&folder=`, `GET /api/brain/note-info`, `POST /api/brain/revert` (ghi trong `docs/dev/API.md`).
- Trang Đồ thị (`/brain/graph`): canvas, bố cục lực chạy trong Web Worker, màu theo thư mục cấp một, ghi chú chưa liên kết nằm ở vòng ngoài. Kéo nền, kéo chấm, cuộn hoặc nút để phóng, bấm chọn; bàn phím + − mũi tên 0 Esc. Ba chế độ tô sáng. Thẻ chấm đang chọn: tên, số liên kết, bot nào đọc hôm nay, nút mở ghi chú. Bảng thay thế cho trình đọc màn hình dưới đồ thị.
- Màn Tệp (`/brain`): đồ thị và "kết nối" giờ dùng liên kết thật; cột phải thêm bot nào đang dùng, quyền ghi (từ `access.brain`), ghi chú nối tới đây, lịch sử kèm nút Hoàn tác (có hộp xác nhận), câu khách hỏi mà ghi chú chưa có.
- Bỏ `GraphPlaceholder` và `/brain/graph` khỏi `PLACEHOLDER_PATHS`.

## Thư viện

Không thêm thư viện. Bố cục lực (lò xo theo liên kết, đẩy nhau bằng cây tứ phân Barnes–Hut, kéo về tâm cụm theo thư mục, vòng ngoài cho ghi chú lẻ) khoảng 300 dòng trong `web/src/lib/graph-layout.ts`, tự viết.

## Đo độ mượt khi kéo (Xong khi)

Brain thử 2.000 ghi chú, 3.441 liên kết, 8 thư mục. Chromium headless (Playwright) 1440×960, mỗi khung hình một lần `pointermove`, kéo 3 giây. Máy: MacBook Pro (Apple Silicon); headless chạy 120 Hz.

| Tình huống | Canvas phần mềm (không GPU) | Canvas GPU (Metal) |
|---|---|---|
| Kéo khi bố cục còn đang chạy | 120 khung/giây, p95 9,9 ms | 120, p95 9,8 ms |
| Kéo, cả đồ thị trong khung | 120, p95 9,8 ms | 120, p95 9,9 ms |
| Kéo, phóng to có nhãn | 120, p95 10,1 ms | 120, p95 9,9 ms |
| Kéo, chế độ "AI dùng hôm nay" | 120, p95 9,9 ms | 120, p95 9,4 ms |

Không khung nào quá 20 ms. Lần đo đầu, với cả 3.441 cạnh trong một path, canvas phần mềm chỉ được 22 khung/giây; chia cạnh thành các path 32 cạnh đưa lên 120. Script đo: không nằm trong repo (dữ liệu thử sinh ra trong thư mục tạm).

## Hoàn tác (Xong khi)

Test `src/api/routes/brain-graph.test.ts` (git thật): sửa qua `PUT /api/brain/file`, `POST /api/brain/revert` với commit đó, nội dung file trùng byte với bản trước. Chạy tay trên app (`AIOS_MOCK=1`): bấm Hoàn tác ở màn Tệp, ghi chú về đúng bản trước, lịch sử thêm commit "Hoàn tác … trên web" (ảnh `t11-files-undo.png`, `t11-files-after-undo.png`).

## Lệch so với task

- Cột thông tin nằm trong cột đọc ghi chú bên phải của màn Tệp hiện có (dưới trình soạn), không thành cột thứ tư: màn đã có cây, đồ thị và cột đọc.
- Thêm `GET /api/brain/note-info` và `POST /api/brain/revert`, task không liệt kê nhưng cột phải và nút hoàn tác cần.
- `POST /api/brain/revert` không phải owner route, giống `PUT /api/brain/file` (chặn yêu cầu từ trang khác như mọi đường ghi).
- "Bot nào đang dùng" lấy theo quyền đọc và số lần đọc hôm nay, chưa có câu "đọc khi viết bài X" của bản vẽ (chưa ghi lượt chạy nào chèn ghi chú).
- Nút "Ghi chú mới", "Hỏi AI về ghi chú này" của bản vẽ chưa làm.
- Mã migration `006` có thể trùng với nhánh khác đang làm song song; khi gộp cần đổi số.
- SUA-SAU-PHAN-BIEN.md ghi T11 "đề xuất hoãn"; task được giao rõ nên vẫn làm.
