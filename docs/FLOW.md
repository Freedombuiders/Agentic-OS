# Google Flow trong AIOS (flow-mcp)

Ngày: 03/12/2026. Người quyết: Hoàng.

## Để làm gì

Bot GenBot (và chủ, qua tab **Video Studio › Flow Studio**) tạo ảnh và video bằng **credit của gói Google Flow**
(flow.google.com), không phải API Veo trả theo lượt. Ảnh (Nano Banana) không tốn credit; video Omni 1.2 Flash 720p khoảng
3 credit/giây đến 10 giây.

## Cách chạy

Mã gốc: [GTAI-1/flow-mcp](https://github.com/GTAI-1/flow-mcp) (ISC theo package.json), đặt ở `vendor/flow-mcp`, commit ghi
trong `vendor/flow-mcp/UPSTREAM_COMMIT`. **Không** gọi API Google: nó mở một cửa sổ Chrome riêng (hồ sơ
`~/.flow-mcp/chrome-profile`, tách khỏi Chrome thường ngày) và bấm nút thật của Flow qua Chrome DevTools Protocol
(Playwright), nghỉ ngẫu nhiên 25–70 giây giữa hai lần tạo.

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

```bash
cd vendor/flow-mcp && npm install && npm run build
```

Cần Node 22+, Google Chrome; FFmpeg (ghép phim, giọng đọc) và whisper.cpp (`brew install whisper-cpp`, phụ đề) nếu dùng
các phần đó. Rồi vào **Video Studio › Flow Studio › Kết nối › Kiểm tra**: cửa sổ Chrome của Flow mở ra, **đăng nhập Google bằng
tay** (công cụ không bao giờ gõ mật khẩu), mở hoặc tạo một dự án Flow, để nguyên cửa sổ đó.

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
- Mọi lệnh tự bấm trang Flow (`flow_character`, `flow_character_edit`, `flow_characters`, `flow_assets`, `flow_download`,
  `flow_trash`, `flow_new_project`) và từng việc trong hàng đợi chạy **lần lượt** qua một khoá (bản vá `[AIOS]` trong
  `vendor/flow-mcp/src/core.ts`, 04/12): trước đó bot gọi 2 `flow_character` song song thì lần 2 hỏng ("left-hand menu is not
  showing", `waitForURL` timeout). Gọi trong lúc đang tạo video thì chờ việc đó xong chứ không báo lỗi BUSY nữa.
- `flow_character` kiểm tên giọng trước khi vẽ (sai tên thì không tạo gì); trước đây sai tên giọng làm mất nhân vật vì chưa bấm
  "Done". Giọng của Flow: Achernar, Achird, Algenib, Algieba, Alnilam, Aoede, Autonoe, Callirrhoe, Charon, Despina, Enceladus,
  Erinome, Fenrir, Gacrux, Iapetus (Leda, Kore, Puck… chỉ có ở AI Studio). `flow_character_edit` nhận thêm `voice` để gán/đổi
  giọng cho nhân vật có sẵn (bản vá `[AIOS]` trong `vendor/flow-mcp/src/flow.ts`, hàm `pickVoice`).
- Menu trái không hiện khi Flow đang ở trang con (`/character/<id>`, `/edit/<id>`): flow-mcp quay về trang dự án rồi bấm lại.
- **Giọng custom cho nhân vật** (04/12): `flow_character` / `flow_character_edit` nhận `voice_style` (mô tả cách nói, tiếng
  Anh), `voice_sample` (câu nghe thử ≤120 ký tự). Flow tạo giọng mới từ giọng gốc `voice` qua "Customize performance" →
  "Save new voice" → "Add to character", miễn phí, lưu trong danh sách giọng của dự án. Flow luôn đặt tên "<Giọng gốc> custom"
  (bỏ qua `voice_name` gõ vào); công cụ trả về tên thật đã lưu. Tên giọng gốc không còn khớp nhầm giọng custom ("Achernar" ≠
  "Achernar custom").
- `flow_download` nhận `project` là đường dẫn tuyệt đối (như `flow_generate` trả về) mà không tạo thư mục `_Users_…` nữa.
- Tab Flow bị đóng giữa chừng (04/12, 2 lần, nhiều khả năng do đóng tay): việc báo "Target page, context or browser has been
  closed" dù clip đã dựng xong trên Flow. Không tạo lại: mở lại dự án rồi `flow_download` tên cảnh.
- Cập nhật flow-mcp: `git pull` trong `vendor/flow-mcp` (giữ các chỗ `[AIOS]`), `npm install && npm run build`, ghi commit vào `UPSTREAM_COMMIT`,
  rồi Cài đặt › Google Flow › Khởi động lại.
