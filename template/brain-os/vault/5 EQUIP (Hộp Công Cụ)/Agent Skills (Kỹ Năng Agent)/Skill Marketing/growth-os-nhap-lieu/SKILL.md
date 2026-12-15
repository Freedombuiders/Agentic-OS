---
name: growth-os-nhap-lieu
description: Nhập và cập nhật dữ liệu khách hàng vào plugin Obsidian "10X Tony Business Growth OS" (WHO 10X Engine, id tony-who10x-engine) bằng cách chat trong Claude Code — Hoàng dán lời kể (Wispr Flow), link website / Facebook / bài báo, file hợp đồng, thư mục bài Facebook đã tải, hoặc danh sách thành viên; AI tra cứu, đề xuất bảng "ô → giá trị → nguồn", Hoàng duyệt rồi AI ghi thẳng vào plugin (đúng mã 10X-…, nhật ký, định dạng file). Dùng khi Hoàng nói "thêm khách", "điền giúp hồ sơ", "nghiên cứu anh/chị này rồi điền", "thêm hợp đồng", "bổ sung vào Bước 0 / Bước 1", "nhập danh sách thành viên Freedom Builders", "tôi đang mở màn hình nào", hoặc dán thông tin một người kèm ý muốn lưu vào hệ thống.
---

# Nhập liệu cho 10X Tony Business Growth OS

Plugin lưu mỗi bản ghi thành một file `.md` trong `95 BUSINESS/10X Tony Business Growth OS/` (khối JSON `kwho-data` cuối file là nguồn chuẩn). **Không sửa file tay** — luôn ghi qua engine của plugin bằng `scripts/th.py`, để mã `10X-…`, nhật ký `_System/Audit` và bảng đọc nhanh tự đúng.

**Mục tiêu của hệ thống (Hoàng chốt 26/11/2026): lưu trữ thông tin khách hàng.** Tài chính chỉ cần giá trị hợp đồng và đã thu hay chưa; lịch thanh toán, chi phí phân bổ chi tiết để dành cho lúc làm ERP/CRM thật.

## Công cụ

Obsidian phải đang mở vault `tony-brain`. Đường dẫn script: `.claude/skills/growth-os-nhap-lieu/scripts/th.py` (chạy bằng `python3 -I`).

| Lệnh | Làm gì |
|---|---|
| `th.py screen` | Hoàng đang mở màn hình nào, bản ghi nào, form Ghi nhanh có chữ chưa lưu không |
| `th.py schema <kind>` | Danh sách ô của form: mục ¦ key ¦ nhãn ¦ kiểu ¦ lựa chọn |
| `th.py list <kind>` / `get <kind> <id>` | Xem bản ghi (get chỉ in ô có giá trị) |
| `th.py patch <kind> <id> <file.json>` | Ghi các ô; in `khongKhop` nếu ô nào không nhận |
| `th.py create <kind> <file.json>` | Tạo bản ghi mới, in mã |

`kind`: `customer` (Bước 1 khách hàng) · `contract` (hợp đồng) · `researchProfile` (Bước 0 Market Research) · `lead` · `offer` · `content` · `channel` · `experiment`. Danh sách ô đọc qua `globalThis.__TH10X` — biến này do bản dựng plugin của Tony thêm vào; nếu `schema` trả rỗng thì plugin đã bị thay bằng bản khác.

Viết JSON vào file trong scratchpad rồi truyền đường dẫn — đừng nhồi tiếng Việt vào dòng lệnh.

## Quy trình

1. `th.py screen` → biết Hoàng đang ở đâu; `get` bản ghi để không ghi đè cái Hoàng vừa gõ.
2. `th.py schema <kind>` → khớp thông tin vào đúng `key`.
3. Thu thập: lời kể Hoàng dán · link Hoàng đưa (đọc bằng `defuddle`) · tìm thêm trên web (WebSearch, ưu tiên báo chí, trang công ty, TopCV, Facebook công khai) · file Word/PDF (`textutil -convert txt`) · thư mục bài Facebook đã tải (`_danh-sach.csv`).
4. **Đề xuất trước, chưa ghi**: bảng `Ô | Giá trị | Lấy từ`, tách riêng "cần anh xác nhận" (kèm a/b/c) và "bỏ trống vì không có nguồn". Ghi nguồn + ngày cho mọi ý từ mạng.
5. Hoàng duyệt ("ok", "1a 2b…") → `patch` / `create` → kiểm `khongKhop` rỗng → báo ngắn đã ghi gì.

## Luật ghi

- **Không bịa.** Không có nguồn → để trống. **Ô trống ≠ 0.** Suy luận thì ghi rõ "suy từ…"; năm sinh ước đoán thì tick `ageEstimated`.
- Cẩn thận **trùng tên** (người cùng tên trong tin hình sự…) — chỉ lấy khi khớp công ty / thương hiệu.
- Số liệu từ bài PR, trang cá nhân → ghi "chưa kiểm chứng độc lập". Thông tin lấy từ mạng ≠ lời khách nói với Tony.
- Kiểu ô: `choice` = một chuỗi đúng lựa chọn (hoặc chữ tự do) · `multichoice` = nối bằng `" + "` · `select` = dùng **value** (vd `quyet-dinh`), không dùng nhãn · `money`/`int`/`number` = số (VND đầy đủ, `100000000`) · `date` = `YYYY-MM-DD` · `bool` = true/false · `files` = mảng đường dẫn trong vault.
- Ô văn bản dài đã có nội dung → **nối thêm**, không ghi đè; thêm khối mới lên đầu Ghi chú kèm ngày.
- Ảnh: tải về → `sips -Z 1600` → lưu vào `95 BUSINESS/10X Tony Business Growth OS/Attachments/<mã>/gia-chu-<ngày>-<mô-tả>.jpg` → ghi mảng đường dẫn vào `ownerPhotos` (khách, tối đa 2) / `quickShots` (Bước 0). Ghi chú "ảnh công khai, chưa xin phép" nếu đúng vậy.
- Hợp đồng: `serviceType` (chương trình) · `sellerEntity` (công ty ký: **Rocket Global Technology** hoặc **Freedom Builders**) · `signedDesignFee` = giá trị · `amountDue` = `amountCollected` = giá trị khi Hoàng nói đã thu đủ · tóm tắt điều khoản vào `notes`. Cập nhật luôn `contractStatus` tóm tắt ở hồ sơ khách cho khớp.
- **Trước khi nạp lại plugin** (`obsidian plugin:reload id=tony-who10x-engine`): `th.py screen` — `unsavedQuick` phải rỗng, nếu không nhờ Hoàng bấm lưu trước.
- Người cùng ngành / đối thủ (vd Nguyễn Tùng Giang): bỏ tick "Phù hợp làm Khách hàng", ghi lý do.
- **Mảng bên trong hồ sơ Bước 0** (không có trong `schema`, xem mẫu ở `references/mang-buoc-0.md`): `milestones` (Các mốc chính) · `storyLinks` (Link chứng minh câu chuyện) · `storyShots` (ảnh minh chứng) · **`contents` (Content nổi bật họ hay chia sẻ — chỗ lưu bài Facebook hay)** · `quotes` (câu nói ngắn, đúng nguyên văn từng chữ) · `needs` (Việc · Đau · Sướng) · `socials` · `houses` (Hành trình tăng trưởng — dự án họ đã làm) · `signals`. Sửa mảng có sẵn thì **gộp** vào phần tử cũ (`{...cu,...moi}`), không thay mới.
- Trong mảng cũng có ô chọn: `socials[].activity` = `hang-ngay` / `hang-tuan` / `it` · `contents[].topics` = chip nối `" + "` (Gia đình · Con cái · Báo hiếu · Kinh doanh · Đầu tư / bất động sản · Phát triển bản thân · Sức khoẻ · Tâm linh / thiền · Du lịch · Công nghệ / AI · Quản trị doanh nghiệp · Cộng đồng / thiện nguyện) · `quotes[].kind` = `ho-tu-noi` / `minh-quan-sat` / `minh-suy-doan` · `houses[].builder` = `tu-lam` / `don-vi-khac` / `kisato` (= Tony Hoang) / `khong-ro`. Ghi xong luôn chụp màn hình kiểm (`obsidian dev:screenshot`) — chữ sai kiểu sẽ không hiện.
- Thư mục bài Facebook đã tải → chép vào `_ASSETS/Others/Facebook — <Tên> — 30 ngày (<từ> → <đến>)/`, chọn 10–12 bài nổi bật vào `contents` (ảnh từ thư mục bài vào `shots`), cột mốc vào `milestones`, câu đắt vào `quotes`.

## Nhập hàng loạt (vd 30+ thành viên Freedom Builders)

Hoàng đưa danh sách (tên + link Facebook/website + ghi chú, dạng bảng hoặc dán lời) → AI lập bảng đề xuất cho cả danh sách, đánh dấu ai cần tra thêm → Hoàng duyệt theo lô → `create` từng người (khách thật đã mua → `customer`; người đang tìm hiểu → `researchProfile`). Không tra web cho cả danh sách khi Hoàng chưa bảo — mỗi người tra tốn thời gian.