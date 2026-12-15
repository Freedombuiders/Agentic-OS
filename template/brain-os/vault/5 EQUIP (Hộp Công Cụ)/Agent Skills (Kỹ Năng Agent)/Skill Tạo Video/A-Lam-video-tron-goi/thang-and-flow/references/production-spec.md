# Spec dựng: talking-head Thắng AI bằng Flow

Nguồn: video Amboras `FLOW-DgL0ePoS`, ngày 03/12/2026, 47,9 giây, 12 cảnh, 144 credit Flow cho 10 clip.

## 1. Nhịp cảnh mẫu (12 cảnh)
| Cảnh | Kiểu | Hình | Đồ họa | Chuyển cảnh vào |
|---|---|---|---|---|
| s01 | talk | Thắng cận ngực, giơ 1 ngón tay | Hook 2 khối: "BÁN HÀNG ONLINE" trên nền mực, "SẮP ĐỔI LUẬT CHƠI" trên nền trắng, nhấn cam | — |
| s02 | talk | Thắng ngồi bàn, góc khác | Chip quy trình "Mô tả thương hiệu → Cửa hàng" | smoothleft |
| s03 | vo | B-roll 3D cửa hàng tự dựng trên bệ | Thẻ trang chủ xoay 3D, chip logo thật, badge "Được Y Combinator rót vốn" | zoomin |
| s04 | vo | B-roll s03 lật ngang | Thẻ Store design lật trục X, chip "Mẫu có sẵn" gạch cam, chip "Theo đúng thương hiệu" | fadewhite |
| s05 | vo | B-roll chai mỹ phẩm biến thành set sang | Thẻ Product photography trượt vào từ phải | smoothup |
| s06 | talk | Thắng cận | Chữ to "AB TEST" đập vào | zoomin |
| s07 | vo | B-roll 2 điện thoại và hạt sáng | Thẻ A/B testing và 3 bước dọc lần lượt hiện | smoothleft |
| s08 | vo | Nền B-roll làm mờ, tối | 2 thẻ Email và SEO xoè 3D, chip Google · ChatGPT | circleopen |
| s09 | vo | Thắng gõ laptop, quay từ sau lưng | Thẻ dashboard, 4 chip, badge tối "Không cài thêm app · Không thuê agency" | smoothright |
| s10 | talk | Thắng đứng, toàn thân trên | 2 thẻ giá lật Y: "Bắt đầu / Miễn phí" và "Nâng cao / Theo gói" (cam) | fadewhite |
| s11 | talk | Thắng cận, cười | CTA "Bình luận SHOP" đập nhịp, dòng nhỏ "nhận link + cách bắt đầu" | smoothup |
| s12 | outro | outro.mp4 | THẮNG AI, slogan, nút THEO DÕI NGAY | fade |

- Cảnh nói và cảnh vo xen nhau. Không để quá 2 cảnh cùng kiểu liền nhau.
- Ở mỗi chỗ nối có vệt sáng kem quét ngang (blur 30px, opacity .55, 0,42 giây) và whoosh pink noise.
- Bản mẫu chỉ có 4 góc máy; video mới theo goc-may.md (≥7 góc).

## 2. Font, màu, kiểu chữ
- **Font:** Be Vietnam Pro Bold 700, ExtraBold 800, Black 900 (file trong `mau-build/hf/assets/fonts/`).
- **Màu:** cam `#FA4616`, mực `#141210`, kem `#F6EFE6`, chip tối `rgba(20,18,16,.88)` viền trắng 25%.
- **Phụ đề:**
  - Chữ 800, 62px, line-height 1.2, màu trắng, stroke 3px đen 60%, bóng `0 6px 22px rgba(0,0,0,.8)`.
  - Từ khóa tô cam, đậm 900.
  - Vị trí top 1236px, lề 60px.
  - Cụm 3–7 từ, tối đa 2 dòng, mỗi cụm đứng ít nhất 1 giây.
  - Hiện bằng y:16, opacity 0, 0,22 giây power2.out.
  - Không đặt phụ đề ở s01 (đã có hook) và s11 (đã có CTA).
- **Hook:** khối mực 76px/900 và khối trắng 82px/900, bo 20px. Từ khóa cam đập scale 1.12.
- **Chip:** 800, 40px, padding 20/28, bo 18px. Chip chính nền cam. Chip "không phải" gạch ngang cam 5px.
- **Badge:** nền cam bo tròn, 800 40px. Badge tối viền cam 36px.
- **Chữ to nhấn ý:** 900, 150px, nền cam, bo 30px, scale từ 2.2 về 1.
- **CTA:** nền cam 900 88px, từ khóa nằm trong ô trắng chữ mực, đập scale 1.07 bốn lần.
- **Nhãn kênh:** góc trên trái (60, 262), viên thuốc nền mực 78% viền cam, freedom-mark.svg trong vòng kem, chữ "THẮNG AI" 900 30px. Hiện suốt video trừ outro.
- **Vùng an toàn chữ:** x 60–1020, y 250–1440.

## 3. Thẻ ảnh chụp 3D
- **Khung thẻ:** bo 28px, viền trắng 6px, bóng `0 40px 90px rgba(0,0,0,.55)`, viền cam mảnh 35%, perspective 1500px.
- **Kiểu vào thẻ (GSAP), mỗi cảnh một kiểu:**
  - Xoay Y từ −38° và lùi z −500, rồi trôi chậm sang +6°.
  - Lật X từ 70° và y 200, rồi scale 1.04.
  - Trượt vào từ phải x 520, rotY −50 → −14.
  - Hai thẻ xoè đối xứng: rotY ±70 → ±14.
  - Lật X từ −55° và y −200 (dashboard).
- **Đặt thẻ:** vùng y 330–1010.
  - Ở cảnh Thắng nói, đặt thẻ lệch một bên, không che mặt.
  - Ở cảnh quay từ sau lưng, đặt thẻ tránh vùng đầu. Lỗi bản 03/12: thẻ dashboard che đầu ở giây 33–36.
- **Ảnh chụp:** lấy thật từ trang chính chủ. Logo cắt từ trang chính chủ, đặt trên chip nền `#F5F5F2`.

## 4. Prompt Flow mẫu
flow-mcp tự thêm khối CHARACTER LOCK khi có `reference_images: ["asset:Thang AI Maker"]`. Chỉ viết phần dưới đây.

**Cảnh nói (đã qua QC mặt):**
> NO SUBTITLES, NO CAPTIONS, NO TEXT OF ANY KIND ON SCREEN. Vertical 9:16 close-up talking-head shot, framed from mid-chest up: the full head with some space above the hair, face, chin and both shoulders stay in frame at all times. The Vietnamese man sits upright facing the camera, relaxed and confident, with a warm natural face and an open, friendly expression; his face keeps its natural slim oval shape the whole time, no pursed lips, no puffed cheeks, no exaggerated expressions. He lifts one index finger briefly at chest height, looks straight into the camera and speaks immediately, with clear accurate lip movement on every syllable. Camera: phone on a tripod at eye level, very slow push-in; no selfie arm, no hands holding the camera. Location: a bright modern home office, black metal shelves with books and small green plants softly blurred behind him, a white vase of lavender, soft natural daylight from a window on the left. Natural colors, realistic skin texture, creator vlog style. 0.0-2.6 s: he says in Vietnamese, with a natural Northern Vietnamese accent, clear warm young male voice, energetic conversational pace, no hesitation: "<CÂU>" 2.6-4.0 s: he stops talking and gives a small knowing smile. No music, no sound effects. WARDROBE IN THIS SCENE: a plain heather-blue crew-neck cotton t-shirt.

- Đổi khung và máy theo goc-may.md, giữ nguyên phòng và áo cho liền mạch.
- **Tránh:** handheld selfie (dễ lọt tay cầm máy, mặt tròn ra), "leans toward the lens" kèm "surprised" (dễ chu môi).

**Cảnh từ sau lưng (không nói):**
> Vertical 9:16 over-the-shoulder B-roll shot from behind and slightly to the side: the Vietnamese man sits at a light wooden desk working on an open laptop, typing and then leaning back with a satisfied nod; the laptop screen faces away from the camera and is not visible. His head, the side of his face, chin and shoulders stay fully in frame. Camera: slow smooth arc around him from behind toward his side profile. … He does not speak. Sound: soft keyboard typing and quiet room ambience only.

**B-roll 3D (không có nhân vật):**
> A glossy 3D miniature online shop builds itself on a round dark pedestal … assembles smoothly piece by piece from soft glowing orange light, then settles complete and gently rotates. Camera: slow orbit … Style: premium 3D render, soft clay and glass materials, dark charcoal background with a warm orange rim light and subtle volumetric glow, shallow depth of field. Sound: soft airy whoosh and a light magical shimmer, no voices, no music. The shop has no signs, no logos and no letters anywhere.

- B-roll luôn có "no signs, no logos, no letters". Logo thật chỉ đưa vào ở lớp đồ họa.
- B-roll biến hình sản phẩm: một vật thể giữ nguyên ở giữa khung, bối cảnh quanh nó đổi từ phẳng sang sang trọng.

**CTA dễ bị từ chối:** không cho nhân vật đọc chữ "link" và không chỉ tay xuống. Câu qua được: "Bình luận shop nhé, mình gửi bạn cách bắt đầu." Giọng clone vẫn đọc câu đầy đủ đè lên.

## 5. Chi phí tham khảo
- Cảnh nói: 12–18 credit mỗi clip.
- B-roll: 15 credit mỗi clip.
- Lần bị từ chối vì chính sách: 0 credit.
- Một video khoảng 120–150 credit (bản 4 góc); bản ≥7 góc dự kiến 140–180.
