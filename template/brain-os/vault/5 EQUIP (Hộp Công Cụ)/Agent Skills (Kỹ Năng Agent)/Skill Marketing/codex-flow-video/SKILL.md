---
name: codex-flow-video
version: 1.1.0
description: |
  Sản xuất video ngắn/explainer/presenter đồng nhất nhân vật theo quy trình đa-provider chuyển thể từ Higgsfield Skills:
  dùng ChatGPT Codex Image (`codex exec` image_gen) hoặc Google Flow Nano Banana 3 (0 credit) tạo ảnh keyframe & B-roll,
  sau đó dựng video đồng nhất nhân vật bằng Google Flow MCP (`Omni 1.2 Flash` / `Veo 3.1` / `extend`), ghép FFmpeg & phụ đề sạch trên máy.
  Dùng khi: làm video nhân vật nhất quán, video kiến thức mẹ và bé / chuyên gia (talking presenter + 3D B-roll),
  video faceless có giọng đọc, hoặc tạo ảnh nhân vật + biến thành video không phụ thuộc 1 provider duy nhất.
  Cũng dùng khi clone video TikTok/UGC bán hàng với nhân vật của chủ, nhất là khi tin nhắn có @nhân-vật / @bối-cảnh / @sản-phẩm (lấy từ AIOS).
argument-hint: "[link video / chủ đề] [@nhân-vật] [@bối-cảnh] [@sản-phẩm] [--ratio 9:16|16:9] [--duration <giây>]"
allowed-tools: Bash
---

# Codex + Flow Video Studio (Chuyển thể đa-provider từ Higgsfield Skills)

Quy trình 2 tầng tách biệt rõ **Khoá danh tính bằng ảnh (Hero Frame First)** và **Tạo chuyển động / lời thoại (Image-to-Video + Local Assembly)**, áp dụng các cổng kiểm soát chất lượng (QC Gates) học từ `higgsfield-skills` nhưng chạy hoàn toàn bằng:

1. **ChatGPT Codex Image** (`scripts/gen_image_codex.sh`) — mạnh về giữ mặt từ ảnh tham chiếu, bố cục chân thực, kiểm định ảnh bằng Vision.
2. **Google Flow — Nano Banana 3** (`scripts/gen_flow.mjs image`) — **0 credit**, hỗ trợ tối đa 3 ảnh tham chiếu (`--ref`), siêu nhanh cho keyframe, ảnh 3D minh hoạ và biến thể bối cảnh.
3. **Google Flow — Video** (`scripts/gen_flow.mjs video` & `extend`) — `Omni 1.2 Flash` (3–15s, tự đồng bộ khẩu hình + giọng nói + SFX, `first_frame` / `reference_images`) và `Veo 3.1`.
4. **Bộ script local FFmpeg/Python** (`scripts/compose_split_presenter.sh`, `scripts/assemble_blocks.sh`, `scripts/burn_captions.sh`, `scripts/check_voice.sh`, `scripts/trim_static_head.sh`, `scripts/validate_motion_script.py`).

## Bước 0 — Kiểm tra môi trường trước khi chạy

```bash
command -v codex ffmpeg ffprobe node python3
node "$SKILL_DIR/scripts/gen_flow.mjs" status
```

- Nếu Flow trả `inProject: false`: tạo dự án mới bằng `node "$SKILL_DIR/scripts/gen_flow.mjs" new-project --title "<tên dự án>"`.
- Lưu toàn bộ file trung gian trong thư mục làm việc riêng (không ghi vào thư mục skill).

## Bước 0.5 — Lấy nhân vật, bối cảnh, sản phẩm từ AIOS (@ tham chiếu)

Nhân vật, bối cảnh và sản phẩm nằm trong AIOS, không nằm trong skill. Chủ chọn bằng `@` trong tin nhắn, ví dụ:
`Clone https://www.tiktok.com/... với @bella-a ở @cop-xe-suv bán @quan-da-bao`.

1. Tin nhắn có `@` → gọi `mcp__aios__ref_resolve {text: <nguyên tin nhắn>}` TRƯỚC khi lên kế hoạch.
   - `resolved`: mỗi thứ có `kind` (`nhan-vat` / `boi-canh` / `san-pham` / …), `data` và `howTo`. Làm theo `howTo`.
   - `unresolved`: hỏi lại chủ (đưa `candidates`), không đoán.
2. **Thứ được @ thắng mọi mặc định** (kể cả "mặc định Chloe" trong tài liệu quy trình). Không có @ nhân vật thì
   dùng nhân vật mặc định chủ dặn. Chủ nói tên mà không có @ → tra `mcp__aios__ref_search {q}`.
3. Ghi lại cho cả video (đưa vào kế hoạch gửi chủ duyệt):
   - **Nhân vật chính** = nhân vật được @ đầu tiên (người nói chính). Nhân vật thứ hai: có lên hình không, hay chỉ là
     giọng nói ngoài khung (POV bạn thân / bạn trai). Người ngoài khung chỉ cần giọng, không cần ảnh.
   - **Project Flow** = `data.flowProject.title` của nhân vật chính (`--project "<title>"`). Chưa có thì dùng project
     đang mở và nhắc chủ bấm "Tạo project Flow & nhân vật" trên thẻ nhân vật trong AIOS.
   - **VOICE LOCK** = `data.voiceBlock` của từng nhân vật nói, chép NGUYÊN VĂN vào mọi cảnh. `voiceBlock` null (chưa có
     giọng) → đề xuất giọng gốc Flow + mô tả giọng tiếng Anh, chủ duyệt thì lưu bằng `mcp__aios__cast_save` để lần sau dùng lại.
   - **Bối cảnh**: tên bối cảnh để truyền vào `cast_refs {location}` cho mọi cảnh quay ở đó.
   - **Sản phẩm**: `data.images` là ảnh thật trên máy; giá, USP, link, điều không được nói lấy ở `data.detail` / `data.shops`.

## Bước 1 — Chọn chế độ & chốt kịch bản (Script Gate)

Chọn 1 trong 2 chế độ sản xuất chính:

- **Chế độ A — Presenter + B-roll (Chuyên gia / Thương hiệu nói trực tiếp, kiểu Dr Maya):**
  - Chia kịch bản thành **2–4 block** (mỗi block **8–12 giây** cho `Omni 1.2 Flash`, tương đương **18–26 từ tiếng Việt** nói tự nhiên, dứt câu rõ ràng).
  - Mỗi block có:
    1. **Clip người nói** (`Omni 1.2 Flash` với `--first-frame` = ảnh nhân vật đã khoá danh tính từ Codex/Nano Banana 3 + lời thoại tiếng Việt rõ giọng).
    2. **B-roll minh hoạ** (ảnh 3D / cảnh trực quan từ **Nano Banana 3** hoặc clip chuyển động từ **Flow Video**).
    3. **Layout ghép**: xen kẽ **Split-screen** (`compose_split_presenter.sh`: trên B-roll, dưới người nói, có huy hiệu thương hiệu góc trên trái) và **Full-screen** (người nói cận cảnh ở hook/CTA hoặc B-roll toàn màn hình ở điểm nhấn).
- **Chế độ B — Faceless / Channel Motion (Voice riêng + Clip minh hoạ):**
  - Tạo `script.json` (có `cast`, `through_line`, `arc`, mỗi block 10s), chạy `python3 "$SKILL_DIR/scripts/validate_motion_script.py"`.
  - Gen giọng đọc trước, kiểm thời lượng bằng `scripts/check_voice.sh` (bắt buộc trong `[window-2.0, window-0.2]` giây — **tuyệt đối không tua nhanh audio**).
  - Tạo ảnh style key bằng Codex/Nano Banana 3 → tạo clip Flow → ghép bằng `scripts/assemble_blocks.sh`.

## Bước 2 — Sinh ảnh Keyframe (Hero Frame First)

Đọc kỹ `references/prompt-engineering.md` và `references/providers.md` trước khi viết prompt:

- **Ảnh tham chiếu theo từng cảnh (nhân vật có trong AIOS):** mỗi keyframe gọi
  `mcp__aios__cast_refs {characters:[tên nhân vật lên hình], shot:"<khung hình, vd close-up / full body walking>", outfits?, location?, ratio}`.
  Công cụ chọn đúng ảnh trong bộ ảnh đã duyệt (mặt chuẩn + góc hợp khung: 3/4, nghiêng, toàn thân, bộ đồ) + ảnh bối cảnh,
  trả `images` (đúng thứ tự) và `refsLine`.
  - Codex Image: `--image` lần lượt từng ảnh trong `images`, rồi thêm 2–3 ảnh sản phẩm thật. Chép `refsLine` lên đầu prompt
    và nối thêm `image N = product reference`.
  - Flow Nano Banana 3: tối đa 3 `--ref` → ưu tiên mặt nhân vật + sản phẩm (bỏ ảnh bối cảnh nếu thiếu chỗ, tả bối cảnh bằng chữ).
  - **Không tả lại khuôn mặt bằng chữ** (mắt, mũi, tóc, tuổi…): mặt lấy từ ảnh. Prompt chỉ tả trang phục, hành động, ánh sáng, bối cảnh.
    Cùng một bộ đồ ở cả 3 cảnh thì truyền cùng `outfits` cho cả 3 lần gọi.
- **Ảnh nhân vật chưa có trong AIOS / đổi trang phục / đổi bối cảnh cần giống mặt tối đa** → dùng **ChatGPT Codex Image** (`gen_image_codex.sh`) kèm ảnh chân dung gốc (`--image <chan-dung-goc.png>`) + khối `IDENTITY LOCK` + dòng đầu `IMAGE REFERENCES: image 1 = CHARACTER 1 face reference`.
- **Ảnh 3D minh hoạ / B-roll khoa học / keyframe nhanh (0 credit)** → dùng **Flow Nano Banana 3** (`gen_flow.mjs image`).
- **Cổng chấm mặt (bắt buộc với nhân vật trong AIOS):** mỗi keyframe gọi `mcp__aios__cast_judge {character, file}` cho từng
  nhân vật lên hình. `pass: false` → tạo lại tối đa 2 lần, đưa `issues` vào prompt ("fix: …"). Vẫn trượt thì đưa chủ xem kèm điểm.
- Luôn mở kiểm ảnh bằng mắt (vision) trước khi đưa sang bước tạo video: đúng khuôn mặt, đúng sản phẩm, không lỗi bàn tay, không chữ rác/watermark.

## Bước 3 — Dựng clip Video qua Flow MCP (I2V & Kiểm clip 1 trước)

- **Nguyên tắc vàng:** Không bao giờ chạy Text-to-Video cho nhân vật. Luôn truyền `--first-frame <anh-da-duyet.png>` (hoặc tối đa 3 `--ref` khi đổi góc).
- **Prompt I2V chỉ mô tả chuyển động, biểu cảm, camera và lời thoại/âm thanh** — không tả lại chi tiết khuôn mặt/áo đã có trên ảnh đầu.
- **Project & giọng:** chạy trong project Flow của nhân vật chính (Bước 0.5). Mọi cảnh có nhân vật nói chép nguyên văn `voiceBlock`
  của nhân vật đó; giọng người ngoài khung ghi rõ "off-camera voice" để nhân vật chính giữ trung tâm âm thanh.
- **Kiểm clip bằng máy:** clip người nói chạy `mcp__aios__cast_judge {character, file:<clip.mp4>}` (chấm khung đầu/giữa/cuối)
  để phát hiện mặt trôi; trượt thì gắn cờ cho chủ, không tự tạo lại (tốn credit).
- **Chống chữ rác của Omni:** giữ mặc định không bật `--allow-text` để Flow MCP tự chèn luật `NO SUBTITLES, NO TEXT ON SCREEN`.
- **Cổng kiểm clip 1:** luôn sinh và kiểm tra **clip đầu tiên** (khớp khuôn mặt, khẩu hình, không bị đóng băng khung đầu, tiếng rõ ràng) trước khi bắn các block còn lại.
- Nếu khung đầu bị đứng nhẹ 0.2–0.5s: cắt bằng `scripts/trim_static_head.sh`.

## Bước 4 — Ghép thành phẩm & Phụ đề sạch (Local Deterministic)

1. Với block chia đôi màn hình (B-roll trên + Presenter dưới):
   ```bash
   bash "$SKILL_DIR/scripts/compose_split_presenter.sh" \
     --broll block01_broll.mp4 --presenter block01_talk.mp4 \
     --brand "Dr Maya" --accent "#F472B6" --out block01_comp.mp4
   ```
2. Nối các block đã chuẩn hoá về `1080x1920`, `30fps`, audio `48kHz stereo`, loudnorm `-14 LUFS`.
3. Ghi phụ đề tiếng Việt sạch (chữ trắng đậm, viền đen, không nền hộp, đặt ở 12% dưới cùng không che mặt) bằng `scripts/burn_captions.sh --no-caps` (giữ hoa/thường tiếng Việt tự nhiên) hoặc FFmpeg ASS.
4. Xuất ảnh kiểm tra (contact sheet 4–6 frame) và kiểm âm thanh (`ffprobe` + kiểm độ dài/sync) trước khi bàn giao.

## Tài liệu tham khảo

- `references/providers.md` — Bảng chọn provider (Codex Image vs Nano Banana 3 vs Flow Video vs Higgsfield/TopView) và cú pháp lệnh chuẩn.
- `references/prompt-engineering.md` — Luật prompt < 200 token, `IDENTITY LOCK`, I2V chỉ tả chuyển động, nhịp lời tiếng Việt.