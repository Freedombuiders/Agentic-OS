# Bot nhớ và tra được Kho kiến thức

Ngày: 03/12/2026. Người quyết: Hoàng. Học từ Second Brain của Javis OS (MIT, `~/orca/javis-os`):
`server/memory_control.py`, `server/memory_receipt.py`, `server/agent_recall.py`, `docs/en/13-second-brain.md`.

## Vấn đề

1. Bot chỉ nhận kiến thức khi AIOS giao việc (`bots/service.ts` chèn khối Kho kiến thức). Chat thẳng với bot trong GenBot thì
   bot không tra được Kho: MCP `aios` không có công cụ tìm/đọc ghi chú.
2. Không có chỗ nhớ "về bạn": chủ dặn "nhớ giúp: shop nghỉ Chủ nhật" thì không bot nào giữ lại cho lần sau.
3. Không thấy bot vừa nhớ gì, không hoàn tác được, quên rồi bot lại học lại.

## Cách làm

### Bộ nhớ (`apps/server/src/brain/memory.ts`)

- Nằm trong thư mục Kho chính: cài đặt `learn.folder`, chưa chọn thì `chinh`. Thư mục `bo-nho/`.
- Mỗi ký ức một file `bo-nho/<kieu>/<slug>.md`. 4 kiểu (`packages/shared/src/memory.ts`): `ve-ban`, `so-thich`, `doanh-nghiep`,
  `quyet-dinh`. Frontmatter: `loai: bo-nho`, `kieu`, `tieu_de`, `nguon` (owner | bot:<tên>), `tao_luc`, `sua_luc`. Thân = nội dung.
- Mục lục `bo-nho/MEMORY.md` do máy dựng lại sau mỗi thay đổi: nhóm theo kiểu, mỗi ký ức một dòng
  `- [Tiêu đề](kieu/slug.md): nội dung rút gọn`. Trần 6.000 ký tự; vượt trần thì rút dần (mô tả 100 → 60 ký tự → chỉ tiêu đề →
  cuối cùng mới bỏ dòng và ghi "còn N ký ức, gọi bo_nho với q để tìm"). Không bao giờ mất ký ức, chỉ mục lục gọn lại.
- Ghi đi qua `writeNote` (người ghi `system:bo-nho`), nên có chỉ mục, sự kiện, git như mọi ghi chú.
- Từ chối: chữ giống khoá/mật khẩu (`looksLikeSecret`), điều chủ đã bảo quên (dấu vân tay), bot ghi khi chủ tắt "Cho bot ghi nhớ".
- Trùng: cùng nội dung chuẩn hoá thì trả "Đã có sẵn"; cùng slug thì cập nhật file đó.
- Bảng (migration `033_memory.sql`): `memory_events` (mỗi thay đổi: hành động, đường dẫn, tiêu đề, nội dung trước/sau, ai, lúc nào,
  đã hoàn tác) và `memory_forgotten` (dấu vân tay sha256 của chữ chuẩn hoá, không lưu nội dung).
- Hoàn tác một sự kiện: trả file về nội dung trước (hoặc xoá nếu là thêm mới). Chỉ hoàn tác được khi file chưa bị đổi tiếp sau đó.
- Quên: xoá file, lưu dấu vân tay, dựng lại mục lục. Giới hạn ghi rõ trên màn hình: lịch sử git và bản sao lưu cũ vẫn còn chữ cũ.

### Công cụ MCP `aios` cho bot (`apps/server/src/brain/mcp-tools.ts`, gắn vào `mcp/tools.ts` bằng `...BRAIN_TOOLS`)

| Tool | Việc |
|---|---|
| `bo_nho {q?}` | Mục lục bộ nhớ (luôn gọi đầu luồng). Có `q` thì trả các ký ức khớp, đủ nội dung |
| `nho {kieu, noi_dung, tieu_de?, bot?}` | Ghi một ký ức khi chủ dặn "nhớ…" hoặc chốt một quyết định. Trả "Đã nhớ: … (hoàn tác ở AIOS › Brains › Bộ nhớ)" |
| `quen {path? , q?, bot?}` | Quên khi chủ bảo. `q` khớp đúng một ký ức thì quên, nhiều thì trả danh sách để hỏi lại |
| `kien_thuc_tim {q, folderId?, limit?, bot?}` | Tìm trong Kho (FTS). Không ra gì thì ghi "Còn thiếu" (`reportMiss`) |
| `kien_thuc_doc {folderId, path, bot?}` | Đọc một ghi chú, đóng khung dữ liệu không tin cậy, kèm backlink và `hash` |
| `kien_thuc_ghi {folderId, path, noi_dung, hash?, bot}` | Ghi ghi chú. Chỉ bot AIOS biết tên và có quyền ghi thư mục đó; sửa ghi chú có sẵn phải gửi `hash` đã đọc |

`bot` là tên tự khai của bot (giống `content_create`). Nó dùng để ghi "nguồn" và tra quyền thư mục trong `brain_bot_access`
(khớp theo tên hoặc id GenBot trong bảng `bots`). Không khớp: đọc mọi thư mục, không ghi đâu ngoài `nho`.
Đây là rào mềm (mọi bot là của chủ), rào thật là quyền thư mục + chặn `cong-thuc/` + `writeNote` chống thoát thư mục.

Prompt của lượt bot do AIOS giao (`brainBlockForBot`) nạp thêm mục lục bộ nhớ ở đầu khối (lớp luôn nạp, như Javis).

### API `/api/memory` (giao diện)

| Method | Path | Việc |
|---|---|---|
| GET | `/` | `MemoryOverview` |
| POST | `/` | `memoryAddSchema` → `MemorySaveResult` (chủ thêm) |
| PATCH | `/` | `memoryUpdateSchema` → `MemorySaveResult` |
| POST | `/forget` | `{path}` → `MemorySaveResult` |
| POST | `/events/:id/undo` | → `MemorySaveResult` |
| PUT | `/settings` | `{learning}` → `MemoryOverview` |

Lệnh ghi chống CSRF như `/api/connections` (JSON + origin loopback).

### Giao diện: Brains › tab "Bộ nhớ"

Công tắc "Cho bot ghi nhớ mới"; khối "Vừa thay đổi" (biên nhận: Đã nhớ / Đã sửa / Đã quên, ai, lúc nào, nút Hoàn tác);
4 nhóm ký ức (sửa, quên); ô thêm ký ức; xem mục lục bot đang đọc.
