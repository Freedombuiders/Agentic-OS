# Chọn màu: bánh xe RYB, màu theo lý thuyết màu, tối đa 3 màu

Nguồn: các ghi chú "When choosing colors use the RYB wheel", "Choose colors based on the Color Theory", "When sketchnoting limit yourself to a maximum of 3 colors", "What basic rules should I follow when choosing colors for note-taking and sketching" và định nghĩa "RYB", "Color Theory", "Monochromatic palette" của Visual Thinking Workshop (Zsolt Viczián). Mã hex của các bảng mẫu lấy từ các bảng màu workshop kèm theo ("My Palette Cool", "My Palette Warm", "Four Color Main Palette - Vivid", "Four Color Main Palette - Vivid red, pastel others"). Bảng 12 màu của bánh xe RYB ở dưới KHÔNG nằm trong ghi chú gốc: đó là mã hex quy ước phổ biến của bánh xe RYB, skill thêm vào để có giá trị cụ thể. Bản vẽ kỹ thuật dùng `diagram-refs/color-palette.md`; file này dành cho bản vẽ tư duy bằng hình (sketchnote, Book-on-a-Page, Thinking Map).

## Luật

1. **Dùng bánh xe RYB** (đỏ, vàng, xanh dương: bánh xe hoạ sĩ trộn sơn), không dùng bánh xe RGB. Lý thuyết màu chạy tốt trên RYB.
2. **Tối đa 3 màu** khi sketchnote: quá nhiều màu làm hình rối. Mực đen cộng một màu nhấn là cấu hình mặc định.
3. **Một màu** = một hue với các sắc độ (shade / tint). Khi đổi độ sáng thì dịch hue một chút để bảng màu không bệt.
4. **Hai màu** = hai màu **bổ túc** (đối diện nhau trên bánh xe, tương phản mạnh) hoặc hai màu **liền kề** (analogous).
5. **Ba màu** = **tam giác**: ba hue cách đều 120° (đỏ / vàng / xanh dương). Hài hoà, tương phản cao, dễ đẹp hơn bổ túc.
6. **Sáng và bóng đổ** đi ngược nhiệt: sáng ấm thì bóng lạnh, sáng lạnh thì bóng ấm.
7. Biến thể khác trong ghi chú: split-complementary (thêm hai màu hai bên màu bổ túc để dịu tương phản), tetradic (hai cặp bổ túc, chọn một màu trội, giữ cân bằng ấm / lạnh), square (bốn hue cách 90°).
8. Màu là **công cụ tư duy**: mỗi màu một vai cố định trong cả bản vẽ (vd đen = nội dung, màu nhấn = ý chính, xám = phụ).

## Bánh xe RYB, 12 hue (hex quy ước, không từ ghi chú gốc)

| Vị trí | Hue | Hex |
|---|---|---|
| 1 | đỏ | #FE2712 |
| 2 | đỏ cam | #FC600A |
| 3 | cam | #FB9902 |
| 4 | vàng cam | #FCCC1A |
| 5 | vàng | #FEFE33 |
| 6 | vàng lục | #B2D732 |
| 7 | lục | #66B032 |
| 8 | lục lam | #347C98 |
| 9 | xanh dương | #0247FE |
| 10 | chàm | #4424D6 |
| 11 | tím | #8601AF |
| 12 | tím đỏ | #C21460 |

Bổ túc = cách nhau 6 vị trí (đỏ 1 ↔ lục 7, cam 3 ↔ xanh dương 9, vàng 5 ↔ tím 11). Liền kề = cách 1-2 vị trí. Tam giác = cách 4 vị trí (1-5-9 đỏ / vàng / xanh dương, 3-7-11 cam / lục / tím).

## Bảng sắc độ của workshop (hex thật, từ bảng màu workshop)

Mỗi hàng: màu chính, sáng, vừa, tối, rất tối (đúng thứ tự trong bảng gốc).

| Họ | Hex |
|---|---|
| lam ngọc đậm (một màu) | #009999 · #99DEDE · #38ABAB · #006666 · #002C2C |
| lam ngọc nhạt | #96AEAE · #EFF1F1 · #C6D2D2 · #6C9090 · #4A7C7C |
| cam (bổ túc với lam ngọc) | #FF7400 · #FFBD86 · #FF821A · #EE6C00 · #7E3900 |
| nâu ấm / nền kem | #AF9178 · #FFF6F0 · #E6D2C1 · #755941 · #583111 |
| đỏ | #AA1E0B · #E45C4B · #D0321E · #881000 · #5D0B00 |
| xám lam | #586A75 · #7D8C96 · #697A84 · #4B5C67 · #3E4E57 |
| lục | #6D936D · #9BBC9B · #82A682 · #5B815B · #4C6E4C |

Bộ bốn màu chính "Vivid" của workshop: đỏ #B83E3E · cam nâu #B8813E · lam #2C5A75 · lục #319331, cộng trắng #FFFFFF và đen #000000.

## Cách dùng trong EXCALIDRAW_WRITE

- Màu nét: `strokeColor`; màu nền hình: `backgroundColor`; mặc định mực đen `#000000` cho chữ và nét.
- Chọn **một** họ ở bảng workshop làm màu nhấn (thường họ lam ngọc hoặc cam), dùng sắc "chính" cho hình mục tiêu và sắc "sáng" cho nền khối; nền trang kem #FFF6F0 nếu cần giấy ấm.
- Hai màu: cặp bổ túc lam ngọc #009999 và cam #FF7400. Ba màu: tam giác 1-5-9 của bánh xe RYB (hex bảng trên).
