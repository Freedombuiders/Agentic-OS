# Cách làm theo khuôn (mặc định từ 12/11/2026)

Hoàng duyệt cách này ngày 12/11/2026: *"tạo như vậy khá tốt, chứ bản đầu tiên xấu quá"*.
- **Đạt:** bộ v02. Mỗi bản lấy đúng một thumbnail Kallaway làm khuôn bố cục, mặt là ảnh thật của Hoàng. Ví dụ ở `vi-du/khuon-mau-v02/`, ảnh so sánh là `so-sanh-6-mau-kallaway-v02.jpg`.
- **Không đạt:** bộ v01. Bố cục chung chung kiểu "mặt + chữ to trong ô tím + icon", không theo khuôn nào. Xem `vi-du/KHONG-DAT-v01-chung-chung-khong-theo-khuon.jpg`.

## Nguyên tắc

Học **cấu trúc** của một thumbnail Hoàng chọn làm mẫu, không chép tác phẩm. Chưa có dữ liệu hiệu suất của bộ v02:

| Bám sát theo khuôn | Luôn là của Tony, làm mới |
|---|---|
| Bố cục, vị trí và cỡ mặt, góc máy, hướng tay | Mặt thật của Hoàng (ảnh đã duyệt). Không giữ mặt người trong khuôn |
| Biểu cảm, ánh sáng, tông màu, độ dày nền | Chữ tiếng Việt cho chủ đề video của Tony. Không dịch nguyên chữ gốc |
| Thứ bậc chữ: đậm, viết tay nghiêng, có dải highlight hay không, cỡ, vị trí | Hình minh họa vẽ mới cùng loại. Không chép logo, giao diện hay đồ họa riêng của khuôn |
| Số lượng và loại phần tử (một vật to, một dãy icon, hàng người…) | Người phụ phía sau là nhân vật hư cấu, không phải người thật trong khuôn |

Không giữ số giây hay số liệu của khuôn; không bịa con số. Góc dưới phải để trống.

## Các bước

1. **Chọn khuôn.** Ứng với ý của video, chọn 1 ô trong `references/khuon-kallaway/` (đã cắt sẵn 6 ô) hoặc cắt thêm từ `references/kallaway-mau-thumbnail-kenh.png` / thư mục mẫu mới Hoàng gửi. Mỗi bản = một khuôn khác nhau.
   - Muốn khoe kết quả → khuôn 03 (cầm vật thành tựu) hoặc 04 (đường tăng vọt).
   - Kể quy trình/công cụ → 02 (tay chỉ + dãy icon) hoặc 04.
   - Kỹ năng/khái niệm → 01 (nền kẻ ô + đường lượn ghi chú tay).
   - Bí mật, điểm mấu chốt → 05 (cận một mắt, tông điện ảnh).
   - Khách hàng, cộng đồng, thương hiệu → 06 (hàng người đen trắng, Tony có màu ở giữa).
2. **Mô tả cảnh bằng toạ độ tỉ lệ** (x, y từ 0 đến 1) đọc từ khuôn: chỗ mặt, cỡ mặt, chỗ chữ, chỗ vật. Ghi chữ chính xác từng dấu.
3. **Gửi Codex `imagegen` 2 ảnh tham chiếu theo đúng thứ tự:** ảnh 1 = mặt Hoàng (`08-photography/approved-portraits/tony-hoang-avatar-fanpage.jpg`), ảnh 2 = ô khuôn. Dùng prompt nền bên dưới + đoạn cảnh.
4. **Soát:** đặt từng bản cạnh khuôn trong một ảnh so sánh; soát dấu; soát mặt có ra Hoàng không (cận mắt và cười to là hay lệch mặt nhất).

## Prompt nền (đã dùng cho v02)

```
Use case: identity-preserve / compositing. Create ONE finished YouTube thumbnail, horizontal 16:9 (prefer 1672x941).
Reference image 1 is the ONLY identity reference: real Vietnamese Tony Hoang, preserve his exact facial structure, eyes, eyelids, nose, lips, eyebrows, hair and recognisable age, natural skin.
Reference image 2 is ONE thumbnail layout template to study closely. Rebuild its visual structure faithfully: same relative face scale and location, camera crop, expression, hand pose, typography placement and proportions, lighting and background density.
The template person must not appear: no template person's facial identity may remain; the subject is Tony from image 1.
This is an original AI-for-business adaptation. Invent new graphic details and use only the Vietnamese headline specified below, never the original English words, logos, app UI or timestamp.
Do NOT apply a generic purple block headline layout from other thumbnails: follow this template's typographic hierarchy.
All image AND text rendered by you, no text will be added later. Correct Vietnamese accents, clear even at 320 px.
Keep bottom-right 12%x12% unoccupied by essential text/graphics. No watermark, branding labels or extra captions.
Photorealistic real face, not cartoon, no beauty-model face.

<ĐOẠN CẢNH: bố cục theo khuôn + toạ độ + chữ chính xác>
```

Đoạn cảnh đầy đủ của 6 bản đạt: `prompts/khuon-mau-v02-concepts.json` (trường `scene`).

## Sáu cặp tham chiếu cố định

Các đường dẫn bên dưới tính từ thư mục skill. Trong JSON, `refs` và `approved_example` tính từ gốc vault; phân giải thành đường dẫn tuyệt đối hiện tại trước khi dùng. Không phụ thuộc thư mục `output/` của phiên cũ. `approved_example` để xem và đối chiếu; hai ảnh đầu vào mặc định vẫn là chân dung Hoàng + ô mẫu.

| Số | Khuôn | Ô tham chiếu | Bản v02 |
|---|---|---|---|
| 01 | Addicting Storytelling | [Mẫu 1](../references/khuon-kallaway/kallaway-mau-01.png) | [Kể chuyện bằng AI](../vi-du/khuon-mau-v02/TH_YouTube_ke-chuyen-ai-t1_16x9_v02_20261112.jpg) |
| 02 | It's Not Luck | [Mẫu 2](../references/khuon-kallaway/kallaway-mau-02.png) | [AI cần quy trình](../vi-du/khuon-mau-v02/TH_YouTube_ai-can-quy-trinh-t2_16x9_v02_20261112.jpg) |
| 03 | I did it in 5 months | [Mẫu 3](../references/khuon-kallaway/kallaway-mau-03.png) | [Tự xây đội trợ lý](../vi-du/khuon-mau-v02/TH_YouTube_tu-xay-doi-tro-ly-t3_16x9_v02_20261112.jpg) |
| 04 | Started Using Claude | [Mẫu 4](../references/khuon-kallaway/kallaway-mau-04.png) | [Đã dùng trợ lý AI](../vi-du/khuon-mau-v02/TH_YouTube_da-dung-tro-ly-ai-t4_16x9_v02_20261112.jpg) |
| 05 | Killer Hook | [Mẫu 5](../references/khuon-kallaway/kallaway-mau-05.png) | [Câu mở đầu](../vi-du/khuon-mau-v02/TH_YouTube_cau-mo-dau-t5_16x9_v02_20261112.jpg) |
| 06 | Make them Obsessed | [Mẫu 6](../references/khuon-kallaway/kallaway-mau-06.png) | [Khách mê bạn](../vi-du/khuon-mau-v02/TH_YouTube_khach-me-ban-t6_16x9_v02_20261112.jpg) |

[Ảnh so sánh 6 cặp](../vi-du/khuon-mau-v02/so-sanh-6-mau-kallaway-v02.jpg). Ô gốc lấy từ ảnh chụp mẫu kênh Kallaway, độ phân giải 210×118; v02 là hình thử của Tony, không có số liệu hiệu quả.

