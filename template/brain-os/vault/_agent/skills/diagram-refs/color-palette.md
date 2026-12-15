# Color Palette & Brand Style — NỀN TỐI CHUẨN

**Nguồn duy nhất cho màu và style của mọi bản vẽ Excalidraw trong vault này.**
Chuẩn mặc định: **NỀN TỐI `#141211`** — mọi bản vẽ dùng nền tối để đồng bộ. Không vẽ nền trắng `#ffffff` nữa, trừ khi sếp yêu cầu riêng cho một bản.

---

## Nền & chữ

| Vai trò | Màu |
|---------|-----|
| Nền canvas (`appState.viewBackgroundColor`) | `#141211` |
| Chữ chính (tiêu đề lớn, chữ trong khối) | `#F5F1EE` |
| Chữ phụ (mô tả, chú thích, nguồn) | `#A89F98` |
| Tiêu đề mục ①②③ | `#F8431A` (cam nhấn), IN HOA |
| Chữ trên khối nhấn đặc (nền cam/xanh đặc) | `#141211` |

## Khung (khối thường)

| Thuộc tính | Màu |
|-----------|-----|
| Viền khung | `#5A514B` |
| Nền khung | `#1E1B19` (khung chìm hơn: `#191614`, nổi hơn: `#26221F`) |

## Màu nhấn (Semantic) — viền sáng + nền tối cùng tông

Màu mang nghĩa, không trang trí. Trên nền tối: **viền = màu nhấn, nền khối = tông tối của chính màu đó**, chữ trong khối giữ `#F5F1EE`.

| Ý nghĩa | Viền (stroke) | Nền khối (fill) | Nền nổi hơn |
|---------|---------------|-----------------|-------------|
| Nhấn chính / Trọng tâm / Bắt đầu | `#F8431A` cam | `#231A16` | `#33201A` |
| Thành công / Đã chốt / Làm theo | `#2FB67C` xanh lá | `#1C3328` | `#1F3A2D` |
| Quyết định / Cảnh báo nhẹ / Tham khảo | `#F5A524` vàng | `#2A2318` | `#33291A` |
| Lỗi / Rủi ro / Riêng tư 🔒 | `#E5484D` đỏ | `#231614` | `#33191A` |
| Thông tin / Công cụ / Liên kết | `#3BA7F0` xanh dương | `#16202A` | `#1A2A38` |
| AI/LLM (khi cần màu thứ 6) | `#9D7BEA` tím | `#221C2E` | `#2C2240` |
| Trung tính / Tắt (viền nét đứt) | `#5A514B` | `#1E1B19` | `#26221F` |

**Quy tắc**: không dùng nền khối sáng (pastel) trên nền tối — chữ ngà sẽ chìm. Luôn viền sáng + nền tối.

## Mũi tên & đường

| Thành phần | Màu |
|-----------|-----|
| Mũi tên dòng chính | `#F8431A` |
| Mũi tên thường / trung tính | `#A89F98` hoặc `#5A514B` |
| Mũi tên trong một làn màu | màu viền của khối nguồn |
| Đường chia, trục thời gian | `#5A514B` |

## Thanh nguyên tắc chốt cuối

Khối nền `#F8431A` (đặc), chữ `#141211`, IN HOA hoặc đậm.

## Mảnh bằng chứng (code, dữ liệu)

| Loại | Nền | Chữ |
|------|-----|-----|
| Code snippet | `#0E0C0B` | Theo cú pháp |
| JSON/data | `#0E0C0B` | `#2FB67C` |

## Style chung

- `roughness: 0` (khối sắc nét), bo góc (`roundness: {type: 3}`), `fillStyle: "solid"`.
- Font Helvetica (`fontFamily: 2`) — đọc rõ tiếng Việt.
- Mỗi ô có icon; tiêu đề IN HOA đánh số ①②③.
- `appState`: `viewBackgroundColor: "#141211"`, `currentItemStrokeColor: "#F5F1EE"`, `currentItemFontFamily: 2`, `currentItemRoughness: 0`.
- Xuất PNG: giữ nền tối (không bật "export with transparent background", không chuyển sang nền trắng).

## Background

| Property | Value |
|----------|-------|
| Canvas background | `#141211` |
