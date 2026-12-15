# Google Flow trong AIOS (flow-mcp)

Ngày: 03/12/2026. Người quyết: Hoàng.

## Để làm gì

Bot GenBot (và chủ, qua tab **Video Studio › Flow Studio**) tạo ảnh và video bằng **credit của gói Google Flow**
(flow.google.com), không phải API Veo trả theo lượt. Ảnh (Nano Banana) không tốn credit; video Omni 1.2 Flash 720p khoảng
3 credit/giây đến 10 giây.

## Cách chạy

Mã nguồn và lockfile đi kèm repo tại [vendor/flow-mcp](../vendor/flow-mcp/). Bản này lấy từ
[GTAI-1/flow-mcp](https://github.com/GTAI-1/flow-mcp) ở commit
[770e001](https://github.com/GTAI-1/flow-mcp/tree/770e00181390e6a41393be6a185e49e9987fc9c6) (ghi trong
[`UPSTREAM_COMMIT`](../vendor/flow-mcp/UPSTREAM_COMMIT)) và giữ các sửa đổi AIOS. Lockfile gồm các bản cập nhật tương thích
cho thư viện MCP và các phụ thuộc. Flow MCP điều khiển giao diện Flow
qua Playwright trong cửa sổ Chrome riêng với hồ sơ `~/.flow-mcp/chrome-profile`.

```
Bot GenBot ──MCP stdio "flow"──► node vendor/flow-mcp/dist/index.js  (client)
                                         │ 127.0.0.1:8787 + token ~/.flow-mcp/token
Tab Flow Studio ──/api/flow/*──► AIOS ───┤
                                         ▼
                      tiến trình chủ flow-mcp (AIOS bật) ──CDP :9333──► Chrome ──► Flow
```

- **Tiến trình chủ** (`apps/server/src/flow/engine.ts`): AIOS bật LocalCore + API nội bộ của flow-mcp (như `npm run studio`
  nhưng không mở trình duyệt), log ở `data/flow/flow-mcp.log`. Nó giữ Chrome và **hàng đợi việc**, nên việc đang tạo không
  mất khi GenBot tắt phiên MCP. Có flow-mcp khác giữ cổng sẵn (Claude Desktop, `npm run studio`) thì AIOS dùng lại.
- **MCP cho bot** (`flow/genbot-mcp.ts`): AIOS đăng ký vào GenBot › Apps › MCP servers server stdio `flow`
  (`node vendor/flow-mcp/dist/index.js`, cùng `FLOW_MCP_PORT`/`FLOW_MCP_HOME`/`FLOW_MCP_OUTPUT`). Phiên MCP của bot là
  "client", chuyển việc sang tiến trình chủ. Tiến trình chủ chạy tách khỏi AIOS (pid ở `data/flow/flow-mcp.pid`): AIOS nạp
  lại hay tắt thì nó vẫn chạy, việc đang tạo không bị cắt; chỉ nút Khởi động lại mới tắt nó. Bot thấy `flow_status`, `flow_generate`, `flow_wait`, `flow_agent_images`,
  `flow_continue`, `flow_character`, `flow_narrate`, `flow_assemble`, `flow_captions`… (danh sách trong `vendor/flow-mcp/README.md`).
  Gọi lâu hơn 45 giây thì công cụ trả `task_id`, bot gọi `flow_wait` để lấy kết quả.
- **Tab Flow Studio** (`apps/web/src/features/studio/flow/`): chỉ phần thiết lập, việc tạo video do bot làm qua MCP.
  Ba mục: **Kết nối** (đăng nhập Flow, dự án đang mở, credit, liên kết GenBot, tiến trình flow-mcp), **Nhân vật** (tạo/sửa
  nhân vật dùng lại giữa các cảnh, thuộc dự án Flow đang mở), **Giọng nhân vật** (lọc 15 giọng gốc của Flow theo Nam/Nữ, độ trầm, kiểu giọng; **giọng custom** = giọng gốc + prompt cách nói
  theo ngữ cảnh: sếp nam, sếp nữ, nhân viên nữ, nhân viên nam trẻ, tư vấn viên, livestream, MC, kể chuyện…, sửa/thêm/xoá được,
  lưu ở bảng settings khoá `flow.voice_presets`, "Khôi phục mẫu" về bộ mặc định `FLOW_DEFAULT_VOICE_PRESETS`. Nhân vật trong video
  chỉ nói được bằng giọng Flow hoặc avatar "Me"; Google AI Studio có đúng bộ giọng đó nên với khoá AI Studio nghe thử giọng đọc
  câu tiếng Việt kèm cách nói, không tốn credit Flow. Giọng "Chọn" được điền sẵn khi tạo nhân vật: giọng gốc + cách nói vào ô Tính cách).
  Bot đọc bảng giọng qua công cụ MCP **aios** `flow_voice_presets` (kèm cách dùng với `flow_character`, mô tả cảnh, `flow_narrate`).
  Gọi `POST /api/flow/call/<hàm>` (danh sách hàm cho phép: `FLOW_METHODS` trong `packages/shared/src/flow.ts`), xem file qua
  `GET /api/flow/media?path=` (có Range), tải file lên qua `POST /api/flow/upload`.
- **File kết quả**: `data/flow/out/<thư mục>/scene-NN.mp4|jpeg` (đổi bằng `AIOS_FLOW_OUTPUT`). Cổng: `AIOS_FLOW_PORT` (8787).

## Mẫu quy trình

77 mẫu Google Flow chép từ Freedom OS (Video Studio › Thư viện mẫu › Google Flow): bot chạy từng node bằng các công cụ ở
trên theo kế hoạch của `studio_template_get {kind:"flow"}`. Chi tiết: docs/VIDEO-STUDIO.md mục "Mẫu Google Flow".

## Cài một lần

`npm run brain:setup` và `npm run setup` ở thư mục gốc đều cài và build Flow MCP. Để cài riêng hoặc build lại từ mã nguồn đi kèm, chạy:

```bash
npm run flow:setup
```

Agent kiểm tra tệp `vendor/flow-mcp/dist/index.js` sau khi build. Cần Node 22+ và Google Chrome để dùng Flow.
Cài FFmpeg nếu dùng ghép phim hoặc giọng đọc, và whisper.cpp nếu cần chuyển lời nói thành phụ đề.

1. Khởi động AIOS bằng `npm start`. AIOS bật tiến trình Flow và đăng ký MCP `flow` với GenBot.
   Nếu AIOS đã chạy lúc build, dùng **Khởi động lại** và **Đăng ký lại** trong **Video Studio › Flow Studio › Kết nối**.
2. Kiểm tra `GET /api/flow/status` trên AIOS. Tìm `installed: true`, `running: true` và `genbotMcp.registered: true`.
3. Chọn **Kiểm tra** ở tab **Kết nối**. Đăng nhập Google trong cửa sổ Chrome riêng của Flow, rồi mở hoặc tạo một dự án.
   Hồ sơ Chrome, khóa và dữ liệu kết quả được tạo trên máy cài. Thư viện 77 mẫu Flow có bước nhập riêng trong
   [hướng dẫn Video Studio](VIDEO-STUDIO.md).

## Lưu ý

- Máy phải bật, không ngủ, cửa sổ Chrome đó phải mở trong lúc tạo. Không chạy được trên máy chủ không màn hình.
- Tự động hoá giao diện Flow có thể trái điều khoản của Google và hỏng khi Google đổi giao diện. Dùng trên tài khoản của mình.
- Mọi thứ tốn credit (video, sửa clip, nối cảnh) phải được chủ đồng ý; `max_credits` (mặc định 25) bỏ qua cảnh nếu Flow báo giá cao hơn.
- **Không** mở thêm kết nối CDP vào Chrome của Flow (cổng 9333) trong lúc đang tải file: kết nối thứ hai làm hỏng thư mục tải
  của Chrome (xem `vendor/flow-mcp/CLAUDE.md`). Lần test 03/12 một ảnh lỗi bước tải có lẽ vì vậy; `flow_download` lấy lại miễn phí.
- Clip đã tạo mà chưa về máy thì **không tạo lại**: bot dùng `flow_download` để tải lại miễn phí.
- Giọng Google (nghe thử, `flow_narrate` engine gemini) dùng khung prompt đạo diễn (hồ sơ giọng · ghi chú đạo diễn · lời thoại),
  mặc định nhịp video ngắn (bản vá `[AIOS]` trong `vendor/flow-mcp/src/gemini.ts`). Đo 03/12 trên câu mẫu 22 âm tiết: từ ~2 lên
  3,8–4,8 âm tiết/giây; khung tiêu đề không bị đọc thành tiếng.
- Lỡ đóng cửa sổ Chrome của Flow: flow-mcp tự mở lại trang Flow (bản vá `[AIOS]` trong `vendor/flow-mcp/src/chrome.ts`), nhưng
  ở trang chủ: mở lại dự án (hoặc tạo mới ở tab Kết nối) trước khi bot tạo tiếp.
- Khi nâng phiên bản, lấy mã và lockfile từ commit đã chọn của upstream, ghép lại các sửa đổi `[AIOS]` và cập nhật
  `UPSTREAM_COMMIT`. Chạy `npm run flow:setup`, rồi chọn **Khởi động lại** trong tab **Kết nối**.
