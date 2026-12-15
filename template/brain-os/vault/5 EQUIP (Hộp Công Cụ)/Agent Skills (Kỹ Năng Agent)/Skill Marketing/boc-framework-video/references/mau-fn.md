# Mẫu note FN cho một video

Tên file: `10 CAPTURE/04 Web Clips/FN — <Tác giả> — <chủ đề> (<cấu trúc ngắn>) — YYYY-MM-DD.md`. Video không phải web clip (ghi âm của Hoàng, cuộc họp…) thì đổi thư mục theo `source_type` (LUAT 5.2). Mẫu gốc của vault: `98 TEMPLATES/Template - Capture (10X).md`; ví dụ đã làm thật: `FN — Alex Hormozi — Từ 0 đô lên 1 triệu đô (3 cấp · 12 bước) — 2026-10-23`.

```markdown
---
layer: 10
type: capture
source_type: web-clip
capture_level: L2
status: inbox
ai_processing: processed
review: pending
route:
loi_ra:
source: "<link gốc, hoặc: Reels (tải qua FSave.com) — Media ID … — chưa có link gốc>"
author: "[[<Tác giả>]]"
dimension:
  - "<chiều bánh xe, lấy theo PB liên quan — ví dụ 04 Sự nghiệp, 15 Thu nhập thụ động>"
created: YYYY-MM-DD
tags:
  - capture
  - web-clip
  - <reel / youtube…>
  - <slug-tác-giả>
---

# FN — <Tác giả> — <chủ đề> (<cấu trúc ngắn>) — YYYY-MM-DD

> [!info] <Loại> <độ dài> · <ngôn ngữ> · bài đăng *"<tiêu đề gốc>"*
> <Một câu tả hình thức video>. AI đã tách lời nói (whisper) và chụp lại các khung hình. **Hoàng chưa duyệt.**
>
> 🗺️ Bản đồ trực quan: [[<dau_ra>.canvas]] · 📄 Bản đọc để copy-paste: [[<dau_ra>]]

![[<tên file video>]]

## Nội dung

### Một câu
<Ý chính của cả video + cấu trúc lớn, một đoạn ngắn.>

### <Từng phần / cấp> …
<Từng framework theo thứ tự nói: tên gốc + nghĩa tiếng Việt, nhúng ảnh ![[ảnh|220]] ngay cạnh. Bản đầy đủ nằm ở file .md — ở đây giữ gọn.>

### Nguyên văn lời nói
> Tách tự động bằng whisper (large-v3-turbo), giữ đúng chữ máy nghe, **chưa sửa**. Chỗ máy nghe sai ghi ở mục *AI Processing*.

<dán nguyên loi/loi-dong.md>

## Vì sao tôi lưu?
- Lời Hoàng khi gửi (nguyên văn): *"<…>"*
- *(Hoàng bổ sung: video này chạm đúng điều gì của mình?)*

## Ngữ cảnh
- **Thời gian:** <lấy bằng lệnh `date`>.
- **Tình huống:** <Hoàng gửi gì, nhờ làm gì — đường dẫn tệp gốc>.

## AI Processing
- **Phân loại:** `web-clip` · <vì sao để ở 10 — LUAT 5.8 nếu là clip ngắn>.
- **Tệp đi kèm:** video ở `_ASSETS/Videos/…/` · N khung hình ở `_ASSETS/Images/…/`.
- **Máy nghe sai (đối chiếu chữ trên hình):** <…>
- **Đọc kỹ** *(AI nhận xét, không phải ý tác giả)*: <video là mục lục hay hướng dẫn · truy về sách / nguồn gốc có trong vault (tìm được gì, không tìm được gì) · video có phải phễu bán hàng không · link chết phát hiện được (chỉ báo, không sửa)>
- **Vấn đề có thể phục vụ** (`serves:` — gợi ý, Hoàng chọn): [[PB — …]] — <vì sao>
- **Trùng lặp:** <đã tra gì, thấy gì>
- **Đề xuất lối ra** (Hoàng chọn 1, AI ghi vào `route:`):
  - **a) `insight` (khuyến nghị nếu hợp):** Hoàng viết một note 30 …
  - **b) `source`:** nạp nguồn gốc (sách, khoá) thành LN ở 20 …
  - **c) `link`:** nối vào note đã có …
  - **d) `wait`:** để chờ, ghi `ngay_xem_lai`.

## Human Review
```

**Không** điền thay Hoàng: `route`, `loi_ra`, `review`, phần bổ sung của *Vì sao tôi lưu?*.
