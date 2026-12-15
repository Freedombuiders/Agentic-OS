# Chăm sóc khách hàng trên Founder-Agentic-OS

## Chọn kênh và agent

| Tình huống | Kết nối | Cấu hình |
|---|---|---|
| Fanpage Facebook | Page Facebook trên Pancake | Nối bằng token page, chọn GenBot hoặc agent SDK theo page |
| Zalo cá nhân | Phiên Zalo hiện có | Chọn agent cho tin riêng. Nhóm vẫn dùng GenBot được phân công |
| Zalo OA | Cầu OA trực tiếp của Founder hoặc page OA trên Pancake | Chọn một đường nhận tin cho mỗi OA để tránh trả lời hai lần |

GenBot là mặc định. Agent Vercel AI SDK chạy cục bộ trong `apps/care-agent`. Có thể đặt từ khoá chuyển ca khó sang GenBot trong 24 giờ, hoặc giao cho nhân viên. Mỗi agent có hồ sơ, tài liệu, lịch sử chạy và quyền trên các page được giao. Khoá cũ `AIOS_AGENT_API_KEY` có quyền toàn hộp thư, nên ưu tiên tạo agent riêng qua giao diện.

## Khởi chạy

1. Giữ nguyên `AIOS_ENCRYPTION_KEY` của hệ thống để đọc được token đã lưu. Sao lưu SQLite trước khi nâng cấp môi trường có dữ liệu thật. Server tự áp dụng migration khi mở DB.
2. Nếu dùng SDK, đặt `ANTHROPIC_API_KEY` hoặc `OPENROUTER_API_KEY` trong `.env` ở gốc. Chọn model có quyền sử dụng bằng `CARE_AGENT_MODELS=anthropic:<model-id>` hoặc `openrouter:<provider>/<model-id>`. Chức năng đọc ảnh cần khoá Anthropic. Khi bật AI, nội dung hội thoại cần cho việc trả lời có thể được gửi đến nhà cung cấp đã chọn.
3. Chạy `npm run dev` cho web, server và runner. Sau `npm run build`, chạy `npm start` để mở cả server và runner. Nếu chỉ dùng GenBot, có thể chạy riêng `npm run start:server`. Server mặc định ở 127.0.0.1 cổng 4580, runner ở 127.0.0.1 cổng 8889. Đặt `AIOS_PORT` và `CARE_AGENT_PORT` trước khi tạo agent nếu cần đổi cổng.
4. Mở **Chăm sóc khách hàng → Tài khoản → Page Pancake**. Nối page thử nghiệm. Bot page mới mặc định tắt. Khi kết nối nhiều page bằng token tài khoản, có thể dùng chế độ chỉ đọc. Kiểm tra lịch sử và thẻ. Không cần webhook nếu chấp nhận quét mỗi hai phút.
5. Trong **Bot & phân công**, chọn GenBot đã liên kết hoặc tạo agent có sẵn, thêm chính sách và tài liệu của shop, gán page và chọn **Soạn nháp**. Kiểm tra trạng thái runner, thử giả lập và gửi một tin từ tài khoản thử nghiệm. Xác nhận có đúng một nháp, chưa gửi cho khách. Khi đã kiểm tra nội dung, bật quyền gửi của page và chọn tự trả lời nếu cần.
6. Để dừng, tắt bot trên page. Muốn chặn cả thao tác ghi lên Pancake, tắt quyền gửi của page.

## Dữ liệu và mã nguồn

Bản SQLite của Lenxy tại `6a436cf` cung cấp giao tiếp với ZaloManager. Các tính năng mới hơn lấy từ cây mã `7437332`. Server dùng `better-sqlite3` với giao dịch đồng bộ, JSON qua `json_each`, cờ số nguyên và khoá tự tăng của SQLite. Runner chỉ gọi API và không mở file DB.

- `047_pancake.sql` thêm kênh vào tài khoản và bảng page. `048_care_agents.sql` bổ sung thẻ, mẫu, người phụ trách, POS, phân công, hồ sơ, lượt chạy và ghi chú ảnh. Giá trị cũ `draft` tiếp tục có nghĩa là bật tự trả lời, `observe` là tắt, `suggest` là nháp chờ duyệt.
- Tin vào đi từ `pancake/service.ts` hoặc Zalo qua `care/ingest.ts`, rồi `care/bot.ts` chọn agent. Tin ra qua `care/outbox.ts` và `zalo/manager.ts`. Page Pancake có mã `pk:`, OA trực tiếp dùng `oa:`.
- Lịch sử, token và tài khoản thật của Lenxy không được sao chép. Đồng bộ lần đầu theo giới hạn của [dịch vụ Pancake](PANCAKE.md). Xem [API và cách phân quyền agent](CARE-AGENT-API.md).
- Chỉ công khai đường webhook Pancake nếu cần. Runner và đường cấp khoá `/api/hooks/runner/agents` dùng nội bộ máy chủ.

## Kiểm thử cục bộ

```sh
npm run typecheck
npm run build
npm test -w @aios/server -- src/care src/pancake src/mcp src/zalo src/auth
npm test -w @aios/care-agent
```

Các bài kiểm thử dùng SQLite tạm và mô phỏng kênh gửi. Cần thử riêng bằng page và model của shop trước khi cho phép trả lời khách thật.

## Thử agent Vercel AI SDK bằng dữ liệu của từng shop

- Để giới hạn khoá mô hình trong runner CSKH, đặt `ANTHROPIC_API_KEY` trong `data/.care-agent.env`, cấp quyền đọc ghi riêng cho chủ file (`chmod 600`) rồi khởi động lại runner. Biến môi trường đã có của tiến trình được ưu tiên.
- Trong **Bot & phân công**, chọn **Thêm agent**, nhập **System prompt** và thêm **Tài liệu**. Nút **Giả lập** trên thẻ mở đúng agent. Có thể thử trước khi gán fanpage. Mỗi lượt gọi mô hình có thể phát sinh phí.
- Nếu dùng dữ liệu cục bộ, đặt `catalog_clean.json` và `quick_replies.md` vào `data/care-agent/agents/<id-agent>/`. ID nằm trong tham số `agent` của đường dẫn giả lập. Khởi động lại runner khi thay file. Giá và tồn kho trong danh mục là dữ liệu tại thời điểm xuất. Agent ưu tiên tra Pancake POS khi đã kết nối. Nếu POS lỗi, agent có thể tham khảo danh mục cục bộ và phải kiểm tra lại giá, tồn trước khi cam kết.
- Trong **Bot & phân công**, chọn tên agent rồi mở **Cài đặt → Quyền POS** để chọn shop và quyền cho từng fanpage được giao. Với GenBot, chỉnh ở **Phân công → Cửa hàng POS**. Mặc định chỉ cho đọc sản phẩm, giá và tồn kho. Quyền mở rộng cho phép đọc thêm hồ sơ khách, đơn và thanh toán theo hội thoại. Chọn **Không nối** để thu hồi quyền. Giới hạn áp dụng tại máy chủ Founder cho cả hai loại bot. Token tài khoản Pancake vẫn giữ phạm vi gốc.
- Ở danh sách fanpage, chọn **Phân công**, chọn GenBot hoặc Vercel AI SDK, chọn bot và chế độ trả lời rồi lưu. Quyền gửi tin của page được quản lý riêng.
