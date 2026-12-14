# @ tham chiếu (gọi thứ đã lưu trong AIOS vào chat bot)

Chủ gõ `@mã` trong chat GenBot để chọn sẵn thứ đã lưu trong AIOS cho một việc, ví dụ:

> Clone video https://www.tiktok.com/… với @bella-a và @[Thiều Vân Anh] ở @cop-xe-suv

Bot gọi `ref_resolve` với nguyên tin nhắn, nhận đúng từng thứ (ảnh đã duyệt, mô tả, cách dùng) rồi làm theo quy trình.
Thứ được @ thắng mặc định trong SOUL/skill của bot (vd bot clone-video mặc định dùng Tony; @ Bella A thì dùng Bella A).

## Cách gõ

| Dạng | Ví dụ | Ghi chú |
|---|---|---|
| `@mã` | `@bella-a` | mã = tên bỏ dấu, chữ thường, nối bằng `-` (`refHandle`) |
| `@[tên]` | `@[Thiều Vân Anh]` | tên có dấu cách/dấu tiếng Việt |
| `@loại/mã` | `@boi-canh/cop-xe-suv` | khi hai loại trùng mã |
| `@[loại: tên]` | `@[nhân vật: Bella B]` | |

- Gõ tiền tố cũng được nếu chỉ khớp một mục (`@cop-xe` → "Cốp xe SUV, bãi đỗ tuyết"). Trùng nhiều mục thì bot hỏi lại.
- Không bắt email (`a@b.com`) và `@` trong đường link (`tiktok.com/@kenh`).
- Nút **"Chép @mã"** trên thẻ nhân vật (menu "…") và thẻ bối cảnh (nút @) chép sẵn mã đúng.

## Loại hiện có

| Loại (`kind`) | Tên khác | Nguồn | `data` trả cho bot |
|---|---|---|---|
| `nhan-vat` | cast, character, nv, avatar | Video Studio › Characters | như `cast_list` (ảnh, bộ ảnh đã duyệt, giọng, Flow project) |
| `boi-canh` | location, loc, bc, canh, noi | Video Studio › Locations | như `location_list` (ảnh 9:16/16:9 đã duyệt, ánh sáng, màu) |
| `san-pham` | product, sp, hang, mon | Kho kiến thức › Sản phẩm (Brain) | tên, giá, mô tả, link mua, ảnh thật (tối đa 12, ảnh bìa trước) |

## Thêm một loại mới (sản phẩm, giọng, mẫu video…)

1. Viết `apps/server/src/refs/providers/<loai>.ts` xuất một `RefProvider`:
   `kind` (không dấu), `label`, `aliases`, `list(ctx)` → `{id, name, summary, thumbUrl, search?}[]`,
   `detail(ctx, id)` → dữ liệu đầy đủ cho bot, `howTo` → bot làm gì với loại này.
2. Thêm vào `REF_PROVIDERS` trong `apps/server/src/refs/registry.ts`.
3. (Tuỳ) thêm nút "Chép @mã" ở màn của loại đó (`copyMention` trong `cast-tab.tsx`).

Không phải sửa công cụ MCP, lời dặn MCP hay SOUL bot: bot đọc `howTo` của từng thứ trong kết quả `ref_resolve`.

## Mã

- `packages/shared/src/refs.ts`: `refHandle`, `parseMentions`, kiểu `RefItem`.
- `apps/server/src/refs/registry.ts`: bảng nguồn, `searchRefs`, `resolveRefs`, luật `REF_RULE`.
- `apps/server/src/refs/tools.ts`: công cụ MCP `ref_resolve`, `ref_search`. Luật chung nằm trong `INSTRUCTIONS` của MCP "aios" (`mcp/protocol.ts`), mọi bot nối MCP đều đọc.
- `apps/server/src/refs/routes.ts`: `GET /api/refs?q=&kinds=&limit=` (ô gợi ý @), `POST /api/refs/resolve {text}`,
  `POST /api/refs/bots/:botId/soul` (chèn khối dưới vào SOUL bot, chỉ quản trị).
- `apps/server/src/refs/soul.ts`: khối SOUL `aios:begin refs`.
- Test: `apps/server/src/refs/refs.test.ts`.

## Khối SOUL cho bot có nhân vật mặc định

Bot có luật mặc định cứng trong SOUL (vd clone-video: "Nhân vật Tony hiện suốt video") nên có thêm khối dưới, để
luật mặc định không thắng chữ @. AIOS chỉ thay đúng khối giữa hai dấu `aios:begin/end refs`, phần chủ viết giữ nguyên.

GenBot chỉ cho sửa SOUL từ app desktop hoặc thiết bị đã ghép đôi: `POST /api/refs/bots/:botId/soul` từ server AIOS
nhận 403. Khi đó dán khối này vào cuối SOUL của bot trong app GenBot:

```markdown
<!-- aios:begin refs -->
<!-- aios-refs-version: 1 -->
## Chủ gọi thứ đã lưu bằng @ (nhân vật, bối cảnh, …)

Tin nhắn có @ (vd "@bella-a", "@[Thiều Vân Anh]", "@boi-canh/cop-xe-suv") là anh Hoàng chọn sẵn thứ đã lưu trong AIOS cho việc này.
1. Gọi `mcp__aios__ref_resolve` với nguyên tin nhắn TRƯỚC khi lên kế hoạch.
2. Thứ được @ THẮNG mọi mặc định trong SOUL và skill: @ nhân vật nào thì video dùng đúng (các) nhân vật đó thay cho nhân vật
   mặc định (kể cả "nhân vật Tony hiện suốt video" và asset:Tony Hoang); @ hai nhân vật thì cả hai cùng xuất hiện theo vai trong
   video mẫu. Không có @ nhân vật thì giữ mặc định như cũ.
3. Làm theo `howTo` của từng thứ: nhân vật thì mỗi cảnh gọi `mcp__aios__cast_refs` lấy ảnh tham chiếu đã duyệt + refsLine
   (không tả lại khuôn mặt), giọng theo voiceBlock của nhân vật; chấm ảnh/khung đầu bằng `mcp__aios__cast_judge`.
4. @ nằm trong `unresolved` thì hỏi lại anh (đưa candidates), không tự đoán. Anh nói tên mà không có @ thì tra `mcp__aios__ref_search`.
<!-- aios:end refs -->
```
