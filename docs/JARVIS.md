# Jarvis: trợ lý gọi thoại realtime

Ngày: 03/12/2026. Người quyết: Hoàng (bot mới riêng; hỗ trợ cả Gemini Live và OpenAI GPT-Live, có chỗ nhập key).

## Vì sao làm thế này

Freedom OS (mac mini) có Jarvis tự dựng: Pipecat + Gemini Live, khoảng 2.300 dòng Python, một tiến trình riêng ở cổng 7871,
công cụ đọc số liệu, mở trang, giao việc có cổng xác nhận. Code đó dựa trên ClaudeClaw nên AIOS chỉ học ý tưởng.

GenBot đã có sẵn **Live call**: nói tự nhiên, ngắt lời được, bot vẫn làm việc bằng công cụ, hỏi duyệt ngay trong cuộc gọi,
chạy trên desktop, trình duyệt, iPhone, Android, có cả gọi nhóm. Nên AIOS không dựng server giọng nói. Jarvis là một bot GenBot;
AIOS lo phần dữ liệu, công cụ và hình ảnh.

```
Anh Hoàng ──(giọng nói)──► GenBot Live call (Gemini Live / GPT-Live)
                              │  bot "Jarvis" (Sonnet 5.5, SOUL khối aios:begin jarvis)
                              ▼
                    MCP "aios" (http://127.0.0.1:4480/api/mcp)
                      jarvis_brief / jarvis_care / jarvis_sales / jarvis_content / jarvis_tasks
                      jarvis_bots / jarvis_delegate (giao việc, phải được anh đồng ý)
                      ui_open_page / ui_read_screen
                              │ mỗi lần gọi công cụ → sự kiện
                              ▼
                    AIOS server: bus sự kiện ─SSE /api/jarvis/events─► AIOS web
                                                                        quả cầu Jarvis đổi trạng thái,
                                                                        bảng hoạt động, tự chuyển trang
```

## Thành phần

| Phần | Ở đâu | Việc |
|---|---|---|
| Hợp đồng dữ liệu | `packages/shared/src/jarvis.ts` | Kiểu trạng thái, sự kiện, tóm tắt, danh sách trang được mở, giọng |
| SOUL | `apps/server/src/jarvis/soul.ts` | Cách nói, mở đầu cuộc gọi, công cụ, quy tắc giao việc |
| GenBot | `apps/server/src/jarvis/genbot.ts` | Tạo bot Jarvis, ghi SOUL, nhập key, đổi nhà cung cấp/giọng, đọc cuộc gọi đang chạy |
| Số liệu | `apps/server/src/jarvis/brief.ts` | Tóm tắt đọc thành lời từ Zalo, CRM, Kho nội dung, việc bot, Video Studio |
| Công cụ MCP | `apps/server/src/jarvis/tools.ts` | Ghép vào MCP `aios`, mỗi lần gọi phát sự kiện `tool` |
| API | `/api/jarvis/*` | `status`, `setup`, `live`, `brief`, `screen`, `events` (SSE) |
| Giao diện | `apps/web/src/features/jarvis/` | Trang `/jarvis` (HUD + quả cầu), khung gọi giữ nguyên khi chuyển trang, cài đặt |

## API GenBot đã kiểm (03/12, GenBot 1.0.5, loopback)

- Key OpenAI Live: `PUT /api/config {live:{key}}` (rỗng = xoá). GenBot không kiểm key lúc lưu.
- Key Gemini (Live dùng chung key giọng Gemini): `PUT /api/config {tts:{geminiKey}}`. GenBot kiểm key ngay, sai thì trả `error`.
- Nhà cung cấp/giọng: `PATCH /api/live/settings {provider, voice | geminiVoice}`.
- Trạng thái: `GET /api/config` → `live`, `savedKeys.openaiLiveKey`, `savedKeys.geminiTtsKey` (chỉ có `configured`, `last4`).
- Cuộc gọi đang chạy: `GET /api/live/call` → `{call: null | {...}}`.
- Tạo bot: `POST /api/bots`. Ghi SOUL: `PATCH /api/bots/:id {soul}` (`/soul/apply-file` chỉ áp bản SOUL.md đã sửa trên đĩa, gọi khi không có thay đổi sẽ báo lỗi).
- Bot Jarvis đã tạo 03/12: `e3b7f8c0-6a28-4173-9680-b0e121d154d1` (Sonnet 5.5), id lưu ở settings `jarvis.genbot_bot_id`.
- Không có header nào chặn micro trong iframe; khung nhúng cần `allow="microphone; autoplay"`.

Key đi thẳng sang GenBot, AIOS không lưu và không ghi log.

## Quy tắc an toàn

- `jarvis_delegate` chỉ chạy khi anh nói rõ đồng ý (SOUL bắt đọc lại rồi hỏi). GenBot còn có lớp duyệt riêng trong cuộc gọi.
- Jarvis không gửi tin cho khách, không đăng bài, không xoá dữ liệu.
- `ui_open_page` chỉ mở trang trong `JARVIS_PAGES`.

## Việc tiếp theo có thể làm

- Thêm tham số kiểu `?call=live` vào GenBot (repo rocket-ai-global/genbot) để bấm "Gọi Jarvis" là vào cuộc gọi luôn.
- Sau cuộc gọi, lưu tóm tắt vào Kho kiến thức (nhật ký Jarvis), như Freedom OS ghi lại từng lượt nói.
- Bản tin sáng: Jarvis tự gọi `jarvis_brief` lúc 8 giờ và gửi voice note.

## Thanh Jarvis bên phải (03/12, theo yêu cầu chủ, kiểu bảng AI chat của Whop)

- Mở bằng quả cầu ở góc dưới bên phải hoặc nút "Jarvis" trên thanh đầu trang. Trên máy tính thanh đẩy nội dung sang trái (rộng 420px, nút mở rộng lên tối đa 820px); trên điện thoại phủ toàn màn hình.
- Hai chế độ: **Chat** (khung GenBot của bot CEO, mặc định bot có tên chứa "CEO", đổi ở Cài đặt › "Tab Chat nói chuyện với", lưu ở settings `jarvis.ceo_bot_id`) và **Gọi điện** (quả cầu + phụ đề + khung GenBot của bot Jarvis, có nút gọi Live).
- Mỗi khung chỉ tải lần đầu được xem rồi giữ nguyên khi đóng thanh hay chuyển trang, nên cuộc gọi không rớt.
- Phụ đề: `GET /api/jarvis/transcript?thread=&since=` đọc luồng chat GenBot của cuộc gọi (lời anh nói, chữ bot trả lời, và các câu giọng nói đã đọc khi cúp máy).
- Mở thẳng chat một bot trong GenBot dùng `?genbot-bot=<id>` (GenBot bỏ qua `?bot=`; `genbot-page` chỉ nhận `chat`, `bot-api`, không có trang gọi điện).

## Tab Call kiểu "màn hình cuộc gọi" (03/12, chủ chọn hướng A)

- `apps/web/src/features/jarvis/jarvis-call-screen.tsx`: nền tối, quả cầu lớn, trạng thái + đồng hồ, dòng công cụ đang chạy (vàng), phụ đề (YOU / JARVIS), nút Gọi / Tắt mic / Kết thúc / Chat. Ngăn kéo "GenBot chat" chứa khung chat Jarvis (lịch sử, gõ chữ, gọi Gemini Live).
- AIOS tự gọi bằng nút của mình: `use-live-call.ts` tạo WebRTC (micro + loa, kênh `oai-events` cho phụ đề `session.output_transcript.delta` / `session.input_transcript.delta`), gửi lời mời qua `POST /api/jarvis/call/start {sdp}` → AIOS server → GenBot `POST /api/live/session {botId, threadId (luồng chính của bot), sdp, client:"web"}` → `{call.callId, transport.sdp}`. Kết thúc: `POST /api/jarvis/call/end {callId}` → GenBot `/api/live/call/end`. GenBot tự lo phần bot (kênh sideband), trình duyệt chỉ âm thanh + phụ đề.
- Quả cầu gợn theo giọng Jarvis thật (đo trên luồng âm thanh nhận về), chuyển "Đang nghe / Đang nói / Đang xử lý" theo âm lượng và sự kiện công cụ.
- Chỉ OpenAI / Azure / endpoint riêng (WebRTC). Gemini Live, Fish, ElevenLabs: server trả `fallback: true`, giao diện mở ngăn chat GenBot để gọi ở đó.
