# Hướng dẫn tạo nhân vật hoạt hình dẫn video — dùng với Claude hoặc ChatGPT

*Bản 1.0 · 31/10/2026 · Tony Hoang soạn từ skill `mkt-reel-nhan-vat` (bộ nhân vật Tony Hoang: 20 tư thế, 15 tư thế nhép môi được, đã dùng trong 8 video Reel 35–160 giây).*

Kết quả: một nhân vật hoạt hình **gốc của chính bạn** (vẽ từ ảnh chân dung), nhiều tư thế (pose — dáng đứng) và cảm xúc, **nhép môi theo giọng nói** (lip-sync), chớp mắt — để dẫn Reel / Short / TikTok. Chi phí mỗi video: 0 đồng (vẽ bằng gói ChatGPT sẵn có, nhép môi bằng phần mềm miễn phí).


> **Trong skill `mkt-reel-nhan-vat`:** mọi tệp code ở mục 14 đã có sẵn — `$K/scripts/` (`tao-prompt.py` · `ve-anh.py` · `ve-hang-loat.sh` · `cat-to.py` · `khop.py` · `soi.py` · `nhep-moi.sh`) và `$K/mau-build/xem-thu.html`; không cần tách. Trong các lệnh dưới, `scripts/` = `$K/scripts/`. Bộ nhân vật xong thì đặt ở một thư mục cố định (vd `~/reel-nhan-vat/bo/`) và dùng làm `BO` ở bước 6 của SKILL.md.

---

## 0. Cách dùng file này

**Bạn (người nhận):** mở Claude Code, Claude hoặc ChatGPT → kéo file này vào → gửi kèm 1 ảnh chân dung rõ mặt → gõ:

> Đọc file này và giúp tôi tạo nhân vật hoạt hình của tôi, làm đúng từng bước.

**AI đang đọc file này (Claude, ChatGPT, Codex) — việc của bạn:**

1. Hỏi người dùng điền *Phiếu nhân vật* (mục 4), mỗi câu hỏi kèm gợi ý a / b / c để họ chọn hoặc sửa.
2. Đi đúng thứ tự bước 1 → 7. Xong mỗi bước cho người dùng xem ảnh, **chờ họ duyệt mới đi tiếp**.
3. Code ở mục 14: tách mỗi khối thành một tệp đúng tên ghi trên khối, chạy đúng lệnh ghi ở đầu tệp.
4. Không tự ý: chép nhân vật của kênh khác · vẽ mặt người thật khi người đó chưa đồng ý · đăng ảnh lên đâu.
5. Vẽ ảnh: ChatGPT tự vẽ được — vẽ từng ảnh theo prompt rồi đưa người dùng tải về. Claude không có công cụ vẽ ảnh → gọi Codex CLI nếu máy có (cách A, mục 2), không thì soạn sẵn prompt đã điền để người dùng dán vào ChatGPT.
6. Báo đúng sự thật: bước nào chưa chạy, ảnh nào chưa soi bằng mắt thì nói rõ.

---

## 1. Kết quả cuối cùng: bộ nhân vật

Một **bộ nhân vật** (character kit — bộ ảnh nhân vật) là thư mục `bo/`:

| Tệp | Là gì |
|---|---|
| `<tư thế>-goc.png` | ảnh gốc từng tư thế: khung vuông 1024 × 1024, nền trắng, đáy người chạm đáy khung |
| `<tư thế>.png` | thân nhân vật, nền trong suốt — lớp dưới cùng khi dựng |
| `<tư thế>-mieng-<dạng>.png` | **miếng vá** (patch) nhỏ chỉ chứa vùng miệng — bật / tắt từng cái để nhép môi |
| `<tư thế>-mat-nham.png` | miếng vá mắt nhắm — bật 0,1 giây để chớp mắt |
| `vung.json` | toạ độ từng miếng vá + `_neo` (tâm miệng từng tư thế) |
| `cat.json` | hệ số phóng khi cắt từ tờ — để mọi tư thế hiện cùng cỡ đầu |

**Vì sao dùng miếng vá:** mỗi lần AI vẽ lại, khuôn mặt lệch đi một chút. Thay cả ảnh theo từng âm thì mặt rung giật. Ở đây thân đứng yên, chỉ vùng miệng (hoặc mắt) đổi → mặt không rung, miệng nhép đúng âm.

Tên tư thế, tên dạng: chữ thường không dấu, nối bằng gạch ngang (`chi-len`, `mieng-he`) — code dựa vào tên tệp.

---

## 2. Công cụ cần có

| Việc | Công cụ | Ghi chú |
|---|---|---|
| Vẽ ảnh | ChatGPT (gói có tạo ảnh) trên web, hoặc **Codex CLI** (dòng lệnh) đăng nhập cùng tài khoản ChatGPT | Claude không vẽ ảnh |
| Cắt, khớp ảnh | Python 3 + `uv` (hoặc `pip install pillow numpy scipy opencv-python-headless`) | Claude Code chạy giúp; ChatGPT chạy được code Python ngay trong khung chat |
| Nhép môi | **Rhubarb Lip Sync** 1.14.0 — miễn phí, mã nguồn mở | macOS / Windows / Linux; máy Mac chip M cần Rosetta (`softwareupdate --install-rosetta`) |
| Giọng | tệp `giong.wav` — tự thu hoặc máy đọc | |
| Xem thử | Chrome + `xem-thu.html` (mục 14) | |

Hai cách làm:

- **Cách A — tự động (nên dùng):** máy Mac / Linux (Windows: trong WSL) có Claude Code + Codex CLI. Claude chạy hết, bạn chỉ duyệt ảnh. Vẽ song song 6 ảnh một lúc.
- **Cách B — làm tay qua ChatGPT web:** bạn tải ảnh lên ChatGPT, dán prompt, tải ảnh về, đặt đúng tên. Phần cắt / khớp: tải ảnh + tệp code lên khung chat nhờ ChatGPT chạy, hoặc nhờ Claude Code chạy.

Thư mục làm việc gợi ý:

```text
nhan-vat/
  chan-dung.jpg        ảnh chân dung
  to/                  tờ 6 tư thế AI vẽ (to-1.png, to-2.png…)
  bo/                  bộ nhân vật (bước 3 → 5 ghi vào đây)
  sua/                 ảnh AI sửa miệng / mắt (bước 4)
  prompts/             prompt sửa miệng / mắt
  scripts/             code mục 14
  xem-thu.html · giong.wav · rhubarb.json   (bước 7)
```

---

## 3. Luật — không được phá

1. **Nhân vật gốc của chính bạn** — vẽ từ ảnh chân dung của bạn (hoặc người đã đồng ý). Video mẫu của kênh khác chỉ để học *phong cách* (nét dày, đầu to, nửa người); không chép mặt, không gắn ảnh nhân vật kênh khác cho AI vẽ.
2. **Miệng nhỏ, điềm tĩnh** — mọi prompt miệng có câu *"restrained … keep the mouth a normal relaxed width"*. Bản đầu của Tony miệng há to thấy lưỡi, chu môi kiểu hôn → phải vẽ lại cả bộ.
3. **Một tờ 6 tư thế, cùng cỡ đầu** — nền trắng tinh, không chữ, không bóng nền, tay nằm trọn trong ô, các tư thế không dính nhau.
4. **Màu thương hiệu** — viền = màu đậm của thương hiệu; điểm nhấn **duy nhất** = màu chính thương hiệu, trên một vật nhỏ (ghim cài áo, khuyên tai, kẹp tóc…). Da giữ màu tự nhiên.
5. **Có cảm xúc** — ngoài tư thế nói bình thường phải có vui · buồn · sốc · nhún vai. Video đổi tư thế mỗi câu mới sống.
6. **Không sửa tay từng điểm ảnh** — sai thì sửa prompt rồi vẽ lại; việc khớp và cắt để code làm (bước 5).
7. **Soi trước khi dùng** (bước 6) — mỗi tư thế xem đủ các dạng miệng trên một tờ.
8. **Vật cầm tay** (điện thoại, điều khiển TV, máy tính bảng) vẽ **màn trống**, không chữ, không logo — để video nào cũng dùng lại được.

---

## 4. Phiếu nhân vật — điền trước khi vẽ

Prompt giữ tiếng Anh vì máy vẽ hiểu chính xác hơn; chỉ thay các ô `{…}`. Cột phải là ví dụ đã chạy thật (nhân vật Tony Hoang).

| Ô | Điền gì (bằng tiếng Anh) | Ví dụ |
|---|---|---|
| `{LIKENESS}` | nét giúp nhận ra mặt | short black side-parted hair, eyes, warm smile, East Asian features, clean-shaven |
| `{OUTFIT}` | trang phục | navy blazer (#131628), light blue button shirt open at the collar |
| `{OUTLINE}` | màu viền = màu đậm thương hiệu | dark navy (#131628) |
| `{ACCENT}` | vật nhấn duy nhất + màu chính thương hiệu | one small flat purple (#6F00FF) round lapel pin on the blazer |
| `{PERSONA}` | tính cách khi nói | a calm, composed businessman |
| Ảnh chân dung | rõ mặt, nhìn thẳng, ánh sáng đều, không kính râm | — |

---

## 5. Bước 1 — Vẽ tờ tư thế nói (6 tư thế)

Gắn ảnh: **Image 1 = ảnh chân dung.** Prompt:

```text
Generate ONE image with your image generation tool. Do not write code, do not read or create files, do not copy the image anywhere — just generate the image and stop.

Image 1 is a real portrait photo of the person. Use it ONLY for their likeness ({LIKENESS}) — they must be clearly recognisable.

Make an ORIGINAL cartoon avatar character sheet of this person:
- Style: modern flat 2D vector cartoon, like a premium sticker / explainer-video mascot. Clean thick {OUTLINE} outlines, soft two-tone cel shading, slightly oversized head (head about 1/3 of the visible body), big friendly expressive eyes, natural skin tone (no colour tint on skin). Crisp, simple shapes, no texture, no gradients, no realistic rendering.
- Outfit: {OUTFIT}. {ACCENT} as the only accent.
- Framing: every pose is a HALF-BODY bust cut flat at mid-chest (like a character peeking up from the bottom edge of a phone screen), with both hands visible above the cut line when the pose uses them.
- Layout: landscape 3:2 image (1536x1024), 3 columns x 2 rows, six poses of the SAME character, same size, same scale, evenly spaced with clear white space between poses, each on a plain pure white background (#FFFFFF), no shadows on the background, no borders, no text, no labels, no logos.
  1. Presenting: one open palm held out to the side at shoulder height, smiling while talking (mouth slightly open).
  2. Pointing up: index finger pointing up and to the upper-left at something above, confident look.
  3. Thumbs up: one thumbs up near the chest, warm grin.
  4. Thinking: hand on chin, one eyebrow raised, curious look to the side.
  5. Pointing to the side: arm extended, index finger pointing horizontally to the left at something beside them, friendly look.
  6. Arms crossed: arms folded across the chest, confident closed-mouth smile.
Keep the face identical across all six poses.
```

Tên khi cắt (bước 3), theo thứ tự hàng trên trái → phải rồi hàng dưới: `gioi-thieu` `chi-len` `like` `suy-nghi` `chi-ngang` `khoanh-tay`.

**Người dùng duyệt:** nhận ra mặt mình chưa? · 6 tư thế cùng cỡ đầu? · nền trắng, không chữ? · tay không chạm mép, không dính tư thế bên cạnh? Chưa đạt → vẽ lại kèm **một** câu sửa cụ thể (vd *"make the jaw slightly narrower"*), đừng sửa nhiều thứ một lúc.

## 6. Bước 2 — Vẽ tờ cảm xúc (6 tư thế)

Gắn ảnh: **Image 1 = tờ bước 1 đã duyệt · Image 2 = ảnh chân dung.** Prompt:

```text
Generate ONE image with your image generation tool. Do not write code, do not read or create files, do not copy the image anywhere — just generate the image and stop.

Image 1 is an approved character sheet of an original cartoon character (a cartoon version of the person in Image 2). Draw a NEW sheet of the SAME character in EXACTLY the same style: flat 2D vector cartoon, clean thick {OUTLINE} outlines, soft two-tone cel shading, slightly oversized head, natural skin tone, {LIKENESS}, {OUTFIT}, {ACCENT}. The face must be identical to Image 1 — same person, same proportions. The character is {PERSONA}: emotions are clear but restrained, not wildly exaggerated; mouths stay modest in size.

Layout: landscape 3:2 image (1536x1024), 3 columns x 2 rows, six poses, each a HALF-BODY bust cut flat at mid-chest, same head size in every pose (the head is the same size as in Image 1), every hand fully inside its own cell, clear white space between poses, plain pure white background (#FFFFFF), no background shadows, no borders, no text, no labels, no effect lines.
  1. Waving hello: one hand raised beside the head, palm open, friendly smile, mouth closed.
  2. Sad / disappointed: eyebrows tilted up in the middle, eyes looking down, small downturned closed mouth, shoulders slightly dropped, one hand rubbing the back of the neck.
  3. Shocked: both hands on the sides of the head, eyes wide, eyebrows high, mouth in a small open "o".
  4. Celebrating: both fists raised above the shoulders, big happy closed-eye smile with mouth slightly open.
  5. Shrug: both palms up at chest height, eyebrows raised, uncertain lopsided closed-mouth smile.
  6. Amazed and touched: one hand flat on the chest, eyes bright, eyebrows up, warm closed-mouth smile.
Keep the face identical across all six poses.
```

Tên khi cắt: `vay-chao` `buon` `soc` `an-mung` `nhun-vai` `xuc-dong`.

**Tờ theo chủ đề (làm sau, khi video cần):** dùng đúng prompt bước 2, chỉ thay 6 dòng tư thế. Ý tưởng đã dùng: cầm điện thoại chỉ vào màn · hai tay cầm điện thoại ngạc nhiên · cầm điện thoại + like · giơ một ngón ("một lưu ý") · cầm điều khiển TV chĩa lên · chỉ xuống góc dưới · giơ 3 ngón ("bước ba") · ra dấu OK. Đồ vật luôn ghi *"blank light grey screen, no text, no logo"*.

---

## 7. Bước 3 — Cắt tờ thành từng tư thế

```bash
uv run -q --with pillow --with numpy --with scipy python3 scripts/cat-to.py to/to-1.png bo gioi-thieu chi-len like suy-nghi chi-ngang khoanh-tay
uv run -q --with pillow --with numpy --with scipy python3 scripts/cat-to.py to/to-2.png bo vay-chao buon soc an-mung nhun-vai xuc-dong
```

Ra `bo/<tên>-goc.png` + `bo/cat.json`. Báo *"thấy 5 cụm, cần 6"* → hai tư thế dính nhau hoặc tờ có vết lạ → vẽ lại tờ.
Cách B: tải tờ + `cat-to.py` lên ChatGPT, nhờ chạy, tải về cả thư mục `bo/` dạng zip.

## 8. Bước 4 — Vẽ dạng miệng và mắt nhắm

Mỗi lượt: gắn **một** ảnh `bo/<tư thế>-goc.png` → AI vẽ lại y hệt, chỉ đổi miệng (hoặc mắt).

| Loại tư thế | Vẽ dạng nào | Số lượt |
|---|---|---|
| 3 tư thế nói chính (`gioi-thieu` `chi-len` `like`) | đủ 8 dạng miệng + `mat-nham` | 9 / tư thế |
| Tư thế còn lại | `mieng-dong` `mieng-he` `mieng-mo` `mieng-tron` + `mat-nham` | 5 / tư thế |
| Tư thế mắt đã híp sẵn (`an-mung`) | bỏ `mat-nham` | 4 |

12 tư thế = 3 × 9 + 8 × 5 + 4 = 71 lượt. Số đo thật: một lượt Codex ≈ 36–60 giây; 15 lượt chạy 6 song song ≈ 2,5 phút → cả bộ ước ≈ 12 phút. Muốn thử nhanh: làm 1 tư thế × 5 lượt, qua bước 5–7 thấy ổn rồi mới làm hết.

Khung prompt chung — thay `{CHANGE}` bằng một dòng ở bảng dưới, `{PERSONA}` lấy từ phiếu:

```text
Edit Image 1 with your image generation tool. Do not write code, do not read or create files, do not copy the image anywhere — just generate the edited image and stop.

Image 1 is a flat 2D cartoon character on a pure white background. Produce the SAME image, square 1024x1024, with IDENTICAL framing, size, position, pose, hands, clothes, colours, outline thickness and drawing style. Do not move, zoom, crop or re-centre anything. Keep the head, hair, face shape, jaw, chin, nose, ears and skin shading exactly the same, and keep the character's current EMOTION exactly as it is (same eyebrows, same cheeks).

{CHANGE}

The character is {PERSONA} — restrained and natural, never cartoonishly exaggerated; keep the mouth a normal relaxed width.

Pure white background, no text, no shadow on the background.
```

| Dạng (tên tệp) | Nghĩa | Dòng thay vào `{CHANGE}` |
|---|---|---|
| `mieng-dong` | khép | Change ONLY the mouth: CLOSED — lips gently together, no teeth visible, no gap between the lips, shaped to match the current emotion. Keep the eyes exactly as they are. |
| `mieng-he` | hé nhẹ khi nói | Change ONLY the mouth: lips just slightly parted while speaking — a very small, narrow opening, only a thin sliver of the top teeth visible, shaped to match the current emotion. Keep the eyes exactly as they are. |
| `mieng-mo` | mở vừa (a) | Change ONLY the mouth: moderately open while speaking a vowel calmly — a modest oval opening, the top teeth visible, a little dark space below, NO tongue visible, jaw only slightly lowered. Keep the eyes exactly as they are. |
| `mieng-tron` | tròn (o) | Change ONLY the mouth: lips softly rounded for an 'o' sound — a small, gentle rounded opening, lips relaxed and only slightly forward, NOT puckered or kissy. Keep the eyes exactly as they are. |
| `mieng-rang` | lộ răng (i, e, s) | Change ONLY the mouth: saying 'ee' — lips slightly apart in a gentle smile, upper and lower teeth together and visible, no dark gap, no tongue. Keep the eyes exactly as they are. |
| `mieng-chu` | chu nhẹ (u, w) | Change ONLY the mouth: saying 'oo' — lips gently pushed forward into a small round opening, smaller than an 'o', no teeth visible. Keep the eyes exactly as they are. |
| `mieng-rang-moi` | răng chạm môi (ph, v) | Change ONLY the mouth: saying 'f' or 'v' — upper front teeth resting lightly on the lower lip, mouth only slightly open. Keep the eyes exactly as they are. |
| `mieng-luoi` | đầu lưỡi chạm răng (l, n) | Change ONLY the mouth: saying 'l' or 'n' — mouth slightly open, upper teeth visible and the tip of the tongue just touching behind the upper teeth, small and subtle. Keep the eyes exactly as they are. |
| `mat-nham` | mắt nhắm (chớp) | Change ONLY the eyes: BOTH eyes CLOSED in a natural blink — upper eyelids fully down, shown as soft curved lash lines in the outline colour; eyebrows unchanged. Keep the mouth exactly as it is. |

**Cách A:**

```bash
python3 scripts/tao-prompt.py "a calm, composed businessman" prompts      # 9 tệp prompt, thay {PERSONA} của bạn
cat > viec.txt <<'EOF'
gioi-thieu mieng-dong
gioi-thieu mieng-he
buon mat-nham
EOF
bash scripts/ve-hang-loat.sh bo sua prompts < viec.txt                     # mỗi dòng "<tư thế> <dạng>"
```

`viec.txt` ghi đủ các cặp theo bảng số lượt. Chạy lại chỉ vẽ phần còn thiếu.

**Cách B:** với từng lượt, tải `<tư thế>-goc.png` lên ChatGPT, dán prompt đã thay `{CHANGE}`, tải ảnh về, đặt tên **đúng** `sua/<tư thế>-<dạng>.png` (vd `sua/chi-len-mieng-he.png`). Yêu cầu ảnh vuông. Thấy ChatGPT bắt đầu đổi mặt, đổi khung → mở cuộc chat mới.

## 9. Bước 5 — Khớp ảnh, cắt miếng vá

```bash
uv run -q --with pillow --with numpy --with scipy --with opencv-python-headless python3 scripts/khop.py --bo bo --sua sua
# chỉ làm lại vài tư thế:  … --tu-the chi-len,buon
```

Đọc kết quả in ra:

- `buon mặt (318, 259, 711, 668)` — ô tìm được quanh mặt (khung 1024). Ô không trùm mặt → chỉnh `DA_MAT` trong `khop.py` (mục 13).
- `mieng-he: dời +0.0,-0.6 px · co 1.000` — AI vẽ lệch bao nhiêu, code đã khớp lại. Lệch vài px là bình thường.
- `không thấy vùng đổi: mieng-dong` — miệng khép giống hệt ảnh gốc nên không cần miếng vá. **Đúng, không phải lỗi.**
- `thiếu buon-mieng-rang.png` — tư thế đó không vẽ dạng này; khi dựng sẽ mượn dạng gần nhất.

## 10. Bước 6 — Soi bằng mắt

```bash
uv run -q --with pillow python3 scripts/soi.py bo soi.png && open soi.png      # Windows: start soi.png
```

Mỗi hàng một tư thế, mỗi ô một dạng (phóng quanh mặt). Đạt khi: không có vệt chữ nhật quanh miệng · mặt giống nhau giữa các ô · miệng nhỏ đúng tính cách · mắt nhắm đủ **hai** mắt. Ô nào sai → xoá ảnh đó trong `sua/`, vẽ lại (bước 4), chạy lại bước 5 với `--tu-the <tư thế>`.

## 11. Bước 7 — Cho nhân vật nói

**1. Giọng → mốc miệng.**

```bash
RHUBARB=<đường tới tệp rhubarb> bash scripts/nhep-moi.sh giong.wav rhubarb.json
```

`-r phonetic` (nhận theo âm, không cần từ điển tiếng Anh) nên dùng được cho giọng tiếng Việt. Rhubarb trả 9 mã, đổi sang dạng miệng:

| Rhubarb | Âm | Dạng miệng | Tư thế thiếu dạng này thì mượn |
|---|---|---|---|
| A, X | m b p · nghỉ | `dong` | — |
| B | k s t, i / e | `rang` | `he` |
| C | e, a ngắn | `he` | — |
| D | a to | `mo` | — |
| E | o | `tron` | — |
| F | u w | `chu` | `tron` |
| G | ph v | `rang-moi` | `he` |
| H | l n | `luoi` | `he` |

**2. Xem thử.** Đặt `xem-thu.html` (mục 14) cạnh `bo/`, `giong.wav`, `rhubarb.json`; sửa bảng `TU_THE` (giây bắt đầu → tư thế); chạy trong thư mục `nhan-vat/`:

```bash
python3 -m http.server 8765        # rồi mở http://localhost:8765/xem-thu.html , bấm phát
# chụp kiểm một khung hình đứng yên: http://localhost:8765/xem-thu.html?t=4.2
```

**3. Dựng video thật** — công cụ dựng nào ghép lớp ảnh theo thời gian cũng được (HyperFrames, Remotion — dựng video bằng HTML; hoặc phần mềm dựng có keyframe). Cách đã chạy thật:

- **Lớp:** `<tư thế>.png` dưới cùng; miếng vá đặt đúng toạ độ trong `vung.json` (khung 1024), mỗi lúc chỉ hiện **một** miếng miệng; đổi miệng là cắt cứng, không mờ dần.
- **Mỗi câu một tư thế:** đổi tư thế ngay đầu câu (sớm 0,12 giây), nảy nhẹ (phóng 0,96 → 1 trong 0,16 giây). Câu gọi tên → `chi-len`; câu mô tả → `gioi-thieu`; chốt → `like`; tin xấu → `buon`; con số gây sốc → `soc`; lưu ý → `nhun-vai`; kêu gọi → `an-mung`.
- **Không nhảy khi đổi tư thế:** cỡ = hằng số / hệ số trong `cat.json`; đặt mọi tư thế sao cho tâm miệng `_neo` cùng một điểm x; đáy người chạm đáy khung.
- **Chớp mắt:** bật `mat-nham` 0,1 giây, cách nhau 3,3–4 giây (đổi nhịp cho tự nhiên), tránh 0,2 giây quanh lúc đổi tư thế.
- **Sống động:** cả nhân vật nhún lên xuống 6 px (chu kỳ 1,3 giây) và nghiêng 0,8° (chu kỳ 1,9 giây).
- **Nét cảm xúc** quanh đầu (vẽ bằng SVG — hình vector — màu viền): sốc = tia toả quanh đầu · buồn = giọt mồ hôi rơi + 3 vạch đứt trên đầu · vui = sao lấp lánh màu thương hiệu · lưỡng lự = hai dấu "?". Giữ trong khung, đừng để lòi ra mép.
- **Bố cục Reel 9:16:** nhân vật đứng góc dưới, đè lên góc khung nội dung; phần dưới màn hình không để trống.

## 12. Thêm tư thế sau này

1. Vẽ tờ mới bằng prompt bước 2 (Image 1 = tờ cũ đã duyệt, Image 2 = chân dung), đổi 6 dòng tư thế.
2. Cắt: `cat-to.py` với tên mới — hệ số ghi thêm vào `cat.json` cũ, không ghi đè tư thế cũ. Tên mới không trùng tên cũ.
3. Vẽ miệng / mắt (bước 4) → `khop.py --tu-the <các tư thế mới>` (tư thế cũ giữ nguyên) → soi (bước 6).

## 13. Lỗi đã gặp → cách sửa

| Gặp | Sửa |
|---|---|
| Miệng to, há thấy lưỡi, chu môi kiểu hôn | prompt có câu "restrained … normal relaxed width" (đã có trong khung); vẽ lại dạng đó |
| Vệt da sáng hình chữ nhật quanh miệng | không dán cả ô chữ nhật — `khop.py` chỉ lấy đúng vùng đổi, mép mờ, chỉnh màu da theo mép |
| AI vẽ lại cả ảnh, lệch hoặc phóng nhẹ dù đã dặn giữ nguyên | bình thường — `khop.py` khớp ảnh về ảnh gốc trước khi cắt |
| Code nhận nhầm bàn tay là mặt | `khop.py` chọn cụm da có nhiều "lỗ" nhất (mắt, lông mày, miệng — tay không có lỗ); vẫn sai → chỉnh `DA_MAT` |
| Da nhân vật đậm hoặc rất trắng → ô "mặt" sai, mọi dạng "không thấy vùng đổi" | lấy màu má trên ảnh `-goc.png`, đặt `DA_MAT` quanh màu đó ± 40 mỗi kênh |
| Đổi tư thế, nhân vật nhảy ngang hoặc to nhỏ | đặt theo `_neo` cùng một x, cỡ = hằng số / hệ số `cat.json` |
| Tư thế không nhép môi được | tư thế mới có `-goc.png`, chưa có miếng miệng → làm bước 4–5 cho nó, hoặc đừng dùng |
| `cat-to.py` báo số cụm sai | hai tư thế dính nhau / tay chạm mép → vẽ lại tờ, nhấn "clear white space between poses" |
| Da nhân vật ngả màu thương hiệu | "natural skin tone (no colour tint on skin)" |
| ChatGPT trả ảnh không vuông | ghi rõ "square 1024x1024"; ảnh dọc / ngang bị ép về vuông sẽ méo → vẽ lại |
| Codex CLI không vẽ mà đọc tài liệu dự án rồi dừng | chạy Codex trong thư mục trống (`ve-anh.py` đã làm) |
| Codex báo "a value is required for '--image'" | không truyền `--image` rỗng; nhiều ảnh = một cờ, ngăn bằng dấu phẩy, prompt qua stdin (`ve-anh.py` đã làm) |
| Chạy Codex nền bằng `( … &)` → tiến trình bị tắt, không có ảnh | dùng `ve-hang-loat.sh`, hoặc `lệnh1 & lệnh2 & wait` |
| Rhubarb macOS không chạy trên Mac chip M | `softwareupdate --install-rosetta` |

---

## 14. Code — tách mỗi khối thành một tệp trong `scripts/` (riêng `xem-thu.html` đặt ở `nhan-vat/`)

Mọi tệp đã chạy thử trên bộ nhân vật Tony Hoang ngày 31/10/2026: `cat-to.py` và `khop.py` cho ra ảnh giống hệt bộ đang dùng; `ve-anh.py` vẽ một miệng qua Codex trong 36 giây; `xem-thu.html` chụp kiểm đúng chớp mắt, đổi miệng, đổi tư thế.

### `scripts/tao-prompt.py`

```python
"""Tạo 9 tệp prompt sửa miệng / mắt (khung chung + một dòng thay đổi) cho nhân vật của bạn.

Chạy:  python3 tao-prompt.py "<PERSONA>" <thư mục prompt>
       vd  python3 tao-prompt.py "a calm, composed businessman" prompts
Ra: <thư mục prompt>/mieng-dong.md … mieng-luoi.md · mat-nham.md — dùng với ve-hang-loat.sh.
"""
import sys
from pathlib import Path

KHUNG = """Edit Image 1 with your image generation tool. Do not write code, do not read or create files, do not copy the image anywhere — just generate the edited image and stop.

Image 1 is a flat 2D cartoon character on a pure white background. Produce the SAME image, square 1024x1024, with IDENTICAL framing, size, position, pose, hands, clothes, colours, outline thickness and drawing style. Do not move, zoom, crop or re-centre anything. Keep the head, hair, face shape, jaw, chin, nose, ears and skin shading exactly the same, and keep the character's current EMOTION exactly as it is (same eyebrows, same cheeks).

{CHANGE}

The character is {PERSONA} — restrained and natural, never cartoonishly exaggerated; keep the mouth a normal relaxed width.

Pure white background, no text, no shadow on the background.
"""

GIU_MAT = " Keep the eyes exactly as they are."
DOI = {
    "mieng-dong": "Change ONLY the mouth: CLOSED — lips gently together, no teeth visible, no gap between the lips, shaped to match the current emotion." + GIU_MAT,
    "mieng-he": "Change ONLY the mouth: lips just slightly parted while speaking — a very small, narrow opening, only a thin sliver of the top teeth visible, shaped to match the current emotion." + GIU_MAT,
    "mieng-mo": "Change ONLY the mouth: moderately open while speaking a vowel calmly — a modest oval opening, the top teeth visible, a little dark space below, NO tongue visible, jaw only slightly lowered." + GIU_MAT,
    "mieng-tron": "Change ONLY the mouth: lips softly rounded for an 'o' sound — a small, gentle rounded opening, lips relaxed and only slightly forward, NOT puckered or kissy." + GIU_MAT,
    "mieng-rang": "Change ONLY the mouth: saying 'ee' — lips slightly apart in a gentle smile, upper and lower teeth together and visible, no dark gap, no tongue." + GIU_MAT,
    "mieng-chu": "Change ONLY the mouth: saying 'oo' — lips gently pushed forward into a small round opening, smaller than an 'o', no teeth visible." + GIU_MAT,
    "mieng-rang-moi": "Change ONLY the mouth: saying 'f' or 'v' — upper front teeth resting lightly on the lower lip, mouth only slightly open." + GIU_MAT,
    "mieng-luoi": "Change ONLY the mouth: saying 'l' or 'n' — mouth slightly open, upper teeth visible and the tip of the tongue just touching behind the upper teeth, small and subtle." + GIU_MAT,
    "mat-nham": "Change ONLY the eyes: BOTH eyes CLOSED in a natural blink — upper eyelids fully down, shown as soft curved lash lines in the outline colour; eyebrows unchanged. Keep the mouth exactly as it is.",
}

if __name__ == "__main__":
    persona, ra = sys.argv[1], Path(sys.argv[2]).expanduser()
    ra.mkdir(parents=True, exist_ok=True)
    for ten, dong in DOI.items():
        (ra / f"{ten}.md").write_text(KHUNG.format(CHANGE=dong, PERSONA=persona))
        print("ghi", ra / f"{ten}.md")
```

### `scripts/ve-anh.py`

```python
#!/usr/bin/env python3
"""Một prompt (+ ảnh gắn kèm) → một ảnh, vẽ bằng Codex CLI đăng nhập tài khoản ChatGPT (dùng gói ChatGPT, không tốn tiền API).

Chạy:  uv run -q --with pillow python3 ve-anh.py --prompt p.md --ra ra.png --anh a.png [--anh b.png]
Ảnh gắn theo thứ tự Image 1, Image 2… trong prompt. Codex lưu ảnh ở ~/.codex/generated_images/<phiên>/, script lấy ảnh mới nhất về --ra.
Codex chạy trong một thư mục trống: chạy trong thư mục có AGENTS.md thì Codex đọc luật ở đó rồi có khi bỏ việc vẽ.
"""
import argparse
import glob
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from PIL import Image

GEN = Path.home() / ".codex/generated_images"
ap = argparse.ArgumentParser()
ap.add_argument("--prompt", required=True)
ap.add_argument("--ra", required=True)
ap.add_argument("--anh", action="append", default=[], help="ảnh gắn kèm, đúng thứ tự Image 1, 2…")
ap.add_argument("--cho", type=int, default=900, help="số giây chờ tối đa")
a = ap.parse_args()

cwd = Path(tempfile.mkdtemp(prefix="ve-anh-"))
log = cwd.parent / (cwd.name + ".log")
cmd = ["codex", "exec", "--skip-git-repo-check", "-C", str(cwd), "-s", "workspace-write"]
if a.anh:   # một cờ --image, các ảnh cách nhau dấu phẩy; không có ảnh thì bỏ hẳn cờ (--image "" bị Codex từ chối)
    cmd += ["--image", ",".join(str(Path(p).expanduser().resolve()) for p in a.anh)]
cmd += ["-"]   # prompt đi qua stdin — viết prompt ngay sau --image thì cờ nuốt luôn prompt
proc = subprocess.Popen(cmd, stdin=open(a.prompt, "rb"), stdout=open(log, "wb"), stderr=subprocess.STDOUT)
sid, het = None, time.time() + a.cho
while time.time() < het:
    m = re.search(r"session id:\s*([0-9a-f-]{36})", log.read_text(errors="ignore"))
    sid = m.group(1) if m else sid
    if proc.poll() is not None:
        break
    time.sleep(5)
if proc.poll() is None:
    proc.terminate()
if not sid:
    sys.exit(f"Codex không mở được phiên — xem {log}")
files = sorted(glob.glob(str(GEN / sid / "*.png")), key=os.path.getmtime)
if not files:
    sys.exit(f"Codex không trả ảnh — xem {log}")
Path(a.ra).expanduser().parent.mkdir(parents=True, exist_ok=True)
Image.open(files[-1]).convert("RGB").save(Path(a.ra).expanduser())   # bỏ kênh trong suốt giả
print("lưu", a.ra, "← ", files[-1])
```

### `scripts/ve-hang-loat.sh`

```bash
#!/bin/bash
# Vẽ hàng loạt dạng miệng / mắt nhắm cho các tư thế bằng ve-anh.py, chạy song song (mặc định 6 lượt một lúc; SONG=4 để đổi).
#   bash ve-hang-loat.sh <thư mục bộ> <thư mục ảnh sửa> <thư mục prompt> < viec.txt
#   viec.txt: mỗi dòng "<tư thế> <dạng>", vd "chi-len mieng-he" → gắn <bộ>/chi-len-goc.png + prompt <thư mục prompt>/mieng-he.md
#   Ra: <thư mục ảnh sửa>/<tư thế>-<dạng>.png — có rồi thì bỏ qua (chạy lại chỉ vẽ phần thiếu). Mỗi lượt ≈ 40–60 giây.
set -euo pipefail
BO="${1:?thiếu thư mục bộ}"; SUA="${2:?thiếu thư mục ảnh sửa}"; PR="${3:?thiếu thư mục prompt}"; SONG="${SONG:-6}"
VE="$(cd "$(dirname "$0")" && pwd)/ve-anh.py"
mkdir -p "$SUA"
mot() {  # $1 tư thế · $2 dạng
  [ -f "$SUA/$1-$2.png" ] && { echo "có rồi: $1-$2"; return 0; }
  uv run -q --with pillow python3 "$VE" --prompt "$PR/$2.md" --ra "$SUA/$1-$2.png" --anh "$BO/$1-goc.png" > "$SUA/.$1-$2.log" 2>&1 \
    && echo "xong: $1-$2" || echo "LỖI: $1-$2 (xem $SUA/.$1-$2.log)"
}
export -f mot; export BO SUA PR VE
echo "bắt đầu $(date +%H:%M:%S)"
grep -v '^\s*$' | xargs -P "$SONG" -L 1 bash -c 'mot "$0" "$1"'
echo "hết $(date +%H:%M:%S)"
```

### `scripts/cat-to.py`

```python
"""Cắt một tờ nhiều tư thế (nền trắng) thành từng ảnh vuông 1024 × 1024, đáy người chạm đáy khung.

Chạy:  uv run -q --with pillow --with numpy --with scipy python3 cat-to.py <tờ.png> <thư mục bộ> <tên 1> <tên 2> …
Tên xếp theo thứ tự: hàng trên trái → phải, rồi hàng dưới trái → phải. Số tư thế trên tờ phải bằng số tên.
Ra: <bộ>/<tên>-goc.png + hệ số phóng từng tư thế trong <bộ>/cat.json (để mọi tư thế hiện cùng cỡ đầu).
"""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

to = np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(int)
BO = Path(sys.argv[2]).expanduser(); BO.mkdir(parents=True, exist_ok=True)
ten = sys.argv[3:]
cat = json.loads((BO / "cat.json").read_text()) if (BO / "cat.json").exists() else {}
ve = ndimage.binary_dilation(to.min(axis=2) <= 236, iterations=2)    # điểm có vẽ (không phải nền trắng)
nhan, n = ndimage.label(ve)
co = ndimage.sum(ve, nhan, range(1, n + 1))
lon = [i + 1 for i, c in enumerate(co) if c > co.max() * 0.2]        # bỏ vết bẩn nhỏ
hop = [ndimage.find_objects((nhan == i).astype(int))[0] for i in lon]
hop = [(s[1].start, s[0].start, s[1].stop, s[0].stop) for s in hop]
H = to.shape[0]
hop.sort(key=lambda b: (b[3] > H * 0.55, b[0]))      # hàng trên rồi hàng dưới, trái sang phải
assert len(hop) == len(ten), f"thấy {len(hop)} cụm, cần {len(ten)} (hai tư thế dính nhau, hoặc tờ có vết lạ)"
for t, (x0, y0, x1, y1) in zip(ten, hop):
    o = Image.fromarray(to[y0:y1, x0:x1].astype(np.uint8))
    s = min(1000 / o.width, 1000 / o.height)
    o = o.resize((round(o.width * s), round(o.height * s)), Image.LANCZOS)
    k = Image.new("RGB", (1024, 1024), "white")
    k.paste(o, ((1024 - o.width) // 2, 1024 - o.height))
    k.save(BO / f"{t}-goc.png")
    cat[t] = round(s, 3)
    print(t, (x0, y0, x1, y1), "phóng", round(s, 3))
(BO / "cat.json").write_text(json.dumps(cat, ensure_ascii=False, indent=1))
```

### `scripts/khop.py`

```python
"""Ảnh gốc từng tư thế + ảnh AI sửa (miệng / mắt) → thân nền trong + miếng vá chỉ vùng miệng, vùng mắt.

Chạy:  uv run -q --with pillow --with numpy --with scipy --with opencv-python-headless python3 khop.py --bo <thư mục bộ> --sua <thư mục ảnh sửa> [--tu-the a,b]

Trong <bộ>: <tư thế>-goc.png (cắt bằng cat-to.py) · cat.json.   Ảnh sửa: <sua>/<tư thế>-<dạng>.png, vd chi-len-mieng-he.png, chi-len-mat-nham.png
Ra trong <bộ>: <tư thế>.png (thân, nền trong) · <tư thế>-<dạng>.png (miếng vá RGBA, mép mờ theo đúng vùng đổi)
               · vung.json (toạ độ từng miếng vá + "_neo" = tâm miệng từng tư thế).
AI vẽ lại cả ảnh dù chỉ xin sửa miệng → mỗi ảnh sửa được khớp (affine, ECC) về ảnh gốc trước, rồi chỉ lấy vùng khác nhau.
--tu-the: chỉ làm lại các tư thế này; tư thế khác giữ nguyên (đọc vung.json cũ).
"""
import argparse
import json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument("--bo", required=True); ap.add_argument("--sua", required=True); ap.add_argument("--tu-the")
A = ap.parse_args()
NV, CX = Path(A.bo).expanduser(), Path(A.sua).expanduser()
MIENG = ["mieng-dong", "mieng-he", "mieng-mo", "mieng-tron", "mieng-rang", "mieng-chu", "mieng-rang-moi", "mieng-luoi"]
MAT = ["mat-nham"]
# Màu da để tìm mặt (R, G, B: thấp < màu < cao). Đúng cho da vàng sáng; da đậm hay rất trắng thì lấy màu má
# trên ảnh -goc.png rồi nới mỗi kênh ± 40. Dấu hiệu sai: dòng "mặt (…)" in ra không trùm khuôn mặt.
DA_MAT = dict(r=(200, 256), g=(140, 225), b=(100, 200))
DEP = 14   # px nới quanh vùng khác
MO = 9     # px mép mờ


def doc(p):
    im = Image.open(p).convert("RGB")
    if im.size != (1024, 1024):
        im = im.resize((1024, 1024), Image.LANCZOS)
    return np.asarray(im).astype(np.float32)


def khop(goc, bien):
    """Khớp ảnh sửa về ảnh gốc bằng ECC affine trên ảnh xám thu nhỏ."""
    g = cv2.cvtColor(goc.astype(np.uint8), cv2.COLOR_RGB2GRAY)
    b = cv2.cvtColor(bien.astype(np.uint8), cv2.COLOR_RGB2GRAY)
    w = np.eye(2, 3, dtype=np.float32)
    s = 0.5
    gs, bs = cv2.resize(g, None, fx=s, fy=s), cv2.resize(b, None, fx=s, fy=s)
    try:
        _, w = cv2.findTransformECC(gs, bs, w, cv2.MOTION_AFFINE,
                                    (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
    except cv2.error:
        pass
    w[:, 2] /= s
    out = cv2.warpAffine(bien, w, (1024, 1024), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP,
                         borderMode=cv2.BORDER_REPLICATE)
    return out, w


def vung_khac(goc, bien, mat_na):
    """Các cụm khác nhau rõ (bỏ nét lệch 1–2 px) trong vùng mặt → (hộp, mặt nạ alpha mềm 0–1)."""
    d = np.abs(goc - bien).max(axis=2)
    d = ndimage.gaussian_filter(d, 2) * mat_na
    m = ndimage.binary_opening(d > 38, iterations=3)
    nhan, n = ndimage.label(m)
    if n == 0:
        return None, None
    co = ndimage.sum(m, nhan, range(1, n + 1))
    giu = [i + 1 for i, c in enumerate(co) if c >= max(120, co.max() * 0.15)]
    m = np.isin(nhan, giu)
    m = ndimage.binary_fill_holes(ndimage.binary_dilation(ndimage.binary_closing(m, iterations=6), iterations=DEP))
    a = np.clip(ndimage.gaussian_filter(m.astype(np.float32), MO / 2) * 1.6 - 0.3, 0, 1)
    ys, xs = np.where(a > 0.004)
    if len(xs) == 0:          # đổi quá nhỏ (vd miệng khép giống hệt ảnh gốc) → không cần miếng vá
        return None, None
    return [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1], a


def nen_trong(rgb):
    """Nền trắng nối với mép ảnh → trong suốt; viền chống răng cưa tách khỏi trắng."""
    mn = rgb.min(axis=2)
    trang = mn > 232
    nhan, _ = ndimage.label(trang)
    mep = set(np.unique(np.concatenate([nhan[0], nhan[-1], nhan[:, 0], nhan[:, -1]]))) - {0}
    nen = np.isin(nhan, list(mep))
    nen[-1, :] = False  # đáy là đường cắt ngực, không phải nền
    a = np.where(nen, 0.0, 1.0)
    vien = ndimage.binary_dilation(nen, iterations=2) & ~nen
    av = np.clip((255 - mn) / 150.0, 0, 1)
    a = np.where(vien, av, a)
    c = np.where(a[..., None] > 0.02, (rgb - (1 - a[..., None]) * 255) / np.maximum(a[..., None], 0.02), 0)
    return np.dstack([np.clip(c, 0, 255), a * 255]).astype(np.uint8)


def mieng_va(goc, bien, hop, a):
    """Miếng vá RGBA trong hộp: alpha theo đúng vùng đổi; màu da chỉnh theo dải da ở mép vùng."""
    x0, y0, x1, y1 = hop
    g, b, a = goc[y0:y1, x0:x1], bien[y0:y1, x0:x1].copy(), a[y0:y1, x0:x1]
    da = (g[..., 0] > 190) & (g[..., 1] > 130) & (g[..., 2] > 90) & (g.min(axis=2) < 232)
    dai = (a > 0.05) & (a < 0.7) & da                    # dải da nơi miếng vá hoà vào ảnh gốc
    if dai.sum() > 200:
        b += np.clip(g[dai].mean(axis=0) - b[dai].mean(axis=0), -25, 25)
    return np.dstack([np.clip(b, 0, 255), a * 255]).astype(np.uint8)


def cua(tt, k):
    """Khoá k trong vung.json là của tư thế tt (không nhầm "dien-thoai" với "dien-thoai-wow")."""
    return k.startswith(tt + "-") and k[len(tt) + 1:].split("-")[0] in ("mieng", "mat")


TAT_CA = sorted(f.name[:-len("-goc.png")] for f in NV.glob("*-goc.png"))
TU_THE = A.tu_the.split(",") if A.tu_the else TAT_CA
vung = json.loads((NV / "vung.json").read_text()) if (NV / "vung.json").exists() else {}
vung.setdefault("_neo", {})
for tt in TU_THE:
    for k in [k for k in vung if cua(tt, k)]:
        del vung[k]                      # làm lại tư thế này từ đầu
        (NV / f"{k}.png").unlink(missing_ok=True)
    goc = doc(NV / f"{tt}-goc.png")
    Image.fromarray(nen_trong(goc)).save(NV / f"{tt}.png")
    # vùng mặt: mọi thay đổi phải nằm trong đây (bỏ tay, áo)
    R, G, B = goc[..., 0], goc[..., 1], goc[..., 2]
    da = ((DA_MAT["r"][0] < R) & (R < DA_MAT["r"][1]) & (DA_MAT["g"][0] < G) & (G < DA_MAT["g"][1])
          & (DA_MAT["b"][0] < B) & (B < DA_MAT["b"][1]))
    nhan, n = ndimage.label(ndimage.binary_closing(da, iterations=4))
    co = ndimage.sum(da, nhan, range(1, n + 1))
    # mặt = cụm da lớn có nhiều "lỗ" nhất bên trong (mắt, lông mày, miệng) — tay cũng là da nhưng gần như không có lỗ;
    # tay giơ cao có thể cao hơn mặt, tay chỉ / tay đặt lên ngực có thể gần giữa hình hơn mặt
    lon = [i + 1 for i, c in enumerate(co) if c > co.max() * 0.25]
    mat = max(lon, key=lambda i: ndimage.binary_fill_holes(nhan == i).sum() - (nhan == i).sum())
    ys, xs = np.where(nhan == mat)
    fx0, fy0, fx1, fy1 = xs.min(), ys.min(), xs.max(), ys.max()
    mat_na = np.zeros((1024, 1024), np.float32)
    mat_na[fy0:fy1, fx0:fx1] = 1
    print(tt, "mặt", (int(fx0), int(fy0), int(fx1), int(fy1)))

    bien = {}
    for st in MIENG + MAT:
        f = CX / f"{tt}-{st}.png"
        if not f.exists():
            print("  thiếu", f.name)
            continue
        bien[st], w = khop(goc, doc(f))
        print(f"  {st}: dời {w[0, 2]:+.1f},{w[1, 2]:+.1f} px · co {w[0, 0]:.3f}")

    for nhom in (MIENG, MAT):
        for st in nhom:
            if st not in bien:
                continue
            # miệng chỉ ở nửa dưới mặt (cho phép cằm hạ xuống), mắt ở khoảng giữa trên
            na = mat_na.copy()
            gy = fy0 + (fy1 - fy0) * (0.55 if nhom is MIENG else 0.25)
            ly = min(1024, fy1 + 40) if nhom is MIENG else fy0 + (fy1 - fy0) * 0.62
            if nhom is MIENG:
                na[fy1:int(ly), fx0:fx1] = 1
            na[: int(gy)], na[int(ly):] = 0, 0
            hop, a = vung_khac(goc, bien[st], na)
            if hop is None:
                print("  không thấy vùng đổi:", st)
                continue
            Image.fromarray(mieng_va(goc, bien[st], hop, a)).save(NV / f"{tt}-{st}.png")
            vung[f"{tt}-{st}"] = hop
            print(f"  {st}: hộp {hop}")
    # neo = tâm miệng (hộp miệng khép): dùng để đặt các tư thế cùng một chỗ và vẽ nét cảm xúc quanh đầu
    hs = [vung[k] for k in (f"{tt}-mieng-dong", f"{tt}-mieng-he", f"{tt}-mieng-tron") if k in vung]
    if hs:
        h = hs[0]
        vung["_neo"][tt] = [(h[0] + h[2]) / 2, (h[1] + h[3]) / 2]

(NV / "vung.json").write_text(json.dumps(vung, indent=1))
print("ghi", NV / "vung.json")
```

### `scripts/soi.py`

```python
"""Ghép thân + từng miếng vá thành một tờ để soi bằng mắt: mỗi hàng một tư thế, mỗi ô một dạng (phóng quanh mặt).

Chạy:  uv run -q --with pillow python3 soi.py <thư mục bộ> <soi.png>
Nhìn: không có vệt chữ nhật quanh miệng · mặt giống nhau giữa các ô · miệng nhỏ, đúng tính cách · mắt nhắm khớp mặt.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw

BO, RA = Path(sys.argv[1]).expanduser(), Path(sys.argv[2]).expanduser()
vung = json.loads((BO / "vung.json").read_text())
O = 300   # cỡ ô trên tờ soi (px)
V = 420   # khung cắt quanh mặt (px trong khung 1024)
hang = []
for tt, (mx, my) in vung["_neo"].items():
    than = Image.open(BO / f"{tt}.png").convert("RGBA")
    hop = (int(mx) - V // 2, int(my) - V * 3 // 4, int(mx) + V // 2, int(my) + V // 4)
    o = [("than", than)]
    for k, h in vung.items():
        st = k[len(tt) + 1:]
        if k.startswith(tt + "-") and st.split("-")[0] in ("mieng", "mat"):
            x0, y0, x1, y1 = h
            anh = than.copy()
            anh.alpha_composite(Image.open(BO / f"{k}.png").convert("RGBA").resize((x1 - x0, y1 - y0)), (x0, y0))
            o.append((st, anh))
    cot = []
    for st, anh in o:
        nen = Image.new("RGBA", anh.size, "white"); nen.alpha_composite(anh)
        c = Image.new("RGB", (O, O + 22), "white")
        c.paste(nen.crop(hop).convert("RGB").resize((O, O), Image.LANCZOS), (0, 0))
        ImageDraw.Draw(c).text((6, O + 4), f"{tt} · {st}", fill=(40, 40, 40))
        cot.append(c)
    hang.append(cot)
W = max(len(c) for c in hang) * (O + 8)
to = Image.new("RGB", (W, len(hang) * (O + 30)), (235, 235, 240))
for i, cot in enumerate(hang):
    for j, c in enumerate(cot):
        to.paste(c, (j * (O + 8), i * (O + 30)))
to.save(RA)
print("ghi", RA, to.size)
```

### `scripts/nhep-moi.sh`

```bash
#!/bin/bash
# Giọng (.wav) → mốc dạng miệng A–H, X bằng Rhubarb Lip Sync (miễn phí, mã nguồn mở, chạy trên máy).
#   bash nhep-moi.sh <giong.wav> <rhubarb.json>      → {"mouthCues":[{"start","end","value"}…]}
# -r phonetic: nhận âm không cần từ điển tiếng Anh → dùng được cho giọng tiếng Việt. 1 phút giọng ≈ 2–5 giây chạy.
set -euo pipefail
WAV="${1:?thiếu tệp .wav}"; RA="${2:?thiếu tệp ra .json}"
R="${RHUBARB:-$(command -v rhubarb || true)}"
if [ ! -x "$R" ]; then
  echo "Chưa có Rhubarb. Tải bản 1.14.0 cho máy mình (macOS / Windows / Linux) ở" >&2
  echo "  https://github.com/DanielSWolf/rhubarb-lip-sync/releases/tag/v1.14.0" >&2
  echo "giải nén, rồi chạy lại với RHUBARB=<đường tới tệp rhubarb> bash nhep-moi.sh …" >&2
  exit 1
fi
"$R" -r phonetic -f json -o "$RA" "$WAV" >/dev/null 2>&1
python3 -c "import json,sys,collections; c=json.load(open(sys.argv[1]))['mouthCues']; print(len(c),'mốc ·',dict(collections.Counter(x['value'] for x in c)))" "$RA"
```

### `nhan-vat/xem-thu.html`

```html
<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>Xem thử nhân vật</title>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: #e9e9ee; font-family: system-ui, sans-serif; }
  #khung { position: absolute; left: 50%; top: 50%; width: 1080px; height: 1920px; background: #fff; overflow: hidden; }
  .tt { position: absolute; display: none; }
  .tt.hien { display: block; }
  .sc { position: absolute; left: 0; top: 0; width: 1024px; height: 1024px; transform-origin: 0 0; }
  .sc img { position: absolute; display: block; }
  .sc .than { left: 0; top: 0; width: 1024px; height: 1024px; }
  .m, .e { visibility: hidden; }
  .m.hien, .e.hien { visibility: visible; }
  #nut { position: fixed; left: 12px; bottom: 12px; z-index: 9; }
</style>
</head>
<body>
<div id="khung"></div>
<div id="nut"><audio id="am" src="giong.wav" controls></audio></div>
<script>
// ===== SỬA Ở ĐÂY =====
const BO = "bo/";                 // thư mục bộ nhân vật (có vung.json, cat.json)
const MOC = "rhubarb.json";       // mốc miệng do nhep-moi.sh tạo từ giong.wav
const TU_THE = [                  // [giây bắt đầu, tư thế] — mỗi câu một tư thế, chỉ dùng tư thế có miếng miệng
  [0, "chi-len"],
  [6, "buon"],
];
const KH = 1.03, NX = 540;        // cỡ nhân vật (cỡ = KH / hệ số cắt) · x của tâm miệng trên khung 1080
// ===== hết phần sửa =====
const MAP = { A: "dong", X: "dong", B: "rang", C: "he", D: "mo", E: "tron", F: "chu", G: "rang-moi", H: "luoi" };
const DU_PHONG = { rang: "he", chu: "tron", "rang-moi": "he", luoi: "he" };  // tư thế thiếu dạng này thì mượn dạng gần nhất
const khung = document.getElementById("khung"), am = document.getElementById("am");
const vua = () => { const k = Math.min(innerWidth / 1080, innerHeight / 1920); khung.style.transform = `translate(-50%, -50%) scale(${k})`; };
addEventListener("resize", vua); vua();

(async () => {
  const [vung, cat, moc] = await Promise.all([BO + "vung.json", BO + "cat.json", MOC].map(u => fetch(u).then(r => r.json())));
  const cues = moc.mouthCues;
  for (const tt of new Set(TU_THE.map(x => x[1]))) {
    const s = KH / cat[tt], [mx, my] = vung._neo[tt];
    const co = {};                // các miếng vá của tư thế này: "mieng-he" → [x0, y0, x1, y1]
    for (const [k, h] of Object.entries(vung)) {
      const st = k.slice(tt.length + 1);
      if (k.startsWith(tt + "-") && /^(mieng|mat)-/.test(st)) co[st] = h;
    }
    let html = `<img class="than" src="${BO}${tt}.png">`;
    for (const [st, [x0, y0, x1, y1]] of Object.entries(co)) {
      let cls = "e";
      if (st.startsWith("mieng-")) {
        const ten = st.slice(6), bu = Object.keys(DU_PHONG).filter(x => DU_PHONG[x] === ten && !co["mieng-" + x]);
        cls = "m " + [ten, ...bu].map(x => "m-" + x).join(" ");
      }
      html += `<img class="${cls}" src="${BO}${tt}-${st}.png" style="left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px">`;
    }
    const d = document.createElement("div");
    d.className = "tt"; d.id = "tt-" + tt;
    Object.assign(d.style, { left: NX - s * mx + "px", top: 1920 - s * 1024 + "px", width: 1024 * s + "px", height: 1024 * s + "px" });
    d.innerHTML = `<div class="sc" style="transform:scale(${s})">${html}</div>`;
    khung.appendChild(d);
  }
  const ve = t => {
    let tt = TU_THE[0][1], c = "X";
    for (const [a, x] of TU_THE) if (t >= a) tt = x;
    for (const q of cues) { if (q.start <= t) c = q.value; else break; }
    const chop = t % 3.3 > 1.2 && t % 3.3 < 1.3;    // chớp mắt 0,1 giây mỗi 3,3 giây
    document.querySelectorAll(".tt").forEach(d => d.classList.toggle("hien", d.id === "tt-" + tt));
    document.querySelectorAll(".m").forEach(e => e.classList.toggle("hien", e.classList.contains("m-" + MAP[c])));
    document.querySelectorAll(".e").forEach(e => e.classList.toggle("hien", chop));
  };
  const t0 = new URLSearchParams(location.search).get("t");   // ?t=4.2 → đứng yên ở giây 4,2 (để chụp kiểm)
  if (t0 !== null) { ve(parseFloat(t0)); document.getElementById("nut").remove(); return; }
  const lap = () => { ve(am.currentTime); requestAnimationFrame(lap); };
  lap();
})();
</script>
</body>
</html>
```

