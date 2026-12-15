# Thư viện góc máy — talking-head Thắng AI (Flow)

Bổ sung ngày 04/12/2026 theo yêu cầu anh Tony: "đa dạng góc máy hơn nữa". Bản Amboras 03/12 chỉ có 3 góc nói (cận ngực, ngồi bàn, đứng toàn thân trên) + 1 góc sau lưng; video mới phải dùng ≥7 góc.

Cách dùng: thay câu "Vertical 9:16 close-up talking-head shot, framed from mid-chest up …" và dòng "Camera: …" trong prompt cảnh nói mẫu (production-spec.md mục 4) bằng khối **Khung + Máy** của góc chọn. Giữ nguyên phần mặt (slim oval, no pursed lips), lời thoại, bối cảnh phòng và WARDROBE.

## Bảng góc
| Mã | Tên | Cỡ | Nói? | Dùng cho | Chỗ đặt thẻ 3D | Độ khó mặt |
|---|---|---|---|---|---|---|
| G01 | Cận ngực nhìn thẳng (mẫu gốc) | Cận | Có | Lời hứa, CTA | Nửa trên, lệch phải | Dễ |
| G02 | Cận mặt, máy đẩy nhanh | Rất cận | Có | Hook, câu nhấn | Không đặt thẻ, chỉ chữ to | Dễ |
| G03 | Trung cảnh ngồi bàn có laptop | Trung | Có | Giải thích tính năng | Trên đầu laptop, lệch trái | Dễ |
| G04 | Nghiêng 3/4 trái, nhìn sang máy 2 | Trung | Có | Ý phụ, chuyển ý | Khoảng trống phía mặt nhìn tới | Vừa |
| G05 | Nghiêng 3/4 phải, quay lại nhìn ống kính | Trung | Có | "Nhưng điều hay nhất là…" | Nửa trái | Vừa |
| G06 | Đứng, toàn thân trên, cạnh kệ sách | Rộng | Có | Giá, kết luận | Hai bên người | Dễ |
| G07 | Rộng cả phòng, máy trượt ngang | Rất rộng | Có | Câu chuyển phần | Nửa trên | Vừa |
| G08 | Góc cao nhìn xuống bàn (top-down chéo) | Trung | Có | Liệt kê bước | Nửa dưới tránh mặt | Vừa |
| G09 | Góc thấp nhìn lên, tự tin | Cận/trung | Có | Hook mạnh, tuyên bố lớn | Nửa trên, lệch | Khó |
| G10 | Sau lưng qua vai, máy vòng cung | Trung | Không | Cầu nối, dashboard | Tránh vùng đầu, đặt bên kia màn hình | Dễ |
| G11 | Chi tiết tay gõ phím / cầm điện thoại | Đặc tả | Không | Minh họa thao tác | Gần toàn khung | Không có mặt |
| G12 | Đi bộ vào khung, ngồi xuống | Rộng → trung | Không/ngắn | Mở phần mới | Sau khi ngồi xong | Khó |
| G13 | Cạnh cửa sổ, ngược sáng nhẹ, profile | Trung | Có (ngắn) | Câu cảm xúc, suy ngẫm | Phía sau đầu (phần trống) | Vừa |
| G14 | Xuyên tiền cảnh (qua cây/kệ mờ) | Trung | Có | Tạo chiều sâu giữa video | Lệch phía tiền cảnh | Dễ |

## Khối prompt từng góc (Khung + Máy)
- **G01:** Vertical 9:16 close-up talking-head, framed from mid-chest up, full head with space above hair, chin and both shoulders in frame. Camera: phone on a tripod at eye level, very slow push-in.
- **G02:** Vertical 9:16 tight close-up from upper chest to just above the hair, whole head, chin and top of shoulders always visible. Camera: tripod at eye level, a quick smooth push-in during the first second, then holds steady.
- **G03:** Vertical 9:16 medium shot, he sits at a light wooden desk with an open laptop (screen facing away), framed from waist up, head and shoulders fully in frame. Camera: tripod at eye level slightly to the right, slow lateral slide to the left.
- **G04:** Vertical 9:16 medium three-quarter shot from his left side, he talks while looking slightly off-camera to the left as if to a second camera, full head, chin and shoulders in frame. Camera: tripod at eye level, gentle slow arc of a few degrees.
- **G05:** Vertical 9:16 medium three-quarter shot from his right side; he starts looking down at his desk, then turns his head to look straight into the lens and speaks. Full head, chin and shoulders in frame. Camera: tripod, static then a slight push-in.
- **G06:** Vertical 9:16 medium-wide shot, he stands next to black metal bookshelves, framed from the knees up, full head, arms and shoulders in frame, natural hand gestures at chest height. Camera: tripod at chest height, slow push-in.
- **G07:** Vertical 9:16 wide shot of the whole bright home office, he sits at the desk in the middle third of the frame, full head and body visible. Camera: smooth slow dolly sliding sideways from right to left.
- **G08:** Vertical 9:16 high-angle shot from above and in front of the desk, looking down at about 35 degrees, he looks up into the lens and speaks; full head, face, chin and shoulders visible, desk with laptop and notebook in the lower part. Camera: overhead rig, very slow descend.
- **G09:** Vertical 9:16 low-angle medium close-up from slightly below chest height looking up, confident posture, full head with space above the hair, chin and shoulders in frame; face stays natural and slim, not distorted. Camera: tripod low, slow push-in.
- **G10:** (giữ prompt "Cảnh từ sau lưng" trong production-spec.md) over-the-shoulder from behind, slow arc toward side profile, he does not speak.
- **G11:** Vertical 9:16 close-up detail shot of his hands typing on a laptop keyboard / scrolling a phone, his face not in frame, shallow depth of field, slow push-in. No text on any screen. He does not speak.
- **G12:** Vertical 9:16 wide shot, he walks into frame from the right holding a coffee mug, sits down at the desk and looks into the camera; full head and body always visible after he enters. Camera: tripod, static. He says only a short line after sitting, or nothing.
- **G13:** Vertical 9:16 medium profile shot by the window, soft backlight, he looks out then turns three-quarters to the lens and says one short line; face clearly lit, full head and shoulders in frame. Camera: tripod, slow arc.
- **G14:** Vertical 9:16 medium shot through a softly blurred foreground (green plant leaves / edge of a bookshelf) on one side, he sits and talks to the camera; head, face, chin, shoulders sharp and fully visible. Camera: slow lateral slide revealing him from behind the foreground.

## Bố cục mẫu 12 cảnh (đa dạng góc)
| Cảnh | Câu | Góc | Ghi chú |
|---|---|---|---|
| s01 | Hook | G02 hoặc G09 | đẩy nhanh, chữ hook 2 khối |
| s02 | Lời hứa | G03 | ngồi bàn |
| s03 | Tên + bằng chứng | B-roll 3D | thẻ trang chủ + logo |
| s04 | Ý 1 | G04 | 3/4 trái |
| s05 | Ý 2 | B-roll 3D | thẻ ảnh chụp |
| s06 | Ý 3 (nhấn) | G14 | chữ to nhấn ý |
| s07 | Minh họa | G11 hoặc G10 | không nói |
| s08 | Ý 4 | G08 | góc cao |
| s09 | Chuyển phần | G07 | rộng cả phòng |
| s10 | Giá / kết luận | G06 | đứng, 2 thẻ giá hai bên |
| s11 | CTA | G01 | nhìn thẳng ống kính |
| s12 | Outro | outro.mp4 | — |
=> 9 góc khác nhau, không lặp liền.

## Lưu ý đã biết
- Không dùng handheld selfie: lọt tay cầm máy, mặt tròn ra.
- Không ghép "leans toward the lens" với "surprised": dễ chu môi.
- G09 và G12 dễ lệch mặt nhất; lệch 2 lần thì đổi G09→G01, G12→G03.
- Mọi góc vẫn phải đủ đầu, mặt, cằm, vai (trừ G11 không có mặt).
- Chi phí: góc rộng/đi bộ hay cần tạo lại; dự trù thêm khoảng 20–30 credit cho video ≥7 góc.
